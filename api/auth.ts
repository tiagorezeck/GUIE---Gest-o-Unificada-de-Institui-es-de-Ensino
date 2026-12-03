import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  forwardToGoogleAppsScript,
  resolveEffectiveServerConfig,
  validateGasUrl,
} from './_driveUtils';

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

interface AuthStoreData {
  userAccounts: StoredAccount[];
  inviteLinks: StoredInviteLink[];
  credentials: Record<
    string,
    {
      userId: string;
      email: string;
      passwordHash: string;
      updatedAt: string;
    }
  >;
}

const LOCAL_AUTH_FILE = path.resolve(process.cwd(), 'auth-store.json');
const SESSION_COOKIE_NAME = 'learnup_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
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
  return (
    process.env.SESSION_SECRET ||
    process.env.DRIVE_API_SECRET ||
    String(g.__learnupAuthSecret)
  );
}

function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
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

function isSameOriginOrTrusted(req: any): boolean {
  const origin = req.headers?.origin ? String(req.headers.origin) : '';
  const host = req.headers?.host ? String(req.headers.host) : '';
  if (!origin || !host) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host === host;
  } catch {
    return false;
  }
}

function setSessionCookie(req: any, res: any, token: string) {
  const isHttps =
    Boolean(req.secure) ||
    req.headers?.['x-forwarded-proto'] === 'https' ||
    String(req.headers?.origin || '').startsWith('https://');
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isHttps) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: any, res: any) {
  const isHttps =
    Boolean(req.secure) ||
    req.headers?.['x-forwarded-proto'] === 'https' ||
    String(req.headers?.origin || '').startsWith('https://');
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
  ];
  if (isHttps) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function readLocalAuthFile(): AuthStoreData {
  try {
    if (fs.existsSync(LOCAL_AUTH_FILE)) {
      const raw = fs.readFileSync(LOCAL_AUTH_FILE, 'utf-8');
      const parsed = JSON.parse(raw || '{}');
      return {
        userAccounts: Array.isArray(parsed.userAccounts) ? parsed.userAccounts : [],
        inviteLinks: Array.isArray(parsed.inviteLinks) ? parsed.inviteLinks : [],
        credentials:
          parsed.credentials && typeof parsed.credentials === 'object'
            ? parsed.credentials
            : {},
      };
    }
  } catch {
    // ignore malformed local store
  }
  if (g.__learnupAuthStore) {
    return g.__learnupAuthStore as AuthStoreData;
  }
  return { userAccounts: [], inviteLinks: [], credentials: {} };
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

function sanitizeAccount(acc: StoredAccount): StoredAccount {
  const { ...copy } = acc;
  delete (copy as any).passwordHash;
  return {
    ...copy,
    avatar: copy.avatar || defaultAvatarForRole(copy.role),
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
    const driveCreds =
      credRes.status === 200 &&
      credRes.body?.credentials &&
      typeof credRes.body.credentials === 'object'
        ? (credRes.body.credentials as AuthStoreData['credentials'])
        : {};

    const merged: AuthStoreData = {
      userAccounts: mergeAccountArrays(driveUsers, local.userAccounts),
      inviteLinks: mergeInviteArrays(driveInvites, local.inviteLinks),
      credentials: { ...local.credentials, ...driveCreds },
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
    let baseSnapshot = params.driveDbSnapshot;
    if (!baseSnapshot) {
      const freshDb = await forwardToGoogleAppsScript({
        targetUrl: params.driveUrl,
        action: 'get',
        nocache: true,
      });
      baseSnapshot =
        freshDb.status === 200 && freshDb.body?.data && typeof freshDb.body.data === 'object'
          ? (freshDb.body.data as Record<string, any>)
          : {};
    }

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
        ...existingNotifs,
      ];
    }

    const [credSave, dbSave] = await Promise.all([
      forwardToGoogleAppsScript({
        targetUrl: params.driveUrl,
        action: 'save_credentials',
        data: params.nextStore.credentials,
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
      const activeAdmins = store.userAccounts.filter(
        (u) => u.role === 'master' && u.status === 'ativo'
      );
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

      const effective = resolveEffectiveServerConfig();
      return res.status(200).json({
        status: 'success',
        hasAdmin: activeAdmins.length > 0,
        requiresAdminPasscode: Boolean(process.env.ADMIN_PASSCODE),
        totalAccounts: store.userAccounts.length,
        driveConnected: Boolean(driveUrl),
        driveSource: effective.source,
        invite: inviteMeta,
      });
    }

    // 2. SESSION CHECK (/api/auth?action=me)
    if (req.method === 'GET' && action === 'me') {
      const { token } = extractRequestToken(req);
      if (!token) {
        return res.status(401).json({
          status: 'unauthorized',
          authenticated: false,
          message: 'Sessão não autenticada.',
        });
      }

      const claims = verifySessionToken(token);
      if (!claims) {
        clearSessionCookie(req, res);
        return res.status(401).json({
          status: 'unauthorized',
          authenticated: false,
          message: 'Sessão expirada ou inválida.',
        });
      }

      const forceRefresh = query.refresh === '1';
      const { store } = await loadAuthState({
        targetUrl,
        preferCache: !forceRefresh,
      });
      const account = store.userAccounts.find((u) => u.id === claims.sub);
      if (!account || account.status !== 'ativo') {
        clearSessionCookie(req, res);
        return res.status(401).json({
          status: 'unauthorized',
          authenticated: false,
          message: 'Conta desativada ou pendente de autorização.',
        });
      }

      const safeUser = sanitizeAccount(account);
      return res.status(200).json({
        status: 'success',
        authenticated: true,
        token,
        user: safeUser,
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
    if (reqAuth.viaCookie && !isSameOriginOrTrusted(req)) {
      return res.status(403).json({ status: 'error', message: 'Origem não autorizada.' });
    }

    // 3. LOGOUT
    if (action === 'logout') {
      clearSessionCookie(req, res);
      return res.status(200).json({ status: 'success', message: 'Sessão encerrada.' });
    }

    // 4. FIRST-RUN ATOMIC ADMIN CLAIM
    if (action === 'setup_admin') {
      const { store, driveDbSnapshot, driveUrl } = await loadAuthState({ targetUrl });
      const existingAdmin = store.userAccounts.find(
        (u) => u.role === 'master' && u.status === 'ativo'
      );
      if (existingAdmin) {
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

      const name = String(body.name || '').trim();
      const email = normalizeEmail(body.email || '');
      const phone = String(body.phone || '').trim();
      const password = String(body.password || '');

      if (name.length < 2) {
        return res.status(400).json({ status: 'error', message: 'Informe seu nome completo.' });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ status: 'error', message: 'Informe um e-mail válido.' });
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

      const nextStore: AuthStoreData = {
        userAccounts: [
          adminAccount,
          ...store.userAccounts.filter((u) => normalizeEmail(u.email) !== email),
        ],
        inviteLinks: store.inviteLinks,
        credentials: {
          ...store.credentials,
          [email]: {
            userId: adminId,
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
      });

      const token = signSessionToken(adminAccount);
      setSessionCookie(req, res, token);

      return res.status(201).json({
        status: 'success',
        authenticated: true,
        token,
        user: sanitizeAccount(adminAccount),
        userAccounts: nextStore.userAccounts.map(sanitizeAccount),
        inviteLinks: nextStore.inviteLinks,
        driveSynced,
        message: 'Administrador Geral criado com sucesso!',
      });
    }

    // 5. PUBLIC SELF-REGISTRATION (FIRST ACCESS ALWAYS REQUIRES ADMIN APPROVAL)
    if (action === 'register') {
      const { store, driveDbSnapshot, driveUrl } = await loadAuthState({ targetUrl });

      const name = String(body.name || '').trim();
      const email = normalizeEmail(body.email || '');
      const phone = String(body.phone || '').trim();
      const password = String(body.password || '');
      const accessNotes = String(body.accessNotes || '').trim().slice(0, 300);
      const inviteCode = String(body.inviteCode || '').trim().toUpperCase();

      if (name.length < 2) {
        return res.status(400).json({ status: 'error', message: 'Informe seu nome completo.' });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ status: 'error', message: 'Informe um e-mail válido.' });
      }
      if (password.length < 6) {
        return res.status(400).json({
          status: 'error',
          message: 'A senha deve possuir no mínimo 6 caracteres.',
        });
      }

      const duplicate = store.userAccounts.find((u) => normalizeEmail(u.email) === email);
      if (duplicate) {
        if (duplicate.status === 'pendente') {
          return res.status(409).json({
            status: 'error',
            code: 'PENDING_APPROVAL',
            message: 'Este e-mail já possui uma solicitação pendente de aprovação pelo Administrador.',
          });
        }
        return res.status(409).json({
          status: 'error',
          message: 'Já existe uma conta cadastrada com este e-mail. Utilize a tela de login.',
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
        userAccounts: [newAccount, ...store.userAccounts],
        inviteLinks: nextInvites,
        credentials: {
          ...store.credentials,
          [email]: {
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
          message: `${name} (${email}) solicitou acesso como "${requestedRole}". Aprove ou recuse em Configurações > Usuários & Links.`,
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

    // 6. LOGIN
    if (action === 'login') {
      const email = normalizeEmail(body.email || '');
      const password = String(body.password || '');

      if (!isValidEmail(email) || !password) {
        return res.status(400).json({
          status: 'error',
          message: 'Informe e-mail e senha para entrar.',
        });
      }

      const { store } = await loadAuthState({ targetUrl });
      const account = store.userAccounts.find((u) => normalizeEmail(u.email) === email);
      const cred = store.credentials[email];

      if (!account || !cred) {
        return res.status(401).json({
          status: 'error',
          message: 'E-mail ou senha inválidos.',
        });
      }

      const passwordOk = await verifyPassword(password, cred.passwordHash);
      if (!passwordOk) {
        return res.status(401).json({
          status: 'error',
          message: 'E-mail ou senha inválidos.',
        });
      }

      if (account.status === 'pendente') {
        return res.status(403).json({
          status: 'error',
          code: 'PENDING_APPROVAL',
          message:
            'Seu cadastro foi recebido, mas o primeiro acesso ainda aguarda autorização do Administrador ou Gestor.',
        });
      }

      if (account.status === 'bloqueado') {
        return res.status(403).json({
          status: 'error',
          code: 'ACCOUNT_BLOCKED',
          message: 'Este acesso foi bloqueado pelo Administrador.',
        });
      }

      if (account.status === 'rejeitado') {
        return res.status(403).json({
          status: 'error',
          code: 'ACCOUNT_REJECTED',
          message: 'Solicitação de acesso não aprovada pelo Administrador.',
        });
      }

      const token = signSessionToken(account);
      setSessionCookie(req, res, token);

      const safeUser = sanitizeAccount(account);
      return res.status(200).json({
        status: 'success',
        authenticated: true,
        token,
        user: safeUser,
        ...(account.role === 'master'
          ? {
              userAccounts: store.userAccounts.map(sanitizeAccount),
              inviteLinks: store.inviteLinks,
            }
          : {}),
      });
    }

    // =========================================================================
    // PROTECTED ADMIN ROUTES (REQUIRED: VALID SESSION + role === 'master')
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
    if (!actor || actor.status !== 'ativo' || actor.role !== 'master') {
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
