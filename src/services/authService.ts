import { InviteLinkRecord, UserAccount, UserProfile } from '../types';
import { getEffectiveDriveUrl, saveDriveConfig, validateGasUrlClient } from './driveDatabase';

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

export interface AuthBootstrapStatus {
  hasAdmin: boolean;
  requiresAdminPasscode: boolean;
  totalAccounts: number;
  driveConnected: boolean;
  driveSource: string;
  invite?: {
    code: string;
    label: string;
    defaultRole: UserProfile['role'];
    allowRoleSelection: boolean;
    requiresApproval: boolean;
  } | null;
}

export function hydrateInviteAndGasFromUrl(): {
  inviteCode: string;
  gasLinkedFromUrl: boolean;
  initialConfigTab?: 'modulos' | 'rbac' | 'dados' | 'acessos';
} {
  if (typeof window === 'undefined') {
    return { inviteCode: '', gasLinkedFromUrl: false };
  }
  const params = new URLSearchParams(window.location.search);
  const inviteCode = (params.get('convite') || params.get('invite') || '').trim().toUpperCase();
  const rawGas = (params.get('gas') || params.get('db') || '').trim();
  const rawTab = (params.get('aba') || params.get('tab') || '').trim().toLowerCase();
  let gasLinkedFromUrl = false;

  if (rawGas) {
    const check = validateGasUrlClient(rawGas);
    if (check.valid) {
      saveDriveConfig({ webappUrl: check.normalizedUrl, autoSync: true });
      gasLinkedFromUrl = true;
      try {
        const cleaned = new URL(window.location.href);
        cleaned.searchParams.delete('gas');
        cleaned.searchParams.delete('db');
        window.history.replaceState({}, '', `${cleaned.pathname}${cleaned.search}`);
      } catch {
        // ignore
      }
    }
  }

  let initialConfigTab: 'modulos' | 'rbac' | 'dados' | 'acessos' | undefined;
  if (rawTab === 'dados' || rawTab === 'bd') initialConfigTab = 'dados';
  else if (rawTab === 'acessos' || rawTab === 'usuarios') initialConfigTab = 'acessos';
  else if (rawTab === 'rbac') initialConfigTab = 'rbac';
  else if (rawTab === 'modulos') initialConfigTab = 'modulos';

  return { inviteCode, gasLinkedFromUrl, initialConfigTab };
}

