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
  Pencil,
  Eye,
  EyeOff,
  KeyRound,
  Camera,
} from 'lucide-react';
import { Colaborador, InviteLinkRecord, Student, Teacher, UserAccount, UserProfile } from '../../types';
import {
  createInviteLink,
  createManagedUser,
  deleteInviteLink,
  deleteManagedUser,
  listManagedUsersAndInvites,
  reviewUserAccess,
  syncAuthStoreToDrive,
  toggleInviteLinkActive,
  updateManagedUser,
} from '../../services/authService';
import { getEffectiveDriveUrl, getRuntimeServerConfig } from '../../services/driveDatabase';
import {
  UserAvatar,
  ROLE_DISPLAY_LABELS,
  STAFF_ROLES,
  isSchoolManagerRole,
} from '../shared/UserAvatar';
import { UserPasswordModal, PasswordModalTarget } from '../shared/UserPasswordModal';
import {
  buildColaboradorPayloadFromPending,
  compressSquareAvatarFile,
  defaultDepartmentForRole,
  generateStrongPassword,
} from '../../utils/passwordHelper';

interface UserAccessManagementTabProps {
  currentUserId?: string;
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
  onUpsertColaboradorFromApproval?: (
    payload: Omit<Colaborador, 'id'>,
    existingColaboradorId?: string
  ) => Colaborador | void;
  onCurrentUserUpdated?: (user: UserProfile) => void;
  onNotify: (text: string, type?: 'success' | 'info' | 'error') => void;
}

const ROLE_LABELS: Record<UserProfile['role'], string> = ROLE_DISPLAY_LABELS;

const PUBLIC_INVITE_ROLES: UserProfile['role'][] = [
  'aluno',
  'familia',
  'professor',
  'instrutor',
  'secretaria',
  'comercial',
  'marketing',
  'limpeza',
  'freelancer',
];

