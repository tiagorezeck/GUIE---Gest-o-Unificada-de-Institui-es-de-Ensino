import { resolveEffectiveServerConfig } from '../_driveUtils.js';

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ status: 'error', message: 'Método não permitido.' });
  }

  const effective = resolveEffectiveServerConfig();
  return res.status(200).json({
    status: 'success',
    webappUrl: effective.webappUrl,
    hasToken: Boolean(effective.apiToken),
    autoSync: effective.autoSync,
    source: effective.source,
    configured: Boolean(effective.webappUrl),
  });
}
