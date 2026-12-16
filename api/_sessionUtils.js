import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  forwardToGoogleAppsScript,
  resolveEffectiveServerConfig,
  validateGasUrl,
} from './_driveUtils.js';

export const SESSION_COOKIE_NAME = 'learnup_session';
export const SESSION_HEADER_NAME = 'x-guie-session';
export const SESSION_SECRET_CRED_KEY = '__session_signing_secret_v1';

const PERSISTENT_DISK_SECRET_FILE = path.resolve(process.cwd(), '.data', '.session_secret');
const TMP_SECRET_FILE = path.resolve('/tmp', '.guie_data', '.session_secret');
const TMP_PREV_SECRETS_FILE = path.resolve('/tmp', '.guie_data', '.session_secret_prev');
const SECRET_FILE_CANDIDATES = [PERSISTENT_DISK_SECRET_FILE, TMP_SECRET_FILE];

const g = globalThis;
if (!g.__guieRateLimitBuckets) {
  g.__guieRateLimitBuckets = new Map();
}
if (!Array.isArray(g.__learnupPrevSecrets)) {
  g.__learnupPrevSecrets = [];
}
if (!(g.__learnupSecretsByUrl instanceof Map)) {
  g.__learnupSecretsByUrl = new Map();
}

function rememberPreviousSecret(oldSecret) {
  const clean = String(oldSecret || '').trim();
  if (clean.length < 32) return;
  const list = Array.isArray(g.__learnupPrevSecrets) ? g.__learnupPrevSecrets : [];
  if (!list.includes(clean)) {
    list.unshift(clean);
    if (list.length > 8) list.length = 8;
    g.__learnupPrevSecrets = list;
  }
  try {
    fs.mkdirSync(path.dirname(TMP_PREV_SECRETS_FILE), { recursive: true, mode: 0o700 });
    fs.writeFileSync(TMP_PREV_SECRETS_FILE, list.join('\n'), { encoding: 'utf8', mode: 0o600 });
  } catch {
    // ignore
  }
}

function readPreviousSecretsFromFile() {
  try {
    if (fs.existsSync(TMP_PREV_SECRETS_FILE)) {
      return fs
        .readFileSync(TMP_PREV_SECRETS_FILE, 'utf8')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 32);
    }
  } catch {
    // ignore
  }
  return [];
}

function writeSecretToFiles(secret) {
  const existing = readSecretFromFiles();
  if (existing && existing !== secret) {
    rememberPreviousSecret(existing);
  }
  for (const filePath of SECRET_FILE_CANDIDATES) {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
      fs.writeFileSync(filePath, secret, { encoding: 'utf8', mode: 0o600 });
      break;
    } catch {
      // Serverless read-only filesystem: try next candidate
    }
  }
}

