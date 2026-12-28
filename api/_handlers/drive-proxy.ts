import fs from 'fs';
import path from 'path';
import {
  forwardToGoogleAppsScript,
  resolveEffectiveServerConfig,
  validateGasUrl,
  writeLocalServerConfig,
} from '../_driveUtils.js';
import {
  applySameOriginCors,
  checkRateLimit,
  ensurePersistentSessionSigningKey,
  getClientIpAddress,
  resolveApiTokenFromRequest,
  resolveTargetUrlFromRequest,
  verifyRequestSession,
} from '../_sessionUtils.js';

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
  'reset_all',
  'wipe_all',
  'aa_SET_API_SECRET',
  'aa_set_as_root',
  'aa_create_checkpoint',
]);

const AGENDA_ATIVA_PUBLIC_ACTIONS = new Set([
  'aa_GET_PUBLIC_BOOKING',
  'aa_GET_EVENT_BY_SLUG',
  'aa_CREATE_BOOKING',
  'aa_CANCEL_BOOKING',
  'aa_RESCHEDULE_BOOKING',
  'aa_REGISTER_WAITLIST',
  'aa_INCREMENT_EVENT_VISIT',
]);

const LOCAL_AUTH_FILE = path.resolve(process.cwd(), 'auth-store.json');
const TMP_AUTH_FILE = path.resolve('/tmp', '.guie_data', 'auth-store.json');
const LOCAL_AUTH_FILE_CANDIDATES = [LOCAL_AUTH_FILE, TMP_AUTH_FILE];
const LOCAL_GUIE_SIGN_PATHS = [
  path.resolve(process.cwd(), '.data', 'guie_sign_store.json'),
  path.resolve('/tmp', '.guie_data', 'guie_sign_store.json'),
];

function wipeLocalServerStores(wipeUsers: boolean): {
  guieSignCleared: boolean;
  usersCleared: boolean;
} {
  const g = globalThis as any;
  let guieSignCleared = false;
  let usersCleared = false;

  try {
    const emptyGs = JSON.stringify({ sessions: {}, verifications: {}, audits: [] }, null, 2);
    g.__guieSignStore = { sessions: {}, verifications: {}, audits: [] };
    for (const filePath of LOCAL_GUIE_SIGN_PATHS) {
      if (fs.existsSync(filePath)) {
        fs.writeFileSync(filePath, emptyGs, 'utf-8');
      }
    }
    guieSignCleared = true;
  } catch {
    // Serverless read-only filesystem: ignore
  }

  if (wipeUsers) {
    const emptyAuth = {
      userAccounts: [],
      inviteLinks: [],
      credentials: {},
      deviceTokens: [],
      passkeys: [],
    };
    g.__learnupAuthStore = emptyAuth;
    for (const authFile of LOCAL_AUTH_FILE_CANDIDATES) {
      try {
        if (authFile === LOCAL_AUTH_FILE) {
          fs.mkdirSync(path.dirname(authFile), { recursive: true });
          fs.writeFileSync(authFile, JSON.stringify(emptyAuth, null, 2), 'utf-8');
          usersCleared = true;
        } else if (fs.existsSync(authFile)) {
          fs.unlinkSync(authFile);
          usersCleared = true;
        }
      } catch {
        // Serverless read-only filesystem: ignore
      }
    }
  }

  return { guieSignCleared, usersCleared };
}

