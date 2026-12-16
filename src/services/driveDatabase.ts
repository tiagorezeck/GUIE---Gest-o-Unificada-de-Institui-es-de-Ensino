import { GLOBAL_GAS_CONFIG } from '../config/gasConfig';
import {
  buildAuthHeaders,
  notifySessionExpired,
  tryRenewSessionTokenDetailed,
} from './sessionToken';

async function fetchJsonWithSessionRetry(
  url: string,
  buildInit: () => RequestInit
): Promise<{ res: Response; rawText: string; json: any | null }> {
  const exec = async () => {
    const res = await fetch(url, buildInit());
    const rawText = await res.text();
    let json: any | null = null;
    try {
      json = JSON.parse(rawText || '{}');
    } catch {
      json = null;
    }
    return { res, rawText, json };
  };

  const checkExpired = (a: { res: Response; json: any | null }) => {
    if (a.res.status !== 401) return false;
    const msg = String(a.json?.message || '').toLowerCase();
    return (
      a.json?.code === 'SESSION_EXPIRED' ||
      msg.includes('faça login') ||
      msg.includes('sessão expirada') ||
      msg.includes('autenticação necessária')
    );
  };

  let attempt = await exec();

  if (checkExpired(attempt)) {
    const renewStatus = await tryRenewSessionTokenDetailed(getEffectiveDriveUrl());
    if (renewStatus === 'renewed') {
      attempt = await exec();
      if (checkExpired(attempt)) {
        notifySessionExpired(attempt.json?.message);
      }
    } else if (renewStatus === 'unauthorized') {
      notifySessionExpired(attempt.json?.message);
    }
  }

  return attempt;
}

export type DriveFolderCategory =
  | 'imagens'
  | 'documentos'
  | 'contratos'
  | 'boletos'
  | 'apostilas'
  | 'exercicios'
  | 'correcoes'
  | 'midia';

export interface DriveFoldersMap {
  root?: string;
  rootUrl?: string;
  dataUrl?: string;
  planilhasUrl?: string;
  checkpointsUrl?: string;
  backupUrl?: string;
  arquivosUrl?: string;
  imagensUrl?: string;
  documentosUrl?: string;
  contratosUrl?: string;
  boletosUrl?: string;
  apostilasUrl?: string;
  exerciciosUrl?: string;
  correcoesUrl?: string;
  mediaUrl?: string;
}

export interface DriveEngineConfig {
  webappUrl: string;
  apiToken?: string;
  autoSync: boolean;
  manualOverride?: boolean;
  syncStatus?: 'connected' | 'syncing' | 'error' | 'disconnected';
  lastSyncTimestamp?: number;
  lastMessage?: string;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  spreadsheetId?: string;
  exportXlsxUrl?: string;
  folders?: DriveFoldersMap;
  securedWithToken?: boolean;
  version?: string;
}

export interface RuntimeServerConfig {
  webappUrl: string;
  hasToken: boolean;
  autoSync: boolean;
  source: 'env' | 'server-config' | 'global' | 'none';
  hydrated: boolean;
}

export interface SavedDriveProfile {
  id: string;
  label: string;
  webappUrl: string;
  apiToken?: string;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  exportXlsxUrl?: string;
  updatedAt: number;
}

export interface DriveFileEntry {
  id: string;
  name: string;
  folder?: string;
  category?: string;
  isRoot?: boolean;
  isSpreadsheet?: boolean;
  mimeType?: string;
  size: number;
  lastUpdated: number;
  url: string;
  downloadUrl?: string;
}

export function extractDriveFileId(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const str = String(rawUrl).trim();
  const dMatch = str.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/);
  if (dMatch) return dMatch[1];
  const idMatch = str.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  if (idMatch) return idMatch[1];
  return null;
}

export function buildDriveDownloadUrl(urlOrId?: string): string | null {
  if (!urlOrId) return null;
  const str = String(urlOrId).trim();
  if (!str || str === '#') return null;
  const id = /^[A-Za-z0-9_-]{15,}$/.test(str) ? str : extractDriveFileId(str);
  if (id) {
    return `https://drive.google.com/uc?export=download&id=${id}`;
  }
  return str;
}

