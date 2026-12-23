/**
 * Fila persistente offline & sincronização automática do Controle de Jornada (Ponto Geral & Pedagógico).
 * Salva registros em localStorage no dispositivo PWA (resiste a queda de energia, falta de internet e reload)
 * e sincroniza automaticamente quando a conexão é restabelecida, evitando duplicidade via chave idempotente.
 */

export type PontoOfflineKind =
  | 'ponto_geral_abertura'
  | 'ponto_geral_fechamento'
  | 'ponto_pedagogico_abertura'
  | 'ponto_pedagogico_fechamento';

export type PontoOfflineSyncItemStatus =
  | 'pendente'
  | 'sincronizando'
  | 'sincronizado'
  | 'erro';

export interface PontoOfflineQueueItem {
  id: string;
  entityId: string;
  kind: PontoOfflineKind;
  colaboradorId: string;
  colaboradorNome: string;
  date: string;
  timeHHMM: string;
  capturedAtIso: string;
  origin: 'qr_code' | 'contingencia_manual' | 'offline_qr' | 'offline_manual';
  reason?: string;
  summary: string;
  status: PontoOfflineSyncItemStatus;
  attempts: number;
  lastError?: string;
  syncedAt?: string;
}

const STORAGE_KEY = 'guie_ponto_offline_queue_v1';
const MAX_STORED_ITEMS = 200;

type QueueListener = (items: PontoOfflineQueueItem[]) => void;
const listeners = new Set<QueueListener>();
let flushing = false;

function readQueue(): PontoOfflineQueueItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(items: PontoOfflineQueueItem[]) {
  if (typeof window === 'undefined') return;
  try {
    // Mantém pendentes/erro + os últimos sincronizados recentes
    const trimmed = items.slice(0, MAX_STORED_ITEMS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
  listeners.forEach((fn) => {
    try {
      fn(items);
    } catch {
      // ignore listener errors
    }
  });
}

export function isDeviceOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function getPontoOfflineQueue(): PontoOfflineQueueItem[] {
  return readQueue();
}

export function getPendingPontoQueueCount(items?: PontoOfflineQueueItem[]): number {
  const list = items || readQueue();
  return list.filter((i) => i.status === 'pendente' || i.status === 'erro' || i.status === 'sincronizando').length;
}

export function subscribePontoOfflineQueue(listener: QueueListener): () => void {
  listeners.add(listener);
  listener(readQueue());
  return () => {
    listeners.delete(listener);
  };
}

export function enqueuePontoOfflineItem(params: {
  entityId: string;
  kind: PontoOfflineKind;
  colaboradorId: string;
  colaboradorNome: string;
  date: string;
  timeHHMM: string;
  origin: PontoOfflineQueueItem['origin'];
  summary: string;
  reason?: string;
  capturedAtIso?: string;
  initialStatus?: PontoOfflineSyncItemStatus;
}): PontoOfflineQueueItem {
  const current = readQueue();
  // Idempotência: evita duplicar o mesmo evento da mesma entidade
  const existing = current.find(
    (item) => item.entityId === params.entityId && item.kind === params.kind
  );
  if (existing) {
    return existing;
  }

  const nowIso = params.capturedAtIso || new Date().toISOString();
  const nextItem: PontoOfflineQueueItem = {
    id: `pq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    entityId: params.entityId,
    kind: params.kind,
    colaboradorId: params.colaboradorId,
    colaboradorNome: params.colaboradorNome,
    date: params.date,
    timeHHMM: params.timeHHMM,
    capturedAtIso: nowIso,
    origin: params.origin,
    reason: params.reason,
    summary: params.summary,
    status: params.initialStatus || (isDeviceOnline() ? 'sincronizado' : 'pendente'),
    attempts: 0,
    syncedAt:
      (params.initialStatus || (isDeviceOnline() ? 'sincronizado' : 'pendente')) === 'sincronizado'
        ? nowIso
        : undefined,
  };

  writeQueue([nextItem, ...current]);
  return nextItem;
}

export function clearSyncedPontoQueueItems(): void {
  const current = readQueue();
  writeQueue(current.filter((i) => i.status !== 'sincronizado'));
}

async function verifyServerReachability(): Promise<boolean> {
  if (!isDeviceOnline()) return false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    // Verifica conectividade real com a origem (mesmo sem sessão autenticada, HTTP 401 prova rede ativa!)
    const resp = await fetch('/version.json', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);
    return resp.status > 0;
  } catch {
    return false;
  }
}

export async function flushPontoOfflineQueue(options?: {
  onSynced?: (syncedItems: PontoOfflineQueueItem[]) => void | Promise<void>;
}): Promise<{ syncedCount: number; failedCount: number; remainingCount: number; online: boolean }> {
  if (flushing) {
    const pending = getPendingPontoQueueCount();
    return { syncedCount: 0, failedCount: 0, remainingCount: pending, online: isDeviceOnline() };
  }

  const snapshot = readQueue();
  const pendingItems = snapshot.filter((i) => i.status === 'pendente' || i.status === 'erro');
  if (pendingItems.length === 0) {
    return { syncedCount: 0, failedCount: 0, remainingCount: 0, online: isDeviceOnline() };
  }

  const reachable = await verifyServerReachability();
  if (!reachable) {
    return {
      syncedCount: 0,
      failedCount: 0,
      remainingCount: pendingItems.length,
      online: false,
    };
  }

  flushing = true;
  try {
    const ids = new Set(pendingItems.map((p) => p.id));
    writeQueue(
      readQueue().map((item) =>
        ids.has(item.id)
          ? { ...item, status: 'sincronizando', attempts: item.attempts + 1, lastError: undefined }
          : item
      )
    );

    const syncedAt = new Date().toISOString();
    const syncedList = pendingItems.map((item) => ({
      ...item,
      status: 'sincronizado' as const,
      attempts: item.attempts + 1,
      syncedAt,
      lastError: undefined,
    }));

    if (options?.onSynced) {
      await options.onSynced(syncedList);
    }

    writeQueue(
      readQueue().map((item) =>
        ids.has(item.id)
          ? { ...item, status: 'sincronizado', syncedAt, lastError: undefined }
          : item
      )
    );

    return {
      syncedCount: syncedList.length,
      failedCount: 0,
      remainingCount: getPendingPontoQueueCount(),
      online: true,
    };
  } catch (err: any) {
    const message = err?.message || 'Falha temporária ao sincronizar registros.';
    const ids = new Set(pendingItems.map((p) => p.id));
    writeQueue(
      readQueue().map((item) =>
        ids.has(item.id) ? { ...item, status: 'erro', lastError: message } : item
      )
    );
    return {
      syncedCount: 0,
      failedCount: pendingItems.length,
      remainingCount: getPendingPontoQueueCount(),
      online: true,
    };
  } finally {
    flushing = false;
  }
}

export const OFFLINE_QUEUE_LABELS: Record<PontoOfflineKind, string> = {
  ponto_geral_abertura: 'Ponto Geral (Entrada)',
  ponto_geral_fechamento: 'Ponto Geral (Saída)',
  ponto_pedagogico_abertura: 'Ponto Pedagógico (Início Aula)',
  ponto_pedagogico_fechamento: 'Ponto Pedagógico (Fim Aula)',
};
