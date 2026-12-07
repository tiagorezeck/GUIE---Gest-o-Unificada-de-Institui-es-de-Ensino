let memoryBearerToken = '';
let pendingRenewPromise: Promise<boolean> | null = null;
const sessionExpiredListeners = new Set<(reason?: string) => void>();

export function getAuthBearerToken(): string {
  return memoryBearerToken;
}

export function setAuthBearerToken(token?: string): void {
  memoryBearerToken = token ? String(token) : '';
}

export function clearAuthBearerToken(): void {
  memoryBearerToken = '';
}

export function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    ...(extra || {}),
  };
  if (memoryBearerToken) {
    headers.Authorization = `Bearer ${memoryBearerToken}`;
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
 * (ex.: quando o servidor reiniciou e girou um token antigo).
 */
export async function tryRenewSessionToken(): Promise<boolean> {
  if (typeof fetch === 'undefined') return false;
  if (pendingRenewPromise) return pendingRenewPromise;

  pendingRenewPromise = (async () => {
    try {
      const res = await fetch('/api/auth?action=me', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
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
