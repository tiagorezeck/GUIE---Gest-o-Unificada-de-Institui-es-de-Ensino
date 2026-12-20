import React, { useState, useMemo } from 'react';
import {
  Users,
  Target,
  TrendingUp,
  DollarSign,
  Plus,
  Phone,
  MessageSquare,
  Calendar,
  CheckCircle,
  Clock,
  Sparkles,
  Search,
  Filter,
  ArrowRight,
  ExternalLink,
  UserCheck,
  X,
  FileText,
  User,
  GraduationCap,
  AlertTriangle,
  ChevronRight,
  Tag,
  CalendarClock,
  ClipboardCheck,
} from 'lucide-react';
import { formatSafeDateBRL } from '../../utils/contractEngine';
import {
  Lead,
  LeadStage,
  ClassItem,
  Course,
  Student,
  Billet,
  Contract,
  UserProfile,
  Colaborador,
  UserAccount,
  SaleParticipantSplit,
} from '../../types';
import { maskPhone, normalizeEmail, STANDARD_PLACEHOLDERS } from '../../utils/masks';
import { CRMKanban } from './CRMKanban';
import { calculateLeadSLA } from './CRMCard';
import { LeadClosingSplitModal, LeadClosingConfirmPayload } from './LeadClosingSplitModal';
import { AgendaAtivaEventFunnels } from './AgendaAtivaEventFunnels';
import { SurveysModule } from '../surveys/SurveysModule';
import { useSchoolStore } from '../../services/store';

interface Props {
  leads: Lead[];
  classes: ClassItem[];
  courses: Course[];
  students?: Student[];
  billets?: Billet[];
  contracts?: Contract[];
  colaboradores?: Colaborador[];
  userAccounts?: UserAccount[];
  currentUser?: UserProfile;
  onAddLead: (lead: Omit<Lead, 'id' | 'createdAt' | 'interactions'>) => void;
  onUpdateLead?: (id: string, updates: Partial<Lead>) => void;
  onUpdateLeadStage: (id: string, stage: LeadStage) => void;
  onAddLeadInteraction: (leadId: string, interaction: { date: string; type: 'Ligação' | 'WhatsApp' | 'E-mail' | 'Visita Presencial' | 'Reunião Online'; notes: string; user: string }) => void;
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
  onOpenStudentDetails?: (student: Student) => void;
  onOpenBillet?: (billet: Billet) => void;
  agendaAtivaEnabled?: boolean;
  onOpenAgendaAtiva?: () => void;
}

const STAGE_CONFIG: Record<
  LeadStage,
  { label: string; bg: string; text: string; border: string; desc: string }
> = {
  novo: {
    label: 'Novos Leads',
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
    desc: 'Inscrições recentes aguardando primeiro contato',
  },
  contato: {
    label: 'Contato Inicial',
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    desc: 'Em diálogo por WhatsApp, ligação ou e-mail',
  },
  visita: {
    label: 'Visita / Aula Exp.',
    bg: 'bg-purple-50',
    text: 'text-purple-700',
    border: 'border-purple-200',
    desc: 'Agendou ou realizou visita/aula experimental',
  },
  proposta: {
    label: 'Proposta / Negociação',
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
    desc: 'Recebeu valores, horários e condições de pagamento',
  },
  matriculado: {
    label: 'Matrícula Fechada',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    desc: 'Contrato assinado e integrado à Secretaria',
  },
  perdido: {
    label: 'Perdido / Desistência',
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
    desc: 'Desistiu por horário, preço ou adiou planos',
  },
};

