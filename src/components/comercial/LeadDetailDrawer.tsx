import React, { useState } from 'react';
import {
  X,
  User,
  Phone,
  Mail,
  Calendar,
  MessageSquare,
  DollarSign,
  Clock,
  UserCheck,
  Send,
  PlusCircle,
  CheckCircle,
  FileText,
  TrendingUp,
} from 'lucide-react';
import { Lead, LeadStage, ClassItem, UserProfile } from '../../types';
import { buildWhatsAppUrl, openExternalUrl } from '../../utils/externalLink';
import { useSchoolStore } from '../../services/store';

interface LeadDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  lead: Lead | null;
  classes?: ClassItem[];
  currentUser?: UserProfile;
  onUpdateStage?: (id: string, stage: LeadStage) => void;
  onUpdateLead?: (id: string, updates: Partial<Lead>) => void;
  onAddInteraction?: (
    leadId: string,
    interaction: {
      date: string;
      type: 'Ligação' | 'WhatsApp' | 'E-mail' | 'Visita Presencial' | 'Reunião Online';
      notes: string;
      user: string;
    }
  ) => void;
  onOpenConversionModal?: (lead: Lead) => void;
  onOpenScheduleModal?: (lead: Lead) => void;
  onOpenWhatsApp?: (recipient: string, phone: string, email: string, message: string) => void;
}

