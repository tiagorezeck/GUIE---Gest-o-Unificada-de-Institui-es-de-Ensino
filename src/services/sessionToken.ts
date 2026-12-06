let memoryBearerToken = '';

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