export const Comercial: React.FC<Props> = ({
  leads,
  classes,
  courses,
  students = [],
  billets = [],
  contracts = [],
  colaboradores,
  userAccounts,
  currentUser,
  onAddLead,
  onUpdateLead,
  onUpdateLeadStage,
  onAddLeadInteraction,
  onConvertLeadToStudent,
  onCloseLeadAsWon,
  onOpenWhatsApp,
  onOpenStudentDetails,
  onOpenBillet,
  agendaAtivaEnabled = true,
  onOpenAgendaAtiva,
}) => {
  const store = useSchoolStore();
  const resolvedColaboradores = colaboradores ?? store.colaboradores ?? [];
  const resolvedUserAccounts = userAccounts ?? store.userAccounts ?? [];

  const [activeView, setActiveView] = useState<'funil' | 'agenda_eventos' | 'pos_vendas' | 'tabela' | 'metas'>('funil');
  const [searchTerm, setSearchTerm] = useState('');
  const [courseFilter, setCourseFilter] = useState('todos');

  // Sub-aba de Contatos: "clientes" (já compraram - ativos/inativos) ou "leads" (nunca compraram - qualificação)
  const [contatosSubTab, setContatosSubTab] = useState<'clientes' | 'leads'>('clientes');
  const [clientesFilter, setClientesFilter] = useState<'todos' | 'ativo' | 'inativo' | 'inadimplente'>('todos');
  const [leadsTempFilter, setLeadsTempFilter] = useState<'todos' | 'Quente' | 'Morno' | 'Frio' | 'Macro'>('todos');

  // Modals
  const [isNewLeadOpen, setIsNewLeadOpen] = useState(false);
  const [interactionLead, setInteractionLead] = useState<Lead | null>(null);
  const [conversionLead, setConversionLead] = useState<Lead | null>(null);

  // New lead form state (Standard)
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newCourse, setNewCourse] = useState(courses[0]?.name || '');
  const [newShift, setNewShift] = useState<'Manhã' | 'Tarde' | 'Noite' | 'Sábado'>('Noite');
  const [newSource, setNewSource] = useState('Meta (Instagram/FB)');
  const [newNotes, setNewNotes] = useState('');
  const [newNextDate, setNewNextDate] = useState('');

  // Macro Lead form state (Ação em Massa da Escola)
  const [isMacroLead, setIsMacroLead] = useState(false);
  const [macroResponsibleName, setMacroResponsibleName] = useState('');
  const [macroChildName, setMacroChildName] = useState('');
  const [macroChildAge, setMacroChildAge] = useState('');
  const [macroPhone, setMacroPhone] = useState('');
  const [macroClassificacao, setMacroClassificacao] = useState<'Quente' | 'Morno' | 'Frio'>('Quente');

  // Interaction form state
  const [interType, setInterType] = useState<'Ligação' | 'WhatsApp' | 'E-mail' | 'Visita Presencial' | 'Reunião Online'>('WhatsApp');
  const [interNotes, setInterNotes] = useState('');

  // Helper: check if a student has overdue billets (inadimplente / devendo)
  const isStudentDelinquent = (studentId: string) => {
    return billets.some(
      (b) =>
        b.studentId === studentId &&
        (b.status === 'Vencido' || (b.status === 'Aberto' && new Date(b.dueDate) < new Date()))
    );
  };

  const getStudentOverdueBillets = (studentId: string) => {
    return billets.filter(
      (b) =>
        b.studentId === studentId &&
        (b.status === 'Vencido' || (b.status === 'Aberto' && new Date(b.dueDate) < new Date()))
    );
  };

  // Filtered leads
  const filteredLeads = leads.filter((lead) => {
    const matchesSearch =
      lead.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      lead.phone.includes(searchTerm) ||
      (lead.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (lead.childName && lead.childName.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesCourse = courseFilter === 'todos' || lead.courseOfInterest === courseFilter;
    return matchesSearch && matchesCourse;
  });

  // Funnel counts & KPIs
  const totalLeads = leads.length;
  const enrolledLeads = leads.filter((l) => l.stage === 'matriculado').length;
  const conversionRate = totalLeads > 0 ? Math.round((enrolledLeads / totalLeads) * 100) : 0;
  const activePipelineValue = leads
    .filter((l) => l.stage !== 'matriculado' && l.stage !== 'perdido')
    .reduce((acc, curr) => acc + (curr.estimatedValue || 0), 0);

  const goalTarget = 40;
  const goalCurrent = enrolledLeads;
  const goalPercent = goalTarget > 0 ? Math.min(100, Math.round((goalCurrent / goalTarget) * 100)) : 0;

  const handleCreateLead = (e: React.FormEvent) => {
    e.preventDefault();

    // 1. Caso seja Lead Macro (Ação em Massa na Escola)
    if (isMacroLead) {
      if (!macroResponsibleName.trim() || !macroChildName.trim() || !macroPhone.trim()) return;

      onAddLead({
        name: macroResponsibleName.trim(),
        parentName: macroResponsibleName.trim(),
        childName: macroChildName.trim(),
        childAge: macroChildAge ? Number(macroChildAge) || macroChildAge : undefined,
        phone: macroPhone.trim(),
        email: '',
        courseOfInterest: 'A Definir no Repick',
        preferredShift: 'Tarde',
        stage: 'novo',
        source: 'Ação Macro Escolar',
        estimatedValue: 3360,
        assignedTo: currentUser?.name || '',
        isMacro: true,
        classificacao: macroClassificacao,
        notes: `[LEAD MACRO - AÇÃO EM MASSA] Repick pós-vendas prioritário. Aluno(a): ${macroChildName.trim()} (${macroChildAge || 'idade ñ inf.'} anos). Responsável: ${macroResponsibleName.trim()}.`,
      });

      setMacroResponsibleName('');
      setMacroChildName('');
      setMacroChildAge('');
      setMacroPhone('');
      setIsMacroLead(false);
      setIsNewLeadOpen(false);
      return;
    }

    // 2. Caso Padrão
    if (!newName || !newPhone) return;

    const matchedCourse = courses.find((c) => c.name === newCourse);
    const estVal = matchedCourse ? matchedCourse.monthlyFee * 12 : 3000;

    onAddLead({
      name: newName,
      phone: newPhone,
      email: newEmail,
      courseOfInterest: newCourse,
      preferredShift: newShift,
      stage: 'novo',
      source: newSource,
      estimatedValue: estVal,
      assignedTo: currentUser?.name || '',
      notes: newNotes,
      classificacao: 'Morno',
      nextFollowUpDate: newNextDate || undefined,
    });

    setNewName('');
    setNewPhone('');
    setNewEmail('');
    setNewNotes('');
    setNewNextDate('');
    setIsNewLeadOpen(false);
  };

  const handleAddInteractionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!interactionLead || !interNotes) return;

    onAddLeadInteraction(interactionLead.id, {
      date: new Date().toISOString().replace('T', ' ').slice(0, 16),
      type: interType,
      notes: interNotes,
      user: currentUser?.name || 'Usuário',
    });

    setInterNotes('');
    setInteractionLead(null);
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
    setConversionLead(null);
  };

  const stages: LeadStage[] = ['novo', 'contato', 'visita', 'proposta', 'matriculado', 'perdido'];

  const isCompactKanbanView = activeView === 'funil' || activeView === 'agenda_eventos';

  return (
    <div className={`w-full ${isCompactKanbanView ? 'lg:h-full flex flex-col lg:overflow-hidden space-y-2.5' : 'space-y-6 lg:overflow-y-auto lg:h-full pb-8'}`}>
      {/* Top Header Toolbar */}
      {isCompactKanbanView ? (
        /* Compact 1-line Top Bar for Zero-Scroll Kanban View */
        <div className="bg-white rounded-2xl border border-slate-200 px-3 py-2 shadow-2xs flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold shadow-2xs">
                <TrendingUp className="w-4 h-4" />
              </span>
              <div>
                <h1 className="text-xs font-black text-slate-900 tracking-tight leading-none uppercase">
                  Gestão Comercial
                </h1>
                <span className="text-[9.5px] text-slate-400 font-medium">CRM & Admissões</span>
              </div>
            </div>

            {/* Compact KPI Pills */}
            <div className="hidden lg:flex items-center gap-1.5 pl-2 border-l border-slate-200">
              <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 text-[10px] font-bold border border-blue-200/60 font-mono">
                {totalLeads} Leads
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200/60 font-mono">
                {enrolledLeads} Matrículas ({conversionRate}%)
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-purple-50 text-purple-700 text-[10px] font-bold border border-purple-200/60 font-mono">
                R$ {activePipelineValue.toLocaleString('pt-BR', { minimumFractionDigits: 0 })}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-[10px] font-bold border border-indigo-200/60 font-mono">
                Meta: {goalPercent}% ({goalCurrent}/{goalTarget})
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Switcher */}
            <div className="flex items-center space-x-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200">
              {[
                { id: 'funil', label: 'Funil Comercial', icon: TrendingUp },
                ...(agendaAtivaEnabled
                  ? [{ id: 'agenda_eventos', label: 'Funis Agenda Ativa', icon: CalendarClock }]
                  : []),
                { id: 'pos_vendas', label: 'Pós-Vendas & Pesquisas', icon: ClipboardCheck },
                { id: 'tabela', label: 'Contatos', icon: Users },
                { id: 'metas', label: 'Metas', icon: Target },
              ].map((view) => {
                const Icon = view.icon;
                const isActive = activeView === view.id;
                return (
                  <button
                    key={view.id}
                    onClick={() => setActiveView(view.id as any)}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center space-x-1 transition ${
                      isActive
                        ? 'bg-white text-indigo-600 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{view.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Course Filter */}
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-xl text-[10.5px] text-slate-700 font-medium focus:ring-1 focus:ring-indigo-500 outline-none"
            >
              <option value="todos">Todos os Cursos</option>
              {courses.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            {/* Search */}
            <div className="relative flex-1 min-w-[140px] sm:flex-none sm:w-44 md:w-52">
              <Search className="w-3 h-3 absolute left-2.5 top-2 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar lead..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-7 pr-2.5 py-1 bg-slate-50 border border-slate-200 rounded-xl text-[10.5px] focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
              />
            </div>

            {/* Add Lead Button */}
            <button
              onClick={() => setIsNewLeadOpen(true)}
              className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10.5px] rounded-xl shadow-2xs transition flex items-center space-x-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Lead</span>
            </button>
          </div>
        </div>
      ) : (
        /* Expanded Header for List and Goals views */
        <>
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-4 sm:p-6 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center space-x-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/30 text-indigo-300 border border-indigo-400/30 uppercase tracking-wider">
                  Área Comercial & Admissões
                </span>
                <span className="text-slate-400 text-xs">• Funil GUIE Integrado</span>
              </div>
              <h1 className="text-2xl font-black tracking-tight mt-1">
                Gestão Comercial & Matrículas
              </h1>
              <p className="text-slate-300 text-xs mt-1 max-w-2xl">
                Acompanhe o funil de captação de novos estudantes desde o primeiro contato até a assinatura do contrato e integração com a Secretaria.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setIsNewLeadOpen(true)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl shadow transition flex items-center space-x-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Cadastrar Novo Lead</span>
              </button>
            </div>
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center space-x-4">
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                  Leads no Funil
                </span>
                <span className="text-2xl font-black text-slate-900">{totalLeads}</span>
                <span className="text-[11px] text-blue-600 block font-medium">
                  {leads.filter((l) => l.stage === 'novo').length} novos aguardando
                </span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center space-x-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                  Matrículas Fechadas
                </span>
                <span className="text-2xl font-black text-emerald-600">{enrolledLeads}</span>
                <span className="text-[11px] text-slate-500 block">
                  Taxa de conversão: {conversionRate}%
                </span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center space-x-4">
              <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                <DollarSign className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                  Pipeline em Negociação
                </span>
                <span className="text-2xl font-black text-slate-900">
                  R$ {activePipelineValue.toLocaleString('pt-BR')}
                </span>
                <span className="text-[11px] text-slate-500 block">Em propostas ativas</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Meta Semestral
                </span>
                <span className="text-xs font-bold text-indigo-600">{goalPercent}%</span>
              </div>
              <div className="my-2">
                <div className="flex items-baseline space-x-1">
                  <span className="text-2xl font-black text-slate-900">{goalCurrent}</span>
                  <span className="text-xs text-slate-500">/ {goalTarget} alunos</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 mt-2 overflow-hidden">
                  <div
                    className="bg-indigo-600 h-2 rounded-full transition-all duration-500"
                    style={{ width: `${goalPercent}%` }}
                  />
                </div>
              </div>
              <span className="text-[10px] text-slate-400">
                Restam {Math.max(0, goalTarget - goalCurrent)} matrículas para a meta
              </span>
            </div>
          </div>

          {/* Filter Bar for List and Goals views */}
          <div className="sticky top-[65px] z-20 bg-white/95 backdrop-blur-sm rounded-2xl border border-slate-200 p-3 sm:p-4 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="flex items-center space-x-2 border-b md:border-b-0 pb-2 md:pb-0 w-full md:w-auto overflow-x-auto subtle-scrollbar">
              {[
                { id: 'funil', label: 'Funil Comercial', icon: TrendingUp },
                ...(agendaAtivaEnabled
                  ? [{ id: 'agenda_eventos', label: 'Funis Agenda Ativa', icon: CalendarClock }]
                  : []),
                { id: 'pos_vendas', label: 'Pós-Vendas & Pesquisas', icon: ClipboardCheck },
                { id: 'tabela', label: 'Contatos', icon: Users },
                { id: 'metas', label: 'Metas & Relatórios', icon: Target },
              ].map((view) => {
                const Icon = view.icon;
                const isActive = activeView === view.id;
                return (
                  <button
                    key={view.id}
                    onClick={() => setActiveView(view.id as any)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{view.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar lead por nome, telefone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <select
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="todos">Todos os Cursos</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </>
      )}

      {/* VIEW: KANBAN FUNNEL (TELA ÚNICA SEM ROLAGEM GERAL) */}
      {activeView === 'funil' && (
        <div className="flex-1 min-h-0 lg:h-full w-full lg:overflow-hidden">
          <CRMKanban
            leads={filteredLeads}
            classes={classes}
            courses={courses}
            colaboradores={resolvedColaboradores}
            userAccounts={resolvedUserAccounts}
            busca={searchTerm}
            currentUser={currentUser}
            onUpdateLeadStage={onUpdateLeadStage}
            onUpdateLead={onUpdateLead}
            onAddLeadInteraction={onAddLeadInteraction}
            onConvertLeadToStudent={onConvertLeadToStudent}
            onCloseLeadAsWon={onCloseLeadAsWon ?? store.closeLeadAsWon}
            onOpenWhatsApp={onOpenWhatsApp}
            onOpenNewLeadModal={() => setIsNewLeadOpen(true)}
          />
        </div>
      )}

      {/* VIEW: AGENDA ATIVA PER-EVENT FUNNELS */}
      {activeView === 'agenda_eventos' && agendaAtivaEnabled && (
        <AgendaAtivaEventFunnels
          classes={classes}
          courses={courses}
          students={students}
          currentUser={currentUser}
          onOpenWhatsApp={onOpenWhatsApp}
          onOpenStudentDetails={onOpenStudentDetails}
          onOpenAgendaAtivaModule={onOpenAgendaAtiva}
        />
      )}

      {/* VIEW: PÓS-VENDAS & PESQUISAS */}
      {activeView === 'pos_vendas' && (
        <SurveysModule contextLabel="Comercial · Pós-Vendas" />
      )}

      {/* VIEW: CONTATOS (DIVIDIDO EM CLIENTES E LEADS) */}
      {activeView === 'tabela' && (
        <div className="space-y-4">
          {/* Sub-Aba Switcher: Clientes vs Leads */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 max-w-full overflow-x-auto subtle-scrollbar">
              <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
                <button
                  type="button"
                  onClick={() => setContatosSubTab('clientes')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition ${
                    contatosSubTab === 'clientes'
                      ? 'bg-white text-indigo-600 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Clientes (Alunos)</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-indigo-50 text-indigo-700">
                    {students.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setContatosSubTab('leads')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition ${
                    contatosSubTab === 'leads'
                      ? 'bg-white text-indigo-600 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Target className="w-4 h-4" />
                  <span>Leads (Prospecção)</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-indigo-50 text-indigo-700">
                    {leads.filter((l) => l.stage !== 'matriculado').length}
                  </span>
                </button>
              </div>

              <span className="text-xs text-slate-400 font-medium hidden md:inline">
                {contatosSubTab === 'clientes'
                  ? '• Todos os alunos ativos e inativos que já realizaram compras'
                  : '• Contatos em qualificação e classificação que nunca compraram'}
              </span>
            </div>

            {/* Quick Action Button */}
            {contatosSubTab === 'leads' ? (
              <button
                type="button"
                onClick={() => setIsNewLeadOpen(true)}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-2xs transition flex items-center space-x-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Lead</span>
              </button>
            ) : null}
          </div>

          {/* SUB-VIEW 1: CLIENTES (ALUNOS ATIVOS E INATIVOS) */}
          {contatosSubTab === 'clientes' && (
            <div className="space-y-3">
              {/* Filter Pills for Clientes */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { id: 'todos', label: 'Todos os Alunos', count: students.length },
                    { id: 'ativo', label: '🟢 Ativos', count: students.filter((s) => s.status === 'Ativo').length },
                    { id: 'inativo', label: '⚪ Inativos / Outros', count: students.filter((s) => s.status !== 'Ativo').length },
                    { id: 'inadimplente', label: '🔴 Inadimplentes', count: students.filter((s) => isStudentDelinquent(s.id)).length },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setClientesFilter(f.id as any)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1 border ${
                        clientesFilter === f.id
                          ? f.id === 'inadimplente'
                            ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                            : 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                          : 'bg-white text-slate-600 hover:bg-slate-100 border-slate-200'
                      }`}
                    >
                      <span>{f.label}</span>
                      <span className="font-mono text-[10px] opacity-80">({f.count})</span>
                    </button>
                  ))}
                </div>

                <span className="text-xs text-slate-400 font-mono">
                  Base cadastrada: {students.length} estudantes
                </span>
              </div>

              {/* Table of Clientes */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto subtle-scrollbar">
                  <table className="w-full min-w-[760px] text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-200">
                      <tr>
                        <th className="p-3.5">Aluno / Matrícula</th>
                        <th className="p-3.5">Curso & Turma</th>
                        <th className="p-3.5">Status Acadêmico</th>
                        <th className="p-3.5">Situação Financeira</th>
                        <th className="p-3.5">Responsável / Contato</th>
                        <th className="p-3.5 text-right">Mensalidade</th>
                        <th className="p-3.5 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students
                        .filter((s) => {
                          const q = searchTerm.trim().toLowerCase();
                          const qDigits = searchTerm.replace(/\D/g, '');
                          const matches =
                            !q ||
                            (s.name || '').toLowerCase().includes(q) ||
                            (s.cpf || '').toLowerCase().includes(q) ||
                            (qDigits.length > 0 && (s.cpf || '').replace(/\D/g, '').includes(qDigits)) ||
                            (s.parent?.cpf || '').toLowerCase().includes(q) ||
                            (qDigits.length > 0 && (s.parent?.cpf || '').replace(/\D/g, '').includes(qDigits)) ||
                            (s.phone || '').toLowerCase().includes(q) ||
                            (qDigits.length > 0 && (s.phone || '').replace(/\D/g, '').includes(qDigits)) ||
                            (s.enrollmentNumber || '').toLowerCase().includes(q) ||
                            (s.courseName || '').toLowerCase().includes(q);
                          if (!matches) return false;
                          if (courseFilter !== 'todos' && s.courseName !== courseFilter) return false;
                          if (clientesFilter === 'ativo') return s.status === 'Ativo';
                          if (clientesFilter === 'inativo') return s.status !== 'Ativo';
                          if (clientesFilter === 'inadimplente') return isStudentDelinquent(s.id);
                          return true;
                        })
                        .map((student) => {
                          const overdueBillets = getStudentOverdueBillets(student.id);
                          const isDelinquent = overdueBillets.length > 0;
                          return (
                            <tr key={student.id} className="hover:bg-slate-50/80 transition">
                              {/* Aluno */}
                              <td className="p-3.5">
                                <div className="flex items-center gap-2.5">
                                  {student.photoUrl ? (
                                    <img
                                      src={student.photoUrl}
                                      alt={student.name}
                                      className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                                    />
                                  ) : (
                                    <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 font-bold flex items-center justify-center shrink-0">
                                      {student.name.slice(0, 1)}
                                    </div>
                                  )}
                                  <div>
                                    <strong className="text-slate-900 block font-bold text-[12px]">
                                      {student.name}
                                    </strong>
                                    <span className="text-[10px] text-slate-500 font-mono block">
                                      CPF: {student.cpf || 'Não informado'}
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-mono">
                                      {student.enrollmentNumber ? `Mat. ${student.enrollmentNumber} • ` : ''}
                                      Matrícula {formatSafeDateBRL(student.enrollmentDate)}
                                    </span>
                                  </div>
                                </div>
                              </td>

                              {/* Curso e Turma */}
                              <td className="p-3.5">
                                <span className="font-bold text-slate-800 block">{student.courseName}</span>
                                <span className="text-[10.5px] text-indigo-600 font-medium">
                                  {student.className || 'Sem turma'}
                                </span>
                              </td>

                              {/* Status Acadêmico */}
                              <td className="p-3.5">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                    student.status === 'Ativo'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : student.status === 'Suspenso'
                                      ? 'bg-amber-50 text-amber-800 border border-amber-300'
                                      : student.status === 'Cancelado'
                                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                      : student.status === 'Trancado'
                                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                                  }`}
                                >
                                  {student.status}
                                </span>
                              </td>

                              {/* Situação Financeira (Inadimplente ou Em Dia) */}
                              <td className="p-3.5">
                                {isDelinquent ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (onOpenBillet && overdueBillets[0]) {
                                        onOpenBillet(overdueBillets[0]);
                                      } else if (onOpenStudentDetails) {
                                        onOpenStudentDetails(student);
                                      }
                                    }}
                                    className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[10.5px] font-bold flex items-center gap-1 hover:bg-rose-100 transition shadow-2xs group text-left"
                                    title="Clique para abrir os boletos em atraso deste aluno"
                                  >
                                    <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
                                    <span>Inadimplente ({overdueBillets.length} {overdueBillets.length === 1 ? 'boleto' : 'boletos'})</span>
                                    <ExternalLink className="w-2.5 h-2.5 opacity-60 group-hover:opacity-100" />
                                  </button>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold inline-flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    <span>Em dia</span>
                                  </span>
                                )}
                              </td>

                              {/* Responsável e Contato */}
                              <td className="p-3.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-slate-800 text-[11px]">
                                    {student.phone}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenWhatsApp(
                                        student.name,
                                        student.phone,
                                        student.email,
                                        `Olá ${student.name}! Tudo bem? Sou do setor de atendimento da escola.`
                                      )
                                    }
                                    className="p-1 rounded-md bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-600 transition shadow-2xs"
                                    title="Abrir WhatsApp"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                  </button>
                                </div>
                                <span className="text-[10px] text-slate-400 block truncate">
                                  Resp: {student.parent?.name || 'Próprio'}
                                </span>
                              </td>

                              {/* Mensalidade */}
                              <td className="p-3.5 text-right font-mono font-bold text-slate-900 text-xs">
                                R$ {student.monthlyFee?.toFixed(2)}
                              </td>

                              {/* Ações */}
                              <td className="p-3.5 text-right space-x-1 whitespace-nowrap">
                                {onOpenStudentDetails && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenStudentDetails(student)}
                                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition"
                                  >
                                    Ver Ficha
                                  </button>
                                )}
                                {isDelinquent && onOpenBillet && overdueBillets[0] && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenBillet(overdueBillets[0])}
                                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition shadow-2xs"
                                  >
                                    Boletos
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SUB-VIEW 2: LEADS (PROSPECÇÃO & QUALIFICAÇÃO - NUNCA COMPRARAM) */}
          {contatosSubTab === 'leads' && (
            <div className="space-y-3">
              {/* Temperature & Macro Filter Pills */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { id: 'todos', label: 'Todos os Leads', count: leads.filter((l) => l.stage !== 'matriculado').length },
                    { id: 'Quente', label: '🔥 Quente', count: leads.filter((l) => l.stage !== 'matriculado' && l.classificacao === 'Quente').length },
                    { id: 'Morno', label: '⚡ Morno', count: leads.filter((l) => l.stage !== 'matriculado' && l.classificacao === 'Morno').length },
                    { id: 'Frio', label: '❄️ Frio', count: leads.filter((l) => l.stage !== 'matriculado' && l.classificacao === 'Frio').length },
                    { id: 'Macro', label: '🏷️ Macro', count: leads.filter((l) => l.stage !== 'matriculado' && l.isMacro).length },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setLeadsTempFilter(f.id as any)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1 border ${
                        leadsTempFilter === f.id
                          ? f.id === 'Quente'
                            ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                            : f.id === 'Morno'
                            ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                            : f.id === 'Frio'
                            ? 'bg-cyan-600 text-white border-cyan-600 shadow-2xs'
                            : f.id === 'Macro'
                            ? 'bg-purple-700 text-white border-purple-700 shadow-2xs'
                            : 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                          : 'bg-white text-slate-600 hover:bg-slate-100 border-slate-200'
                      }`}
                    >
                      <span>{f.label}</span>
                      <span className="font-mono text-[10px] opacity-80">({f.count})</span>
                    </button>
                  ))}
                </div>

                <span className="text-xs text-slate-400 font-mono">
                  Nunca compraram (aguardando fechamento)
                </span>
              </div>

              {/* Table of Leads */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto subtle-scrollbar">
                  <table className="w-full min-w-[760px] text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-200">
                      <tr>
                        <th className="p-3.5">Lead / Responsável</th>
                        <th className="p-3.5">Contato / WhatsApp</th>
                        <th className="p-3.5">Curso de Interesse</th>
                        <th className="p-3.5">Classificação</th>
                        <th className="p-3.5">Etapa no Funil</th>
                        <th className="p-3.5">SLA / Prazo</th>
                        <th className="p-3.5">Origem</th>
                        <th className="p-3.5 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLeads
                        .filter((lead) => {
                          if (lead.stage === 'matriculado') return false;
                          if (leadsTempFilter === 'Quente') return lead.classificacao === 'Quente';
                          if (leadsTempFilter === 'Morno') return lead.classificacao === 'Morno';
                          if (leadsTempFilter === 'Frio') return lead.classificacao === 'Frio';
                          if (leadsTempFilter === 'Macro') return lead.isMacro === true;
                          return true;
                        })
                        .map((lead) => {
                          const conf = STAGE_CONFIG[lead.stage];
                          const sla = calculateLeadSLA(lead);
                          return (
                            <tr key={lead.id} className="hover:bg-slate-50/80 transition">
                              {/* Nome & Macro Info */}
                              <td className="p-3.5">
                                <div className="flex items-center gap-2">
                                  <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs shrink-0">
                                    {lead.name.slice(0, 1)}
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <strong className="text-slate-900 block font-bold text-xs">
                                        {lead.name}
                                      </strong>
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
                                        Turno: {lead.preferredShift} • R$ {lead.estimatedValue?.toLocaleString('pt-BR')}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>

                              {/* Contato */}
                              <td className="p-3.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-slate-800 text-[11px]">{lead.phone}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenWhatsApp(
                                        lead.name,
                                        lead.phone,
                                        lead.email,
                                        `Olá ${lead.name}! Tudo bem? Sou da equipe comercial e gostaria de tirar suas dúvidas sobre o curso de ${lead.courseOfInterest}.`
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

                              {/* Curso de Interesse */}
                              <td className="p-3.5 font-bold text-indigo-700">
                                {lead.courseOfInterest}
                              </td>

                              {/* Classificação / Temperatura */}
                              <td className="p-3.5">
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
                                        title={`Mudar para ${temp}`}
                                      >
                                        {temp === 'Quente' ? '🔥' : temp === 'Morno' ? '⚡' : '❄️'} {temp}
                                      </button>
                                    );
                                  })}
                                </div>
                              </td>

                              {/* Etapa do Funil */}
                              <td className="p-3.5">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${conf.bg} ${conf.text} ${conf.border}`}
                                >
                                  {conf.label}
                                </span>
                              </td>

                              {/* SLA / Prazo */}
                              <td className="p-3.5">
                                <div className="space-y-1 max-w-[90px]">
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

                              {/* Origem */}
                              <td className="p-3.5 text-slate-600 text-[11px]">
                                {lead.source}
                              </td>

                              {/* Ações */}
                              <td className="p-3.5 text-right space-x-1 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setInteractionLead(lead)}
                                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition"
                                >
                                  Histórico
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConversionLead(lead)}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-2xs"
                                >
                                  Matricular
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW: GOALS & PERFORMANCE */}
      {activeView === 'metas' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                Desempenho Comercial & Metas de Captação
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Acompanhamento semanal de conversões e eficiência do time de admissões.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Meta Geral de Matrículas (Semestre 2026.1)</span>
                  <span>{goalCurrent} de {goalTarget} alunos ({goalPercent}%)</span>
                </div>
                <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden">
                  <div
                    className="bg-indigo-600 h-3 rounded-full transition-all"
                    style={{ width: `${goalPercent}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
                  <span className="text-[10px] text-slate-500 uppercase font-bold">Inglês A1/A2</span>
                  <p className="text-lg font-black text-slate-900 mt-1">18 / 20</p>
                  <span className="text-[10px] text-emerald-600 font-semibold">90% da meta</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
                  <span className="text-[10px] text-slate-500 uppercase font-bold">Inglês B1/B2</span>
                  <p className="text-lg font-black text-slate-900 mt-1">10 / 12</p>
                  <span className="text-[10px] text-indigo-600 font-semibold">83% da meta</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
                  <span className="text-[10px] text-slate-500 uppercase font-bold">Espanhol</span>
                  <p className="text-lg font-black text-slate-900 mt-1">6 / 10</p>
                  <span className="text-[10px] text-amber-600 font-semibold">60% da meta</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
                  <span className="text-[10px] text-slate-500 uppercase font-bold">Informática</span>
                  <p className="text-lg font-black text-slate-900 mt-1">5 / 8</p>
                  <span className="text-[10px] text-indigo-600 font-semibold">62% da meta</span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-indigo-50/60 rounded-xl border border-indigo-100 text-xs text-indigo-900 space-y-1">
              <h4 className="font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                Dica da Coordenação Comercial
              </h4>
              <p className="text-indigo-700 leading-relaxed text-[11px]">
                A maior taxa de conversão ocorre nas primeiras 2 horas após o envio da pré-matrícula. Sempre que receber um novo lead, envie uma mensagem no WhatsApp com a apresentação do curso e convite para conhecer o laboratório presencialmente.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h3 className="font-bold text-sm text-slate-900">Origem dos Leads</h3>
            <p className="text-xs text-slate-500">Canais que mais geram inscrições no funil:</p>

            <div className="space-y-3 text-xs">
              {[
                { source: 'Meta (Instagram / Facebook)', count: 42, pct: 45, color: 'bg-indigo-600' },
                { source: 'Google Ads (Pesquisa)', count: 26, pct: 28, color: 'bg-blue-500' },
                { source: 'Indicação de Alunos', count: 15, pct: 16, color: 'bg-emerald-500' },
                { source: 'Outdoor & Fachada', count: 10, pct: 11, color: 'bg-amber-500' },
              ].map((item) => (
                <div key={item.source} className="space-y-1">
                  <div className="flex justify-between text-slate-700">
                    <span className="font-medium">{item.source}</span>
                    <span className="font-bold">{item.count} leads ({item.pct}%)</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-2 rounded-full ${item.color}`}
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CADASTRAR NOVO LEAD */}
      {isNewLeadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-base text-slate-900">
                Cadastrar Novo Lead Comercial
              </h3>
              <button
                onClick={() => setIsNewLeadOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateLead} className="space-y-4 text-xs">
              {/* Checkbox Macro (Ação em Massa) */}
              <div className="p-3.5 bg-purple-50/90 rounded-2xl border-2 border-purple-200 flex items-start gap-3 cursor-pointer hover:bg-purple-50 transition">
                <input
                  type="checkbox"
                  id="macroLeadCheckboxModal"
                  checked={isMacroLead}
                  onChange={(e) => setIsMacroLead(e.target.checked)}
                  className="mt-0.5 w-4 h-4 text-purple-600 rounded border-purple-300 focus:ring-purple-500 cursor-pointer"
                />
                <label htmlFor="macroLeadCheckboxModal" className="cursor-pointer select-none flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-black text-xs text-purple-900 uppercase tracking-wide">
                      Macro (Ação em Massa da Escola)
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-purple-200 text-purple-900 text-[9.5px] font-bold">
                      Repick no Pós-Vendas
                    </span>
                  </div>
                  <p className="text-[11px] text-purple-700 mt-0.5 leading-snug">
                    Para ações fortes da escola onde os pais chegam em massa. Exige apenas o essencial para velocidade máxima.
                  </p>
                </label>
              </div>

              {/* MODO MACRO: 4 CAMPOS RÁPIDOS */}
              {isMacroLead ? (
                <div className="space-y-3 p-3 bg-slate-50 rounded-2xl border border-slate-200 animate-in fade-in">
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      1. Nome do Responsável *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Roberto Santana"
                      value={macroResponsibleName}
                      onChange={(e) => setMacroResponsibleName(e.target.value)}
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-xl focus:ring-1 focus:ring-purple-500 font-semibold text-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-800 mb-1">
                        2. Nome da Criança / Adolescente *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: Enzo Gabriel Santana"
                        value={macroChildName}
                        onChange={(e) => setMacroChildName(e.target.value)}
                        className="w-full p-2.5 bg-white border border-slate-300 rounded-xl focus:ring-1 focus:ring-purple-500 font-semibold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-800 mb-1">
                        3. Idade *
                      </label>
                      <input
                        type="number"
                        min="2"
                        max="25"
                        required
                        placeholder="Ex: 11"
                        value={macroChildAge}
                        onChange={(e) => setMacroChildAge(e.target.value)}
                        className="w-full p-2.5 bg-white border border-slate-300 rounded-xl focus:ring-1 focus:ring-purple-500 font-semibold text-slate-900 font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      4. Contato / WhatsApp do Responsável *
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder={STANDARD_PLACEHOLDERS.phone}
                      value={macroPhone}
                      onChange={(e) => setMacroPhone(maskPhone(e.target.value))}
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-xl focus:ring-1 focus:ring-purple-500 font-semibold text-slate-900 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      Classificação Inicial
                    </label>
                    <div className="flex gap-2">
                      {(['Quente', 'Morno', 'Frio'] as const).map((temp) => (
                        <button
                          key={temp}
                          type="button"
                          onClick={() => setMacroClassificacao(temp)}
                          className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1 ${
                            macroClassificacao === temp
                              ? temp === 'Quente'
                                ? 'bg-rose-600 text-white border-rose-600'
                                : temp === 'Morno'
                                ? 'bg-amber-500 text-white border-amber-500'
                                : 'bg-cyan-600 text-white border-cyan-600'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <span>{temp === 'Quente' ? '🔥' : temp === 'Morno' ? '⚡' : '❄️'}</span>
                          <span>{temp}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                /* MODO PADRÃO COMPLETO */
                <div className="space-y-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nome Completo do Candidato / Aluno *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Mariana Castro"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-500 font-medium"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Contato / WhatsApp *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder={STANDARD_PLACEHOLDERS.phone}
                        value={newPhone}
                        onChange={(e) => setNewPhone(maskPhone(e.target.value))}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-500 font-medium font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">E-mail</label>
                      <input
                        type="email"
                        placeholder={STANDARD_PLACEHOLDERS.email}
                        value={newEmail}
                        onChange={(e) => setNewEmail(normalizeEmail(e.target.value))}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-500 font-medium"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Curso de Interesse
                      </label>
                      <select
                        value={newCourse}
                        onChange={(e) => setNewCourse(e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-500 font-medium"
                      >
                        {courses.map((c) => (
                          <option key={c.id} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Turno Preferido
                      </label>
                      <select
                        value={newShift}
                        onChange={(e) => setNewShift(e.target.value as any)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-500 font-medium"
                      >
                        <option value="Manhã">Manhã</option>
                        <option value="Tarde">Tarde</option>
                        <option value="Noite">Noite</option>
                        <option value="Sábado">Sábado</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Canal / Origem do Lead
                      </label>
                      <select
                        value={newSource}
                        onChange={(e) => setNewSource(e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-500 font-medium"
                      >
                        <option value="Meta (Instagram/FB)">Meta (Instagram/FB)</option>
                        <option value="Google Ads">Google Ads</option>
                        <option value="Indicação">Indicação de Aluno</option>
                        <option value="Outdoor & Panfleto">Outdoor & Panfleto</option>
                        <option value="Visita Espontânea">Visita Espontânea</option>
                        <option value="WhatsApp Direto">WhatsApp Direto</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Próximo Follow-up
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: 2026-10-28 14:00"
                        value={newNextDate}
                        onChange={(e) => setNewNextDate(e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-500 font-medium font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Observações / Interesses Específicos
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Ex: Tem interesse em turmas noturnas focadas em conversação..."
                      value={newNotes}
                      onChange={(e) => setNewNotes(e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-500 font-medium"
                    />
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsNewLeadOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow"
                >
                  Salvar Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: HISTÓRICO & REGISTRAR INTERAÇÃO */}
      {interactionLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Histórico de Atendimento
                </h3>
                <p className="text-xs text-indigo-600 font-medium">
                  {interactionLead.name} • {interactionLead.courseOfInterest}
                </p>
              </div>
              <button
                onClick={() => setInteractionLead(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Existing Interactions Timeline */}
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {interactionLead.interactions.length === 0 ? (
                <div className="p-3 text-center text-slate-400 text-xs bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  Nenhuma interação registrada ainda.
                </div>
              ) : (
                interactionLead.interactions.map((it) => (
                  <div key={it.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                    <div className="flex justify-between items-center text-[10px] text-slate-400 mb-1">
                      <span className="font-bold text-indigo-600">{it.type}</span>
                      <span>{it.date} • {it.user}</span>
                    </div>
                    <p className="text-slate-700 leading-relaxed">{it.notes}</p>
                  </div>
                ))
              )}
            </div>

            {/* Form to Add New Interaction */}
            <form onSubmit={handleAddInteractionSubmit} className="pt-3 border-t border-slate-200 space-y-3 text-xs">
              <h4 className="font-bold text-slate-800">Registrar Novo Contato</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tipo de Ação</label>
                  <select
                    value={interType}
                    onChange={(e) => setInterType(e.target.value as any)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Ligação">Ligação Telefônica</option>
                    <option value="E-mail">E-mail</option>
                    <option value="Visita Presencial">Visita Presencial</option>
                    <option value="Reunião Online">Reunião Online</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Resumo da Conversa / Próximo Passo *
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="Ex: Alinhado que o candidato comparecerá nesta quarta para fazer teste de nível e aula experimental."
                  value={interNotes}
                  onChange={(e) => setInterNotes(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInteractionLead(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow"
                >
                  Registrar Interação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: FECHAR LEAD (GANHO) COM DIVISÃO DE VENDA */}
      <LeadClosingSplitModal
        isOpen={Boolean(conversionLead)}
        lead={conversionLead}
        classes={classes}
        courses={courses}
        colaboradores={resolvedColaboradores}
        userAccounts={resolvedUserAccounts}
        currentUser={currentUser}
        initialEnrollChecked={conversionLead ? !conversionLead.convertedStudentId : true}
        onClose={() => setConversionLead(null)}
        onConfirm={handleConfirmClosingSplit}
      />
    </div>
  );
};
