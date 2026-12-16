import { useEffect, useState } from 'react';
import {
  buildDriveDownloadUrl,
  DriveFolderCategory,
  getDriveConfig,
  getEffectiveDriveUrl,
  isCloudActive,
  uploadFileToGoogleDrive,
  validateGasUrlClient,
} from './driveDatabase';
import {
  buildExcelBufferFromSnapshot,
  GOOGLE_SHEETS_TAB_MAP,
  parseSnapshotFromExcelBuffer,
} from '../utils/sheetsTemplateExport';

export type OfflineMediaCategory = Exclude<DriveFolderCategory, 'midia'>;

export const OFFLINE_CATEGORIES: {
  id: OfflineMediaCategory;
  label: string;
  driveFolderName: string;
  description: string;
}[] = [
  {
    id: 'imagens',
    label: 'Imagens & Fotos',
    driveFolderName: 'Imagens',
    description: 'Fotos da equipe, fotos dos alunos e logotipo da instituição.',
  },
  {
    id: 'documentos',
    label: 'Documentos',
    driveFolderName: 'Documentos',
    description: 'Declarações escolares, históricos, atestados e comprovantes.',
  },
  {
    id: 'contratos',
    label: 'Contratos',
    driveFolderName: 'Contratos',
    description: 'Contratos educacionais, aditivos e minutas assinadas.',
  },
  {
    id: 'boletos',
    label: 'Boletos',
    driveFolderName: 'Boletos',
    description: 'Carnês, boletos bancários e segunda via em PDF.',
  },
  {
    id: 'apostilas',
    label: 'Apostilas',
    driveFolderName: 'Apostilas',
    description: 'PDFs, áudios e slides para download direto no Portal do Aluno.',
  },
  {
    id: 'exercicios',
    label: 'Exercícios',
    driveFolderName: 'Exercicios',
    description: 'Atividades e listas anexadas pelos professores.',
  },
  {
    id: 'correcoes',
    label: 'Correções & Entregas',
    driveFolderName: 'Correcoes',
    description: 'Arquivos enviados pelos alunos nas tarefas e devolutivas.',
  },
];

export interface PatchRecordTarget {
  collection:
    | 'colaboradores'
    | 'students'
    | 'schoolInfo'
    | 'studyMaterials'
    | 'assignments'
    | 'submissions'
    | 'rhDocuments';
  recordId: string;
  field: string;
  downloadField?: string;
  driveFileIdField?: string;
}

export interface StoredMediaEntry {
  mediaId: string;
  category: OfflineMediaCategory;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  createdAt: number;
  syncedDriveUrl?: string;
  syncedDownloadUrl?: string;
  driveFileId?: string;
}

export interface SyncOutboxItem {
  id: string;
  kind: 'media_upload';
  mediaId: string;
  category: OfflineMediaCategory;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: number;
  attempts: number;
  lastError?: string;
  patchTarget?: PatchRecordTarget;
}

export interface OfflineStorageStatus {
  isOnline: boolean;
  storageMode: 'desktop-folder' | 'opfs-vault' | 'indexeddb';
  desktopFolderName: string | null;
  desktopPermissionState: 'granted' | 'prompt' | 'denied' | 'none';
  supportsDesktopPicker: boolean;
  supportsOpfs: boolean;
  pendingUploadsCount: number;
  pendingDatabaseSync: boolean;
  cachedMediaCount: number;
  categoryCounts: Record<string, number>;
  isFlushing: boolean;
  lastFlushTimestamp: number | null;
  lastLocalWriteTimestamp: number | null;
  lastXlsxWriteTimestamp: number | null;
  hasLocalSheetsXlsx: boolean;
  localCheckpointsCount: number;
  lastError: string | null;
}

export const LOCAL_SHEETS_XLSX_FILENAME = 'GUIE_ESCOLAR_DATABASE_SHEETS.xlsx';
export const LOCAL_SHEETS_JSON_FILENAME = 'tabelas_sheets.json';
export type LocalArtifactFolder = 'Planilhas' | 'Checkpoints' | 'BackupsLocais' | 'root';

export interface LocalArtifactFileEntry {
  folder: LocalArtifactFolder;
  fileName: string;
  kind: 'xlsx' | 'json';
  size: number;
  lastModified: number;
}

const IDB_NAME = 'sistema_escolar_offline_db';
const IDB_VERSION = 3;
const STORE_HANDLES = 'handles';
const STORE_MEDIA = 'media_blobs';
const STORE_QUEUE = 'sync_queue';
const STORE_COLLECTIONS = 'collections_cache';
const STORE_LOCAL_BACKUPS = 'local_backups';
const DIR_HANDLE_KEY = 'desktop_dir_handle';
const DB_DIRTY_KEY = 'sistema_escolar_offline_db_dirty_v1';
const LAST_FLUSH_KEY = 'sistema_escolar_offline_last_flush_v1';
const OFFLINE_ROOT_SUBFOLDER = 'SistemaEscolar_Offline';
const OFFLINE_MEDIA_PREFIX = 'offline-media://';

export interface LocalBackupStats {
  students: number;
  classes: number;
  courses: number;
  billets: number;
  transactions: number;
  leads: number;
  colaboradores: number;
  totalRecords: number;
}

export interface LocalBackupRecord {
  id: string;
  createdAt: number;
  reason: 'url_connect' | 'cloud_pull' | 'pre_reset' | 'manual';
  label: string;
  sourceUrl?: string;
  stats: LocalBackupStats;
  snapshot: Record<string, any>;
}

export function isOfflineMediaRef(value?: string): boolean {
  return Boolean(value && value.startsWith(OFFLINE_MEDIA_PREFIX));
}

export function extractOfflineMediaId(value?: string): string | null {
  if (!value || !value.startsWith(OFFLINE_MEDIA_PREFIX)) return null;
  return value.slice(OFFLINE_MEDIA_PREFIX.length).trim() || null;
}

export function normalizeCategory(cat?: DriveFolderCategory): OfflineMediaCategory {
  if (!cat || cat === 'midia') return 'imagens';
  return cat;
}

interface SyncBridge {
  getSnapshot: () => Record<string, any>;
  pushSnapshot: () => Promise<any>;
  patchRecordMediaUrl: (
    target: PatchRecordTarget,
    fileUrl: string,
    downloadUrl?: string,
    driveFileId?: string
  ) => void;
}

let syncBridge: SyncBridge | null = null;

export function registerOfflineSyncBridge(bridge: SyncBridge) {
  syncBridge = bridge;
}

const blobUrlCache = new Map<string, string>();
const statusListeners = new Set<() => void>();

let statusSnapshot: OfflineStorageStatus = {
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  storageMode: 'indexeddb',
  desktopFolderName: null,
  desktopPermissionState: 'none',
  supportsDesktopPicker:
    typeof window !== 'undefined' && typeof (window as any).showDirectoryPicker === 'function',
  supportsOpfs:
    typeof navigator !== 'undefined' &&
    Boolean(navigator.storage && typeof navigator.storage.getDirectory === 'function'),
  pendingUploadsCount: 0,
  pendingDatabaseSync:
    typeof localStorage !== 'undefined' && localStorage.getItem(DB_DIRTY_KEY) === '1',
  cachedMediaCount: 0,
  categoryCounts: {},
  isFlushing: false,
  lastFlushTimestamp: (() => {
    try {
      const v = localStorage.getItem(LAST_FLUSH_KEY);
      return v ? Number(v) : null;
    } catch {
      return null;
    }
  })(),
  lastLocalWriteTimestamp: null,
  lastXlsxWriteTimestamp: null,
  hasLocalSheetsXlsx: false,
  localCheckpointsCount: 0,
  lastError: null,
};

