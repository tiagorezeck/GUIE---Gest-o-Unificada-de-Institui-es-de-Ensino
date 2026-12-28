import authHandler from './_handlers/auth.js';
import driveProxyHandler from './_handlers/drive-proxy.js';
import guieSignHandler from './_handlers/guie-sign.js';
import healthHandler from './_handlers/health.js';
import manifestHandler from './_handlers/manifest.js';
import publicEnrollHandler from './_handlers/public-enroll.js';
import publicSurveyHandler from './_handlers/public-survey.js';
import runtimeConfigHandler from './_handlers/runtime-config.js';
import serverConfigHandler from './_handlers/server-config.js';
import aiAgentHandler from './_handlers/ai-agent.js';
import pontoHandler from './_handlers/ponto.js';
import notificationsHandler from './_handlers/notifications.js';
import { handleWhatsAppRequest } from './_handlers/agenda-ativa-whatsapp.js';
import agendaAtivaLocalBackupHandler from './_handlers/agenda-ativa-local-backup.js';

type RouteHandler = (req: any, res: any) => Promise<any> | any;

const ROUTE_MAP: Record<string, RouteHandler> = {
  auth: authHandler,
  'drive-proxy': driveProxyHandler,
  'guie-sign': guieSignHandler,
  health: healthHandler,
  manifest: manifestHandler,
  'public-enroll': publicEnrollHandler,
  'public-survey': publicSurveyHandler,
  'runtime-config': runtimeConfigHandler,
  'server-config': serverConfigHandler,
  'ai-agent': aiAgentHandler,
  ponto: pontoHandler,
  notifications: notificationsHandler,
  whatsapp: (req, res) => {
    const rawUrl = String(req?.url || '/');
    let subPath = '/';
    try {
      const p = new URL(rawUrl, 'http://localhost').pathname;
      subPath = p.replace(/^\/api\/whatsapp/, '') || '/';
    } catch {
      subPath = '/';
    }
    return handleWhatsAppRequest(req, res, subPath);
  },
  'local-backup': (req, res) => {
    const rawUrl = String(req?.url || '/');
    let subPath = '/';
    try {
      const p = new URL(rawUrl, 'http://localhost').pathname;
      subPath = p.replace(/^\/api\/local-backup/, '') || '/';
    } catch {
      subPath = '/';
    }
    return agendaAtivaLocalBackupHandler(req, res, subPath);
  },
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