function clearAuthCookiesOnResponse(req: any, res: any) {
  const xfProto = String(req?.headers?.['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const isHttps =
    Boolean(req?.secure) ||
    xfProto === 'https' ||
    String(req?.headers?.origin || '').startsWith('https://') ||
    String(req?.headers?.referer || '').startsWith('https://');
  const suffix = isHttps
    ? 'HttpOnly; Path=/; Max-Age=0; SameSite=None; Secure; Partitioned'
    : 'HttpOnly; Path=/; Max-Age=0; SameSite=Lax';
  const toSet = [
    `learnup_session=; ${suffix}`,
    `learnup_device=; ${suffix}`,
  ];
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', toSet);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, ...toSet]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), ...toSet]);
  }
}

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

  try {
    const query = req.query || {};
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const merged = { ...query, ...body };
    const requestedAction = String(merged.action || '').trim();
    const requestTargetUrl = resolveTargetUrlFromRequest(
      req,
      typeof merged.targetUrl === 'string' ? merged.targetUrl : undefined
    );
    const requestApiToken = resolveApiTokenFromRequest(
      req,
      typeof merged.apiToken === 'string'
        ? merged.apiToken
        : typeof merged.token === 'string'
        ? merged.token
        : undefined
    );

    await ensurePersistentSessionSigningKey(requestTargetUrl, requestApiToken);

    const session = verifyRequestSession(req);
    const isPublicAgendaAtivaAction = AGENDA_ATIVA_PUBLIC_ACTIONS.has(requestedAction);

    if (!session && !isPublicAgendaAtivaAction) {
      return res.status(401).json({
        status: 'unauthorized',
        code: 'SESSION_EXPIRED',
        message: 'Sua sessão expirou. Faça login novamente para sincronizar ou acessar os dados da escola.',
      });
    }

    if (!session && isPublicAgendaAtivaAction) {
      const ip = getClientIpAddress(req);
      const rlPub = checkRateLimit(`aa-public:${ip}`, 60, 5 * 60 * 1000);
      if (!rlPub.allowed) {
        return res.status(429).json({
          status: 'error',
          message: `Muitas solicitações públicas. Aguarde ${rlPub.retryAfterSec}s.`,
        });
      }
    }

    if (SERVER_ONLY_ACTIONS.has(requestedAction)) {
      return res.status(403).json({
        status: 'error',
        message: 'Ação restrita ao servidor.',
      });
    }

    if (ADMIN_ONLY_ACTIONS.has(requestedAction) && session?.role !== 'master') {
      return res.status(403).json({
        status: 'error',
        message: 'Apenas administradores podem executar esta operação no banco de dados.',
      });
    }

    const effectiveServer = resolveEffectiveServerConfig();
    const resolvedTargetUrl =
      !session
        ? effectiveServer.webappUrl || requestTargetUrl || merged.targetUrl
        : effectiveServer.source === 'env' && session.role !== 'master'
        ? effectiveServer.webappUrl
        : requestTargetUrl || merged.targetUrl || effectiveServer.webappUrl;

    if (
      session &&
      effectiveServer.source === 'none' &&
      resolvedTargetUrl &&
      (session.role === 'master' || session.role === 'diretor') &&
      validateGasUrl(resolvedTargetUrl).valid
    ) {
      writeLocalServerConfig({ webappUrl: resolvedTargetUrl });
    }

    // Reset completo (local + nuvem) — protegido por sessão master, rate limit e confirmação explícita
    if (requestedAction === 'reset_all' || requestedAction === 'wipe_all') {
      if (req.method !== 'POST') {
        return res.status(405).json({ status: 'error', message: 'Use POST para zerar o banco.' });
      }
      if (!session) {
        return res.status(401).json({ status: 'unauthorized', message: 'Sessão obrigatória.' });
      }
      const ip = getClientIpAddress(req);
      const rl = checkRateLimit(`reset-all:${session.sub}:${ip}`, 5, 10 * 60 * 1000);
      if (!rl.allowed) {
        return res.status(429).json({
          status: 'error',
          message: `Muitas tentativas de reset. Aguarde ${rl.retryAfterSec}s.`,
        });
      }
      const confirmStr = String(merged.confirm || '').trim().toUpperCase();
      if (confirmStr !== 'ZERAR TUDO') {
        return res.status(400).json({
          status: 'error',
          message: 'Confirmação obrigatória inválida. Digite ZERAR TUDO para prosseguir.',
        });
      }

      const wipeUsers = merged.wipeUsers === true;
      const localCleared = wipeLocalServerStores(wipeUsers);
      if (wipeUsers) {
        clearAuthCookiesOnResponse(req, res);
      }

      if (!resolvedTargetUrl) {
        return res.status(200).json({
          status: 'success',
          success: true,
          cloudWiped: false,
          resetAt: new Date().toISOString(),
          localServerCleared: localCleared,
          message: 'Base local e servidor zerados (nenhum Google Drive conectado).',
        });
      }

      const cloudResult = await forwardToGoogleAppsScript({
        targetUrl: resolvedTargetUrl,
        action: 'reset_all',
        data: merged.data,
        apiToken: merged.apiToken,
        token: merged.token,
        extraBody: {
          ...body,
          action: 'reset_all',
          confirm: 'ZERAR TUDO',
          wipeFiles: merged.wipeFiles !== false,
          wipeCheckpoints: merged.wipeCheckpoints !== false,
          wipeBackups: merged.wipeBackups !== false,
          wipeUsers,
        },
      });

      // Fallback automático se o Apps Script implantado ainda estiver na v2.2-Cloud (sem action reset_all)
      const cloudErrMsg = String(cloudResult.body?.message || '');
      if (
        cloudResult.body?.status === 'error' &&
        /desconhecida.*reset_all|unknown.*reset_all/i.test(cloudErrMsg)
      ) {
        const fallbackResetIso = new Date().toISOString();
        const fallbackPayload = {
          ...(merged.data && typeof merged.data === 'object' ? merged.data : {}),
          ...(wipeUsers ? { userAccounts: [], inviteLinks: [] } : {}),
          _meta: {
            updatedAt: fallbackResetIso,
            resetAt: fallbackResetIso,
          },
        };
        const emptySaveRes = await forwardToGoogleAppsScript({
          targetUrl: resolvedTargetUrl,
          action: 'save',
          data: fallbackPayload,
          apiToken: merged.apiToken,
          token: merged.token,
        });
        if (wipeUsers) {
          await forwardToGoogleAppsScript({
            targetUrl: resolvedTargetUrl,
            action: 'save_credentials',
            data: {},
            apiToken: merged.apiToken,
            token: merged.token,
          }).catch(() => {});
        }
        await forwardToGoogleAppsScript({
          targetUrl: resolvedTargetUrl,
          action: 'save_guie_sign',
          data: { sessions: {}, verifications: {}, audits: [] },
          apiToken: merged.apiToken,
          token: merged.token,
        }).catch(() => {});

        return res.status(emptySaveRes.status).json({
          ...(emptySaveRes.body || {}),
          status: emptySaveRes.status < 400 ? 'success' : 'error',
          cloudWiped: emptySaveRes.status < 400,
          resetAt: fallbackResetIso,
          legacyScriptFallback: true,
          localServerCleared: localCleared,
          message:
            'Planilha Google Sheets, banco JSON e GUIE SIGN foram zerados! Atualize o Code.gs para v2.3-Cloud para apagar também arquivos antigos nas pastas do Drive e separar Planilhas/ e Checkpoints/.',
        });
      }

      return res.status(cloudResult.status).json({
        ...(cloudResult.body || {}),
        cloudWiped: cloudResult.status < 400 && cloudResult.body?.status !== 'error',
        localServerCleared: localCleared,
      });
    }

    const result = await forwardToGoogleAppsScript({
      targetUrl: resolvedTargetUrl,
      action: requestedAction,
      data: merged.data,
      apiToken: merged.apiToken,
      token: merged.token,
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
