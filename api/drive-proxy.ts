import { forwardToGoogleAppsScript } from './_driveUtils';

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    const query = req.query || {};
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const merged = { ...query, ...body };
    const requestedAction = String(merged.action || '').trim();

    if (['get_credentials', 'save_credentials'].includes(requestedAction)) {
      return res.status(403).json({
        status: 'error',
        message: 'Ação restrita ao servidor de autenticação.',
      });
    }

    const result = await forwardToGoogleAppsScript({
      targetUrl: merged.targetUrl,
      action: requestedAction,
      data: merged.data,
      apiToken: merged.apiToken,
      token: merged.token,
      fileName: merged.fileName,
      nocache: merged.nocache,
      extraBody: body,
      authHeader: req.headers?.authorization,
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
      message: err?.message || 'Erro interno no proxy Vercel do Google Drive.',
    });
  }
}
