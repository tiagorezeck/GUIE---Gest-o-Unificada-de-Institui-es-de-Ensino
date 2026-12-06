import crypto from 'crypto';

export type SessionRole =
  | 'master'
  | 'secretaria'
  | 'comercial'
  | 'marketing'
  | 'professor'
  | 'aluno'
  | 'familia';

export interface VerifiedSessionClaims {
  sub: string;
  email: string;
  role: SessionRole;
  exp: number;
}

export const SESSION_COOKIE_NAME = 'learnup_session';

const g = globalThis as any;
if (!g.__learnupAuthSecret) {
  g.__learnupAuthSecret = crypto.randomBytes(32).toString('hex');
}
if (!g.__guieRateLimitBuckets) {
  g.__guieRateLimitBuckets = new Map<string, number[]>();
}

export function getSessionSigningKey(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.DRIVE_API_SECRET ||
    String(g.__learnupAuthSecret)
  );
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractSessionToken(req: any): { token: string; viaCookie: boolean } {
  const authHeader = String(req?.headers?.authorization || '');
  if (/^Bearer\s+/i.test(authHeader)) {
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (token) return { token, viaCookie: false };
  }
  const cookies = parseCookieHeader(req?.headers?.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], viaCookie: true };
  }
  return { token: '', viaCookie: false };
}

export function verifySignedSessionToken(token: string): VerifiedSessionClaims | null {
  try {
    const [encoded, sig] = String(token || '').split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', getSessionSigningKey())
      .update(encoded)
      .digest('base64url');
    if (!timingSafeEqualStr(sig, expectedSig)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || !parsed.sub || !parsed.exp || Date.now() > Number(parsed.exp)) {
      return null;
    }
    return parsed as VerifiedSessionClaims;
  } catch {
    return null;
  }
}

export function verifyRequestSession(req: any): VerifiedSessionClaims | null {
  const { token } = extractSessionToken(req);
  if (!token) return null;
  return verifySignedSessionToken(token);
}

export function getRequestHost(req: any): string {
  const xfHost = req?.headers?.['x-forwarded-host']
    ? String(req.headers['x-forwarded-host']).split(',')[0].trim()
    : '';
  return xfHost || (req?.headers?.host ? String(req.headers.host).trim() : '');
}

export function isSameOriginRequest(req: any): boolean {
  const origin = req?.headers?.origin ? String(req.headers.origin).trim() : '';
  const host = getRequestHost(req);
  if (!origin || !host) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host === host;
  } catch {
    return false;
  }
}

export function applySameOriginCors(req: any, res: any, methods = 'GET, POST, OPTIONS'): boolean {
  const origin = req?.headers?.origin ? String(req.headers.origin).trim() : '';
  const allowed = isSameOriginRequest(req);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  if (origin && allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  return allowed;
}

export function getClientIpAddress(req: any): string {
  const xff = req?.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req?.socket?.remoteAddress || req?.ip || '127.0.0.1';
}

export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const buckets: Map<string, number[]> = g.__guieRateLimitBuckets;
  const now = Date.now();
  const cutoff = now - windowMs;
  const prev = (buckets.get(bucketKey) || []).filter((ts) => ts > cutoff);
  if (prev.length >= maxRequests) {
    const oldest = prev[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(bucketKey, prev);
    return { allowed: false, retryAfterSec };
  }
  prev.push(now);
  buckets.set(bucketKey, prev);
  if (buckets.size > 2000) {
    for (const [k, v] of buckets.entries()) {
      if (v.length === 0 || v[v.length - 1] < cutoff) buckets.delete(k);
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}