const CONFIG_KEY = 'guie_drive_engine_config_v2';
const LEGACY_URL_KEY = 'sistema_escolar_apps_script_url';
const SAVED_DRIVES_KEY = 'sistema_escolar_saved_drives_v1';
const LAST_RUNTIME_ENV_URL_KEY = 'guie_last_runtime_env_url_v1';
const DIRECT_PROXY_SAFE_CHARS = 1_800_000;
const CHUNK_SLICE_CHARS = 1_500_000;

let sessionManualOverrideUrl = '';

let runtimeConfigState: RuntimeServerConfig = {
  webappUrl: normalizeGasUrl(GLOBAL_GAS_CONFIG.WEBAPP_URL),
  hasToken: Boolean(GLOBAL_GAS_CONFIG.API_TOKEN),
  autoSync: GLOBAL_GAS_CONFIG.AUTO_SYNC,
  source: GLOBAL_GAS_CONFIG.WEBAPP_URL ? 'global' : 'none',
  hydrated: false,
};

const configListeners = new Set<() => void>();
const runtimeListeners = new Set<() => void>();

function notifyConfigListeners() {
  configListeners.forEach((cb) => cb());
}

function notifyRuntimeListeners() {
  runtimeListeners.forEach((cb) => cb());
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (ev.key === CONFIG_KEY || ev.key === LEGACY_URL_KEY) {
      notifyConfigListeners();
    }
  });
}

export function normalizeGasUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/\/macros\/u\/\d+\/s\//i, '/macros/s/');
}

export function extractGasDeploymentId(rawUrl: string): string | null {
  const normalized = normalizeGasUrl(rawUrl);
  const match = normalized.match(/^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]+)\/exec$/i);
  return match ? match[1] : null;
}

export function validateGasUrlClient(rawUrl: string): {
  valid: boolean;
  normalizedUrl: string;
  error?: string;
} {
  const normalized = normalizeGasUrl(rawUrl);
  if (!normalized) {
    return { valid: false, normalizedUrl: '', error: 'Informe a URL do Web App do Google Apps Script.' };
  }
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:') {
      return { valid: false, normalizedUrl: normalized, error: 'A URL deve iniciar com https://' };
    }
    if (!['script.google.com', 'script.googleusercontent.com'].includes(parsed.hostname.toLowerCase())) {
      return { valid: false, normalizedUrl: normalized, error: 'A URL deve pertencer a script.google.com.' };
    }
    const lower = parsed.pathname.toLowerCase();
    if (lower.endsWith('/dev')) {
      return {
        valid: false,
        normalizedUrl: normalized,
        error: 'URL /dev não funciona em produção. Faça uma Nova Implantação e copie a URL terminada em /exec.',
      };
    }
    if (lower.includes('/edit') || lower.includes('/library/')) {
      return {
        valid: false,
        normalizedUrl: normalized,
        error: 'Este é o link do editor/biblioteca. Cole a URL pública do Web App terminada em /exec.',
      };
    }
    if (parsed.hostname.toLowerCase() === 'script.google.com' && !extractGasDeploymentId(normalized)) {
      return {
        valid: false,
        normalizedUrl: normalized,
        error: 'Formato esperado: https://script.google.com/macros/s/.../exec',
      };
    }
    return { valid: true, normalizedUrl: normalized };
  } catch {
    return { valid: false, normalizedUrl: normalized, error: 'Formato de URL inválido.' };
  }
}

export function subscribeDriveConfig(listener: () => void): () => void {
  configListeners.add(listener);
  return () => configListeners.delete(listener);
}

export function subscribeRuntimeConfig(listener: () => void): () => void {
  runtimeListeners.add(listener);
  return () => runtimeListeners.delete(listener);
}

export function getRuntimeServerConfig(): RuntimeServerConfig {
  return runtimeConfigState;
}

