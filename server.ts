import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// ROTA PROXY BACKEND PARA O MOTOR GOOGLE APPS SCRIPT / DRIVE / SHEETS
app.all('/api/drive-proxy', async (req, res) => {
  try {
    const params = { ...(req.query || {}), ...(req.body || {}) };
    const { targetUrl, action, apiToken, token } = params;

    if (!targetUrl || typeof targetUrl !== 'string') {
      return res.status(400).json({ status: 'error', message: 'URL do WebApp Google Apps Script ausente.' });
    }

    const effectiveToken =
      apiToken ||
      token ||
      (req.headers['authorization'] ? (req.headers['authorization'] as string).replace(/^Bearer\s+/i, '') : '');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35000);

    let fetchUrl = targetUrl;
    let fetchOptions: RequestInit = {
      redirect: 'follow',
      signal: controller.signal,
    };

    if (action === 'ping' || action === 'get' || action === 'list_files' || action === 'get_file') {
      const urlObj = new URL(targetUrl);
      urlObj.searchParams.set('action', action);
      if (effectiveToken) urlObj.searchParams.set('token', String(effectiveToken));
      urlObj.searchParams.set('t', Date.now().toString());
      fetchUrl = urlObj.toString();
      fetchOptions.method = 'GET';
      fetchOptions.headers = {
        'Accept': 'application/json, text/plain, */*',
        ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {}),
      };
    } else {
      fetchOptions.method = 'POST';
      fetchOptions.headers = {
        'Content-Type': 'text/plain;charset=utf-8',
        'Accept': 'application/json, text/plain, */*',
        ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {}),
      };
      const payload: any = { ...req.body, action: action || 'save' };
      delete payload.targetUrl;
      if (effectiveToken && !payload.token) payload.token = effectiveToken;
      fetchOptions.body = JSON.stringify(payload);
    }

    const response = await fetch(fetchUrl, fetchOptions);
    clearTimeout(timeout);
    const text = await response.text();

    try {
      return res.json(JSON.parse(text));
    } catch {
      return res.json({ status: 'success', raw: text });
    }
  } catch (err: any) {
    return res.status(500).json({ status: 'error', message: err.message || 'Erro no proxy do servidor.' });
  }
});

// Dev / Prod static server routing
if (process.env.NODE_ENV !== 'production') {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(__dirname, 'dist')));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});
