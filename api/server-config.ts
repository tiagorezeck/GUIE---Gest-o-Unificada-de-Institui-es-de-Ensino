import {
  maskSecretUrl,
  resolveEffectiveServerConfig,
  validateGasUrl,
  writeLocalServerConfig,
} from './_driveUtils';

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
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
          : 'Ambiente serverless sombreado (somente leitura): defina GAS_WEBAPP_URL e DRIVE_API_SECRET nas variáveis de ambiente da Vercel.',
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
