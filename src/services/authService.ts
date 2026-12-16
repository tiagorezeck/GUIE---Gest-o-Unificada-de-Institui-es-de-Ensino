import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { InviteLinkRecord, UserAccount, UserProfile } from '../types';
import { getDriveConfig, getEffectiveDriveUrl, saveDriveConfig, validateGasUrlClient } from './driveDatabase';

import {
  buildAuthHeaders,
  clearAuthBearerToken,
  getAuthBearerToken,
  setAuthBearerToken,
  tryRenewSessionToken,
} from './sessionToken';

export { clearAuthBearerToken, getAuthBearerToken, setAuthBearerToken };

export interface AuthBootstrapStatus {
  hasAdmin: boolean;
  defaultAdminActive?: boolean;
  requiresAdminPasscode: boolean;
  allowDevQuickLogin?: boolean;
  totalAccounts: number;
  driveConnected: boolean;
  driveSource: string;
  invite?: {
    code: string;
    label: string;
    inviteType?: 'acesso_simples' | 'colaborador_completo';
    defaultRole: UserProfile['role'];
    defaultJobTitle?: string;
    defaultDepartment?:
      | 'Pedagógico'
      | 'Comercial'
      | 'Secretaria'
      | 'Financeiro'
      | 'Direção'
      | 'Marketing'
      | 'Operacional & Manutenção'
      | 'Geral';
    hasTargetColaborador?: boolean;
    allowRoleSelection: boolean;
    requiresApproval: boolean;
  } | null;
  quickLoginAccount?: {
    id: string;
    name: string;
    email: string;
    role: UserProfile['role'];
    avatar: string;
  } | null;
  hasAnyPasskey?: boolean;
  quickAccountHasPasskey?: boolean;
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
  const driveApiToken = String(getDriveConfig().apiToken || '').trim();
  const headers: Record<string, string> = buildAuthHeaders({
    Accept: 'application/json',
    ...(effectiveUrl ? { 'X-Guie-Target-Url': effectiveUrl } : {}),
    ...(driveApiToken ? { 'X-Guie-Api-Token': driveApiToken } : {}),
  });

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
      ...(driveApiToken && !queryOrBody.apiToken ? { apiToken: driveApiToken } : {}),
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

