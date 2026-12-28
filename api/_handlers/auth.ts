import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import {
  fetchFullDatabaseSnapshotFromGas,
  forwardToGoogleAppsScript,
  resolveEffectiveServerConfig,
  validateGasUrl,
} from '../_driveUtils.js';
import {
  ensurePersistentSessionSigningKey,
  extractSessionToken,
  getSessionSigningKey,
  resolveApiTokenFromRequest,
  resolveTargetUrlFromRequest,
  SESSION_SECRET_CRED_KEY,
  verifySignedSessionToken,
} from '../_sessionUtils.js';
import {
  extractExtraVaultKeys,
  isServerlessRuntime,
} from '../_serverVault.js';

type UserRole =
  | 'master'
  | 'socio'
  | 'diretor'
  | 'secretaria'
  | 'comercial'
  | 'marketing'
  | 'professor'
  | 'instrutor'
  | 'limpeza'
  | 'freelancer'
  | 'aluno'
  | 'familia';

type AccountStatus = 'pendente' | 'ativo' | 'bloqueado' | 'rejeitado';

type ColabDepartment =
  | 'Pedagógico'
  | 'Comercial'
  | 'Secretaria'
  | 'Financeiro'
  | 'Direção'
  | 'Marketing'
  | 'Operacional & Manutenção'
  | 'Geral';

type ColabContractType = 'CLT' | 'PJ' | 'Horista' | 'Freelancer' | 'Estágio';

interface PendingColaboradorData {
  cpf?: string;
  rg?: string;
  birthDate?: string;
  jobTitle?: string;
  department?: ColabDepartment;
  contractType?: ColabContractType;
  pixKey?: string;
  bankInfo?: string;
  signatureDataUrl?: string;
  notes?: string;
  secondaryRoles?: UserRole[];
}

interface StoredAccount {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  secondaryRoles?: UserRole[];
  requestedRole?: UserRole;
  status: AccountStatus;
  avatar?: string;
  teacherId?: string;
  studentId?: string;
  linkedStudentIds?: string[];
  colaboradorId?: string;
  inviteCodeUsed?: string;
  accessNotes?: string;
  createdAt: string;
  approvedAt?: string;
  approvedBy?: string;
  isDefaultAdmin?: boolean;
  needsSetup?: boolean;
  hasPassword?: boolean;
  allowFirstAccessPassword?: boolean;
  passwordPendingApproval?: boolean;
  passwordRequestedAt?: string;
  pendingColaboradorData?: PendingColaboradorData;
}

interface StoredInviteLink {
  id: string;
  code: string;
  label: string;
  inviteType?: 'acesso_simples' | 'colaborador_completo';
  defaultRole: UserRole;
  defaultJobTitle?: string;
  defaultDepartment?: ColabDepartment;
  targetColaboradorId?: string;
  allowRoleSelection: boolean;
  requiresApproval: boolean;
  createdBy: string;
  createdAt: string;
  expiresAt?: string;
  active: boolean;
  usageCount: number;
}

interface StoredDeviceToken {
  id: string;
  userId: string;
  tokenHash: string;
  createdAt: string;
  expiresAt: string;
}

interface StoredPasskey {
  id: string; // base64url credential ID
  userId: string;
  publicKeyBase64: string;
  counter: number;
  transports?: string[];
  deviceType?: string;
  backedUp?: boolean;
  label?: string;
  createdAt: string;
}

interface StoredCredentialEntry {
  userId: string;
  email: string;
  passwordHash: string;
  updatedAt: string;
  pendingPasswordHash?: string;
  pendingUpdatedAt?: string;
}

interface AuthStoreData {
  _driveUrl?: string;
  userAccounts: StoredAccount[];
  inviteLinks: StoredInviteLink[];
  credentials: Record<string, StoredCredentialEntry>;
  deviceTokens?: StoredDeviceToken[];
  passkeys?: StoredPasskey[];
}

const LOCAL_AUTH_FILE = path.resolve(process.cwd(), 'auth-store.json');
const AUTH_FILE_CANDIDATES = isServerlessRuntime() ? [] : [LOCAL_AUTH_FILE];
const SESSION_COOKIE_NAME = 'learnup_session';
const DEVICE_COOKIE_NAME = 'learnup_device';
const MANUAL_LOGOUT_COOKIE_NAME = 'learnup_manual_logout';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEVICE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ALLOWED_PUBLIC_ROLES: UserRole[] = [
  'aluno',
  'familia',
  'professor',
  'instrutor',
  'secretaria',
  'comercial',
  'marketing',
  'limpeza',
  'freelancer',
];
const ALL_ROLES: UserRole[] = ['master', 'socio', 'diretor', ...ALLOWED_PUBLIC_ROLES];

function canManageSchoolUsers(role?: string | null): boolean {
  return role === 'master' || role === 'socio' || role === 'diretor';
}

function sanitizeSecondaryRoles(
  raw: unknown,
  primaryRole: UserRole,
  options?: { allowPrivileged?: boolean; existingAllowed?: UserRole[]; staffOnly?: boolean }
): UserRole[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const existingSet = new Set(options?.existingAllowed || []);
  const out: UserRole[] = [];
  const seen = new Set<UserRole>([primaryRole]);
  for (const item of raw) {
    const r = String(item || '').trim() as UserRole;
    if (!r || seen.has(r) || r === 'master') continue;
    if (!ALL_ROLES.includes(r)) continue;
    if (options?.staffOnly && (r === 'aluno' || r === 'familia')) continue;
    const isPriv = r === 'socio' || r === 'diretor';
    if (isPriv && !options?.allowPrivileged && !existingSet.has(r)) continue;
    seen.add(r);
    out.push(r);
    if (out.length >= 8) break;
  }
  return out.length > 0 ? out : undefined;
}

const SYSTEM_LOGO_AVATAR = '/guie-g.png';
const LEGACY_PLACEHOLDER_AVATARS = new Set([
  'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100&h=100&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100&h=100&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=100&h=100&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&h=100&fit=crop&crop=faces',
]);

function sanitizeAvatarInput(raw: unknown): { valid: boolean; value: string } {
  const str = String(raw ?? '').trim();
  if (!str) return { valid: true, value: '' };
  if (str.length > 600_000) return { valid: false, value: '' };
  if (str === SYSTEM_LOGO_AVATAR || str === '/icon.svg') return { valid: true, value: SYSTEM_LOGO_AVATAR };
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(str)) {
    return { valid: true, value: str };
  }
  try {
    const u = new URL(str);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      return { valid: true, value: str };
    }
  } catch {
    // invalid URL
  }
  return { valid: false, value: '' };
}

const g = globalThis as any;
if (!g.__learnupAuthStore) {
  g.__learnupAuthStore = null;
}

function getSigningKey(): string {
  return getSessionSigningKey();
}

const ALLOWED_DEPARTMENTS: ColabDepartment[] = [
  'Pedagógico',
  'Comercial',
  'Secretaria',
  'Financeiro',
  'Direção',
  'Marketing',
  'Operacional & Manutenção',
  'Geral',
];

const ALLOWED_CONTRACT_TYPES: ColabContractType[] = [
  'CLT',
  'PJ',
  'Horista',
  'Freelancer',
  'Estágio',
];

function sanitizeSignatureInput(raw: unknown): { valid: boolean; value: string } {
  const str = String(raw ?? '').trim();
  if (!str) return { valid: true, value: '' };
  if (str.length > 400_000) return { valid: false, value: '' };
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(str)) {
    return { valid: true, value: str };
  }
  return { valid: false, value: '' };
}

function sanitizePendingColaboradorData(raw: any): {
  valid: boolean;
  error?: string;
  value?: PendingColaboradorData;
} {
  if (!raw || typeof raw !== 'object') return { valid: true, value: undefined };
  const sigCheck = sanitizeSignatureInput(raw.signatureDataUrl);
  if (!sigCheck.valid) {
    return {
      valid: false,
      error: 'Assinatura digital inválida ou muito grande (máx. 300 KB).',
    };
  }
  const rawDept = String(raw.department || '').trim() as ColabDepartment;
  const rawContract = String(raw.contractType || '').trim() as ColabContractType;
  const cleaned: PendingColaboradorData = {
    cpf: String(raw.cpf || '').trim().slice(0, 20) || undefined,
    rg: String(raw.rg || '').trim().slice(0, 24) || undefined,
    birthDate: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.birthDate || '').trim())
      ? String(raw.birthDate).trim()
      : undefined,
    jobTitle: String(raw.jobTitle || '').trim().replace(/\s+/g, ' ').slice(0, 80) || undefined,
    department: ALLOWED_DEPARTMENTS.includes(rawDept) ? rawDept : undefined,
    contractType: ALLOWED_CONTRACT_TYPES.includes(rawContract) ? rawContract : undefined,
    pixKey: String(raw.pixKey || '').trim().slice(0, 120) || undefined,
    bankInfo: String(raw.bankInfo || '').trim().slice(0, 180) || undefined,
    signatureDataUrl: sigCheck.value || undefined,
    notes: String(raw.notes || '').trim().slice(0, 500) || undefined,
    secondaryRoles: sanitizeSecondaryRoles(raw.secondaryRoles, 'master', {
      allowPrivileged: false,
      staffOnly: true,
    }),
  };
  return { valid: true, value: cleaned };
}

function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

