import React, { useState, useEffect } from 'react';
import {
  Link2,
  UserCheck,
  UserPlus,
  Copy,
  Check,
  ShieldCheck,
  RefreshCw,
  Trash2,
  Ban,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Cloud,
  MessageSquare,
} from 'lucide-react';
import { Colaborador, InviteLinkRecord, Student, Teacher, UserAccount, UserProfile } from '../../types';
import {
  createInviteLink,
  deleteInviteLink,
  listManagedUsersAndInvites,
  reviewUserAccess,
  syncAuthStoreToDrive,
  toggleInviteLinkActive,
} from '../../services/authService';
import { getEffectiveDriveUrl, getRuntimeServerConfig } from '../../services/driveDatabase';

interface UserAccessManagementTabProps {
  currentUserRole: UserProfile['role'];
  userAccounts: UserAccount[];
  inviteLinks: InviteLinkRecord[];
  students: Student[];
  teachers: Teacher[];
  colaboradores?: Colaborador[];
  schoolName: string;
  onUpdateAuthCollections: (payload: {
    userAccounts?: UserAccount[];
    inviteLinks?: InviteLinkRecord[];
  }) => void;
  onNotify: (text: string, type?: 'success' | 'info' | 'error') => void;
}

const ROLE_LABELS: Record<UserProfile['role'], string> = {
  master: 'Administrador Geral',
  secretaria: 'Secretaria Escolar',
  comercial: 'Comercial / CRM',
  marketing: 'Marketing',
  professor: 'Professor(a)',
  aluno: 'Aluno(a)',
  familia: 'Família / Responsável',
};

const PUBLIC_INVITE_ROLES: UserProfile['role'][] = [
  'aluno',
  'familia',
  'professor',
  'secretaria',
  'comercial',
  'marketing',
];

