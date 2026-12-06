import {
  maskSecretUrl,
  resolveEffectiveServerConfig,
  validateGasUrl,
  writeLocalServerConfig,
} from './_driveUtils';
import { applySameOriginCors, verifyRequestSession } from './_sessionUtils';

export default async function handler(req: any, res: any) {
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
    const session = verifyRequestSession(req);
    if (!session) {
      return res.status(401).json({ status: 'unauthorized', message: 'Autenticação necessária.' });
    }
    if (session.role !== 'master') {
      return res.status(403).json({
        status: 'error',
        message: 'Apenas administradores podem alterar a configuração do servidor.',
      });
    }

    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const nextUrl = body.webappUrl !== undefined ? String(body.webappUrl).trim() : undefined;

      if (nextUrl) {
        const check = validateGasUrl(nextUrl);
        if (!check.valid) {
          return res.status(400).json({ status: 'error', message: check.error });
        }
      }

      const { savedToFile, config } = writeLocalServerConfig({
        webappUrl: nextUrl,
        apiToken: body.apiToken !== undefined ? String(body.apiToken) : undefined,
        autoSync: body.autoSync !== undefined ? Boolean(body.autoSync) : undefined,
      });

      return res.status(200).json({
        status: 'success',
        persistedOnServer: savedToFile,
        configured: Boolean(config.webappUrl || process.env.GAS_WEBAPP_URL),
        hasToken: Boolean(config.apiToken || process.env.DRIVE_API_SECRET),
        message: savedToFile
          ? 'Configuração salva no servidor local.'
          : 'Ambiente serverless (somente leitura): defina GAS_WEBAPP_URL e DRIVE_API_SECRET nas variáveis de ambiente da nuvem.',
      });
    } catch (err: any) {
      return res.status(400).json({
        status: 'error',
        message: err?.message || 'Payload inválido.',
      });
    }
  }

  return res.status(405).json({ status: 'error', message: 'Método não permitido.' });
}