function normalizeName(name: string): string {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function normalizeNameLoose(name: string): string {
  return normalizeName(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isWeakDefaultPassword(password: string): boolean {
  const lowered = password.trim().toLowerCase();
  return lowered === 'admin' || lowered === '123456' || lowered === '12345678';
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

// Lightweight per-IP in-memory rate limiter for public auth actions
if (!g.__learnupAuthRateMap) {
  g.__learnupAuthRateMap = new Map<string, number[]>();
}

function getClientIp(req: any): string {
  const xf = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return xf || String(req.socket?.remoteAddress || 'unknown');
}

function checkPublicRateLimit(
  req: any,
  bucket: string,
  maxRequests = 20,
  windowMs = 10 * 60 * 1000
): boolean {
  const map: Map<string, number[]> = g.__learnupAuthRateMap;
  const key = `${bucket}:${getClientIp(req)}`;
  const now = Date.now();
  const prev = (map.get(key) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= maxRequests) {
    map.set(key, prev);
    return false;
  }
  prev.push(now);
  map.set(key, prev);
  if (map.size > 2000) {
    const firstKey = map.keys().next().value;
    if (firstKey) map.delete(firstKey);
  }
  return true;
}

function findAccountsByIdentifier(store: AuthStoreData, rawIdentifier: string): StoredAccount[] {
  const normName = normalizeName(rawIdentifier);
  const looseName = normalizeNameLoose(rawIdentifier);
  const normEmail = normalizeEmail(rawIdentifier);

  const exact = store.userAccounts.filter((u) => {
    if (isPlaceholderAdmin(u)) return false;
    if (normalizeName(u.name) === normName) return true;
    if (u.email && normEmail && normalizeEmail(u.email) === normEmail) return true;
    return false;
  });
  if (exact.length > 0) return exact;

  return store.userAccounts.filter((u) => {
    if (isPlaceholderAdmin(u)) return false;
    return normalizeNameLoose(u.name) === looseName;
  });
}

function findCredentialForAccount(
  store: AuthStoreData,
  account: StoredAccount
): StoredCredentialEntry | undefined {
  if (store.credentials[account.id]) {
    return store.credentials[account.id];
  }
  const em = normalizeEmail(account.email || '');
  if (em && store.credentials[em]) {
    return store.credentials[em];
  }
  return Object.values(store.credentials).find((c) => c && c.userId === account.id);
}

function resolveWebAuthnContext(req: any): { rpID: string; expectedOrigin: string[] } {
  const originHeader = req.headers?.origin ? String(req.headers.origin).trim() : '';
  const xfHost = req.headers?.['x-forwarded-host']
    ? String(req.headers['x-forwarded-host']).split(',')[0].trim()
    : '';
  const host = xfHost || (req.headers?.host ? String(req.headers.host).trim() : 'localhost:3000');
  const proto = isHttpsRequest(req) ? 'https' : 'http';
  const fallbackOrigin = `${proto}://${host}`;

  const origins = new Set<string>([fallbackOrigin]);
  let rpID = host.split(':')[0] || 'localhost';

  if (originHeader) {
    try {
      const parsed = new URL(originHeader);
      if (parsed.host === host) {
        origins.add(parsed.origin);
        rpID = parsed.hostname;
      }
    } catch {
      // ignore invalid origin
    }
  }

  return { rpID, expectedOrigin: Array.from(origins) };
}

function signWebAuthnChallenge(payload: {
  challenge: string;
  userId?: string;
  rpID: string;
  expectedOrigin: string[];
}): string {
  const full = {
    ...payload,
    exp: Date.now() + 5 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningKey())
    .update(`webauthn:${encoded}`)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyWebAuthnChallenge(token: string): {
  challenge: string;
  userId?: string;
  rpID: string;
  expectedOrigin: string[];
  exp: number;
} | null {
  try {
    const [encoded, sig] = String(token || '').split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', getSigningKey())
      .update(`webauthn:${encoded}`)
      .digest('base64url');
    if (!timingSafeStringEqual(sig, expectedSig)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || !parsed.challenge || !parsed.exp || Date.now() > Number(parsed.exp)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function defaultAvatarForRole(role: UserRole): string {
  return role === 'master' ? SYSTEM_LOGO_AVATAR : '';
}

function resolvePublicAvatar(role: UserRole, storedAvatar?: string): string {
  if (role === 'master') return SYSTEM_LOGO_AVATAR;
  const trimmed = String(storedAvatar || '').trim();
  if (!trimmed || LEGACY_PLACEHOLDER_AVATARS.has(trimmed)) return '';
  return trimmed;
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(account: StoredAccount): string {
  const payload = {
    sub: account.id,
    email: account.email,
    role: account.role,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningKey())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(
  token: string
): { sub: string; email: string; role: UserRole; exp: number } | null {
  return verifySignedSessionToken(token) as {
    sub: string;
    email: string;
    role: UserRole;
    exp: number;
  } | null;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function extractRequestToken(req: any): { token: string; viaCookie: boolean } {
  return extractSessionToken(req);
}

function isHttpsRequest(req: any): boolean {
  const xfProto = String(req.headers?.['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const xfPort = String(req.headers?.['x-forwarded-port'] || '')
    .split(',')[0]
    .trim();
  return (
    Boolean(req.secure) ||
    xfProto === 'https' ||
    String(req.headers?.['x-forwarded-ssl'] || '').toLowerCase() === 'on' ||
    xfPort === '443' ||
    String(req.headers?.origin || '').startsWith('https://') ||
    String(req.headers?.referer || '').startsWith('https://')
  );
}

function appendSetCookie(res: any, cookieValue: string) {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', [cookieValue]);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieValue]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieValue]);
  }
}

function buildCookieString(req: any, name: string, value: string, maxAgeSeconds: number): string {
  const attrs = [
    `${name}=${encodeURIComponent(value)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttpsRequest(req)) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  return attrs.join('; ');
}

function isSameOriginOrTrusted(req: any): boolean {
  const origin = req.headers?.origin ? String(req.headers.origin) : '';
  const forwardedHost = req.headers?.['x-forwarded-host']
    ? String(req.headers['x-forwarded-host']).split(',')[0].trim()
    : '';
  const host = (forwardedHost || (req.headers?.host ? String(req.headers.host) : '')).toLowerCase();
  if (!origin || !host) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === host;
  } catch {
    return false;
  }
}

function isDevQuickLoginAllowed(): boolean {
  return process.env.NODE_ENV !== 'production' && !String(process.env.ADMIN_PASSCODE || '').trim();
}

function setSessionCookie(req: any, res: any, token: string) {
  appendSetCookie(
    res,
    buildCookieString(req, SESSION_COOKIE_NAME, token, Math.floor(SESSION_TTL_MS / 1000))
  );
  appendSetCookie(res, buildCookieString(req, MANUAL_LOGOUT_COOKIE_NAME, '', 0));
}

function clearSessionCookie(req: any, res: any, markManualLogout = false) {
  appendSetCookie(res, buildCookieString(req, SESSION_COOKIE_NAME, '', 0));
  if (markManualLogout) {
    appendSetCookie(
      res,
      buildCookieString(req, MANUAL_LOGOUT_COOKIE_NAME, '1', Math.floor(DEVICE_TTL_MS / 1000))
    );
  }
}

function hashDeviceToken(rawToken: string): string {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

function issueTrustedDeviceToken(
  req: any,
  res: any,
  store: AuthStoreData,
  userId: string
): AuthStoreData {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashDeviceToken(rawToken);
  const now = Date.now();
  const existing = Array.isArray(store.deviceTokens) ? store.deviceTokens : [];
  const validExisting = existing.filter(
    (t) => t?.tokenHash && new Date(t.expiresAt).getTime() > now
  );
  const nextTokens: StoredDeviceToken[] = [
    {
      id: `dev-${crypto.randomBytes(4).toString('hex')}`,
      userId,
      tokenHash,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + DEVICE_TTL_MS).toISOString(),
    },
    ...validExisting,
  ].slice(0, 30);

  appendSetCookie(
    res,
    buildCookieString(req, DEVICE_COOKIE_NAME, rawToken, Math.floor(DEVICE_TTL_MS / 1000))
  );
  appendSetCookie(res, buildCookieString(req, MANUAL_LOGOUT_COOKIE_NAME, '', 0));

  return {
    ...store,
    deviceTokens: nextTokens,
  };
}

function clearTrustedDeviceCookie(req: any, res: any, store?: AuthStoreData): AuthStoreData | undefined {
  const cookies = parseCookies(req.headers?.cookie);
  const rawToken = cookies[DEVICE_COOKIE_NAME];
  appendSetCookie(res, buildCookieString(req, DEVICE_COOKIE_NAME, '', 0));
  appendSetCookie(res, buildCookieString(req, MANUAL_LOGOUT_COOKIE_NAME, '', 0));
  if (!store) return undefined;
  if (!rawToken) return store;
  const targetHash = hashDeviceToken(rawToken);
  return {
    ...store,
    deviceTokens: (store.deviceTokens || []).filter((t) => t.tokenHash !== targetHash),
  };
}

function findAccountByDeviceCookie(
  req: any,
  store: AuthStoreData
): { account: StoredAccount; deviceToken: StoredDeviceToken; manualLogout: boolean } | null {
  const cookies = parseCookies(req.headers?.cookie);
  const rawToken = cookies[DEVICE_COOKIE_NAME];
  const manualLogout = cookies[MANUAL_LOGOUT_COOKIE_NAME] === '1';
  if (!rawToken) return null;
  const targetHash = hashDeviceToken(rawToken);
  const now = Date.now();
  const tokens = Array.isArray(store.deviceTokens) ? store.deviceTokens : [];
  const matched = tokens.find(
    (t) =>
      t?.tokenHash &&
      t.tokenHash.length === targetHash.length &&
      timingSafeStringEqual(t.tokenHash, targetHash) &&
      new Date(t.expiresAt).getTime() > now
  );
  if (!matched) return null;
  const account = store.userAccounts.find((u) => u.id === matched.userId);
  if (!account || account.status !== 'ativo') return null;
  return { account, deviceToken: matched, manualLogout };
}

function readLocalAuthFile(expectedDriveUrl?: string): AuthStoreData {
  for (const filePath of AUTH_FILE_CANDIDATES) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw || '{}');
        const storedUrl = typeof parsed._driveUrl === 'string' ? parsed._driveUrl : '';
        if (expectedDriveUrl && storedUrl && storedUrl !== expectedDriveUrl) {
          continue;
        }
        const rawCreds =
          parsed.credentials && typeof parsed.credentials === 'object' ? { ...parsed.credentials } : {};
        for (const k of Object.keys(rawCreds)) {
          if (k.startsWith('__')) {
            delete (rawCreds as any)[k];
          }
        }
        return {
          _driveUrl: storedUrl || undefined,
          userAccounts: Array.isArray(parsed.userAccounts) ? parsed.userAccounts : [],
          inviteLinks: Array.isArray(parsed.inviteLinks) ? parsed.inviteLinks : [],
          credentials: rawCreds,
          deviceTokens: Array.isArray(parsed.deviceTokens) ? parsed.deviceTokens : [],
          passkeys: Array.isArray(parsed.passkeys) ? parsed.passkeys : [],
        };
      }
    } catch {
      // Try next candidate
    }
  }
  const mem = g.__learnupAuthStore as AuthStoreData | undefined;
  if (mem && (!expectedDriveUrl || !mem._driveUrl || mem._driveUrl === expectedDriveUrl)) {
    return mem;
  }
  return { userAccounts: [], inviteLinks: [], credentials: {}, deviceTokens: [], passkeys: [] };
}

function writeLocalAuthFile(data: AuthStoreData, driveUrl?: string) {
  const payload: AuthStoreData = {
    ...data,
    ...(driveUrl !== undefined ? { _driveUrl: driveUrl } : {}),
  };
  g.__learnupAuthStore = payload;
  if (isServerlessRuntime()) {
    return;
  }
  const serialized = JSON.stringify(payload, null, 2);
  for (const filePath of AUTH_FILE_CANDIDATES) {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, serialized, 'utf-8');
      break;
    } catch {
      // Read-only filesystem: keep in-memory cache + Google Drive persistence
    }
  }
}

function resolveDriveUrl(candidate?: string, preferCandidate = false): string {
  const effective = resolveEffectiveServerConfig();
  const checkedCandidate = candidate ? validateGasUrl(candidate) : null;
  if ((preferCandidate || effective.source !== 'env') && checkedCandidate?.valid) {
    return checkedCandidate.normalizedUrl;
  }
  if (effective.webappUrl) return effective.webappUrl;
  if (checkedCandidate?.valid) return checkedCandidate.normalizedUrl;
  return '';
}

const DEFAULT_ADMIN_ID = 'usr-default-admin';
const DEV_MASTER_ID = 'usr-dev-master';

function isPlaceholderAdmin(acc?: StoredAccount | null): boolean {
  if (!acc) return false;
  return Boolean(
    acc.isDefaultAdmin === true ||
      acc.id === DEFAULT_ADMIN_ID ||
      acc.id === DEV_MASTER_ID
  );
}

function hasRealConfiguredAdmin(store: AuthStoreData): boolean {
  return store.userAccounts.some(
    (u) => u.role === 'master' && u.status === 'ativo' && !isPlaceholderAdmin(u)
  );
}

function resolveAccountFromClaims(
  claims: { sub: string; role?: UserRole; name?: string } | null | undefined,
  store: AuthStoreData
): StoredAccount | undefined {
  if (!claims?.sub) return undefined;
  const direct = store.userAccounts.find((u) => u.id === claims.sub);
  if (direct) return direct;

  const nowIso = new Date().toISOString();
  if (claims.sub === DEFAULT_ADMIN_ID && !hasRealConfiguredAdmin(store)) {
    return {
      id: DEFAULT_ADMIN_ID,
      name: 'Administrador',
      email: '',
      role: 'master',
      requestedRole: 'master',
      status: 'ativo',
      isDefaultAdmin: true,
      avatar: defaultAvatarForRole('master'),
      createdAt: nowIso,
      approvedAt: nowIso,
      approvedBy: 'Primeiro Acesso (Pendente Conclusão)',
    };
  }

  if (isDevQuickLoginAllowed() && claims.sub.startsWith('usr-dev-')) {
    const devRole = claims.sub.slice('usr-dev-'.length) as UserRole;
    if (ALL_ROLES.includes(devRole)) {
      return {
        id: claims.sub,
        name: String(claims.name || 'Dev User'),
        email: '',
        phone: '',
        role: devRole,
        requestedRole: devRole,
        status: 'ativo',
        avatar: defaultAvatarForRole(devRole),
        createdAt: nowIso,
        approvedAt: nowIso,
        approvedBy: 'Modo Desenvolvimento',
      };
    }
  }

  return undefined;
}

function sanitizeAccount(
  acc: StoredAccount,
  options?: { store?: AuthStoreData; includeSensitivePending?: boolean }
): StoredAccount {
  const { ...copy } = acc;
  delete (copy as any).passwordHash;
  delete (copy as any).pendingPasswordHash;
  const needsSetup = isPlaceholderAdmin(acc);
  const cred = options?.store ? findCredentialForAccount(options.store, acc) : undefined;
  const hasPassword = options?.store ? Boolean(cred?.passwordHash) : acc.hasPassword;
  const passwordPendingApproval = options?.store
    ? Boolean(acc.passwordPendingApproval || cred?.pendingPasswordHash)
    : Boolean(acc.passwordPendingApproval);

  if (!options?.includeSensitivePending) {
    delete copy.pendingColaboradorData;
  }

  return {
    ...copy,
    avatar: resolvePublicAvatar(copy.role, copy.avatar),
    needsSetup,
    ...(hasPassword !== undefined ? { hasPassword } : {}),
    allowFirstAccessPassword: Boolean(acc.allowFirstAccessPassword),
    passwordPendingApproval,
  };
}

function sanitizeManagedAccounts(store: AuthStoreData): StoredAccount[] {
  return store.userAccounts.map((u) =>
    sanitizeAccount(u, { store, includeSensitivePending: true })
  );
}

function mergeAccountArrays(primary: StoredAccount[], secondary: StoredAccount[]): StoredAccount[] {
  const byId = new Map<string, StoredAccount>();
  for (const acc of secondary) {
    if (acc?.id) byId.set(acc.id, sanitizeAccount(acc, { includeSensitivePending: true }));
  }
  for (const acc of primary) {
    if (acc?.id) byId.set(acc.id, sanitizeAccount(acc, { includeSensitivePending: true }));
  }
  return Array.from(byId.values());
}

function mergeInviteArrays(primary: StoredInviteLink[], secondary: StoredInviteLink[]): StoredInviteLink[] {
  const byId = new Map<string, StoredInviteLink>();
  for (const inv of secondary) {
    if (inv?.id) byId.set(inv.id, inv);
  }
  for (const inv of primary) {
    if (inv?.id) byId.set(inv.id, inv);
  }
  return Array.from(byId.values());
}

async function loadAuthState(options?: {
  targetUrl?: string;
  apiToken?: string;
  preferCache?: boolean;
  preferCandidate?: boolean;
}): Promise<{
  store: AuthStoreData;
  driveDbSnapshot: Record<string, any> | null;
  driveUrl: string;
  driveReachable: boolean;
}> {
  const driveUrl = resolveDriveUrl(options?.targetUrl, Boolean(options?.preferCandidate));
  const local = readLocalAuthFile(driveUrl || undefined);
  const cachedDriveUrl = String(g.__learnupAuthStoreDriveUrl || '');
  const urlChanged = Boolean(driveUrl && cachedDriveUrl && cachedDriveUrl !== driveUrl);
  const effectiveApiToken = options?.apiToken;

  if (
    !driveUrl ||
    (!urlChanged &&
      options?.preferCache &&
      (local.userAccounts.length > 0 || Object.keys(local.credentials).length > 0))
  ) {
    return { store: local, driveDbSnapshot: null, driveUrl, driveReachable: true };
  }

  try {
    const [dbRes, credRes] = await Promise.all([
      fetchFullDatabaseSnapshotFromGas({
        targetUrl: driveUrl,
        apiToken: effectiveApiToken,
        nocache: true,
      }),
      forwardToGoogleAppsScript({
        targetUrl: driveUrl,
        apiToken: effectiveApiToken,
        action: 'get_credentials',
      }),
    ]);

    const driveData =
      dbRes.ok && dbRes.data && typeof dbRes.data === 'object'
        ? dbRes.data
        : null;

    const driveUsers: StoredAccount[] = Array.isArray(driveData?.userAccounts)
      ? driveData!.userAccounts
      : [];
    const driveInvites: StoredInviteLink[] = Array.isArray(driveData?.inviteLinks)
      ? driveData!.inviteLinks
      : [];
    const rawDriveCreds =
      credRes.status === 200 &&
      credRes.body?.credentials &&
      typeof credRes.body.credentials === 'object'
        ? { ...(credRes.body.credentials as Record<string, any>) }
        : {};
    const drivePasskeys: StoredPasskey[] = Array.isArray(rawDriveCreds.__passkeys_v1)
      ? rawDriveCreds.__passkeys_v1
      : [];
    const driveDeviceTokens: StoredDeviceToken[] = Array.isArray(rawDriveCreds.__device_tokens_v1)
      ? rawDriveCreds.__device_tokens_v1
      : [];
    const extraVaultKeys = extractExtraVaultKeys(rawDriveCreds);
    if (Object.keys(extraVaultKeys).length > 0) {
      g.__learnupPreservedVaultKeys = extraVaultKeys;
    }
    delete rawDriveCreds.__passkeys_v1;
    delete rawDriveCreds.__device_tokens_v1;
    delete rawDriveCreds[SESSION_SECRET_CRED_KEY];
    for (const k of Object.keys(extraVaultKeys)) {
      delete rawDriveCreds[k];
    }

    const passkeyMap = new Map<string, StoredPasskey>();
    for (const pk of local.passkeys || []) {
      if (pk?.id) passkeyMap.set(pk.id, pk);
    }
    for (const pk of drivePasskeys) {
      if (pk?.id) passkeyMap.set(pk.id, pk);
    }

    const nowMs = Date.now();
    const deviceMap = new Map<string, StoredDeviceToken>();
    for (const dt of local.deviceTokens || []) {
      if (dt?.tokenHash && new Date(dt.expiresAt).getTime() > nowMs) {
        deviceMap.set(dt.tokenHash, dt);
      }
    }
    for (const dt of driveDeviceTokens) {
      if (dt?.tokenHash && new Date(dt.expiresAt).getTime() > nowMs) {
        deviceMap.set(dt.tokenHash, dt);
      }
    }

    // Se o Google Drive passou por um reset total (resetAt) e está sem usuários/credenciais,
    // descarta contas locais antigas anteriores ao reset para nunca ressuscitá-las.
    const driveResetAtRaw = driveData?._meta?.resetAt ? String(driveData._meta.resetAt) : '';
    const driveResetMs = driveResetAtRaw ? new Date(driveResetAtRaw).getTime() : 0;
    const driveWasWipedClean =
      Number.isFinite(driveResetMs) &&
      driveResetMs > 0 &&
      driveUsers.length === 0 &&
      Object.keys(rawDriveCreds).length === 0;

    if (driveWasWipedClean) {
      const freshLocalUsers = (local.userAccounts || []).filter((u) => {
        const createdMs = u?.createdAt ? new Date(u.createdAt).getTime() : 0;
        return Number.isFinite(createdMs) && createdMs > driveResetMs;
      });
      const freshIds = new Set(freshLocalUsers.map((u) => u.id));
      const freshCreds: AuthStoreData['credentials'] = {};
      for (const [k, v] of Object.entries(local.credentials || {})) {
        if (freshIds.has(k) || (v?.userId && freshIds.has(v.userId))) {
          freshCreds[k] = v;
        }
      }
      const cleanMerged: AuthStoreData = {
        _driveUrl: driveUrl,
        userAccounts: freshLocalUsers,
        inviteLinks: (local.inviteLinks || []).filter((inv) => {
          const createdMs = inv?.createdAt ? new Date(inv.createdAt).getTime() : 0;
          return Number.isFinite(createdMs) && createdMs > driveResetMs;
        }),
        credentials: freshCreds,
        deviceTokens: (local.deviceTokens || []).filter((dt) => freshIds.has(dt.userId)),
        passkeys: (local.passkeys || []).filter((pk) => freshIds.has(pk.userId)),
      };
      writeLocalAuthFile(cleanMerged, driveUrl);
      g.__learnupAuthStoreDriveUrl = driveUrl;
      return { store: cleanMerged, driveDbSnapshot: driveData, driveUrl, driveReachable: true };
    }

    const sameDriveStore = !local._driveUrl || local._driveUrl === driveUrl;
    const merged: AuthStoreData = sameDriveStore
      ? {
          _driveUrl: driveUrl,
          userAccounts: mergeAccountArrays(driveUsers, local.userAccounts),
          inviteLinks: mergeInviteArrays(driveInvites, local.inviteLinks),
          credentials: { ...local.credentials, ...(rawDriveCreds as AuthStoreData['credentials']) },
          deviceTokens: Array.from(deviceMap.values()).slice(0, 60),
          passkeys: Array.from(passkeyMap.values()),
        }
      : {
          _driveUrl: driveUrl,
          userAccounts: driveUsers,
          inviteLinks: driveInvites,
          credentials: rawDriveCreds as AuthStoreData['credentials'],
          deviceTokens: driveDeviceTokens.filter((dt) => dt?.tokenHash && new Date(dt.expiresAt).getTime() > nowMs).slice(0, 60),
          passkeys: drivePasskeys,
        };

    writeLocalAuthFile(merged, driveUrl);
    g.__learnupAuthStoreDriveUrl = driveUrl;
    return { store: merged, driveDbSnapshot: driveData, driveUrl, driveReachable: true };
  } catch {
    return { store: local, driveDbSnapshot: null, driveUrl, driveReachable: false };
  }
}

async function persistAuthState(params: {
  nextStore: AuthStoreData;
  driveUrl: string;
  driveDbSnapshot: Record<string, any> | null;
  apiToken?: string;
  newNotification?: {
    title: string;
    message: string;
    type: 'info' | 'success' | 'warning' | 'error';
    link?: string;
  };
}): Promise<{ driveSynced: boolean }> {
  writeLocalAuthFile(params.nextStore, params.driveUrl);

  if (!params.driveUrl) {
    return { driveSynced: false };
  }

  try {
    const reqToken = params.apiToken || g.__learnupCurrentReqApiToken;
    const [freshDb, existingCredRes] = await Promise.all([
      fetchFullDatabaseSnapshotFromGas({
        targetUrl: params.driveUrl,
        apiToken: reqToken,
        nocache: true,
      }),
      forwardToGoogleAppsScript({
        targetUrl: params.driveUrl,
        apiToken: reqToken,
        action: 'get_credentials',
      }),
    ]);

    const hasSafeBase =
      (freshDb.ok && freshDb.data && typeof freshDb.data === 'object') ||
      (params.driveDbSnapshot && typeof params.driveDbSnapshot === 'object');

    const latestCloudCreds =
      existingCredRes.status === 200 &&
      existingCredRes.body?.credentials &&
      typeof existingCredRes.body.credentials === 'object'
        ? (existingCredRes.body.credentials as Record<string, any>)
        : {};
    const preservedVaultKeys = {
      ...(g.__learnupPreservedVaultKeys || {}),
      ...extractExtraVaultKeys(latestCloudCreds),
    };
    g.__learnupPreservedVaultKeys = preservedVaultKeys;

    const nowMs = Date.now();
    const activeDeviceTokens = (params.nextStore.deviceTokens || [])
      .filter((t) => t?.tokenHash && new Date(t.expiresAt).getTime() > nowMs)
      .slice(0, 60);

    const credPayload: Record<string, any> = {
      ...preservedVaultKeys,
      ...params.nextStore.credentials,
      __passkeys_v1: params.nextStore.passkeys || [],
      __device_tokens_v1: activeDeviceTokens,
      [SESSION_SECRET_CRED_KEY]: getSessionSigningKey(),
    };

    const credSavePromise = forwardToGoogleAppsScript({
      targetUrl: params.driveUrl,
      apiToken: params.apiToken || g.__learnupCurrentReqApiToken,
      action: 'save_credentials',
      data: credPayload,
    });

    if (!hasSafeBase) {
      const credSave = await credSavePromise;
      return { driveSynced: credSave.status === 200 };
    }

    const baseSnapshot =
      freshDb.ok && freshDb.data && typeof freshDb.data === 'object'
        ? freshDb.data
        : params.driveDbSnapshot || {};

    const nextSnapshot: Record<string, any> = {
      ...baseSnapshot,
      userAccounts: sanitizeManagedAccounts(params.nextStore),
      inviteLinks: params.nextStore.inviteLinks,
    };

    if (params.newNotification) {
      const existingNotifs = Array.isArray(nextSnapshot.notifications)
        ? nextSnapshot.notifications
        : [];
      nextSnapshot.notifications = [
        {
          id: `notif-${Date.now()}`,
          title: params.newNotification.title,
          message: params.newNotification.message,
          timestamp: 'Agora mesmo',
          read: false,
          type: params.newNotification.type,
          link: params.newNotification.link,
        },
        ...existingNotifs.slice(0, 49),
      ];
    }

    const [credSave, dbSave] = await Promise.all([
      credSavePromise,
      forwardToGoogleAppsScript({
        targetUrl: params.driveUrl,
        apiToken: params.apiToken || g.__learnupCurrentReqApiToken,
        action: 'save',
        data: nextSnapshot,
        extraBody: { mergeOnly: true },
      }),
    ]);

    return {
      driveSynced: credSave.status === 200 && dbSave.status === 200,
    };
  } catch {
    return { driveSynced: false };
  }
}

async function persistDeviceTokensToDrive(
  nextStore: AuthStoreData,
  driveUrl: string,
  apiToken?: string
): Promise<void> {
  writeLocalAuthFile(nextStore, driveUrl);
  if (!driveUrl) return;
  try {
    const reqToken = apiToken || g.__learnupCurrentReqApiToken;
    const existingRes = await forwardToGoogleAppsScript({
      targetUrl: driveUrl,
      apiToken: reqToken,
      action: 'get_credentials',
    });
    const baseCreds =
      existingRes.status === 200 &&
      existingRes.body?.credentials &&
      typeof existingRes.body.credentials === 'object'
        ? { ...(existingRes.body.credentials as Record<string, any>) }
        : {};
    const nowMs = Date.now();
    const activeDeviceTokens = (nextStore.deviceTokens || [])
      .filter((t) => t?.tokenHash && new Date(t.expiresAt).getTime() > nowMs)
      .slice(0, 60);

    const payload: Record<string, any> = {
      ...baseCreds,
      ...nextStore.credentials,
      __passkeys_v1:
        (nextStore.passkeys && nextStore.passkeys.length > 0
          ? nextStore.passkeys
          : baseCreds.__passkeys_v1) || [],
      __device_tokens_v1: activeDeviceTokens,
      [SESSION_SECRET_CRED_KEY]: getSessionSigningKey(),
    };

    await forwardToGoogleAppsScript({
      targetUrl: driveUrl,
      apiToken: reqToken,
      action: 'save_credentials',
      data: payload,
    });
  } catch {
    // Fallback já salvo no arquivo local
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    const query = req.query || {};
    const body =
      typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const action = String(body.action || query.action || 'status').trim();
    const targetUrl = resolveTargetUrlFromRequest(req, body.targetUrl || query.targetUrl);
    const apiToken = resolveApiTokenFromRequest(req, body.apiToken || query.apiToken);
    g.__learnupCurrentReqApiToken = apiToken;

    await ensurePersistentSessionSigningKey(targetUrl, apiToken);

    // 1. STATUS / PUBLIC BOOTSTRAP CHECK (+ INVITE METADATA)
    if (req.method === 'GET' && action === 'status') {
      const { store, driveUrl } = await loadAuthState({ targetUrl, apiToken });
      const inviteCode = String(query.invite || '').trim().toUpperCase();
      let inviteMeta: Record<string, any> | null = null;
      if (inviteCode) {
        const found = store.inviteLinks.find(
          (i) => i.code.toUpperCase() === inviteCode && i.active
        );
        if (found) {
          const isExpired =
            Boolean(found.expiresAt) && Date.now() > new Date(found.expiresAt!).getTime();
          if (!isExpired) {
            inviteMeta = {
              code: found.code,
              label: found.label,
              inviteType: found.inviteType || 'acesso_simples',
              defaultRole: found.defaultRole,
              defaultJobTitle: found.defaultJobTitle || undefined,
              defaultDepartment: found.defaultDepartment || undefined,
              hasTargetColaborador: Boolean(found.targetColaboradorId),
              allowRoleSelection: found.allowRoleSelection,
              requiresApproval: found.requiresApproval,
            };
          }
        }
      }

      const deviceMatch = findAccountByDeviceCookie(req, store);
      const safeQuickAccount = deviceMatch
        ? {
            id: deviceMatch.account.id,
            name: deviceMatch.account.name,
            email: deviceMatch.account.email,
            role: deviceMatch.account.role,
            avatar: resolvePublicAvatar(deviceMatch.account.role, deviceMatch.account.avatar),
          }
        : null;

      const hasRealAdmin = hasRealConfiguredAdmin(store);
      const effective = resolveEffectiveServerConfig();
      const passkeysList = store.passkeys || [];
      return res.status(200).json({
        status: 'success',
        hasAdmin: hasRealAdmin,
        defaultAdminActive: !hasRealAdmin,
        requiresAdminPasscode: Boolean(process.env.ADMIN_PASSCODE),
        allowDevQuickLogin: isDevQuickLoginAllowed(),
        totalAccounts: store.userAccounts.filter((u) => !isPlaceholderAdmin(u)).length,
        driveConnected: Boolean(driveUrl),
        driveSource: effective.source,
        invite: inviteMeta,
        quickLoginAccount:
          safeQuickAccount && !isPlaceholderAdmin(deviceMatch?.account)
            ? safeQuickAccount
            : null,
        hasAnyPasskey: passkeysList.length > 0,
        quickAccountHasPasskey: Boolean(
          deviceMatch &&
            !isPlaceholderAdmin(deviceMatch.account) &&
            passkeysList.some((p) => p.userId === deviceMatch.account.id)
        ),
      });
    }

    // 2. SESSION CHECK (/api/auth?action=me)
    if (req.method === 'GET' && action === 'me') {
      const { token } = extractRequestToken(req);
      const claims = token ? verifySessionToken(token) : null;

      const forceRefresh = query.refresh === '1';
      let { store, driveUrl, driveReachable } = await loadAuthState({
        targetUrl,
        apiToken,
        preferCache: !forceRefresh,
        preferCandidate: claims?.role === 'master' || Boolean(targetUrl),
      });

      let account: StoredAccount | undefined = claims
        ? resolveAccountFromClaims(claims, store)
        : undefined;
      let deviceMatch = !claims ? findAccountByDeviceCookie(req, store) : null;

      if (!forceRefresh && driveUrl && ((!claims && !deviceMatch) || (claims && !account))) {
        const fresh = await loadAuthState({
          targetUrl,
          apiToken,
          preferCache: false,
          preferCandidate: true,
        });
        store = fresh.store;
        driveUrl = fresh.driveUrl;
        driveReachable = fresh.driveReachable;
        account = claims ? resolveAccountFromClaims(claims, store) : undefined;
        deviceMatch = !claims ? findAccountByDeviceCookie(req, store) : null;
      }

      let activeSessionToken = token;

      if (claims) {
        if (!account && !driveReachable) {
          // Token HMAC válido e íntegro; se o Google Drive oscilou no cold start, preserva a sessão
          const nowIso = new Date().toISOString();
          account = {
            id: claims.sub,
            name: claims.email ? claims.email.split('@')[0] : 'Usuário Autenticado',
            email: claims.email || '',
            role: claims.role,
            requestedRole: claims.role,
            status: 'ativo',
            avatar: defaultAvatarForRole(claims.role),
            createdAt: nowIso,
          };
        }
        if (account && account.status === 'ativo') {
          activeSessionToken = signSessionToken(account);
          setSessionCookie(req, res, activeSessionToken);
          const existingDeviceMatch = findAccountByDeviceCookie(req, store);
          if (!existingDeviceMatch) {
            const updatedStore = issueTrustedDeviceToken(req, res, store, account.id);
            await persistDeviceTokensToDrive(updatedStore, driveUrl);
            store = updatedStore;
          }
        }
      } else {
        // Fallback: seamless restore from HttpOnly trusted-device cookie when user did NOT click Logout
        if (deviceMatch && !deviceMatch.manualLogout) {
          account = deviceMatch.account;
          activeSessionToken = signSessionToken(account);
          setSessionCookie(req, res, activeSessionToken);
        }
      }

      if (!account || account.status !== 'ativo') {
        if (driveReachable) {
          clearSessionCookie(req, res, false);
        }
        return res.status(401).json({
          status: 'unauthorized',
          authenticated: false,
          message: 'Sessão não autenticada ou expirada.',
        });
      }

      const safeUser = sanitizeAccount(account, { store });
      return res.status(200).json({
        status: 'success',
        authenticated: true,
        token: activeSessionToken,
        user: safeUser,
        needsAdminSetup: Boolean(safeUser.needsSetup),
        ...(canManageSchoolUsers(account.role)
          ? {
              userAccounts: sanitizeManagedAccounts(store),
              inviteLinks: store.inviteLinks,
            }
          : {}),
      });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ status: 'error', message: 'Método não permitido.' });
    }

    // Origin verification for cookie-authenticated mutations
    const reqAuth = extractRequestToken(req);
    const cookies = parseCookies(req.headers?.cookie);
    if ((reqAuth.viaCookie || cookies[DEVICE_COOKIE_NAME]) && !isSameOriginOrTrusted(req)) {
      return res.status(403).json({ status: 'error', message: 'Origem não autorizada.' });
    }

    // 3. LOGOUT (preserves trusted device cookie so user can 1-click quick login later)
    if (action === 'logout') {
      clearSessionCookie(req, res, true);
      return res.status(200).json({ status: 'success', message: 'Sessão encerrada.' });
    }

    // 3B. QUICK LOGIN VIA TRUSTED HTTPONLY DEVICE COOKIE
    if (action === 'quick_login') {
      if (!isSameOriginOrTrusted(req)) {
        return res.status(403).json({ status: 'error', message: 'Origem não autorizada.' });
      }
      const { store } = await loadAuthState({ targetUrl, apiToken });
      const deviceMatch = findAccountByDeviceCookie(req, store);
      if (!deviceMatch) {
        clearTrustedDeviceCookie(req, res);
        return res.status(401).json({
          status: 'unauthorized',
          message: 'Acesso rápido ainda não vinculado ou expirado neste navegador. Entre com e-mail e senha uma vez.',
        });
      }
      const { account } = deviceMatch;
      const sessionToken = signSessionToken(account);
      setSessionCookie(req, res, sessionToken);

      return res.status(200).json({
        status: 'success',
        authenticated: true,
        token: sessionToken,
        user: sanitizeAccount(account, { store }),
        ...(canManageSchoolUsers(account.role)
          ? {
              userAccounts: sanitizeManagedAccounts(store),
              inviteLinks: store.inviteLinks,
            }
          : {}),
      });
    }

    // 3C. FORGET TRUSTED DEVICE
    if (action === 'forget_device') {
      if (!isSameOriginOrTrusted(req)) {
        return res.status(403).json({ status: 'error', message: 'Origem não autorizada.' });
      }
      const local = readLocalAuthFile();
      const updated = clearTrustedDeviceCookie(req, res, local);
      if (updated) {
        await persistDeviceTokensToDrive(updated, resolveDriveUrl(targetUrl));
      }
      clearSessionCookie(req, res, false);
      return res.status(200).json({
        status: 'success',
        message: 'Acesso rápido removido deste navegador.',
      });
    }

    // 3D. DEV QUICK ENTER (ONLY NON-PRODUCTION & WITHOUT ADMIN_PASSCODE)
    if (action === 'dev_quick_enter') {
      if (!isSameOriginOrTrusted(req)) {
        return res.status(403).json({ status: 'error', message: 'Origem não autorizada.' });
      }
      if (!isDevQuickLoginAllowed()) {
        return res.status(403).json({
          status: 'error',
          message: 'Acesso direto de desenvolvimento está desabilitado neste ambiente.',
        });
      }

      const requestedRoleRaw = String(body.role || 'master').trim() as UserRole;
      const targetRole: UserRole = ALL_ROLES.includes(requestedRoleRaw)
        ? requestedRoleRaw
        : 'master';

      const { store } = await loadAuthState({ targetUrl });
      let account = store.userAccounts.find(
        (u) => u.role === targetRole && u.status === 'ativo'
      );
      let workingStore: AuthStoreData = store;

      if (!account) {
        const nowIso = new Date().toISOString();
        const roleLabels: Record<UserRole, string> = {
          master: 'Admin do Sistema (Dev)',
          socio: 'Sócio(a) (Dev)',
          diretor: 'Diretor(a) (Dev)',
          secretaria: 'Secretaria Escolar (Dev)',
          comercial: 'Consultor Comercial (Dev)',
          marketing: 'Marketing Escolar (Dev)',
          professor: 'Professor(a) (Dev)',
          instrutor: 'Instrutor(a) (Dev)',
          limpeza: 'Limpeza / Serviços Gerais (Dev)',
          freelancer: 'Freelancer (Dev)',
          aluno: 'Aluno(a) (Dev)',
          familia: 'Família / Responsável (Dev)',
        };
        const devId = `usr-dev-${targetRole}`;
        const randomCredential = crypto.randomBytes(24).toString('hex');
        const passwordHash = await hashPassword(randomCredential);

        account = {
          id: devId,
          name: roleLabels[targetRole],
          email: '',
          phone: '',
          role: targetRole,
          requestedRole: targetRole,
          status: 'ativo',
          avatar: defaultAvatarForRole(targetRole),
          createdAt: nowIso,
          approvedAt: nowIso,
          approvedBy: 'Modo Desenvolvimento',
        };

        workingStore = {
          ...store,
          userAccounts: [
            account,
            ...store.userAccounts.filter((u) => u.id !== devId),
          ],
          credentials: {
            ...store.credentials,
            [devId]: {
              userId: devId,
              email: '',
              passwordHash,
              updatedAt: nowIso,
            },
          },
        };
      }

      const nextStoreWithDevice = issueTrustedDeviceToken(req, res, workingStore, account.id);
      await persistDeviceTokensToDrive(nextStoreWithDevice, resolveDriveUrl(targetUrl));

      const sessionToken = signSessionToken(account);
      setSessionCookie(req, res, sessionToken);

      return res.status(200).json({
        status: 'success',
        authenticated: true,
        token: sessionToken,
        user: sanitizeAccount(account, { store: nextStoreWithDevice }),
        ...(canManageSchoolUsers(account.role)
          ? {
              userAccounts: sanitizeManagedAccounts(nextStoreWithDevice),
              inviteLinks: nextStoreWithDevice.inviteLinks,
            }
          : {}),
      });
    }

    // 4. FIRST-RUN ATOMIC ADMIN CLAIM
    if (action === 'setup_admin') {
      const { store, driveDbSnapshot, driveUrl } = await loadAuthState({ targetUrl });
      if (hasRealConfiguredAdmin(store)) {
        return res.status(403).json({
          status: 'error',
          message: 'Administrador Geral já cadastrado. Faça login com suas credenciais.',
        });
      }

      const expectedPasscode = String(process.env.ADMIN_PASSCODE || '').trim();
      if (expectedPasscode) {
        const providedPasscode = String(body.passcode || '').trim();
        if (!providedPasscode || !timingSafeStringEqual(providedPasscode, expectedPasscode)) {
          return res.status(403).json({
            status: 'error',
            message: 'Código de autorização de administrador inválido.',
          });
        }
      }

      const name = String(body.name || '').trim().replace(/\s+/g, ' ');
      const email = normalizeEmail(body.email || '');
      const phone = String(body.phone || '').trim();
      const password = String(body.password || '');

      if (name.length < 2) {
        return res.status(400).json({ status: 'error', message: 'Informe seu nome completo.' });
      }
      if (email && !isValidEmail(email)) {
        return res.status(400).json({ status: 'error', message: 'Formato de e-mail inválido.' });
      }
      if (password.length < 8) {
        return res.status(400).json({
          status: 'error',
          message: 'A senha do Administrador deve ter no mínimo 8 caracteres.',
        });
      }

      const nowIso = new Date().toISOString();
      const adminId = `usr-master-${crypto.randomBytes(4).toString('hex')}`;
      const passwordHash = await hashPassword(password);

      const adminAccount: StoredAccount = {
        id: adminId,
        name,
        email,
        phone,
        role: 'master',
        requestedRole: 'master',
        status: 'ativo',
        avatar: defaultAvatarForRole('master'),
        createdAt: nowIso,
        approvedAt: nowIso,
        approvedBy: 'Configuração Inicial do Sistema',
      };

      const cleanedCredentials = { ...store.credentials };
      delete cleanedCredentials[DEFAULT_ADMIN_ID];
      delete cleanedCredentials[DEV_MASTER_ID];

      const nextStore: AuthStoreData = {
        ...store,
        userAccounts: [
          adminAccount,
          ...store.userAccounts.filter((u) => {
            if (isPlaceholderAdmin(u)) return false;
            if (email && normalizeEmail(u.email) === email) return false;
            return normalizeName(u.name) !== normalizeName(name);
          }),
        ],
        inviteLinks: store.inviteLinks,
        credentials: {
          ...cleanedCredentials,
          [adminId]: {
            userId: adminId,
            email,
            passwordHash,
            updatedAt: nowIso,
          },
        },
        deviceTokens: (store.deviceTokens || []).filter(
          (t) => t.userId !== DEFAULT_ADMIN_ID && t.userId !== DEV_MASTER_ID
        ),
      };

      const nextStoreWithDevice = issueTrustedDeviceToken(req, res, nextStore, adminId);

      const { driveSynced } = await persistAuthState({
        nextStore: nextStoreWithDevice,
        driveUrl,
        driveDbSnapshot,
      });

      const token = signSessionToken(adminAccount);
      setSessionCookie(req, res, token);

      return res.status(201).json({
        status: 'success',
        authenticated: true,
        token,
        user: sanitizeAccount(adminAccount, { store: nextStoreWithDevice }),
        userAccounts: sanitizeManagedAccounts(nextStoreWithDevice),
        inviteLinks: nextStoreWithDevice.inviteLinks,
        driveSynced,
        message: 'Administrador Geral criado com sucesso!',
      });
    }

    // 4B. COMPLETE ADMIN SETUP AFTER FIRST-RUN (admin/admin -> real scrypt credential)
    if (action === 'complete_admin_setup') {
      const claims = reqAuth.token ? verifySessionToken(reqAuth.token) : null;
      if (!claims || claims.role !== 'master') {
        return res.status(401).json({
          status: 'unauthorized',
          code: 'SESSION_EXPIRED',
          message: 'Entre como Administrador para concluir o cadastro inicial.',
        });
      }

      const { store, driveDbSnapshot, driveUrl } = await loadAuthState({
        targetUrl,
        preferCandidate: true,
      });
      const caller = resolveAccountFromClaims(claims, store);
      const alreadyHasRealAdmin = hasRealConfiguredAdmin(store);

      if (alreadyHasRealAdmin && !isPlaceholderAdmin(caller)) {
        return res.status(403).json({
          status: 'error',
          message: 'O cadastro do Administrador Geral já foi concluído.',
        });
      }

      const expectedPasscode = String(process.env.ADMIN_PASSCODE || '').trim();
      if (expectedPasscode) {
        const providedPasscode = String(body.passcode || '').trim();
        if (!providedPasscode || !timingSafeStringEqual(providedPasscode, expectedPasscode)) {
          return res.status(403).json({
            status: 'error',
            message: 'Código de autorização de administrador inválido.',
          });
        }
      }

      const name = String(body.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
      const email = normalizeEmail(body.email || '');
      const phone = String(body.phone || '').trim().slice(0, 40);
      const password = String(body.password || '');

      if (name.length < 2) {
        return res.status(400).json({ status: 'error', message: 'Informe seu nome completo.' });
      }
      if (email && !isValidEmail(email)) {
        return res.status(400).json({ status: 'error', message: 'Formato de e-mail inválido.' });
      }
      if (password.length < 6 || password.length > 128) {
        return res.status(400).json({
          status: 'error',
          message: 'A nova senha deve ter no mínimo 6 caracteres.',
        });
      }
      if (password.trim().toLowerCase() === 'admin' || password.trim() === '123456') {
        return res.status(400).json({
          status: 'error',
          message: 'Por segurança, escolha uma senha diferente da senha padrão.',
        });
      }

      const nowIso = new Date().toISOString();
      const adminId = `usr-master-${crypto.randomBytes(4).toString('hex')}`;
      const passwordHash = await hashPassword(password);

      const adminAccount: StoredAccount = {
        id: adminId,
        name,
        email,
        phone,
        role: 'master',
        requestedRole: 'master',
        status: 'ativo',
        isDefaultAdmin: false,
        avatar: defaultAvatarForRole('master'),
        createdAt: nowIso,
        approvedAt: nowIso,
        approvedBy: 'Configuração Inicial do Sistema',
      };

      const cleanedCredentials = { ...store.credentials };
      delete cleanedCredentials[DEFAULT_ADMIN_ID];
      delete cleanedCredentials[DEV_MASTER_ID];
      if (caller && isPlaceholderAdmin(caller)) {
        delete cleanedCredentials[caller.id];
      }

      const nextStore: AuthStoreData = {
        ...store,
        userAccounts: [
          adminAccount,
          ...store.userAccounts.filter((u) => {
            if (isPlaceholderAdmin(u)) return false;
            if (email && normalizeEmail(u.email) === email) return false;
            return normalizeName(u.name) !== normalizeName(name);
          }),
        ],
        inviteLinks: store.inviteLinks,
        credentials: {
          ...cleanedCredentials,
          [adminId]: {
            userId: adminId,
            email,
            passwordHash,
            updatedAt: nowIso,
          },
        },
        deviceTokens: (store.deviceTokens || []).filter(
          (t) => t.userId !== DEFAULT_ADMIN_ID && t.userId !== DEV_MASTER_ID
        ),
      };

      const nextStoreWithDevice = issueTrustedDeviceToken(req, res, nextStore, adminId);

      const { driveSynced } = await persistAuthState({
        nextStore: nextStoreWithDevice,
        driveUrl,
        driveDbSnapshot,
      });

      const token = signSessionToken(adminAccount);
      setSessionCookie(req, res, token);

      return res.status(200).json({
        status: 'success',
        authenticated: true,
        token,
        user: sanitizeAccount(adminAccount, { store: nextStoreWithDevice }),
        needsAdminSetup: false,
        userAccounts: sanitizeManagedAccounts(nextStoreWithDevice),
        inviteLinks: nextStoreWithDevice.inviteLinks,
        driveSynced,
        message: 'Cadastro do Administrador concluído! O acesso padrão admin/admin foi desativado.',
      });
    }

    // 5. PUBLIC SELF-REGISTRATION (FIRST ACCESS ALWAYS REQUIRES ADMIN APPROVAL)
    if (action === 'register') {
      const { store, driveDbSnapshot, driveUrl } = await loadAuthState({ targetUrl });

      const name = String(body.name || '').trim().replace(/\s+/g, ' ');
      const email = normalizeEmail(body.email || '');
      const phone = String(body.phone || '').trim();
      const password = String(body.password || '');
      const accessNotes = String(body.accessNotes || '').trim().slice(0, 300);
      const inviteCode = String(body.inviteCode || '').trim().toUpperCase();

      if (!checkPublicRateLimit(req, 'register', 15, 10 * 60 * 1000)) {
        return res.status(429).json({
          status: 'error',
          message: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.',
        });
      }

      if (name.length < 2) {
        return res.status(400).json({ status: 'error', message: 'Informe seu nome completo.' });
      }
      if (email && !isValidEmail(email)) {
        return res.status(400).json({ status: 'error', message: 'Formato de e-mail inválido.' });
      }
      if (password.length < 6 || password.length > 128) {
        return res.status(400).json({
          status: 'error',
          message: 'A senha deve possuir entre 6 e 128 caracteres.',
        });
      }
      if (isWeakDefaultPassword(password)) {
        return res.status(400).json({
          status: 'error',
          message: 'Por segurança, escolha uma senha diferente da senha padrão.',
        });
      }

      const looseName = normalizeNameLoose(name);
      const duplicateByEmail = email
        ? store.userAccounts.find((u) => u.email && normalizeEmail(u.email) === email)
        : undefined;
      const duplicateByName = store.userAccounts.find(
        (u) => !isPlaceholderAdmin(u) && normalizeNameLoose(u.name) === looseName
      );
      const duplicate = duplicateByEmail || duplicateByName;

      if (duplicate) {
        if (duplicate.allowFirstAccessPassword && duplicate.role !== 'master') {
          return res.status(409).json({
            status: 'error',
            code: 'USE_FIRST_ACCESS_PASSWORD',
            message:
              'Seu nome já está pré-cadastrado! Clique em "Definir senha (1º acesso)" na tela de login para criar sua senha e enviar para aprovação.',
          });
        }
        if (duplicate.status === 'pendente') {
          return res.status(409).json({
            status: 'error',
            code: 'PENDING_APPROVAL',
            message: 'Este nome ou e-mail já possui uma solicitação pendente de aprovação pelo Administrador.',
          });
        }
        return res.status(409).json({
          status: 'error',
          message: 'Já existe uma conta cadastrada com este nome/e-mail. Utilize a tela de login ou peça redefinição de senha.',
        });
      }

      let matchedInvite: StoredInviteLink | undefined;
      let nextInvites = [...store.inviteLinks];
      if (inviteCode) {
        matchedInvite = store.inviteLinks.find(
          (i) => i.code.toUpperCase() === inviteCode && i.active
        );
        if (matchedInvite) {
          const expired =
            Boolean(matchedInvite.expiresAt) &&
            Date.now() > new Date(matchedInvite.expiresAt!).getTime();
          if (expired) {
            return res.status(400).json({
              status: 'error',
              message: 'Este link de convite expirou. Solicite um novo link ao Administrador.',
            });
          }
          nextInvites = store.inviteLinks.map((i) =>
            i.id === matchedInvite!.id ? { ...i, usageCount: (i.usageCount || 0) + 1 } : i
          );
        }
      }

      const rawRole = String(body.requestedRole || '').trim() as UserRole;
      let requestedRole: UserRole = 'aluno';
      if (matchedInvite && !matchedInvite.allowRoleSelection) {
        requestedRole = ALLOWED_PUBLIC_ROLES.includes(matchedInvite.defaultRole)
          ? matchedInvite.defaultRole
          : 'aluno';
      } else if (ALLOWED_PUBLIC_ROLES.includes(rawRole)) {
        requestedRole = rawRole;
      } else if (matchedInvite && ALLOWED_PUBLIC_ROLES.includes(matchedInvite.defaultRole)) {
        requestedRole = matchedInvite.defaultRole;
      }

      const nowIso = new Date().toISOString();
      const userId = `usr-${crypto.randomBytes(5).toString('hex')}`;
      const passwordHash = await hashPassword(password);

      // Segurança: primeiro acesso via cadastro NUNCA nasce ativo; exige aprovação do Admin/Gestor
      const newAccount: StoredAccount = {
        id: userId,
        name,
        email,
        phone,
        role: requestedRole,
        requestedRole,
        status: 'pendente',
        avatar: defaultAvatarForRole(requestedRole),
        inviteCodeUsed: matchedInvite?.code || (inviteCode || undefined),
        accessNotes: accessNotes || undefined,
        createdAt: nowIso,
      };

      const nextStore: AuthStoreData = {
        ...store,
        userAccounts: [newAccount, ...store.userAccounts],
        inviteLinks: nextInvites,
        credentials: {
          ...store.credentials,
          [userId]: {
            userId,
            email,
            passwordHash,
            updatedAt: nowIso,
          },
        },
      };

      const { driveSynced } = await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
        newNotification: {
          title: 'Novo Primeiro Acesso Pendente',
          message: `${name}${email ? ` (${email})` : ''} solicitou acesso como "${requestedRole}". Aprove ou recuse em Configurações > Usuários & Links.`,
          type: 'warning',
          link: '/configuracoes',
        },
      });

      return res.status(201).json({
        status: 'pending_approval',
        code: 'PENDING_APPROVAL',
        user: sanitizeAccount(newAccount, { store: nextStore }),
        driveSynced,
        message:
          'Cadastro realizado! Por segurança, seu primeiro acesso precisa ser autorizado por um Administrador ou Gestor antes de entrar.',
      });
    }

    // 5B. FIRST-ACCESS OR USER-REQUESTED PASSWORD SETUP (ALWAYS REQUIRES ADMIN APPROVAL)
    // Stores candidate hash ONLY in pendingPasswordHash — never overwrites an active password!
    if (action === 'request_first_access_password') {
      if (!checkPublicRateLimit(req, 'first_access_pwd', 15, 10 * 60 * 1000)) {
        return res.status(429).json({
          status: 'error',
          message: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.',
        });
      }

      const rawIdentifier = String(body.identifier || body.name || body.email || '').trim();
      const password = String(body.password || '');

      if (rawIdentifier.length < 2) {
        return res.status(400).json({
          status: 'error',
          message: 'Informe seu nome completo cadastrado (ou e-mail).',
        });
      }
      if (password.length < 6 || password.length > 128) {
        return res.status(400).json({
          status: 'error',
          message: 'A senha deve possuir entre 6 e 128 caracteres.',
        });
      }
      if (isWeakDefaultPassword(password)) {
        return res.status(400).json({
          status: 'error',
          message: 'Por segurança, escolha uma senha diferente da senha padrão.',
        });
      }

      const { store, driveDbSnapshot, driveUrl } = await loadAuthState({ targetUrl });
      const candidates = findAccountsByIdentifier(store, rawIdentifier);

      if (candidates.length === 0) {
        return res.status(404).json({
          status: 'error',
          code: 'ACCOUNT_NOT_FOUND',
          message:
            'Não encontramos um usuário pré-cadastrado com este nome. Se ainda não tem cadastro, use a aba "Solicitar Acesso".',
        });
      }
      if (candidates.length > 1) {
        return res.status(409).json({
          status: 'error',
          message:
            'Mais de um usuário encontrado com este nome. Informe seu nome completo exato ou e-mail.',
        });
      }

      const target = candidates[0];
      if (target.role === 'master') {
        return res.status(403).json({
          status: 'error',
          message:
            'Por segurança, a senha do Admin do Sistema só pode ser redefinida por um Administrador conectado.',
        });
      }
      if (target.status === 'bloqueado') {
        return res.status(403).json({
          status: 'error',
          code: 'ACCOUNT_BLOCKED',
          message: 'Este acesso está bloqueado. Procure o Administrador da escola.',
        });
      }

      const nowIso = new Date().toISOString();
      const pendingHash = await hashPassword(password);
      const existingCred = findCredentialForAccount(store, target);
      const hasExistingPassword = Boolean(existingCred?.passwordHash);

      const updatedAccount: StoredAccount = {
        ...target,
        status: hasExistingPassword && target.status === 'ativo' ? 'ativo' : 'pendente',
        passwordPendingApproval: true,
        passwordRequestedAt: nowIso,
      };

      const nextCredentials: AuthStoreData['credentials'] = {
        ...store.credentials,
        [target.id]: {
          userId: target.id,
          email: target.email || '',
          passwordHash: existingCred?.passwordHash || '',
          updatedAt: existingCred?.updatedAt || nowIso,
          pendingPasswordHash: pendingHash,
          pendingUpdatedAt: nowIso,
        },
      };

      const nextStore: AuthStoreData = {
        ...store,
        userAccounts: store.userAccounts.map((u) => (u.id === target.id ? updatedAccount : u)),
        credentials: nextCredentials,
      };

      const isFirstAccess = !hasExistingPassword || Boolean(target.allowFirstAccessPassword);
      const { driveSynced } = await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
        newNotification: {
          title: isFirstAccess
            ? 'Senha de 1º Acesso Aguardando Aprovação'
            : 'Solicitação de Nova Senha Pendente',
          message: `${target.name} definiu uma ${
            isFirstAccess ? 'senha de primeiro acesso' : 'nova senha'
          } e aguarda sua aprovação em Configurações > Usuários & Links.`,
          type: 'warning',
          link: '/configuracoes',
        },
      });

      return res.status(200).json({
        status: 'pending_approval',
        code: 'PENDING_PASSWORD_APPROVAL',
        driveSynced,
        message: isFirstAccess
          ? `Senha de primeiro acesso enviada para ${target.name}! Assim que o Administrador aceitar, você já poderá entrar usando seu nome e a senha escolhida.`
          : `Solicitação de nova senha enviada para ${target.name}! Sua senha atual continua protegida até o Administrador aprovar a alteração.`,
      });
    }

    // 5C. PUBLIC FULL COLLABORATOR SELF-ONBOARDING VIA INVITE LINK (REQUIRES ADMIN APPROVAL)
    if (action === 'register_colaborador') {
      if (!checkPublicRateLimit(req, 'register_colab', 12, 10 * 60 * 1000)) {
        return res.status(429).json({
          status: 'error',
          message: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.',
        });
      }

      const { store, driveDbSnapshot, driveUrl } = await loadAuthState({ targetUrl });
      const inviteCode = String(body.inviteCode || '').trim().toUpperCase();
      if (!inviteCode) {
        return res.status(400).json({
          status: 'error',
          message: 'Link de convite obrigatório para cadastro completo de colaborador.',
        });
      }

      const matchedInvite = store.inviteLinks.find(
        (i) => i.code.toUpperCase() === inviteCode && i.active
      );
      if (!matchedInvite || matchedInvite.inviteType !== 'colaborador_completo') {
        return res.status(400).json({
          status: 'error',
          message: 'Este link de cadastro de colaborador é inválido ou foi pausado pelo Administrador.',
        });
      }
      if (
        matchedInvite.expiresAt &&
        Date.now() > new Date(matchedInvite.expiresAt).getTime()
      ) {
        return res.status(400).json({
          status: 'error',
          message: 'Este link de cadastro expirou. Solicite um novo link ao Administrador.',
        });
      }

      const name = String(body.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
      const email = normalizeEmail(body.email || '');
      const phone = String(body.phone || '').trim().slice(0, 40);
      const deferPasswordToAdmin = Boolean(body.deferPasswordToAdmin);
      const password = deferPasswordToAdmin ? '' : String(body.password || '');

      if (name.length < 2) {
        return res.status(400).json({ status: 'error', message: 'Informe seu nome completo.' });
      }
      if (email && !isValidEmail(email)) {
        return res.status(400).json({ status: 'error', message: 'Formato de e-mail inválido.' });
      }
      if (!deferPasswordToAdmin) {
        if (password.length < 6 || password.length > 128) {
          return res.status(400).json({
            status: 'error',
            message: 'A senha deve possuir entre 6 e 128 caracteres (ou marque para o Admin definir depois).',
          });
        }
        if (isWeakDefaultPassword(password)) {
          return res.status(400).json({
            status: 'error',
            message: 'Por segurança, escolha uma senha diferente da senha padrão.',
          });
        }
      }

      const avatarCheck = sanitizeAvatarInput(body.avatar);
      if (!avatarCheck.valid) {
        return res.status(400).json({
          status: 'error',
          message: 'Foto inválida. Envie uma imagem PNG, JPG ou WEBP (máx. 450 KB).',
        });
      }

      const colabCheck = sanitizePendingColaboradorData({
        cpf: body.cpf,
        rg: body.rg,
        birthDate: body.birthDate,
        jobTitle: body.jobTitle || matchedInvite.defaultJobTitle,
        department: body.department || matchedInvite.defaultDepartment,
        contractType: body.contractType,
        pixKey: body.pixKey,
        bankInfo: body.bankInfo,
        signatureDataUrl: body.signatureDataUrl,
        notes: body.notes,
      });
      if (!colabCheck.valid) {
        return res.status(400).json({ status: 'error', message: colabCheck.error });
      }

      const cpfDigits = String(colabCheck.value?.cpf || '').replace(/\D/g, '');
      if (cpfDigits.length !== 11) {
        return res.status(400).json({
          status: 'error',
          message: 'Informe um CPF válido com 11 dígitos.',
        });
      }

      // Role selection with strict anti-escalation: NEVER master; diretor/socio only if invite itself was issued for that role
      const rawRole = String(body.requestedRole || '').trim() as UserRole;
      let requestedRole: UserRole =
        matchedInvite.defaultRole === 'master' ? 'secretaria' : matchedInvite.defaultRole;
      if (matchedInvite.allowRoleSelection) {
        if (ALLOWED_PUBLIC_ROLES.includes(rawRole)) {
          requestedRole = rawRole;
        } else if (
          (rawRole === 'diretor' || rawRole === 'socio') &&
          matchedInvite.defaultRole === rawRole
        ) {
          requestedRole = rawRole;
        }
      }
      const requestedSecondaryRoles = sanitizeSecondaryRoles(
        body.secondaryRoles,
        requestedRole,
        { allowPrivileged: false, staffOnly: true }
      );
      if (colabCheck.value) {
        colabCheck.value.secondaryRoles = requestedSecondaryRoles;
      }

      const nowIso = new Date().toISOString();
      const nextInvites = store.inviteLinks.map((i) =>
        i.id === matchedInvite.id ? { ...i, usageCount: (i.usageCount || 0) + 1 } : i
      );

      // If this invite targets an existing RH collaborator, merge into linked account if one exists
      const existingTargeted = matchedInvite.targetColaboradorId
        ? store.userAccounts.find(
            (u) => u.colaboradorId === matchedInvite.targetColaboradorId && u.role !== 'master'
          )
        : undefined;

      const looseName = normalizeNameLoose(name);
      const duplicateByEmail = email
        ? store.userAccounts.find(
            (u) =>
              u.id !== existingTargeted?.id && u.email && normalizeEmail(u.email) === email
          )
        : undefined;
      const duplicateByName = store.userAccounts.find(
        (u) =>
          u.id !== existingTargeted?.id &&
          !isPlaceholderAdmin(u) &&
          normalizeNameLoose(u.name) === looseName
      );
      const duplicate = duplicateByEmail || duplicateByName;

      if (duplicate) {
        if (duplicate.status === 'pendente') {
          return res.status(409).json({
            status: 'error',
            code: 'PENDING_APPROVAL',
            message: 'Este nome ou e-mail já possui um cadastro pendente aguardando aprovação do Administrador.',
          });
        }
        return res.status(409).json({
          status: 'error',
          message: 'Já existe uma conta cadastrada com este nome ou e-mail.',
        });
      }

      const pendingHash = password ? await hashPassword(password) : '';
      let savedAccount: StoredAccount;
      const nextCredentials: AuthStoreData['credentials'] = { ...store.credentials };

      if (existingTargeted) {
        const existingCred = findCredentialForAccount(store, existingTargeted);
        const hasActivePwd = Boolean(existingCred?.passwordHash);
        savedAccount = {
          ...existingTargeted,
          name,
          email: email || existingTargeted.email,
          phone: phone || existingTargeted.phone,
          requestedRole,
          avatar: avatarCheck.value || existingTargeted.avatar,
          inviteCodeUsed: matchedInvite.code,
          status: hasActivePwd && existingTargeted.status === 'ativo' ? 'ativo' : 'pendente',
          allowFirstAccessPassword: !hasActivePwd && !pendingHash,
          passwordPendingApproval: Boolean(pendingHash),
          passwordRequestedAt: pendingHash ? nowIso : existingTargeted.passwordRequestedAt,
          pendingColaboradorData: colabCheck.value,
        };
        if (pendingHash) {
          nextCredentials[existingTargeted.id] = {
            userId: existingTargeted.id,
            email: savedAccount.email,
            passwordHash: existingCred?.passwordHash || '',
            updatedAt: existingCred?.updatedAt || nowIso,
            pendingPasswordHash: pendingHash,
            pendingUpdatedAt: nowIso,
          };
        }
      } else {
        const userId = `usr-colab-${crypto.randomBytes(5).toString('hex')}`;
        savedAccount = {
          id: userId,
          name,
          email,
          phone,
          role: requestedRole,
          ...(requestedSecondaryRoles ? { secondaryRoles: requestedSecondaryRoles } : {}),
          requestedRole,
          status: 'pendente',
          avatar: avatarCheck.value || '',
          colaboradorId: matchedInvite.targetColaboradorId || undefined,
          inviteCodeUsed: matchedInvite.code,
          accessNotes: colabCheck.value?.jobTitle
            ? `Ficha completa RH • Cargo: ${colabCheck.value.jobTitle}`
            : 'Ficha completa de colaborador RH',
          createdAt: nowIso,
          allowFirstAccessPassword: !pendingHash,
          passwordPendingApproval: Boolean(pendingHash),
          passwordRequestedAt: pendingHash ? nowIso : undefined,
          pendingColaboradorData: colabCheck.value,
        };
        if (pendingHash) {
          nextCredentials[userId] = {
            userId,
            email,
            passwordHash: '',
            updatedAt: nowIso,
            pendingPasswordHash: pendingHash,
            pendingUpdatedAt: nowIso,
          };
        }
      }

      const nextStore: AuthStoreData = {
        ...store,
        userAccounts: existingTargeted
          ? store.userAccounts.map((u) => (u.id === existingTargeted.id ? savedAccount : u))
          : [savedAccount, ...store.userAccounts],
        inviteLinks: nextInvites,
        credentials: nextCredentials,
      };

      const { driveSynced } = await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
        newNotification: {
          title: 'Cadastro Completo de Colaborador Recebido',
          message: `${name} enviou a ficha completa de colaborador (${
            colabCheck.value?.jobTitle || requestedRole
          })${pendingHash ? ' com senha para aprovação' : ' (sem senha definida)'}. Revise em Time / RH ou Configurações > Usuários.`,
          type: 'warning',
          link: '/rh',
        },
      });

      return res.status(201).json({
        status: 'pending_approval',
        code: 'PENDING_APPROVAL',
        user: sanitizeAccount(savedAccount, { store: nextStore }),
        driveSynced,
        message: pendingHash
          ? 'Ficha completa e senha enviadas! Assim que o Administrador aprovar seu cadastro, você poderá entrar usando seu nome e senha.'
          : 'Ficha completa enviada! O Administrador revisará seus dados e definirá (ou liberará) sua senha de acesso.',
      });
    }

    // 6. LOGIN (ACEITA NOME COMPLETO OU E-MAIL + SENHA)
    if (action === 'login') {
      const rawIdentifier = String(body.identifier || body.name || body.email || '').trim();
      const password = String(body.password || '');

      if (!rawIdentifier || !password) {
        return res.status(400).json({
          status: 'error',
          message: 'Informe seu nome (ou e-mail) e senha para entrar.',
        });
      }

      const { store, driveUrl } = await loadAuthState({ targetUrl, apiToken });
      const realAdminExists = hasRealConfiguredAdmin(store);

      // Primeiro acesso simplificado: admin / admin (ou ADMIN_PASSCODE se definido)
      // Ativo SOMENTE enquanto nenhum Administrador real concluir o cadastro.
      if (!realAdminExists && rawIdentifier.toLowerCase() === 'admin') {
        const envPasscode = String(process.env.ADMIN_PASSCODE || '').trim();
        const expectedBootstrapSecret = envPasscode || 'admin';
        if (timingSafeStringEqual(password, expectedBootstrapSecret)) {
          const nowIso = new Date().toISOString();
          let responseStore = store;
          let defaultAccount = store.userAccounts.find((u) => u.id === DEFAULT_ADMIN_ID);
          if (!defaultAccount) {
            defaultAccount = {
              id: DEFAULT_ADMIN_ID,
              name: 'Administrador',
              email: '',
              role: 'master',
              requestedRole: 'master',
              status: 'ativo',
              isDefaultAdmin: true,
              avatar: defaultAvatarForRole('master'),
              createdAt: nowIso,
              approvedAt: nowIso,
              approvedBy: 'Primeiro Acesso (Pendente Conclusão)',
            };
            responseStore = {
              ...store,
              userAccounts: [
                defaultAccount,
                ...store.userAccounts.filter((u) => u.id !== DEFAULT_ADMIN_ID),
              ],
            };
            writeLocalAuthFile(responseStore);
          }

          responseStore = issueTrustedDeviceToken(req, res, responseStore, defaultAccount.id);
          await persistDeviceTokensToDrive(responseStore, driveUrl);

          const token = signSessionToken(defaultAccount);
          setSessionCookie(req, res, token);

          return res.status(200).json({
            status: 'success',
            authenticated: true,
            token,
            user: sanitizeAccount(defaultAccount, { store: responseStore }),
            needsAdminSetup: true,
            driveConnected: Boolean(driveUrl),
            userAccounts: sanitizeManagedAccounts(responseStore),
            inviteLinks: responseStore.inviteLinks,
          });
        }
      }

      if (!checkPublicRateLimit(req, 'login', 30, 10 * 60 * 1000)) {
        return res.status(429).json({
          status: 'error',
          message: 'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.',
        });
      }

      const candidates = findAccountsByIdentifier(store, rawIdentifier);

      if (candidates.length === 0) {
        return res.status(401).json({
          status: 'error',
          message: 'Nome/e-mail ou senha inválidos.',
        });
      }

      // Check if user has a pre-registered account awaiting first-access password definition
      let matchedAccount: StoredAccount | null = null;
      let matchedPendingPasswordAccount: StoredAccount | null = null;
      let awaitingFirstAccessAccount: StoredAccount | null = null;

      for (const candidate of candidates) {
        const cred = findCredentialForAccount(store, candidate);
        if (cred?.passwordHash) {
          const ok = await verifyPassword(password, cred.passwordHash);
          if (ok) {
            matchedAccount = candidate;
            if (candidate.status === 'ativo') break;
          }
        } else if (candidate.allowFirstAccessPassword && !candidate.passwordPendingApproval) {
          awaitingFirstAccessAccount = candidate;
        }
        if (cred?.pendingPasswordHash) {
          const okPending = await verifyPassword(password, cred.pendingPasswordHash);
          if (okPending) {
            matchedPendingPasswordAccount = candidate;
          }
        }
      }

      if (!matchedAccount) {
        if (matchedPendingPasswordAccount) {
          return res.status(403).json({
            status: 'error',
            code: 'PENDING_PASSWORD_APPROVAL',
            message:
              'A senha que você definiu ainda aguarda aprovação do Administrador. Assim que for aceita, você poderá entrar.',
          });
        }
        if (awaitingFirstAccessAccount) {
          return res.status(403).json({
            status: 'error',
            code: 'FIRST_ACCESS_PASSWORD_REQUIRED',
            message:
              'Sua conta está pronta, mas ainda sem senha. Clique em "1º Acesso / Definir Senha" para criar sua senha (ou peça ao Administrador).',
          });
        }
        return res.status(401).json({
          status: 'error',
          message: 'Nome/e-mail ou senha inválidos.',
        });
      }

      if (matchedAccount.status === 'pendente') {
        return res.status(403).json({
          status: 'error',
          code: 'PENDING_APPROVAL',
          message:
            'Seu cadastro foi recebido, mas o primeiro acesso ainda aguarda autorização do Administrador ou Gestor.',
        });
      }

      if (matchedAccount.status === 'bloqueado') {
        return res.status(403).json({
          status: 'error',
          code: 'ACCOUNT_BLOCKED',
          message: 'Este acesso foi bloqueado pelo Administrador.',
        });
      }

      if (matchedAccount.status === 'rejeitado') {
        return res.status(403).json({
          status: 'error',
          code: 'ACCOUNT_REJECTED',
          message: 'Solicitação de acesso não aprovada pelo Administrador.',
        });
      }

      const rememberDevice = body.rememberDevice !== false;
      if (rememberDevice) {
        const updatedStore = issueTrustedDeviceToken(req, res, store, matchedAccount.id);
        await persistDeviceTokensToDrive(updatedStore, driveUrl);
      } else {
        const updatedStore = clearTrustedDeviceCookie(req, res, store);
        if (updatedStore) await persistDeviceTokensToDrive(updatedStore, driveUrl);
      }

      const token = signSessionToken(matchedAccount);
      setSessionCookie(req, res, token);

      const safeUser = sanitizeAccount(matchedAccount, { store });
      return res.status(200).json({
        status: 'success',
        authenticated: true,
        token,
        user: safeUser,
        ...(canManageSchoolUsers(matchedAccount.role)
          ? {
              userAccounts: sanitizeManagedAccounts(store),
              inviteLinks: store.inviteLinks,
            }
          : {}),
      });
    }

    // 6B. WEBAUTHN BIOMETRIC LOGIN OPTIONS & VERIFY (PUBLIC)
    if (action === 'passkey_login_options') {
      if (!isSameOriginOrTrusted(req)) {
        return res.status(403).json({ status: 'error', message: 'Origem não autorizada.' });
      }
      const { store } = await loadAuthState({ targetUrl });
      const rawIdentifier = String(body.identifier || '').trim();
      const passkeys = store.passkeys || [];

      if (passkeys.length === 0) {
        return res.status(404).json({
          status: 'error',
          code: 'NO_PASSKEYS',
          message: 'Nenhuma biometria cadastrada ainda. Entre com nome e senha e ative a biometria no Portal do Ponto ou no menu do usuário.',
        });
      }

      let allowCredentials: { id: string; transports?: any[] }[] | undefined;
      if (rawIdentifier) {
        const normName = normalizeName(rawIdentifier);
        const normEmail = normalizeEmail(rawIdentifier);
        const matchedUsers = store.userAccounts.filter(
          (u) =>
            u.status === 'ativo' &&
            (normalizeName(u.name) === normName ||
              (u.email && normalizeEmail(u.email) === normEmail))
        );
        const userIds = new Set(matchedUsers.map((u) => u.id));
        const userPasskeys = passkeys.filter((p) => userIds.has(p.userId));
        if (userPasskeys.length === 0) {
          return res.status(404).json({
            status: 'error',
            code: 'NO_PASSKEYS_FOR_USER',
            message: 'Este usuário ainda não ativou biometria neste dispositivo.',
          });
        }
        allowCredentials = userPasskeys.map((p) => ({
          id: p.id,
          transports: p.transports,
        }));
      }

      const { rpID, expectedOrigin } = resolveWebAuthnContext(req);
      const options = await generateAuthenticationOptions({
        rpID,
        userVerification: 'preferred',
        ...(allowCredentials ? { allowCredentials } : {}),
      });

      const challengeToken = signWebAuthnChallenge({
        challenge: options.challenge,
        rpID,
        expectedOrigin,
      });

      return res.status(200).json({
        status: 'success',
        options,
        challengeToken,
      });
    }

    if (action === 'passkey_login_verify') {
      if (!isSameOriginOrTrusted(req)) {
        return res.status(403).json({ status: 'error', message: 'Origem não autorizada.' });
      }
      const challengeData = verifyWebAuthnChallenge(String(body.challengeToken || ''));
      if (!challengeData) {
        return res.status(400).json({
          status: 'error',
          message: 'Desafio biométrico expirado. Tente novamente.',
        });
      }

      const response = body.response;
      if (!response || !response.id) {
        return res.status(400).json({ status: 'error', message: 'Resposta biométrica inválida.' });
      }

      const { store, driveDbSnapshot, driveUrl } = await loadAuthState({ targetUrl });
      const passkeys = store.passkeys || [];
      const matchedPasskey = passkeys.find((p) => p.id === response.id);
      if (!matchedPasskey) {
        return res.status(401).json({
          status: 'error',
          message: 'Credencial biométrica não reconhecida neste sistema.',
        });
      }

      const account = store.userAccounts.find((u) => u.id === matchedPasskey.userId);
      if (!account || account.status !== 'ativo') {
        return res.status(403).json({
          status: 'error',
          message: 'Conta vinculada à biometria não está ativa.',
        });
      }

      const verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challengeData.challenge,
        expectedOrigin: challengeData.expectedOrigin,
        expectedRPID: challengeData.rpID,
        credential: {
          id: matchedPasskey.id,
          publicKey: new Uint8Array(Buffer.from(matchedPasskey.publicKeyBase64, 'base64url')),
          counter: matchedPasskey.counter || 0,
          transports: matchedPasskey.transports as any,
        },
        requireUserVerification: false,
      });

      if (!verification.verified) {
        return res.status(401).json({
          status: 'error',
          message: 'Falha na verificação biométrica.',
        });
      }

      const updatedPasskeys = passkeys.map((p) =>
        p.id === matchedPasskey.id
          ? { ...p, counter: verification.authenticationInfo.newCounter }
          : p
      );
      const updatedStore = issueTrustedDeviceToken(
        req,
        res,
        { ...store, passkeys: updatedPasskeys },
        account.id
      );

      await persistAuthState({
        nextStore: updatedStore,
        driveUrl,
        driveDbSnapshot,
      });

      const token = signSessionToken(account);
      setSessionCookie(req, res, token);

      return res.status(200).json({
        status: 'success',
        authenticated: true,
        token,
        user: sanitizeAccount(account, { store: updatedStore }),
        ...(canManageSchoolUsers(account.role)
          ? {
              userAccounts: sanitizeManagedAccounts(updatedStore),
              inviteLinks: updatedStore.inviteLinks,
            }
          : {}),
      });
    }

    // =========================================================================
    // PROTECTED AUTHENTICATED ROUTES (ANY ACTIVE USER)
    // =========================================================================
    if (!reqAuth.token) {
      return res.status(401).json({ status: 'unauthorized', message: 'Autenticação necessária.' });
    }
    const claims = verifySessionToken(reqAuth.token);
    if (!claims) {
      return res.status(401).json({ status: 'unauthorized', message: 'Sessão expirada.' });
    }

    const { store, driveDbSnapshot, driveUrl } = await loadAuthState({
      targetUrl,
      apiToken,
      preferCandidate: claims.role === 'master',
    });
    const actor = resolveAccountFromClaims(claims, store);
    if (!actor || actor.status !== 'ativo') {
      return res.status(401).json({
        status: 'unauthorized',
        message: 'Usuário não encontrado ou inativo.',
      });
    }

    if (action === 'list_my_passkeys') {
      const mine = (store.passkeys || [])
        .filter((p) => p.userId === actor.id)
        .map((p) => ({
          id: p.id,
          label: p.label || 'Aparelho com Biometria',
          deviceType: p.deviceType,
          createdAt: p.createdAt,
        }));
      return res.status(200).json({ status: 'success', passkeys: mine });
    }

    if (action === 'passkey_register_options') {
      const { rpID, expectedOrigin } = resolveWebAuthnContext(req);
      const existing = (store.passkeys || []).filter((p) => p.userId === actor.id);
      const options = await generateRegistrationOptions({
        rpName: 'GUIE - Sistema Escolar',
        rpID,
        userName: actor.email || actor.name,
        userDisplayName: actor.name,
        userID: new TextEncoder().encode(actor.id),
        excludeCredentials: existing.map((p) => ({
          id: p.id,
          transports: p.transports as any,
        })),
        authenticatorSelection: {
          residentKey: 'preferred',
          userVerification: 'preferred',
        },
      });

      const challengeToken = signWebAuthnChallenge({
        challenge: options.challenge,
        userId: actor.id,
        rpID,
        expectedOrigin,
      });

      return res.status(200).json({
        status: 'success',
        options,
        challengeToken,
      });
    }

    if (action === 'passkey_register_verify') {
      const challengeData = verifyWebAuthnChallenge(String(body.challengeToken || ''));
      if (!challengeData || challengeData.userId !== actor.id) {
        return res.status(400).json({
          status: 'error',
          message: 'Sessão de cadastro biométrico expirada. Tente novamente.',
        });
      }

      const response = body.response;
      if (!response || !response.id) {
        return res.status(400).json({ status: 'error', message: 'Dados biométricos inválidos.' });
      }

      const verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: challengeData.challenge,
        expectedOrigin: challengeData.expectedOrigin,
        expectedRPID: challengeData.rpID,
        requireUserVerification: false,
      });

      if (!verification.verified || !verification.registrationInfo) {
        return res.status(400).json({
          status: 'error',
          message: 'Não foi possível validar a biometria deste dispositivo.',
        });
      }

      const { credential, credentialDeviceType, credentialBackedUp } =
        verification.registrationInfo;

      const label =
        String(body.label || '').trim().slice(0, 60) ||
        'Biometria do Dispositivo';

      const newPasskey: StoredPasskey = {
        id: credential.id,
        userId: actor.id,
        publicKeyBase64: Buffer.from(credential.publicKey).toString('base64url'),
        counter: credential.counter,
        transports: credential.transports,
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        label,
        createdAt: new Date().toISOString(),
      };

      const nextPasskeys = [
        newPasskey,
        ...(store.passkeys || []).filter((p) => p.id !== newPasskey.id),
      ];
      const nextStore: AuthStoreData = {
        ...store,
        passkeys: nextPasskeys,
      };

      const { driveSynced } = await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
      });

      return res.status(200).json({
        status: 'success',
        driveSynced,
        passkeys: nextPasskeys
          .filter((p) => p.userId === actor.id)
          .map((p) => ({
            id: p.id,
            label: p.label,
            deviceType: p.deviceType,
            createdAt: p.createdAt,
          })),
        message: 'Biometria ativada com sucesso neste aparelho!',
      });
    }

    if (action === 'delete_my_passkey') {
      const targetId = String(body.passkeyId || '').trim();
      const nextPasskeys = (store.passkeys || []).filter(
        (p) => !(p.id === targetId && p.userId === actor.id)
      );
      const nextStore: AuthStoreData = {
        ...store,
        passkeys: nextPasskeys,
      };
      await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
      });
      return res.status(200).json({
        status: 'success',
        passkeys: nextPasskeys
          .filter((p) => p.userId === actor.id)
          .map((p) => ({
            id: p.id,
            label: p.label,
            deviceType: p.deviceType,
            createdAt: p.createdAt,
          })),
      });
    }

    // =========================================================================
    // PROTECTED MANAGEMENT ROUTES (VALID SESSION + master OR diretor)
    // Anti-escalation: diretor CANNOT create, promote to, edit, block or delete master.
    // Database engine sync (sync_to_drive) remains strictly master-only.
    // =========================================================================
    if (!canManageSchoolUsers(actor.role)) {
      return res.status(403).json({
        status: 'error',
        message: 'Apenas Administradores ou Diretores autorizados podem executar esta ação.',
      });
    }

    if (action === 'list_users') {
      return res.status(200).json({
        status: 'success',
        userAccounts: sanitizeManagedAccounts(store),
        inviteLinks: store.inviteLinks,
      });
    }

    if (action === 'create_user') {
      const name = String(body.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
      const email = normalizeEmail(body.email || '');
      const phone = String(body.phone || '').trim().slice(0, 40);
      const passwordMode = body.passwordMode === 'first_access' ? 'first_access' : 'define_now';
      const password = passwordMode === 'first_access' ? '' : String(body.password || '');
      const requestedRole = ALL_ROLES.includes(body.role) ? (body.role as UserRole) : 'secretaria';

      if (requestedRole === 'master' && actor.role !== 'master') {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas o Admin do Sistema pode criar contas de perfil Admin (master).',
        });
      }
      if (requestedRole === 'socio' && actor.role !== 'master') {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas o Admin do Sistema pode criar contas de perfil Sócio(a).',
        });
      }
      if (requestedRole === 'master' && passwordMode === 'first_access') {
        return res.status(400).json({
          status: 'error',
          message: 'Contas de Administrador exigem senha definida no momento da criação.',
        });
      }
      if (name.length < 2) {
        return res.status(400).json({ status: 'error', message: 'Informe um nome com pelo menos 2 caracteres.' });
      }
      if (email && !isValidEmail(email)) {
        return res.status(400).json({ status: 'error', message: 'Formato de e-mail inválido.' });
      }
      if (passwordMode === 'define_now') {
        if (password.length < 6 || password.length > 128) {
          return res.status(400).json({
            status: 'error',
            message: 'A senha deve ter entre 6 e 128 caracteres.',
          });
        }
        if (isWeakDefaultPassword(password)) {
          return res.status(400).json({
            status: 'error',
            message: 'Por segurança, escolha uma senha diferente da senha padrão.',
          });
        }
      }
      if (email) {
        const dupEmail = store.userAccounts.find(
          (u) => u.email && normalizeEmail(u.email) === email
        );
        if (dupEmail) {
          return res.status(409).json({
            status: 'error',
            message: `O e-mail ${email} já está em uso por ${dupEmail.name}.`,
          });
        }
      }
      const dupName = store.userAccounts.find(
        (u) => !isPlaceholderAdmin(u) && normalizeNameLoose(u.name) === normalizeNameLoose(name)
      );
      if (dupName) {
        return res.status(409).json({
          status: 'error',
          message: `Já existe uma conta cadastrada com o nome "${dupName.name}". Como o login é feito pelo nome, informe um nome completo diferente.`,
        });
      }

      let finalAvatar = defaultAvatarForRole(requestedRole);
      if (requestedRole !== 'master' && body.avatar !== undefined) {
        const parsedAvatar = sanitizeAvatarInput(body.avatar);
        if (!parsedAvatar.valid) {
          return res.status(400).json({
            status: 'error',
            message: 'Foto inválida. Envie uma imagem PNG, JPG, WEBP ou link HTTPS (máx. 450 KB).',
          });
        }
        finalAvatar = parsedAvatar.value;
      }

      const nowIso = new Date().toISOString();
      const newUserId = `usr-${requestedRole}-${crypto.randomBytes(4).toString('hex')}`;
      const isFirstAccessMode = passwordMode === 'first_access';
      const passwordHash = isFirstAccessMode ? '' : await hashPassword(password);

      const createdSecondaryRoles = sanitizeSecondaryRoles(
        body.secondaryRoles,
        requestedRole,
        { allowPrivileged: actor.role === 'master' }
      );

      const newAccount: StoredAccount = {
        id: newUserId,
        name,
        email,
        phone,
        role: requestedRole,
        ...(createdSecondaryRoles ? { secondaryRoles: createdSecondaryRoles } : {}),
        requestedRole,
        status: isFirstAccessMode ? 'pendente' : 'ativo',
        avatar: finalAvatar,
        colaboradorId: body.colaboradorId ? String(body.colaboradorId).trim() : undefined,
        teacherId: body.teacherId ? String(body.teacherId).trim() : undefined,
        studentId: body.studentId ? String(body.studentId).trim() : undefined,
        createdAt: nowIso,
        approvedAt: isFirstAccessMode ? undefined : nowIso,
        approvedBy: isFirstAccessMode ? undefined : actor.name,
        allowFirstAccessPassword: isFirstAccessMode,
        passwordPendingApproval: false,
      };

      const nextCredentials = { ...store.credentials };
      if (!isFirstAccessMode) {
        nextCredentials[newUserId] = {
          userId: newUserId,
          email,
          passwordHash,
          updatedAt: nowIso,
        };
      }

      const nextStore: AuthStoreData = {
        ...store,
        userAccounts: [...store.userAccounts, newAccount],
        credentials: nextCredentials,
      };

      const { driveSynced } = await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
      });

      return res.status(201).json({
        status: 'success',
        user: sanitizeAccount(newAccount, { store: nextStore, includeSensitivePending: true }),
        userAccounts: sanitizeManagedAccounts(nextStore),
        driveSynced,
        message: isFirstAccessMode
          ? `Pré-cadastro de ${newAccount.name} criado! O usuário já pode definir a própria senha no 1º acesso (aguardará sua aprovação).`
          : `Conta de ${newAccount.name} criada e ativa! Login pelo nome: "${newAccount.name}".`,
      });
    }

    // 7A. DEDICATED ADMIN SET / RESET PASSWORD ACTION
    if (action === 'set_user_password') {
      const targetUserId = String(body.userId || '').trim();
      const mode = body.mode === 'reset_first_access' ? 'reset_first_access' : 'set';
      const target = store.userAccounts.find((u) => u.id === targetUserId);
      if (!target) {
        return res.status(404).json({ status: 'error', message: 'Usuário não encontrado.' });
      }
      if (actor.role !== 'master' && target.role === 'master') {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas o Admin do Sistema pode definir ou redefinir a senha de contas Admin (master).',
        });
      }
      if (actor.role !== 'master' && actor.role !== 'socio' && target.role === 'socio') {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas o Admin do Sistema ou um Sócio pode redefinir a senha de contas Sócio(a).',
        });
      }

      const nowIso = new Date().toISOString();
      const nextCredentials: AuthStoreData['credentials'] = { ...store.credentials };

      if (mode === 'reset_first_access') {
        if (target.id === actor.id || target.role === 'master') {
          return res.status(400).json({
            status: 'error',
            message: 'Para contas de Administrador ou sua própria conta, defina a nova senha diretamente.',
          });
        }
        delete nextCredentials[target.id];
        const updatedUser: StoredAccount = {
          ...target,
          status: 'pendente',
          allowFirstAccessPassword: true,
          passwordPendingApproval: false,
          passwordRequestedAt: undefined,
        };
        const nextStore: AuthStoreData = {
          ...store,
          userAccounts: store.userAccounts.map((u) => (u.id === target.id ? updatedUser : u)),
          credentials: nextCredentials,
          deviceTokens: (store.deviceTokens || []).filter((t) => t.userId !== target.id),
        };
        const { driveSynced } = await persistAuthState({
          nextStore,
          driveUrl,
          driveDbSnapshot,
        });
        return res.status(200).json({
          status: 'success',
          user: sanitizeAccount(updatedUser, { store: nextStore, includeSensitivePending: true }),
          userAccounts: sanitizeManagedAccounts(nextStore),
          driveSynced,
          message: `Senha de ${target.name} removida. No próximo acesso, o usuário poderá criar uma nova senha usando o nome "${target.name}" (aguardará sua aprovação).`,
        });
      }

      const password = String(body.password || '');
      if (password.length < 6 || password.length > 128) {
        return res.status(400).json({
          status: 'error',
          message: 'A senha deve ter entre 6 e 128 caracteres.',
        });
      }
      if (isWeakDefaultPassword(password)) {
        return res.status(400).json({
          status: 'error',
          message: 'Por segurança, escolha uma senha diferente da senha padrão.',
        });
      }

      const activateIfPending = body.activateIfPending !== false;
      const passwordHash = await hashPassword(password);
      nextCredentials[target.id] = {
        userId: target.id,
        email: target.email || '',
        passwordHash,
        updatedAt: nowIso,
      };

      const updatedUser: StoredAccount = {
        ...target,
        status:
          target.status === 'pendente' && activateIfPending ? 'ativo' : target.status,
        approvedAt:
          target.status === 'pendente' && activateIfPending ? nowIso : target.approvedAt,
        approvedBy:
          target.status === 'pendente' && activateIfPending ? actor.name : target.approvedBy,
        allowFirstAccessPassword: false,
        passwordPendingApproval: false,
        passwordRequestedAt: undefined,
      };

      const nextStore: AuthStoreData = {
        ...store,
        userAccounts: store.userAccounts.map((u) => (u.id === target.id ? updatedUser : u)),
        credentials: nextCredentials,
        deviceTokens:
          target.id === actor.id
            ? store.deviceTokens
            : (store.deviceTokens || []).filter((t) => t.userId !== target.id),
      };

      const { driveSynced } = await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
      });

      return res.status(200).json({
        status: 'success',
        user: sanitizeAccount(updatedUser, { store: nextStore, includeSensitivePending: true }),
        userAccounts: sanitizeManagedAccounts(nextStore),
        driveSynced,
        message: `Senha de ${updatedUser.name} definida com sucesso! Login pelo nome: "${updatedUser.name}".`,
      });
    }

    if (action === 'review_user') {
      const targetUserId = String(body.userId || '').trim();
      const decision = String(body.decision || '').trim(); // aprovar | aprovar_senha | recusar_senha | rejeitar | bloquear | ativar | alterar_perfil
      const target = store.userAccounts.find((u) => u.id === targetUserId);
      if (!target) {
        return res.status(404).json({ status: 'error', message: 'Usuário não encontrado.' });
      }

      if (actor.role !== 'master' && (target.role === 'master' || body.role === 'master')) {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas o Admin do Sistema pode alterar ou atribuir o perfil Admin (master).',
        });
      }
      if (actor.role !== 'master' && body.role === 'socio' && target.role !== 'socio') {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas o Admin do Sistema pode atribuir o perfil Sócio(a).',
        });
      }
      if (actor.role !== 'master' && actor.role !== 'socio' && target.role === 'socio') {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas o Admin do Sistema ou um Sócio pode alterar contas Sócio(a).',
        });
      }

      if (target.id === actor.id && (decision === 'bloquear' || decision === 'rejeitar')) {
        return res.status(400).json({
          status: 'error',
          message: 'Você não pode bloquear sua própria conta ativa.',
        });
      }

      const nowIso = new Date().toISOString();
      const nextCredentials: AuthStoreData['credentials'] = { ...store.credentials };
      const existingCred = findCredentialForAccount(store, target);
      let revokeDevices = false;

      if (decision === 'recusar_senha') {
        if (existingCred) {
          if (existingCred.passwordHash) {
            nextCredentials[target.id] = {
              userId: target.id,
              email: target.email || '',
              passwordHash: existingCred.passwordHash,
              updatedAt: existingCred.updatedAt,
            };
          } else {
            delete nextCredentials[target.id];
          }
        }
        const updatedUser: StoredAccount = {
          ...target,
          passwordPendingApproval: false,
          passwordRequestedAt: undefined,
          allowFirstAccessPassword: !existingCred?.passwordHash ? true : target.allowFirstAccessPassword,
        };
        const nextStore: AuthStoreData = {
          ...store,
          userAccounts: store.userAccounts.map((u) => (u.id === targetUserId ? updatedUser : u)),
          credentials: nextCredentials,
        };
        const { driveSynced } = await persistAuthState({
          nextStore,
          driveUrl,
          driveDbSnapshot,
        });
        return res.status(200).json({
          status: 'success',
          user: sanitizeAccount(updatedUser, { store: nextStore, includeSensitivePending: true }),
          userAccounts: sanitizeManagedAccounts(nextStore),
          driveSynced,
          message: existingCred?.passwordHash
            ? `Solicitação de nova senha de ${target.name} recusada. A senha anterior foi mantida.`
            : `Senha de 1º acesso de ${target.name} recusada. O usuário pode enviar outra ou você pode definir uma senha.`,
        });
      }

      const overridePassword = body.overridePassword ? String(body.overridePassword) : '';
      if (overridePassword) {
        if (overridePassword.length < 6 || overridePassword.length > 128) {
          return res.status(400).json({
            status: 'error',
            message: 'A senha definida deve ter entre 6 e 128 caracteres.',
          });
        }
        if (isWeakDefaultPassword(overridePassword)) {
          return res.status(400).json({
            status: 'error',
            message: 'Por segurança, escolha uma senha diferente da senha padrão.',
          });
        }
      }

      const nextRole = ALL_ROLES.includes(body.role) ? (body.role as UserRole) : target.role;
      let nextStatus: AccountStatus = target.status;
      if (decision === 'aprovar' || decision === 'aprovar_senha' || decision === 'ativar') {
        nextStatus = 'ativo';
      } else if (decision === 'rejeitar') {
        nextStatus = 'rejeitado';
      } else if (decision === 'bloquear') {
        nextStatus = 'bloqueado';
        revokeDevices = true;
      }

      let nextAllowFirstAccess = Boolean(target.allowFirstAccessPassword);
      let nextPwdPending = Boolean(target.passwordPendingApproval);
      let nextPwdReqAt = target.passwordRequestedAt;

      if (decision === 'aprovar' || decision === 'aprovar_senha') {
        if (overridePassword) {
          const hashed = await hashPassword(overridePassword);
          nextCredentials[target.id] = {
            userId: target.id,
            email: target.email || '',
            passwordHash: hashed,
            updatedAt: nowIso,
          };
          nextAllowFirstAccess = false;
          nextPwdPending = false;
          nextPwdReqAt = undefined;
          revokeDevices = target.id !== actor.id;
        } else if (existingCred?.pendingPasswordHash) {
          nextCredentials[target.id] = {
            userId: target.id,
            email: target.email || '',
            passwordHash: existingCred.pendingPasswordHash,
            updatedAt: nowIso,
          };
          nextAllowFirstAccess = false;
          nextPwdPending = false;
          nextPwdReqAt = undefined;
          revokeDevices = target.id !== actor.id;
        } else if (!existingCred?.passwordHash && decision === 'aprovar') {
          // User registered full collaborator form without password — keep allowFirstAccessPassword so they can set it or admin defines it
          nextAllowFirstAccess = true;
          nextPwdPending = false;
        }
      }

      const clearPendingColab = Boolean(body.clearPendingColaboradorData) || decision === 'rejeitar';

      const nextSecondaryRoles =
        body.secondaryRoles !== undefined
          ? sanitizeSecondaryRoles(body.secondaryRoles, nextRole, {
              allowPrivileged: actor.role === 'master',
              existingAllowed: target.secondaryRoles,
            })
          : sanitizeSecondaryRoles(
              target.secondaryRoles || target.pendingColaboradorData?.secondaryRoles,
              nextRole,
              {
                allowPrivileged: actor.role === 'master',
                existingAllowed: target.secondaryRoles,
              }
            );

      const updatedUser: StoredAccount = {
        ...target,
        role: nextRole,
        secondaryRoles: nextSecondaryRoles,
        status: nextStatus,
        avatar: resolvePublicAvatar(nextRole, target.avatar),
        studentId: body.studentId !== undefined ? body.studentId || undefined : target.studentId,
        teacherId: body.teacherId !== undefined ? body.teacherId || undefined : target.teacherId,
        colaboradorId:
          body.colaboradorId !== undefined ? body.colaboradorId || undefined : target.colaboradorId,
        linkedStudentIds: Array.isArray(body.linkedStudentIds)
          ? body.linkedStudentIds
          : target.linkedStudentIds,
        approvedAt: nextStatus === 'ativo' ? nowIso : target.approvedAt,
        approvedBy: nextStatus === 'ativo' ? actor.name : target.approvedBy,
        allowFirstAccessPassword: nextAllowFirstAccess,
        passwordPendingApproval: nextPwdPending,
        passwordRequestedAt: nextPwdReqAt,
        ...(clearPendingColab ? { pendingColaboradorData: undefined } : {}),
      };

      const nextStore: AuthStoreData = {
        ...store,
        userAccounts: store.userAccounts.map((u) => (u.id === targetUserId ? updatedUser : u)),
        credentials: nextCredentials,
        deviceTokens: revokeDevices
          ? (store.deviceTokens || []).filter((t) => t.userId !== targetUserId)
          : store.deviceTokens,
      };

      const { driveSynced } = await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
      });

      return res.status(200).json({
        status: 'success',
        user: sanitizeAccount(updatedUser, { store: nextStore, includeSensitivePending: true }),
        userAccounts: sanitizeManagedAccounts(nextStore),
        driveSynced,
        message:
          decision === 'aprovar_senha'
            ? `Nova senha de ${updatedUser.name} aprovada! O usuário já pode entrar usando seu nome.`
            : nextStatus === 'ativo'
            ? `Acesso de ${updatedUser.name} aprovado com perfil "${updatedUser.role}"!`
            : `Status de ${updatedUser.name} atualizado para "${nextStatus}".`,
      });
    }

    // 7B. UPDATE USER (name, email, phone, role, optional newPassword — works for Admin master too!)
    if (action === 'update_user') {
      const targetUserId = String(body.userId || '').trim();
      const target = store.userAccounts.find((u) => u.id === targetUserId);
      if (!target) {
        return res.status(404).json({ status: 'error', message: 'Usuário não encontrado.' });
      }

      const nextName =
        body.name !== undefined
          ? String(body.name || '').trim().replace(/\s+/g, ' ').slice(0, 120)
          : target.name;
      const nextEmail =
        body.email !== undefined ? normalizeEmail(body.email || '') : normalizeEmail(target.email || '');
      const nextPhone =
        body.phone !== undefined ? String(body.phone || '').trim().slice(0, 40) : target.phone || '';
      const requestedRole = ALL_ROLES.includes(body.role) ? (body.role as UserRole) : target.role;
      const newPassword = body.newPassword !== undefined ? String(body.newPassword || '') : '';

      if (actor.role !== 'master' && (target.role === 'master' || requestedRole === 'master')) {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas o Admin do Sistema pode editar ou atribuir o perfil Admin (master).',
        });
      }
      if (actor.role !== 'master' && requestedRole === 'socio' && target.role !== 'socio') {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas o Admin do Sistema pode atribuir o perfil Sócio(a).',
        });
      }
      if (actor.role !== 'master' && actor.role !== 'socio' && target.role === 'socio') {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas o Admin do Sistema ou um Sócio pode editar contas Sócio(a).',
        });
      }

      let nextAvatar = resolvePublicAvatar(requestedRole, target.avatar);
      if (requestedRole !== 'master' && body.avatar !== undefined) {
        const parsedAvatar = sanitizeAvatarInput(body.avatar);
        if (!parsedAvatar.valid) {
          return res.status(400).json({
            status: 'error',
            message: 'Foto inválida. Envie uma imagem PNG, JPG, WEBP ou link HTTPS (máx. 450 KB).',
          });
        }
        nextAvatar = parsedAvatar.value;
      }

      if (nextName.length < 2) {
        return res.status(400).json({ status: 'error', message: 'Informe um nome com pelo menos 2 caracteres.' });
      }
      if (nextEmail && !isValidEmail(nextEmail)) {
        return res.status(400).json({ status: 'error', message: 'Formato de e-mail inválido.' });
      }
      if (newPassword) {
        if (newPassword.length < 6 || newPassword.length > 128) {
          return res.status(400).json({
            status: 'error',
            message: 'A nova senha deve ter entre 6 e 128 caracteres.',
          });
        }
        if (newPassword.trim().toLowerCase() === 'admin' || newPassword.trim() === '123456') {
          return res.status(400).json({
            status: 'error',
            message: 'Por segurança, escolha uma senha diferente da senha padrão.',
          });
        }
      }

      // Check duplicate name against other accounts (login is by name)
      const dupName = store.userAccounts.find(
        (u) =>
          u.id !== target.id &&
          !isPlaceholderAdmin(u) &&
          normalizeNameLoose(u.name) === normalizeNameLoose(nextName)
      );
      if (dupName) {
        return res.status(409).json({
          status: 'error',
          message: `Já existe outra conta com o nome "${dupName.name}". Como o login é feito pelo nome, informe um nome diferente.`,
        });
      }

      // Check duplicate email against other active accounts
      if (nextEmail) {
        const dup = store.userAccounts.find(
          (u) => u.id !== target.id && u.email && normalizeEmail(u.email) === nextEmail
        );
        if (dup) {
          return res.status(409).json({
            status: 'error',
            message: `O e-mail ${nextEmail} já está em uso por ${dup.name}.`,
          });
        }
      }

      // Prevent removing master role from the last active administrator
      if (target.role === 'master' && requestedRole !== 'master') {
        const otherActiveMasters = store.userAccounts.filter(
          (u) => u.id !== target.id && u.role === 'master' && u.status === 'ativo'
        );
        if (otherActiveMasters.length === 0) {
          return res.status(400).json({
            status: 'error',
            message: 'Não é possível remover o perfil Administrador da única conta master ativa.',
          });
        }
      }

      const nowIso = new Date().toISOString();
      const promotingPlaceholder = isPlaceholderAdmin(target) && Boolean(newPassword);
      const finalUserId = promotingPlaceholder
        ? `usr-master-${crypto.randomBytes(4).toString('hex')}`
        : target.id;

      const nextSecondaryRoles =
        body.secondaryRoles !== undefined
          ? sanitizeSecondaryRoles(body.secondaryRoles, requestedRole, {
              allowPrivileged: actor.role === 'master',
              existingAllowed: target.secondaryRoles,
            })
          : sanitizeSecondaryRoles(target.secondaryRoles, requestedRole, {
              allowPrivileged: true,
            });

      const updatedUser: StoredAccount = {
        ...target,
        id: finalUserId,
        name: nextName,
        email: nextEmail,
        phone: nextPhone,
        role: requestedRole,
        secondaryRoles: nextSecondaryRoles,
        avatar: nextAvatar,
        ...(newPassword
          ? {
              allowFirstAccessPassword: false,
              passwordPendingApproval: false,
              passwordRequestedAt: undefined,
            }
          : {}),
        ...(promotingPlaceholder
          ? { isDefaultAdmin: false, approvedBy: 'Cadastro Administrativo Concluído', approvedAt: nowIso }
          : {}),
      };

      const nextCredentials = { ...store.credentials };
      if (newPassword) {
        const passwordHash = await hashPassword(newPassword);
        if (promotingPlaceholder) {
          delete nextCredentials[DEFAULT_ADMIN_ID];
          delete nextCredentials[DEV_MASTER_ID];
        }
        nextCredentials[finalUserId] = {
          userId: finalUserId,
          email: nextEmail,
          passwordHash,
          updatedAt: nowIso,
        };
      } else if (nextCredentials[target.id]) {
        nextCredentials[target.id] = {
          ...nextCredentials[target.id],
          email: nextEmail,
          updatedAt: nowIso,
        };
      }

      let nextStore: AuthStoreData = {
        ...store,
        userAccounts: store.userAccounts
          .filter((u) => !(promotingPlaceholder && isPlaceholderAdmin(u) && u.id !== target.id))
          .map((u) => (u.id === target.id ? updatedUser : u)),
        credentials: nextCredentials,
        deviceTokens: promotingPlaceholder
          ? (store.deviceTokens || []).filter((t) => t.userId !== DEFAULT_ADMIN_ID && t.userId !== DEV_MASTER_ID)
          : newPassword && target.id !== actor.id
          ? (store.deviceTokens || []).filter((t) => t.userId !== target.id)
          : store.deviceTokens,
      };

      let refreshedToken: string | undefined;
      if (target.id === actor.id) {
        if (promotingPlaceholder) {
          nextStore = issueTrustedDeviceToken(req, res, nextStore, finalUserId);
        }
        refreshedToken = signSessionToken(updatedUser);
        setSessionCookie(req, res, refreshedToken);
      }

      const { driveSynced } = await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
      });

      return res.status(200).json({
        status: 'success',
        user: sanitizeAccount(updatedUser, { store: nextStore, includeSensitivePending: true }),
        ...(refreshedToken ? { token: refreshedToken } : {}),
        userAccounts: sanitizeManagedAccounts(nextStore),
        driveSynced,
        message: newPassword
          ? `Dados e senha de ${updatedUser.name} atualizados com sucesso!`
          : `Dados de ${updatedUser.name} atualizados com sucesso!`,
      });
    }

    // 7C. DELETE USER (master-only, blocks self-delete and last-master delete)
    if (action === 'delete_user') {
      const targetUserId = String(body.userId || '').trim();
      const target = store.userAccounts.find((u) => u.id === targetUserId);
      if (!target) {
        return res.status(404).json({ status: 'error', message: 'Usuário não encontrado.' });
      }
      if (actor.role !== 'master' && target.role === 'master') {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas o Admin do Sistema pode excluir contas de perfil Admin (master).',
        });
      }
      if (actor.role !== 'master' && actor.role !== 'socio' && target.role === 'socio') {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas o Admin do Sistema ou um Sócio pode excluir contas Sócio(a).',
        });
      }
      if (target.id === actor.id) {
        return res.status(400).json({
          status: 'error',
          message: 'Você não pode excluir sua própria conta ativa. Use "Zerar Tudo" para reiniciar do zero.',
        });
      }
      if (target.role === 'master' && target.status === 'ativo') {
        const otherMasters = store.userAccounts.filter(
          (u) => u.id !== target.id && u.role === 'master' && u.status === 'ativo'
        );
        if (otherMasters.length === 0) {
          return res.status(400).json({
            status: 'error',
            message: 'Não é possível excluir o único Administrador ativo.',
          });
        }
      }

      const nextCredentials = { ...store.credentials };
      delete nextCredentials[target.id];
      const nextStore: AuthStoreData = {
        ...store,
        userAccounts: store.userAccounts.filter((u) => u.id !== target.id),
        credentials: nextCredentials,
        deviceTokens: (store.deviceTokens || []).filter((t) => t.userId !== target.id),
        passkeys: (store.passkeys || []).filter((p) => p.userId !== target.id),
      };

      const { driveSynced } = await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
      });

      return res.status(200).json({
        status: 'success',
        userAccounts: sanitizeManagedAccounts(nextStore),
        driveSynced,
        message: `Conta de ${target.name} excluída permanentemente.`,
      });
    }

    if (action === 'create_invite') {
      const inviteType: 'acesso_simples' | 'colaborador_completo' =
        body.inviteType === 'colaborador_completo' ? 'colaborador_completo' : 'acesso_simples';
      const label = String(
        body.label ||
          (inviteType === 'colaborador_completo'
            ? 'Cadastro Completo de Colaborador'
            : 'Convite de Acesso Escolar')
      )
        .trim()
        .slice(0, 120);

      const rawDefaultRole = String(body.defaultRole || '').trim() as UserRole;
      let defaultRole: UserRole =
        inviteType === 'colaborador_completo' ? 'professor' : 'aluno';
      if (ALLOWED_PUBLIC_ROLES.includes(rawDefaultRole)) {
        defaultRole = rawDefaultRole;
      } else if (
        (rawDefaultRole === 'diretor' || rawDefaultRole === 'socio') &&
        actor.role === 'master'
      ) {
        defaultRole = rawDefaultRole;
      }

      const rawDept = String(body.defaultDepartment || '').trim() as ColabDepartment;
      const defaultDepartment = ALLOWED_DEPARTMENTS.includes(rawDept) ? rawDept : undefined;
      const defaultJobTitle =
        String(body.defaultJobTitle || '').trim().slice(0, 80) || undefined;
      const targetColaboradorId =
        String(body.targetColaboradorId || '').trim().slice(0, 80) || undefined;

      const allowRoleSelection = body.allowRoleSelection !== false;
      const expiresDays = Number(body.expiresInDays || 0);
      const expiresAt =
        expiresDays > 0
          ? new Date(Date.now() + Math.min(expiresDays, 365) * 24 * 60 * 60 * 1000).toISOString()
          : undefined;

      const prefix = inviteType === 'colaborador_completo' ? 'COL' : 'LU';
      const code = `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const newInvite: StoredInviteLink = {
        id: `inv-${Date.now()}`,
        code,
        label,
        inviteType,
        defaultRole,
        ...(defaultJobTitle ? { defaultJobTitle } : {}),
        ...(defaultDepartment ? { defaultDepartment } : {}),
        ...(targetColaboradorId ? { targetColaboradorId } : {}),
        allowRoleSelection,
        requiresApproval: true,
        createdBy: actor.name,
        createdAt: new Date().toISOString(),
        expiresAt,
        active: true,
        usageCount: 0,
      };

      const nextStore: AuthStoreData = {
        ...store,
        inviteLinks: [newInvite, ...store.inviteLinks],
      };

      const { driveSynced } = await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
      });

      return res.status(201).json({
        status: 'success',
        invite: newInvite,
        inviteLinks: nextStore.inviteLinks,
        driveSynced,
        message:
          inviteType === 'colaborador_completo'
            ? `Link de cadastro completo do colaborador gerado (${code})!`
            : `Link de cadastro gerado (${code})!`,
      });
    }

    if (action === 'toggle_invite') {
      const inviteId = String(body.inviteId || '').trim();
      const nextInvites = store.inviteLinks.map((inv) =>
        inv.id === inviteId ? { ...inv, active: Boolean(body.active) } : inv
      );
      const nextStore: AuthStoreData = { ...store, inviteLinks: nextInvites };
      const { driveSynced } = await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
      });
      return res.status(200).json({
        status: 'success',
        inviteLinks: nextInvites,
        driveSynced,
      });
    }

    if (action === 'delete_invite') {
      const inviteId = String(body.inviteId || '').trim();
      const nextInvites = store.inviteLinks.filter((inv) => inv.id !== inviteId);
      const nextStore: AuthStoreData = { ...store, inviteLinks: nextInvites };
      const { driveSynced } = await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
      });
      return res.status(200).json({
        status: 'success',
        inviteLinks: nextInvites,
        driveSynced,
      });
    }

    if (action === 'sync_to_drive') {
      if (actor.role !== 'master') {
        return res.status(403).json({
          status: 'error',
          message: 'Apenas o Admin do Sistema pode acionar a sincronização manual do banco de dados.',
        });
      }
      const { driveSynced } = await persistAuthState({
        nextStore: store,
        driveUrl,
        driveDbSnapshot,
      });
      return res.status(200).json({
        status: 'success',
        driveSynced,
        userAccounts: sanitizeManagedAccounts(store),
        inviteLinks: store.inviteLinks,
      });
    }

    return res.status(400).json({ status: 'error', message: `Ação desconhecida: ${action}` });
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      message: err?.message || 'Erro interno no servidor de autenticação.',
    });
  }
}
