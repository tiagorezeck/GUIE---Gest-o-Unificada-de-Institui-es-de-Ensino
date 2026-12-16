import { GLOBAL_GAS_CONFIG } from '../config/gasConfig';
import {
  buildAuthHeaders,
  notifySessionExpired,
  tryRenewSessionTokenDetailed,
} from './sessionToken';
import {
  loadAppMetadataFromIndexedDB,
  saveAppMetadataToIndexedDB,
} from './offlineStorage';

async function fetchJsonWithSessionRetry(
  url: string,
  buildInit: () => RequestInit,
  targetUrlForRenewal?: string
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
    const renewStatus = await tryRenewSessionTokenDetailed(
      targetUrlForRenewal || getEffectiveDriveUrl(),
      getDriveConfig().apiToken
    );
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
  folders?: DriveFoldersMap;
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

export interface CachedCloudLinksEntry {
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  spreadsheetId?: string;
  exportXlsxUrl?: string;
  folders?: DriveFoldersMap;
  version?: string;
  updatedAt?: number;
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
const MANUAL_OVERRIDE_URL_KEY = 'guie_manual_override_url_v1';
const CLOUD_LINKS_MAP_KEY = 'guie_cloud_links_map_v1';

const IDB_CONFIG_BACKUP_KEY = 'drive_config_backup_v1';
const IDB_LINKS_MAP_KEY = 'drive_links_map_backup_v1';
const IDB_SAVED_DRIVES_KEY = 'saved_drives_backup_v1';

const DIRECT_PROXY_SAFE_CHARS = 1_800_000;
const CHUNK_SLICE_CHARS = 1_500_000;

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
    if (ev.key === CONFIG_KEY || ev.key === LEGACY_URL_KEY || ev.key === MANUAL_OVERRIDE_URL_KEY) {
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

function readPersistedManualOverrideUrl(): string {
  if (typeof localStorage === 'undefined') return '';
  try {
    const val = normalizeGasUrl(localStorage.getItem(MANUAL_OVERRIDE_URL_KEY) || '');
    if (val && validateGasUrlClient(val).valid) return val;
    const rawSaved = localStorage.getItem(CONFIG_KEY);
    if (rawSaved) {
      const parsed = JSON.parse(rawSaved);
      if (parsed?.manualOverride && parsed?.webappUrl) {
        const candidate = normalizeGasUrl(parsed.webappUrl);
        if (validateGasUrlClient(candidate).valid) return candidate;
      }
    }
  } catch {
    // ignore
  }
  return '';
}

function writePersistedManualOverrideUrl(url: string) {
  if (typeof localStorage === 'undefined') return;
  try {
    const clean = normalizeGasUrl(url);
    if (clean) {
      localStorage.setItem(MANUAL_OVERRIDE_URL_KEY, clean);
    } else {
      localStorage.removeItem(MANUAL_OVERRIDE_URL_KEY);
    }
  } catch {
    // ignore
  }
}

function readCloudLinksMap(): Record<string, CachedCloudLinksEntry> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CLOUD_LINKS_MAP_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getCachedLinksForUrl(url?: string): CachedCloudLinksEntry | undefined {
  const norm = normalizeGasUrl(url || '');
  if (!norm) return undefined;
  const map = readCloudLinksMap();
  return map[norm];
}

function persistCloudLinksForUrl(url: string | undefined, meta: Partial<DriveEngineConfig>) {
  const norm = normalizeGasUrl(url || '');
  if (!norm) return;
  const hasAny =
    Boolean(meta.spreadsheetUrl) ||
    Boolean(meta.exportXlsxUrl) ||
    Boolean(meta.spreadsheetId) ||
    Boolean(meta.spreadsheetName) ||
    Boolean(meta.folders && Object.keys(meta.folders).length > 0);
  if (!hasAny) return;

  try {
    const map = readCloudLinksMap();
    const prev = map[norm] || {};
    const mergedFolders =
      prev.folders || meta.folders
        ? { ...(prev.folders || {}), ...(meta.folders || {}) }
        : undefined;
    const nextEntry: CachedCloudLinksEntry = {
      spreadsheetName: meta.spreadsheetName || prev.spreadsheetName,
      spreadsheetUrl: meta.spreadsheetUrl || prev.spreadsheetUrl,
      spreadsheetId: meta.spreadsheetId || prev.spreadsheetId,
      exportXlsxUrl:
        meta.exportXlsxUrl ||
        prev.exportXlsxUrl ||
        (meta.spreadsheetId || prev.spreadsheetId
          ? `https://docs.google.com/spreadsheets/d/${meta.spreadsheetId || prev.spreadsheetId}/export?format=xlsx`
          : undefined),
      folders: mergedFolders,
      version: meta.version || prev.version,
      updatedAt: Date.now(),
    };
    map[norm] = nextEntry;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CLOUD_LINKS_MAP_KEY, JSON.stringify(map));
    }
    void saveAppMetadataToIndexedDB(IDB_LINKS_MAP_KEY, map);
  } catch {
    // ignore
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

export async function restoreDriveConfigFromIndexedDB(): Promise<DriveEngineConfig | null> {
  if (typeof window === 'undefined') return null;
  try {
    const [idbCfg, idbLinksMap, idbSaved] = await Promise.all([
      loadAppMetadataFromIndexedDB<DriveEngineConfig>(IDB_CONFIG_BACKUP_KEY),
      loadAppMetadataFromIndexedDB<Record<string, CachedCloudLinksEntry>>(IDB_LINKS_MAP_KEY),
      loadAppMetadataFromIndexedDB<SavedDriveProfile[]>(IDB_SAVED_DRIVES_KEY),
    ]);

    if (idbLinksMap && typeof localStorage !== 'undefined') {
      try {
        const currentMap = readCloudLinksMap();
        const mergedMap = { ...idbLinksMap, ...currentMap };
        localStorage.setItem(CLOUD_LINKS_MAP_KEY, JSON.stringify(mergedMap));
      } catch {
        // ignore
      }
    }

    if (Array.isArray(idbSaved) && idbSaved.length > 0 && typeof localStorage !== 'undefined') {
      try {
        const currentSaved = getSavedDrives();
        if (currentSaved.length === 0) {
          localStorage.setItem(SAVED_DRIVES_KEY, JSON.stringify(idbSaved));
        }
      } catch {
        // ignore
      }
    }

    if (idbCfg && typeof idbCfg === 'object') {
      const current = getDriveConfig();
      const restoredUrl = normalizeGasUrl(current.webappUrl || idbCfg.webappUrl || '');
      const needsRecovery =
        (!current.webappUrl && Boolean(idbCfg.webappUrl)) ||
        (!current.spreadsheetUrl && Boolean(idbCfg.spreadsheetUrl)) ||
        (!current.folders?.rootUrl && Boolean(idbCfg.folders?.rootUrl));

      if (needsRecovery) {
        const merged = saveDriveConfig({
          webappUrl: restoredUrl,
          apiToken: current.apiToken || idbCfg.apiToken || '',
          autoSync: current.autoSync !== undefined ? current.autoSync : idbCfg.autoSync,
          manualOverride: current.manualOverride ?? idbCfg.manualOverride,
          spreadsheetName: current.spreadsheetName || idbCfg.spreadsheetName,
          spreadsheetUrl: current.spreadsheetUrl || idbCfg.spreadsheetUrl,
          spreadsheetId: current.spreadsheetId || idbCfg.spreadsheetId,
          exportXlsxUrl: current.exportXlsxUrl || idbCfg.exportXlsxUrl,
          folders: { ...(idbCfg.folders || {}), ...(current.folders || {}) },
          version: current.version || idbCfg.version,
        });
        return merged;
      }
      return current;
    }
  } catch {
    // ignore IndexedDB errors
  }
  return null;
}

export async function hydrateRuntimeConfig(): Promise<RuntimeServerConfig> {
  await restoreDriveConfigFromIndexedDB().catch(() => null);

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
      // sincroniza caso NÃO haja uma escolha manual explícita do usuário neste navegador.
      if (serverUrl && nextSource === 'env' && typeof localStorage !== 'undefined') {
        try {
          const prevEnvUrl = normalizeGasUrl(localStorage.getItem(LAST_RUNTIME_ENV_URL_KEY) || '');
          localStorage.setItem(LAST_RUNTIME_ENV_URL_KEY, serverUrl);
          const manualOverride = readPersistedManualOverrideUrl();
          if (!manualOverride) {
            const rawSaved = localStorage.getItem(CONFIG_KEY);
            const parsedSaved = rawSaved ? JSON.parse(rawSaved) : {};
            const cachedLinks = getCachedLinksForUrl(serverUrl);
            const cleaned: DriveEngineConfig = {
              ...parsedSaved,
              webappUrl: serverUrl,
              autoSync: parsedSaved?.autoSync !== undefined ? Boolean(parsedSaved.autoSync) : true,
              manualOverride: false,
              spreadsheetName: parsedSaved?.spreadsheetName || cachedLinks?.spreadsheetName,
              spreadsheetUrl: parsedSaved?.spreadsheetUrl || cachedLinks?.spreadsheetUrl,
              spreadsheetId: parsedSaved?.spreadsheetId || cachedLinks?.spreadsheetId,
              exportXlsxUrl: parsedSaved?.exportXlsxUrl || cachedLinks?.exportXlsxUrl,
              folders: parsedSaved?.folders || cachedLinks?.folders,
            };
            // Se o admin alterou GAS_WEBAPP_URL na Vercel, preserva links novos apenas se pertencerem ao novo script
            if (prevEnvUrl && prevEnvUrl !== serverUrl) {
              cleaned.spreadsheetUrl = cachedLinks?.spreadsheetUrl;
              cleaned.spreadsheetId = cachedLinks?.spreadsheetId;
              cleaned.spreadsheetName = cachedLinks?.spreadsheetName;
              cleaned.exportXlsxUrl = cachedLinks?.exportXlsxUrl;
              cleaned.folders = cachedLinks?.folders;
            }
            localStorage.setItem(CONFIG_KEY, JSON.stringify(cleaned));
            localStorage.setItem(LEGACY_URL_KEY, serverUrl);
            void saveAppMetadataToIndexedDB(IDB_CONFIG_BACKUP_KEY, cleaned);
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
    // Fallback offline/estático: mantém URL e links salvos localmente em localStorage/IndexedDB
  }
  runtimeConfigState = { ...runtimeConfigState, hydrated: true };
  notifyRuntimeListeners();
  return runtimeConfigState;
}

export function getDriveConfig(): DriveEngineConfig {
  const manualOverrideUrl = readPersistedManualOverrideUrl();
  const serverAuthoritativeUrl =
    runtimeConfigState.source === 'env' && runtimeConfigState.webappUrl
      ? normalizeGasUrl(runtimeConfigState.webappUrl)
      : '';

  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(CONFIG_KEY) : null;
    if (saved) {
      const parsed = JSON.parse(saved);
      const legacyUrl = typeof localStorage !== 'undefined' ? localStorage.getItem(LEGACY_URL_KEY) || '' : '';
      const effectiveUrl = manualOverrideUrl
        ? manualOverrideUrl
        : serverAuthoritativeUrl || normalizeGasUrl(parsed.webappUrl || legacyUrl || runtimeConfigState.webappUrl || '');
      const cachedLinks = getCachedLinksForUrl(effectiveUrl);

      return {
        webappUrl: effectiveUrl,
        apiToken: parsed.apiToken || GLOBAL_GAS_CONFIG.API_TOKEN || '',
        autoSync: parsed.autoSync !== undefined ? Boolean(parsed.autoSync) : GLOBAL_GAS_CONFIG.AUTO_SYNC,
        manualOverride: Boolean(manualOverrideUrl),
        syncStatus: parsed.syncStatus || 'disconnected',
        lastSyncTimestamp: parsed.lastSyncTimestamp,
        lastMessage: parsed.lastMessage,
        spreadsheetName: parsed.spreadsheetName || cachedLinks?.spreadsheetName,
        spreadsheetUrl: parsed.spreadsheetUrl || cachedLinks?.spreadsheetUrl,
        spreadsheetId: parsed.spreadsheetId || cachedLinks?.spreadsheetId,
        exportXlsxUrl: parsed.exportXlsxUrl || cachedLinks?.exportXlsxUrl,
        folders: parsed.folders || cachedLinks?.folders,
        securedWithToken: parsed.securedWithToken,
        version: parsed.version || cachedLinks?.version,
      };
    }
  } catch {
    // ignore
  }

  const rawLegacy = typeof localStorage !== 'undefined' ? localStorage.getItem(LEGACY_URL_KEY) || '' : '';
  const legacyUrl = manualOverrideUrl
    ? manualOverrideUrl
    : serverAuthoritativeUrl ||
      normalizeGasUrl(rawLegacy || runtimeConfigState.webappUrl || GLOBAL_GAS_CONFIG.WEBAPP_URL || '');
  const cachedLinks = getCachedLinksForUrl(legacyUrl);

  return {
    webappUrl: legacyUrl,
    apiToken: GLOBAL_GAS_CONFIG.API_TOKEN || '',
    autoSync: GLOBAL_GAS_CONFIG.AUTO_SYNC,
    manualOverride: Boolean(manualOverrideUrl),
    syncStatus: 'disconnected',
    spreadsheetName: cachedLinks?.spreadsheetName,
    spreadsheetUrl: cachedLinks?.spreadsheetUrl,
    spreadsheetId: cachedLinks?.spreadsheetId,
    exportXlsxUrl: cachedLinks?.exportXlsxUrl,
    folders: cachedLinks?.folders,
    version: cachedLinks?.version,
  };
}

export function getEffectiveDriveUrl(): string {
  const manualOverrideUrl = readPersistedManualOverrideUrl();
  if (manualOverrideUrl) {
    return manualOverrideUrl;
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

  let nextManualOverride = Boolean(current.manualOverride);
  if (config.webappUrl !== undefined) {
    const serverEnvUrl =
      runtimeConfigState.source === 'env' ? normalizeGasUrl(runtimeConfigState.webappUrl) : '';
    if (!nextUrl || config.manualOverride === false || (serverEnvUrl && nextUrl === serverEnvUrl)) {
      writePersistedManualOverrideUrl('');
      nextManualOverride = false;
    } else if (serverEnvUrl && nextUrl !== serverEnvUrl) {
      writePersistedManualOverrideUrl(nextUrl);
      nextManualOverride = true;
    } else if (config.manualOverride === true) {
      writePersistedManualOverrideUrl(nextUrl);
      nextManualOverride = true;
    }
  } else if (config.manualOverride === false) {
    writePersistedManualOverrideUrl('');
    nextManualOverride = false;
  }

  const cachedForUrl = getCachedLinksForUrl(nextUrl);
  const mergedFolders =
    config.folders || current.folders || cachedForUrl?.folders
      ? {
          ...(cachedForUrl?.folders || {}),
          ...(current.folders || {}),
          ...(config.folders || {}),
        }
      : undefined;

  const updated: DriveEngineConfig = {
    ...current,
    ...config,
    webappUrl: nextUrl,
    manualOverride: nextManualOverride,
    spreadsheetName: config.spreadsheetName ?? current.spreadsheetName ?? cachedForUrl?.spreadsheetName,
    spreadsheetUrl: config.spreadsheetUrl ?? current.spreadsheetUrl ?? cachedForUrl?.spreadsheetUrl,
    spreadsheetId: config.spreadsheetId ?? current.spreadsheetId ?? cachedForUrl?.spreadsheetId,
    exportXlsxUrl: config.exportXlsxUrl ?? current.exportXlsxUrl ?? cachedForUrl?.exportXlsxUrl,
    folders: mergedFolders,
    version: config.version ?? current.version ?? cachedForUrl?.version,
  };

  persistCloudLinksForUrl(nextUrl, updated);

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(updated));
      if (nextUrl) {
        localStorage.setItem(LEGACY_URL_KEY, nextUrl);
      } else if (config.webappUrl === '') {
        localStorage.removeItem(LEGACY_URL_KEY);
      }
    }
  } catch (e) {
    console.error('Failed to save drive config', e);
  }

  void saveAppMetadataToIndexedDB(IDB_CONFIG_BACKUP_KEY, updated);
  notifyConfigListeners();
  return updated;
}

export async function saveServerConfigOnBackend(payload: {
  webappUrl?: string;
  apiToken?: string;
  autoSync?: boolean;
}) {
  const targetForHeader = normalizeGasUrl(payload.webappUrl || getEffectiveDriveUrl());
  const { res, json } = await fetchJsonWithSessionRetry(
    '/api/server-config',
    () => ({
      method: 'POST',
      headers: buildAuthHeaders({
        'Content-Type': 'application/json',
        ...(targetForHeader ? { 'X-Guie-Target-Url': targetForHeader } : {}),
      }),
      credentials: 'include',
      body: JSON.stringify(payload),
    }),
    targetForHeader
  );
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

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const DIRECT_FALLBACK_GET_ACTIONS = new Set([
  'ping',
  'test',
  'get',
  'GET_DATABASE',
  'get_chunk',
  'reconstruct_from_sheets',
  'list_files',
  'get_file',
]);

const DIRECT_FALLBACK_POST_ACTIONS = new Set([
  'save',
  'save_chunk',
  'create_checkpoint',
  'uploadFile',
]);

async function directGasRequestFallback(payload: {
  url: string;
  action: string;
  data?: any;
  token?: string;
  fileName?: string;
  nocache?: boolean;
  extra?: Record<string, any>;
}): Promise<any> {
  const check = validateGasUrlClient(payload.url);
  if (!check.valid) {
    throw new Error(check.error || 'URL do Google Apps Script inválida.');
  }

  if (DIRECT_FALLBACK_GET_ACTIONS.has(payload.action)) {
    const u = new URL(check.normalizedUrl);
    u.searchParams.set('action', payload.action);
    if (payload.token) u.searchParams.set('token', payload.token);
    if (payload.fileName) u.searchParams.set('fileName', String(payload.fileName));
    const folderParam = payload.extra?.folder ?? payload.extra?.category;
    if (folderParam) u.searchParams.set('folder', String(folderParam));
    if (payload.extra?.chunkIndex !== undefined) {
      u.searchParams.set('chunkIndex', String(payload.extra.chunkIndex));
    }
    if (payload.extra?.chunkSize !== undefined) {
      u.searchParams.set('chunkSize', String(payload.extra.chunkSize));
    }
    if (payload.nocache) u.searchParams.set('nocache', '1');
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

  const response = await fetch(check.normalizedUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    redirect: 'follow',
    body: JSON.stringify({
      ...(payload.extra || {}),
      action: payload.action,
      ...(payload.data !== undefined ? { data: payload.data } : {}),
      ...(payload.fileName !== undefined ? { fileName: payload.fileName } : {}),
      ...(payload.token ? { token: payload.token } : {}),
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

function captureMetadataFromResponse(url: string, res: any) {
  if (!res || typeof res !== 'object') return;
  const hasMeta =
    Boolean(res.spreadsheetUrl) ||
    Boolean(res.spreadsheetId) ||
    Boolean(res.spreadsheetName) ||
    Boolean(res.exportXlsxUrl) ||
    Boolean(res.folders);
  if (!hasMeta) return;

  saveDriveConfig({
    ...(url ? { webappUrl: url } : {}),
    ...(res.spreadsheetName ? { spreadsheetName: res.spreadsheetName } : {}),
    ...(res.spreadsheetUrl ? { spreadsheetUrl: res.spreadsheetUrl } : {}),
    ...(res.spreadsheetId ? { spreadsheetId: res.spreadsheetId } : {}),
    ...(res.exportXlsxUrl ? { exportXlsxUrl: res.exportXlsxUrl } : {}),
    ...(res.folders ? { folders: res.folders } : {}),
    ...(res.version ? { version: res.version } : {}),
  });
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

  const isRetryable = (status: number, errMsg: string) => {
    const low = errMsg.toLowerCase();
    if (low.includes('servidor ocupado') || low.includes('simultanea') || low.includes('lock')) {
      return true;
    }
    return status === 429 || status === 502 || status === 503 || status === 504;
  };

  let lastError: Error | null = null;
  let lastHttpStatus = 0;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { res, rawText, json: data } = await fetchJsonWithSessionRetry(
        '/api/drive-proxy',
        () => ({
          method: 'POST',
          headers: buildAuthHeaders({
            'Content-Type': 'application/json',
            'X-Guie-Target-Url': check.normalizedUrl,
          }),
          credentials: 'include',
          ...(canUseKeepalive ? { keepalive: true } : {}),
          body: requestBody,
        }),
        check.normalizedUrl
      );

      lastHttpStatus = res.status;

      if (!data) {
        lastError = new Error(`Resposta inválida do proxy (${res.status}): ${rawText.slice(0, 180)}`);
        if (attempt === 0 && (res.status === 502 || res.status === 503 || res.status === 504)) {
          await delayMs(700);
          continue;
        }
        break;
      }

      if (!res.ok || data.status === 'error' || data.status === 'unauthorized') {
        const msg =
          data.message || `Falha na comunicação HTTP (${res.status}) com o Google Apps Script.`;
        lastError = new Error(msg);
        if (attempt === 0 && res.status !== 401 && isRetryable(res.status, msg)) {
          await delayMs(900);
          continue;
        }
        break;
      }

      captureMetadataFromResponse(check.normalizedUrl, data);
      return data;
    } catch (netErr: any) {
      lastHttpStatus = 0;
      lastError = netErr instanceof Error ? netErr : new Error(String(netErr || 'Falha de rede.'));
      if (attempt === 0 && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        await delayMs(700);
        continue;
      }
    }
  }

  // Fallback direto browser -> Google Apps Script se o proxy (/api/drive-proxy) sofreu 504 timeout
  // da Vercel (10s Hobby), 502 ou erro de rede temporário, mantendo dados 100% operacionais.
  const errMsg = String(lastError?.message || '');
  const canTryDirect =
    (DIRECT_FALLBACK_GET_ACTIONS.has(payload.action) ||
      DIRECT_FALLBACK_POST_ACTIONS.has(payload.action)) &&
    (!runtimeConfigState.hasToken || Boolean(effectiveToken)) &&
    lastHttpStatus !== 401 &&
    lastHttpStatus !== 403 &&
    !/401|unauthorized|sessão expirada|faça login|apenas administradores/i.test(errMsg) &&
    (lastHttpStatus === 504 ||
      lastHttpStatus === 502 ||
      lastHttpStatus === 503 ||
      lastHttpStatus === 404 ||
      lastHttpStatus === 0 ||
      /tempo limite|timeout|504|502|failed to fetch|network|servidor ocupado/i.test(errMsg));

  if (canTryDirect) {
    try {
      const directData = await directGasRequestFallback({
        url: check.normalizedUrl,
        action: payload.action,
        data: payload.data,
        token: effectiveToken || undefined,
        fileName: payload.fileName,
        nocache: payload.nocache,
        extra: payload.extra,
      });
      captureMetadataFromResponse(check.normalizedUrl, directData);
      return directData;
    } catch {
      // Keep original proxy error if direct fallback also fails
    }
  }

  throw lastError || new Error('Falha na comunicação com o Google Apps Script.');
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

// 2. Sincronizar / Salvar no Google Drive e Sheets (com envio automático em blocos acima de 1,8 MB)
export const pushToGoogleDrive = async (
  url: string | undefined,
  dbData: any,
  token?: string,
  options?: { keepalive?: boolean; allowEmptyOverwrite?: boolean }
) => {
  const effectiveUrl = normalizeGasUrl(url || getEffectiveDriveUrl());
  const localCfg = getDriveConfig();
  const effectiveToken = token !== undefined ? token : localCfg.apiToken;
  const serialized = JSON.stringify(dbData || {});
  const extraSaveFlags = options?.allowEmptyOverwrite ? { allowEmptyOverwrite: true } : undefined;

  let res: any;
  if (serialized.length <= DIRECT_PROXY_SAFE_CHARS) {
    res = await executeDriveRequest({
      targetUrl: effectiveUrl,
      action: 'save',
      data: dbData,
      apiToken: effectiveToken,
      keepalive: options?.keepalive,
      extra: extraSaveFlags,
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
            ...(i === totalChunks - 1 && extraSaveFlags ? extraSaveFlags : {}),
          },
        });
        if (i === totalChunks - 1) {
          res = chunkRes;
        }
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      const isLegacyOrProxyLimit =
        (/save_chunk/i.test(msg) && /desconhecida|unknown/i.test(msg)) ||
        /413|payload|too large|body exceeded|504|timeout|tempo limite/i.test(msg);
      if (isLegacyOrProxyLimit) {
        const canDirectBypass = !runtimeConfigState.hasToken || Boolean(effectiveToken);
        if (canDirectBypass) {
          res = await directGasRequestFallback({
            url: effectiveUrl,
            action: 'save',
            data: dbData,
            token: effectiveToken || undefined,
            extra: extraSaveFlags,
          });
        } else if (/save_chunk/i.test(msg)) {
          throw new Error(
            'Seu banco passou de 1,8 MB e usa DRIVE_API_SECRET na Vercel. Atualize o código Code.gs no Google Apps Script para a versão v2.5-Cloud (em Configurações > Banco de Dados) para liberar envios ilimitados em blocos.'
          );
        } else {
          throw err;
        }
      } else {
        throw err;
      }
    }
  }

  saveDriveConfig({
    ...(effectiveUrl ? { webappUrl: effectiveUrl } : {}),
    syncStatus: 'connected',
    lastSyncTimestamp: Date.now(),
    lastMessage: res?.message,
    spreadsheetName: res?.spreadsheetName,
    spreadsheetUrl: res?.spreadsheetUrl,
    spreadsheetId: res?.spreadsheetId,
    exportXlsxUrl: res?.exportXlsxUrl,
    ...(res?.folders ? { folders: res.folders } : {}),
  });

  return res;
};

async function directGasGetFallback(
  url: string,
  token?: string,
  nocache = true
): Promise<any> {
  return directGasRequestFallback({ url, action: 'get', token, nocache });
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
    } else if (/413|payload|too large|body exceeded|504|timeout|tempo limite/i.test(msg)) {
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
    ...(effectiveUrl ? { webappUrl: effectiveUrl } : {}),
    syncStatus: 'connected',
    lastSyncTimestamp: Date.now(),
    spreadsheetName: res.spreadsheetName,
    spreadsheetUrl: res.spreadsheetUrl,
    spreadsheetId: res.spreadsheetId,
    exportXlsxUrl: res.exportXlsxUrl,
    ...(res.folders ? { folders: res.folders } : {}),
  });

  return res;
};

// 3B. Reconstruir database_root.json e puxar dados diretamente da Planilha Google Sheets populada
export const reconstructDatabaseFromSheets = async (url?: string, token?: string) => {
  const effectiveUrl = normalizeGasUrl(url || getEffectiveDriveUrl());
  const localCfg = getDriveConfig();
  const effectiveToken = token !== undefined ? token : localCfg.apiToken;

  const first = await executeDriveRequest({
    targetUrl: effectiveUrl,
    action: 'reconstruct_from_sheets',
    apiToken: effectiveToken,
    nocache: true,
  });

  let finalRes = first;
  if (first?.status === 'chunked') {
    const totalChunks = Number(first.totalChunks || 1);
    const chunkSize = Number(first.chunkSize || CHUNK_SLICE_CHARS);
    const parts: string[] = [String(first.chunk || '')];
    for (let i = 1; i < totalChunks; i++) {
      const partRes = await executeDriveRequest({
        targetUrl: effectiveUrl,
        action: 'get_chunk',
        apiToken: effectiveToken,
        nocache: true,
        extra: { chunkIndex: i, chunkSize },
      });
      parts.push(String(partRes?.chunk || ''));
    }
    const parsedData = JSON.parse(parts.join('') || '{}');
    finalRes = {
      ...first,
      status: 'success',
      data: parsedData,
    };
  }

  saveDriveConfig({
    ...(effectiveUrl ? { webappUrl: effectiveUrl } : {}),
    syncStatus: 'connected',
    lastSyncTimestamp: Date.now(),
    lastMessage: finalRes?.message,
    spreadsheetName: finalRes?.spreadsheetName,
    spreadsheetUrl: finalRes?.spreadsheetUrl,
    spreadsheetId: finalRes?.spreadsheetId,
    exportXlsxUrl: finalRes?.exportXlsxUrl,
    ...(finalRes?.folders ? { folders: finalRes.folders } : {}),
  });

  return finalRes;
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

  const { res, json } = await fetchJsonWithSessionRetry(
    '/api/drive-proxy',
    () => ({
      method: 'POST',
      headers: buildAuthHeaders({
        'Content-Type': 'application/json',
        ...(effectiveUrl ? { 'X-Guie-Target-Url': effectiveUrl } : {}),
      }),
      credentials: 'include',
      body: requestBody,
    }),
    effectiveUrl
  );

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
  folders?: DriveFoldersMap;
}): SavedDriveProfile[] {
  const normalizedUrl = normalizeGasUrl(profile.webappUrl);
  const existing = getSavedDrives();
  const existingIdx = existing.findIndex((p) => normalizeGasUrl(p.webappUrl) === normalizedUrl);
  const cached = getCachedLinksForUrl(normalizedUrl);

  const entry: SavedDriveProfile = {
    id: existingIdx >= 0 ? existing[existingIdx].id : `drv-${Date.now()}`,
    label: profile.label.trim() || profile.spreadsheetName || 'Banco Google Drive',
    webappUrl: normalizedUrl,
    apiToken: profile.apiToken || '',
    spreadsheetName: profile.spreadsheetName || cached?.spreadsheetName,
    spreadsheetUrl: profile.spreadsheetUrl || cached?.spreadsheetUrl,
    exportXlsxUrl: profile.exportXlsxUrl || cached?.exportXlsxUrl,
    folders: profile.folders || cached?.folders,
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
  void saveAppMetadataToIndexedDB(IDB_SAVED_DRIVES_KEY, existing);
  return existing;
}

export function selectSavedDriveProfile(id: string): DriveEngineConfig | null {
  const found = getSavedDrives().find((p) => p.id === id);
  if (!found) return null;
  return saveDriveConfig({
    webappUrl: found.webappUrl,
    apiToken: found.apiToken || '',
    manualOverride: true,
    spreadsheetName: found.spreadsheetName,
    spreadsheetUrl: found.spreadsheetUrl,
    exportXlsxUrl: found.exportXlsxUrl,
    folders: found.folders,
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
  void saveAppMetadataToIndexedDB(IDB_SAVED_DRIVES_KEY, next);
  return next;
}
