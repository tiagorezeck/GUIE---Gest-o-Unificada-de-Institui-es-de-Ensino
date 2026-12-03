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
} from 'lucide-react';
import { SchoolInfo, UserAccount, UserProfile } from '../../types';
import {
  AuthBootstrapStatus,
  loginWithPassword,
  registerFirstAccess,
  setupInitialAdmin,
} from '../../services/authService';

interface AuthPortalProps {
  schoolInfo: SchoolInfo;
  authStatus: AuthBootstrapStatus | null;
  loadingStatus: boolean;
  initialInviteCode: string;
  initialMode?: 'login' | 'register';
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

export const AuthPortal: React.FC<AuthPortalProps> = ({
  schoolInfo,
  authStatus,
  loadingStatus,
  initialInviteCode,
  initialMode,
  gasLinkedFromUrl,
  onAuthenticated,
  onRefreshStatus,
  onNavigateExternalEnroll,
}) => {
  const needsAdminSetup = Boolean(authStatus && !authStatus.hasAdmin);

  const [mode, setMode] = useState<'login' | 'register' | 'pending_sent'>(() => {
    if (initialInviteCode || initialMode === 'register') return 'register';
    return 'login';
  });

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [requestedRole, setRequestedRole] = useState<UserProfile['role']>('aluno');
  const [accessNotes, setAccessNotes] = useState('');
  const [inviteCode, setInviteCode] = useState(initialInviteCode);

  const [showPassword, setShowPassword] = useState(false);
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
        email,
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
      const res = await loginWithPassword(email, password);
      onAuthenticated({
        user: res.user,
        userAccounts: res.userAccounts,
        inviteLinks: res.inviteLinks,
      });
    } catch (err: any) {
      const isPending = err?.code === 'PENDING_APPROVAL';
      setFeedback({
        type: isPending ? 'warning' : 'error',
        text: err?.message || 'Falha ao autenticar. Verifique suas credenciais.',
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
        email,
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
    <div className="min-h-screen bg-slate-100 flex flex-col justify-between p-4 sm:p-6 lg:p-8 text-slate-800">
      <div className="max-w-5xl w-full mx-auto my-auto grid grid-cols-1 lg:grid-cols-12 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        {/* Left Institutional Column */}
        <div className="lg:col-span-5 bg-slate-900 text-white p-7 sm:p-9 flex flex-col justify-between space-y-8">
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

            <div className="space-y-2.5 pt-2">
              <h2 className="text-2xl font-extrabold tracking-tight leading-snug text-white">
                {needsAdminSetup
                  ? 'Configuração Inicial do Sistema'
                  : 'Portal Unificado de Acesso Escolar'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {needsAdminSetup
                  ? 'Defina o Administrador Geral (Master) para proteger os dados da escola, gerar links de cadastro e aprovar os acessos da equipe, professores e alunos.'
                  : 'Acesse seu portal ou solicite seu primeiro acesso. Por segurança, novos cadastros passam pela autorização do Administrador ou Gestor.'}
              </p>
            </div>

            {/* Connection Status Block */}
            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2 text-xs">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                <Cloud className="w-4 h-4 shrink-0" />
                <span>
                  {authStatus?.driveConnected || gasLinkedFromUrl
                    ? 'Sincronizado com Google Sheets & Drive'
                    : 'Base Local Pronta para Uso'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {authStatus?.driveConnected || gasLinkedFromUrl
                  ? 'Usuários, aprovações, notas, contratos e apostilas são sincronizados automaticamente com a nuvem da escola.'
                  : 'Após entrar como Administrador, você pode conectar o Google Apps Script em Configurações > Banco de Dados.'}
              </p>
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
          ) : needsAdminSetup ? (
            /* FIRST-RUN ADMIN CLAIM FORM */
            <form onSubmit={handleAdminSetupSubmit} className="space-y-4">
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-indigo-50 border border-indigo-200">
                <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                <div className="text-xs text-indigo-950">
                  <p className="font-bold">Criar Administrador Geral (Master)</p>
                  <p className="text-indigo-700 mt-0.5">
                    Este é o primeiro acesso do sistema. Crie a conta principal que irá aprovar novos usuários e gerenciar links.
                  </p>
                </div>
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-xl border text-xs font-medium flex items-start gap-2 ${
                    feedback.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{feedback.text}</span>
                </div>
              )}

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
                    E-mail Institucional
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@suaescola.com.br"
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
                    className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                      mode === 'login'
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Entrar (Login)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setFeedback(null);
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                      mode === 'register'
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Criar Conta (1º Acesso)</span>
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
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                      E-mail Cadastrado
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="seu.email@exemplo.com"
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

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-sm transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{submitting ? 'Autenticando...' : 'Entrar no Sistema'}</span>
                  </button>
                </form>
              )}

              {mode === 'register' && (
                <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        Nome Completo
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
                        E-mail de Acesso
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="voce@email.com"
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
                      Sua conta para <strong>{email}</strong> foi criada com status{' '}
                      <span className="font-semibold text-amber-700">Pendente</span>. Assim que um Administrador ou Gestor autorizar seu primeiro acesso, você poderá entrar com seu e-mail e senha.
                    </p>
                  </div>

                  <div className="pt-2 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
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
            </div>
          )}
        </div>
      </div>

      <footer className="text-center text-[11px] text-slate-500 pt-4">
        {schoolInfo.name} • Acesso protegido com criptografia de senha e aprovação de primeiro acesso
      </footer>
    </div>
  );
};