function readSecretFromFiles(candidates = SECRET_FILE_CANDIDATES) {
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const stored = fs.readFileSync(filePath, 'utf8').trim();
        if (stored.length >= 32) {
          return stored;
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return '';
}

function loadOrCreatePersistentSecret() {
  if (g.__learnupAuthSecret) return String(g.__learnupAuthSecret);

  const fromFiles = readSecretFromFiles();
  if (fromFiles) {
    g.__learnupAuthSecret = fromFiles;
    return fromFiles;
  }

  const fresh = crypto.randomBytes(32).toString('hex');
  writeSecretToFiles(fresh);
  g.__learnupAuthSecret = fresh;
  return fresh;
}

export function getSessionSigningKey() {
  return (
    process.env.SESSION_SECRET ||
    process.env.DRIVE_API_SECRET ||
    loadOrCreatePersistentSecret()
  );
}

function getAllCandidateSigningKeys() {
  const keys = [];
  const push = (k) => {
    const s = String(k || '').trim();
    if (s && !keys.includes(s)) keys.push(s);
  };
  push(process.env.SESSION_SECRET);
  push(process.env.DRIVE_API_SECRET);
  push(g.__learnupAuthSecret);
  for (const filePath of SECRET_FILE_CANDIDATES) {
    push(readSecretFromFiles([filePath]));
  }
  if (Array.isArray(g.__learnupPrevSecrets)) {
    for (const prev of g.__learnupPrevSecrets) push(prev);
  }
  for (const prevFileKey of readPreviousSecretsFromFile()) {
    push(prevFileKey);
  }
  if (g.__learnupSecretsByUrl instanceof Map) {
    for (const urlKey of g.__learnupSecretsByUrl.values()) {
      push(urlKey);
    }
  }
  if (keys.length === 0) {
    push(getSessionSigningKey());
  }
  return keys;
}

export function resolveTargetUrlFromRequest(req, explicitCandidate) {
  const fromHeader = req?.headers?.['x-guie-target-url'];
  const headerUrl = Array.isArray(fromHeader) ? fromHeader[0] : fromHeader;
  const candidate = String(explicitCandidate || headerUrl || '').trim();
  if (!candidate) return undefined;
  const check = validateGasUrl(candidate);
  return check.valid ? check.normalizedUrl : undefined;
}

export function resolveApiTokenFromRequest(req, explicitCandidate) {
  const fromHeader = req?.headers?.['x-guie-api-token'];
  const headerToken = Array.isArray(fromHeader) ? fromHeader[0] : fromHeader;
  const candidate = String(explicitCandidate || headerToken || '').trim();
  return candidate || undefined;
}

/**
 * Garante em ambientes serverless (Vercel/Cloud Run) sem SESSION_SECRET configurado
 * que todos os workers/instâncias compartilhem a mesma chave de assinatura via store privado do servidor.
 */
export async function ensurePersistentSessionSigningKey(candidateTargetUrl, candidateApiToken) {
  const envKey = process.env.SESSION_SECRET || process.env.DRIVE_API_SECRET;
  if (envKey) return envKey;

  const effective = resolveEffectiveServerConfig();
  let driveUrl = '';
  if (candidateTargetUrl) {
    const check = validateGasUrl(String(candidateTargetUrl));
    if (check.valid) driveUrl = check.normalizedUrl;
  }
  if (!driveUrl) {
    driveUrl = effective.webappUrl || '';
  }

  if (!driveUrl) {
    return getSessionSigningKey();
  }

  const cachedForUrl =
    g.__learnupSecretsByUrl instanceof Map ? g.__learnupSecretsByUrl.get(driveUrl) : '';
  if (cachedForUrl && String(cachedForUrl).length >= 32) {
    if (g.__learnupAuthSecret && g.__learnupAuthSecret !== cachedForUrl) {
      rememberPreviousSecret(g.__learnupAuthSecret);
    }
    g.__learnupAuthSecret = cachedForUrl;
    g.__learnupAuthSecretSyncedUrl = driveUrl;
    g.__learnupAuthSecretCloudSynced = true;
    return String(cachedForUrl);
  }

  if (
    g.__learnupAuthSecret &&
    g.__learnupAuthSecretSyncedUrl === driveUrl &&
    g.__learnupAuthSecretCloudSynced === true
  ) {
    return String(g.__learnupAuthSecret);
  }

  // Se já existe em disco permanente (.data) E já confirmou sync para essa URL, evita roundtrip
  const diskSecret = readSecretFromFiles([PERSISTENT_DISK_SECRET_FILE]);
  if (diskSecret && g.__learnupAuthSecretSyncedUrl === driveUrl && g.__learnupAuthSecretCloudSynced) {
    g.__learnupAuthSecret = diskSecret;
    return diskSecret;
  }

  const now = Date.now();
  if (
    g.__learnupAuthSecretSyncedUrl === driveUrl &&
    g.__learnupAuthSecretLastCloudAttempt &&
    now - Number(g.__learnupAuthSecretLastCloudAttempt) < 10000 &&
    g.__learnupAuthSecret
  ) {
    return String(g.__learnupAuthSecret);
  }

  if (g.__learnupAuthSecretPromiseByUrl?.[driveUrl]) {
    return g.__learnupAuthSecretPromiseByUrl[driveUrl];
  }
  if (!g.__learnupAuthSecretPromiseByUrl) {
    g.__learnupAuthSecretPromiseByUrl = {};
  }

  g.__learnupAuthSecretLastCloudAttempt = now;
  g.__learnupAuthSecretPromiseByUrl[driveUrl] = (async () => {
    try {
      const credRes = await forwardToGoogleAppsScript({
        targetUrl: driveUrl,
        action: 'get_credentials',
        apiToken: candidateApiToken,
      });
      if (credRes.status === 200 && credRes.body && typeof credRes.body === 'object') {
        const creds =
          credRes.body.credentials && typeof credRes.body.credentials === 'object'
            ? { ...credRes.body.credentials }
            : {};
        const cloudSecret =
          typeof creds[SESSION_SECRET_CRED_KEY] === 'string'
            ? creds[SESSION_SECRET_CRED_KEY].trim()
            : '';

        if (cloudSecret.length >= 32) {
          if (g.__learnupAuthSecret && g.__learnupAuthSecret !== cloudSecret) {
            rememberPreviousSecret(g.__learnupAuthSecret);
          }
          g.__learnupAuthSecret = cloudSecret;
          g.__learnupAuthSecretSyncedUrl = driveUrl;
          g.__learnupAuthSecretCloudSynced = true;
          g.__learnupSecretsByUrl.set(driveUrl, cloudSecret);
          writeSecretToFiles(cloudSecret);
          return cloudSecret;
        }

        const localKey = diskSecret || readSecretFromFiles() || loadOrCreatePersistentSecret();
        creds[SESSION_SECRET_CRED_KEY] = localKey;
        await forwardToGoogleAppsScript({
          targetUrl: driveUrl,
          action: 'save_credentials',
          apiToken: candidateApiToken,
          data: creds,
        }).catch(() => {});
        g.__learnupAuthSecret = localKey;
        g.__learnupAuthSecretSyncedUrl = driveUrl;
        g.__learnupAuthSecretCloudSynced = true;
        g.__learnupSecretsByUrl.set(driveUrl, localKey);
        writeSecretToFiles(localKey);
        return localKey;
      }
    } catch {
      // Fallback para chave local em disco/memória; mantém __learnupAuthSecretCloudSynced false para tentar novamente depois
    } finally {
      delete g.__learnupAuthSecretPromiseByUrl[driveUrl];
    }
    return getSessionSigningKey();
  })();

  return g.__learnupAuthSecretPromiseByUrl[driveUrl];
}

export function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function parseCookieHeader(cookieHeader) {
  const out = {};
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

export function extractAllSessionTokens(req) {
  const candidates = [];
  const seen = new Set();
  const push = (token, viaCookie) => {
    const clean = String(token || '').trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    candidates.push({ token: clean, viaCookie });
  };

  // 1. Dedicated header (never intercepted or overwritten by Cloud Run / reverse proxies)
  const customHeader = req?.headers?.[SESSION_HEADER_NAME];
  if (typeof customHeader === 'string' && customHeader.trim()) {
    push(customHeader, false);
  } else if (Array.isArray(customHeader) && customHeader[0]) {
    push(customHeader[0], false);
  }

  // 2. Standard Authorization: Bearer header
  const authHeader = String(req?.headers?.authorization || '');
  if (/^Bearer\s+/i.test(authHeader)) {
    push(authHeader.replace(/^Bearer\s+/i, ''), false);
  }

  // 3. HttpOnly session cookie
  const cookies = parseCookieHeader(req?.headers?.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    push(cookies[SESSION_COOKIE_NAME], true);
  }

  return candidates;
}

export function extractSessionToken(req) {
  const candidates = extractAllSessionTokens(req);
  if (candidates.length === 0) return { token: '', viaCookie: false };
  for (const c of candidates) {
    if (verifySignedSessionToken(c.token)) {
      return c;
    }
  }
  return candidates[0];
}

export function verifySignedSessionToken(token) {
  try {
    const [encoded, sig] = String(token || '').split('.');
    if (!encoded || !sig) return null;
    const candidateKeys = getAllCandidateSigningKeys();
    let sigValid = false;
    for (const k of candidateKeys) {
      const expectedSig = crypto
        .createHmac('sha256', k)
        .update(encoded)
        .digest('base64url');
      if (timingSafeEqualStr(sig, expectedSig)) {
        sigValid = true;
        break;
      }
    }
    if (!sigValid) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || !parsed.sub || !parsed.exp || Date.now() > Number(parsed.exp)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function verifyRequestSession(req) {
  const candidates = extractAllSessionTokens(req);
  for (const c of candidates) {
    const claims = verifySignedSessionToken(c.token);
    if (claims) return claims;
  }
  return null;
}

export function getRequestHost(req) {
  const xfHost = req?.headers?.['x-forwarded-host']
    ? String(req.headers['x-forwarded-host']).split(',')[0].trim()
    : '';
  return xfHost || (req?.headers?.host ? String(req.headers.host).trim() : '');
}

export function isSameOriginRequest(req) {
  const origin = req?.headers?.origin ? String(req.headers.origin).trim() : '';
  const host = getRequestHost(req).toLowerCase();
  if (!origin || !host) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === host;
  } catch {
    return false;
  }
}

export function applySameOriginCors(req, res, methods = 'GET, POST, OPTIONS') {
  const origin = req?.headers?.origin ? String(req.headers.origin).trim() : '';
  const allowed = isSameOriginRequest(req);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Guie-Session, X-Guie-Target-Url, X-Guie-Api-Token'
  );
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  if (origin && allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  return allowed;
}

export function getClientIpAddress(req) {
  const xff = req?.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req?.socket?.remoteAddress || req?.ip || '127.0.0.1';
}

export function checkRateLimit(bucketKey, maxRequests, windowMs) {
  const buckets = g.__guieRateLimitBuckets;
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