export async function hydrateRuntimeConfig(): Promise<RuntimeServerConfig> {
  try {
    const res = await fetch('/api/runtime-config', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      const serverUrl = normalizeGasUrl(json.webappUrl || '');
      const nextSource: RuntimeServerConfig['source'] = serverUrl
        ? json.source || 'env'
        : GLOBAL_GAS_CONFIG.WEBAPP_URL
        ? 'global'
        : 'none';

      runtimeConfigState = {
        webappUrl: serverUrl || normalizeGasUrl(GLOBAL_GAS_CONFIG.WEBAPP_URL),
        hasToken: Boolean(json.hasToken || GLOBAL_GAS_CONFIG.API_TOKEN),
        autoSync: json.autoSync !== false,
        source: nextSource,
        hydrated: true,
      };

      // Quando GAS_WEBAPP_URL estiver configurada no servidor (Vercel/env),
      // limpa eventual URL antiga presa no localStorage para nunca bloquear o banco oficial.
      if (serverUrl && nextSource === 'env' && typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(LAST_RUNTIME_ENV_URL_KEY, serverUrl);
          if (!sessionManualOverrideUrl) {
            const rawSaved = localStorage.getItem(CONFIG_KEY);
            const parsedSaved = rawSaved ? JSON.parse(rawSaved) : {};
            const cleaned = {
              ...parsedSaved,
              webappUrl: serverUrl,
              manualOverride: false,
            };
            localStorage.setItem(CONFIG_KEY, JSON.stringify(cleaned));
            localStorage.removeItem(LEGACY_URL_KEY);
          }
        } catch {
          // ignore localStorage errors
        }
      }

      notifyRuntimeListeners();
      notifyConfigListeners();
      return runtimeConfigState;
    }
  } catch {
    // Fallback offline/estático
  }
  runtimeConfigState = { ...runtimeConfigState, hydrated: true };
  notifyRuntimeListeners();
  return runtimeConfigState;
}

export function getDriveConfig(): DriveEngineConfig {
  const serverAuthoritativeUrl =
    runtimeConfigState.source === 'env' && runtimeConfigState.webappUrl
      ? normalizeGasUrl(runtimeConfigState.webappUrl)
      : '';

  try {
    const saved = localStorage.getItem(CONFIG_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      const legacyUrl = localStorage.getItem(LEGACY_URL_KEY) || '';
      const effectiveUrl = sessionManualOverrideUrl
        ? sessionManualOverrideUrl
        : serverAuthoritativeUrl || normalizeGasUrl(parsed.webappUrl || legacyUrl || runtimeConfigState.webappUrl || '');
      return {
        webappUrl: effectiveUrl,
        apiToken: parsed.apiToken || GLOBAL_GAS_CONFIG.API_TOKEN || '',
        autoSync: parsed.autoSync !== undefined ? Boolean(parsed.autoSync) : GLOBAL_GAS_CONFIG.AUTO_SYNC,
        manualOverride: Boolean(sessionManualOverrideUrl),
        syncStatus: parsed.syncStatus || 'disconnected',
        lastSyncTimestamp: parsed.lastSyncTimestamp,
        lastMessage: parsed.lastMessage,
        spreadsheetName: parsed.spreadsheetName,
        spreadsheetUrl: parsed.spreadsheetUrl,
        spreadsheetId: parsed.spreadsheetId,
        exportXlsxUrl: parsed.exportXlsxUrl,
        folders: parsed.folders,
        securedWithToken: parsed.securedWithToken,
        version: parsed.version,
      };
    }
  } catch {
    // ignore
  }

  const legacyUrl = sessionManualOverrideUrl
    ? sessionManualOverrideUrl
    : serverAuthoritativeUrl ||
      normalizeGasUrl(localStorage.getItem(LEGACY_URL_KEY) || runtimeConfigState.webappUrl || '');
  return {
    webappUrl: legacyUrl,
    apiToken: GLOBAL_GAS_CONFIG.API_TOKEN || '',
    autoSync: GLOBAL_GAS_CONFIG.AUTO_SYNC,
    syncStatus: 'disconnected',
  };
}

