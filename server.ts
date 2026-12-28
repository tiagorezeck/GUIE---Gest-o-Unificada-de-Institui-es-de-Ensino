import 'dotenv/config';
import express from 'express';
import http from 'http';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import driveProxyHandler from './api/_handlers/drive-proxy.ts';
import runtimeConfigHandler from './api/_handlers/runtime-config.ts';
import serverConfigHandler from './api/_handlers/server-config.ts';
import healthHandler from './api/_handlers/health.ts';
import authHandler from './api/_handlers/auth.ts';
import manifestHandler from './api/_handlers/manifest.ts';
import guieSignHandler from './api/_handlers/guie-sign.ts';
import publicEnrollHandler from './api/_handlers/public-enroll.ts';
import publicSurveyHandler from './api/_handlers/public-survey.ts';
import pontoHandler from './api/_handlers/ponto.ts';
import notificationsHandler from './api/_handlers/notifications.ts';
import aiAgentHandler from './api/_handlers/ai-agent.ts';
import { handleWhatsAppRequest } from './api/_handlers/agenda-ativa-whatsapp.ts';
import agendaAtivaLocalBackupHandler from './api/_handlers/agenda-ativa-local-backup.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = http.createServer(app);
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Rotas API unificadas com as Serverless Functions da Vercel
app.all('/api/auth', (req, res) => authHandler(req, res));
app.all('/api/manifest', (req, res) => manifestHandler(req, res));
app.all('/api/drive-proxy', (req, res) => driveProxyHandler(req, res));
app.all('/api/runtime-config', (req, res) => runtimeConfigHandler(req, res));
app.all('/api/server-config', (req, res) => serverConfigHandler(req, res));
app.all('/api/health', (req, res) => healthHandler(req, res));
app.all('/api/guie-sign', (req, res) => guieSignHandler(req, res));
app.all('/api/public-enroll', (req, res) => publicEnrollHandler(req, res));
app.all('/api/public-survey', (req, res) => publicSurveyHandler(req, res));
app.all('/api/ponto', (req, res) => pontoHandler(req, res));
app.all('/api/notifications', (req, res) => notificationsHandler(req, res));
app.all('/api/ai-agent', (req, res) => aiAgentHandler(req, res));
app.use('/api/whatsapp', (req, res) => {
  handleWhatsAppRequest(req, res, req.path).catch((err: any) => {
    res.status(500).json({ ok: false, error: err?.message || 'Erro interno no módulo WhatsApp.' });
  });
});
app.use('/api/local-backup', (req, res) => {
  agendaAtivaLocalBackupHandler(req, res, req.path).catch((err: any) => {
    res.status(500).json({ status: 'error', message: err?.message || 'Erro interno no backup local.' });
  });
});

// Dev / Prod static server routing
if (process.env.NODE_ENV !== 'production') {
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      ws: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
    },
    appType: 'spa',
  });
  if (process.env.DISABLE_HMR === 'true') {
    let cachedNoHmrClient: string | null = null;
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        if (!cachedNoHmrClient) {
          const transformed = await vite.transformRequest('/@vite/client');
          if (transformed?.code) {
            cachedNoHmrClient = transformed.code
              .replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR WebSocket disabled via DISABLE_HMR=true */'
              )
              .replaceAll(
                'else throw new SendBeforeConnectError("send was called before connect");',
                'else return;'
              )
              .replaceAll(
                'else throw new SendBeforeConnectError("invoke was called before connect");',
                'else return;'
              );
          }
        }
        if (cachedNoHmrClient) {
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          return res.send(cachedNoHmrClient);
        }
      } catch {
        // Fallback para vite.middlewares caso falhe
      }
      return next();
    });
  }

  app.use(vite.middlewares);
} else {
  const distDir = path.join(__dirname, 'dist');
  app.use(
    express.static(distDir, {
      setHeaders: (res, filePath) => {
        const normalized = filePath.replace(/\\/g, '/');
        const base = path.basename(normalized);
        if (
          base === 'sw.js' ||
          base === 'registerSW.js' ||
          base === 'manifest.webmanifest' ||
          base === 'version.json' ||
          base === 'index.html' ||
          base.startsWith('workbox-')
        ) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
          res.setHeader('Pragma', 'no-cache');
        } else if (normalized.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    })
  );
  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});