export const UserAccessManagementTab: React.FC<UserAccessManagementTabProps> = ({
  currentUserId,
  currentUserRole,
  userAccounts,
  inviteLinks,
  students,
  teachers,
  colaboradores = [],
  schoolName,
  onUpdateAuthCollections,
  onUpsertColaboradorFromApproval,
  onCurrentUserUpdated,
  onNotify,
}) => {
  const [loading, setLoading] = useState(false);
  const [inviteType, setInviteType] = useState<'acesso_simples' | 'colaborador_completo'>(
    'colaborador_completo'
  );
  const [inviteLabel, setInviteLabel] = useState('Cadastro Completo de Colaborador');
  const [inviteRole, setInviteRole] = useState<UserProfile['role']>('professor');
  const [inviteJobTitle, setInviteJobTitle] = useState('');
  const [inviteDepartment, setInviteDepartment] = useState<Colaborador['department']>('Pedagógico');
  const [allowRoleSelection, setAllowRoleSelection] = useState(true);
  const [expiresInDays, setExpiresInDays] = useState<number>(30);
  const [includeGasInUrl, setIncludeGasInUrl] = useState(false);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Quick password modal target
  const [passwordModalTarget, setPasswordModalTarget] = useState<PasswordModalTarget | null>(null);
  // Expanded pending full collaborator details
  const [expandedPendingId, setExpandedPendingId] = useState<string | null>(null);

  // Per-user linkage selections
  const [selectedRoleMap, setSelectedRoleMap] = useState<Record<string, UserProfile['role']>>({});
  const [selectedStudentMap, setSelectedStudentMap] = useState<Record<string, string>>({});
  const [selectedTeacherMap, setSelectedTeacherMap] = useState<Record<string, string>>({});
  const [selectedColabMap, setSelectedColabMap] = useState<Record<string, string>>({});
  const [selectedFamilyStudentsMap, setSelectedFamilyStudentsMap] = useState<Record<string, string[]>>({});
  const [editingLinksUserId, setEditingLinksUserId] = useState<string | null>(null);
  const [processingUserId, setProcessingUserId] = useState<string | null>(null);

  // Full user/admin edit modal state
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<UserProfile['role']>('diretor');
  const [editSecondaryRoles, setEditSecondaryRoles] = useState<UserProfile['role'][]>([]);
  const [editAvatar, setEditAvatar] = useState('');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [editConfirmPassword, setEditConfirmPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Direct create user / director modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createPhone, setCreatePhone] = useState('');
  const [createRole, setCreateRole] = useState<UserProfile['role']>('diretor');
  const [createSecondaryRoles, setCreateSecondaryRoles] = useState<UserProfile['role'][]>([]);
  const [createAvatar, setCreateAvatar] = useState('');
  const [createPasswordMode, setCreatePasswordMode] = useState<'define_now' | 'first_access'>(
    'define_now'
  );
  const [createPassword, setCreatePassword] = useState('');
  const [createConfirmPassword, setCreateConfirmPassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [savingCreate, setSavingCreate] = useState(false);

  const isMaster = currentUserRole === 'master';
  const assignableRoles = (Object.keys(ROLE_LABELS) as UserProfile['role'][]).filter(
    (r) => isMaster || r !== 'master'
  );
  const secondaryRoleOptions = assignableRoles.filter(
    (r) => r !== 'master' && r !== 'aluno' && r !== 'familia' && (isMaster || (r !== 'socio' && r !== 'diretor'))
  );
  const inviteRoleOptions: UserProfile['role'][] =
    inviteType === 'colaborador_completo'
      ? [
          ...(isMaster ? (['socio', 'diretor'] as UserProfile['role'][]) : []),
          'professor',
          'instrutor',
          'secretaria',
          'comercial',
          'marketing',
          'limpeza',
          'freelancer',
        ]
      : PUBLIC_INVITE_ROLES;

  const openCreateUserModal = (presetRole?: UserProfile['role']) => {
    const hasDirector = userAccounts.some((u) => u.role === 'diretor' && u.status === 'ativo');
    setCreateName('');
    setCreateEmail('');
    setCreatePhone('');
    setCreateRole(presetRole || (hasDirector ? 'secretaria' : 'diretor'));
    setCreateSecondaryRoles([]);
    setCreateAvatar('');
    setCreatePasswordMode('define_now');
    setCreatePassword('');
    setCreateConfirmPassword('');
    setShowCreatePassword(false);
    setCreateError(null);
    setShowCreateModal(true);
  };

  const handleCreateUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (createName.trim().length < 2) {
      setCreateError('Informe um nome com pelo menos 2 caracteres.');
      return;
    }
    const effectiveMode = createRole === 'master' ? 'define_now' : createPasswordMode;
    if (effectiveMode === 'define_now') {
      if (createPassword.length < 6) {
        setCreateError('A senha deve ter no mínimo 6 caracteres.');
        return;
      }
      if (createPassword !== createConfirmPassword) {
        setCreateError('As senhas digitadas não coincidem.');
        return;
      }
      const lowered = createPassword.trim().toLowerCase();
      if (lowered === 'admin' || lowered === '123456' || lowered === '12345678') {
        setCreateError('Escolha uma senha diferente da senha padrão.');
        return;
      }
    }
    setSavingCreate(true);
    try {
      const res = await createManagedUser({
        name: createName.trim(),
        email: createEmail.trim(),
        phone: createPhone.trim(),
        role: createRole,
        secondaryRoles:
          createRole === 'master'
            ? []
            : createSecondaryRoles.filter((r) => r !== createRole),
        passwordMode: effectiveMode,
        ...(effectiveMode === 'define_now' ? { password: createPassword } : {}),
        avatar: createRole === 'master' ? undefined : createAvatar,
      });
      onUpdateAuthCollections({ userAccounts: res.userAccounts });
      setShowCreateModal(false);
      onNotify(res.message, 'success');
    } catch (err: any) {
      setCreateError(err?.message || 'Erro ao criar usuário.');
    } finally {
      setSavingCreate(false);
    }
  };

  const openEditUserModal = (acc: UserAccount) => {
    setEditingUser(acc);
    setEditName(acc.name || '');
    setEditEmail(acc.email || '');
    setEditPhone(acc.phone || '');
    setEditRole(acc.role);
    setEditSecondaryRoles(Array.isArray(acc.secondaryRoles) ? acc.secondaryRoles : []);
    setEditAvatar(acc.role === 'master' ? '' : acc.avatar || '');
    setEditNewPassword('');
    setEditConfirmPassword('');
    setShowEditPassword(false);
    setEditError(null);
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);
    if (editName.trim().length < 2) {
      setEditError('Informe um nome com pelo menos 2 caracteres.');
      return;
    }
    if (editNewPassword) {
      if (editNewPassword.length < 6) {
        setEditError('A nova senha deve ter no mínimo 6 caracteres.');
        return;
      }
      if (editNewPassword !== editConfirmPassword) {
        setEditError('As senhas digitadas não coincidem.');
        return;
      }
      if (editNewPassword.trim().toLowerCase() === 'admin' || editNewPassword.trim() === '123456') {
        setEditError('Escolha uma senha diferente da senha padrão.');
        return;
      }
    }

    setSavingEdit(true);
    try {
      const res = await updateManagedUser({
        userId: editingUser.id,
        name: editName.trim(),
        email: editEmail.trim(),
        phone: editPhone.trim(),
        role: editRole,
        secondaryRoles:
          editRole === 'master'
            ? []
            : editSecondaryRoles.filter((r) => r !== editRole),
        ...(editRole !== 'master' ? { avatar: editAvatar } : {}),
        ...(editNewPassword ? { newPassword: editNewPassword } : {}),
      });
      onUpdateAuthCollections({ userAccounts: res.userAccounts });
      if (editingUser.id === currentUserId && res.user && onCurrentUserUpdated) {
        onCurrentUserUpdated(res.user as unknown as UserProfile);
      }
      setEditingUser(null);
      onNotify(res.message, 'success');
    } catch (err: any) {
      setEditError(err?.message || 'Erro ao salvar alterações do usuário.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteUser = async (acc: UserAccount) => {
    setProcessingUserId(acc.id);
    try {
      const res = await deleteManagedUser(acc.id);
      onUpdateAuthCollections({ userAccounts: res.userAccounts });
      setConfirmDeleteUserId(null);
      onNotify(res.message, 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Erro ao excluir usuário.', 'error');
    } finally {
      setProcessingUserId(null);
    }
  };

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
    if (!isSchoolManagerRole(currentUserRole)) return;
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
        inviteType,
        label:
          inviteLabel.trim() ||
          (inviteType === 'colaborador_completo'
            ? 'Cadastro Completo de Colaborador'
            : 'Cadastro de Novo Usuário'),
        defaultRole: inviteRole,
        ...(inviteType === 'colaborador_completo'
          ? {
              defaultJobTitle: inviteJobTitle.trim() || undefined,
              defaultDepartment: inviteDepartment,
            }
          : {}),
        allowRoleSelection,
        expiresInDays: expiresInDays > 0 ? expiresInDays : undefined,
      });
      onUpdateAuthCollections({ inviteLinks: res.inviteLinks });
      onNotify(
        res.driveSynced
          ? 'Link gerado e salvo no Google Drive/Sheets!'
          : 'Link gerado no servidor!',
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
    decision:
      | 'aprovar'
      | 'aprovar_senha'
      | 'recusar_senha'
      | 'rejeitar'
      | 'bloquear'
      | 'ativar'
      | 'alterar_perfil',
    overrideRole?: UserProfile['role']
  ) => {
    setProcessingUserId(user.id);
    try {
      const chosenRole =
        overrideRole || selectedRoleMap[user.id] || user.requestedRole || user.role;
      const isStaffRole = STAFF_ROLES.includes(chosenRole);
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

      let resolvedColabId = isStaffRole
        ? (selectedColabMap[user.id] !== undefined ? selectedColabMap[user.id] : user.colaboradorId) ||
          colaboradores.find(
            (c) =>
              (user.email && (c.email || '').toLowerCase() === user.email.toLowerCase()) ||
              (c.name || '').trim().toLowerCase() === (user.name || '').trim().toLowerCase()
          )?.id
        : undefined;

      const hasPendingColabProfile = Boolean(user.pendingColaboradorData);
      let createdOrUpdatedColab = false;

      if (decision === 'aprovar' && hasPendingColabProfile && onUpsertColaboradorFromApproval) {
        const colabPayload = buildColaboradorPayloadFromPending(user, chosenRole);
        const savedColab = onUpsertColaboradorFromApproval(colabPayload, resolvedColabId);
        if (savedColab?.id) {
          resolvedColabId = savedColab.id;
        }
        createdOrUpdatedColab = true;
      }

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
        colaboradorId: resolvedColabId || undefined,
        linkedStudentIds: linkedStudents,
        clearPendingColaboradorData: createdOrUpdatedColab,
      });
      onUpdateAuthCollections({ userAccounts: res.userAccounts });
      setEditingLinksUserId(null);
      onNotify(
        createdOrUpdatedColab
          ? `Acesso de ${user.name} aprovado e ficha completa salva em Time / RH!`
          : res.message,
        'success'
      );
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

  if (!isSchoolManagerRole(currentUserRole)) {
    return (
      <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-2">
        <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto" />
        <h3 className="font-bold text-slate-900 text-sm">Acesso Restrito ao Administrador / Direção</h3>
        <p className="text-xs text-slate-500">
          Somente o Admin do Sistema ou a Direção podem gerenciar contas, gerar links de cadastro e aprovar o primeiro acesso de novos usuários.
        </p>
      </div>
    );
  }

  const pendingAccounts = userAccounts.filter(
    (u) => u.status === 'pendente' || u.passwordPendingApproval || Boolean(u.pendingColaboradorData)
  );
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCreateUserModal()}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 shadow-xs"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>
              {userAccounts.some((u) => u.role === 'diretor' && u.status === 'ativo')
                ? 'Novo Usuário'
                : 'Cadastrar Diretor / Usuário'}
            </span>
          </button>
          <button
            type="button"
            onClick={refreshUsersFromServer}
            disabled={loading}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar Fila</span>
          </button>
          {isMaster && (
            <button
              type="button"
              onClick={handleSyncToDrive}
              disabled={loading || !effectiveGasUrl}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Cloud className="w-3.5 h-3.5 text-emerald-400" />
              <span>Sincronizar Drive/Sheets</span>
            </button>
          )}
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
              const isPasswordOnlyRequest =
                acc.status === 'ativo' && Boolean(acc.passwordPendingApproval) && !acc.pendingColaboradorData;
              const isAwaitingUserFirstAccess =
                acc.status === 'pendente' &&
                Boolean(acc.allowFirstAccessPassword) &&
                !acc.passwordPendingApproval &&
                !acc.hasPassword &&
                !acc.pendingColaboradorData;
              const colabData = acc.pendingColaboradorData;
              const isExpanded = expandedPendingId === acc.id;
              return (
                <div
                  key={acc.id}
                  className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/70 transition"
                >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <UserAvatar
                      name={acc.name}
                      role={targetRole}
                      avatar={acc.avatar}
                      className="w-10 h-10 rounded-xl border border-slate-200 shrink-0 mt-0.5"
                    />
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-sm text-slate-900">{acc.name}</span>
                        {colabData && (
                          <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                            Ficha Completa RH
                          </span>
                        )}
                        {acc.passwordPendingApproval && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold">
                            {isPasswordOnlyRequest
                              ? 'Nova senha aguardando aceite'
                              : 'Senha de 1º acesso enviada'}
                          </span>
                        )}
                        {isAwaitingUserFirstAccess && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 text-[10px] font-bold">
                            Aguardando usuário criar senha
                          </span>
                        )}
                        {!acc.hasPassword && !acc.passwordPendingApproval && colabData && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                            Sem senha (Admin define)
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 font-mono">
                        <span>Login: {acc.name}</span>
                        {acc.email && <span>• {acc.email}</span>}
                        {acc.phone && <span>• {acc.phone}</span>}
                      </div>
                      <div className="text-xs text-slate-600 flex flex-wrap items-center gap-3">
                        <span>
                          Perfil:{' '}
                          <strong className="text-indigo-700">
                            {ROLE_LABELS[acc.requestedRole || acc.role]}
                          </strong>
                          {colabData?.jobTitle ? ` (${colabData.jobTitle})` : ''}
                        </span>
                        {acc.inviteCodeUsed && (
                          <span className="font-mono text-slate-500">
                            Convite: {acc.inviteCodeUsed}
                          </span>
                        )}
                        <span className="font-mono tabular-nums text-slate-400">
                          {new Date(acc.passwordRequestedAt || acc.createdAt).toLocaleString('pt-BR')}
                        </span>
                        {colabData && (
                          <button
                            type="button"
                            onClick={() => setExpandedPendingId(isExpanded ? null : acc.id)}
                            className="text-indigo-700 hover:underline font-semibold"
                          >
                            {isExpanded ? 'Ocultar ficha' : 'Ver ficha completa'}
                          </button>
                        )}
                      </div>
                      {acc.accessNotes && !colabData && (
                        <p className="text-xs text-slate-500 italic">Obs.: {acc.accessNotes}</p>
                      )}
                    </div>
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
                      {assignableRoles.map((r) => (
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

                    {STAFF_ROLES.includes(targetRole) &&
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

                    {isPasswordOnlyRequest ? (
                      <>
                        <button
                          type="button"
                          disabled={processingUserId === acc.id}
                          onClick={() => handleReview(acc, 'aprovar_senha')}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Aceitar Nova Senha</span>
                        </button>
                        <button
                          type="button"
                          disabled={processingUserId === acc.id}
                          onClick={() => handleReview(acc, 'recusar_senha')}
                          className="px-3 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Recusar Senha</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={processingUserId === acc.id}
                          onClick={() =>
                            setPasswordModalTarget({
                              existingAccount: acc,
                              name: acc.name,
                              email: acc.email,
                              phone: acc.phone,
                              role: targetRole,
                              avatar: acc.avatar,
                              colaboradorId: acc.colaboradorId,
                            })
                          }
                          className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0 disabled:opacity-50"
                          title="Definir senha manualmente para este usuário"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Definir Senha</span>
                        </button>

                        {!isAwaitingUserFirstAccess && (
                          <button
                            type="button"
                            disabled={processingUserId === acc.id}
                            onClick={() => handleReview(acc, 'aprovar')}
                            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {colabData
                                ? 'Aprovar & Criar Ficha RH'
                                : acc.passwordPendingApproval
                                ? 'Aceitar Senha & Aprovar'
                                : 'Aprovar Acesso'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={processingUserId === acc.id}
                          onClick={() => handleReview(acc, 'rejeitar')}
                          className="px-3 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Recusar</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {colabData && isExpanded && (
                  <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-500 block">CPF / RG</span>
                      <span className="font-mono text-slate-800">
                        {colabData.cpf || '—'} {colabData.rg ? `• RG: ${colabData.rg}` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-500 block">Nascimento</span>
                      <span className="text-slate-800">{colabData.birthDate || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-500 block">Departamento / Regime</span>
                      <span className="text-slate-800">
                        {colabData.department || '—'} • {colabData.contractType || '—'}
                      </span>
                    </div>
                    {colabData.pixKey && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">Chave PIX</span>
                        <span className="font-mono text-slate-800 break-all">{colabData.pixKey}</span>
                      </div>
                    )}
                    {colabData.bankInfo && (
                      <div className="sm:col-span-2">
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">Dados Bancários</span>
                        <span className="text-slate-800">{colabData.bankInfo}</span>
                      </div>
                    )}
                    {colabData.notes && (
                      <div className="sm:col-span-3">
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">Observações</span>
                        <span className="text-slate-700">{colabData.notes}</span>
                      </div>
                    )}
                    {colabData.signatureDataUrl && (
                      <div className="sm:col-span-3">
                        <span className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                          Assinatura Digital Enviada
                        </span>
                        <img
                          src={colabData.signatureDataUrl}
                          alt="Assinatura enviada"
                          className="h-12 bg-white border border-slate-200 rounded-lg px-2 py-1 object-contain"
                        />
                      </div>
                    )}
                  </div>
                )}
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

        <form onSubmit={handleCreateInvite} className="space-y-3">
          {/* Tipo de Link */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setInviteType('colaborador_completo');
                setInviteLabel('Cadastro Completo de Colaborador');
                if (inviteRole === 'aluno' || inviteRole === 'familia') {
                  setInviteRole('professor');
                  setInviteDepartment('Pedagógico');
                }
              }}
              className={`p-3 rounded-xl border text-left transition ${
                inviteType === 'colaborador_completo'
                  ? 'bg-indigo-50 border-indigo-400 text-indigo-950'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <p className="font-bold">Cadastro Completo de Colaborador (Ficha RH + Login)</p>
              <p className="text-[11px] opacity-80 mt-0.5">
                Coleta foto, CPF, RG, nascimento, cargo, PIX, banco, assinatura e senha de 1º acesso.
              </p>
            </button>
            <button
              type="button"
              onClick={() => {
                setInviteType('acesso_simples');
                setInviteLabel('Cadastro Rápido de Usuário');
                if (inviteRole === 'diretor' || inviteRole === 'socio') {
                  setInviteRole('aluno');
                }
              }}
              className={`p-3 rounded-xl border text-left transition ${
                inviteType === 'acesso_simples'
                  ? 'bg-indigo-50 border-indigo-400 text-indigo-950'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <p className="font-bold">Cadastro Rápido de Acesso (Alunos, Famílias ou Equipe)</p>
              <p className="text-[11px] opacity-80 mt-0.5">
                Coleta apenas nome completo (login), contato, perfil e senha para aprovação.
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
              Descrição do Convite
            </label>
            <input
              type="text"
              required
              value={inviteLabel}
              onChange={(e) => setInviteLabel(e.target.value)}
              placeholder={
                inviteType === 'colaborador_completo'
                  ? 'Ex: Admissão Professor de Inglês'
                  : 'Ex: Cadastro Alunos 2026'
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
              Perfil Padrão
            </label>
            <select
              value={inviteRole}
              onChange={(e) => {
                const next = e.target.value as UserProfile['role'];
                setInviteRole(next);
                setInviteDepartment(defaultDepartmentForRole(next));
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {inviteRoleOptions.map((r) => (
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

          {inviteType === 'colaborador_completo' && (
            <>
              <div className="sm:col-span-6">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                  Cargo / Função sugerida (opcional)
                </label>
                <input
                  type="text"
                  value={inviteJobTitle}
                  onChange={(e) => setInviteJobTitle(e.target.value)}
                  placeholder="Ex: Professor(a) de Robótica, Auxiliar Administrativo..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                  Departamento padrão
                </label>
                <select
                  value={inviteDepartment}
                  onChange={(e) =>
                    setInviteDepartment(e.target.value as Colaborador['department'])
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="Pedagógico">Pedagógico</option>
                  <option value="Secretaria">Secretaria</option>
                  <option value="Comercial">Comercial</option>
                  <option value="Marketing">Marketing</option>
                  <option value="Financeiro">Financeiro</option>
                  <option value="Direção">Direção</option>
                  <option value="Operacional & Manutenção">Operacional &amp; Manutenção</option>
                  <option value="Geral">Geral</option>
                </select>
              </div>
            </>
          )}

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
                  const isFullColab = inv.inviteType === 'colaborador_completo';
                  const whatsappText = isFullColab
                    ? `Olá! Acesse o link abaixo para preencher seu cadastro completo de colaborador (foto, documentos, PIX e senha de acesso) na ${schoolName}:\n${fullLink}\n\nLembre-se: seu nome completo será seu usuário de login. Após enviar, aguarde minha aprovação!`
                    : `Olá! Acesse o link abaixo para criar seu login no sistema da ${schoolName}:\n${fullLink}\n\nApós concluir o cadastro, aguarde a liberação do Administrador.`;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-semibold text-slate-900">{inv.label}</p>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              isFullColab
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {isFullColab ? 'Ficha Completa RH' : 'Acesso Rápido'}
                          </span>
                        </div>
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
              {otherAccounts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Nenhum usuário encontrado.
                  </td>
                </tr>
              ) : otherAccounts.map((acc) => {
                const isEditingLinks = editingLinksUserId === acc.id;
                const isSelf = Boolean(currentUserId && acc.id === currentUserId);
                const isOnlyActiveMaster =
                  acc.role === 'master' &&
                  acc.status === 'ativo' &&
                  userAccounts.filter((u) => u.role === 'master' && u.status === 'ativo').length <= 1;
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

                const isLockedMasterForDirector = !isMaster && acc.role === 'master';

                return (
                <React.Fragment key={acc.id}>
                <tr className={`hover:bg-slate-50/70 ${isSelf ? 'bg-indigo-50/30' : ''}`}>
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        name={acc.name}
                        role={acc.role}
                        avatar={acc.avatar}
                        className={`w-8 h-8 border border-slate-200 shrink-0 ${
                          acc.role === 'master' ? 'rounded-lg' : 'rounded-full'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-semibold text-slate-900">{acc.name}</p>
                          {isSelf && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                              Você
                            </span>
                          )}
                          {acc.role === 'master' && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 text-indigo-200 text-[10px] font-bold">
                              Logo do Sistema
                            </span>
                          )}
                          {acc.needsSetup && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                              Senha padrão
                            </span>
                          )}
                        </div>
                        <p className="font-mono text-[11px] text-slate-500">
                          {acc.email || 'Sem e-mail (login por nome)'}
                          {acc.phone ? ` • ${acc.phone}` : ''}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-4">
                    {isLockedMasterForDirector ? (
                      <span className="inline-block px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold">
                        {ROLE_LABELS.master}
                      </span>
                    ) : (
                      <select
                        value={acc.role}
                        disabled={processingUserId === acc.id || isOnlyActiveMaster}
                        title={isOnlyActiveMaster ? 'Único Administrador ativo' : 'Alterar perfil'}
                        onChange={(e) =>
                          handleReview(
                            acc,
                            'alterar_perfil',
                            e.target.value as UserProfile['role']
                          )
                        }
                        className="px-2 py-1 border border-slate-200 rounded-lg text-xs bg-white font-medium text-slate-800 disabled:bg-slate-100 disabled:text-slate-500"
                      >
                        {assignableRoles.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    )}
                    {Array.isArray(acc.secondaryRoles) && acc.secondaryRoles.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {acc.secondaryRoles.map((sr) => (
                          <span
                            key={sr}
                            className="inline-block px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold"
                          >
                            + {ROLE_LABELS[sr] || sr}
                          </span>
                        ))}
                      </div>
                    )}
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
                    {isLockedMasterForDirector ? (
                      <span className="text-[11px] text-slate-400 font-medium">Exclusivo Admin</span>
                    ) : (
                    <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={processingUserId === acc.id}
                        onClick={() =>
                          setPasswordModalTarget({
                            existingAccount: acc,
                            name: acc.name,
                            email: acc.email,
                            phone: acc.phone,
                            role: acc.role,
                            avatar: acc.avatar,
                            colaboradorId: acc.colaboradorId,
                          })
                        }
                        className="px-2.5 py-1.5 bg-slate-900 hover:bg-indigo-700 text-white rounded-lg font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
                        title="Definir, redefinir ou liberar senha para 1º acesso"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>{acc.hasPassword === false ? 'Definir Senha' : 'Senha'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={processingUserId === acc.id}
                        onClick={() => openEditUserModal(acc)}
                        className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                        title="Editar foto, nome, e-mail, telefone ou senha"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Editar</span>
                      </button>

                      {!isSelf && (
                        acc.status === 'ativo' ? (
                          <button
                            type="button"
                            disabled={processingUserId === acc.id}
                            onClick={() => handleReview(acc, 'bloquear')}
                            className="px-2.5 py-1.5 bg-white hover:bg-amber-50 text-amber-800 border border-amber-200 rounded-lg font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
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
                        )
                      )}

                      {!isSelf && !isOnlyActiveMaster && (
                        confirmDeleteUserId === acc.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={processingUserId === acc.id}
                              onClick={() => handleDeleteUser(acc)}
                              className="px-2 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUserId(null)}
                              className="px-1.5 py-1 text-slate-500 text-[11px]"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={processingUserId === acc.id}
                            onClick={() => setConfirmDeleteUserId(acc.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 transition"
                            title="Excluir conta permanentemente"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                    </div>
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
                        {STAFF_ROLES.includes(acc.role) && (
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

      {/* Edit User / Admin Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={handleSaveUserEdit}
            className="bg-white rounded-2xl max-w-md w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto subtle-scrollbar p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    {editingUser.role === 'master' ? 'Editar Administrador' : 'Editar Usuário'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Altere dados de acesso, contato ou redefina a senha
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingUser(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* Foto do perfil ou logo do sistema para Admin */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3">
                <UserAvatar
                  name={editName || editingUser.name}
                  role={editRole}
                  avatar={editAvatar}
                  className={`w-12 h-12 border border-slate-200 shrink-0 ${
                    editRole === 'master' ? 'rounded-xl' : 'rounded-full'
                  }`}
                  textClassName="text-base"
                />
                {editRole === 'master' ? (
                  <div className="min-w-0">
                    <p className="font-bold text-slate-800">Logo do Sistema (Admin)</p>
                    <p className="text-[11px] text-slate-500">
                      Quando o Admin do Sistema entra, o logo oficial do sistema é exibido no lugar da foto.
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="font-bold text-slate-800">
                      {editRole === 'diretor' ? 'Foto do Diretor(a)' : 'Foto do Usuário'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer px-2.5 py-1 bg-white hover:bg-indigo-50 border border-slate-300 hover:border-indigo-300 text-slate-700 hover:text-indigo-700 rounded-lg font-semibold inline-flex items-center gap-1 transition">
                        <Camera className="w-3.5 h-3.5" />
                        <span>{editAvatar ? 'Trocar foto' : 'Enviar foto'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (!f) return;
                            try {
                              const compressed = await compressSquareAvatarFile(f);
                              setEditAvatar(compressed);
                              setEditError(null);
                            } catch (err: any) {
                              setEditError(err?.message || 'Erro ao carregar foto.');
                            }
                          }}
                        />
                      </label>
                      {editAvatar && (
                        <button
                          type="button"
                          onClick={() => setEditAvatar('')}
                          className="px-2 py-1 text-rose-600 hover:bg-rose-50 rounded-lg font-semibold"
                        >
                          Remover
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Nome completo</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  disabled={savingEdit}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">E-mail de login (opcional)</label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  disabled={savingEdit}
                  placeholder="email@escola.com.br"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    disabled={savingEdit}
                    placeholder="(11) 99999-9999"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Perfil de acesso</label>
                  <select
                    value={editRole}
                    disabled={
                      savingEdit ||
                      (editingUser.role === 'master' &&
                        editingUser.status === 'ativo' &&
                        userAccounts.filter((u) => u.role === 'master' && u.status === 'ativo').length <= 1)
                    }
                    onChange={(e) => {
                      const next = e.target.value as UserProfile['role'];
                      setEditRole(next);
                      setEditSecondaryRoles((prev) => prev.filter((r) => r !== next));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    {assignableRoles.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {editRole !== 'master' && editRole !== 'aluno' && editRole !== 'familia' && (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Funções acumuladas <span className="font-normal text-slate-400">(opcional — soma os acessos)</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {secondaryRoleOptions
                      .filter((r) => r !== editRole)
                      .map((r) => {
                        const checked = editSecondaryRoles.includes(r);
                        return (
                          <button
                            key={r}
                            type="button"
                            disabled={savingEdit}
                            onClick={() =>
                              setEditSecondaryRoles((prev) =>
                                prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]
                              )
                            }
                            className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition ${
                              checked
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                            }`}
                          >
                            {checked ? '✓ ' : '+ '}
                            {ROLE_LABELS[r]}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center gap-1.5 text-slate-700 font-bold">
                  <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                  <span>
                    {editingUser.needsSetup
                      ? 'Definir senha definitiva (recomendado)'
                      : 'Redefinir senha (opcional)'}
                  </span>
                </div>
                <div className="relative">
                  <input
                    type={showEditPassword ? 'text' : 'password'}
                    value={editNewPassword}
                    onChange={(e) => setEditNewPassword(e.target.value)}
                    disabled={savingEdit}
                    placeholder="Deixe em branco para manter a senha atual"
                    className="w-full px-3 py-2 pr-9 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword((v) => !v)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showEditPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {editNewPassword && (
                  <input
                    type={showEditPassword ? 'text' : 'password'}
                    value={editConfirmPassword}
                    onChange={(e) => setEditConfirmPassword(e.target.value)}
                    disabled={savingEdit}
                    placeholder="Confirmar nova senha"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                )}
              </div>
            </div>

            {editError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium flex items-center gap-2">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 disabled:opacity-60"
              >
                {savingEdit && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{savingEdit ? 'Salvando...' : 'Salvar Alterações'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Cadastrar Novo Usuário / Diretor */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={handleCreateUserSubmit}
            className="bg-white rounded-2xl max-w-md w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto subtle-scrollbar p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    {createRole === 'diretor' ? 'Cadastrar Diretor(a) da Escola' : 'Cadastrar Novo Usuário'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {createRole === 'diretor'
                      ? 'Acessa todas as áreas da escola, exceto o motor de banco de dados'
                      : 'Conta criada já ativa com login e senha próprios'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={savingCreate}
                onClick={() => setShowCreateModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3">
                <UserAvatar
                  name={createName || 'Novo Usuário'}
                  role={createRole}
                  avatar={createAvatar}
                  className={`w-12 h-12 border border-slate-200 shrink-0 ${
                    createRole === 'master' ? 'rounded-xl' : 'rounded-full'
                  }`}
                  textClassName="text-base"
                />
                {createRole === 'master' ? (
                  <div className="min-w-0">
                    <p className="font-bold text-slate-800">Logo do Sistema (Admin)</p>
                    <p className="text-[11px] text-slate-500">
                      O Admin do Sistema usa o logo oficial no lugar da foto pessoal.
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="font-bold text-slate-800">
                      {createRole === 'diretor' ? 'Foto do Diretor(a)' : 'Foto do Usuário (opcional)'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer px-2.5 py-1 bg-white hover:bg-indigo-50 border border-slate-300 hover:border-indigo-300 text-slate-700 hover:text-indigo-700 rounded-lg font-semibold inline-flex items-center gap-1 transition">
                        <Camera className="w-3.5 h-3.5" />
                        <span>{createAvatar ? 'Trocar foto' : 'Enviar foto'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (!f) return;
                            try {
                              const compressed = await compressSquareAvatarFile(f);
                              setCreateAvatar(compressed);
                              setCreateError(null);
                            } catch (err: any) {
                              setCreateError(err?.message || 'Erro ao carregar foto.');
                            }
                          }}
                        />
                      </label>
                      {createAvatar && (
                        <button
                          type="button"
                          onClick={() => setCreateAvatar('')}
                          className="px-2 py-1 text-rose-600 hover:bg-rose-50 rounded-lg font-semibold"
                        >
                          Remover
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Cargo / Perfil de acesso principal *</label>
                <select
                  value={createRole}
                  disabled={savingCreate}
                  onChange={(e) => {
                    const next = e.target.value as UserProfile['role'];
                    setCreateRole(next);
                    setCreateSecondaryRoles((prev) => prev.filter((r) => r !== next));
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white font-semibold"
                >
                  {assignableRoles.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              {createRole !== 'master' && createRole !== 'aluno' && createRole !== 'familia' && (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Funções acumuladas <span className="font-normal text-slate-400">(opcional — ex: Sócio + Diretor + Professor)</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {secondaryRoleOptions
                      .filter((r) => r !== createRole)
                      .map((r) => {
                        const checked = createSecondaryRoles.includes(r);
                        return (
                          <button
                            key={r}
                            type="button"
                            disabled={savingCreate}
                            onClick={() =>
                              setCreateSecondaryRoles((prev) =>
                                prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]
                              )
                            }
                            className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition ${
                              checked
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                            }`}
                          >
                            {checked ? '✓ ' : '+ '}
                            {ROLE_LABELS[r]}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              <div>
                <label className="font-bold text-slate-700 block mb-1">Nome completo *</label>
                <input
                  type="text"
                  required
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  disabled={savingCreate}
                  placeholder={createRole === 'diretor' ? 'Nome do Diretor(a)' : 'Nome do usuário'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">E-mail de login (opcional)</label>
                  <input
                    type="email"
                    value={createEmail}
                    onChange={(e) => setCreateEmail(e.target.value)}
                    disabled={savingCreate}
                    placeholder="email@escola.com.br"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    value={createPhone}
                    onChange={(e) => setCreatePhone(e.target.value)}
                    disabled={savingCreate}
                    placeholder="(11) 99999-9999"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-700">
                    Senha de acesso {createRole === 'master' || createPasswordMode === 'define_now' ? '*' : ''}
                  </label>
                  {(createRole === 'master' || createPasswordMode === 'define_now') && (
                    <button
                      type="button"
                      onClick={() => {
                        const gen = generateStrongPassword(10);
                        setCreatePassword(gen);
                        setCreateConfirmPassword(gen);
                        setShowCreatePassword(true);
                      }}
                      className="text-[11px] font-bold text-indigo-600 hover:underline"
                    >
                      Gerar senha forte
                    </button>
                  )}
                </div>

                {createRole !== 'master' && (
                  <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl border border-slate-200 gap-1">
                    <button
                      type="button"
                      onClick={() => setCreatePasswordMode('define_now')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition ${
                        createPasswordMode === 'define_now'
                          ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                          : 'text-slate-600'
                      }`}
                    >
                      Definir agora
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatePasswordMode('first_access');
                        setCreatePassword('');
                        setCreateConfirmPassword('');
                      }}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition ${
                        createPasswordMode === 'first_access'
                          ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                          : 'text-slate-600'
                      }`}
                    >
                      Define no 1º acesso
                    </button>
                  </div>
                )}

                {createRole === 'master' || createPasswordMode === 'define_now' ? (
                  <>
                    <div className="relative">
                      <input
                        type={showCreatePassword ? 'text' : 'password'}
                        required
                        value={createPassword}
                        onChange={(e) => setCreatePassword(e.target.value)}
                        disabled={savingCreate}
                        placeholder="Mínimo 6 caracteres"
                        className="w-full px-3 py-2 pr-9 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCreatePassword((v) => !v)}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                      >
                        {showCreatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <input
                      type={showCreatePassword ? 'text' : 'password'}
                      required
                      value={createConfirmPassword}
                      onChange={(e) => setCreateConfirmPassword(e.target.value)}
                      disabled={savingCreate}
                      placeholder="Confirmar senha"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </>
                ) : (
                  <p className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
                    O usuário entrará na tela de login usando o próprio <strong>nome</strong>, clicará em <strong>&quot;1º acesso / definir senha&quot;</strong> e a conta só será liberada após você aceitar.
                  </p>
                )}
              </div>
            </div>

            {createError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium flex items-center gap-2">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                disabled={savingCreate}
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingCreate}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs disabled:opacity-50"
              >
                {savingCreate ? 'Cadastrando...' : 'Criar Conta'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Quick Define / Reset Password Modal */}
      {passwordModalTarget && (
        <UserPasswordModal
          target={passwordModalTarget}
          schoolName={schoolName}
          isSelf={Boolean(
            currentUserId && passwordModalTarget.existingAccount?.id === currentUserId
          )}
          onClose={() => setPasswordModalTarget(null)}
          onSaved={({ userAccounts: nextAccounts, message }) => {
            onUpdateAuthCollections({ userAccounts: nextAccounts });
            onNotify(message, 'success');
          }}
        />
      )}
    </div>
  );
};