export function getEffectiveDriveUrl(): string {
  if (sessionManualOverrideUrl) {
    return sessionManualOverrideUrl;
  }
  if (runtimeConfigState.source === 'env' && runtimeConfigState.webappUrl) {
    return normalizeGasUrl(runtimeConfigState.webappUrl);
  }
  const localCfg = getDriveConfig();
  return normalizeGasUrl(localCfg.webappUrl || runtimeConfigState.webappUrl || GLOBAL_GAS_CONFIG.WEBAPP_URL || '');
}

export function hasValidCloudUrl(): boolean {
  const url = getEffectiveDriveUrl();
  if (!url) return false;
  return validateGasUrlClient(url).valid;
}

export function isCloudActive(): boolean {
  const cfg = getDriveConfig();
  return hasValidCloudUrl() && cfg.autoSync !== false;
}

export function saveDriveConfig(config: Partial<DriveEngineConfig>): DriveEngineConfig {
  const current = getDriveConfig();
  const nextUrl =
    config.webappUrl !== undefined ? normalizeGasUrl(config.webappUrl) : current.webappUrl;

  if (config.webappUrl !== undefined) {
    const serverEnvUrl =
      runtimeConfigState.source === 'env' ? normalizeGasUrl(runtimeConfigState.webappUrl) : '';
    if (!nextUrl || (serverEnvUrl && nextUrl === serverEnvUrl)) {
      sessionManualOverrideUrl = '';
    } else if (serverEnvUrl && nextUrl !== serverEnvUrl) {
      sessionManualOverrideUrl = nextUrl;
    }
  }

  const updated: DriveEngineConfig = {
    ...current,
    ...config,
    webappUrl: nextUrl,
    manualOverride: Boolean(sessionManualOverrideUrl),
  };
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(updated));
    if (nextUrl) {
      localStorage.setItem(LEGACY_URL_KEY, nextUrl);
    } else if (config.webappUrl === '') {
      localStorage.removeItem(LEGACY_URL_KEY);
    }
  } catch (e) {
    console.error('Failed to save drive config', e);
  }
  notifyConfigListeners();
  return updated;
}

export async function saveServerConfigOnBackend(payload: {
  webappUrl?: string;
  apiToken?: string;
  autoSync?: boolean;
}) {
  const { res, json } = await fetchJsonWithSessionRetry('/api/server-config', () => ({
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  }));
  if (!json) {
    throw new Error(
      `O servidor retornou uma resposta inesperada (HTTP ${res.status}). Verifique a implantação do backend ou configure GAS_WEBAPP_URL nas variáveis de ambiente.`
    );
  }
  if (!res.ok || json.status === 'error') {
    throw new Error(json.message || 'Falha ao salvar configuração no servidor.');
  }
  await hydrateRuntimeConfig();
  return json;
}

export const executeDriveRequest = async (payload: {
  targetUrl?: string;
  action: string;
  data?: any;
  apiToken?: string;
  fileName?: string;
  nocache?: boolean;
  extra?: Record<string, any>;
  keepalive?: boolean;
}) => {
  const effectiveUrl = normalizeGasUrl(payload.targetUrl || getEffectiveDriveUrl());
  if (!effectiveUrl) {
    throw new Error('URL do WebApp Google Apps Script não configurada.');
  }

  const check = validateGasUrlClient(effectiveUrl);
  if (!check.valid) {
    throw new Error(check.error || 'URL do Google Apps Script inválida.');
  }

  const localCfg = getDriveConfig();
  const effectiveToken = payload.apiToken !== undefined ? payload.apiToken : localCfg.apiToken;

  const requestBody = JSON.stringify({
    ...(payload.extra || {}),
    targetUrl: check.normalizedUrl,
    action: payload.action,
    data: payload.data,
    apiToken: effectiveToken || undefined,
    fileName: payload.fileName,
    nocache: payload.nocache,
  });

  // Navegadores impõem limite de 64 KB em requisições fetch com keepalive: true
  const bodyBytes =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(requestBody).length
      : requestBody.length;
  const canUseKeepalive = Boolean(payload.keepalive) && bodyBytes <= 60 * 1024;

  const { res, rawText, json: data } = await fetchJsonWithSessionRetry('/api/drive-proxy', () => ({
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    ...(canUseKeepalive ? { keepalive: true } : {}),
    body: requestBody,
  }));

  if (!data) {
    throw new Error(`Resposta inválida do proxy (${res.status}): ${rawText.slice(0, 180)}`);
  }

  if (!res.ok || data.status === 'error' || data.status === 'unauthorized') {
    throw new Error(data.message || `Falha na comunicação HTTP (${res.status}) com o Google Apps Script.`);
  }
  return data;
};

