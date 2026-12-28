import React, { useState, useEffect } from 'react';
import {
  Lock,
  Mail,
  User,
  Phone,
  Eye,
  EyeOff,
  CheckCircle2,
  Clock,
  AlertTriangle,
  UserPlus,
  LogIn,
  Cloud,
  ExternalLink,
  ArrowRight,
  KeyRound,
  Fingerprint,
  Smartphone,
  ChevronDown,
  ChevronUp,
  Database,
  Sparkles,
} from 'lucide-react';
import { SchoolInfo, UserAccount, UserProfile } from '../../types';
import {
  AuthBootstrapStatus,
  forgetTrustedDevice,
  loginWithBiometrics,
  loginWithPassword,
  quickLoginDevice,
  registerFirstAccess,
  requestFirstAccessPassword,
} from '../../services/authService';
import { PortalAppKey, getPortalAppMeta } from '../../utils/portalApps';
import { UserAvatar, ROLE_DISPLAY_LABELS } from '../shared/UserAvatar';
import { PortalAppsInstallerSection } from '../pwa/PortalAppsInstallerSection';
import {
  getDriveConfig,
  getEffectiveDriveUrl,
  saveDriveConfig,
  validateGasUrlClient,
} from '../../services/driveDatabase';
import { ColaboradorPublicOnboarding } from './ColaboradorPublicOnboarding';

interface AuthPortalProps {
  schoolInfo: SchoolInfo;
  authStatus: AuthBootstrapStatus | null;
  loadingStatus: boolean;
  initialInviteCode: string;
  initialMode?: 'login' | 'register';
  activePortalApp?: PortalAppKey;
  gasLinkedFromUrl?: boolean;
  onAuthenticated: (payload: {
    user: UserProfile;
    needsAdminSetup?: boolean;
    driveConnected?: boolean;
    userAccounts?: UserAccount[];
    inviteLinks?: any[];
  }) => void;
  onRefreshStatus: (inviteCode?: string) => Promise<void>;
  onNavigateExternalEnroll: () => void;
  onEnterDemo?: () => void;
}

const PUBLIC_ROLE_OPTIONS: { value: UserProfile['role']; label: string; desc: string }[] = [
  { value: 'aluno', label: 'Aluno(a)', desc: 'Boletim, apostilas, exercícios e boletos' },
  { value: 'familia', label: 'Família / Responsável', desc: 'Acompanhamento dos filhos e financeiro' },
  { value: 'professor', label: 'Professor(a)', desc: 'Diário de classe, notas, chamadas e materiais' },
  { value: 'instrutor', label: 'Instrutor(a)', desc: 'Aulas práticas, oficinas, monitoria e ponto' },
  { value: 'secretaria', label: 'Secretaria Escolar', desc: 'Matrículas, turmas, contratos e documentos' },
  { value: 'comercial', label: 'Comercial / CRM', desc: 'Funil de matrículas, leads e atendimentos' },
  { value: 'marketing', label: 'Marketing', desc: 'Campanhas, captação e disparos' },
  { value: 'limpeza', label: 'Limpeza / Serviços Gerais', desc: 'Ponto eletrônico e rotina operacional' },
  { value: 'freelancer', label: 'Freelancer', desc: 'Atuação sob demanda e registro de ponto' },
];