export const LeadDetailDrawer: React.FC<LeadDetailDrawerProps> = ({
  isOpen,
  onClose,
  lead,
  classes = [],
  currentUser,
  onUpdateStage,
  onUpdateLead,
  onAddInteraction,
  onOpenConversionModal,
  onOpenScheduleModal,
  onOpenWhatsApp,
}) => {
  const store = useSchoolStore();
  const [newInteractionType, setNewInteractionType] = useState<
    'WhatsApp' | 'Ligação' | 'E-mail' | 'Visita Presencial' | 'Reunião Online'
  >('WhatsApp');
  const [newInteractionNotes, setNewInteractionNotes] = useState('');

  if (!isOpen || !lead) return null;

  const sellerSet = new Set<string>();
  if (lead.assignedTo?.trim()) sellerSet.add(lead.assignedTo.trim());
  if (currentUser?.name?.trim()) sellerSet.add(currentUser.name.trim());
  (store.userAccounts || []).forEach((acc) => {
    if (acc.status === 'ativo' && acc.name?.trim()) sellerSet.add(acc.name.trim());
  });
  (store.colaboradores || []).forEach((col) => {
    if (col.status !== 'Desligado' && col.name?.trim()) sellerSet.add(col.name.trim());
  });
  const SELLERS = sellerSet.size > 0 ? Array.from(sellerSet) : ['Equipe Comercial'];

  // Permissions check:
  // - Gestor or Master can transfer ANY lead
  // - A regular seller can ONLY transfer a lead if they are currently assigned to it
  const isMasterOrGestor =
    !currentUser ||
    currentUser.role === 'master' ||
    currentUser.role === 'socio' ||
    currentUser.role === 'diretor' ||
    (currentUser.secondaryRoles || []).some((r) => r === 'socio' || r === 'diretor');
  const isAssignedSeller = currentUser?.name === lead.assignedTo;
  const canTransfer = isMasterOrGestor || isAssignedSeller;

  const handleSellerChange = (newSeller: string) => {
    if (!canTransfer || !onUpdateLead) return;
    const oldSeller = lead.assignedTo;
    onUpdateLead(lead.id, { assignedTo: newSeller });

    if (onAddInteraction) {
      onAddInteraction(lead.id, {
        date: new Date().toISOString().replace('T', ' ').slice(0, 16),
        type: 'Reunião Online',
        notes: `Lead transferido de "${oldSeller}" para "${newSeller}" por ${currentUser?.name || 'Gestor'}.`,
        user: currentUser?.name || 'Sistema',
      });
    }
  };

  const handleClassificationChange = (newClass: 'Frio' | 'Morno' | 'Quente') => {
    if (onUpdateLead) {
      onUpdateLead(lead.id, { classificacao: newClass });
    }
  };

  const handleAddInteraction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInteractionNotes.trim() || !onAddInteraction) return;

    onAddInteraction(lead.id, {
      date: new Date().toISOString().replace('T', ' ').slice(0, 16),
      type: newInteractionType,
      notes: newInteractionNotes.trim(),
      user: lead.assignedTo || 'Consultor Comercial',
    });

    setNewInteractionNotes('');
  };

  const handleWhatsApp = () => {
    const defaultMsg = `Olá ${lead.name}! Tudo bem? Sou da equipe da escola e gostaria de conversar sobre o curso de ${lead.courseOfInterest}.`;
    if (onOpenWhatsApp) {
      onOpenWhatsApp(lead.name, lead.phone, lead.email, defaultMsg);
    } else {
      const url = buildWhatsAppUrl(lead.phone, defaultMsg);
      if (url) openExternalUrl(url);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="w-full max-w-lg bg-white h-full shadow-2xl flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/30 text-indigo-400 flex items-center justify-center font-bold">
              <User className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base leading-tight">{lead.name}</h3>
                {lead.isMacro && (
                  <span className="px-1.5 py-0.5 rounded bg-purple-500/30 text-purple-300 border border-purple-400/30 text-[9px] font-black uppercase">
                    MACRO
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {lead.courseOfInterest} • Turno {lead.preferredShift}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs text-slate-700">
          {/* Macro Callout if applicable */}
          {lead.isMacro && (
            <div className="p-4 bg-gradient-to-br from-purple-50 to-indigo-50/60 rounded-2xl border border-purple-200 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-lg bg-purple-600 text-white flex items-center justify-center text-xs font-bold">
                    🏷️
                  </span>
                  <span className="font-black text-purple-900 text-xs uppercase tracking-tight">
                    Lead de Ação Macro (Massa)
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-purple-200/80 text-purple-900 text-[10px] font-bold">
                  Repick no Pós-Vendas
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                <div className="bg-white/80 p-2 rounded-xl border border-purple-100">
                  <span className="text-[10px] text-purple-700 font-bold block uppercase">Criança / Adolescente</span>
                  <p className="font-bold text-slate-900">{lead.childName || 'Não informado'}</p>
                  {lead.childAge && <span className="text-[10px] text-slate-500">{lead.childAge} anos</span>}
                </div>
                <div className="bg-white/80 p-2 rounded-xl border border-purple-100">
                  <span className="text-[10px] text-purple-700 font-bold block uppercase">Responsável</span>
                  <p className="font-bold text-slate-900">{lead.parentName || lead.name}</p>
                  <span className="text-[10px] text-slate-500">WhatsApp: {lead.phone}</span>
                </div>
              </div>
            </div>
          )}

          {/* Status, Temperature & Pipeline Value Card */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                  Etapa do Funil
                </span>
                {onUpdateStage ? (
                  <select
                    value={lead.stage}
                    onChange={(e) => onUpdateStage(lead.id, e.target.value as LeadStage)}
                    className="bg-white border border-slate-300 rounded-lg p-1.5 text-xs font-bold text-indigo-600 outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="novo">1. Novo Lead (Inbox)</option>
                    <option value="contato">2. Contato Inicial</option>
                    <option value="visita">3. Visita / Aula Experimental</option>
                    <option value="proposta">4. Proposta / Negociação</option>
                    <option value="matriculado">5. Matrícula Fechada</option>
                    <option value="perdido">6. Perdido / Desistência</option>
                  </select>
                ) : (
                  <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-indigo-100 text-indigo-800 uppercase">
                    {lead.stage}
                  </span>
                )}
              </div>

              <div className="text-right">
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                  Valor Previsto (Anuidade)
                </span>
                <span className="text-lg font-black font-mono text-emerald-600 tabular-nums">
                  R$ {lead.estimatedValue?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Temperature Classification (Frio, Morno, Quente) */}
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 uppercase">
                Classificação / Temperatura:
              </span>
              <div className="flex items-center gap-1.5">
                {(['Frio', 'Morno', 'Quente'] as const).map((temp) => {
                  const isSelected = lead.classificacao === temp;
                  return (
                    <button
                      key={temp}
                      type="button"
                      onClick={() => handleClassificationChange(temp)}
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold border transition flex items-center gap-1 shadow-2xs ${
                        isSelected
                          ? temp === 'Quente'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : temp === 'Morno'
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'bg-cyan-600 text-white border-cyan-600'
                          : 'bg-white text-slate-600 hover:bg-slate-100 border-slate-200'
                      }`}
                    >
                      <span>{temp === 'Quente' ? '🔥' : temp === 'Morno' ? '⚡' : '❄️'}</span>
                      <span>{temp}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quick Actions Bar */}
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={handleWhatsApp}
              className="p-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl font-semibold flex flex-col items-center justify-center gap-1 transition"
            >
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              <span className="text-[11px]">WhatsApp</span>
            </button>

            <button
              onClick={() => onOpenScheduleModal && onOpenScheduleModal(lead)}
              className="p-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl font-semibold flex flex-col items-center justify-center gap-1 transition"
            >
              <Calendar className="w-4 h-4 text-indigo-600" />
              <span className="text-[11px]">Agendar Visita</span>
            </button>

            <button
              onClick={() => onOpenConversionModal && onOpenConversionModal(lead)}
              className="p-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-semibold flex flex-col items-center justify-center gap-1 transition"
            >
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              <span className="text-[11px]">
                {lead.stage === 'matriculado' ? 'Divisão / Venda' : 'Matricular'}
              </span>
            </button>
          </div>

          {/* Fechamento & Divisão de Venda (quando ganho) */}
          {(lead.stage === 'matriculado' || (lead.closingSplits && lead.closingSplits.length > 0)) && (
            <div className="p-4 bg-emerald-50/70 rounded-2xl border border-emerald-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 block">
                    Venda Fechada & Envolvidos
                  </span>
                  <p className="text-[11px] text-emerald-700 font-semibold">
                    Valor Fechado: R${' '}
                    {(lead.closedValue || lead.estimatedValue || 0).toLocaleString('pt-BR', {
                      minimumFractionDigits: 2,
                    })}
                    {lead.closedAt ? ` • em ${lead.closedAt}` : ''}
                  </p>
                </div>
                {onOpenConversionModal && (
                  <button
                    type="button"
                    onClick={() => onOpenConversionModal(lead)}
                    className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-[10.5px] font-bold transition shadow-2xs"
                  >
                    Editar divisão
                  </button>
                )}
              </div>

              {lead.closingSplits && lead.closingSplits.length > 0 ? (
                <div className="space-y-1.5">
                  {lead.closingSplits.map((sp, idx) => (
                    <div
                      key={`${sp.name}-${idx}`}
                      className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-xl border border-emerald-100 text-[11px]"
                    >
                      <span className="font-bold text-slate-800">{sp.name}</span>
                      <span className="font-mono font-bold text-emerald-700">
                        {(sp.computedPercent ?? 0).toFixed(1)}% • R${' '}
                        {(sp.computedAmount ?? 0).toLocaleString('pt-BR', {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-emerald-700">
                  Responsável: <strong>{lead.assignedTo || lead.closedBy || 'Não definido'}</strong> — clique em &quot;Editar divisão&quot; para atribuir envolvidos e fatias (% ou R$).
                </p>
              )}
            </div>
          )}

          {/* Contact Details */}
          <div className="space-y-3">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500">
              Dados de Contato & Origem
            </h4>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  Telefone / WhatsApp:
                </span>
                <span className="font-semibold text-slate-900">{lead.phone}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  E-mail:
                </span>
                <span className="font-semibold text-slate-900">{lead.email || 'Não informado'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Canal de Captação:</span>
                <span className="font-semibold text-indigo-600">{lead.source}</span>
              </div>
              {lead.nextFollowUpDate && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-500" />
                    Próximo Follow-up:
                  </span>
                  <span className="font-bold text-amber-600 font-mono">
                    {lead.nextFollowUpDate}
                  </span>
                </div>
              )}

              {/* Transfer Lead Section */}
              <div className="pt-2 border-t border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 flex items-center gap-1.5 font-bold">
                    <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                    Transferir Lead / Vendedor:
                  </span>
                  {!canTransfer && (
                    <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      🔒 Restrito
                    </span>
                  )}
                </div>

                {canTransfer ? (
                  <select
                    value={lead.assignedTo || ''}
                    onChange={(e) => handleSellerChange(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                  >
                    {SELLERS.map((s) => (
                      <option key={s} value={s}>
                        {s} {s === lead.assignedTo ? '(Atual)' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="p-2 bg-slate-100 rounded-lg border border-slate-200 text-slate-600 font-medium">
                    <p className="font-bold text-slate-900">{lead.assignedTo}</p>
                    <p className="text-[10px] text-amber-700 mt-0.5">
                      Somente {lead.assignedTo} ou o Gestor pode reatribuir este lead.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Interaction Form */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500">
              Registrar Novo Atendimento
            </h4>
            <form onSubmit={handleAddInteraction} className="space-y-2">
              <div className="flex gap-2">
                <select
                  value={newInteractionType}
                  onChange={(e) => setNewInteractionType(e.target.value as any)}
                  className="bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs font-semibold"
                >
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Ligação">Ligação</option>
                  <option value="E-mail">E-mail</option>
                  <option value="Visita Presencial">Visita Presencial</option>
                  <option value="Reunião Online">Reunião Online</option>
                </select>
                <input
                  type="text"
                  placeholder="Resumo do contato realizado com o candidato..."
                  value={newInteractionNotes}
                  onChange={(e) => setNewInteractionNotes(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs font-medium outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <button
                  type="submit"
                  className="px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold flex items-center justify-center transition shadow-2xs"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>

          {/* Timeline of Interactions */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              Histórico & Timeline de Contatos ({lead.interactions?.length || 0})
            </h4>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {(!lead.interactions || lead.interactions.length === 0) ? (
                <div className="p-4 text-center text-slate-400 text-xs bg-slate-50 rounded-xl border border-dashed">
                  Nenhuma interação registrada ainda.
                </div>
              ) : (
                lead.interactions.map((it) => (
                  <div key={it.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span className="font-bold text-indigo-600">{it.type}</span>
                      <span className="font-mono">{it.date} • {it.user}</span>
                    </div>
                    <p className="text-slate-800 leading-relaxed font-medium">{it.notes}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 hover:bg-slate-100 rounded-xl font-semibold text-xs transition"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
