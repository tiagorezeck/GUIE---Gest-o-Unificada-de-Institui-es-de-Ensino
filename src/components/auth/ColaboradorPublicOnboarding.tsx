import React, { useState } from 'react';
import {
  School,
  Camera,
  User,
  Mail,
  Phone,
  Briefcase,
  CreditCard,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  Clock,
  AlertTriangle,
  PenTool,
  ArrowLeft,
  ShieldCheck,
  FileText,
} from 'lucide-react';
import { Colaborador, SchoolInfo, UserProfile } from '../../types';
import { AuthBootstrapStatus, registerFullColaborador } from '../../services/authService';
import {
  maskCPF,
  maskPhone,
  maskRG,
  normalizeEmail,
  STANDARD_PLACEHOLDERS,
} from '../../utils/masks';
import {
  compressSquareAvatarFile,
  defaultDepartmentForRole,
  defaultJobTitleForRole,
} from '../../utils/passwordHelper';
import { DigitalSignaturePad } from '../shared/DigitalSignaturePad';
import { UserAvatar, ROLE_DISPLAY_LABELS } from '../shared/UserAvatar';

interface ColaboradorPublicOnboardingProps {
  schoolInfo: SchoolInfo;
  invite: NonNullable<AuthBootstrapStatus['invite']>;
  onBackToLogin: (prefillName?: string) => void;
}

const STAFF_ROLE_OPTIONS: { value: UserProfile['role']; label: string }[] = [
  { value: 'professor', label: 'Professor(a)' },
  { value: 'instrutor', label: 'Instrutor(a)' },
  { value: 'secretaria', label: 'Secretaria Escolar' },
  { value: 'comercial', label: 'Comercial / CRM' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'limpeza', label: 'Limpeza / Serviços Gerais' },
  { value: 'freelancer', label: 'Freelancer' },
];

const DEPARTMENTS: Colaborador['department'][] = [
  'Pedagógico',
  'Secretaria',
  'Comercial',
  'Marketing',
  'Financeiro',
  'Direção',
  'Operacional & Manutenção',
  'Geral',
];

const CONTRACT_TYPES: Colaborador['contractType'][] = [
  'CLT',
  'PJ',
  'Horista',
  'Freelancer',
  'Estágio',
];

