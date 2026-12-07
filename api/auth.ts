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
  forwardToGoogleAppsScript,
  resolveEffectiveServerConfig,
  validateGasUrl,
} from './_driveUtils.js';
import { getSessionSigningKey } from './_sessionUtils.js';

type UserRole =
  | 'master'
  | 'secretaria'
  | 'comercial'
  | 'marketing'
  | 'professor'
  | 'aluno'
  | 'familia';

type AccountStatus = 'pendente' | 'ativo' | 'bloqueado' | 'rejeitado';

interface StoredAccount {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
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
}

interface StoredInviteLink {
  id: string;
  code: string;
  label: string;
  defaultRole: UserRole;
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
}

interface AuthStoreData {
  userAccounts: StoredAccount[];
  inviteLinks: StoredInviteLink[];
  credentials: Record<string, StoredCredentialEntry>;
  deviceTokens?: StoredDeviceToken[];
  passkeys?: StoredPasskey[];
}

const LOCAL_AUTH_FILE = path.resolve(process.cwd(), 'auth-store.json');
const SESSION_COOKIE_NAME = 'learnup_session';
const DEVICE_COOKIE_NAME = 'learnup_device';
const MANUAL_LOGOUT_COOKIE_NAME = 'learnup_manual_logout';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEVICE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ALLOWED_PUBLIC_ROLES: UserRole[] = [
  'aluno',
  'familia',
  'professor',
  'secretaria',
  'comercial',
  'marketing',
];
const ALL_ROLES: UserRole[] = ['master', ...ALLOWED_PUBLIC_ROLES];

const g = globalThis as any;
if (!g.__learnupAuthSecret) {
  g.__learnupAuthSecret = crypto.randomBytes(32).toString('hex');
}
if (!g.__learnupAuthStore) {
  g.__learnupAuthStore = null;
}

function getSigningKey(): string {
  return getSessionSigningKey();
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

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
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
  const map: Record<UserRole, string> = {
    master: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop&crop=faces',
    secretaria: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100&h=100&fit=crop&crop=faces',
    comercial: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100&h=100&fit=crop&crop=faces',
    marketing: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces',
    professor: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop&crop=faces',
    aluno: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=100&h=100&fit=crop&crop=faces',
    familia: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&h=100&fit=crop&crop=faces',
  };
  return map[role] || map.aluno;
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
  try {
    const [encoded, sig] = String(token || '').split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', getSigningKey())
      .update(encoded)
      .digest('base64url');
    if (!timingSafeStringEqual(sig, expectedSig)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || !parsed.sub || !parsed.exp || Date.now() > Number(parsed.exp)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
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
  const authHeader = String(req.headers?.authorization || '');
  if (/^Bearer\s+/i.test(authHeader)) {
    return { token: authHeader.replace(/^Bearer\s+/i, '').trim(), viaCookie: false };
  }
  const cookies = parseCookies(req.headers?.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], viaCookie: true };
  }
  return { token: '', viaCookie: false };
}