export const AuthPortal: React.FC<AuthPortalProps> = ({
  schoolInfo,
  authStatus,
  loadingStatus,
  initialInviteCode,
  initialMode,
  activePortalApp = 'sistema',
  gasLinkedFromUrl,
  onAuthenticated,
  onRefreshStatus,
  onNavigateExternalEnroll,
  onEnterDemo,
}) => {
  const defaultAdminActive = Boolean(
    authStatus && (authStatus.defaultAdminActive ?? !authStatus.hasAdmin)
  );
  const portalMeta = getPortalAppMeta(activePortalApp);

  const [mode, setMode] = useState<'login' | 'register' | 'first_access_password' | 'pending_sent'>(() => {
    if (initialInviteCode || initialMode === 'register') return 'register';
    return 'login';
  });
  const [bypassColabOnboarding, setBypassColabOnboarding] = useState(false);
  const [pendingKind, setPendingKind] = useState<'register' | 'password'>('register');
  const [showJumpToFirstAccess, setShowJumpToFirstAccess] = useState(false);

  // Form states
  const [name, setName] = useState('');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [requestedRole, setRequestedRole] = useState<UserProfile['role']>(() => {
    if (activePortalApp === 'aluno') return 'aluno';
    if (activePortalApp === 'familia') return 'familia';
    if (activePortalApp === 'professor') return 'professor';
    if (activePortalApp === 'comercial') return 'comercial';
    if (activePortalApp === 'marketing') return 'marketing';
    return 'aluno';
  });
  const [accessNotes, setAccessNotes] = useState('');
  const [inviteCode, setInviteCode] = useState(initialInviteCode);
  const [showPortalApps, setShowPortalApps] = useState(false);

  const isDatabaseInstalled = Boolean(
    authStatus?.driveConnected || gasLinkedFromUrl || getEffectiveDriveUrl()
  );

  // Pre-login multi-tenant Google Drive connector
  const [showDriveConnect, setShowDriveConnect] = useState(false);
  const [driveUrlInput, setDriveUrlInput] = useState(() => getEffectiveDriveUrl() || '');
  const [driveTokenInput, setDriveTokenInput] = useState(() => getDriveConfig().apiToken || '');
  const [connectingDrive, setConnectingDrive] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'warning' | 'success';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (initialInviteCode) {
      setInviteCode(initialInviteCode);
      setMode('register');
    }
  }, [initialInviteCode]);

  useEffect(() => {
    if (authStatus?.invite?.defaultRole) {
      setRequestedRole(authStatus.invite.defaultRole);
    }
  }, [authStatus?.invite?.defaultRole]);

  const roleLockedByInvite = Boolean(
    authStatus?.invite && authStatus.invite.allowRoleSelection === false
  );

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setShowJumpToFirstAccess(false);
    setSubmitting(true);
    try {
      const res = await loginWithPassword(loginIdentifier, password, rememberDevice);
      onAuthenticated({
        user: res.user,
        needsAdminSetup: res.needsAdminSetup,
        driveConnected: res.driveConnected,
        userAccounts: res.userAccounts,
        inviteLinks: res.inviteLinks,
      });
    } catch (err: any) {
      const isPending =
        err?.code === 'PENDING_APPROVAL' ||
        err?.code === 'PENDING_PASSWORD_APPROVAL' ||
        err?.code === 'FIRST_ACCESS_PASSWORD_REQUIRED';
      if (err?.code === 'FIRST_ACCESS_PASSWORD_REQUIRED') {
        setShowJumpToFirstAccess(true);
      }
      setFeedback({
        type: isPending ? 'warning' : 'error',
        text: err?.message || 'Falha ao autenticar. Verifique nome e senha.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleFirstAccessPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (loginIdentifier.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Informe seu nome completo cadastrado.' });
      return;
    }
    if (password.length < 6) {
      setFeedback({ type: 'error', text: 'A senha deve possuir no mínimo 6 caracteres.' });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({ type: 'error', text: 'As senhas informadas não conferem.' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await requestFirstAccessPassword({
        identifier: loginIdentifier.trim(),
        password,
      });
      setName(loginIdentifier.trim());
      setPendingKind('password');
      setFeedback({ type: 'success', text: res.message });
      setPassword('');
      setConfirmPassword('');
      setMode('pending_sent');
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Não foi possível enviar a solicitação de senha.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleBiometricLogin = async () => {
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await loginWithBiometrics(loginIdentifier || undefined);
      onAuthenticated({
        user: res.user,
        userAccounts: res.userAccounts,
        inviteLinks: res.inviteLinks,
      });
    } catch (err: any) {
      setFeedback({
        type: 'warning',
        text: err?.message || 'Não foi possível autenticar via biometria neste aparelho.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickLogin = async () => {
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await quickLoginDevice();
      onAuthenticated({
        user: res.user,
        userAccounts: res.userAccounts,
        inviteLinks: res.inviteLinks,
      });
    } catch (err: any) {
      setFeedback({
        type: 'warning',
        text:
          err?.message ||
          'Acesso rápido ainda não vinculado neste navegador. Entre com nome e senha uma vez.',
      });
      await onRefreshStatus(inviteCode);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgetDevice = async () => {
    setSubmitting(true);
    try {
      await forgetTrustedDevice();
      await onRefreshStatus(inviteCode);
      setFeedback({
        type: 'success',
        text: 'Acesso rápido removido deste dispositivo.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (password.length < 6) {
      setFeedback({
        type: 'error',
        text: 'A senha deve possuir no mínimo 6 caracteres.',
      });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({ type: 'error', text: 'As senhas informadas não conferem.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerFirstAccess({
        name,
        email: email.trim() || undefined,
        phone,
        password,
        requestedRole,
        inviteCode: inviteCode.trim() || undefined,
        accessNotes: accessNotes.trim() || undefined,
      });
      setPendingKind('register');
      setFeedback({
        type: 'success',
        text: res.message,
      });
      setPassword('');
      setConfirmPassword('');
      setMode('pending_sent');
      await onRefreshStatus(inviteCode);
    } catch (err: any) {
      if (err?.code === 'USE_FIRST_ACCESS_PASSWORD') {
        setLoginIdentifier(name.trim());
        setShowJumpToFirstAccess(true);
      }
      setFeedback({
        type:
          err?.code === 'PENDING_APPROVAL' || err?.code === 'USE_FIRST_ACCESS_PASSWORD'
            ? 'warning'
            : 'error',
        text: err?.message || 'Erro ao enviar solicitação de cadastro.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const fillDefaultAdmin = () => {
    setLoginIdentifier('admin');
    setPassword('admin');
    setFeedback(null);
  };

  const handleConnectPreLoginDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const check = validateGasUrlClient(driveUrlInput.trim());
    if (!check.valid) {
      setFeedback({
        type: 'error',
        text: check.error || 'Informe uma URL válida do Google Apps Script terminada em /exec.',
      });
      return;
    }

    setConnectingDrive(true);
    try {
      const tokenClean = driveTokenInput.trim();
      const pingUrl = new URL(check.normalizedUrl);
      pingUrl.searchParams.set('action', 'ping');
      if (tokenClean) pingUrl.searchParams.set('token', tokenClean);
      pingUrl.searchParams.set('t', String(Date.now()));

      let pingMeta: any = null;
      try {
        const res = await fetch('/api/server-config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            bootstrapInstall: true,
            action: 'test_bootstrap',
            webappUrl: check.normalizedUrl,
            apiToken: tokenClean || undefined,
          }),
        });
        const text = await res.text();
        const parsed = text ? JSON.parse(text) : null;
        if (res.ok && parsed && parsed.status !== 'error') {
          pingMeta = parsed;
        } else if (res.status === 401 || res.status === 403 || !parsed) {
          const directRes = await fetch(pingUrl.toString(), {
            method: 'GET',
            redirect: 'follow',
            headers: { Accept: 'application/json, text/plain, */*' },
          });
          const directText = await directRes.text();
          const directJson = JSON.parse(directText);
          if (!directRes.ok || directJson.status === 'error' || directJson.status === 'unauthorized') {
            throw new Error(
              directJson.message || 'O Google Apps Script recusou a conexão. Verifique a URL e o token.'
            );
          }
          pingMeta = directJson;
        } else {
          throw new Error(parsed.message || 'Falha ao validar a conexão com o Google Drive.');
        }
      } catch (innerErr: any) {
        if (innerErr?.message) throw innerErr;
        const directRes = await fetch(pingUrl.toString(), {
          method: 'GET',
          redirect: 'follow',
          headers: { Accept: 'application/json, text/plain, */*' },
        });
        const directJson = await directRes.json();
        if (!directRes.ok || directJson.status === 'error' || directJson.status === 'unauthorized') {
          throw new Error(
            directJson.message || 'Não foi possível conectar ao Google Apps Script informado.'
          );
        }
        pingMeta = directJson;
      }

      saveDriveConfig({
        webappUrl: pingMeta?.normalizedUrl || check.normalizedUrl,
        apiToken: tokenClean,
        autoSync: true,
        manualOverride: true,
        syncStatus: 'connected',
        lastSyncTimestamp: Date.now(),
        lastMessage: 'Banco conectado na tela de login',
        spreadsheetName: pingMeta?.spreadsheetName,
        spreadsheetUrl: pingMeta?.spreadsheetUrl,
        spreadsheetId: pingMeta?.spreadsheetId,
        exportXlsxUrl: pingMeta?.exportXlsxUrl,
        folders: pingMeta?.folders,
        securedWithToken: Boolean(pingMeta?.securedWithToken),
        version: pingMeta?.version || 'v2.5-Cloud',
      });

      await onRefreshStatus(inviteCode);
      setShowDriveConnect(false);
      setFeedback({
        type: 'success',
        text: `Banco conectado (${pingMeta?.spreadsheetName || 'Google Drive & Sheets'}). Agora entre com seu usuário e senha.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Erro ao conectar a URL do Google Drive.',
      });
    } finally {
      setConnectingDrive(false);
    }
  };

  const handleDisconnectPreLoginDrive = async () => {
    saveDriveConfig({
      webappUrl: '',
      apiToken: '',
      manualOverride: false,
      syncStatus: 'disconnected',
      lastMessage: 'Banco desconectado neste navegador',
    });
    setDriveUrlInput('');
    setDriveTokenInput('');
    await onRefreshStatus(inviteCode);
    setFeedback({
      type: 'success',
      text: 'Conexão local do Google Drive limpa neste navegador.',
    });
  };

  if (
    !loadingStatus &&
    !bypassColabOnboarding &&
    authStatus?.invite?.inviteType === 'colaborador_completo'
  ) {
    return (
      <ColaboradorPublicOnboarding
        schoolInfo={schoolInfo}
        invite={authStatus.invite}
        onBackToLogin={(prefillName) => {
          if (prefillName) setLoginIdentifier(prefillName);
          setBypassColabOnboarding(true);
          setMode('login');
          setFeedback(null);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-between p-3 sm:p-6 lg:p-8 text-slate-800">
      <div className="max-w-4xl w-full mx-auto my-auto grid grid-cols-1 lg:grid-cols-12 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        {/* Left Institutional Column */}
        <div className="lg:col-span-5 bg-slate-900 text-white p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              {schoolInfo.logoUrl ? (
                <img
                  src={schoolInfo.logoUrl}
                  alt={schoolInfo.name}
                  className="w-12 h-12 rounded-xl object-cover border border-slate-700 bg-white"
                />
              ) : (
                <img
                  src="/guie-g.png"
                  alt="GUIE"
                  className="w-12 h-12 object-contain shrink-0"
                />
              )}
              <div>
                <h1 className="font-bold text-lg text-white leading-tight">
                  {schoolInfo.name || 'Sistema Escolar'}
                </h1>
                <p className="text-xs text-slate-400">
                  {schoolInfo.city} - {schoolInfo.state}
                </p>
              </div>
            </div>

            {activePortalApp !== 'sistema' && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-xs font-bold text-indigo-200">
                <Smartphone className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                <span>{portalMeta.title}</span>
              </div>
            )}

            <div className="space-y-2 pt-1">
              <h2 className="text-2xl font-extrabold tracking-tight leading-snug text-white">
                {activePortalApp !== 'sistema'
                  ? portalMeta.title
                  : 'Portal de Acesso Escolar'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {activePortalApp !== 'sistema'
                  ? portalMeta.description
                  : 'Gestão acadêmica, financeira, contratos digitais e portais em um só lugar.'}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                {isDatabaseInstalled ? (
                  <Cloud className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Database className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <p className={`font-semibold ${isDatabaseInstalled ? 'text-emerald-400' : 'text-slate-200'}`}>
                    {isDatabaseInstalled
                      ? 'Google Drive & Sheets conectado'
                      : 'Nenhum banco conectado neste navegador'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                    {isDatabaseInstalled
                      ? 'Dados e usuários sincronizados com o banco da instituição.'
                      : 'Se sua escola já possui banco no Drive, conecte a URL abaixo antes de entrar (ou use admin/admin).'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDriveConnect((v) => !v)}
                className="w-full py-1.5 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 flex items-center justify-between transition"
              >
                <span>
                  {isDatabaseInstalled ? 'Trocar / configurar banco (Drive URL)' : 'Conectar banco existente (Drive URL)'}
                </span>
                {showDriveConnect ? (
                  <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </button>

              {showDriveConnect && (
                <form onSubmit={handleConnectPreLoginDrive} className="pt-1.5 space-y-2 border-t border-slate-800">
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      URL do Apps Script (/exec)
                    </label>
                    <input
                      type="url"
                      required
                      value={driveUrlInput}
                      onChange={(e) => setDriveUrlInput(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-[11px] focus:outline-none focus:ring-1 focus:ring-emerald-400"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      Token Secreto (se configurado no script)
                    </label>
                    <input
                      type="password"
                      value={driveTokenInput}
                      onChange={(e) => setDriveTokenInput(e.target.value)}
                      placeholder="Opcional"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-[11px] focus:outline-none focus:ring-1 focus:ring-emerald-400"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={connectingDrive}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition disabled:opacity-50"
                    >
                      {connectingDrive ? 'Conectando...' : 'Conectar Banco'}
                    </button>
                    {getEffectiveDriveUrl() && (
                      <button
                        type="button"
                        onClick={handleDisconnectPreLoginDrive}
                        className="py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-rose-900/70 text-slate-300 text-[11px] font-semibold transition"
                      >
                        Limpar
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 space-y-3">
            <button
              type="button"
              onClick={onNavigateExternalEnroll}
              className="w-full py-2.5 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center justify-between transition whitespace-nowrap shrink-0"
            >
              <span>Pré-Matrícula Externa</span>
              <ExternalLink className="w-3.5 h-3.5 text-indigo-400" />
            </button>
            <p className="text-[11px] text-slate-500">
              CNPJ {schoolInfo.cnpj} • {schoolInfo.phone}
            </p>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
          {loadingStatus ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-semibold text-slate-600">
                Carregando acesso...
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Mode Switcher */}
              {mode !== 'pending_sent' && (
                <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setFeedback(null);
                    }}
                    className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                      mode === 'login'
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Entrar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setFeedback(null);
                    }}
                    className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                      mode === 'register'
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Solicitar Acesso</span>
                  </button>
                </div>
              )}

              {/* Invite Banner if present */}
              {mode === 'register' && authStatus?.invite && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      Convite ativo: {authStatus.invite.label} ({authStatus.invite.code})
                    </p>
                    <p className="text-emerald-800 mt-0.5">
                      Após enviar seus dados, o Administrador autorizará seu primeiro acesso.
                    </p>
                  </div>
                </div>
              )}

              {feedback && mode !== 'pending_sent' && (
                <div
                  className={`p-3.5 rounded-xl border text-xs font-medium space-y-2 ${
                    feedback.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : feedback.type === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {feedback.type === 'warning' ? (
                      <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{feedback.text}</span>
                  </div>
                  {showJumpToFirstAccess && mode !== 'first_access_password' && (
                    <button
                      type="button"
                      onClick={() => {
                        setPassword('');
                        setConfirmPassword('');
                        setFeedback(null);
                        setShowJumpToFirstAccess(false);
                        setMode('first_access_password');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Definir minha senha agora (1º acesso)</span>
                    </button>
                  )}
                </div>
              )}

              {mode === 'login' && (
                <div className="space-y-4">
                  {/* Dica única e limpa de primeiro acesso (some automaticamente assim que o admin concluir o cadastro) */}
                  {defaultAdminActive && (
                    <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <KeyRound className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                        <div className="text-indigo-950 min-w-0">
                          <p className="font-bold">
                            Primeiro acesso:{' '}
                            <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-indigo-200">
                              admin
                            </code>{' '}
                            /{' '}
                            <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-indigo-200">
                              {authStatus?.requiresAdminPasscode ? 'ADMIN_PASSCODE' : 'admin'}
                            </code>
                          </p>
                          <p className="text-[11px] text-indigo-700 mt-0.5">
                            Ao entrar, conecte o banco de dados e conclua seu cadastro.
                          </p>
                        </div>
                      </div>
                      {!authStatus?.requiresAdminPasscode && (
                        <button
                          type="button"
                          onClick={fillDefaultAdmin}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition"
                        >
                          Preencher
                        </button>
                      )}
                    </div>
                  )}

                  {authStatus?.quickLoginAccount && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar
                            name={authStatus.quickLoginAccount.name}
                            role={authStatus.quickLoginAccount.role}
                            avatar={authStatus.quickLoginAccount.avatar}
                            className={`w-10 h-10 rounded-xl shrink-0 ${
                              authStatus.quickLoginAccount.role === 'master'
                                ? ''
                                : 'border border-slate-200'
                            }`}
                            textClassName="text-sm"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {authStatus.quickLoginAccount.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {authStatus.quickLoginAccount.email
                                ? `${authStatus.quickLoginAccount.email} · `
                                : ''}
                              {ROLE_DISPLAY_LABELS[authStatus.quickLoginAccount.role] ||
                                authStatus.quickLoginAccount.role}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleForgetDevice}
                          className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 whitespace-nowrap shrink-0 transition"
                        >
                          Esquecer
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleQuickLogin}
                        className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-sm transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <ArrowRight className="w-4 h-4" />
                        <span>{submitting ? 'Entrando...' : 'Entrar direto'}</span>
                      </button>
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div>
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        Usuário (seu Nome)
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          autoComplete="username"
                          value={loginIdentifier}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
                          placeholder={defaultAdminActive ? 'admin' : 'Digite seu nome completo (ou e-mail)'}
                          className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          Senha
                        </label>
                        {!defaultAdminActive && (
                          <button
                            type="button"
                            onClick={() => {
                              setPassword('');
                              setConfirmPassword('');
                              setFeedback(null);
                              setShowJumpToFirstAccess(false);
                              setMode('first_access_password');
                            }}
                            className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
                          >
                            1º acesso / definir senha
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Digite sua senha"
                          className="w-full pl-9 pr-9 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                          aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rememberDevice}
                        onChange={(e) => setRememberDevice(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span>Manter meu acesso salvo neste navegador</span>
                    </label>

                    <div
                      className={`grid grid-cols-1 ${
                        authStatus?.hasAnyPasskey ? 'sm:grid-cols-2' : ''
                      } gap-2.5`}
                    >
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-sm transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <LogIn className="w-4 h-4" />
                        <span>{submitting ? 'Entrando...' : 'Entrar'}</span>
                      </button>

                      {authStatus?.hasAnyPasskey && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleBiometricLogin}
                          className="w-full py-2.5 px-4 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-semibold rounded-xl text-sm transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <Fingerprint className="w-4 h-4 text-emerald-700" />
                          <span>Biometria</span>
                        </button>
                      )}
                    </div>
                  </form>

                  {onEnterDemo && (
                    <div className="pt-2 space-y-2">
                      <div className="relative flex items-center justify-center">
                        <div className="border-t border-slate-200 w-full" />
                        <span className="bg-white px-2.5 text-[11px] font-medium text-slate-400 uppercase tracking-wider shrink-0">
                          ou
                        </span>
                        <div className="border-t border-slate-200 w-full" />
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={onEnterDemo}
                        className="w-full py-2.5 px-4 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-semibold rounded-xl text-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span>Acessar Dados Demo (sem cadastro)</span>
                      </button>
                      <p className="text-[11px] text-center text-slate-500">
                        Ambiente de demonstração isolado — navegue livremente sem alterar dados reais.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {mode === 'first_access_password' && (
                <form onSubmit={handleFirstAccessPasswordSubmit} className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 flex items-start gap-2.5">
                    <KeyRound className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Definir senha no 1º acesso (ou redefinir)</p>
                      <p className="text-[11px] text-indigo-800 mt-0.5 leading-relaxed">
                        Informe seu <strong>nome cadastrado</strong> e escolha sua senha. Por segurança, ela só será liberada depois que o <strong>Administrador aceitar</strong>.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                      Seu Nome Cadastrado (Usuário)
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="Digite seu nome completo"
                        className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        Nova Senha (mín. 6)
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full pl-9 pr-9 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        Confirmar Senha
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-sm transition flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>{submitting ? 'Enviando...' : 'Enviar senha para aprovação'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setFeedback(null);
                      }}
                      className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition"
                    >
                      Voltar
                    </button>
                  </div>
                </form>
              )}

              {mode === 'register' && (
                <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        Nome Completo (usado para login)
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Seu nome completo"
                          className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        E-mail (Opcional)
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="opcional@email.com"
                          className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        WhatsApp / Telefone
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="(11) 99999-0000"
                          className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        Perfil Solicitado
                      </label>
                      <select
                        value={requestedRole}
                        disabled={roleLockedByInvite}
                        onChange={(e) => setRequestedRole(e.target.value as UserProfile['role'])}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                      >
                        {PUBLIC_ROLE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label} — {opt.desc}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        Criar Senha (mín. 6)
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full pl-9 pr-9 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        Confirmar Senha
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        Código de Convite (Opcional)
                      </label>
                      <input
                        type="text"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                        placeholder="Ex: LU-8A2F1C"
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        Observação (Opcional)
                      </label>
                      <input
                        type="text"
                        value={accessNotes}
                        onChange={(e) => setAccessNotes(e.target.value)}
                        placeholder="Ex: Turma ou cargo"
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-sm transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>
                      {submitting ? 'Enviando...' : 'Solicitar Primeiro Acesso'}
                    </span>
                  </button>
                </form>
              )}

              {mode === 'pending_sent' && (
                <div className="py-6 space-y-4 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto border border-amber-200">
                    <Clock className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-bold text-slate-900">
                      {pendingKind === 'password'
                        ? 'Senha Enviada — Aguardando Aprovação'
                        : 'Cadastro Recebido — Aguardando Aprovação'}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                      {pendingKind === 'password' ? (
                        <>
                          Sua solicitação de senha para <strong>{name || loginIdentifier}</strong> foi enviada. Assim que o{' '}
                          <span className="font-semibold text-amber-700">Administrador aceitar</span>, você poderá entrar usando seu nome e a senha escolhida.
                        </>
                      ) : (
                        <>
                          Sua conta para <strong>{name || email}</strong> foi criada com status{' '}
                          <span className="font-semibold text-amber-700">Pendente</span>. Assim que um Administrador autorizar seu acesso, você poderá entrar com seu nome e senha.
                        </>
                      )}
                    </p>
                  </div>

                  <div className="pt-2 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginIdentifier(name || email || loginIdentifier);
                        setMode('login');
                        setFeedback(null);
                      }}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition whitespace-nowrap shrink-0"
                    >
                      Voltar para Login
                    </button>
                  </div>
                </div>
              )}

              {/* Install Individual Portal Apps Section */}
              <div className="pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowPortalApps((v) => !v)}
                  className="w-full py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-600 flex items-center justify-between gap-2 transition"
                >
                  <span className="flex items-center gap-2">
                    <Smartphone className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Instalar portais como app no celular</span>
                  </span>
                  {showPortalApps ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {showPortalApps && (
                  <div className="mt-3 p-3.5 rounded-xl bg-white border border-slate-200">
                    <PortalAppsInstallerSection
                      schoolInfo={schoolInfo}
                      selectedApp={activePortalApp}
                      compact
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <footer className="text-center text-[11px] text-slate-500 pt-4">
        {schoolInfo.name} • Acesso protegido com criptografia de senha
      </footer>
    </div>
  );
};