function notifyStatusListeners() {
  statusListeners.forEach((cb) => cb());
}

export function subscribeOfflineStorage(cb: () => void): () => void {
  statusListeners.add(cb);
  return () => statusListeners.delete(cb);
}

export function getOfflineStorageStatus(): OfflineStorageStatus {
  return statusSnapshot;
}

export function useOfflineStorageStatus(): OfflineStorageStatus {
  const [snap, setSnap] = useState<OfflineStorageStatus>(() => getOfflineStorageStatus());
  useEffect(() => {
    refreshOfflineStorageStatus().catch(() => {});
    return subscribeOfflineStorage(() => {
      setSnap({ ...getOfflineStorageStatus() });
    });
  }, []);
  return snap;
}

// =========================================================================
// IndexedDB Core Helpers
// =========================================================================
let idbPromise: Promise<IDBDatabase> | null = null;

function openOfflineDB(): Promise<IDBDatabase> {
  if (idbPromise) return idbPromise;
  idbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste navegador.'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_HANDLES)) {
        db.createObjectStore(STORE_HANDLES);
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        const mediaStore = db.createObjectStore(STORE_MEDIA, { keyPath: 'mediaId' });
        mediaStore.createIndex('category', 'category', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_COLLECTIONS)) {
        db.createObjectStore(STORE_COLLECTIONS);
      }
      if (!db.objectStoreNames.contains(STORE_LOCAL_BACKUPS)) {
        db.createObjectStore(STORE_LOCAL_BACKUPS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erro ao abrir IndexedDB offline.'));
  });
  return idbPromise;
}

