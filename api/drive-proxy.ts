import { forwardToGoogleAppsScript, resolveEffectiveServerConfig } from './_driveUtils.js';
import { applySameOriginCors, verifyRequestSession } from './_sessionUtils.js';

const SERVER_ONLY_ACTIONS = new Set([
  'get_credentials',
  'save_credentials',
  'get_guie_sign',
  'save_guie_sign',
]);

const ADMIN_ONLY_ACTIONS = new Set([
  'SET_API_SECRET',
  'set_as_root',
  'create_checkpoint',
]);

export default async function handler(req: any, res: any) {
  const originAllowed = applySameOriginCors(req, res, 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(originAllowed ? 204 : 403).end();
  }

  if (!originAllowed) {
    return res.status(403).json({
      status: 'error',
      message: 'Origem não autorizada para acessar o banco de dados.',
    });
  }

  const session = verifyRequestSession(req);
  if (!session) {
    return res.status(401).json({
      status: 'unauthorized',
      message: 'Faça login para sincronizar ou acessar os dados da escola.',
    });
  }

  try {
    const query = req.query || {};
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const merged = { ...query, ...body };
    const requestedAction = String(merged.action || '').trim();

    if (SERVER_ONLY_ACTIONS.has(requestedAction)) {
      return res.status(403).json({
        status: 'error',
        message: 'Ação restrita ao servidor.',
      });
    }

    if (ADMIN_ONLY_ACTIONS.has(requestedAction) && session.role !== 'master') {
      return res.status(403).json({
        status: 'error',
        message: 'Apenas administradores podem executar esta operação no banco de dados.',
      });
    }

    const effectiveServer = resolveEffectiveServerConfig();
    const resolvedTargetUrl =
      session.role === 'master'
        ? merged.targetUrl || effectiveServer.webappUrl
        : effectiveServer.webappUrl || merged.targetUrl;

    const result = await forwardToGoogleAppsScript({
      targetUrl: resolvedTargetUrl,
      action: requestedAction,
      data: merged.data,
      apiToken: session.role === 'master' ? merged.apiToken : undefined,
      token: session.role === 'master' ? merged.token : undefined,
      fileName: merged.fileName,
      nocache: merged.nocache,
      extraBody: body,
    });

    if (result.body?.data && typeof result.body.data === 'object') {
      const dataObj = result.body.data as Record<string, any>;
      if (Array.isArray(dataObj.userAccounts)) {
        dataObj.userAccounts = dataObj.userAccounts.map((acc: any) => {
          if (!acc || typeof acc !== 'object') return acc;
          const { passwordHash: _removed, ...safeAcc } = acc;
          return safeAcc;
        });
      }
    }

    return res.status(result.status).json(result.body);
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      message: err?.message || 'Erro interno no proxy do Google Drive.',
    });
  }
}