export const ColaboradorPublicOnboarding: React.FC<ColaboradorPublicOnboardingProps> = ({
  schoolInfo,
  invite,
  onBackToLogin,
}) => {
  const initialRole: UserProfile['role'] =
    invite.defaultRole === 'master' ? 'secretaria' : invite.defaultRole;

  const [avatar, setAvatar] = useState('');
  const [name, setName] = useState('');
  const [cpf, setCpf] = useState('');
  const [rg, setRg] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  const [requestedRole, setRequestedRole] = useState<UserProfile['role']>(initialRole);
  const [secondaryRoles, setSecondaryRoles] = useState<UserProfile['role'][]>([]);
  const [jobTitle, setJobTitle] = useState(
    invite.defaultJobTitle || defaultJobTitleForRole(initialRole)
  );
  const [department, setDepartment] = useState<Colaborador['department']>(
    invite.defaultDepartment || defaultDepartmentForRole(initialRole)
  );
  const [contractType, setContractType] = useState<Colaborador['contractType']>(
    initialRole === 'socio'
      ? 'PJ'
      : initialRole === 'freelancer'
      ? 'Freelancer'
      : initialRole === 'professor'
      ? 'Horista'
      : 'CLT'
  );

  const [pixKey, setPixKey] = useState('');
  const [bankInfo, setBankInfo] = useState('');
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [showSignPad, setShowSignPad] = useState(false);
  const [notes, setNotes] = useState('');

  const [deferPasswordToAdmin, setDeferPasswordToAdmin] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const roleLocked = invite.allowRoleSelection === false;
  const availableRoles =
    initialRole === 'socio'
      ? [{ value: 'socio' as const, label: 'Sócio(a)' }, ...STAFF_ROLE_OPTIONS]
      : initialRole === 'diretor'
      ? [{ value: 'diretor' as const, label: 'Diretor(a)' }, ...STAFF_ROLE_OPTIONS]
      : STAFF_ROLE_OPTIONS;

  const toggleSecondaryRole = (r: UserProfile['role']) => {
    setSecondaryRoles((prev) =>
      prev.includes(r) ? prev.filter((item) => item !== r) : [...prev, r]
    );
  };

  const handleRoleChange = (nextRole: UserProfile['role']) => {
    setRequestedRole(nextRole);
    setSecondaryRoles((prev) => prev.filter((item) => item !== nextRole));
    if (!invite.defaultJobTitle) {
      setJobTitle(defaultJobTitleForRole(nextRole));
    }
    if (!invite.defaultDepartment) {
      setDepartment(defaultDepartmentForRole(nextRole));
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressSquareAvatarFile(file, 256);
      setAvatar(compressed);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Não foi possível carregar a foto.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Informe seu nome completo.');
      return;
    }
    if (cpf.replace(/\D/g, '').length !== 11) {
      setError('Informe um CPF válido com 11 dígitos.');
      return;
    }
    if (!phone.trim()) {
      setError('Informe seu WhatsApp ou telefone de contato.');
      return;
    }
    if (!deferPasswordToAdmin) {
      if (password.length < 6) {
        setError('A senha deve ter no mínimo 6 caracteres (ou marque para o Administrador definir depois).');
        return;
      }
      if (password !== confirmPassword) {
        setError('As senhas digitadas não conferem.');
        return;
      }
      const lowered = password.trim().toLowerCase();
      if (lowered === 'admin' || lowered === '123456' || lowered === '12345678') {
        setError('Por segurança, escolha uma senha diferente da senha padrão.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await registerFullColaborador({
        inviteCode: invite.code,
        name: name.trim(),
        email: email.trim() || undefined,
        phone: phone.trim(),
        cpf: cpf.trim(),
        rg: rg.trim() || undefined,
        birthDate: birthDate || undefined,
        requestedRole,
        secondaryRoles: secondaryRoles.length > 0 ? secondaryRoles : undefined,
        jobTitle: jobTitle.trim() || defaultJobTitleForRole(requestedRole),
        department,
        contractType,
        pixKey: pixKey.trim() || undefined,
        bankInfo: bankInfo.trim() || undefined,
        avatar: avatar || undefined,
        signatureDataUrl: signatureDataUrl || undefined,
        notes: notes.trim() || undefined,
        password: deferPasswordToAdmin ? undefined : password,
        deferPasswordToAdmin,
      });
      setSentMessage(res.message);
      setPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setError(err?.message || 'Erro ao enviar ficha de cadastro.');
    } finally {
      setSubmitting(false);
    }
  };

  if (sentMessage) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 text-slate-800">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-xl p-6 sm:p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center mx-auto">
            <Clock className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-extrabold text-slate-900">
              Ficha Enviada para Aprovação!
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{sentMessage}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-left space-y-1">
            <p className="font-bold text-slate-800">Resumo do seu acesso:</p>
            <p className="text-slate-600">
              Usuário de login: <strong className="text-slate-900">{name}</strong>
            </p>
            <p className="text-slate-600">
              Cargo / Perfil:{' '}
              <strong className="text-indigo-700">
                {jobTitle || ROLE_DISPLAY_LABELS[requestedRole]}
              </strong>
            </p>
            <p className="text-slate-600">
              Senha:{' '}
              <strong>
                {deferPasswordToAdmin
                  ? 'Será definida pelo Administrador'
                  : 'Definida por você (aguardando aceite do Administrador)'}
              </strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onBackToLogin(name)}
            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-sm font-bold transition"
          >
            Ir para a Tela de Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 py-6 px-3 sm:px-6 text-slate-800">
      <div className="max-w-3xl mx-auto space-y-4">
        {/* Header Bar */}
        <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {schoolInfo.logoUrl ? (
              <img
                src={schoolInfo.logoUrl}
                alt={schoolInfo.name}
                className="w-12 h-12 rounded-xl object-cover border border-slate-700 bg-white shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0">
                <School className="w-6 h-6 text-white" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                Cadastro Completo de Colaborador
              </p>
              <h1 className="text-lg sm:text-xl font-extrabold text-white leading-tight truncate">
                {schoolInfo.name || 'Sistema Escolar'}
              </h1>
              <p className="text-xs text-slate-400 truncate">
                Convite: {invite.label} ({invite.code})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onBackToLogin()}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-100 border border-white/15 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Já tenho conta</span>
          </button>
        </div>

        {/* Notice */}
        <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Preencha seus dados abaixo para montar sua ficha de colaborador e criar seu acesso.{' '}
            <strong>Seu nome completo será seu usuário de login.</strong> Por segurança, o cadastro só é liberado após revisão e aceite do Administrador.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 1. Foto & Dados Pessoais */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-2xs">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <User className="w-4 h-4 text-indigo-600" />
              <h2 className="font-bold text-sm text-slate-900">1. Foto e Dados Pessoais</h2>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-4">
              <UserAvatar
                name={name || 'Colaborador'}
                role={requestedRole}
                avatar={avatar}
                className="w-16 h-16 rounded-2xl border border-slate-200 shrink-0"
                textClassName="text-lg"
              />
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-bold text-slate-800">Foto de Perfil (opcional)</p>
                <p className="text-[11px] text-slate-500">
                  Aparecerá na sua ficha de equipe e no portal de acesso.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer px-3 py-1.5 bg-white hover:bg-indigo-50 border border-slate-300 hover:border-indigo-300 text-slate-700 hover:text-indigo-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition">
                    <Camera className="w-3.5 h-3.5" />
                    <span>{avatar ? 'Trocar foto' : 'Enviar foto'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handleAvatarChange}
                    />
                  </label>
                  {avatar && (
                    <button
                      type="button"
                      onClick={() => setAvatar('')}
                      className="px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg"
                    >
                      Remover
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Nome Completo *{' '}
                  <span className="font-normal text-indigo-700">(será seu usuário de login)</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Maria Clara Oliveira"
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">CPF *</label>
                <input
                  type="text"
                  required
                  value={cpf}
                  onChange={(e) => setCpf(maskCPF(e.target.value))}
                  placeholder="000.000.000-00"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">RG (opcional)</label>
                <input
                  type="text"
                  value={rg}
                  onChange={(e) => setRg(maskRG(e.target.value))}
                  placeholder={STANDARD_PLACEHOLDERS.rg}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Data de Nascimento</label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Contato / WhatsApp *</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(maskPhone(e.target.value))}
                    placeholder={STANDARD_PLACEHOLDERS.phone}
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">E-mail (opcional)</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(normalizeEmail(e.target.value))}
                    placeholder={STANDARD_PLACEHOLDERS.email}
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2. Cargo e Atuação */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-2xs">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Briefcase className="w-4 h-4 text-indigo-600" />
              <h2 className="font-bold text-sm text-slate-900">2. Cargo e Atuação</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Perfil de Acesso</label>
                <select
                  value={requestedRole}
                  disabled={roleLocked}
                  onChange={(e) => handleRoleChange(e.target.value as UserProfile['role'])}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {availableRoles.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Cargo / Função Principal</label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Ex: Professor de Inglês, Recepcionista..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Também atua em outras funções? <span className="font-normal text-slate-400">(opcional — acúmulo de funções)</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {STAFF_ROLE_OPTIONS.filter((opt) => opt.value !== requestedRole).map((opt) => {
                    const selected = secondaryRoles.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => toggleSecondaryRole(opt.value)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                          selected
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        {selected ? '✓ ' : '+ '}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Departamento</label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value as Colaborador['department'])}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Regime de Contratação</label>
                <select
                  value={contractType}
                  onChange={(e) => setContractType(e.target.value as Colaborador['contractType'])}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {CONTRACT_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 3. Dados Bancários & PIX (Opcional) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-2xs">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <CreditCard className="w-4 h-4 text-emerald-600" />
              <h2 className="font-bold text-sm text-slate-900">
                3. Dados para Pagamento <span className="font-normal text-slate-400">(opcional)</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Chave PIX</label>
                <input
                  type="text"
                  value={pixKey}
                  onChange={(e) => setPixKey(e.target.value)}
                  placeholder="CPF, celular, e-mail ou chave aleatória"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Dados Bancários</label>
                <input
                  type="text"
                  value={bankInfo}
                  onChange={(e) => setBankInfo(e.target.value)}
                  placeholder="Banco, Agência e Conta"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* 4. Assinatura Digital & Observações (Opcional) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <PenTool className="w-4 h-4 text-indigo-600" />
                <h2 className="font-bold text-sm text-slate-900">
                  4. Assinatura Digital e Observações{' '}
                  <span className="font-normal text-slate-400">(opcional)</span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSignPad((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition whitespace-nowrap"
              >
                {signatureDataUrl ? 'Alterar assinatura' : showSignPad ? 'Fechar' : 'Assinar agora'}
              </button>
            </div>

            {signatureDataUrl && !showSignPad && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
                <img
                  src={signatureDataUrl}
                  alt="Assinatura cadastrada"
                  className="h-12 object-contain"
                />
                <button
                  type="button"
                  onClick={() => setSignatureDataUrl('')}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  Remover
                </button>
              </div>
            )}

            {showSignPad && (
              <DigitalSignaturePad
                compact
                signeeName={name || 'Colaborador'}
                title="Desenhe sua assinatura"
                confirmLabel="Confirmar assinatura"
                onCancel={() => setShowSignPad(false)}
                onConfirm={(url) => {
                  setSignatureDataUrl(url);
                  setShowSignPad(false);
                }}
              />
            )}

            <div className="text-xs">
              <label className="font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>Observações / Disponibilidade de horários</span>
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: Disponível manhã e tarde, disciplinas que leciona..."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* 5. Senha de Acesso */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-2xs">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Lock className="w-4 h-4 text-indigo-600" />
              <h2 className="font-bold text-sm text-slate-900">5. Senha de Acesso ao Sistema</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => setDeferPasswordToAdmin(false)}
                className={`p-3 rounded-xl border text-left transition ${
                  !deferPasswordToAdmin
                    ? 'bg-indigo-50 border-indigo-400 text-indigo-950'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <p className="font-bold">Definir minha senha agora</p>
                <p className="text-[11px] opacity-80 mt-0.5">
                  O Administrador aprovará sua senha junto com a ficha.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setDeferPasswordToAdmin(true)}
                className={`p-3 rounded-xl border text-left transition ${
                  deferPasswordToAdmin
                    ? 'bg-indigo-50 border-indigo-400 text-indigo-950'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <p className="font-bold">Deixar o Admin definir depois</p>
                <p className="text-[11px] opacity-80 mt-0.5">
                  Envie só sua ficha e receba a senha do Administrador.
                </p>
              </button>
            </div>

            {!deferPasswordToAdmin && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Criar Senha (mín. 6 caracteres) *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required={!deferPasswordToAdmin}
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-9 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Confirmar Senha *</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required={!deferPasswordToAdmin}
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500">
              Seus dados são enviados com segurança e ficam disponíveis somente para a gestão da escola.
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold shadow-md flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50 transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Enviando ficha...' : 'Enviar Cadastro Completo'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