async function authFetch(
  method: 'GET' | 'POST',
  queryOrBody: Record<string, any>
): Promise<any> {
  const effectiveUrl = getEffectiveDriveUrl();
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (memoryBearerToken) {
    headers.Authorization = `Bearer ${memoryBearerToken}`;
  }

  let url = '/api/auth';
  const init: RequestInit = {
    method,
    headers,
    credentials: 'include',
    cache: 'no-store',
  };

  if (method === 'GET') {
    const qs = new URLSearchParams();
    Object.entries(queryOrBody).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        qs.set(k, String(v));
      }
    });
    if (effectiveUrl && !qs.has('targetUrl')) {
      qs.set('targetUrl', effectiveUrl);
    }
    url = `/api/auth?${qs.toString()}`;
  } else {
    headers['Content-Type'] = 'application/json';
    const payload = {
      ...queryOrBody,
      ...(effectiveUrl && !queryOrBody.targetUrl ? { targetUrl: effectiveUrl } : {}),
    };
    init.body = JSON.stringify(payload);
  }

  const res = await fetch(url, init);
  const text = await res.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Resposta inválida do servidor de autenticação (${res.status}).`);
  }

  if (!res.ok) {
    const err: any = new Error(json.message || 'Erro de autenticação.');
    err.code = json.code;
    err.status = res.status;
    err.payload = json;
    throw err;
  }

  return json;
}

export async function fetchAuthStatus(inviteCode?: string): Promise<AuthBootstrapStatus> {
  return authFetch('GET', {
    action: 'status',
    ...(inviteCode ? { invite: inviteCode } : {}),
  });
}

export async function fetchCurrentSession(refresh = false): Promise<{
  authenticated: boolean;
  user: UserProfile;
  userAccounts?: UserAccount[];
  inviteLinks?: InviteLinkRecord[];
} | null> {
  try {
    const res = await authFetch('GET', {
      action: 'me',
      ...(refresh ? { refresh: '1' } : {}),
    });
    if (res?.token) setAuthBearerToken(res.token);
    if (res?.authenticated && res?.user) {
      return {
        authenticated: true,
        user: res.user as UserProfile,
        userAccounts: res.userAccounts,
        inviteLinks: res.inviteLinks,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function setupInitialAdmin(payload: {
  name: string;
  email: string;
  phone?: string;
  password: string;
  passcode?: string;
}) {
  const res = await authFetch('POST', {
    action: 'setup_admin',
    ...payload,
  });
  if (res?.token) setAuthBearerToken(res.token);
  return res as {
    user: UserProfile;
    userAccounts?: UserAccount[];
    inviteLinks?: InviteLinkRecord[];
    driveSynced?: boolean;
    message: string;
  };
}

export async function registerFirstAccess(payload: {
  name: string;
  email: string;
  phone?: string;
  password: string;
  requestedRole: UserProfile['role'];
  inviteCode?: string;
  accessNotes?: string;
}) {
  return authFetch('POST', {
    action: 'register',
    ...payload,
  }) as Promise<{
    status: 'pending_approval';
    user: UserAccount;
    driveSynced?: boolean;
    message: string;
  }>;
}

export async function loginWithPassword(email: string, password: string) {
  const res = await authFetch('POST', {
    action: 'login',
    email,
    password,
  });
  if (res?.token) setAuthBearerToken(res.token);
  return res as {
    authenticated: boolean;
    user: UserProfile;
    userAccounts?: UserAccount[];
    inviteLinks?: InviteLinkRecord[];
  };
}

export async function logoutSession() {
  clearAuthBearerToken();
  try {
    await authFetch('POST', { action: 'logout' });
  } catch {
    // ignore
  }
}

export async function listManagedUsersAndInvites(): Promise<{
  userAccounts: UserAccount[];
  inviteLinks: InviteLinkRecord[];
}> {
  const res = await authFetch('POST', { action: 'list_users' });
  return {
    userAccounts: Array.isArray(res.userAccounts) ? res.userAccounts : [],
    inviteLinks: Array.isArray(res.inviteLinks) ? res.inviteLinks : [],
  };
}

export async function reviewUserAccess(payload: {
  userId: string;
  decision: 'aprovar' | 'rejeitar' | 'bloquear' | 'ativar' | 'alterar_perfil';
  role?: UserProfile['role'];
  studentId?: string;
  teacherId?: string;
  colaboradorId?: string;
  linkedStudentIds?: string[];
}) {
  return authFetch('POST', {
    action: 'review_user',
    ...payload,
  }) as Promise<{
    user: UserAccount;
    userAccounts: UserAccount[];
    driveSynced?: boolean;
    message: string;
  }>;
}

export async function createInviteLink(payload: {
  label: string;
  defaultRole: UserProfile['role'];
  allowRoleSelection: boolean;
  expiresInDays?: number;
}) {
  return authFetch('POST', {
    action: 'create_invite',
    ...payload,
  }) as Promise<{
    invite: InviteLinkRecord;
    inviteLinks: InviteLinkRecord[];
    driveSynced?: boolean;
    message: string;
  }>;
}

export async function toggleInviteLinkActive(inviteId: string, active: boolean) {
  return authFetch('POST', {
    action: 'toggle_invite',
    inviteId,
    active,
  }) as Promise<{ inviteLinks: InviteLinkRecord[]; driveSynced?: boolean }>;
}

export async function deleteInviteLink(inviteId: string) {
  return authFetch('POST', {
    action: 'delete_invite',
    inviteId,
  }) as Promise<{ inviteLinks: InviteLinkRecord[]; driveSynced?: boolean }>;
}

export async function syncAuthStoreToDrive() {
  return authFetch('POST', { action: 'sync_to_drive' });
}
