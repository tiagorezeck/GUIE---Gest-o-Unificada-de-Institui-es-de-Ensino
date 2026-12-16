import crypto from 'crypto';
import {
  forwardToGoogleAppsScript,
  maskSecretUrl,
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
  verifyRequestSession,
} from '../_sessionUtils.js';

function safeCompareSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export default async function handler(req: any, res: any) {
  try {
  const originAllowed = applySameOriginCors(req, res, 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(originAllowed ? 204 : 403).end();
  }

  if (req.method === 'GET') {
    const effective = resolveEffectiveServerConfig();
    return res.status(200).json({
      status: 'success',
      configured: Boolean(effective.webappUrl),
      maskedUrl: maskSecretUrl(effective.webappUrl),
      hasToken: Boolean(effective.apiToken),
      autoSync: effective.autoSync,
      source: effective.source,
    });
  }

  if (req.method === 'POST') {
    if (!originAllowed) {
      return res.status(403).json({ status: 'error', message: 'Origem não autorizada.' });
    }

    const ip = getClientIpAddress(req);
    const rl = checkRateLimit(`server-config:${ip}`, 20, 10 * 60 * 1000);
    if (!rl.allowed) {
      return res.status(429).json({
        status: 'error',
        message: `Muitas tentativas. Aguarde ${rl.retryAfterSec}s para tentar novamente.`,
      });
    }

    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const headerTarget = req.headers?.['x-guie-target-url'];
      const candidateSecretUrl =
        typeof body.webappUrl === 'string'
          ? body.webappUrl
          : Array.isArray(headerTarget)
          ? headerTarget[0]
          : headerTarget;
      const candidateApiToken = resolveApiTokenFromRequest(
        req,
        typeof body.apiToken === 'string' ? body.apiToken : undefined
      );
      await ensurePersistentSessionSigningKey(candidateSecretUrl, candidateApiToken);
      const session = verifyRequestSession(req);
      const effective = resolveEffectiveServerConfig();
      const isAlreadyConfigured = Boolean(effective.webappUrl);
      const isBootstrapRequest = body.bootstrapInstall === true && !isAlreadyConfigured;

      if (!session && !isBootstrapRequest) {
        return res.status(401).json({
          status: 'unauthorized',
          code: 'SESSION_EXPIRED',
          message: isAlreadyConfigured
            ? 'Sua sessão expirou. Entre novamente como Administrador para alterar a configuração.'
            : 'Autenticação necessária.',
        });
      }

      if (session && session.role !== 'master') {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas administradores podem alterar a configuração do servidor.',
        });
      }

      const nextUrl = body.webappUrl !== undefined ? String(body.webappUrl).trim() : undefined;
      const nextToken = body.apiToken !== undefined ? String(body.apiToken).trim() : undefined;

      // Connection test (ping only, no mutation) — allowed for master session or first-time bootstrap
      if ((isBootstrapRequest || session?.role === 'master') && body.action === 'test_bootstrap') {
        const check = validateGasUrl(nextUrl || '');
        if (!check.valid) {
          return res.status(400).json({ status: 'error', message: check.error });
        }
        const ping = await forwardToGoogleAppsScript({
          targetUrl: check.normalizedUrl,
          action: 'ping',
          apiToken: nextToken || undefined,
        });
        if (ping.status >= 400 || ping.body?.status === 'error' || ping.body?.status === 'unauthorized') {
          return res.status(ping.status >= 400 ? ping.status : 502).json({
            status: 'error',
            message:
              String(ping.body?.message || '') ||
              'Não foi possível conectar ao Google Apps Script. Verifique a URL (/exec), permissões e token.',
          });
        }
        return res.status(200).json({
          status: 'success',
          message: 'Conexão validada com sucesso! Pasta do Drive e planilha verificadas.',
          normalizedUrl: check.normalizedUrl,
          version: ping.body?.version,
          hasDatabase: Boolean(ping.body?.hasDatabase),
          securedWithToken: Boolean(ping.body?.securedWithToken),
          spreadsheetName: ping.body?.spreadsheetName,
          spreadsheetUrl: ping.body?.spreadsheetUrl,
          spreadsheetId: ping.body?.spreadsheetId,
          exportXlsxUrl: ping.body?.exportXlsxUrl,
          folders: ping.body?.folders,
        });
      }

      // First-time bootstrap or verified install: require valid live Apps Script + optional ADMIN_PASSCODE when unauthenticated
      let pingMeta: Record<string, unknown> | null = null;
      if ((isBootstrapRequest && !session) || (body.verifyPing === true && nextUrl)) {
        if (!session) {
          const requiredPasscode = String(process.env.ADMIN_PASSCODE || '').trim();
          if (requiredPasscode) {
            const provided = String(body.passcode || '').trim();
            if (!provided || !safeCompareSecret(provided, requiredPasscode)) {
              return res.status(403).json({
                status: 'error',
                message: 'Código de instalação (ADMIN_PASSCODE) inválido ou não informado.',
              });
            }
          }
        }

        const check = validateGasUrl(nextUrl || '');
        if (!check.valid) {
          return res.status(400).json({ status: 'error', message: check.error });
        }

        const ping = await forwardToGoogleAppsScript({
          targetUrl: check.normalizedUrl,
          action: 'ping',
          apiToken: nextToken || undefined,
        });
        if (ping.status >= 400 || ping.body?.status === 'error' || ping.body?.status === 'unauthorized') {
          return res.status(ping.status >= 400 ? ping.status : 502).json({
            status: 'error',
            message:
              String(ping.body?.message || '') ||
              'O link do Apps Script não respondeu corretamente. Verifique se publicou como App da Web (Qualquer pessoa).',
          });
        }
        pingMeta = ping.body;
      } else if (nextUrl) {
        const check = validateGasUrl(nextUrl);
        if (!check.valid) {
          return res.status(400).json({ status: 'error', message: check.error });
        }
      }

      const { savedToFile, config } = writeLocalServerConfig({
        webappUrl: nextUrl,
        apiToken: nextToken,
        autoSync: body.autoSync !== undefined ? Boolean(body.autoSync) : true,
      });

      return res.status(200).json({
        status: 'success',
        persistedOnServer: savedToFile,
        configured: Boolean(config.webappUrl || process.env.GAS_WEBAPP_URL),
        hasToken: Boolean(config.apiToken || process.env.DRIVE_API_SECRET),
        normalizedUrl: config.webappUrl,
        ...(pingMeta
          ? {
              version: pingMeta.version,
              hasDatabase: Boolean(pingMeta.hasDatabase),
              securedWithToken: Boolean(pingMeta.securedWithToken),
              spreadsheetName: pingMeta.spreadsheetName,
              spreadsheetUrl: pingMeta.spreadsheetUrl,
              spreadsheetId: pingMeta.spreadsheetId,
              exportXlsxUrl: pingMeta.exportXlsxUrl,
              folders: pingMeta.folders,
            }
          : {}),
        message: savedToFile
          ? 'Banco de dados conectado e salvo no servidor com sucesso!'
          : 'Conexão validada neste dispositivo! Como este servidor é somente leitura, adicione também GAS_WEBAPP_URL nas variáveis de ambiente da nuvem para sincronizar todos os aparelhos.',
      });
    } catch (err: any) {
      return res.status(400).json({
        status: 'error',
        message: err?.message || 'Payload inválido.',
      });
    }
  }

  return res.status(405).json({ status: 'error', message: 'Método não permitido.' });
  } catch (outerErr: any) {
    return res.status(500).json({
      status: 'error',
      message: outerErr?.message || 'Erro interno no servidor de configuração.',
    });
  }
}