async function idbGet<T>(storeName: string, key: string): Promise<T | undefined> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(storeName: string, value: any, explicitKey?: string): Promise<void> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    if (explicitKey !== undefined) {
      tx.objectStore(storeName).put(value, explicitKey);
    } else {
      tx.objectStore(storeName).put(value);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCollectionToIndexedDB(key: string, value: any): Promise<void> {
  try {
    await idbPut(STORE_COLLECTIONS, value, key);
  } catch {
    // ignore if IndexedDB is unavailable
  }
}

export async function deleteCollectionFromIndexedDB(key: string): Promise<void> {
  try {
    await idbDelete(STORE_COLLECTIONS, key);
  } catch {
    // ignore if IndexedDB is unavailable
  }
}

export const PENDING_SYNC_META_IDB_KEY = '__pending_sync_meta_v1';

export interface PersistedPendingSyncMeta {
  dirtyCollections: string[];
  deletedIds: Record<string, string[]>;
  updatedAt: number;
}

export async function savePendingSyncMetaToIndexedDB(
  meta: PersistedPendingSyncMeta
): Promise<void> {
  try {
    await idbPut(STORE_COLLECTIONS, meta, PENDING_SYNC_META_IDB_KEY);
  } catch {
    // ignore if IndexedDB is unavailable
  }
}

export async function loadPendingSyncMetaFromIndexedDB(): Promise<PersistedPendingSyncMeta | null> {
  try {
    const res = await idbGet<PersistedPendingSyncMeta>(
      STORE_COLLECTIONS,
      PENDING_SYNC_META_IDB_KEY
    );
    return res && typeof res === 'object' ? res : null;
  } catch {
    return null;
  }
}

export async function saveAppMetadataToIndexedDB(key: string, value: any): Promise<void> {
  try {
    await idbPut(STORE_HANDLES, value, key);
  } catch {
    // ignore if IndexedDB is unavailable
  }
}

export async function loadAppMetadataFromIndexedDB<T = any>(key: string): Promise<T | undefined> {
  try {
    return await idbGet<T>(STORE_HANDLES, key);
  } catch {
    return undefined;
  }
}

export async function loadAllCollectionsFromIndexedDB(): Promise<Record<string, any>> {
  try {
    const db = await openOfflineDB();
    if (!db.objectStoreNames.contains(STORE_COLLECTIONS)) return {};
    return await new Promise<Record<string, any>>((resolve) => {
      const tx = db.transaction(STORE_COLLECTIONS, 'readonly');
      const store = tx.objectStore(STORE_COLLECTIONS);
      const out: Record<string, any> = {};
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const k = String(cursor.key);
          if (k !== PENDING_SYNC_META_IDB_KEY) {
            out[k] = cursor.value;
          }
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => resolve(out);
    });
  } catch {
    return {};
  }
}

// =========================================================================
// File System Access API (PC C:\...) + OPFS (Celular/Mobile Cofre Interno)
// =========================================================================
async function getSavedDesktopHandle(): Promise<any | null> {
  try {
    const rec = await idbGet<{ handle: any; name: string }>(STORE_HANDLES, DIR_HANDLE_KEY);
    return rec?.handle || null;
  } catch {
    return null;
  }
}

async function queryHandlePermission(handle: any, promptIfNeeded = false): Promise<'granted' | 'prompt' | 'denied'> {
  if (!handle) return 'denied';
  try {
    const opts = { mode: 'readwrite' };
    if (typeof handle.queryPermission === 'function') {
      const current = await handle.queryPermission(opts);
      if (current === 'granted') return 'granted';
      if (promptIfNeeded && typeof handle.requestPermission === 'function') {
        return await handle.requestPermission(opts);
      }
      return current;
    }
    return 'granted';
  } catch {
    return 'denied';
  }
}

async function ensureOfflineRootDirectory(baseDir: any): Promise<any> {
  const targetDir =
    baseDir.name === OFFLINE_ROOT_SUBFOLDER
      ? baseDir
      : await baseDir.getDirectoryHandle(OFFLINE_ROOT_SUBFOLDER, { create: true });

  for (const cat of OFFLINE_CATEGORIES) {
    await targetDir.getDirectoryHandle(cat.id, { create: true });
  }
  await targetDir.getDirectoryHandle('Planilhas', { create: true });
  await targetDir.getDirectoryHandle('Checkpoints', { create: true });
  await targetDir.getDirectoryHandle('BackupsLocais', { create: true });
  return targetDir;
}

async function writeFileInDirectory(
  dirHandle: any,
  fileName: string,
  content: Blob | string | Uint8Array
) {
  const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

async function getActiveWritableRoot(): Promise<{
  mode: 'desktop-folder' | 'opfs-vault' | 'indexeddb';
  rootDir: any | null;
  folderName: string | null;
  perm: 'granted' | 'prompt' | 'denied' | 'none';
}> {
  const desktopHandle = await getSavedDesktopHandle();
  if (desktopHandle) {
    const perm = await queryHandlePermission(desktopHandle, false);
    if (perm === 'granted') {
      try {
        const rootDir = await ensureOfflineRootDirectory(desktopHandle);
        return {
          mode: 'desktop-folder',
          rootDir,
          folderName: desktopHandle.name || 'Pasta Local',
          perm: 'granted',
        };
      } catch {
        // Fallback OPFS if disk handle temporarily unreachable
      }
    } else {
      // Permission needs 1-click re-grant; fall back to OPFS temporarily while surfacing status
      if (statusSnapshot.supportsOpfs) {
        try {
          const opfsRoot = await navigator.storage.getDirectory();
          const rootDir = await ensureOfflineRootDirectory(opfsRoot);
          return {
            mode: 'opfs-vault',
            rootDir,
            folderName: desktopHandle.name || null,
            perm,
          };
        } catch {
          // ignore
        }
      }
      return {
        mode: 'indexeddb',
        rootDir: null,
        folderName: desktopHandle.name || null,
        perm,
      };
    }
  }

  if (statusSnapshot.supportsOpfs) {
    try {
      const opfsRoot = await navigator.storage.getDirectory();
      const rootDir = await ensureOfflineRootDirectory(opfsRoot);
      return {
        mode: 'opfs-vault',
        rootDir,
        folderName: null,
        perm: 'none',
      };
    } catch {
      // OPFS blocked in private browsing/iframe
    }
  }

  return {
    mode: 'indexeddb',
    rootDir: null,
    folderName: null,
    perm: 'none',
  };
}

export async function pickLocalDesktopFolder(): Promise<{
  success: boolean;
  folderName?: string;
  error?: string;
}> {
  if (typeof window === 'undefined' || typeof (window as any).showDirectoryPicker !== 'function') {
    return {
      success: false,
      error:
        'Este navegador/dispositivo usa automaticamente o Cofre Interno Seguro (OPFS + IndexedDB) para salvar dados offline.',
    };
  }

  try {
    const dirHandle = await (window as any).showDirectoryPicker({
      id: 'sistema_escolar_offline_dir',
      mode: 'readwrite',
    });

    const perm = await queryHandlePermission(dirHandle, true);
    if (perm !== 'granted') {
      return {
        success: false,
        error: 'Permissão de leitura e gravação não concedida para a pasta selecionada.',
      };
    }

    await idbPut(
      STORE_HANDLES,
      {
        handle: dirHandle,
        name: dirHandle.name,
        updatedAt: Date.now(),
      },
      DIR_HANDLE_KEY
    );

    const offlineRoot = await ensureOfflineRootDirectory(dirHandle);
    await writeFileInDirectory(
      offlineRoot,
      'LEIA-ME_PASTA_OFFLINE.txt',
      [
        'GUIE - SISTEMA ESCOLAR - PASTA OFFLINE DO DISPOSITIVO',
        `Pasta vinculada: ${dirHandle.name}/${OFFLINE_ROOT_SUBFOLDER}`,
        `Criada/atualizada em: ${new Date().toLocaleString('pt-BR')}`,
        '',
        'Estrutura automatica:',
        '- database_root.json : Espelho completo das tabelas do sistema offline',
        '- sync_queue.json    : Fila pendente aguardando retorno da internet',
        '- Planilhas/         : Planilha Excel (.xlsx) espelho com todas as 53 abas do Google Sheets + tabelas_sheets.json',
        '- Checkpoints/       : Pontos de restauracao completos (.json e .xlsx) gerados no banco local',
        '- BackupsLocais/     : Ultimo backup local em .json e .xlsx',
        '- imagens/           : Fotos de colaboradores, alunos e logo da escola',
        '- documentos/        : Declaracoes e documentos escolares',
        '- contratos/         : Contratos educacionais',
        '- boletos/           : Boletos e carnes',
        '- apostilas/         : Apostilas e materiais de estudo',
        '- exercicios/        : Exercicios publicados pelos professores',
        '- correcoes/         : Entregas enviadas pelos alunos',
      ].join('\n')
    );

    // Immediately mirror current DB + Planilhas (.xlsx) + cached media to the newly chosen Desktop folder
    if (syncBridge) {
      await flushDatabaseSnapshotMirrorNow(syncBridge.getSnapshot());
    }
    const allMedia = await idbGetAll<StoredMediaEntry>(STORE_MEDIA);
    for (const item of allMedia) {
      try {
        const catDir = await offlineRoot.getDirectoryHandle(item.category, { create: true });
        await writeFileInDirectory(catDir, item.fileName, item.blob);
      } catch {
        // ignore individual write failures
      }
    }
    await mirrorQueueJsonToDisk();
    await refreshOfflineStorageStatus();

    return { success: true, folderName: dirHandle.name };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { success: false, error: 'Seleção de pasta cancelada.' };
    }
    if (err?.name === 'SecurityError') {
      return {
        success: false,
        error:
          'Este ambiente incorporado bloqueia o seletor de pastas do sistema. Abra o app em nova aba/PWA instalado para escolher uma pasta (ex: C:\\); enquanto isso, o Cofre Local Automático (OPFS + IndexedDB) já está gravando seus dados localmente.',
      };
    }
    return {
      success: false,
      error: err?.message || 'Não foi possível vincular a pasta selecionada.',
    };
  }
}

export async function reauthorizeDesktopFolder(): Promise<boolean> {
  const handle = await getSavedDesktopHandle();
  if (!handle) return false;
  const perm = await queryHandlePermission(handle, true);
  if (perm === 'granted') {
    if (syncBridge) {
      await flushDatabaseSnapshotMirrorNow(syncBridge.getSnapshot());
    }
    await mirrorQueueJsonToDisk();
    await refreshOfflineStorageStatus();
    return true;
  }
  await refreshOfflineStorageStatus();
  return false;
}

export async function disconnectDesktopFolder(): Promise<void> {
  await idbDelete(STORE_HANDLES, DIR_HANDLE_KEY);
  await refreshOfflineStorageStatus();
}

// =========================================================================
// Database & Sync Queue Disk Mirroring (Pasta Local / OPFS -> database_root.json + Planilhas/.xlsx + Checkpoints/)
// =========================================================================
let dbWriteTimer: ReturnType<typeof setTimeout> | null = null;
let xlsxWriteTimer: ReturnType<typeof setTimeout> | null = null;
let lastCheckpointAutoAt = 0;
let latestPendingSnapshot: Record<string, any> | null = null;
let latestPendingMetaExtra: { dirtyCollections?: string[]; deletedIds?: Record<string, string[]> } | undefined;

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function formatFileTimestamp(ts = Date.now()): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(
    d.getHours()
  )}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

function buildSheetsTablesJson(snapshot: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {
    _meta: {
      exportedAt: new Date().toISOString(),
      tabsCount: Object.keys(GOOGLE_SHEETS_TAB_MAP).length,
    },
  };
  for (const [sysKey, tabName] of Object.entries(GOOGLE_SHEETS_TAB_MAP)) {
    const val = snapshot?.[sysKey];
    out[tabName] = val !== undefined ? val : [];
  }
  return out;
}

export async function writePlanilhasToLocal(
  snapshot: Record<string, any>,
  explicitRootDir?: any
): Promise<{ ok: boolean; tabsExported: number; rowsExported: number }> {
  try {
    const rootDir = explicitRootDir || (await getActiveWritableRoot()).rootDir;
    if (!rootDir) return { ok: false, tabsExported: 0, rowsExported: 0 };

    const planilhasDir = await rootDir.getDirectoryHandle('Planilhas', { create: true });
    const { buffer, tabsExported, rowsExported } = buildExcelBufferFromSnapshot(snapshot);
    await writeFileInDirectory(
      planilhasDir,
      LOCAL_SHEETS_XLSX_FILENAME,
      new Blob([new Uint8Array(buffer).buffer], { type: XLSX_MIME })
    );
    await writeFileInDirectory(
      planilhasDir,
      LOCAL_SHEETS_JSON_FILENAME,
      JSON.stringify(buildSheetsTablesJson(snapshot))
    );

    statusSnapshot = {
      ...statusSnapshot,
      hasLocalSheetsXlsx: true,
      lastXlsxWriteTimestamp: Date.now(),
    };
    notifyStatusListeners();
    return { ok: true, tabsExported, rowsExported };
  } catch (err) {
    console.warn('[OfflineStorage] Falha ao gravar Planilhas locais (.xlsx):', err);
    return { ok: false, tabsExported: 0, rowsExported: 0 };
  }
}

