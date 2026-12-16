import authHandler from './_handlers/auth.js';
import driveProxyHandler from './_handlers/drive-proxy.js';
import guieSignHandler from './_handlers/guie-sign.js';
import healthHandler from './_handlers/health.js';
import manifestHandler from './_handlers/manifest.js';
import publicEnrollHandler from './_handlers/public-enroll.js';
import runtimeConfigHandler from './_handlers/runtime-config.js';
import serverConfigHandler from './_handlers/server-config.js';
import aiAgentHandler from './_handlers/ai-agent.js';
import pontoHandler from './_handlers/ponto.js';

type RouteHandler = (req: any, res: any) => Promise<any> | any;

const ROUTE_MAP: Record<string, RouteHandler> = {
  auth: authHandler,
  'drive-proxy': driveProxyHandler,
  'guie-sign': guieSignHandler,
  health: healthHandler,
  manifest: manifestHandler,
  'public-enroll': publicEnrollHandler,
  'runtime-config': runtimeConfigHandler,
  'server-config': serverConfigHandler,
  'ai-agent': aiAgentHandler,
  ponto: pontoHandler,
};

function resolveApiRoute(req: any): string {
  const rawQueryRoute = req?.query?.__route;
  if (rawQueryRoute !== undefined) {
    const first = Array.isArray(rawQueryRoute) ? rawQueryRoute[0] : rawQueryRoute;
    const cleaned = String(first || '').replace(/^\/+|\/+$/g, '').split('/')[0];
    if (cleaned && cleaned !== 'index') return cleaned;
  }

  const rawUrl = String(req?.url || '/');
  try {
    const pathname = new URL(rawUrl, 'http://localhost').pathname;
    const stripped = pathname.replace(/^\/api\/?/, '').replace(/^\/+|\/+$/g, '');
    const segment = stripped.split('/')[0];
    if (segment && segment !== 'index') return segment;
  } catch {
    // fallback below
  }

  return '';
}

export default async function handler(req: any, res: any) {
  const route = resolveApiRoute(req);
  const targetHandler = ROUTE_MAP[route];

  if (!targetHandler) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).json({
      status: 'error',
      message: `Rota API não encontrada: /api/${route || '(vazio)'}`,
    });
  }

  return targetHandler(req, res);
}
