let memoryBearerToken = '';
let lastAuthenticatedAt = 0;
let lastExpiredNotifiedAt = 0;

export type SessionRenewResult = 'renewed' | 'unauthorized' | 'transient_error';
let pendingRenewDetailedPromise: Promise<SessionRenewResult> | null = null;
const sessionExpiredListeners = new Set<(reason?: string) => void>();

export function getAuthBearerToken(): string {
  return memoryBearerToken;
}

export function setAuthBearerToken(token?: string): void {
  const clean = token ? String(token).trim() : '';
  memoryBearerToken = clean;
  if (clean) {
    lastAuthenticatedAt = Date.now();
    lastExpiredNotifiedAt = 0;
  }
}

export function clearAuthBearerToken(): void {
  memoryBearerToken = '';
  lastAuthenticatedAt = 0;
}

export function isWithinPostLoginGrace(ms = 8000): boolean {
  return lastAuthenticatedAt > 0 && Date.now() - lastAuthenticatedAt < ms;
}

export function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    ...(extra || {}),
  };
  if (memoryBearerToken) {
    headers.Authorization = `Bearer ${memoryBearerToken}`;
    // Dedicated header that reverse proxies (e.g. Cloud Run / IAP) never overwrite or strip
    headers['X-Guie-Session'] = memoryBearerToken;
  }
  return headers;
}

export function subscribeSessionExpired(listener: (reason?: string) => void): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

export function notifySessionExpired(reason?: string): void {
  // Never kick a user out immediately after they just completed login (prevents login loops)
  if (isWithinPostLoginGrace(8000)) {
    return;
  }
  const now = Date.now();
  if (now - lastExpiredNotifiedAt < 2500) {
    return;
  }
  lastExpiredNotifiedAt = now;
  clearAuthBearerToken();
  sessionExpiredListeners.forEach((fn) => {
    try {
      fn(reason);
    } catch {
      // ignore listener errors
    }
  });
}

/**
 * Tenta renovar a sessão silenciosamente usando o cookie HttpOnly de dispositivo confiável
 * ou o token de sessão válido, diferenciando 401 real de falhas temporárias de rede/offline.
 */
export async function tryRenewSessionTokenDetailed(
  targetUrl?: string,
  apiToken?: string
): Promise<SessionRenewResult> {
  if (typeof fetch === 'undefined') return 'transient_error';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'transient_error';
  }
  if (pendingRenewDetailedPromise) return pendingRenewDetailedPromise;

  pendingRenewDetailedPromise = (async (): Promise<SessionRenewResult> => {
    try {
      const qs = new URLSearchParams({ action: 'me' });
      const cleanTarget = String(targetUrl || '').trim();
      if (cleanTarget) qs.set('targetUrl', cleanTarget);

      const cleanToken = String(apiToken || '').trim();
      const res = await fetch(`/api/auth?${qs.toString()}`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: buildAuthHeaders({
          Accept: 'application/json',
          ...(cleanTarget ? { 'X-Guie-Target-Url': cleanTarget } : {}),
          ...(cleanToken ? { 'X-Guie-Api-Token': cleanToken } : {}),
        }),
      });

      if (res.status === 401 || res.status === 403) {
        return 'unauthorized';
      }
      if (!res.ok) {
        return 'transient_error';
      }

      const json = await res.json().catch(() => null);
      if (json?.authenticated) {
        if (json?.token) {
          setAuthBearerToken(String(json.token));
        }
        return 'renewed';
      }
      return 'unauthorized';
    } catch {
      return 'transient_error';
    } finally {
      pendingRenewDetailedPromise = null;
    }
  })();

  return pendingRenewDetailedPromise;
}

export async function tryRenewSessionToken(
  targetUrl?: string,
  apiToken?: string
): Promise<boolean> {
  return (await tryRenewSessionTokenDetailed(targetUrl, apiToken)) === 'renewed';
}