export async function writeLocalCheckpointFiles(
  snapshot: Record<string, any>,
  options?: {
    reason?: string;
    label?: string;
    includeXlsx?: boolean;
    explicitRootDir?: any;
  }
): Promise<{
  ok: boolean;
  jsonFileName?: string;
  xlsxFileName?: string;
  tabsExported?: number;
  rowsExported?: number;
}> {
  try {
    const rootDir = options?.explicitRootDir || (await getActiveWritableRoot()).rootDir;
    if (!rootDir) return { ok: false };

    const checkpointsDir = await rootDir.getDirectoryHandle('Checkpoints', { create: true });
    const stamp = formatFileTimestamp(Date.now());
    const slug = options?.reason
      ? `_${String(options.reason).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24)}`
      : '';
    const baseName = `checkpoint_${stamp}${slug}`;
    const jsonFileName = `${baseName}.json`;
    const xlsxFileName = `${baseName}.xlsx`;

    const jsonPayload = {
      _checkpointMeta: {
        createdAt: new Date().toISOString(),
        reason: options?.reason || 'manual',
        label: options?.label || 'Checkpoint Local',
        sourceUrl: getEffectiveDriveUrl() || undefined,
      },
      ...snapshot,
    };
    await writeFileInDirectory(checkpointsDir, jsonFileName, JSON.stringify(jsonPayload));

    let tabsExported = 0;
    let rowsExported = 0;
    if (options?.includeXlsx !== false) {
      const built = buildExcelBufferFromSnapshot(snapshot);
      tabsExported = built.tabsExported;
      rowsExported = built.rowsExported;
      await writeFileInDirectory(
        checkpointsDir,
        xlsxFileName,
        new Blob([new Uint8Array(built.buffer).buffer], { type: XLSX_MIME })
      );
    }

    // Prune older checkpoint files keeping newest ~24 files (~12 json + 12 xlsx)
    try {
      const entries: { name: string; lastModified: number }[] = [];
      for await (const [name, handle] of checkpointsDir.entries()) {
        if (handle.kind === 'file') {
          const f = await handle.getFile();
          entries.push({ name, lastModified: f.lastModified || 0 });
        }
      }
      const jsons = entries
        .filter((e) => e.name.endsWith('.json'))
        .sort((a, b) => b.lastModified - a.lastModified);
      const xlsxs = entries
        .filter((e) => e.name.endsWith('.xlsx'))
        .sort((a, b) => b.lastModified - a.lastModified);
      for (const old of jsons.slice(12)) {
        await checkpointsDir.removeEntry(old.name).catch(() => {});
      }
      for (const old of xlsxs.slice(12)) {
        await checkpointsDir.removeEntry(old.name).catch(() => {});
      }
      statusSnapshot = {
        ...statusSnapshot,
        localCheckpointsCount: Math.min(jsons.length, 12) + Math.min(xlsxs.length, 12),
      };
      notifyStatusListeners();
    } catch {
      // ignore pruning errors on browsers without entries iterator
    }

    return {
      ok: true,
      jsonFileName,
      xlsxFileName: options?.includeXlsx !== false ? xlsxFileName : undefined,
      tabsExported,
      rowsExported,
    };
  } catch (err) {
    console.warn('[OfflineStorage] Falha ao gravar checkpoint local:', err);
    return { ok: false };
  }
}

function schedulePlanilhasWrite(snapshot: Record<string, any>) {
  latestPendingSnapshot = snapshot;
  if (xlsxWriteTimer) clearTimeout(xlsxWriteTimer);
  xlsxWriteTimer = setTimeout(() => {
    xlsxWriteTimer = null;
    if (latestPendingSnapshot) {
      writePlanilhasToLocal(latestPendingSnapshot).catch(() => {});
    }
  }, 2500);
}

export function scheduleDatabaseSnapshotMirror(
  snapshot: Record<string, any>,
  metaExtra?: { dirtyCollections?: string[]; deletedIds?: Record<string, string[]> }
) {
  latestPendingSnapshot = snapshot;
  latestPendingMetaExtra = metaExtra;
  if (dbWriteTimer) clearTimeout(dbWriteTimer);
  dbWriteTimer = setTimeout(() => {
    dbWriteTimer = null;
    if (latestPendingSnapshot) {
      writeDatabaseSnapshotToLocal(latestPendingSnapshot, latestPendingMetaExtra).catch(() => {});
      schedulePlanilhasWrite(latestPendingSnapshot);
    }
  }, 200);
}

export async function flushDatabaseSnapshotMirrorNow(
  snapshot: Record<string, any>,
  metaExtra?: { dirtyCollections?: string[]; deletedIds?: Record<string, string[]> }
): Promise<void> {
  if (dbWriteTimer) {
    clearTimeout(dbWriteTimer);
    dbWriteTimer = null;
  }
  if (xlsxWriteTimer) {
    clearTimeout(xlsxWriteTimer);
    xlsxWriteTimer = null;
  }
  latestPendingSnapshot = snapshot;
  latestPendingMetaExtra = metaExtra;
  await Promise.all([
    writeDatabaseSnapshotToLocal(snapshot, metaExtra).catch(() => {}),
    writePlanilhasToLocal(snapshot).catch(() => {}),
    mirrorQueueJsonToDisk().catch(() => {}),
  ]);
}

export async function writeDatabaseSnapshotToLocal(
  snapshot: Record<string, any>,
  metaExtra?: { dirtyCollections?: string[]; deletedIds?: Record<string, string[]>; includeXlsxNow?: boolean }
): Promise<void> {
  try {
    const target = await getActiveWritableRoot();
    if (!target.rootDir) return;
    const dirtyList = metaExtra?.dirtyCollections ?? [];
    const payload = {
      _meta: {
        updatedAt: new Date().toISOString(),
        storageMode: target.mode,
        pendingSync: statusSnapshot.pendingDatabaseSync || dirtyList.length > 0,
        dirtyCollections: dirtyList,
        deletedIds: metaExtra?.deletedIds || {},
      },
      ...snapshot,
    };
    await writeFileInDirectory(target.rootDir, 'database_root.json', JSON.stringify(payload));
    statusSnapshot = {
      ...statusSnapshot,
      lastLocalWriteTimestamp: Date.now(),
    };
    notifyStatusListeners();

    if (metaExtra?.includeXlsxNow) {
      await writePlanilhasToLocal(snapshot, target.rootDir);
    } else {
      schedulePlanilhasWrite(snapshot);
    }
  } catch (err: any) {
    console.warn('[OfflineStorage] Falha ao gravar database_root.json local:', err);
  }
}

export async function listLocalArtifactFiles(): Promise<LocalArtifactFileEntry[]> {
  const results: LocalArtifactFileEntry[] = [];
  try {
    const target = await getActiveWritableRoot();
    if (!target.rootDir) return results;

    const readJsonOrXlsxFromFolder = async (
      dirHandle: any,
      folder: LocalArtifactFolder
    ) => {
      if (!dirHandle || typeof dirHandle.entries !== 'function') return;
      for await (const [name, handle] of dirHandle.entries()) {
        if (handle.kind !== 'file') continue;
        const lower = String(name).toLowerCase();
        if (!lower.endsWith('.xlsx') && !lower.endsWith('.json')) continue;
        if (folder === 'root' && name !== 'database_root.json') continue;
        try {
          const f = await handle.getFile();
          results.push({
            folder,
            fileName: name,
            kind: lower.endsWith('.xlsx') ? 'xlsx' : 'json',
            size: f.size || 0,
            lastModified: f.lastModified || 0,
          });
        } catch {
          // ignore
        }
      }
    };

    await readJsonOrXlsxFromFolder(target.rootDir, 'root');
    for (const sub of ['Planilhas', 'Checkpoints', 'BackupsLocais'] as const) {
      try {
        const subDir = await target.rootDir.getDirectoryHandle(sub, { create: false });
        await readJsonOrXlsxFromFolder(subDir, sub);
      } catch {
        // folder doesn't exist yet
      }
    }
  } catch {
    // ignore
  }
  return results.sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0));
}