function isHttpsRequest(req: any): boolean {
  const xfProto = String(req.headers?.['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return (
    Boolean(req.secure) ||
    xfProto === 'https' ||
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
  const host = forwardedHost || (req.headers?.host ? String(req.headers.host) : '');
  if (!origin || !host) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host === host;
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

function readLocalAuthFile(): AuthStoreData {
  try {
    if (fs.existsSync(LOCAL_AUTH_FILE)) {
      const raw = fs.readFileSync(LOCAL_AUTH_FILE, 'utf-8');
      const parsed = JSON.parse(raw || '{}');
      const rawCreds =
        parsed.credentials && typeof parsed.credentials === 'object' ? { ...parsed.credentials } : {};
      delete (rawCreds as any).__passkeys_v1;
      return {
        userAccounts: Array.isArray(parsed.userAccounts) ? parsed.userAccounts : [],
        inviteLinks: Array.isArray(parsed.inviteLinks) ? parsed.inviteLinks : [],
        credentials: rawCreds,
        deviceTokens: Array.isArray(parsed.deviceTokens) ? parsed.deviceTokens : [],
        passkeys: Array.isArray(parsed.passkeys) ? parsed.passkeys : [],
      };
    }
  } catch {
    // ignore malformed local store
  }
  if (g.__learnupAuthStore) {
    return g.__learnupAuthStore as AuthStoreData;
  }
  return { userAccounts: [], inviteLinks: [], credentials: {}, deviceTokens: [], passkeys: [] };
}

function writeLocalAuthFile(data: AuthStoreData) {
  g.__learnupAuthStore = data;
  try {
    fs.writeFileSync(LOCAL_AUTH_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch {
    // Serverless environments may be read-only; cloud storage remains primary
  }
}

function resolveDriveUrl(candidate?: string): string {
  const effective = resolveEffectiveServerConfig();
  if (effective.webappUrl) return effective.webappUrl;
  if (candidate) {
    const check = validateGasUrl(candidate);
    if (check.valid) return check.normalizedUrl;
  }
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

function sanitizeAccount(acc: StoredAccount): StoredAccount {
  const { ...copy } = acc;
  delete (copy as any).passwordHash;
  const needsSetup = isPlaceholderAdmin(acc);
  return {
    ...copy,
    avatar: copy.avatar || defaultAvatarForRole(copy.role),
    ...(needsSetup ? { needsSetup: true } : { needsSetup: false }),
  };
}

function mergeAccountArrays(primary: StoredAccount[], secondary: StoredAccount[]): StoredAccount[] {
  const byId = new Map<string, StoredAccount>();
  for (const acc of secondary) {
    if (acc?.id) byId.set(acc.id, sanitizeAccount(acc));
  }
  for (const acc of primary) {
    if (acc?.id) byId.set(acc.id, sanitizeAccount(acc));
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
  preferCache?: boolean;
}): Promise<{
  store: AuthStoreData;
  driveDbSnapshot: Record<string, any> | null;
  driveUrl: string;
}> {
  const local = readLocalAuthFile();
  const driveUrl = resolveDriveUrl(options?.targetUrl);

  if (!driveUrl || (options?.preferCache && (local.userAccounts.length > 0 || Object.keys(local.credentials).length > 0))) {
    return { store: local, driveDbSnapshot: null, driveUrl };
  }

  try {
    const [dbRes, credRes] = await Promise.all([
      forwardToGoogleAppsScript({
        targetUrl: driveUrl,
        action: 'get',
        nocache: true,
      }),
      forwardToGoogleAppsScript({
        targetUrl: driveUrl,
        action: 'get_credentials',
      }),
    ]);

    const driveData =
      dbRes.status === 200 && dbRes.body?.data && typeof dbRes.body.data === 'object'
        ? (dbRes.body.data as Record<string, any>)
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
    delete rawDriveCreds.__passkeys_v1;
    delete rawDriveCreds.__device_tokens_v1;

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

    const merged: AuthStoreData = {
      userAccounts: mergeAccountArrays(driveUsers, local.userAccounts),
      inviteLinks: mergeInviteArrays(driveInvites, local.inviteLinks),
      credentials: { ...local.credentials, ...(rawDriveCreds as AuthStoreData['credentials']) },
      deviceTokens: Array.from(deviceMap.values()).slice(0, 60),
      passkeys: Array.from(passkeyMap.values()),
    };

    writeLocalAuthFile(merged);
    return { store: merged, driveDbSnapshot: driveData, driveUrl };
  } catch {
    return { store: local, driveDbSnapshot: null, driveUrl };
  }
}

async function persistAuthState(params: {
  nextStore: AuthStoreData;
  driveUrl: string;
  driveDbSnapshot: Record<string, any> | null;
  newNotification?: {
    title: string;
    message: string;
    type: 'info' | 'success' | 'warning' | 'error';
    link?: string;
  };
}): Promise<{ driveSynced: boolean }> {
  writeLocalAuthFile(params.nextStore);

  if (!params.driveUrl) {
    return { driveSynced: false };
  }

  try {
    const freshDb = await forwardToGoogleAppsScript({
      targetUrl: params.driveUrl,
      action: 'get',
      nocache: true,
    });
    const baseSnapshot =
      freshDb.status === 200 && freshDb.body?.data && typeof freshDb.body.data === 'object'
        ? (freshDb.body.data as Record<string, any>)
        : params.driveDbSnapshot || {};

    const nextSnapshot: Record<string, any> = {
      ...baseSnapshot,
      userAccounts: params.nextStore.userAccounts.map(sanitizeAccount),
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

    const nowMs = Date.now();
    const activeDeviceTokens = (params.nextStore.deviceTokens || [])
      .filter((t) => t?.tokenHash && new Date(t.expiresAt).getTime() > nowMs)
      .slice(0, 60);

    const credPayload: Record<string, any> = {
      ...params.nextStore.credentials,
      __passkeys_v1: params.nextStore.passkeys || [],
      __device_tokens_v1: activeDeviceTokens,
    };

    const [credSave, dbSave] = await Promise.all([
      forwardToGoogleAppsScript({
        targetUrl: params.driveUrl,
        action: 'save_credentials',
        data: credPayload,
      }),
      forwardToGoogleAppsScript({
        targetUrl: params.driveUrl,
        action: 'save',
        data: nextSnapshot,
      }),
    ]);

    return {
      driveSynced: credSave.status === 200 && dbSave.status === 200,
    };
  } catch {
    return { driveSynced: false };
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
    const targetUrl = body.targetUrl || query.targetUrl;

    // 1. STATUS / PUBLIC BOOTSTRAP CHECK (+ INVITE METADATA)
    if (req.method === 'GET' && action === 'status') {
      const { store, driveUrl } = await loadAuthState({ targetUrl });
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
              defaultRole: found.defaultRole,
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
            avatar: deviceMatch.account.avatar || defaultAvatarForRole(deviceMatch.account.role),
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
      const { store } = await loadAuthState({
        targetUrl,
        preferCache: !forceRefresh,
      });

      let account: StoredAccount | undefined;
      let activeSessionToken = token;

      if (claims) {
        account = store.userAccounts.find((u) => u.id === claims.sub);
        if (account && account.status === 'ativo') {
          const existingDeviceMatch = findAccountByDeviceCookie(req, store);
          if (!existingDeviceMatch) {
            const updatedStore = issueTrustedDeviceToken(req, res, store, account.id);
            writeLocalAuthFile(updatedStore);
          }
        }
      } else {
        // Fallback: seamless restore from HttpOnly trusted-device cookie when user did NOT click Logout
        const deviceMatch = findAccountByDeviceCookie(req, store);
        if (deviceMatch && !deviceMatch.manualLogout) {
          account = deviceMatch.account;
          activeSessionToken = signSessionToken(account);
          setSessionCookie(req, res, activeSessionToken);
        }
      }

      if (!account || account.status !== 'ativo') {
        clearSessionCookie(req, res, false);
        return res.status(401).json({
          status: 'unauthorized',
          authenticated: false,
          message: 'Sessão não autenticada ou expirada.',
        });
      }

      const safeUser = sanitizeAccount(account);
      return res.status(200).json({
        status: 'success',
        authenticated: true,
        token: activeSessionToken,
        user: safeUser,
        needsAdminSetup: Boolean(safeUser.needsSetup),
        ...(account.role === 'master'
          ? {
              userAccounts: store.userAccounts.map(sanitizeAccount),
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
      const { store } = await loadAuthState({ targetUrl });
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
        user: sanitizeAccount(account),
        ...(account.role === 'master'
          ? {
              userAccounts: store.userAccounts.map(sanitizeAccount),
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
      if (updated) writeLocalAuthFile(updated);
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
          master: 'Administrador Geral (Dev)',
          secretaria: 'Secretaria Escolar (Dev)',
          comercial: 'Consultor Comercial (Dev)',
          marketing: 'Marketing Escolar (Dev)',
          professor: 'Professor(a) (Dev)',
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
      writeLocalAuthFile(nextStoreWithDevice);

      const sessionToken = signSessionToken(account);
      setSessionCookie(req, res, sessionToken);

      return res.status(200).json({
        status: 'success',
        authenticated: true,
        token: sessionToken,
        user: sanitizeAccount(account),
        ...(account.role === 'master'
          ? {
              userAccounts: nextStoreWithDevice.userAccounts.map(sanitizeAccount),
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
        user: sanitizeAccount(adminAccount),
        userAccounts: nextStoreWithDevice.userAccounts.map(sanitizeAccount),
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
          message: 'Entre como Administrador para concluir o cadastro inicial.',
        });
      }

      const { store, driveDbSnapshot, driveUrl } = await loadAuthState({ targetUrl });
      const caller = store.userAccounts.find((u) => u.id === claims.sub);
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
        user: sanitizeAccount(adminAccount),
        needsAdminSetup: false,
        userAccounts: nextStoreWithDevice.userAccounts.map(sanitizeAccount),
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

      if (name.length < 2) {
        return res.status(400).json({ status: 'error', message: 'Informe seu nome completo.' });
      }
      if (email && !isValidEmail(email)) {
        return res.status(400).json({ status: 'error', message: 'Formato de e-mail inválido.' });
      }
      if (password.length < 6) {
        return res.status(400).json({
          status: 'error',
          message: 'A senha deve possuir no mínimo 6 caracteres.',
        });
      }

      const normName = normalizeName(name);
      const duplicateByEmail = email
        ? store.userAccounts.find((u) => u.email && normalizeEmail(u.email) === email)
        : undefined;
      const duplicateByName = store.userAccounts.find((u) => normalizeName(u.name) === normName);
      const duplicate = duplicateByEmail || duplicateByName;

      if (duplicate) {
        if (duplicate.status === 'pendente') {
          return res.status(409).json({
            status: 'error',
            code: 'PENDING_APPROVAL',
            message: 'Este nome ou e-mail já possui uma solicitação pendente de aprovação pelo Administrador.',
          });
        }
        return res.status(409).json({
          status: 'error',
          message: 'Já existe uma conta cadastrada com este nome/e-mail. Utilize a tela de login.',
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
        user: sanitizeAccount(newAccount),
        driveSynced,
        message:
          'Cadastro realizado! Por segurança, seu primeiro acesso precisa ser autorizado por um Administrador ou Gestor antes de entrar.',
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

      const { store, driveUrl } = await loadAuthState({ targetUrl });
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

          const token = signSessionToken(defaultAccount);
          setSessionCookie(req, res, token);

          return res.status(200).json({
            status: 'success',
            authenticated: true,
            token,
            user: sanitizeAccount(defaultAccount),
            needsAdminSetup: true,
            driveConnected: Boolean(driveUrl),
            userAccounts: responseStore.userAccounts.map(sanitizeAccount),
            inviteLinks: responseStore.inviteLinks,
          });
        }
      }

      const normName = normalizeName(rawIdentifier);
      const normEmail = normalizeEmail(rawIdentifier);

      const candidates = store.userAccounts.filter((u) => {
        if (isPlaceholderAdmin(u)) return false;
        if (normalizeName(u.name) === normName) return true;
        if (u.email && normalizeEmail(u.email) === normEmail) return true;
        return false;
      });

      if (candidates.length === 0) {
        return res.status(401).json({
          status: 'error',
          message: 'Nome/e-mail ou senha inválidos.',
        });
      }

      let matchedAccount: StoredAccount | null = null;
      for (const candidate of candidates) {
        const cred = findCredentialForAccount(store, candidate);
        if (!cred) continue;
        const ok = await verifyPassword(password, cred.passwordHash);
        if (ok) {
          matchedAccount = candidate;
          if (candidate.status === 'ativo') break;
        }
      }

      if (!matchedAccount) {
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
        writeLocalAuthFile(updatedStore);
      } else {
        const updatedStore = clearTrustedDeviceCookie(req, res, store);
        if (updatedStore) writeLocalAuthFile(updatedStore);
      }

      const token = signSessionToken(matchedAccount);
      setSessionCookie(req, res, token);

      const safeUser = sanitizeAccount(matchedAccount);
      return res.status(200).json({
        status: 'success',
        authenticated: true,
        token,
        user: safeUser,
        ...(matchedAccount.role === 'master'
          ? {
              userAccounts: store.userAccounts.map(sanitizeAccount),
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
        user: sanitizeAccount(account),
        ...(account.role === 'master'
          ? {
              userAccounts: updatedStore.userAccounts.map(sanitizeAccount),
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

    const { store, driveDbSnapshot, driveUrl } = await loadAuthState({ targetUrl });
    const actor = store.userAccounts.find((u) => u.id === claims.sub);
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
    // PROTECTED ADMIN ROUTES (REQUIRED: VALID SESSION + role === 'master')
    // =========================================================================
    if (actor.role !== 'master') {
      return res.status(403).json({
        status: 'error',
        message: 'Apenas Administradores / Gestores autorizados podem executar esta ação.',
      });
    }

    if (action === 'list_users') {
      return res.status(200).json({
        status: 'success',
        userAccounts: store.userAccounts.map(sanitizeAccount),
        inviteLinks: store.inviteLinks,
      });
    }

    if (action === 'review_user') {
      const targetUserId = String(body.userId || '').trim();
      const decision = String(body.decision || '').trim(); // aprovar | rejeitar | bloquear | ativar | alterar_perfil
      const target = store.userAccounts.find((u) => u.id === targetUserId);
      if (!target) {
        return res.status(404).json({ status: 'error', message: 'Usuário não encontrado.' });
      }

      if (target.id === actor.id && (decision === 'bloquear' || decision === 'rejeitar')) {
        return res.status(400).json({
          status: 'error',
          message: 'Você não pode bloquear sua própria conta de Administrador ativo.',
        });
      }

      const nextRole = ALL_ROLES.includes(body.role) ? (body.role as UserRole) : target.role;
      let nextStatus: AccountStatus = target.status;
      if (decision === 'aprovar' || decision === 'ativar') nextStatus = 'ativo';
      else if (decision === 'rejeitar') nextStatus = 'rejeitado';
      else if (decision === 'bloquear') nextStatus = 'bloqueado';

      const nowIso = new Date().toISOString();
      const updatedUser: StoredAccount = {
        ...target,
        role: nextRole,
        status: nextStatus,
        avatar: target.avatar || defaultAvatarForRole(nextRole),
        studentId: body.studentId !== undefined ? body.studentId || undefined : target.studentId,
        teacherId: body.teacherId !== undefined ? body.teacherId || undefined : target.teacherId,
        colaboradorId:
          body.colaboradorId !== undefined ? body.colaboradorId || undefined : target.colaboradorId,
        linkedStudentIds: Array.isArray(body.linkedStudentIds)
          ? body.linkedStudentIds
          : target.linkedStudentIds,
        approvedAt: nextStatus === 'ativo' ? nowIso : target.approvedAt,
        approvedBy: nextStatus === 'ativo' ? actor.name : target.approvedBy,
      };

      const nextStore: AuthStoreData = {
        ...store,
        userAccounts: store.userAccounts.map((u) => (u.id === targetUserId ? updatedUser : u)),
      };

      const { driveSynced } = await persistAuthState({
        nextStore,
        driveUrl,
        driveDbSnapshot,
      });

      return res.status(200).json({
        status: 'success',
        user: sanitizeAccount(updatedUser),
        userAccounts: nextStore.userAccounts.map(sanitizeAccount),
        driveSynced,
        message:
          nextStatus === 'ativo'
            ? `Acesso de ${updatedUser.name} aprovado com perfil "${updatedUser.role}"!`
            : `Status de ${updatedUser.name} atualizado para "${nextStatus}".`,
      });
    }

    if (action === 'create_invite') {
      const label = String(body.label || 'Convite de Acesso Escolar').trim();
      const defaultRole = ALLOWED_PUBLIC_ROLES.includes(body.defaultRole)
        ? (body.defaultRole as UserRole)
        : 'aluno';
      const allowRoleSelection = body.allowRoleSelection !== false;
      const expiresDays = Number(body.expiresInDays || 0);
      const expiresAt =
        expiresDays > 0
          ? new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000).toISOString()
          : undefined;

      const code = `LU-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const newInvite: StoredInviteLink = {
        id: `inv-${Date.now()}`,
        code,
        label,
        defaultRole,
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
        message: `Link de cadastro gerado (${code})!`,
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
      const { driveSynced } = await persistAuthState({
        nextStore: store,
        driveUrl,
        driveDbSnapshot,
      });
      return res.status(200).json({
        status: 'success',
        driveSynced,
        userAccounts: store.userAccounts.map(sanitizeAccount),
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