// 1. Testar Conexão / Ping
export const testDriveConnection = async (url?: string, token?: string) => {
  const res = await executeDriveRequest({
    targetUrl: url,
    action: 'ping',
    apiToken: token,
  });

  saveDriveConfig({
    ...(url ? { webappUrl: url } : {}),
    ...(token !== undefined ? { apiToken: token } : {}),
    syncStatus: 'connected',
    lastSyncTimestamp: Date.now(),
    lastMessage: res.message,
    spreadsheetName: res.spreadsheetName,
    spreadsheetUrl: res.spreadsheetUrl,
    spreadsheetId: res.spreadsheetId,
    exportXlsxUrl: res.exportXlsxUrl,
    folders: res.folders || undefined,
    securedWithToken: Boolean(res.securedWithToken),
    version: res.version,
  });

  return res;
};

async function directGasPostFallback(
  url: string,
  action: string,
  data: any,
  token?: string
): Promise<any> {
  const check = validateGasUrlClient(url);
  if (!check.valid) {
    throw new Error(check.error || 'URL do Google Apps Script inválida.');
  }
  const response = await fetch(check.normalizedUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    redirect: 'follow',
    body: JSON.stringify({
      action,
      data,
      ...(token ? { token } : {}),
    }),
  });
  const text = await response.text();
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Resposta inesperada do Google Apps Script (${response.status}).`);
  }
  if (!response.ok || parsed?.status === 'error' || parsed?.status === 'unauthorized') {
    throw new Error(parsed?.message || `Erro HTTP ${response.status} ao gravar direto no Apps Script.`);
  }
  return parsed;
}

// 2. Sincronizar / Salvar no Google Drive e Sheets (com envio automático em blocos acima de 1,8 MB)
export const pushToGoogleDrive = async (
  url: string | undefined,
  dbData: any,
  token?: string,
  options?: { keepalive?: boolean }
) => {
  const effectiveUrl = normalizeGasUrl(url || getEffectiveDriveUrl());
  const localCfg = getDriveConfig();
  const effectiveToken = token !== undefined ? token : localCfg.apiToken;
  const serialized = JSON.stringify(dbData || {});

  let res: any;
  if (serialized.length <= DIRECT_PROXY_SAFE_CHARS) {
    res = await executeDriveRequest({
      targetUrl: effectiveUrl,
      action: 'save',
      data: dbData,
      apiToken: effectiveToken,
      keepalive: options?.keepalive,
    });
  } else {
    const totalChunks = Math.ceil(serialized.length / CHUNK_SLICE_CHARS);
    const uploadId = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      for (let i = 0; i < totalChunks; i++) {
        const chunk = serialized.slice(i * CHUNK_SLICE_CHARS, (i + 1) * CHUNK_SLICE_CHARS);
        const chunkRes = await executeDriveRequest({
          targetUrl: effectiveUrl,
          action: 'save_chunk',
          apiToken: effectiveToken,
          extra: {
            uploadId,
            chunkIndex: i,
            totalChunks,
            chunk,
          },
        });
        if (i === totalChunks - 1) {
          res = chunkRes;
        }
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      const isLegacyScript = /save_chunk/i.test(msg) && /desconhecida|unknown/i.test(msg);
      if (isLegacyScript) {
        const canDirectBypass = !runtimeConfigState.hasToken || Boolean(effectiveToken);
        if (canDirectBypass) {
          res = await directGasPostFallback(effectiveUrl, 'save', dbData, effectiveToken || undefined);
        } else {
          throw new Error(
            'Seu banco passou de 1,8 MB e usa DRIVE_API_SECRET na Vercel. Atualize o código Code.gs no Google Apps Script para a versão v2.4-Cloud (em Configurações > Banco de Dados) para liberar envios ilimitados em blocos.'
          );
        }
      } else {
        throw err;
      }
    }
  }

  saveDriveConfig({
    syncStatus: 'connected',
    lastSyncTimestamp: Date.now(),
    lastMessage: res?.message,
    spreadsheetName: res?.spreadsheetName,
    spreadsheetUrl: res?.spreadsheetUrl,
    spreadsheetId: res?.spreadsheetId,
    exportXlsxUrl: res?.exportXlsxUrl,
  });

  return res;
};

async function directGasGetFallback(
  url: string,
  token?: string,
  nocache = true
): Promise<any> {
  const check = validateGasUrlClient(url);
  if (!check.valid) {
    throw new Error(check.error || 'URL do Google Apps Script inválida.');
  }
  const u = new URL(check.normalizedUrl);
  u.searchParams.set('action', 'get');
  if (nocache) u.searchParams.set('nocache', '1');
  if (token) u.searchParams.set('token', token);
  u.searchParams.set('t', String(Date.now()));
  const response = await fetch(u.toString(), { method: 'GET', redirect: 'follow' });
  const text = await response.text();
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Resposta inesperada ao ler direto do Apps Script (${response.status}).`);
  }
  if (!response.ok || parsed?.status === 'error' || parsed?.status === 'unauthorized') {
    throw new Error(parsed?.message || `Erro HTTP ${response.status} ao ler direto do Apps Script.`);
  }
  return parsed;
}

