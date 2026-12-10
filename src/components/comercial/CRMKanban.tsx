import React, { useState, useMemo, useEffect } from 'react';
import {
  Inbox,
  Lock,
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar,
  CheckCircle,
  Clock,
  Sparkles,
  X,
  LayoutGrid,
  List,
  Phone,
  MessageSquare,
  DollarSign,
  User,
  UserCheck,
  TrendingUp,
  Tag,
} from 'lucide-react';
import {
  Lead,
  LeadStage,
  ClassItem,
  Course,
  Student,
  UserProfile,
  Colaborador,
  UserAccount,
  SaleParticipantSplit,
} from '../../types';
import { CRMCard, calculateLeadSLA } from './CRMCard';
import { LeadDetailDrawer } from './LeadDetailDrawer';
import { LeadClosingSplitModal, LeadClosingConfirmPayload } from './LeadClosingSplitModal';
import { useSchoolStore } from '../../services/store';

export interface CRMKanbanProps {
  leads: Lead[];
  classes: ClassItem[];
  courses: Course[];
  colaboradores?: Colaborador[];
  userAccounts?: UserAccount[];
  busca?: string;
  isGestaoAVista?: boolean;
  currentUser?: UserProfile;
  onUpdateLeadStage: (id: string, stage: LeadStage) => void;
  onUpdateLead?: (id: string, updates: Partial<Lead>) => void;
  onAddLeadInteraction: (
    leadId: string,
    interaction: {
      date: string;
      type: 'Ligação' | 'WhatsApp' | 'E-mail' | 'Visita Presencial' | 'Reunião Online';
      notes: string;
      user: string;
    }
  ) => void;
  onConvertLeadToStudent: (
    leadId: string,
    classId: string,
    closingData?: {
      closedValue?: number;
      splits?: SaleParticipantSplit[];
      closedBy?: string;
    }
  ) => Student | null;
  onCloseLeadAsWon?: (
    leadId: string,
    closingData: {
      closedValue: number;
      splits: SaleParticipantSplit[];
      closedBy?: string;
      enrollNow?: boolean;
      classId?: string;
    }
  ) => Student | null;
  onOpenWhatsApp: (recipient: string, phone: string, email: string, message: string) => void;
  onOpenNewLeadModal?: () => void;
}

interface StageDefinition {
  id: LeadStage;
  label: string;
  color: string;
  dotColor: string;
  desc: string;
  order: number;
}

export const CRM_STAGES: StageDefinition[] = [
  {
    id: 'novo',
    label: 'Novos Leads',
    color: 'border-blue-300 bg-blue-50/50',
    dotColor: 'bg-blue-500',
    desc: 'Inscrições recentes no funil',
    order: 1,
  },
  {
    id: 'contato',
    label: 'Contato Inicial',
    color: 'border-amber-300 bg-amber-50/50',
    dotColor: 'bg-amber-500',
    desc: 'Em diálogo por WhatsApp ou ligação',
    order: 2,
  },
  {
    id: 'visita',
    label: 'Visita / Aula Exp.',
    color: 'border-purple-300 bg-purple-50/50',
    dotColor: 'bg-purple-500',
    desc: 'Agendou ou realizou aula experimental',
    order: 3,
  },
  {
    id: 'proposta',
    label: 'Proposta / Negociação',
    color: 'border-indigo-300 bg-indigo-50/50',
    dotColor: 'bg-indigo-600',
    desc: 'Recebeu valores e plano de pagamento',
    order: 4,
  },
  {
    id: 'matriculado',
    label: 'Matrícula Fechada',
    color: 'border-emerald-300 bg-emerald-50/50',
    dotColor: 'bg-emerald-500',
    desc: 'Contrato gerado e integrado à Secretaria',
    order: 5,
  },
  {
    id: 'perdido',
    label: 'Perdido / Desistência',
    color: 'border-rose-300 bg-rose-50/50',
    dotColor: 'bg-rose-500',
    desc: 'Desistiu por horário, preço ou adiamento',
    order: 6,
  },
];