async function resolveFolderHandle(rootDir: any, folder: LocalArtifactFolder): Promise<any> {
  if (folder === 'root') return rootDir;
  return rootDir.getDirectoryHandle(folder, { create: false });
}

export async function readLocalArtifactSnapshot(
  folder: LocalArtifactFolder,
  fileName: string
): Promise<{
  snapshot: Record<string, any>;
  tabsCount?: number;
  rowsCount?: number;
  meta?: Record<string, any>;
} | null> {
  try {
    const target = await getActiveWritableRoot();
    if (!target.rootDir) return null;
    const dir = await resolveFolderHandle(target.rootDir, folder);
    const fileHandle = await dir.getFileHandle(fileName);
    const file = await fileHandle.getFile();
    const lower = fileName.toLowerCase();

    if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      const buf = await file.arrayBuffer();
      const parsed = parseSnapshotFromExcelBuffer(buf);
      return {
        snapshot: parsed.snapshot,
        tabsCount: parsed.tabsImported,
        rowsCount: parsed.rowsImported,
      };
    }

    const text = await file.text();
    if (!text) return null;
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') return null;

    // If reading tabelas_sheets.json (keyed by Sheets tab names), translate back to system keys
    if (fileName === LOCAL_SHEETS_JSON_FILENAME) {
      const reverseMap: Record<string, string> = {};
      Object.entries(GOOGLE_SHEETS_TAB_MAP).forEach(([sysKey, tabName]) => {
        reverseMap[tabName] = sysKey;
      });
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (k === '_meta') continue;
        out[reverseMap[k] || k] = v;
      }
      return { snapshot: out, meta: (parsed as any)._meta };
    }

    const { _meta, _backupMeta, _checkpointMeta, ...snapshot } = parsed;
    return {
      snapshot,
      meta: _meta || _backupMeta || _checkpointMeta,
    };
  } catch {
    return null;
  }
}

export async function downloadLocalArtifactFile(
  folder: LocalArtifactFolder,
  fileName: string
): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  try {
    const target = await getActiveWritableRoot();
    if (!target.rootDir) return false;
    const dir = await resolveFolderHandle(target.rootDir, folder);
    const fileHandle = await dir.getFileHandle(fileName);
    const file = await fileHandle.getFile();
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return true;
  } catch {
    return false;
  }
}

export async function readDatabaseSnapshotFromLocal(): Promise<{
  snapshot: Record<string, any>;
  meta?: {
    updatedAt?: string;
    storageMode?: string;
    pendingSync?: boolean;
    dirtyCollections?: string[];
    deletedIds?: Record<string, string[]>;
  };
} | null> {
  try {
    const target = await getActiveWritableRoot();
    if (!target.rootDir) return null;

    // 1) Fonte principal local: database_root.json
    try {
      const fileHandle = await target.rootDir.getFileHandle('database_root.json');
      const file = await fileHandle.getFile();
      const text = await file.text();
      if (text) {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === 'object') {
          const { _meta, ...snapshot } = parsed;
          return { snapshot, meta: _meta };
        }
      }
    } catch {
      // Fall back to BackupsLocais -> Checkpoints -> Planilhas .xlsx
    }

    // 2) Fallback: BackupsLocais/backup_local_latest.json
    const latestJson = await readLocalArtifactSnapshot('BackupsLocais', 'backup_local_latest.json');
    if (latestJson?.snapshot && Object.keys(latestJson.snapshot).length > 0) {
      return { snapshot: latestJson.snapshot, meta: latestJson.meta as any };
    }

    // 3) Fallback: Planilhas/GUIE_ESCOLAR_DATABASE_SHEETS.xlsx
    const latestXlsx = await readLocalArtifactSnapshot('Planilhas', LOCAL_SHEETS_XLSX_FILENAME);
    if (latestXlsx?.snapshot && Object.keys(latestXlsx.snapshot).length > 0) {
      return { snapshot: latestXlsx.snapshot };
    }

    return null;
  } catch {
    return null;
  }
}

async function mirrorQueueJsonToDisk(): Promise<void> {
  try {
    const target = await getActiveWritableRoot();
    if (!target.rootDir) return;
    const queue = await idbGetAll<SyncOutboxItem>(STORE_QUEUE);
    const out = {
      updatedAt: new Date().toISOString(),
      pendingDatabaseSync: statusSnapshot.pendingDatabaseSync,
      pendingUploadsCount: queue.length,
      items: queue,
    };
    await writeFileInDirectory(target.rootDir, 'sync_queue.json', JSON.stringify(out, null, 2));
  } catch {
    // ignore
  }
}

export function markDatabaseSyncDirty(dirty = true) {
  try {
    if (dirty) localStorage.setItem(DB_DIRTY_KEY, '1');
    else localStorage.removeItem(DB_DIRTY_KEY);
  } catch {
    // ignore
  }
  statusSnapshot = { ...statusSnapshot, pendingDatabaseSync: dirty };
  mirrorQueueJsonToDisk().catch(() => {});
  notifyStatusListeners();
}

export async function refreshOfflineStorageStatus(): Promise<OfflineStorageStatus> {
  let queue: SyncOutboxItem[] = [];
  let media: StoredMediaEntry[] = [];
  try {
    queue = await idbGetAll<SyncOutboxItem>(STORE_QUEUE);
    media = await idbGetAll<StoredMediaEntry>(STORE_MEDIA);
  } catch {
    // ignore
  }

  const categoryCounts: Record<string, number> = {};
  for (const cat of OFFLINE_CATEGORIES) {
    categoryCounts[cat.id] = 0;
  }
  for (const m of media) {
    categoryCounts[m.category] = (categoryCounts[m.category] || 0) + 1;
  }

  const desktopHandle = await getSavedDesktopHandle();
  let desktopPerm: 'granted' | 'prompt' | 'denied' | 'none' = 'none';
  if (desktopHandle) {
    desktopPerm = await queryHandlePermission(desktopHandle, false);
  }

  const storageMode: OfflineStorageStatus['storageMode'] =
    desktopHandle && desktopPerm === 'granted'
      ? 'desktop-folder'
      : statusSnapshot.supportsOpfs
      ? 'opfs-vault'
      : 'indexeddb';

  let hasLocalSheetsXlsx = statusSnapshot.hasLocalSheetsXlsx;
  let localCheckpointsCount = statusSnapshot.localCheckpointsCount;
  try {
    const active = await getActiveWritableRoot();
    if (active.rootDir) {
      try {
        const planDir = await active.rootDir.getDirectoryHandle('Planilhas', { create: false });
        await planDir.getFileHandle(LOCAL_SHEETS_XLSX_FILENAME);
        hasLocalSheetsXlsx = true;
      } catch {
        hasLocalSheetsXlsx = false;
      }
      try {
        const cpDir = await active.rootDir.getDirectoryHandle('Checkpoints', { create: false });
        if (typeof cpDir.entries === 'function') {
          let count = 0;
          for await (const [name, h] of cpDir.entries()) {
            if (h.kind === 'file' && String(name).endsWith('.xlsx')) count++;
          }
          localCheckpointsCount = count;
        }
      } catch {
        localCheckpointsCount = 0;
      }
    }
  } catch {
    // ignore
  }

  statusSnapshot = {
    ...statusSnapshot,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    storageMode,
    desktopFolderName: desktopHandle?.name || null,
    desktopPermissionState: desktopPerm,
    pendingUploadsCount: queue.length,
    pendingDatabaseSync:
      typeof localStorage !== 'undefined' && localStorage.getItem(DB_DIRTY_KEY) === '1',
    cachedMediaCount: media.length,
    categoryCounts,
    hasLocalSheetsXlsx,
    localCheckpointsCount,
  };
  notifyStatusListeners();
  return statusSnapshot;
}