// 3. Puxar dados da Nuvem (sempre direto do Drive por padrão e em blocos se > 2,2 MB)
export const fetchFromGoogleDrive = async (
  url?: string,
  token?: string,
  options?: { nocache?: boolean }
) => {
  const effectiveUrl = normalizeGasUrl(url || getEffectiveDriveUrl());
  const localCfg = getDriveConfig();
  const effectiveToken = token !== undefined ? token : localCfg.apiToken;
  const useNoCache = options?.nocache !== false;

  const fetchOnce = async () => {
    const first = await executeDriveRequest({
      targetUrl: effectiveUrl,
      action: 'get',
      apiToken: effectiveToken,
      nocache: useNoCache,
    });

    if (first?.status !== 'chunked') {
      return first;
    }

    const totalChunks = Number(first.totalChunks || 1);
    const chunkSize = Number(first.chunkSize || CHUNK_SLICE_CHARS);
    const expectedRev = Number(first.rev || 0);
    const parts: string[] = [String(first.chunk || '')];

    for (let i = 1; i < totalChunks; i++) {
      const partRes = await executeDriveRequest({
        targetUrl: effectiveUrl,
        action: 'get_chunk',
        apiToken: effectiveToken,
        nocache: true,
        extra: {
          chunkIndex: i,
          chunkSize,
        },
      });
      if (expectedRev > 0 && Number(partRes?.rev || 0) !== expectedRev) {
        throw new Error('CHUNK_REV_CHANGED');
      }
      parts.push(String(partRes?.chunk || ''));
    }

    const parsedData = JSON.parse(parts.join('') || '{}');
    return {
      ...first,
      status: 'success',
      data: parsedData,
    };
  };

  let res: any;
  try {
    res = await fetchOnce();
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg === 'CHUNK_REV_CHANGED') {
      res = await fetchOnce();
    } else if (/413|payload|too large|body exceeded/i.test(msg)) {
      const canDirectBypass = !runtimeConfigState.hasToken || Boolean(effectiveToken);
      if (canDirectBypass) {
        res = await directGasGetFallback(effectiveUrl, effectiveToken || undefined, useNoCache);
      } else {
        throw new Error(
          'Seu banco no Drive passou de 4,5 MB (limite da Vercel) e usa DRIVE_API_SECRET. Atualize o código Code.gs no Google Apps Script para v2.4-Cloud (Configurações > Banco de Dados) para baixar em blocos ilimitados.'
        );
      }
    } else {
      throw err;
    }
  }

  saveDriveConfig({
    syncStatus: 'connected',
    lastSyncTimestamp: Date.now(),
    spreadsheetName: res.spreadsheetName,
    spreadsheetUrl: res.spreadsheetUrl,
    spreadsheetId: res.spreadsheetId,
    exportXlsxUrl: res.exportXlsxUrl,
  });

  return res;
};

