import React, { useState } from 'react';
import {
  KeyRound,
  Eye,
  EyeOff,
  Sparkles,
  Copy,
  Check,
  MessageSquare,
  XCircle,
  RefreshCw,
  Clock,
  CheckCircle2,
  User,
} from 'lucide-react';
import { UserAccount, UserProfile } from '../../types';
import { createManagedUser, setManagedUserPassword } from '../../services/authService';
import {
  buildCredentialsWhatsappMessage,
  generateStrongPassword,
} from '../../utils/passwordHelper';

export interface PasswordModalTarget {
  existingAccount?: UserAccount;
  // Used when creating a brand new login account for a collaborator without one
  name: string;
  email?: string;
  phone?: string;
  role: UserProfile['role'];
  avatar?: string;
  colaboradorId?: string;
}

interface UserPasswordModalProps {
  target: PasswordModalTarget;
  schoolName: string;
  isSelf?: boolean;
  onClose: () => void;
  onSaved: (payload: {
    user: UserAccount;
    userAccounts: UserAccount[];
    message: string;
  }) => void;
}

export const UserPasswordModal: React.FC<UserPasswordModalProps> = ({
  target,
  schoolName,
  isSelf = false,
  onClose,
  onSaved,
}) => {
  const acc = target.existingAccount;
  const canAllowFirstAccess = !isSelf && target.role !== 'master';

  const [tab, setTab] = useState<'set_now' | 'first_access'>('set_now');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [savedSummary, setSavedSummary] = useState<{
    mode: 'with_password' | 'first_access';
    password?: string;
    userName: string;
    message: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleGenerate = () => {
    const generated = generateStrongPassword(10);
    setPassword(generated);
    setConfirmPassword(generated);
    setShowPassword(true);
    setError(null);
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (tab === 'set_now') {
      if (password.length < 6 || password.length > 128) {
        setError('A senha deve ter entre 6 e 128 caracteres.');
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

    setSaving(true);
    try {
      if (acc) {
        const res = await setManagedUserPassword({
          userId: acc.id,
          mode: tab === 'first_access' ? 'reset_first_access' : 'set',
          ...(tab === 'set_now' ? { password, activateIfPending: true } : {}),
        });
        onSaved({ user: res.user, userAccounts: res.userAccounts, message: res.message });
        setSavedSummary({
          mode: tab === 'first_access' ? 'first_access' : 'with_password',
          password: tab === 'set_now' ? password : undefined,
          userName: res.user.name,
          message: res.message,
        });
      } else {
        const res = await createManagedUser({
          name: target.name.trim(),
          email: target.email?.trim() || '',
          phone: target.phone?.trim() || '',
          role: target.role,
          avatar: target.role === 'master' ? undefined : target.avatar,
          colaboradorId: target.colaboradorId,
          passwordMode: tab === 'first_access' ? 'first_access' : 'define_now',
          ...(tab === 'set_now' ? { password } : {}),
        });
        onSaved({ user: res.user, userAccounts: res.userAccounts, message: res.message });
        setSavedSummary({
          mode: tab === 'first_access' ? 'first_access' : 'with_password',
          password: tab === 'set_now' ? password : undefined,
          userName: res.user.name,
          message: res.message,
        });
      }
    } catch (err: any) {
      setError(err?.message || 'Erro ao salvar senha do usuário.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-md w-full max-h-[calc(100dvh-1.5rem)] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Pinned Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-slate-900 truncate">
                {acc
                  ? acc.hasPassword
                    ? 'Redefinir Senha de Acesso'
                    : 'Definir Senha de Acesso'
                  : 'Criar Login & Senha'}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                Login pelo nome do usuário
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg shrink-0"
          >
            <XCircle className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto subtle-scrollbar p-5 space-y-4 text-xs">
          {/* Login identity highlight */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <User className="w-4 h-4 text-indigo-600 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Usuário (Nome de Login)
                </p>
                <p className="font-bold text-sm text-slate-900 truncate">{target.name}</p>
              </div>
            </div>
            {acc && (
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                  acc.passwordPendingApproval
                    ? 'bg-amber-100 text-amber-800'
                    : acc.hasPassword
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {acc.passwordPendingApproval
                  ? 'Senha pendente'
                  : acc.hasPassword
                  ? 'Com senha'
                  : 'Sem senha'}
              </span>
            )}
          </div>

          {savedSummary ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-2">
                <div className="flex items-center gap-2 font-bold text-sm text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {savedSummary.mode === 'first_access'
                      ? 'Liberado para 1º Acesso!'
                      : 'Senha Salva com Sucesso!'}
                  </span>
                </div>
                <p className="text-xs text-emerald-900 leading-relaxed">{savedSummary.message}</p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 font-mono text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Usuário:</span>
                  <span className="font-bold text-slate-900">{savedSummary.userName}</span>
                </div>
                {savedSummary.password ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Senha:</span>
                    <span className="font-bold text-indigo-700">{savedSummary.password}</span>
                  </div>
                ) : (
                  <p className="text-[11px] font-sans text-amber-700 pt-1">
                    O usuário deve clicar em <strong>&quot;1º acesso / definir senha&quot;</strong> na tela de login usando o nome acima. A senha só entra em vigor após você aprovar.
                  </p>
                )}
              </div>

              {savedSummary.password && (
                <p className="text-[11px] text-slate-500">
                  Por segurança, a senha é armazenada criptografada e não poderá ser visualizada novamente depois de fechar esta janela.
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {savedSummary.password && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        `Usuário: ${savedSummary.userName}\nSenha: ${savedSummary.password}`,
                        'raw'
                      )
                    }
                    className="py-2 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    {copiedKey === 'raw' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'raw' ? 'Copiado!' : 'Copiar Login/Senha'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      buildCredentialsWhatsappMessage({
                        schoolName,
                        userName: savedSummary.userName,
                        password: savedSummary.password,
                        mode: savedSummary.mode,
                      }),
                      'wa'
                    )
                  }
                  className={`py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center justify-center gap-1.5 transition ${
                    savedSummary.password ? '' : 'sm:col-span-2'
                  }`}
                >
                  {copiedKey === 'wa' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <MessageSquare className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedKey === 'wa' ? 'Mensagem Copiada!' : 'Copiar p/ WhatsApp'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <form id="user-password-form" onSubmit={handleSubmit} className="space-y-4">
              {canAllowFirstAccess && (
                <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl border border-slate-200 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('set_now');
                      setError(null);
                    }}
                    className={`py-2 px-2.5 rounded-lg text-[11px] font-bold transition ${
                      tab === 'set_now'
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Definir senha agora
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('first_access');
                      setError(null);
                    }}
                    className={`py-2 px-2.5 rounded-lg text-[11px] font-bold transition ${
                      tab === 'first_access'
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Usuário define no 1º acesso
                  </button>
                </div>
              )}

              {tab === 'set_now' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-bold text-slate-700">
                      {acc?.hasPassword ? 'Nova senha *' : 'Definir senha *'}
                    </label>
                    <button
                      type="button"
                      onClick={handleGenerate}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold inline-flex items-center gap-1 transition"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Gerar senha forte</span>
                    </button>
                  </div>

                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={saving}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full px-3 py-2.5 pr-9 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Confirmar senha *
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      disabled={saving}
                      placeholder="Repita a senha"
                      className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    A senha é salva imediatamente com criptografia e o acesso já fica <strong>ativo</strong>. Se o usuário já tinha acesso salvo em outro dispositivo, ele precisará entrar com a nova senha.
                  </p>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2">
                  <div className="flex items-start gap-2">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold">
                        {acc?.hasPassword
                          ? 'Limpar senha e exigir 1º acesso com aprovação'
                          : 'Liberar pré-cadastro para 1º acesso'}
                      </p>
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        {acc?.hasPassword
                          ? `A senha atual de ${target.name} será removida. Na tela de login, o usuário clicará em "1º acesso / definir senha", informará o nome "${target.name}" e escolherá uma nova senha — que só será ativada depois que você aceitar.`
                          : `Cria o acesso pré-cadastrado para "${target.name}" sem senha. Na tela de login, o usuário escolherá a própria senha e você receberá o pedido para aceitar.`}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {error && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium flex items-center gap-2">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Pinned Footer */}
        <div className="shrink-0 px-5 py-3 border-t border-slate-100 bg-slate-50/80 flex justify-end gap-2">
          {savedSummary ? (
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs"
            >
              Concluir
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-xl font-semibold text-xs"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="user-password-form"
                disabled={saving}
                className={`px-4 py-2 text-white rounded-xl font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 ${
                  tab === 'first_access'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {saving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {saving
                    ? 'Salvando...'
                    : tab === 'first_access'
                    ? 'Liberar p/ 1º Acesso'
                    : 'Salvar Senha'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
