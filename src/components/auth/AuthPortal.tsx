import React, { useState, useEffect } from 'react';
import {
  School,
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
  ShieldCheck,
  Cloud,
  ExternalLink,
  ArrowRight,
  KeyRound,
  Fingerprint,
  Smartphone,
  ChevronDown,
  ChevronUp,
  Zap,
  Database,
  Code2,
} from 'lucide-react';
import { SchoolInfo, UserAccount, UserProfile } from '../../types';
import {
  AuthBootstrapStatus,
  devQuickEnter,
  forgetTrustedDevice,
  loginWithBiometrics,
  loginWithPassword,
  quickLoginDevice,
  registerFirstAccess,
  setupInitialAdmin,
} from '../../services/authService';
import { PortalAppKey, getPortalAppMeta } from '../../utils/portalApps';
import { PortalAppsInstallerSection } from '../pwa/PortalAppsInstallerSection';
import { getEffectiveDriveUrl } from '../../services/driveDatabase';
import { DatabaseInstallerModal } from './DatabaseInstallerModal';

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
    userAccounts?: UserAccount[];
    inviteLinks?: any[];
  }) => void;
  onRefreshStatus: (inviteCode?: string) => Promise<void>;
  onNavigateExternalEnroll: () => void;
}

const PUBLIC_ROLE_OPTIONS: { value: UserProfile['role']; label: string; desc: string }[] = [
  { value: 'aluno', label: 'Aluno(a)', desc: 'Boletim, apostilas, exercícios e boletos' },
  { value: 'familia', label: 'Família / Responsável', desc: 'Acompanhamento dos filhos e financeiro' },
  { value: 'professor', label: 'Professor(a)', desc: 'Diário de classe, notas, chamadas e materiais' },
  { value: 'secretaria', label: 'Secretaria Escolar', desc: 'Matrículas, turmas, contratos e documentos' },
  { value: 'comercial', label: 'Comercial / CRM', desc: 'Funil de matrículas, leads e atendimentos' },
  { value: 'marketing', label: 'Marketing', desc: 'Campanhas, captação e disparos' },
];