// 4. Listar arquivos, checkpoints e pastas categorizadas do Drive
export const listDriveFiles = async (
  url?: string,
  token?: string,
  folderFilter?: DriveFolderCategory | 'database' | 'planilhas' | 'checkpoints' | 'backups' | 'all'
): Promise<{ files: DriveFileEntry[]; folders?: DriveFoldersMap }> => {
  const res = await executeDriveRequest({
    targetUrl: url,
    action: 'list_files',
    apiToken: token,
    extra: folderFilter && folderFilter !== 'all' ? { folder: folderFilter } : undefined,
  });
  if (res?.folders) {
    saveDriveConfig({ folders: { ...getDriveConfig().folders, ...res.folders } });
  }
  return res;
};

// 4B. Reset total de fábrica na nuvem (Planilha Sheets + database_root.json + Pastas do Drive + Checkpoints + Backups)
export interface CloudResetOptions {
  confirm: string;
  emptySnapshot: Record<string, any>;
  wipeFiles?: boolean;
  wipeCheckpoints?: boolean;
  wipeBackups?: boolean;
  wipeUsers?: boolean;
}

export interface CloudResetResult {
  status: string;
  cloudWiped?: boolean;
  legacyScriptFallback?: boolean;
  rev?: number;
  resetAt?: string;
  stats?: {
    sheetsCleared?: number;
    filesTrashed?: number;
    checkpointsTrashed?: number;
    backupsTrashed?: number;
    guieSignCleared?: boolean;
    credentialsCleared?: boolean;
  };
  folders?: DriveFoldersMap;
  message?: string;
}

export const resetGoogleDriveDatabase = async (
  options: CloudResetOptions
): Promise<CloudResetResult> => {
  const cfg = getDriveConfig();
  const effectiveUrl = getEffectiveDriveUrl();
  const requestBody = JSON.stringify({
    action: 'reset_all',
    confirm: options.confirm,
    targetUrl: effectiveUrl || undefined,
    apiToken: cfg.apiToken || undefined,
    data: options.emptySnapshot,
    wipeFiles: options.wipeFiles !== false,
    wipeCheckpoints: options.wipeCheckpoints !== false,
    wipeBackups: options.wipeBackups !== false,
    wipeUsers: options.wipeUsers === true,
  });

  const { res, json } = await fetchJsonWithSessionRetry('/api/drive-proxy', () => ({
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: requestBody,
  }));

  if (!json) {
    throw new Error(`Resposta inválida do servidor ao zerar o banco (${res.status}).`);
  }

  if (!res.ok || json.status === 'error') {
    throw new Error(json.message || `Falha ao zerar banco de dados (HTTP ${res.status}).`);
  }

  if (json.folders) {
    saveDriveConfig({
      folders: { ...cfg.folders, ...json.folders },
      lastSyncTimestamp: Date.now(),
      lastMessage: json.message || 'Banco de dados zerado.',
    });
  } else if (effectiveUrl) {
    saveDriveConfig({
      lastSyncTimestamp: Date.now(),
      lastMessage: json.message || 'Banco de dados zerado.',
    });
  }

  return json as CloudResetResult;
};

