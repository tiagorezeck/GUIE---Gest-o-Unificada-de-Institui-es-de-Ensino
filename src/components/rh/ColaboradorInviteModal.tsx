import React, { useState } from 'react';
import {
  Link2,
  X,
  Copy,
  Check,
  MessageSquare,
  Trash2,
  UserPlus,
  RefreshCw,
} from 'lucide-react';
import { Colaborador, InviteLinkRecord, UserProfile } from '../../types';
import {
  createInviteLink,
  deleteInviteLink,
  toggleInviteLinkActive,
} from '../../services/authService';
import { ROLE_DISPLAY_LABELS } from '../shared/UserAvatar';
import { defaultDepartmentForRole } from '../../utils/passwordHelper';

interface ColaboradorInviteModalProps {
  schoolName: string;
  currentUserRole: string;
  inviteLinks: InviteLinkRecord[];
  targetColaborador?: Colaborador | null;
  onClose: () => void;
  onInvitesUpdated: (inviteLinks: InviteLinkRecord[]) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const ColaboradorInviteModal: React.FC<ColaboradorInviteModalProps> = ({
  schoolName,
  currentUserRole,
  inviteLinks,
  targetColaborador,
  onClose,
  onInvitesUpdated,
  onNotify,
}) => {
  const isMaster = currentUserRole === 'master';
  const roleOptions: UserProfile['role'][] = [
    ...(isMaster ? (['socio', 'diretor'] as UserProfile['role'][]) : []),
    'professor',
    'instrutor',
    'secretaria',
    'comercial',
    'marketing',
    'limpeza',
    'freelancer',
  ];

  const initialRole: UserProfile['role'] =
    targetColaborador?.role && roleOptions.includes(targetColaborador.role as UserProfile['role'])
      ? (targetColaborador.role as UserProfile['role'])
      : 'professor';

  const [label, setLabel] = useState(
    targetColaborador
      ? `Completar Ficha — ${targetColaborador.name}`
      : 'Cadastro Completo de Colaborador'
  );
  const [defaultRole, setDefaultRole] = useState<UserProfile['role']>(initialRole);
  const [jobTitle, setJobTitle] = useState(targetColaborador?.jobTitle || '');
  const [department, setDepartment] = useState<Colaborador['department']>(
    targetColaborador?.department || defaultDepartmentForRole(initialRole)
  );
  const [allowRoleSelection, setAllowRoleSelection] = useState(!targetColaborador);
  const [expiresInDays, setExpiresInDays] = useState(15);
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lastCreated, setLastCreated] = useState<InviteLinkRecord | null>(null);

  const buildUrl = (code: string) => {
    if (typeof window === 'undefined') return `/?convite=${code}`;
    const u = new URL(window.location.origin);
    u.searchParams.set('convite', code);
    return u.toString();
  };

  const buildWaMessage = (inv: InviteLinkRecord) => {
    const link = buildUrl(inv.code);
    return (
      `Olá! Acesse o link abaixo para preencher seu cadastro completo de colaborador na ${schoolName} (foto, documentos, PIX, assinatura e senha de acesso):\n\n` +
      `🔗 ${link}\n\n` +
      `Seu nome completo será usado como login. Assim que enviar, vou revisar e aprovar seu acesso!`
    );
  };