export const UserAccessManagementTab: React.FC<UserAccessManagementTabProps> = ({
  currentUserRole,
  userAccounts,
  inviteLinks,
  students,
  teachers,
  colaboradores = [],
  schoolName,
  onUpdateAuthCollections,
  onNotify,
}) => {
  const [loading, setLoading] = useState(false);
  const [inviteLabel, setInviteLabel] = useState('Cadastro Geral de Usuários');
  const [inviteRole, setInviteRole] = useState<UserProfile['role']>('aluno');
  const [allowRoleSelection, setAllowRoleSelection] = useState(true);
  const [expiresInDays, setExpiresInDays] = useState<number>(30);
  const [includeGasInUrl, setIncludeGasInUrl] = useState(false);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Per-user linkage selections
  const [selectedRoleMap, setSelectedRoleMap] = useState<Record<string, UserProfile['role']>>({});
  const [selectedStudentMap, setSelectedStudentMap] = useState<Record<string, string>>({});
  const [selectedTeacherMap, setSelectedTeacherMap] = useState<Record<string, string>>({});
  const [selectedColabMap, setSelectedColabMap] = useState<Record<string, string>>({});
  const [selectedFamilyStudentsMap, setSelectedFamilyStudentsMap] = useState<Record<string, string[]>>({});
  const [editingLinksUserId, setEditingLinksUserId] = useState<string | null>(null);
  const [processingUserId, setProcessingUserId] = useState<string | null>(null);

  const toggleFamilyStudent = (userId: string, studentId: string, baseList: string[] = []) => {
    setSelectedFamilyStudentsMap((prev) => {
      const current = prev[userId] !== undefined ? prev[userId] : baseList;
      const next = current.includes(studentId)
        ? current.filter((id) => id !== studentId)
        : [...current, studentId];
      return { ...prev, [userId]: next };
    });
  };

  const runtimeInfo = getRuntimeServerConfig();
  const effectiveGasUrl = getEffectiveDriveUrl();

  const refreshUsersFromServer = async () => {
    if (currentUserRole !== 'master') return;
    setLoading(true);
    try {
      const data = await listManagedUsersAndInvites();
      onUpdateAuthCollections({
        userAccounts: data.userAccounts,
        inviteLinks: data.inviteLinks,
      });
    } catch (err: any) {
      onNotify(err?.message || 'Erro ao carregar usuários do servidor.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUsersFromServer();
  }, [currentUserRole]);

  const buildShareableUrl = (code: string) => {
    if (typeof window === 'undefined') return `/?convite=${code}`;
    const url = new URL(window.location.origin);
    url.searchParams.set('convite', code);
    if (includeGasInUrl && effectiveGasUrl) {
      url.searchParams.set('gas', effectiveGasUrl);
    }
    return url.toString();
  };

  const handleCopyText = async (text: string, id: string, successMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2500);
      onNotify(successMsg, 'success');
    } catch {
      onNotify('Copie manualmente o link exibido na tela.', 'info');
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingInvite(true);
    try {
      const res = await createInviteLink({
        label: inviteLabel.trim() || 'Cadastro de Novo Usuário',
        defaultRole: inviteRole,
        allowRoleSelection,
        expiresInDays: expiresInDays > 0 ? expiresInDays : undefined,
      });
      onUpdateAuthCollections({ inviteLinks: res.inviteLinks });
      onNotify(
        res.driveSynced
          ? 'Link de cadastro gerado e salvo no Google Drive/Sheets!'
          : 'Link de cadastro gerado no servidor!',
        'success'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Não foi possível gerar o link de convite.', 'error');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleReview = async (
    user: UserAccount,
    decision: 'aprovar' | 'rejeitar' | 'bloquear' | 'ativar' | 'alterar_perfil',
    overrideRole?: UserProfile['role']
  ) => {
    setProcessingUserId(user.id);
    try {
      const chosenRole =
        overrideRole || selectedRoleMap[user.id] || user.requestedRole || user.role;
      const isStaffRole = ['master', 'secretaria', 'comercial', 'marketing', 'professor'].includes(chosenRole);
      const autoStudent =
        chosenRole === 'aluno'
          ? (selectedStudentMap[user.id] !== undefined ? selectedStudentMap[user.id] : user.studentId) ||
            students.find(
              (s) =>
                (user.email && (s.email || '').toLowerCase() === user.email.toLowerCase()) ||
                (s.name || '').trim().toLowerCase() === (user.name || '').trim().toLowerCase()
            )?.id
          : undefined;
      const autoTeacher =
        chosenRole === 'professor'
          ? (selectedTeacherMap[user.id] !== undefined ? selectedTeacherMap[user.id] : user.teacherId) ||
            teachers.find(
              (t) =>
                (user.email && (t.email || '').toLowerCase() === user.email.toLowerCase()) ||
                (t.name || '').trim().toLowerCase() === (user.name || '').trim().toLowerCase()
            )?.id
          : undefined;
      const autoColab = isStaffRole
        ? (selectedColabMap[user.id] !== undefined ? selectedColabMap[user.id] : user.colaboradorId) ||
          colaboradores.find(
            (c) =>
              (user.email && (c.email || '').toLowerCase() === user.email.toLowerCase()) ||
              (c.name || '').trim().toLowerCase() === (user.name || '').trim().toLowerCase()
          )?.id
        : undefined;
      const linkedStudents =
        chosenRole === 'familia'
          ? selectedFamilyStudentsMap[user.id] !== undefined
            ? selectedFamilyStudentsMap[user.id]
            : user.linkedStudentIds || []
          : undefined;

      const res = await reviewUserAccess({
        userId: user.id,
        decision,
        role: chosenRole,
        studentId: autoStudent || undefined,
        teacherId: autoTeacher || undefined,
        colaboradorId: autoColab || undefined,
        linkedStudentIds: linkedStudents,
      });
      onUpdateAuthCollections({ userAccounts: res.userAccounts });
      setEditingLinksUserId(null);
      onNotify(res.message, 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Erro ao atualizar acesso do usuário.', 'error');
    } finally {
      setProcessingUserId(null);
    }
  };

  const handleSyncToDrive = async () => {
    setLoading(true);
    try {
      const res = await syncAuthStoreToDrive();
      onUpdateAuthCollections({
        userAccounts: res.userAccounts,
        inviteLinks: res.inviteLinks,
      });
      onNotify(
        res.driveSynced
          ? 'Contas e links sincronizados no Google Drive e na aba Usuarios_Acesso!'
          : 'Configure a URL do Google Apps Script na aba Banco de Dados para sincronizar na nuvem.',
        res.driveSynced ? 'success' : 'info'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Erro ao sincronizar contas com o Drive.', 'error');
    } finally {
      setLoading(false);
    }
  };

  if (currentUserRole !== 'master') {
    return (
      <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-2">
        <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto" />
        <h3 className="font-bold text-slate-900 text-sm">Acesso Restrito ao Administrador / Gestor</h3>
        <p className="text-xs text-slate-500">
          Somente o Administrador Geral pode gerar links de cadastro e aprovar o primeiro acesso de novos usuários.
        </p>
      </div>
    );
  }

  const pendingAccounts = userAccounts.filter((u) => u.status === 'pendente');
  const otherAccounts = userAccounts.filter((u) => {
    if (u.status === 'pendente') return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      ROLE_LABELS[u.role].toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Status & Cloud Sync Strip */}
      <div className="p-5 bg-white rounded-2xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700">
            <Cloud className="w-4 h-4" />
            <span>
              Auto-conexão ao Script/Sheets/Drive:{' '}
              {runtimeInfo.source === 'env'
                ? 'Ativa globalmente (Vercel Env)'
                : runtimeInfo.source === 'server-config'
                ? 'Ativa via servidor local'
                : effectiveGasUrl
                ? 'Conectada no navegador'
                : 'Aguardando URL do Apps Script'}
            </span>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl">
            Todo link de convite gerado conecta automaticamente o usuário ao sistema. Novos cadastros chegam abaixo como{' '}
            <strong className="text-amber-700">Pendente</strong> e só entram após sua autorização.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshUsersFromServer}
            disabled={loading}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar Fila</span>
          </button>
          <button
            type="button"
            onClick={handleSyncToDrive}
            disabled={loading || !effectiveGasUrl}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Cloud className="w-3.5 h-3.5 text-emerald-400" />
            <span>Sincronizar Drive/Sheets</span>
          </button>
        </div>
      </div>

      {/* Section 1: Pending First-Access Approvals */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                Solicitações de Primeiro Acesso Aguardando Autorização
              </h3>
              <p className="text-xs text-slate-500">
                Revise o perfil solicitado, vincule ao aluno/docente se necessário e aprove ou recuse.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums font-bold text-amber-700">
            {pendingAccounts.length} pendente(s)
          </span>
        </div>

        {pendingAccounts.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Nenhuma solicitação pendente no momento. Compartilhe um link abaixo para receber novos cadastros.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingAccounts.map((acc) => {
              const targetRole = selectedRoleMap[acc.id] || acc.requestedRole || acc.role;
              return (
                <div
                  key={acc.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{acc.name}</span>
                      <span className="text-xs font-mono text-slate-500">
                        {acc.email || 'Sem e-mail (login por nome)'}
                      </span>
                      {acc.phone && (
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          • {acc.phone}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-3">
                      <span>
                        Perfil solicitado:{' '}
                        <strong className="text-indigo-700">
                          {ROLE_LABELS[acc.requestedRole || acc.role]}
                        </strong>
                      </span>
                      {acc.inviteCodeUsed && (
                        <span className="font-mono text-slate-500">
                          Convite: {acc.inviteCodeUsed}
                        </span>
                      )}
                      <span className="font-mono tabular-nums text-slate-400">
                        {new Date(acc.createdAt).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    {acc.accessNotes && (
                      <p className="text-xs text-slate-500 italic">Obs.: {acc.accessNotes}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={targetRole}
                      onChange={(e) =>
                        setSelectedRoleMap((prev) => ({
                          ...prev,
                          [acc.id]: e.target.value as UserProfile['role'],
                        }))
                      }
                      className="px-2.5 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white text-slate-800"
                    >
                      {(Object.keys(ROLE_LABELS) as UserProfile['role'][]).map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>

                    {targetRole === 'aluno' && students.length > 0 && (
                      <select
                        value={
                          selectedStudentMap[acc.id] ||
                          students.find(
                            (s) =>
                              (acc.email && (s.email || '').toLowerCase() === acc.email.toLowerCase()) ||
                              (s.name || '').trim().toLowerCase() === (acc.name || '').trim().toLowerCase()
                          )?.id ||
                          ''
                        }
                        onChange={(e) =>
                          setSelectedStudentMap((prev) => ({
                            ...prev,
                            [acc.id]: e.target.value,
                          }))
                        }
                        className="px-2.5 py-2 border border-slate-300 rounded-xl text-xs bg-white text-slate-700 max-w-44"
                      >
                        <option value="">Vincular Aluno (opcional)</option>
                        {students.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name}
                          </option>
                        ))}
                      </select>
                    )}

                    {targetRole === 'professor' && teachers.length > 0 && (
                      <select
                        value={
                          selectedTeacherMap[acc.id] ||
                          teachers.find(
                            (t) =>
                              (acc.email && (t.email || '').toLowerCase() === acc.email.toLowerCase()) ||
                              (t.name || '').trim().toLowerCase() === (acc.name || '').trim().toLowerCase()
                          )?.id ||
                          ''
                        }
                        onChange={(e) =>
                          setSelectedTeacherMap((prev) => ({
                            ...prev,
                            [acc.id]: e.target.value,
                          }))
                        }
                        className="px-2.5 py-2 border border-slate-300 rounded-xl text-xs bg-white text-slate-700 max-w-44"
                      >
                        <option value="">Vincular Docente (opcional)</option>
                        {teachers.map((tc) => (
                          <option key={tc.id} value={tc.id}>
                            {tc.name}
                          </option>
                        ))}
                      </select>
                    )}

                    {['master', 'secretaria', 'comercial', 'marketing', 'professor'].includes(targetRole) &&
                      colaboradores.length > 0 && (
                        <select
                          value={
                            selectedColabMap[acc.id] ||
                            colaboradores.find(
                              (c) =>
                                (acc.email && (c.email || '').toLowerCase() === acc.email.toLowerCase()) ||
                                (c.name || '').trim().toLowerCase() === (acc.name || '').trim().toLowerCase()
                            )?.id ||
                            ''
                          }
                          onChange={(e) =>
                            setSelectedColabMap((prev) => ({
                              ...prev,
                              [acc.id]: e.target.value,
                            }))
                          }
                          className="px-2.5 py-2 border border-slate-300 rounded-xl text-xs bg-white text-slate-700 max-w-44"
                        >
                          <option value="">Vincular Colaborador RH</option>
                          {colaboradores.map((cb) => (
                            <option key={cb.id} value={cb.id}>
                              {cb.name} ({cb.jobTitle})
                            </option>
                          ))}
                        </select>
                      )}

                    {targetRole === 'familia' && students.length > 0 && (
                      <div className="px-2.5 py-1.5 border border-slate-300 rounded-xl bg-slate-50 max-h-24 overflow-y-auto text-[11px] space-y-1 min-w-44">
                        <span className="font-bold text-slate-600 block">Filhos / Alunos:</span>
                        {students.map((st) => {
                          const list = selectedFamilyStudentsMap[acc.id] ?? acc.linkedStudentIds ?? [];
                          return (
                            <label key={st.id} className="flex items-center gap-1.5 cursor-pointer text-slate-700">
                              <input
                                type="checkbox"
                                checked={list.includes(st.id)}
                                onChange={() => toggleFamilyStudent(acc.id, st.id, acc.linkedStudentIds || [])}
                                className="rounded accent-indigo-600"
                              />
                              <span className="truncate">{st.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={processingUserId === acc.id}
                      onClick={() => handleReview(acc, 'aprovar')}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Aprovar Acesso</span>
                    </button>

                    <button
                      type="button"
                      disabled={processingUserId === acc.id}
                      onClick={() => handleReview(acc, 'rejeitar')}
                      className="px-3 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Recusar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 2: Shareable Invite Link Generator */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-2.5">
            <Link2 className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                Gerar Link de Cadastro & Acesso Automático ao Banco (Script / Sheets / Drive)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Envie este link para professores, secretaria ou alunos criarem seu próprio login e senha. O sistema já abre conectado ao mesmo banco de dados.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
              Descrição do Convite
            </label>
            <input
              type="text"
              required
              value={inviteLabel}
              onChange={(e) => setInviteLabel(e.target.value)}
              placeholder="Ex: Cadastro Professores 2026"
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
              Perfil Padrão
            </label>
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as UserProfile['role'])}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {PUBLIC_INVITE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
              Validade (dias)
            </label>
            <input
              type="number"
              min={0}
              max={365}
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={creatingInvite}
              className="w-full px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{creatingInvite ? 'Gerando...' : 'Gerar Link'}</span>
            </button>
          </div>

          <div className="sm:col-span-12 flex flex-wrap items-center gap-5 pt-1 text-xs text-slate-600">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={allowRoleSelection}
                onChange={(e) => setAllowRoleSelection(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              <span>Permitir que o usuário escolha outro perfil no cadastro</span>
            </label>

            {effectiveGasUrl && runtimeInfo.source === 'none' && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeGasInUrl}
                  onChange={(e) => setIncludeGasInUrl(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>
                  Anexar URL pública /exec no link (recomendado somente enquanto não definir{' '}
                  <code>GAS_WEBAPP_URL</code> na Vercel)
                </span>
              </label>
            )}
          </div>
        </form>

        {/* Active Links Table */}
        <div className="border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3.5">Convite / Código</th>
                <th className="py-2.5 px-3.5">Perfil Padrão</th>
                <th className="py-2.5 px-3.5 text-right">Cadastros</th>
                <th className="py-2.5 px-3.5">Status</th>
                <th className="py-2.5 px-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inviteLinks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    Nenhum link de convite criado ainda. Gere o primeiro acima para compartilhar.
                  </td>
                </tr>
              ) : (
                inviteLinks.map((inv) => {
                  const fullLink = buildShareableUrl(inv.code);
                  const whatsappText = `Olá! Acesse o link abaixo para criar seu login no sistema da ${schoolName}:\n${fullLink}\n\nApós concluir o cadastro, aguarde a liberação do Administrador.`;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3.5">
                        <p className="font-semibold text-slate-900">{inv.label}</p>
                        <p className="font-mono text-[11px] text-slate-500 truncate max-w-xs sm:max-w-md">
                          {fullLink}
                        </p>
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-700">
                        {ROLE_LABELS[inv.defaultRole]}
                        {!inv.allowRoleSelection && (
                          <span className="block text-[10px] text-slate-400">Perfil fixo</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-800">
                        {inv.usageCount || 0}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <span
                          className={`font-semibold ${
                            inv.active ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {inv.active ? 'Ativo' : 'Pausado'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(
                                fullLink,
                                `link-${inv.id}`,
                                'Link de cadastro copiado!'
                              )
                            }
                            className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            {copiedId === `link-${inv.id}` ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>Copiar Link</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(
                                whatsappText,
                                `wa-${inv.id}`,
                                'Mensagem pronta para WhatsApp copiada!'
                              )
                            }
                            className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                            title="Copiar mensagem pronta para WhatsApp"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              const res = await toggleInviteLinkActive(inv.id, !inv.active);
                              onUpdateAuthCollections({ inviteLinks: res.inviteLinks });
                            }}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold whitespace-nowrap shrink-0"
                          >
                            {inv.active ? 'Pausar' : 'Reativar'}
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              const res = await deleteInviteLink(inv.id);
                              onUpdateAuthCollections({ inviteLinks: res.inviteLinks });
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                            title="Excluir link"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 3: Registered Users Directory */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                Usuários Cadastrados ({otherAccounts.length})
              </h3>
              <p className="text-xs text-slate-500">
                Altere perfis de acesso ou bloqueie/reative credenciais quando necessário.
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar por nome, e-mail ou cargo..."
              className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">Usuário</th>
                <th className="py-2.5 px-4">Perfil</th>
                <th className="py-2.5 px-4">Vínculo</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Aprovado por / Data</th>
                <th className="py-2.5 px-4 text-right">Controle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {otherAccounts.map((acc) => {
                const isEditingLinks = editingLinksUserId === acc.id;
                const linkedSummary =
                  acc.role === 'aluno'
                    ? students.find((s) => s.id === acc.studentId)?.name || 'Sem aluno vinculado'
                    : acc.role === 'familia'
                    ? (acc.linkedStudentIds || []).length > 0
                      ? `${(acc.linkedStudentIds || []).length} aluno(s)`
                      : 'Nenhum aluno vinculado'
                    : acc.role === 'professor'
                    ? [
                        teachers.find((t) => t.id === acc.teacherId)?.name,
                        colaboradores.find((c) => c.id === acc.colaboradorId)?.name ? 'RH OK' : null,
                      ]
                        .filter(Boolean)
                        .join(' • ') || 'Sem vínculo'
                    : colaboradores.find((c) => c.id === acc.colaboradorId)?.name || 'RH opcional';

                return (
                <React.Fragment key={acc.id}>
                <tr className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4">
                    <p className="font-semibold text-slate-900">{acc.name}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {acc.email || 'Sem e-mail (login por nome)'}
                    </p>
                  </td>
                  <td className="py-2.5 px-4">
                    <select
                      value={acc.role}
                      disabled={processingUserId === acc.id}
                      onChange={(e) =>
                        handleReview(
                          acc,
                          'alterar_perfil',
                          e.target.value as UserProfile['role']
                        )
                      }
                      className="px-2 py-1 border border-slate-200 rounded-lg text-xs bg-white font-medium text-slate-800"
                    >
                      {(Object.keys(ROLE_LABELS) as UserProfile['role'][]).map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => setEditingLinksUserId(isEditingLinks ? null : acc.id)}
                      className="text-[11px] font-semibold text-indigo-700 hover:underline text-left"
                    >
                      {linkedSummary}
                    </button>
                  </td>
                  <td className="py-2.5 px-4 font-semibold">
                    {acc.status === 'ativo' ? (
                      <span className="text-emerald-700">Ativo</span>
                    ) : acc.status === 'bloqueado' ? (
                      <span className="text-rose-700">Bloqueado</span>
                    ) : (
                      <span className="text-slate-500">Recusado</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-slate-500 font-mono tabular-nums text-[11px]">
                    {acc.approvedBy || '—'}
                    {acc.approvedAt && (
                      <span className="block text-slate-400">
                        {new Date(acc.approvedAt).toLocaleDateString('pt-BR')}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    {acc.status === 'ativo' ? (
                      <button
                        type="button"
                        disabled={processingUserId === acc.id}
                        onClick={() => handleReview(acc, 'bloquear')}
                        className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Ban className="w-3 h-3" />
                        <span>Bloquear</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={processingUserId === acc.id}
                        onClick={() => handleReview(acc, 'ativar')}
                        className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Reativar</span>
                      </button>
                    )}
                  </td>
                </tr>
                {isEditingLinks && (
                  <tr className="bg-indigo-50/50">
                    <td colSpan={6} className="px-4 py-3">
                      <div className="flex flex-wrap items-start gap-3">
                        {acc.role === 'aluno' && (
                          <select
                            value={selectedStudentMap[acc.id] ?? acc.studentId ?? ''}
                            onChange={(e) =>
                              setSelectedStudentMap((prev) => ({ ...prev, [acc.id]: e.target.value }))
                            }
                            className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                          >
                            <option value="">Sem vínculo de aluno</option>
                            {students.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.name} ({st.className || 'Sem turma'})
                              </option>
                            ))}
                          </select>
                        )}
                        {acc.role === 'familia' && (
                          <div className="flex flex-wrap gap-2 bg-white p-2 rounded-lg border border-slate-200 max-w-2xl">
                            {students.map((st) => {
                              const list = selectedFamilyStudentsMap[acc.id] ?? acc.linkedStudentIds ?? [];
                              return (
                                <label key={st.id} className="flex items-center gap-1.5 text-[11px] cursor-pointer px-2 py-1 rounded bg-slate-50 border border-slate-200">
                                  <input
                                    type="checkbox"
                                    checked={list.includes(st.id)}
                                    onChange={() => toggleFamilyStudent(acc.id, st.id, acc.linkedStudentIds || [])}
                                    className="rounded accent-indigo-600"
                                  />
                                  <span>{st.name}</span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                        {acc.role === 'professor' && (
                          <select
                            value={selectedTeacherMap[acc.id] ?? acc.teacherId ?? ''}
                            onChange={(e) =>
                              setSelectedTeacherMap((prev) => ({ ...prev, [acc.id]: e.target.value }))
                            }
                            className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                          >
                            <option value="">Sem vínculo docente</option>
                            {teachers.map((tc) => (
                              <option key={tc.id} value={tc.id}>
                                {tc.name}
                              </option>
                            ))}
                          </select>
                        )}
                        {['master', 'secretaria', 'comercial', 'marketing', 'professor'].includes(acc.role) && (
                          <select
                            value={selectedColabMap[acc.id] ?? acc.colaboradorId ?? ''}
                            onChange={(e) =>
                              setSelectedColabMap((prev) => ({ ...prev, [acc.id]: e.target.value }))
                            }
                            className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                          >
                            <option value="">Sem vínculo RH / Ponto</option>
                            {colaboradores.map((cb) => (
                              <option key={cb.id} value={cb.id}>
                                {cb.name} ({cb.jobTitle})
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={processingUserId === acc.id}
                            onClick={() => handleReview(acc, 'alterar_perfil', acc.role)}
                            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold"
                          >
                            Salvar Vínculos
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingLinksUserId(null)}
                            className="px-2.5 py-1.5 bg-white border border-slate-300 text-slate-600 rounded-lg text-xs font-semibold"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
                </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