// 5. Baixar conteúdo de arquivo / checkpoint específico
export const fetchDriveFileContent = async (url: string | undefined, fileName: string, token?: string) => {
  return executeDriveRequest({ targetUrl: url, action: 'get_file', fileName, apiToken: token });
};

// 6. Criar Checkpoint Manual no Drive
export const createDriveCheckpoint = async (
  url: string | undefined,
  dbData?: any,
  token?: string,
  label?: string
) => {
  return executeDriveRequest({
    targetUrl: url,
    action: 'create_checkpoint',
    data: dbData,
    apiToken: token,
    extra: label ? { label } : undefined,
  });
};

// 7. Restaurar Checkpoint como Root
export const restoreDriveCheckpoint = async (url: string | undefined, fileName: string, token?: string) => {
  return executeDriveRequest({ targetUrl: url, action: 'set_as_root', fileName, apiToken: token });
};

// 8. Definir ou alterar API_SECRET diretamente no Google Apps Script
export const configureDriveApiSecret = async (
  url: string | undefined,
  newSecret: string,
  currentSecret?: string
) => {
  const res = await executeDriveRequest({
    targetUrl: url,
    action: 'SET_API_SECRET',
    apiToken: currentSecret || '',
    extra: { newSecret, currentSecret: currentSecret || '' },
  });

  saveDriveConfig({
    apiToken: newSecret,
    securedWithToken: Boolean(res.securedWithToken),
    lastMessage: res.message,
  });
  return res;
};

// 9. Upload de arquivo/mídia para qualquer pasta categorizada do Google Drive via proxy
export const uploadFileToGoogleDrive = async (
  url: string | undefined,
  payload: {
    folder: DriveFolderCategory;
    fileName: string;
    mimeType: string;
    base64Data: string;
  },
  token?: string
) => {
  return executeDriveRequest({
    targetUrl: url,
    action: 'uploadFile',
    apiToken: token,
    extra: payload,
  });
};

// 10. Perfis de Conexões Salvas (Multi-planilha / Multi-unidade)
export function getSavedDrives(): SavedDriveProfile[] {
  try {
    const raw = localStorage.getItem(SAVED_DRIVES_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveAndPinDriveProfile(profile: {
  label: string;
  webappUrl: string;
  apiToken?: string;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  exportXlsxUrl?: string;
}): SavedDriveProfile[] {
  const normalizedUrl = normalizeGasUrl(profile.webappUrl);
  const existing = getSavedDrives();
  const existingIdx = existing.findIndex((p) => normalizeGasUrl(p.webappUrl) === normalizedUrl);

  const entry: SavedDriveProfile = {
    id: existingIdx >= 0 ? existing[existingIdx].id : `drv-${Date.now()}`,
    label: profile.label.trim() || profile.spreadsheetName || 'Banco Google Drive',
    webappUrl: normalizedUrl,
    apiToken: profile.apiToken || '',
    spreadsheetName: profile.spreadsheetName,
    spreadsheetUrl: profile.spreadsheetUrl,
    exportXlsxUrl: profile.exportXlsxUrl,
    updatedAt: Date.now(),
  };

  if (existingIdx >= 0) {
    existing[existingIdx] = entry;
  } else {
    existing.unshift(entry);
  }

  try {
    localStorage.setItem(SAVED_DRIVES_KEY, JSON.stringify(existing));
  } catch {
    // ignore
  }
  return existing;
}

export function selectSavedDriveProfile(id: string): DriveEngineConfig | null {
  const found = getSavedDrives().find((p) => p.id === id);
  if (!found) return null;
  return saveDriveConfig({
    webappUrl: found.webappUrl,
    apiToken: found.apiToken || '',
    spreadsheetName: found.spreadsheetName,
    spreadsheetUrl: found.spreadsheetUrl,
    exportXlsxUrl: found.exportXlsxUrl,
    autoSync: true,
  });
}

export function removeSavedDriveProfile(id: string): SavedDriveProfile[] {
  const next = getSavedDrives().filter((p) => p.id !== id);
  try {
    localStorage.setItem(SAVED_DRIVES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
