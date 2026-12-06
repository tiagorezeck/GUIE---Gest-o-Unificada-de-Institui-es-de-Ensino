import fs from 'fs';
import path from 'path';

export interface ServerDriveConfig {
  webappUrl: string;
  apiToken: string;
  autoSync: boolean;
  updatedAt?: string;
}

export interface GasUrlValidation {
  valid: boolean;
  normalizedUrl: string;
  deploymentId?: string;
  error?: string;
}

const LOCAL_CONFIG_PATH = path.resolve(process.cwd(), 'server-config.json');

export function normalizeGasUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/\/macros\/u\/\d+\/s\//i, '/macros/s/');
}

export function validateGasUrl(rawUrl: string): GasUrlValidation {
  const normalized = normalizeGasUrl(rawUrl);
  if (!normalized) {
    return { valid: false, normalizedUrl: '', error: 'URL do WebApp Google Apps Script não informada.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { valid: false, normalizedUrl: normalized, error: 'URL inválida. Verifique o formato completo (https://...).' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, normalizedUrl: normalized, error: 'Apenas URLs HTTPS são permitidas para o Apps Script.' };
  }

  const allowedHosts = ['script.google.com', 'script.googleusercontent.com'];
  if (!allowedHosts.includes(parsed.hostname.toLowerCase())) {
    return {
      valid: false,
      normalizedUrl: normalized,
      error: 'Host não autorizado. Utilize apenas URLs oficiais de script.google.com.',
    };
  }

  const lowerPath = parsed.pathname.toLowerCase();
  if (lowerPath.endsWith('/dev')) {
    return {
      valid: false,
      normalizedUrl: normalized,
      error: 'URL terminada em /dev é de teste autenticado e bloqueada por CORS. Implante e use a URL terminada em /exec.',
    };
  }
  if (lowerPath.includes('/edit') || lowerPath.includes('/library/')) {
    return {
      valid: false,
      normalizedUrl: normalized,
      error: 'Você informou o link do editor/biblioteca em vez da URL pública do Web App (/exec).',
    };
  }

  if (parsed.hostname.toLowerCase() === 'script.google.com') {
    const match = parsed.pathname.match(/^\/macros\/s\/([A-Za-z0-9_-]+)\/exec$/);
    if (!match) {
      return {
        valid: false,
        normalizedUrl: normalized,
        error: 'Formato inválido. Esperado: https://script.google.com/macros/s/SEU_ID/exec',
      };
    }
    return { valid: true, normalizedUrl: `${parsed.origin}${parsed.pathname}`, deploymentId: match[1] };
  }

  return { valid: true, normalizedUrl: normalized };
}

export function readLocalServerConfig(): ServerDriveConfig {
  try {
    if (fs.existsSync(LOCAL_CONFIG_PATH)) {
      const raw = fs.readFileSync(LOCAL_CONFIG_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      return {
        webappUrl: normalizeGasUrl(parsed.webappUrl || ''),
        apiToken: String(parsed.apiToken || ''),
        autoSync: parsed.autoSync !== false,
        updatedAt: parsed.updatedAt,
      };
    }
  } catch {
    // Ignore malformed local file
  }
  return { webappUrl: '', apiToken: '', autoSync: true };
}

export function writeLocalServerConfig(next: Partial<ServerDriveConfig>): { savedToFile: boolean; config: ServerDriveConfig } {
  const current = readLocalServerConfig();
  const merged: ServerDriveConfig = {
    webappUrl: next.webappUrl !== undefined ? normalizeGasUrl(next.webappUrl) : current.webappUrl,
    apiToken: next.apiToken !== undefined ? String(next.apiToken) : current.apiToken,
    autoSync: next.autoSync !== undefined ? Boolean(next.autoSync) : current.autoSync,
    updatedAt: new Date().toISOString(),
  };

  try {
    fs.writeFileSync(LOCAL_CONFIG_PATH, JSON.stringify(merged, null, 2), 'utf-8');
    return { savedToFile: true, config: merged };
  } catch {
    // Vercel serverless filesystem is read-only; caller handles gracefully
    return { savedToFile: false, config: merged };
  }
}

export function resolveEffectiveServerConfig(): {
  webappUrl: string;
  apiToken: string;
  autoSync: boolean;
  source: 'env' | 'server-config' | 'none';
} {
  const envUrl = normalizeGasUrl(process.env.GAS_WEBAPP_URL || process.env.VITE_GAS_WEBAPP_URL || '');
  const envSecret = String(process.env.DRIVE_API_SECRET || '');
  const local = readLocalServerConfig();

  const webappUrl = envUrl || local.webappUrl || '';
  const apiToken = envSecret || local.apiToken || '';
  const source: 'env' | 'server-config' | 'none' = envUrl
    ? 'env'
    : local.webappUrl
    ? 'server-config'
    : 'none';

  return {
    webappUrl,
    apiToken,
    autoSync: local.autoSync,
    source,
  };
}

export function maskSecretUrl(url: string): string {
  if (!url) return '';
  const match = url.match(/^(https:\/\/script\.google\.com\/macros\/s\/)([A-Za-z0-9_-]+)(\/exec.*)$/);
  if (!match) return url;
  const id = match[2];
  if (id.length <= 12) return `${match[1]}***${match[3]}`;
  return `${match[1]}${id.slice(0, 8)}...${id.slice(-4)}${match[3]}`;
}

export async function forwardToGoogleAppsScript(params: {
  targetUrl?: string;
  action?: string;
  data?: unknown;
  apiToken?: string;
  token?: string;
  fileName?: string;
  nocache?: boolean | string;
  extraBody?: Record<string, unknown>;
  authHeader?: string;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const effectiveServer = resolveEffectiveServerConfig();
  const candidateUrl = String(params.targetUrl || effectiveServer.webappUrl || '').trim();
  const validation = validateGasUrl(candidateUrl);

  if (!validation.valid) {
    return {
      status: 400,
      body: {
        status: 'error',
        message: validation.error || 'URL do Google Apps Script inválida.',
      },
    };
  }

  const headerToken = params.authHeader
    ? params.authHeader.replace(/^Bearer\s+/i, '').trim()
    : '';

  const effectiveToken = String(
    params.apiToken || params.token || headerToken || effectiveServer.apiToken || ''
  ).trim();

  const action = String(params.action || 'get').trim();
  const isGetAction = [
    'ping',
    'test',
    'get',
    'GET_DATABASE',
    'list_files',
    'get_file',
    'get_credentials',
    'get_guie_sign',
  ].includes(action);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);

  try {
    let fetchUrl = validation.normalizedUrl;
    const fetchOptions: RequestInit = {
      redirect: 'follow',
      signal: controller.signal,
    };

    if (isGetAction) {
      const urlObj = new URL(validation.normalizedUrl);
      urlObj.searchParams.set('action', action);
      if (effectiveToken) urlObj.searchParams.set('token', effectiveToken);
      if (params.fileName) urlObj.searchParams.set('fileName', String(params.fileName));
      const folderParam = params.extraBody?.folder ?? params.extraBody?.category;
      if (folderParam) urlObj.searchParams.set('folder', String(folderParam));
      if (params.nocache === true || params.nocache === '1' || params.nocache === 'true') {
        urlObj.searchParams.set('nocache', '1');
      }
      urlObj.searchParams.set('t', String(Date.now()));
      fetchUrl = urlObj.toString();
      fetchOptions.method = 'GET';
      fetchOptions.headers = {
        Accept: 'application/json, text/plain, */*',
      };
    } else {
      fetchOptions.method = 'POST';
      fetchOptions.headers = {
        'Content-Type': 'text/plain;charset=utf-8',
        Accept: 'application/json, text/plain, */*',
      };

      const postPayload: Record<string, unknown> = {
        ...(params.extraBody || {}),
        action,
      };
      delete postPayload.targetUrl;
      if (params.data !== undefined) postPayload.data = params.data;
      if (params.fileName !== undefined) postPayload.fileName = params.fileName;
      if (effectiveToken && !postPayload.token) {
        postPayload.token = effectiveToken;
      }

      fetchOptions.body = JSON.stringify(postPayload);
    }

    const response = await fetch(fetchUrl, fetchOptions);
    clearTimeout(timeout);
    const rawText = await response.text();
    const trimmed = rawText.trim();

    if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html') || trimmed.includes('accounts.google.com')) {
      return {
        status: 502,
        body: {
          status: 'error',
          message:
            'O Google Apps Script retornou uma página HTML em vez de JSON. Verifique se a implantação está publicada como "App da Web", "Executar como: Eu" e "Quem tem acesso: Qualquer pessoa".',
        },
      };
    }

    try {
      const parsed = JSON.parse(trimmed);
      const httpCode = parsed?.status === 'unauthorized' ? 401 : response.ok ? 200 : response.status;
      return { status: httpCode, body: parsed };
    } catch {
      return {
        status: response.ok ? 200 : 502,
        body: {
          status: response.ok ? 'success' : 'error',
          raw: trimmed.slice(0, 2000),
          message: response.ok
            ? 'Resposta textual recebida do Apps Script.'
            : 'Resposta não-JSON recebida do Google Apps Script.',
        },
      };
    }
  } catch (err: any) {
    clearTimeout(timeout);
    const isTimeout = err?.name === 'AbortError';
    return {
      status: isTimeout ? 504 : 502,
      body: {
        status: 'error',
        message: isTimeout
          ? 'Tempo limite (35s) excedido ao aguardar o Google Apps Script.'
          : err?.message || 'Falha de comunicação com o servidor do Google.',
      },
    };
  }
}