  const reqAction = String(queryOrBody.action || '');
  if (
    res.status === 401 &&
    json?.code === 'SESSION_EXPIRED' &&
    reqAction !== 'me' &&
    reqAction !== 'login'
  ) {
    const renewed = await tryRenewSessionToken(effectiveUrl, driveApiToken);
    if (renewed) {
      const retryHeaders = buildAuthHeaders({
        Accept: 'application/json',
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
        ...(effectiveUrl ? { 'X-Guie-Target-Url': effectiveUrl } : {}),
        ...(driveApiToken ? { 'X-Guie-Api-Token': driveApiToken } : {}),
      });
      const retryRes = await fetch(url, { ...init, headers: retryHeaders });
      const retryText = await retryRes.text();
      let retryJson: any;
      try {
        retryJson = JSON.parse(retryText);
      } catch {
        throw new Error(`Resposta inválida do servidor de autenticação (${retryRes.status}).`);
      }
      if (retryRes.ok) return retryJson;
      const retryErr: any = new Error(retryJson.message || 'Erro de autenticação.');
      retryErr.code = retryJson.code;
      retryErr.status = retryRes.status;
      retryErr.payload = retryJson;
      throw retryErr;
    }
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
  email?: string;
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

export async function completeAdminSetup(payload: {
  name: string;
  email?: string;
  phone?: string;
  password: string;
  passcode?: string;
}) {
  const res = await authFetch('POST', {
    action: 'complete_admin_setup',
    ...payload,
  });
  if (res?.token) setAuthBearerToken(res.token);
  return res as {
    authenticated: boolean;
    user: UserProfile;
    needsAdminSetup?: boolean;
    userAccounts?: UserAccount[];
    inviteLinks?: InviteLinkRecord[];
    driveSynced?: boolean;
    message: string;
  };
}

export async function registerFirstAccess(payload: {
  name: string;
  email?: string;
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

export async function requestFirstAccessPassword(payload: {
  identifier: string;
  password: string;
}) {
  return authFetch('POST', {
    action: 'request_first_access_password',
    ...payload,
  }) as Promise<{
    status: 'pending_approval';
    code: string;
    driveSynced?: boolean;
    message: string;
  }>;
}

export async function registerFullColaborador(payload: {
  inviteCode: string;
  name: string;
  email?: string;
  phone?: string;
  cpf: string;
  rg?: string;
  birthDate?: string;
  requestedRole?: UserProfile['role'];
  jobTitle?: string;
  department?:
    | 'Pedagógico'
    | 'Comercial'
    | 'Secretaria'
    | 'Financeiro'
    | 'Direção'
    | 'Marketing'
    | 'Operacional & Manutenção'
    | 'Geral';
  contractType?: 'CLT' | 'PJ' | 'Horista' | 'Freelancer' | 'Estágio';
  pixKey?: string;
  bankInfo?: string;
  avatar?: string;
  signatureDataUrl?: string;
  notes?: string;
  secondaryRoles?: UserProfile['role'][];
  password?: string;
  deferPasswordToAdmin?: boolean;
}) {
  return authFetch('POST', {
    action: 'register_colaborador',
    ...payload,
  }) as Promise<{
    status: 'pending_approval';
    user: UserAccount;
    driveSynced?: boolean;
    message: string;
  }>;
}

export async function loginWithPassword(
  identifier: string,
  password: string,
  rememberDevice = true
) {
  const res = await authFetch('POST', {
    action: 'login',
    identifier,
    password,
    rememberDevice,
  });
  if (res?.token) setAuthBearerToken(res.token);
  return res as {
    authenticated: boolean;
    user: UserProfile;
    needsAdminSetup?: boolean;
    driveConnected?: boolean;
    userAccounts?: UserAccount[];
    inviteLinks?: InviteLinkRecord[];
  };
}

export interface PasskeySummary {
  id: string;
  label: string;
  deviceType?: string;
  createdAt: string;
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.credentials)
  );
}

export async function listMyPasskeys(): Promise<PasskeySummary[]> {
  const res = await authFetch('POST', { action: 'list_my_passkeys' });
  return Array.isArray(res.passkeys) ? res.passkeys : [];
}

export async function registerDeviceBiometrics(label?: string): Promise<{
  passkeys: PasskeySummary[];
  message: string;
}> {
  if (!isWebAuthnSupported()) {
    throw new Error(
      'Biometria/WebAuthn não está disponível neste navegador ou janela incorporada. Abra o aplicativo instalado diretamente no navegador.'
    );
  }
  const optRes = await authFetch('POST', { action: 'passkey_register_options' });
  let attResp;
  try {
    attResp = await startRegistration({ optionsJSON: optRes.options });
  } catch (err: any) {
    if (err?.name === 'NotAllowedError') {
      throw new Error('Operação biométrica cancelada ou bloqueada pelo navegador.');
    }
    if (err?.name === 'SecurityError' || /cross-origin|iframe/i.test(err?.message || '')) {
      throw new Error(
        'Para ativar a biometria, abra o link do portal direto no navegador ou pelo aplicativo instalado na tela inicial.'
      );
    }
    throw new Error(err?.message || 'Não foi possível ler a biometria deste dispositivo.');
  }

  const verifyRes = await authFetch('POST', {
    action: 'passkey_register_verify',
    challengeToken: optRes.challengeToken,
    response: attResp,
    label,
  });

  return {
    passkeys: Array.isArray(verifyRes.passkeys) ? verifyRes.passkeys : [],
    message: verifyRes.message || 'Biometria ativada neste aparelho!',
  };
}

export async function deleteMyPasskey(passkeyId: string): Promise<PasskeySummary[]> {
  const res = await authFetch('POST', {
    action: 'delete_my_passkey',
    passkeyId,
  });
  return Array.isArray(res.passkeys) ? res.passkeys : [];
}

export async function loginWithBiometrics(identifier?: string) {
  if (!isWebAuthnSupported()) {
    throw new Error(
      'Login por biometria indisponível nesta janela. Abra o app instalado ou entre com nome e senha.'
    );
  }
  const optRes = await authFetch('POST', {
    action: 'passkey_login_options',
    ...(identifier?.trim() ? { identifier: identifier.trim() } : {}),
  });

  let asseResp;
  try {
    asseResp = await startAuthentication({ optionsJSON: optRes.options });
  } catch (err: any) {
    if (err?.name === 'NotAllowedError') {
      throw new Error('Leitura biométrica cancelada pelo usuário.');
    }
    if (err?.name === 'SecurityError' || /cross-origin|iframe/i.test(err?.message || '')) {
      throw new Error(
        'Para usar biometria do celular, abra o link direto no navegador ou no app instalado.'
      );
    }
    throw new Error(err?.message || 'Falha ao autenticar via biometria.');
  }

  const verifyRes = await authFetch('POST', {
    action: 'passkey_login_verify',
    challengeToken: optRes.challengeToken,
    response: asseResp,
  });

  if (verifyRes?.token) setAuthBearerToken(verifyRes.token);
  return verifyRes as {
    authenticated: boolean;
    user: UserProfile;
    userAccounts?: UserAccount[];
    inviteLinks?: InviteLinkRecord[];
  };
}

export async function quickLoginDevice() {
  const res = await authFetch('POST', {
    action: 'quick_login',
  });
  if (res?.token) setAuthBearerToken(res.token);
  return res as {
    authenticated: boolean;
    user: UserProfile;
    userAccounts?: UserAccount[];
    inviteLinks?: InviteLinkRecord[];
  };
}

export async function devQuickEnter(role: UserProfile['role'] = 'master') {
  const res = await authFetch('POST', {
    action: 'dev_quick_enter',
    role,
  });
  if (res?.token) setAuthBearerToken(res.token);
  return res as {
    authenticated: boolean;
    user: UserProfile;
    userAccounts?: UserAccount[];
    inviteLinks?: InviteLinkRecord[];
  };
}

export async function forgetTrustedDevice() {
  clearAuthBearerToken();
  return authFetch('POST', { action: 'forget_device' }) as Promise<{
    status: string;
    message: string;
  }>;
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
  decision:
    | 'aprovar'
    | 'aprovar_senha'
    | 'recusar_senha'
    | 'rejeitar'
    | 'bloquear'
    | 'ativar'
    | 'alterar_perfil';
  role?: UserProfile['role'];
  secondaryRoles?: UserProfile['role'][];
  studentId?: string;
  teacherId?: string;
  colaboradorId?: string;
  linkedStudentIds?: string[];
  overridePassword?: string;
  clearPendingColaboradorData?: boolean;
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

export async function setManagedUserPassword(payload: {
  userId: string;
  mode: 'set' | 'reset_first_access';
  password?: string;
  activateIfPending?: boolean;
}) {
  return authFetch('POST', {
    action: 'set_user_password',
    ...payload,
  }) as Promise<{
    user: UserAccount;
    userAccounts: UserAccount[];
    driveSynced?: boolean;
    message: string;
  }>;
}

export async function updateManagedUser(payload: {
  userId: string;
  name?: string;
  email?: string;
  phone?: string;
  role?: UserProfile['role'];
  secondaryRoles?: UserProfile['role'][];
  avatar?: string;
  newPassword?: string;
}) {
  const res = await authFetch('POST', {
    action: 'update_user',
    ...payload,
  });
  if (res?.token) setAuthBearerToken(res.token);
  return res as {
    user: UserAccount;
    token?: string;
    userAccounts: UserAccount[];
    driveSynced?: boolean;
    message: string;
  };
}

export async function createManagedUser(payload: {
  name: string;
  email?: string;
  phone?: string;
  role: UserProfile['role'];
  secondaryRoles?: UserProfile['role'][];
  password?: string;
  passwordMode?: 'define_now' | 'first_access';
  avatar?: string;
  colaboradorId?: string;
  teacherId?: string;
  studentId?: string;
}) {
  return authFetch('POST', {
    action: 'create_user',
    ...payload,
  }) as Promise<{
    user: UserAccount;
    userAccounts: UserAccount[];
    driveSynced?: boolean;
    message: string;
  }>;
}

export async function deleteManagedUser(userId: string) {
  return authFetch('POST', {
    action: 'delete_user',
    userId,
  }) as Promise<{
    userAccounts: UserAccount[];
    driveSynced?: boolean;
    message: string;
  }>;
}

export async function createInviteLink(payload: {
  label: string;
  inviteType?: 'acesso_simples' | 'colaborador_completo';
  defaultRole: UserProfile['role'];
  defaultJobTitle?: string;
  defaultDepartment?:
    | 'Pedagógico'
    | 'Comercial'
    | 'Secretaria'
    | 'Financeiro'
    | 'Direção'
    | 'Marketing'
    | 'Operacional & Manutenção'
    | 'Geral';
  targetColaboradorId?: string;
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
