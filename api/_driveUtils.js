import fs from 'fs';
import path from 'path';

const LOCAL_CONFIG_PATH = path.resolve(process.cwd(), 'server-config.json');
const TMP_CONFIG_PATH = path.resolve('/tmp', '.guie_data', 'server-config.json');
const CONFIG_PATH_CANDIDATES = [LOCAL_CONFIG_PATH, TMP_CONFIG_PATH];

const gDrive = globalThis;

export function normalizeGasUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/\/macros\/u\/\d+\/s\//i, '/macros/s/');
}

export function validateGasUrl(rawUrl) {
  const normalized = normalizeGasUrl(rawUrl);
  if (!normalized) {
    return { valid: false, normalizedUrl: '', error: 'URL do WebApp Google Apps Script não informada.' };
  }

  let parsed;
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

export function readLocalServerConfig() {
  for (const cfgPath of CONFIG_PATH_CANDIDATES) {
    try {
      if (fs.existsSync(cfgPath)) {
        const raw = fs.readFileSync(cfgPath, 'utf-8');
        const parsed = JSON.parse(raw);
        const result = {
          webappUrl: normalizeGasUrl(parsed.webappUrl || ''),
          apiToken: String(parsed.apiToken || ''),
          autoSync: parsed.autoSync !== false,
          updatedAt: parsed.updatedAt,
        };
        if (result.webappUrl || result.apiToken) {
          gDrive.__guieServerConfigCache = result;
          return result;
        }
      }
    } catch {
      // Try next candidate
    }
  }
  if (gDrive.__guieServerConfigCache && typeof gDrive.__guieServerConfigCache === 'object') {
    return { ...gDrive.__guieServerConfigCache };
  }
  return { webappUrl: '', apiToken: '', autoSync: true };
}

export function writeLocalServerConfig(next) {
  const current = readLocalServerConfig();
  const merged = {
    webappUrl: next.webappUrl !== undefined ? normalizeGasUrl(next.webappUrl) : current.webappUrl,
    apiToken: next.apiToken !== undefined ? String(next.apiToken) : current.apiToken,
    autoSync: next.autoSync !== undefined ? Boolean(next.autoSync) : current.autoSync,
    updatedAt: new Date().toISOString(),
  };

  gDrive.__guieServerConfigCache = merged;

  let savedToPermanentFile = false;
  for (const cfgPath of CONFIG_PATH_CANDIDATES) {
    try {
      fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
      fs.writeFileSync(cfgPath, JSON.stringify(merged, null, 2), 'utf-8');
      if (cfgPath === LOCAL_CONFIG_PATH) {
        savedToPermanentFile = true;
      }
      break;
    } catch {
      // Vercel root filesystem is read-only; falls back cleanly to /tmp
    }
  }

  return { savedToFile: savedToPermanentFile, config: merged };
}

export function resolveEffectiveServerConfig() {
  const envUrl = normalizeGasUrl(process.env.GAS_WEBAPP_URL || process.env.VITE_GAS_WEBAPP_URL || '');
  const envSecret = String(process.env.DRIVE_API_SECRET || '');
  const local = readLocalServerConfig();

  const webappUrl = envUrl || local.webappUrl || '';
  const apiToken = envSecret || local.apiToken || '';
  const source = envUrl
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

export function maskSecretUrl(url) {
  if (!url) return '';
  const match = url.match(/^(https:\/\/script\.google\.com\/macros\/s\/)([A-Za-z0-9_-]+)(\/exec.*)$/);
  if (!match) return url;
  const id = match[2];
  if (id.length <= 12) return `${match[1]}***${match[3]}`;
  return `${match[1]}${id.slice(0, 8)}...${id.slice(-4)}${match[3]}`;
}

function delayMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableGasResult(resObj, action, isGetAction) {
  if (!resObj) return true;
  if (resObj.status === 502 || resObj.status === 503 || resObj.status === 504 || resObj.status === 429) {
    // Only retry 504 on read actions or lock-busy messages so writes aren't blindly duplicated
    return isGetAction || resObj.status === 429 || resObj.status === 503;
  }
  const msg = String(resObj.body?.message || '').toLowerCase();
  if (msg.includes('servidor ocupado') || msg.includes('lock') || msg.includes('simultanea')) {
    return true;
  }
  if (isGetAction && action !== 'get_file' && msg.includes('falha de comunicação')) {
    return true;
  }
  return false;
}

export async function forwardToGoogleAppsScript(params) {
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

  const envToken = String(process.env.DRIVE_API_SECRET || '').trim();
  const reqToken = String(params.apiToken || params.token || headerToken || '').trim();
  const effectiveToken = envToken || reqToken || String(effectiveServer.apiToken || '').trim();

  const action = String(params.action || 'get').trim();
  const isGetAction = [
    'ping',
    'test',
    'get',
    'GET_DATABASE',
    'get_chunk',
    'reconstruct_from_sheets',
    'list_files',
    'get_file',
    'get_credentials',
    'get_guie_sign',
    'aa_ping',
    'aa_test',
    'aa_get',
    'aa_GET_DATABASE',
    'aa_GET_PUBLIC_BOOKING',
    'aa_GET_EVENT_BY_SLUG',
    'aa_list_files',
    'aa_get_file',
  ].includes(action);

  const requestTimeoutMs = isGetAction ? 30000 : 45000;
  const maxAttempts =
    isGetAction || action === 'save' || action === 'save_chunk' || action === 'aa_save' ? 2 : 1;

  const attemptOnce = async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);

    try {
      let fetchUrl = validation.normalizedUrl;
      const fetchOptions = {
        redirect: 'follow',
        signal: controller.signal,
      };

      if (isGetAction) {
        const urlObj = new URL(validation.normalizedUrl);
        urlObj.searchParams.set('action', action);
        if (effectiveToken) urlObj.searchParams.set('token', effectiveToken);
        if (params.fileName) urlObj.searchParams.set('fileName', String(params.fileName));
        if (params.extraBody?.slug) urlObj.searchParams.set('slug', String(params.extraBody.slug));
        if (params.extraBody?.module) urlObj.searchParams.set('module', String(params.extraBody.module));
        const folderParam = params.extraBody?.folder ?? params.extraBody?.category;
        if (folderParam) urlObj.searchParams.set('folder', String(folderParam));
        if (params.extraBody?.chunkIndex !== undefined) {
          urlObj.searchParams.set('chunkIndex', String(params.extraBody.chunkIndex));
        }
        if (params.extraBody?.chunkSize !== undefined) {
          urlObj.searchParams.set('chunkSize', String(params.extraBody.chunkSize));
        }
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

        const postPayload = {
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
    } catch (err) {
      clearTimeout(timeout);
      const isTimeout = err?.name === 'AbortError';
      return {
        status: isTimeout ? 504 : 502,
        body: {
          status: 'error',
          message: isTimeout
            ? `Tempo limite (${Math.round(requestTimeoutMs / 1000)}s) excedido ao aguardar o Google Apps Script.`
            : err?.message || 'Falha de comunicação com o servidor do Google.',
        },
      };
    }
  };

  let lastResult = await attemptOnce();
  for (let attempt = 1; attempt < maxAttempts; attempt++) {
    if (!isRetryableGasResult(lastResult, action, isGetAction)) {
      break;
    }
    await delayMs(800 + Math.floor(Math.random() * 500));
    lastResult = await attemptOnce();
  }
  return lastResult;
}

export async function fetchFullDatabaseSnapshotFromGas(params) {
  const first = await forwardToGoogleAppsScript({
    targetUrl: params?.targetUrl,
    action: 'get',
    apiToken: params?.apiToken,
    token: params?.token,
    nocache: params?.nocache !== false,
    authHeader: params?.authHeader,
  });

  if (
    first.status !== 200 ||
    !first.body ||
    first.body.status === 'error' ||
    first.body.status === 'unauthorized'
  ) {
    return {
      ok: false,
      status: first.status,
      hasDatabase: false,
      rev: 0,
      data: null,
      error: first.body?.message || 'Falha ao ler banco completo do Google Apps Script.',
    };
  }

  if (first.body.status === 'chunked') {
    const totalChunks = Number(first.body.totalChunks || 1);
    const chunkSize = Number(first.body.chunkSize || 1800000);
    const expectedRev = Number(first.body.rev || 0);
    const parts = [String(first.body.chunk || '')];

    for (let i = 1; i < totalChunks; i++) {
      const partRes = await forwardToGoogleAppsScript({
        targetUrl: params?.targetUrl,
        action: 'get_chunk',
        apiToken: params?.apiToken,
        token: params?.token,
        nocache: true,
        authHeader: params?.authHeader,
        extraBody: {
          chunkIndex: i,
          chunkSize,
        },
      });
      if (
        partRes.status !== 200 ||
        !partRes.body ||
        partRes.body.status === 'error' ||
        (expectedRev > 0 && Number(partRes.body.rev || 0) !== expectedRev)
      ) {
        return {
          ok: false,
          status: partRes.status || 502,
          hasDatabase: true,
          rev: expectedRev,
          data: null,
          error: partRes.body?.message || 'Falha ao montar blocos do banco completo.',
        };
      }
      parts.push(String(partRes.body.chunk || ''));
    }

    try {
      const parsed = JSON.parse(parts.join('') || '{}');
      return {
        ok: true,
        status: 200,
        hasDatabase: Boolean(first.body.hasDatabase),
        rev: Number(first.body.rev || parsed?._meta?.rev || 0),
        data: parsed && typeof parsed === 'object' ? parsed : {},
        body: first.body,
      };
    } catch {
      return {
        ok: false,
        status: 502,
        hasDatabase: true,
        rev: expectedRev,
        data: null,
        error: 'JSON corrompido ao montar blocos do Google Drive.',
      };
    }
  }

  const parsedData =
    first.body.data && typeof first.body.data === 'object' ? first.body.data : {};

  return {
    ok: true,
    status: 200,
    hasDatabase: Boolean(first.body.hasDatabase),
    rev: Number(first.body.rev || parsedData?._meta?.rev || 0),
    data: parsedData,
    body: first.body,
  };
}