  const handleCopy = async (text: string, id: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2200);
      onNotify(msg, 'success');
    } catch {
      onNotify('Copie o link exibido manualmente.', 'info');
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await createInviteLink({
        inviteType: 'colaborador_completo',
        label: label.trim() || 'Cadastro Completo de Colaborador',
        defaultRole,
        defaultJobTitle: jobTitle.trim() || undefined,
        defaultDepartment: department,
        targetColaboradorId: targetColaborador?.id || undefined,
        allowRoleSelection,
        expiresInDays: expiresInDays > 0 ? expiresInDays : undefined,
      });
      onInvitesUpdated(res.inviteLinks);
      setLastCreated(res.invite);
      onNotify(res.message, 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Erro ao gerar link de cadastro.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const colabLinks = inviteLinks.filter((i) => i.inviteType === 'colaborador_completo');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/55 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !creating) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[calc(100dvh-1.5rem)] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Pinned Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <Link2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-slate-900 truncate">
                {targetColaborador
                  ? `Enviar Link p/ ${targetColaborador.name} Completar Ficha`
                  : 'Link de Cadastro Completo do Colaborador'}
              </h3>
              <p className="text-[11px] text-slate-500">
                O colaborador preenche os próprios dados (foto, CPF, PIX, senha) e você aprova antes de liberar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto subtle-scrollbar p-5 space-y-5 text-xs">
          {lastCreated && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5">
              <p className="font-bold text-emerald-900 text-xs">
                Link pronto para enviar ({lastCreated.code}):
              </p>
              <p className="font-mono text-[11px] bg-white border border-emerald-200 rounded-lg px-3 py-2 text-slate-800 break-all">
                {buildUrl(lastCreated.code)}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      buildUrl(lastCreated.code),
                      `new-link`,
                      'Link copiado!'
                    )
                  }
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold inline-flex items-center gap-1.5"
                >
                  {copiedId === 'new-link' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Copiar Link</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      buildWaMessage(lastCreated),
                      `new-wa`,
                      'Mensagem pronta para WhatsApp copiada!'
                    )
                  }
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold inline-flex items-center gap-1.5"
                >
                  {copiedId === 'new-wa' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <MessageSquare className="w-3.5 h-3.5" />
                  )}
                  <span>Copiar p/ WhatsApp</span>
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleGenerate} className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <p className="font-bold text-slate-800 text-xs">Gerar novo link</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-600 mb-1">Descrição</label>
                <input
                  type="text"
                  required
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">Perfil / Cargo padrão</label>
                <select
                  value={defaultRole}
                  onChange={(e) => {
                    const next = e.target.value as UserProfile['role'];
                    setDefaultRole(next);
                    setDepartment(defaultDepartmentForRole(next));
                  }}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                >
                  {roleOptions.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_DISPLAY_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">Departamento</label>
                <select
                  value={department}
                  onChange={(e) =>
                    setDepartment(e.target.value as Colaborador['department'])
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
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

              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Função sugerida (opcional)
                </label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Ex: Professor de Inglês"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">Validade (dias)</label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowRoleSelection}
                  onChange={(e) => setAllowRoleSelection(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>Permitir escolher outro cargo na ficha</span>
              </label>

              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {creating ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UserPlus className="w-3.5 h-3.5" />
                )}
                <span>{creating ? 'Gerando...' : 'Gerar Link'}</span>
              </button>
            </div>
          </form>

          {/* Existing collaborator links */}
          <div className="space-y-2">
            <p className="font-bold text-slate-700">
              Links de Cadastro Completo Ativos ({colabLinks.length})
            </p>
            {colabLinks.length === 0 ? (
              <p className="p-4 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
                Nenhum link de ficha completa gerado ainda.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {colabLinks.map((inv) => {
                  const link = buildUrl(inv.code);
                  return (
                    <div
                      key={inv.id}
                      className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900">{inv.label}</span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              inv.active
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {inv.active ? 'Ativo' : 'Pausado'}
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono">
                            {inv.usageCount || 0} envio(s)
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono truncate">{link}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleCopy(link, `l-${inv.id}`, 'Link copiado!')}
                          className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg font-semibold inline-flex items-center gap-1"
                        >
                          {copiedId === `l-${inv.id}` ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>Copiar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              buildWaMessage(inv),
                              `w-${inv.id}`,
                              'Mensagem para WhatsApp copiada!'
                            )
                          }
                          className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg font-semibold inline-flex items-center gap-1"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await toggleInviteLinkActive(inv.id, !inv.active);
                            onInvitesUpdated(res.inviteLinks);
                          }}
                          className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                        >
                          {inv.active ? 'Pausar' : 'Ativar'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await deleteInviteLink(inv.id);
                            onInvitesUpdated(res.inviteLinks);
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                          title="Excluir link"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Pinned Footer */}
        <div className="shrink-0 px-5 py-3 border-t border-slate-100 bg-slate-50/80 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
