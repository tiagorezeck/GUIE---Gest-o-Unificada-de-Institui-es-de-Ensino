import { buildAuthHeaders } from './sessionToken';

export interface ServerPontoTimeResult {
  ok: boolean;
  date?: string;
  timeHHMM?: string;
  iso?: string;
  epochMs?: number;
  ipAddress?: string;
  offlineOrUnavailable?: boolean;
  error?: string;
}

export interface ServerPontoQrVerifyResult {
  ok: boolean;
  valid?: boolean;
  date?: string;
  timeHHMM?: string;
  verifiedAt?: string;
  ipAddress?: string;
  statusCode?: number;
  offlineOrUnavailable?: boolean;
  error?: string;
}

const DEFAULT_TIMEOUT_MS = 3500;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      credentials: 'include',
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Busca a data/hora oficial de Brasília (America/Sao_Paulo) e IP no servidor (/api/ponto).
 * Retorna offlineOrUnavailable=true quando sem rede ou sem sessão (ex.: modo demo/offline).
 */
export async function fetchServerPontoTime(): Promise<ServerPontoTimeResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, offlineOrUnavailable: true, error: 'Dispositivo offline.' };
  }

  try {
    const res = await fetchWithTimeout('/api/ponto?action=server_time', {
      method: 'GET',
      cache: 'no-store',
      headers: buildAuthHeaders(),
    });

    if (res.status === 401 || res.status === 403 || res.status >= 500) {
      return {
        ok: false,
        offlineOrUnavailable: true,
        error: `Servidor indisponível (${res.status}).`,
      };
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.status !== 'success') {
      return {
        ok: false,
        offlineOrUnavailable: true,
        error: data?.message || 'Não foi possível consultar o horário oficial.',
      };
    }

    return {
      ok: true,
      date: String(data.date || ''),
      timeHHMM: String(data.timeHHMM || ''),
      iso: String(data.iso || ''),
      epochMs: typeof data.epochMs === 'number' ? data.epochMs : undefined,
      ipAddress: data.ipAddress ? String(data.ipAddress) : undefined,
    };
  } catch {
    return { ok: false, offlineOrUnavailable: true, error: 'Sem conexão com o servidor.' };
  }
}

/**
 * Valida assinatura/nonce anti-replay e retorna horário oficial de Brasília em /api/ponto.
 * Só rejeita definitivamente em 403 (assinatura inválida) ou 409 (replay detectado).
 */
export async function verifyPontoQrOnServer(params: {
  roomId: string;
  token: string;
  version?: number;
  signature?: string;
  nonce?: string;
}): Promise<ServerPontoQrVerifyResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, offlineOrUnavailable: true, error: 'Dispositivo offline.' };
  }

  try {
    const res = await fetchWithTimeout('/api/ponto?action=verify_qr', {
      method: 'POST',
      cache: 'no-store',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        action: 'verify_qr',
        roomId: params.roomId,
        token: params.token,
        version: params.version || 1,
        signature: params.signature || '',
        nonce:
          params.nonce ||
          `n-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      }),
    });

    const data = await res.json().catch(() => ({}));

    // Rejeições definitivas de segurança / anti-replay
    if (res.status === 409 || (res.status === 403 && data?.valid === false)) {
      return {
        ok: false,
        valid: false,
        statusCode: res.status,
        offlineOrUnavailable: false,
        error: data?.message || 'Validação criptográfica do QR Code recusada pelo servidor.',
      };
    }

    if (!res.ok || data?.status !== 'success') {
      return {
        ok: false,
        statusCode: res.status,
        offlineOrUnavailable: true,
        error: data?.message || `Serviço de ponto indisponível (${res.status}).`,
      };
    }

    return {
      ok: true,
      valid: true,
      date: String(data.date || ''),
      timeHHMM: String(data.timeHHMM || ''),
      verifiedAt: String(data.verifiedAt || ''),
      ipAddress: data.ipAddress ? String(data.ipAddress) : undefined,
      statusCode: res.status,
    };
  } catch {
    return { ok: false, offlineOrUnavailable: true, error: 'Sem conexão com o servidor.' };
  }
}