export const CRMKanban: React.FC<CRMKanbanProps> = ({
  leads,
  classes,
  courses,
  colaboradores,
  userAccounts,
  busca = '',
  isGestaoAVista = false,
  currentUser,
  onUpdateLeadStage,
  onUpdateLead,
  onAddLeadInteraction,
  onConvertLeadToStudent,
  onCloseLeadAsWon,
  onOpenWhatsApp,
  onOpenNewLeadModal,
}) => {
  const store = useSchoolStore();
  const resolvedColaboradores = colaboradores ?? store.colaboradores ?? [];
  const resolvedUserAccounts = userAccounts ?? store.userAccounts ?? [];

  // Kanban display mode: 'cards' (Colunas) or 'lista' (Tabela Lista)
  const [kanbanMode, setKanbanMode] = useState<'cards' | 'lista'>('cards');
  const [selectedStageFilter, setSelectedStageFilter] = useState<'todos' | LeadStage | 'macro'>('todos');

  // Drag and drop state
  const [draggedItem, setDraggedItem] = useState<{ id: string; type: 'lead' | 'oportunidade' } | null>(
    null
  );

  // Modals state
  const [schedulingModal, setSchedulingModal] = useState<{
    isOpen: boolean;
    lead: Lead;
    stageId: LeadStage;
  } | null>(null);

  const [scheduleDate, setScheduleDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [scheduleTime, setScheduleTime] = useState('14:00');
  const [scheduleTitle, setScheduleTitle] = useState('Visita Presencial & Aula Experimental');
  const [scheduleNotes, setScheduleNotes] = useState('');

  // Closing / Conversion Split Modal State
  const [closingModalState, setClosingModalState] = useState<{
    lead: Lead;
    initialEnroll: boolean;
  } | null>(null);

  // Detail Drawer State
  const [detailDrawer, setDetailDrawer] = useState<{ isOpen: boolean; lead: Lead | null }>({
    isOpen: false,
    lead: null,
  });

  // Keep detailDrawer lead synced with latest store updates
  useEffect(() => {
    if (!detailDrawer.isOpen || !detailDrawer.lead) return;
    const latest = leads.find((l) => l.id === detailDrawer.lead?.id);
    if (latest && latest !== detailDrawer.lead) {
      setDetailDrawer((prev) => ({ ...prev, lead: latest }));
    }
  }, [leads, detailDrawer.isOpen, detailDrawer.lead]);

  // Collapsed Stages State
  const [collapsedStages, setCollapsedStages] = useState<Record<string, boolean>>({});
  const [isInboxCollapsed, setIsInboxCollapsed] = useState(false);

  // Filtered Leads
  const filteredAllLeads = useMemo(() => {
    return leads.filter((l) => {
      const matchesSearch =
        l.name.toLowerCase().includes(busca.toLowerCase()) ||
        l.phone.includes(busca) ||
        l.courseOfInterest.toLowerCase().includes(busca.toLowerCase());
      return matchesSearch && l.statusLead !== 'excluido';
    });
  }, [leads, busca]);

  // Leads for the List View
  const leadsForList = useMemo(() => {
    return filteredAllLeads.filter((l) => {
      if (selectedStageFilter === 'todos') return true;
      if (selectedStageFilter === 'macro') return l.isMacro === true;
      return l.stage === selectedStageFilter;
    });
  }, [filteredAllLeads, selectedStageFilter]);

  // Prospects in Inbox (Leads that are not explicitly in the active funnel columns or marked with !noFunil)
  const prospects = useMemo(() => {
    return filteredAllLeads.filter((l) => l.noFunil === false || (l.noFunil === undefined && l.stage === 'novo'));
  }, [filteredAllLeads]);

  // Opportunities in the active Funnel (noFunil === true or moved to any stage)
  const oportunidades = useMemo(() => {
    return filteredAllLeads.filter((l) => l.noFunil === true || (l.noFunil === undefined && l.stage !== 'novo'));
  }, [filteredAllLeads]);

  const sortedStages = useMemo(() => [...CRM_STAGES].sort((a, b) => a.order - b.order), []);

  // Auto-collapse empty stages initially
  useEffect(() => {
    const initialState: Record<string, boolean> = {};
    sortedStages.forEach((stage) => {
      const count = oportunidades.filter((o) => o.stage === stage.id).length;
      if (count === 0) initialState[stage.id] = true;
    });
    setCollapsedStages((prev) => ({ ...initialState, ...prev }));
  }, [sortedStages, oportunidades.length]);

  const toggleCollapse = (stageId: string) => {
    setCollapsedStages((prev) => ({ ...prev, [stageId]: !prev[stageId] }));
  };

  const openClosingModal = (lead: Lead, initialEnroll = !lead.convertedStudentId) => {
    setClosingModalState({ lead, initialEnroll });
  };

  const handleCompleteMove = (leadId: string, stageId: LeadStage, timelineNoteText?: string) => {
    if (stageId === 'matriculado') {
      const targetLead = leads.find((l) => l.id === leadId);
      if (targetLead) {
        openClosingModal(targetLead, !targetLead.convertedStudentId);
      }
      return;
    }

    onUpdateLeadStage(leadId, stageId);

    const stageLabel = sortedStages.find((s) => s.id === stageId)?.label || stageId;
    const now = new Date().toISOString().replace('T', ' ').slice(0, 16);

    onAddLeadInteraction(leadId, {
      date: now,
      type: stageId === 'visita' ? 'Visita Presencial' : 'WhatsApp',
      notes: timelineNoteText || `Mudança de Etapa: Movido para ${stageLabel}`,
      user: currentUser?.name || 'Equipe Comercial',
    });
  };

  const onDrop = (stageId: LeadStage) => {
    if (!draggedItem || isGestaoAVista) return;

    const lead = leads.find((l) => l.id === draggedItem.id);
    if (!lead) return;

    // Trigger scheduling modal if moving to 'visita'
    if (stageId === 'visita') {
      setSchedulingModal({ isOpen: true, lead, stageId });
      setDraggedItem(null);
      return;
    }

    // Trigger closing & sale split modal if moving to 'matriculado' (Ganho)
    if (stageId === 'matriculado') {
      openClosingModal(lead, !lead.convertedStudentId);
      setDraggedItem(null);
      return;
    }

    handleCompleteMove(draggedItem.id, stageId);
    setDraggedItem(null);
  };

  const handleSaveAgendamento = (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedulingModal) return;

    const formattedDateTime = `${scheduleDate} às ${scheduleTime}`;
    const note = `Visita / Aula Experimental agendada para ${formattedDateTime}. Assunto: ${scheduleTitle}. Obs: ${scheduleNotes || 'Sem notas adicionais'}`;

    handleCompleteMove(schedulingModal.lead.id, schedulingModal.stageId, note);
    setSchedulingModal(null);
    setScheduleNotes('');
  };

  const handleConfirmClosingSplit = (payload: LeadClosingConfirmPayload) => {
    const closingHandler = onCloseLeadAsWon ?? store.closeLeadAsWon;
    if (closingHandler) {
      closingHandler(payload.leadId, {
        closedValue: payload.closedValue,
        splits: payload.splits,
        closedBy: currentUser?.name || 'Equipe Comercial',
        enrollNow: payload.enrollNow,
        classId: payload.classId,
      });
    } else if (payload.enrollNow && payload.classId) {
      onConvertLeadToStudent(payload.leadId, payload.classId, {
        closedValue: payload.closedValue,
        splits: payload.splits,
        closedBy: currentUser?.name || 'Equipe Comercial',
      });
    } else {
      onUpdateLeadStage(payload.leadId, 'matriculado');
    }
    setClosingModalState(null);
  };

  return (
    <div className="flex flex-col lg:h-full w-full lg:overflow-hidden select-none gap-2">
      {/* Sub-Header da Visão Kanban: Alternador Colunas vs Lista e Filtros de Etapa */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 flex-shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Alternador de Visão: Colunas (Cards) vs Lista Kanban */}
          <div className="flex items-center space-x-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setKanbanMode('cards')}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center space-x-1 transition ${
                kanbanMode === 'cards'
                  ? 'bg-white text-indigo-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3 h-3" />
              <span>Colunas (Blocos)</span>
            </button>
            <button
              type="button"
              onClick={() => setKanbanMode('lista')}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center space-x-1 transition ${
                kanbanMode === 'lista'
                  ? 'bg-white text-indigo-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3 h-3" />
              <span>Lista Kanban</span>
            </button>
          </div>

          {/* Filtros de Etapa específicos para a Lista Kanban */}
          {kanbanMode === 'lista' && (
            <div className="flex items-center gap-1 overflow-x-auto subtle-scrollbar py-0.5 max-w-full">
              <button
                type="button"
                onClick={() => setSelectedStageFilter('todos')}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition whitespace-nowrap ${
                  selectedStageFilter === 'todos'
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                Todas as Etapas ({filteredAllLeads.length})
              </button>
              {sortedStages.map((st) => {
                const count = filteredAllLeads.filter((l) => l.stage === st.id).length;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStageFilter(st.id)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition whitespace-nowrap flex items-center gap-1 ${
                      selectedStageFilter === st.id
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${st.dotColor}`} />
                    <span>{st.label} ({count})</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setSelectedStageFilter('macro')}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition whitespace-nowrap flex items-center gap-1 ${
                  selectedStageFilter === 'macro'
                    ? 'bg-purple-700 text-white shadow-2xs'
                    : 'bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200'
                }`}
              >
                <span>🏷️ Macro</span>
                <span className="font-mono">({filteredAllLeads.filter((l) => l.isMacro).length})</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-medium text-slate-500 font-mono hidden sm:inline">
            Exibindo {kanbanMode === 'lista' ? leadsForList.length : filteredAllLeads.length} leads
          </span>
        </div>
      </div>

      {/* Conteúdo: Modo Colunas (Cards) ou Modo Lista */}
      {kanbanMode === 'cards' ? (
        <div className="flex flex-col lg:flex-row gap-2.5 items-stretch flex-1 min-h-0 w-full lg:overflow-hidden">
          {/* 1. Inbox Lateral (Prospects / Leads Novos) - Retrátil */}
          {!isGestaoAVista && (
            isInboxCollapsed ? (
              <div className="w-full lg:w-11 shrink-0 flex lg:flex-col items-center justify-between lg:justify-start px-3 py-2 lg:px-0 lg:py-2.5 bg-slate-100/80 rounded-2xl border border-slate-200/90 lg:h-full overflow-hidden transition-all duration-200">
                <button
                  onClick={() => setIsInboxCollapsed(false)}
                  className="p-1 hover:bg-slate-200 text-indigo-600 rounded-lg transition lg:mb-3"
                  title="Expandir Inbox de Leads"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-2 lg:flex-col">
                  <Inbox className="w-4 h-4 text-indigo-600 lg:mb-6" />
                  <h3 className="font-black text-[9.5px] uppercase tracking-[0.2em] text-slate-500 whitespace-nowrap lg:-rotate-90 lg:origin-center">
                    INBOX LEADS
                  </h3>
                </div>
                <span className="lg:mt-auto bg-indigo-600 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full font-mono">
                  {prospects.length}
                </span>
              </div>
            ) : (
              <div className="w-full lg:w-64 shrink-0 flex flex-col gap-2 bg-slate-100/80 rounded-2xl p-2.5 border border-slate-200/90 max-h-[300px] lg:max-h-none lg:h-full overflow-hidden shadow-2xs transition-all duration-200">
                <div className="flex items-center justify-between px-1 py-0.5 flex-shrink-0">
                  <div className="flex items-center gap-1.5 truncate">
                    <button
                      onClick={() => setIsInboxCollapsed(true)}
                      className="p-1 hover:bg-slate-200 text-slate-500 hover:text-slate-800 rounded-lg transition"
                      title="Recolher Inbox"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <div className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                      <Inbox className="w-3.5 h-3.5" />
                    </div>
                    <div className="truncate">
                      <h3 className="font-black text-[10px] uppercase tracking-wider text-slate-700 truncate leading-tight">
                        Inbox
                      </h3>
                      <p className="text-[8.5px] text-slate-400 leading-tight">Novos contatos</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="bg-indigo-600 text-white text-[9px] font-black px-1.5 py-0.2 rounded-full font-mono">
                      {prospects.length}
                    </span>
                    {onOpenNewLeadModal && (
                      <button
                        onClick={onOpenNewLeadModal}
                        className="p-1 rounded-md bg-indigo-50 hover:bg-indigo-600 hover:text-white text-indigo-600 transition"
                        title="Cadastrar Lead"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Prospects Cards List */}
                <div className="space-y-2 px-0.5 flex-1 min-h-0 overflow-y-auto pr-1 scrollbar-thin">
                  {prospects.length === 0 ? (
                    <div className="p-6 text-center text-slate-400 text-[11px] border border-dashed border-slate-300 rounded-xl bg-white/50">
                      Inbox vazia
                    </div>
                  ) : (
                    prospects.map((lead) => (
                      <CRMCard
                        key={lead.id}
                        item={lead}
                        type="lead"
                        isDragging={draggedItem?.id === lead.id}
                        onDragStart={() => setDraggedItem({ id: lead.id, type: 'lead' })}
                        onClick={() => setDetailDrawer({ isOpen: true, lead })}
                        onOpenWhatsApp={onOpenWhatsApp}
                      />
                    ))
                  )}
                </div>
              </div>
            )
          )}

          {/* 2. Colunas do Funil Kanban Principal (Scroll horizontal suave no mobile/tablet e fluido no notebook) */}
          <div className="flex-1 min-w-0 lg:h-full flex gap-2.5 items-stretch overflow-x-auto subtle-scrollbar pb-2 lg:pb-0">
            {sortedStages.map((stage) => {
              const isCollapsed = collapsedStages[stage.id];
              const optsInStage = oportunidades.filter((o) => o.stage === stage.id);
              const totalStageValue = optsInStage.reduce((acc, curr) => acc + (curr.estimatedValue || 0), 0);

              return (
                <div
                  key={stage.id}
                  onDragOver={(e) => !isGestaoAVista && e.preventDefault()}
                  onDrop={() => onDrop(stage.id)}
                  className={`transition-all duration-200 flex flex-col min-h-[320px] lg:min-h-0 lg:h-full overflow-hidden ${
                    isCollapsed
                      ? 'w-11 shrink-0'
                      : 'w-[78vw] sm:w-[270px] lg:w-auto lg:flex-1 lg:min-w-[190px] shrink-0 lg:shrink'
                  }`}
                >
                  {/* Header da Coluna */}
                  <div className="flex items-center gap-1 px-1 flex-shrink-0 h-7 mb-1.5">
                    <button
                      onClick={() => toggleCollapse(stage.id)}
                      className="p-1 hover:bg-slate-200 text-slate-500 hover:text-slate-800 rounded-lg transition"
                      title={isCollapsed ? 'Expandir Etapa' : 'Recolher Etapa'}
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 text-indigo-600" />
                      ) : (
                        <ChevronLeft className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {!isCollapsed && (
                      <>
                        <div className={`w-2 h-2 rounded-full ${stage.dotColor} shrink-0`} />
                        <div className="truncate flex-1">
                          <h3 className="font-bold text-[10px] uppercase tracking-wider text-slate-800 truncate leading-tight">
                            {stage.label}
                          </h3>
                          <p className="text-[8.5px] text-slate-400 font-mono leading-tight">
                            R$ {totalStageValue.toLocaleString('pt-BR', { minimumFractionDigits: 0 })}
                          </p>
                        </div>
                      </>
                    )}

                    <span className="ml-auto bg-slate-200 text-slate-800 text-[9px] font-black px-1.5 py-0.2 rounded-full border border-slate-300 font-mono">
                      {optsInStage.length}
                    </span>
                  </div>

                  {/* Corpo da Coluna */}
                  <div
                    className={`flex-1 min-h-0 bg-slate-100/75 rounded-2xl border border-slate-200/80 flex flex-col shadow-2xs overflow-hidden ${
                      isCollapsed ? 'items-center justify-center p-1' : 'p-2'
                    }`}
                  >
                    {isCollapsed ? (
                      <button
                        onClick={() => toggleCollapse(stage.id)}
                        className="w-full h-full flex flex-col items-center justify-center py-4 group hover:bg-slate-200/40 rounded-xl transition"
                      >
                        <div className={`w-1.5 h-1.5 rounded-full ${stage.dotColor} mb-4`} />
                        <h3 className="font-black text-[9px] uppercase tracking-[0.2em] text-slate-500 whitespace-nowrap -rotate-90 origin-center group-hover:text-indigo-600 transition-colors">
                          {stage.label}
                        </h3>
                        <span className="mt-auto font-mono text-[8.5px] font-bold text-slate-400">
                          ({optsInStage.length})
                        </span>
                      </button>
                    ) : (
                      <div className="space-y-2 flex-1 min-h-0 overflow-y-auto pr-0.5 scrollbar-thin">
                        {optsInStage.length === 0 ? (
                          <div className="p-4 text-center text-slate-400 text-[10.5px] border border-dashed border-slate-300 rounded-xl bg-white/40">
                            Arraste para cá
                          </div>
                        ) : (
                          optsInStage.map((opt) => (
                            <CRMCard
                              key={opt.id}
                              item={opt}
                              type="oportunidade"
                              isDragging={draggedItem?.id === opt.id}
                              onDragStart={() => setDraggedItem({ id: opt.id, type: 'oportunidade' })}
                              onClick={() => setDetailDrawer({ isOpen: true, lead: opt })}
                              onOpenWhatsApp={onOpenWhatsApp}
                            />
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* VISÃO EM FORMA DE LISTA DO KANBAN */
        <div className="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col">
          <div className="overflow-x-auto overflow-y-auto subtle-scrollbar flex-1">
            <table className="w-full text-left text-xs text-slate-600 min-w-[820px]">
              <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-200 sticky top-0 z-10">
                <tr>
                  <th className="p-3">Candidato / Responsável</th>
                  <th className="p-3">Contato / WhatsApp</th>
                  <th className="p-3">Curso & Turno</th>
                  <th className="p-3">Etapa no Funil</th>
                  <th className="p-3">Classificação</th>
                  <th className="p-3">SLA / Prazo</th>
                  <th className="p-3">Consultor</th>
                  <th className="p-3 text-right">Valor Previsto</th>
                  <th className="p-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leadsForList.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-400 italic">
                      Nenhum lead encontrado para este filtro ou busca.
                    </td>
                  </tr>
                ) : (
                  leadsForList.map((lead) => {
                    const sla = calculateLeadSLA(lead);
                    const isEnrolled = lead.stage === 'matriculado';
                    return (
                      <tr key={lead.id} className="hover:bg-slate-50/80 transition">
                        {/* Lead Name & Macro Info */}
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs shrink-0">
                              {lead.name.slice(0, 1)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => setDetailDrawer({ isOpen: true, lead })}
                                  className="font-bold text-slate-900 hover:text-indigo-600 truncate text-left transition"
                                >
                                  {lead.name}
                                </button>
                                {lead.isMacro && (
                                  <span className="px-1.5 py-0.2 rounded bg-purple-100 text-purple-800 border border-purple-200 text-[8px] font-black uppercase tracking-tight">
                                    🏷️ MACRO
                                  </span>
                                )}
                              </div>
                              {lead.isMacro && lead.childName ? (
                                <span className="text-[10px] text-purple-700 block font-semibold truncate">
                                  👶 {lead.childName} ({lead.childAge ? `${lead.childAge} anos` : 'Idade ñ inf.'}) • Resp: {lead.parentName || lead.name}
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400 block font-mono">
                                  Cadastrado em {lead.createdAt ? new Date(lead.createdAt).toLocaleDateString('pt-BR') : 'recente'}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Contato */}
                        <td className="p-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-800 text-[11px]">{lead.phone}</span>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenWhatsApp(
                                  lead.name,
                                  lead.phone,
                                  lead.email,
                                  `Olá ${lead.name}! Tudo bem? Sou da equipe comercial e gostaria de conversar sobre o curso de ${lead.courseOfInterest}.`
                                )
                              }
                              className="p-1 rounded-md bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-600 transition shadow-2xs"
                              title="Abrir WhatsApp"
                            >
                              <MessageSquare className="w-3 h-3" />
                            </button>
                          </div>
                          {lead.email && <span className="text-[10px] text-slate-400 block truncate">{lead.email}</span>}
                        </td>

                        {/* Curso & Turno */}
                        <td className="p-3">
                          <span className="font-semibold text-indigo-700 block truncate max-w-[160px]">
                            {lead.courseOfInterest}
                          </span>
                          <span className="px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded text-[9px] font-bold font-mono">
                            Turno: {lead.preferredShift}
                          </span>
                        </td>

                        {/* Etapa no Funil com seletor direto */}
                        <td className="p-3">
                          <select
                            value={lead.stage}
                            onChange={(e) => handleCompleteMove(lead.id, e.target.value as LeadStage)}
                            className={`text-[10.5px] font-bold px-2 py-1 rounded-lg border outline-none cursor-pointer ${
                              lead.stage === 'novo'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : lead.stage === 'contato'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : lead.stage === 'visita'
                                ? 'bg-purple-50 text-purple-700 border-purple-200'
                                : lead.stage === 'proposta'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : lead.stage === 'matriculado'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            <option value="novo">1. Novo Lead</option>
                            <option value="contato">2. Contato Inicial</option>
                            <option value="visita">3. Visita / Aula Exp.</option>
                            <option value="proposta">4. Proposta / Negociação</option>
                            <option value="matriculado">5. Matrícula Fechada</option>
                            <option value="perdido">6. Perdido / Desistência</option>
                          </select>
                        </td>

                        {/* Classificação / Temperatura */}
                        <td className="p-3">
                          <div className="flex items-center gap-1">
                            {(['Frio', 'Morno', 'Quente'] as const).map((temp) => {
                              const isCurrent = lead.classificacao === temp;
                              return (
                                <button
                                  key={temp}
                                  type="button"
                                  onClick={() => {
                                    if (onUpdateLead) {
                                      onUpdateLead(lead.id, { classificacao: temp });
                                    }
                                  }}
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase transition border ${
                                    isCurrent
                                      ? temp === 'Quente'
                                        ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                                        : temp === 'Morno'
                                        ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                                        : 'bg-cyan-600 text-white border-cyan-600 shadow-2xs'
                                      : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                                  }`}
                                  title={`Marcar como ${temp}`}
                                >
                                  {temp === 'Quente' ? '🔥' : temp === 'Morno' ? '⚡' : '❄️'} {temp}
                                </button>
                              );
                            })}
                          </div>
                        </td>

                        {/* SLA / Prazo */}
                        <td className="p-3">
                          <div className="space-y-1 max-w-[100px]">
                            <span
                              className={`text-[8.5px] font-black uppercase tracking-wider block ${
                                sla.status === 'vencido'
                                  ? 'text-rose-600 font-bold'
                                  : sla.status === 'atencao'
                                  ? 'text-amber-600 font-bold'
                                  : 'text-slate-500'
                              }`}
                            >
                              {sla.label}
                            </span>
                            <div className="h-1 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${
                                  sla.status === 'vencido'
                                    ? 'bg-rose-500'
                                    : sla.status === 'atencao'
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                                }`}
                                style={{ width: `${Math.min(sla.percentualConsumido, 100)}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        {/* Consultor / Vendedores */}
                        <td className="p-3">
                          {lead.closingSplits && lead.closingSplits.length > 0 ? (
                            <div className="space-y-0.5">
                              {lead.closingSplits.map((sp, sIdx) => (
                                <span
                                  key={`${sp.name}-${sIdx}`}
                                  className="text-[10.5px] font-bold text-emerald-700 flex items-center gap-1"
                                >
                                  <UserCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                                  {sp.name} ({Math.round(sp.computedPercent ?? 0)}%)
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-700 flex items-center gap-1">
                              <UserCheck className="w-3 h-3 text-indigo-500" />
                              {lead.assignedTo || 'Geral'}
                            </span>
                          )}
                          <span className="text-[9.5px] text-slate-400 block truncate">{lead.source}</span>
                        </td>

                        {/* Valor */}
                        <td className="p-3 text-right">
                          <span className="font-bold font-mono text-emerald-700 text-[11px] block">
                            R${' '}
                            {(lead.closedValue || lead.estimatedValue)
                              ? (lead.closedValue || lead.estimatedValue).toLocaleString('pt-BR', {
                                  minimumFractionDigits: 0,
                                })
                              : '0'}
                          </span>
                          <span className="text-[9px] text-slate-400">
                            {lead.closedValue ? 'Valor fechado' : 'Anuidade est.'}
                          </span>
                        </td>

                        {/* Ações */}
                        <td className="p-3 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setDetailDrawer({ isOpen: true, lead })}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10.5px] font-bold transition"
                          >
                            Ficha
                          </button>
                          {!isEnrolled ? (
                            <button
                              type="button"
                              onClick={() => openClosingModal(lead, true)}
                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10.5px] font-bold transition shadow-2xs"
                            >
                              Matricular
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openClosingModal(lead, !lead.convertedStudentId)}
                              className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[10.5px] font-bold transition"
                            >
                              Divisão
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. Gaveta Lateral de Detalhes (LeadDetailDrawer) */}
      <LeadDetailDrawer
        isOpen={detailDrawer.isOpen}
        onClose={() => setDetailDrawer({ isOpen: false, lead: null })}
        lead={detailDrawer.lead}
        classes={classes}
        currentUser={currentUser}
        onUpdateLead={onUpdateLead}
        onUpdateStage={(id, stage) => {
          if (stage === 'matriculado') {
            const target = leads.find((l) => l.id === id) || detailDrawer.lead;
            if (target) openClosingModal(target, !target.convertedStudentId);
            return;
          }
          onUpdateLeadStage(id, stage);
          if (detailDrawer.lead) {
            setDetailDrawer({ isOpen: true, lead: { ...detailDrawer.lead, stage } });
          }
        }}
        onAddInteraction={onAddLeadInteraction}
        onOpenConversionModal={(l) => openClosingModal(l, !l.convertedStudentId)}
        onOpenScheduleModal={(l) => setSchedulingModal({ isOpen: true, lead: l, stageId: 'visita' })}
        onOpenWhatsApp={onOpenWhatsApp}
      />

      {/* 4. Modal de Agendamento Comercial (Visita / Aula Exp.) */}
      {schedulingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Agendamento Comercial</h3>
                  <p className="text-xs text-purple-600 font-medium">
                    {schedulingModal.lead.name} • {schedulingModal.lead.courseOfInterest}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSchedulingModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAgendamento} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Assunto do Atendimento *</label>
                <input
                  type="text"
                  required
                  value={scheduleTitle}
                  onChange={(e) => setScheduleTitle(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-purple-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Data da Visita *</label>
                  <input
                    type="date"
                    required
                    value={scheduleDate}
                    onChange={(e) => setScheduleDate(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Horário Previsto *</label>
                  <input
                    type="time"
                    required
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-purple-500 font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notas / Instruções para o Professor</label>
                <textarea
                  rows={2}
                  placeholder="Ex: Candidato quer fazer teste de nivelamento em conversação e conhecer laboratório."
                  value={scheduleNotes}
                  onChange={(e) => setScheduleNotes(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSchedulingModal(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Confirmar Agendamento & Mover
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Modal de Fechamento (Ganho) com Divisão de Venda */}
      <LeadClosingSplitModal
        isOpen={Boolean(closingModalState)}
        lead={closingModalState?.lead || null}
        classes={classes}
        courses={courses}
        colaboradores={resolvedColaboradores}
        userAccounts={resolvedUserAccounts}
        currentUser={currentUser}
        initialEnrollChecked={closingModalState?.initialEnroll ?? true}
        onClose={() => setClosingModalState(null)}
        onConfirm={handleConfirmClosingSplit}
      />
    </div>
  );
};