const DEV_ROLE_OPTIONS: { value: UserProfile['role']; label: string }[] = [
  { value: 'master', label: 'Administrador Geral (Master)' },
  { value: 'secretaria', label: 'Secretaria Escolar' },
  { value: 'comercial', label: 'Comercial / CRM' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'professor', label: 'Professor(a)' },
  { value: 'aluno', label: 'Aluno(a)' },
  { value: 'familia', label: 'Família / Responsável' },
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
}) => {
  const needsAdminSetup = Boolean(authStatus && !authStatus.hasAdmin);
  const portalMeta = getPortalAppMeta(activePortalApp);

  const [mode, setMode] = useState<'login' | 'register' | 'pending_sent'>(() => {
    if (initialInviteCode || initialMode === 'register') return 'register';
    return 'login';
  });
  const [registerKind, setRegisterKind] = useState<'admin' | 'member'>(() =>
    initialInviteCode ? 'member' : 'admin'
  );
  const [devRole, setDevRole] = useState<UserProfile['role']>(() => {
    if (activePortalApp === 'aluno') return 'aluno';
    if (activePortalApp === 'familia') return 'familia';
    if (activePortalApp === 'professor') return 'professor';
    if (activePortalApp === 'comercial') return 'comercial';
    if (activePortalApp === 'marketing') return 'marketing';
    return 'master';
  });

  // Form states
  const [name, setName] = useState('');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passcode, setPasscode] = useState('');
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
  const [showDbInstaller, setShowDbInstaller] = useState(false);
  const [localDriveUrl, setLocalDriveUrl] = useState<string>(() => getEffectiveDriveUrl());

  const isDatabaseInstalled = Boolean(
    authStatus?.driveConnected || gasLinkedFromUrl || localDriveUrl
  );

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
      setRegisterKind('member');
    }
  }, [initialInviteCode]);

  useEffect(() => {
    if (!needsAdminSetup) {
      setRegisterKind('member');
    }
  }, [needsAdminSetup]);

  useEffect(() => {
    if (authStatus?.invite?.defaultRole) {
      setRequestedRole(authStatus.invite.defaultRole);
    }
  }, [authStatus?.invite?.defaultRole]);

  const roleLockedByInvite = Boolean(
    authStatus?.invite && authStatus.invite.allowRoleSelection === false
  );

  const handleAdminSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (password.length < 8) {
      setFeedback({
        type: 'error',
        text: 'A senha do Administrador Geral deve ter no mínimo 8 caracteres.',
      });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({ type: 'error', text: 'As senhas informadas não conferem.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await setupInitialAdmin({
        name,
        email: email.trim() || undefined,
        phone,
        password,
        passcode: passcode || undefined,
      });
      onAuthenticated({
        user: res.user,
        userAccounts: res.userAccounts,
        inviteLinks: res.inviteLinks,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Não foi possível criar o Administrador Geral.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await loginWithPassword(loginIdentifier, password, rememberDevice);
      onAuthenticated({
        user: res.user,
        userAccounts: res.userAccounts,
        inviteLinks: res.inviteLinks,
      });
    } catch (err: any) {
      const isPending = err?.code === 'PENDING_APPROVAL';
      setFeedback({
        type: isPending ? 'warning' : 'error',
        text: err?.message || 'Falha ao autenticar. Verifique nome/e-mail e senha.',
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

  const handleDevQuickEnter = async () => {
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await devQuickEnter(devRole);
      onAuthenticated({
        user: res.user,
        userAccounts: res.userAccounts,
        inviteLinks: res.inviteLinks,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Não foi possível realizar o acesso direto de desenvolvimento.',
      });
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
      setFeedback({
        type: 'success',
        text: res.message,
      });
      setPassword('');
      setConfirmPassword('');
      setMode('pending_sent');
      await onRefreshStatus(inviteCode);
    } catch (err: any) {
      setFeedback({
        type: err?.code === 'PENDING_APPROVAL' ? 'warning' : 'error',
        text: err?.message || 'Erro ao enviar solicitação de cadastro.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-between p-3 sm:p-6 lg:p-8 text-slate-800">
      <div className="max-w-5xl w-full mx-auto my-auto grid grid-cols-1 lg:grid-cols-12 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        {/* Left Institutional Column */}
        <div className="lg:col-span-5 bg-slate-900 text-white p-6 sm:p-9 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              {schoolInfo.logoUrl ? (
                <img
                  src={schoolInfo.logoUrl}
                  alt={schoolInfo.name}
                  className="w-12 h-12 rounded-xl object-cover border border-slate-700 bg-white"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0">
                  <School className="w-6 h-6 text-white" />
                </div>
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

            <div className="space-y-2.5 pt-1">
              <h2 className="text-2xl font-extrabold tracking-tight leading-snug text-white">
                {needsAdminSetup && !authStatus?.allowDevQuickLogin
                  ? 'Configuração Inicial do Sistema'
                  : activePortalApp !== 'sistema'
                  ? portalMeta.title
                  : 'Portal Unificado de Acesso Escolar'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {needsAdminSetup && !authStatus?.allowDevQuickLogin
                  ? 'Defina o Administrador Geral (Master) na aba Cadastrar para proteger os dados da escola, ou entre com uma conta já existente.'
                  : activePortalApp !== 'sistema'
                  ? `${portalMeta.description} Entre com seu nome e senha ou use sua biometria cadastrada.`
                  : 'Entre com seu nome e senha, use o acesso direto em desenvolvimento ou cadastre uma nova conta.'}
              </p>
            </div>

            {/* Connection Status / Database Installer Block */}
            <div
              className={`p-3.5 rounded-xl border space-y-2.5 text-xs ${
                isDatabaseInstalled
                  ? 'bg-slate-950/70 border-slate-800'
                  : 'bg-amber-500/10 border-amber-400/35'
              }`}
            >
              <div
                className={`flex items-center gap-2 font-semibold ${
                  isDatabaseInstalled ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {isDatabaseInstalled ? (
                  <Cloud className="w-4 h-4 shrink-0" />
                ) : (
                  <Database className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {isDatabaseInstalled
                    ? 'Sincronizado com Google Sheets & Drive'
                    : 'Banco de Dados Não Instalado'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                {isDatabaseInstalled
                  ? 'Usuários, aprovações, notas, contratos e apostilas são sincronizados automaticamente com a nuvem da escola.'
                  : 'Conecte sua conta Google com o Apps Script para criar automaticamente a planilha, as pastas no Drive e sincronizar vários dispositivos.'}
              </p>
              {!isDatabaseInstalled && (
                <div className="pt-1 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDbInstaller(true)}
                    className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <Code2 className="w-4 h-4" />
                    <span>Instalar Sistema & Ver Código</span>
                  </button>
                  <a
                    href="https://script.new"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-1.5 px-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
                    <span>Abrir Google Apps Script (script.new)</span>
                  </a>
                </div>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 space-y-3">
            <button
              type="button"
              onClick={onNavigateExternalEnroll}
              className="w-full py-2.5 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center justify-between transition whitespace-nowrap shrink-0"
            >
              <span>Formulário de Pré-Matrícula Externa</span>
              <ExternalLink className="w-3.5 h-3.5 text-indigo-400" />
            </button>
            <p className="text-[11px] text-slate-500">
              CNPJ {schoolInfo.cnpj} • {schoolInfo.phone}
            </p>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
          {loadingStatus ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-semibold text-slate-600">
                Verificando servidor de acesso e banco de dados...
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Banner rápido de instalação quando o banco de dados ainda não está conectado */}
              {!isDatabaseInstalled && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                      <Database className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-amber-950">
                        Primeira instalação? Conecte o banco de dados
                      </p>
                      <p className="text-[11px] text-amber-800 leading-snug mt-0.5">
                        Abra o código do Google Apps Script, publique no seu Google Drive e cole o link <code className="font-mono">/exec</code>.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowDbInstaller(true)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition whitespace-nowrap"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      <span>Instalar agora</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Mode Switcher: Entrar / Cadastrar sempre visíveis */}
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
                    <span>Cadastrar</span>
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
                      Após enviar seus dados, o Administrador/Gestor autorizará seu primeiro acesso para liberar a entrada no sistema.
                    </p>
                  </div>
                </div>
              )}

              {feedback && mode !== 'pending_sent' && (
                <div
                  className={`p-3.5 rounded-xl border text-xs font-medium flex items-start gap-2 ${
                    feedback.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : feedback.type === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  {feedback.type === 'warning' ? (
                    <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              {mode === 'login' && (
                <div className="space-y-5">
                  {/* Acesso Direto para Desenvolvimento (sem ficar travando em cadastro) */}
                  {authStatus?.allowDevQuickLogin && (
                    <div className="p-4 rounded-xl bg-indigo-50/90 border border-indigo-200 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                            <Zap className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-indigo-950">
                              Entrar Direto (Desenvolvimento)
                            </p>
                            <p className="text-[11px] text-indigo-700 leading-snug">
                              Entre com 1 clique sem precisar preencher cadastro ou senha enquanto desenvolve.
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          value={devRole}
                          onChange={(e) => setDevRole(e.target.value as UserProfile['role'])}
                          aria-label="Perfil de acesso direto"
                          className="flex-1 px-3 py-2 border border-indigo-200 rounded-xl text-xs font-semibold bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          {DEV_ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleDevQuickEnter}
                          className="py-2 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>{submitting ? 'Entrando...' : 'Entrar Direto'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {needsAdminSetup && !authStatus?.allowDevQuickLogin && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3 text-xs text-amber-950">
                      <div className="flex items-start gap-2">
                        <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <span>Nenhum Administrador cadastrado ainda.</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRegisterKind('admin');
                          setMode('register');
                          setFeedback(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold whitespace-nowrap shrink-0 transition"
                      >
                        Criar 1º Admin
                      </button>
                    </div>
                  )}

                  {authStatus?.quickLoginAccount && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={authStatus.quickLoginAccount.avatar}
                            alt={authStatus.quickLoginAccount.name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {authStatus.quickLoginAccount.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {authStatus.quickLoginAccount.email
                                ? `${authStatus.quickLoginAccount.email} · `
                                : ''}
                              {authStatus.quickLoginAccount.role}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleForgetDevice}
                          className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 whitespace-nowrap shrink-0 transition"
                        >
                          Esquecer aparelho
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleQuickLogin}
                        className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-sm transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <ArrowRight className="w-4 h-4" />
                        <span>
                          {submitting ? 'Entrando...' : 'Entrar direto no meu cadastro'}
                        </span>
                      </button>
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div>
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        Nome Cadastrado (ou E-mail)
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          autoComplete="username"
                          value={loginIdentifier}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
                          placeholder="Ex: Maria Oliveira (ou seu e-mail)"
                          className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        Senha
                      </label>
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
                      <span>Manter meu acesso salvo neste navegador para entrar direto depois</span>
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-sm transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <LogIn className="w-4 h-4" />
                        <span>{submitting ? 'Autenticando...' : 'Entrar com Senha'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleBiometricLogin}
                        className="w-full py-2.5 px-4 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-semibold rounded-xl text-sm transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <Fingerprint className="w-4 h-4 text-emerald-700" />
                        <span>Entrar com Biometria</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {mode === 'register' && (
                <div className="space-y-4">
                  {needsAdminSetup && !inviteCode && (
                    <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
                      <button
                        type="button"
                        onClick={() => {
                          setRegisterKind('admin');
                          setFeedback(null);
                        }}
                        className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                          registerKind === 'admin'
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        1º Administrador (Master)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRegisterKind('member');
                          setFeedback(null);
                        }}
                        className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                          registerKind === 'member'
                            ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Solicitar Acesso (Equipe/Aluno)
                      </button>
                    </div>
                  )}

                  {needsAdminSetup && registerKind === 'admin' && !inviteCode ? (
                    <form onSubmit={handleAdminSetupSubmit} className="space-y-4">
                      <div className="flex items-start gap-3 p-3.5 rounded-xl bg-indigo-50 border border-indigo-200">
                        <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                        <div className="text-xs text-indigo-950">
                          <p className="font-bold">Criar Administrador Geral (Master)</p>
                          <p className="text-indigo-700 mt-0.5">
                            Crie a conta principal que irá aprovar novos usuários e gerenciar links de convite.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="sm:col-span-2">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                            Nome do Diretor / Administrador
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="text"
                              required
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              placeholder="Ex: Roberto Fernandes"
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
                              placeholder="opcional@escola.com.br"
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

                        <div>
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                            Senha (mín. 8 caracteres)
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type={showPassword ? 'text' : 'password'}
                              required
                              minLength={8}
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
                              minLength={8}
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="••••••••"
                              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>
                        </div>

                        {authStatus?.requiresAdminPasscode && (
                          <div className="sm:col-span-2">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                              Código de Autorização do Servidor (ADMIN_PASSCODE)
                            </label>
                            <div className="relative">
                              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                              <input
                                type="password"
                                required
                                value={passcode}
                                onChange={(e) => setPasscode(e.target.value)}
                                placeholder="Informe o código definido no servidor"
                                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-sm transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <span>{submitting ? 'Configurando...' : 'Criar Administrador & Entrar'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </form>
                  ) : (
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
                            Tipo de Perfil Solicitado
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
                            Observação para o Gestor
                          </label>
                          <input
                            type="text"
                            value={accessNotes}
                            onChange={(e) => setAccessNotes(e.target.value)}
                            placeholder="Ex: Turma Inglês B1 / Professor"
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
                          {submitting
                            ? 'Enviando solicitação...'
                            : 'Solicitar Primeiro Acesso (Aguardar Aprovação)'}
                        </span>
                      </button>
                    </form>
                  )}
                </div>
              )}

              {mode === 'pending_sent' && (
                <div className="py-6 space-y-4 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto border border-amber-200">
                    <Clock className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-bold text-slate-900">
                      Cadastro Recebido — Aguardando Aprovação
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                      Sua conta para <strong>{name || email}</strong> foi criada com status{' '}
                      <span className="font-semibold text-amber-700">Pendente</span>. Assim que um Administrador ou Gestor autorizar seu primeiro acesso, você poderá entrar com seu nome e senha.
                    </p>
                  </div>

                  <div className="pt-2 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginIdentifier(name || email);
                        setMode('login');
                        setFeedback(null);
                      }}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition whitespace-nowrap shrink-0"
                    >
                      Ir para Tela de Login
                    </button>
                  </div>
                </div>
              )}

              {/* Install Individual Portal Apps Section on Auth Screen */}
              <div className="pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowPortalApps((v) => !v)}
                  className="w-full py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-between gap-2 transition"
                >
                  <span className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-indigo-600" />
                    <span>Instalar Portais como Apps Individuais (Ponto, Aluno, Responsável...)</span>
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
        {schoolInfo.name} • Acesso protegido com criptografia de senha e aprovação de primeiro acesso
      </footer>

      <DatabaseInstallerModal
        open={showDbInstaller}
        requiresAdminPasscode={Boolean(authStatus?.requiresAdminPasscode)}
        onClose={() => setShowDbInstaller(false)}
        onInstalled={async () => {
          setLocalDriveUrl(getEffectiveDriveUrl());
          await onRefreshStatus(inviteCode);
        }}
      />
    </div>
  );
};
