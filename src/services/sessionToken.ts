let memoryBearerToken = '';
let lastAuthenticatedAt = 0;
let pendingRenewPromise: Promise<boolean> | null = null;
const sessionExpiredListeners = new Set<(reason?: string) => void>();

export function getAuthBearerToken(): string {
  return memoryBearerToken;
}

export function setAuthBearerToken(token?: string): void {
  const clean = token ? String(token).trim() : '';
  memoryBearerToken = clean;
  if (clean) {
    lastAuthenticatedAt = Date.now();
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
 * ou o token de sessão válido (incluindo targetUrl do Google Drive quando configurado).
 */
export async function tryRenewSessionToken(targetUrl?: string): Promise<boolean> {
  if (typeof fetch === 'undefined') return false;
  if (pendingRenewPromise) return pendingRenewPromise;

  pendingRenewPromise = (async () => {
    try {
      const qs = new URLSearchParams({ action: 'me' });
      const cleanTarget = String(targetUrl || '').trim();
      if (cleanTarget) qs.set('targetUrl', cleanTarget);

      const res = await fetch(`/api/auth?${qs.toString()}`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: buildAuthHeaders({ Accept: 'application/json' }),
      });
      if (!res.ok) return false;
      const json = await res.json().catch(() => null);
      if (json?.authenticated && json?.token) {
        setAuthBearerToken(String(json.token));
        return true;
      }
      return Boolean(json?.authenticated);
    } catch {
      return false;
    } finally {
      pendingRenewPromise = null;
    }
  })();

  return pendingRenewPromise;
}