// =========================================================================
// Media Conversion, Saving Offline-First & Instant Resolution
// =========================================================================
function dataUrlToBlob(dataUrl: string): { blob: Blob; mimeType: string; extension: string } {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mimeType = mimeMatch?.[1] || 'image/jpeg';
  const bstr = atob(parts[1] || '');
  const len = bstr.length;
  const u8arr = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    u8arr[i] = bstr.charCodeAt(i);
  }
  const ext = mimeType.split('/')[1]?.split('+')[0] || 'jpg';
  return { blob: new Blob([u8arr], { type: mimeType }), mimeType, extension: ext };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function sanitizeFileName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export interface SaveMediaOfflineResult {
  success: boolean;
  mediaId: string;
  url: string;
  localRef: string;
  previewUrl: string;
  downloadUrl: string;
  driveFileId?: string;
  fileName: string;
  category: OfflineMediaCategory;
  size: number;
  queued: boolean;
  uploadedToDrive: boolean;
}

export async function saveMediaOfflineFirst(
  input: File | string,
  categoryRaw: DriveFolderCategory,
  options?: {
    customName?: string;
    patchTarget?: PatchRecordTarget;
  }
): Promise<SaveMediaOfflineResult> {
  const category = normalizeCategory(categoryRaw);

  // External HTTP URLs don't need local binary caching unless already a file/dataUrl
  if (typeof input === 'string' && !input.startsWith('data:')) {
    return {
      success: true,
      mediaId: `ext-${Date.now()}`,
      url: input,
      localRef: input,
      previewUrl: input,
      downloadUrl: buildDriveDownloadUrl(input) || input,
      fileName: options?.customName || 'arquivo_externo',
      category,
      size: 0,
      queued: false,
      uploadedToDrive: false,
    };
  }

  let blob: Blob;
  let mimeType: string;
  let fileName: string;

  if (input instanceof File) {
    blob = input;
    mimeType = input.type || 'application/octet-stream';
    fileName = sanitizeFileName(options?.customName || input.name || `arquivo_${Date.now()}`);
  } else {
    const converted = dataUrlToBlob(input);
    blob = converted.blob;
    mimeType = converted.mimeType;
    fileName = sanitizeFileName(
      options?.customName || `imagem_${Date.now()}.${converted.extension}`
    );
  }

  const mediaId = `med-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const localRef = `${OFFLINE_MEDIA_PREFIX}${mediaId}`;
  const previewUrl = URL.createObjectURL(blob);
  blobUrlCache.set(mediaId, previewUrl);

  const entry: StoredMediaEntry = {
    mediaId,
    category,
    fileName,
    mimeType,
    size: blob.size,
    blob,
    createdAt: Date.now(),
  };

  // 1. Always save into IndexedDB vault + Desktop/OPFS categorized folder first!
  await idbPut(STORE_MEDIA, entry);
  try {
    const activeRoot = await getActiveWritableRoot();
    if (activeRoot.rootDir) {
      const catDir = await activeRoot.rootDir.getDirectoryHandle(category, { create: true });
      await writeFileInDirectory(catDir, fileName, blob);
    }
  } catch (err) {
    console.warn('[OfflineStorage] Erro ao gravar arquivo na pasta local:', err);
  }

  // 2. If online and Drive Engine configured, upload immediately to Google Drive
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  const gasUrl = getEffectiveDriveUrl();
  const canTryCloud = isOnline && Boolean(gasUrl && validateGasUrlClient(gasUrl).valid && isCloudActive());

  if (canTryCloud) {
    try {
      const base64Data = await blobToBase64(blob);
      const cfg = getDriveConfig();
      const uploadRes = await uploadFileToGoogleDrive(
        gasUrl,
        {
          folder: category,
          fileName,
          mimeType,
          base64Data,
        },
        cfg.apiToken
      );

      if (uploadRes?.fileUrl) {
        const updatedEntry: StoredMediaEntry = {
          ...entry,
          syncedDriveUrl: uploadRes.fileUrl,
          syncedDownloadUrl: uploadRes.downloadUrl || buildDriveDownloadUrl(uploadRes.fileId) || uploadRes.fileUrl,
          driveFileId: uploadRes.fileId,
        };
        await idbPut(STORE_MEDIA, updatedEntry);
        await refreshOfflineStorageStatus();

        return {
          success: true,
          mediaId,
          url: uploadRes.fileUrl,
          localRef,
          previewUrl,
          downloadUrl: updatedEntry.syncedDownloadUrl!,
          driveFileId: uploadRes.fileId,
          fileName: uploadRes.fileName || fileName,
          category,
          size: blob.size,
          queued: false,
          uploadedToDrive: true,
        };
      }
    } catch (err) {
      console.warn('[OfflineStorage] Drive offline/falhou no envio; enfileirando para auto-sync:', err);
    }
  }

  // 3. Offline or Drive unavailable: add to persistent sync queue for automatic upload upon reconnect
  const queueItem: SyncOutboxItem = {
    id: `q-${mediaId}`,
    kind: 'media_upload',
    mediaId,
    category,
    fileName,
    mimeType,
    size: blob.size,
    createdAt: Date.now(),
    attempts: 0,
    patchTarget: options?.patchTarget,
  };
  await idbPut(STORE_QUEUE, queueItem);
  await mirrorQueueJsonToDisk();
  await refreshOfflineStorageStatus();

  return {
    success: true,
    mediaId,
    url: localRef,
    localRef,
    previewUrl,
    downloadUrl: localRef,
    fileName,
    category,
    size: blob.size,
    queued: true,
    uploadedToDrive: false,
  };
}

export async function attachPatchTargetToQueuedMedia(
  localRefOrMediaId: string | undefined,
  patchTarget: PatchRecordTarget
): Promise<void> {
  if (!localRefOrMediaId) return;
  const mediaId = extractOfflineMediaId(localRefOrMediaId) || localRefOrMediaId;
  try {
    const qId = `q-${mediaId}`;
    const item = await idbGet<SyncOutboxItem>(STORE_QUEUE, qId);
    if (item) {
      await idbPut(STORE_QUEUE, { ...item, patchTarget });
      await mirrorQueueJsonToDisk();
    }
  } catch {
    // ignore
  }
}

export async function resolveMediaUrl(rawUrl?: string): Promise<string> {
  if (!rawUrl) return '';
  if (!isOfflineMediaRef(rawUrl)) return rawUrl;

  const mediaId = extractOfflineMediaId(rawUrl);
  if (!mediaId) return '';

  const cached = blobUrlCache.get(mediaId);
  if (cached) return cached;

  try {
    const entry = await idbGet<StoredMediaEntry>(STORE_MEDIA, mediaId);
    if (!entry) return '';
    if (entry.blob) {
      const objUrl = URL.createObjectURL(entry.blob);
      blobUrlCache.set(mediaId, objUrl);
      return objUrl;
    }
    return entry.syncedDriveUrl || '';
  } catch {
    return '';
  }
}

export function useResolvedMediaUrl(rawUrl?: string): string {
  const [resolved, setResolved] = useState<string>(() => {
    if (!rawUrl) return '';
    if (!isOfflineMediaRef(rawUrl)) return rawUrl;
    const id = extractOfflineMediaId(rawUrl);
    return (id && blobUrlCache.get(id)) || '';
  });

  useEffect(() => {
    let active = true;
    if (!rawUrl) {
      setResolved('');
      return;
    }
    if (!isOfflineMediaRef(rawUrl)) {
      setResolved(rawUrl);
      return;
    }
    resolveMediaUrl(rawUrl).then((url) => {
      if (active) setResolved(url);
    });
    return () => {
      active = false;
    };
  }, [rawUrl]);

  return resolved;
}

export async function listLocalMediaEntries(
  categoryFilter?: OfflineMediaCategory
): Promise<StoredMediaEntry[]> {
  try {
    const all = await idbGetAll<StoredMediaEntry>(STORE_MEDIA);
    return categoryFilter ? all.filter((m) => m.category === categoryFilter) : all;
  } catch {
    return [];
  }
}

// =========================================================================
// Direct Download Helper (Drive + Local Offline Vault)
// =========================================================================
export async function downloadFileSmart(opts: {
  fileUrl?: string;
  downloadUrl?: string;
  driveFileId?: string;
  fileName?: string;
}): Promise<{ ok: boolean; mode: 'offline' | 'drive' | 'external' | 'none'; message?: string }> {
  const fileName = opts.fileName || 'arquivo_sistema_escolar';
  const rawRef = opts.fileUrl || opts.downloadUrl || '';

  // 1. Offline local cache resolution
  if (isOfflineMediaRef(rawRef)) {
    const mediaId = extractOfflineMediaId(rawRef);
    if (mediaId) {
      const entry = await idbGet<StoredMediaEntry>(STORE_MEDIA, mediaId);
      if (entry?.blob) {
        const blobUrl = URL.createObjectURL(entry.blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = entry.fileName || fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        return { ok: true, mode: 'offline', message: `Arquivo "${entry.fileName}" baixado do cofre offline.` };
      }
    }
  }

  // 2. Drive direct download URL
  const directUrl =
    opts.downloadUrl ||
    (opts.driveFileId ? buildDriveDownloadUrl(opts.driveFileId) : null) ||
    buildDriveDownloadUrl(opts.fileUrl);

  if (directUrl && directUrl !== '#') {
    const a = document.createElement('a');
    a.href = directUrl;
    a.download = fileName;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    const isDrive = directUrl.includes('drive.google.com') || directUrl.includes('docs.google.com');
    return {
      ok: true,
      mode: isDrive ? 'drive' : 'external',
      message: isDrive
        ? `Download direto iniciado do Google Drive (${fileName}).`
        : `Abrindo arquivo "${fileName}".`,
    };
  }

  return {
    ok: false,
    mode: 'none',
    message: 'Este item ainda não possui arquivo anexado no Google Drive ou pasta local.',
  };
}

// =========================================================================
// Auto-Flush Sync Engine (Reconecta -> Envia Fila + DB + Sheets)
// =========================================================================
let flushingLock = false;
let connectivityListenersRegistered = false;

export async function flushOfflineQueue(): Promise<{
  uploadedCount: number;
  syncedDatabase: boolean;
  remainingCount: number;
}> {
  if (flushingLock) {
    return { uploadedCount: 0, syncedDatabase: false, remainingCount: statusSnapshot.pendingUploadsCount };
  }

  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  const gasUrl = getEffectiveDriveUrl();
  if (!isOnline || !gasUrl || !validateGasUrlClient(gasUrl).valid || !isCloudActive()) {
    return { uploadedCount: 0, syncedDatabase: false, remainingCount: statusSnapshot.pendingUploadsCount };
  }

  flushingLock = true;
  statusSnapshot = { ...statusSnapshot, isFlushing: true, lastError: null };
  notifyStatusListeners();

  let uploadedCount = 0;
  let syncedDatabase = false;

  try {
    const queue = await idbGetAll<SyncOutboxItem>(STORE_QUEUE);
    const cfg = getDriveConfig();

    for (const item of queue) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) break;
      try {
        const mediaEntry = await idbGet<StoredMediaEntry>(STORE_MEDIA, item.mediaId);
        if (!mediaEntry) {
          await idbDelete(STORE_QUEUE, item.id);
          continue;
        }

        const base64Data = await blobToBase64(mediaEntry.blob);
        const res = await uploadFileToGoogleDrive(
          gasUrl,
          {
            folder: item.category,
            fileName: item.fileName,
            mimeType: item.mimeType,
            base64Data,
          },
          cfg.apiToken
        );

        if (res?.fileUrl) {
          const permanentDownload =
            res.downloadUrl || buildDriveDownloadUrl(res.fileId) || res.fileUrl;

          await idbPut(STORE_MEDIA, {
            ...mediaEntry,
            syncedDriveUrl: res.fileUrl,
            syncedDownloadUrl: permanentDownload,
            driveFileId: res.fileId,
          });

          if (item.patchTarget && syncBridge) {
            syncBridge.patchRecordMediaUrl(
              item.patchTarget,
              res.fileUrl,
              permanentDownload,
              res.fileId
            );
          }

          await idbDelete(STORE_QUEUE, item.id);
          uploadedCount++;
        }
      } catch (err: any) {
        await idbPut(STORE_QUEUE, {
          ...item,
          attempts: (item.attempts || 0) + 1,
          lastError: err?.message || 'Falha temporária no upload.',
        });
        statusSnapshot = {
          ...statusSnapshot,
          lastError: err?.message || 'Erro ao enviar arquivo pendente ao Drive.',
        };
      }
    }

    const needsDbSync =
      uploadedCount > 0 ||
      statusSnapshot.pendingDatabaseSync ||
      (typeof localStorage !== 'undefined' && localStorage.getItem(DB_DIRTY_KEY) === '1');

    if (needsDbSync && syncBridge) {
      try {
        await syncBridge.pushSnapshot();
        markDatabaseSyncDirty(false);
        syncedDatabase = true;
      } catch (err: any) {
        statusSnapshot = {
          ...statusSnapshot,
          lastError: err?.message || 'Erro ao sincronizar banco JSON com a nuvem.',
        };
      }
    }

    if (uploadedCount > 0 || syncedDatabase) {
      const now = Date.now();
      try {
        localStorage.setItem(LAST_FLUSH_KEY, String(now));
      } catch {
        // ignore
      }
      statusSnapshot = { ...statusSnapshot, lastFlushTimestamp: now };
    }

    await mirrorQueueJsonToDisk();
    const refreshed = await refreshOfflineStorageStatus();
    return {
      uploadedCount,
      syncedDatabase,
      remainingCount: refreshed.pendingUploadsCount,
    };
  } finally {
    flushingLock = false;
    statusSnapshot = { ...statusSnapshot, isFlushing: false };
    notifyStatusListeners();
  }
}

export function initOfflineConnectivityWatcher() {
  if (connectivityListenersRegistered || typeof window === 'undefined') return;
  connectivityListenersRegistered = true;

  const handleOnline = () => {
    statusSnapshot = { ...statusSnapshot, isOnline: true };
    notifyStatusListeners();
    setTimeout(() => {
      flushOfflineQueue().catch(() => {});
    }, 800);
  };

  const handleOffline = () => {
    statusSnapshot = { ...statusSnapshot, isOnline: false };
    notifyStatusListeners();
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  // Periodic background flush check when there are pending items and connectivity is present
  setInterval(() => {
    if (
      navigator.onLine !== false &&
      !flushingLock &&
      (statusSnapshot.pendingUploadsCount > 0 || statusSnapshot.pendingDatabaseSync)
    ) {
      flushOfflineQueue().catch(() => {});
    }
  }, 15000);

  refreshOfflineStorageStatus().then((st) => {
    if (st.isOnline && (st.pendingUploadsCount > 0 || st.pendingDatabaseSync)) {
      flushOfflineQueue().catch(() => {});
    }
  });
}

function computeLocalBackupStats(snapshot: Record<string, any>): LocalBackupStats {
  const len = (k: string) => (Array.isArray(snapshot?.[k]) ? snapshot[k].length : 0);
  let totalRecords = 0;
  if (snapshot && typeof snapshot === 'object') {
    for (const v of Object.values(snapshot)) {
      if (Array.isArray(v)) totalRecords += v.length;
    }
  }
  return {
    students: len('students'),
    classes: len('classes'),
    courses: len('courses'),
    billets: len('billets'),
    transactions: len('transactions'),
    leads: len('leads'),
    colaboradores: len('colaboradores'),
    totalRecords,
  };
}

export async function listLocalBackupSnapshots(): Promise<LocalBackupRecord[]> {
  try {
    const db = await openOfflineDB();
    if (!db.objectStoreNames.contains(STORE_LOCAL_BACKUPS)) return [];
    const all = await idbGetAll<LocalBackupRecord>(STORE_LOCAL_BACKUPS);
    return (all || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  } catch {
    return [];
  }
}

export async function getLocalBackupSnapshot(id: string): Promise<LocalBackupRecord | undefined> {
  try {
    return await idbGet<LocalBackupRecord>(STORE_LOCAL_BACKUPS, id);
  } catch {
    return undefined;
  }
}

export async function deleteLocalBackupSnapshot(id: string): Promise<void> {
  try {
    await idbDelete(STORE_LOCAL_BACKUPS, id);
  } catch {
    // ignore
  }
}

export async function saveLocalBackupSnapshot(
  snapshot: Record<string, any>,
  options: {
    reason: LocalBackupRecord['reason'];
    label?: string;
    sourceUrl?: string;
  }
): Promise<LocalBackupRecord | null> {
  if (!snapshot || typeof snapshot !== 'object') return null;
  const stats = computeLocalBackupStats(snapshot);
  if (stats.totalRecords === 0 && options.reason !== 'manual') {
    return null;
  }

  let safeClone: Record<string, any> = snapshot;
  try {
    safeClone = JSON.parse(JSON.stringify(snapshot));
  } catch {
    // keep shallow reference if cloning fails
  }

  try {
    const existing = await listLocalBackupSnapshots();
    const latest = existing[0];
    if (
      latest &&
      options.reason !== 'pre_reset' &&
      options.reason !== 'manual' &&
      Date.now() - latest.createdAt < 15000 &&
      latest.stats?.totalRecords === stats.totalRecords &&
      (latest.sourceUrl || '') === (options.sourceUrl || '')
    ) {
      return latest;
    }

    const record: LocalBackupRecord = {
      id: `bkp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now(),
      reason: options.reason,
      label:
        options.label ||
        (options.reason === 'pre_reset'
          ? 'Backup de Segurança (Antes de Zerar)'
          : options.reason === 'url_connect'
          ? 'Backup Automático ao Conectar URL'
          : options.reason === 'cloud_pull'
          ? 'Backup Sincronizado da Nuvem'
          : 'Backup Local Manual'),
      sourceUrl: options.sourceUrl || getEffectiveDriveUrl() || undefined,
      stats,
      snapshot: safeClone,
    };

    await idbPut(STORE_LOCAL_BACKUPS, record);

    // Mantém até 12 backups locais mais recentes (preservando sempre pelo menos 1 pré-reset)
    const updated = await listLocalBackupSnapshots();
    if (updated.length > 12) {
      const keptIds = new Set<string>(updated.slice(0, 10).map((b) => b.id));
      const preResets = updated.filter((b) => b.reason === 'pre_reset').slice(0, 2);
      preResets.forEach((b) => keptIds.add(b.id));
      for (const old of updated) {
        if (!keptIds.has(old.id)) {
          await idbDelete(STORE_LOCAL_BACKUPS, old.id);
        }
      }
    }

    // Espelha também em BackupsLocais/ (.json + .xlsx), Planilhas/ (.xlsx) e Checkpoints/ (.json + .xlsx) na Pasta PC ou OPFS
    try {
      const target = await getActiveWritableRoot();
      if (target.rootDir) {
        const bkpDir = await target.rootDir.getDirectoryHandle('BackupsLocais', { create: true });
        await writeFileInDirectory(
          bkpDir,
          'backup_local_latest.json',
          JSON.stringify({
            _backupMeta: {
              id: record.id,
              createdAt: new Date(record.createdAt).toISOString(),
              reason: record.reason,
              label: record.label,
              sourceUrl: record.sourceUrl,
              stats: record.stats,
            },
            ...safeClone,
          })
        );
        const latestXlsx = buildExcelBufferFromSnapshot(safeClone);
        await writeFileInDirectory(
          bkpDir,
          'backup_local_latest.xlsx',
          new Blob([new Uint8Array(latestXlsx.buffer).buffer], { type: XLSX_MIME })
        );

        await writePlanilhasToLocal(safeClone, target.rootDir);

        const isForcedCheckpoint = options.reason === 'manual' || options.reason === 'pre_reset';
        const now = Date.now();
        if (isForcedCheckpoint || now - lastCheckpointAutoAt > 60000) {
          lastCheckpointAutoAt = now;
          await writeLocalCheckpointFiles(safeClone, {
            reason: options.reason,
            label: record.label,
            includeXlsx: true,
            explicitRootDir: target.rootDir,
          });
        }
      }
    } catch {
      // ignore folder mirror errors
    }

    return record;
  } catch {
    return null;
  }
}

export async function clearAllOfflineStorage(): Promise<void> {
  // IMPORTANTE: STORE_LOCAL_BACKUPS NÃO é apagado no reset para que o usuário
  // consiga recuperar os dados locais caso tenha zerado o sistema ou perdido dados na nuvem.
  try {
    const db = await openOfflineDB();
    await new Promise<void>((resolve, reject) => {
      const stores = db.objectStoreNames.contains(STORE_COLLECTIONS)
        ? [STORE_MEDIA, STORE_QUEUE, STORE_COLLECTIONS]
        : [STORE_MEDIA, STORE_QUEUE];
      const tx = db.transaction(stores, 'readwrite');
      tx.objectStore(STORE_MEDIA).clear();
      tx.objectStore(STORE_QUEUE).clear();
      if (db.objectStoreNames.contains(STORE_COLLECTIONS)) {
        tx.objectStore(STORE_COLLECTIONS).clear();
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore if IndexedDB is unavailable
  }
  try {
    markDatabaseSyncDirty(false);
  } catch {
    // ignore
  }
  await refreshOfflineStorageStatus().catch(() => {});
}

