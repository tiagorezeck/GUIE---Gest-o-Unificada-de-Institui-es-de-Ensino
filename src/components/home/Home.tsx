import React, { useMemo, useState } from 'react';
import {
  Users,
  BookOpen,
  CreditCard,
  UserPlus,
  Calendar,
  Clock,
  ArrowRight,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  School,
  Sparkles,
  Send,
  ShieldAlert,
  Navigation,
  MessageSquare,
  ChevronDown,
  CalendarClock,
} from 'lucide-react';
import {
  Student,
  ClassItem,
  PreEnrollment,
  Billet,
  UserProfile,
  SchoolInfo,
  Lead,
  SchoolAnnouncement,
} from '../../types';
import { HorariosCalendarioView } from '../calendar/HorariosCalendarioView';
import { AudienceDemographicsPanel } from '../shared/AudienceDemographicsPanel';
import {
  DeepNavTarget,
  DiagnosticDomain,
  OperationalDiagnosticItem,
  getDiagnosticDomainLabel,
} from '../../utils/schoolDiagnostics';

interface Props {
  students: Student[];
  leads?: Lead[];
  classes: ClassItem[];
  preEnrollments: PreEnrollment[];
  billets: Billet[];
  currentUser: UserProfile;
  schoolInfo: SchoolInfo;
  pendingUsersCount?: number;
  diagnostics: OperationalDiagnosticItem[];
  onNavigate: (route: string) => void;
  onDeepNavigate: (target: DeepNavTarget) => void;
  onOpenAiAgent: (initialPrompt?: string) => void;
  onOpenAccessManagement?: () => void;
  agendaAtivaEnabled?: boolean;
  canAccessAgendaAtiva?: boolean;
  onOpenAgendaAtiva?: () => void;
  announcements?: SchoolAnnouncement[];
}

type DomainFilter = 'all' | DiagnosticDomain;

export const Home: React.FC<Props> = ({
  students,
  leads = [],
  classes,
  preEnrollments,
  billets,
  currentUser,
  schoolInfo,
  pendingUsersCount = 0,
  diagnostics,
  onNavigate,
  onDeepNavigate,
  onOpenAiAgent,
  onOpenAccessManagement,
  agendaAtivaEnabled = true,
  canAccessAgendaAtiva = false,
  onOpenAgendaAtiva,
  announcements = [],
}) => {
  const [domainFilter, setDomainFilter] = useState<DomainFilter>('all');
  const [quickPrompt, setQuickPrompt] = useState('');
  const [prioritiesExpanded, setPrioritiesExpanded] = useState(false);

  const activeStudents = students.filter((s) => s.status === 'Ativo');
  const pendingPreEnrollments = preEnrollments.filter((p) => p.status === 'Pendente');
  const openBillets = billets.filter((b) => b.status === 'Aberto');
  const overdueBillets = billets.filter((b) => b.status === 'Vencido');
  const activeClasses = classes.filter((c) => c.status === 'Em andamento' || c.status === 'Aberta');

  const formattedToday = new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const domainCounts = useMemo(() => {
    const counts: Record<DomainFilter, number> = {
      all: diagnostics.length,
      financeiro: 0,
      pedagogico: 0,
      secretaria: 0,
      ouvidoria_rh: 0,
    };
    diagnostics.forEach((d) => {
      counts[d.domain] += 1;
    });
    return counts;
  }, [diagnostics]);

  const criticalCount = useMemo(
    () => diagnostics.filter((d) => d.severity === 'critico').length,
    [diagnostics]
  );

  const visibleDiagnostics = useMemo(() => {
    if (domainFilter === 'all') return diagnostics;
    return diagnostics.filter((d) => d.domain === domainFilter);
  }, [diagnostics, domainFilter]);

  const quickSuggestions = useMemo(() => {
    if (diagnostics.length > 0) {
      return diagnostics.slice(0, 3).map((d) => ({
        label: d.title,
        prompt: d.aiPrompt,
      }));
    }
    return [
      {
        label: 'Resumo financeiro e boletos',
        prompt: 'Faça um resumo financeiro atual da escola e dos boletos em aberto.',
      },
      {
        label: 'Situação das turmas e notas',
        prompt: 'Como estão as turmas ativas, frequências e notas dos alunos?',
      },
      {
        label: 'Onde emito um aditivo de contrato?',
        prompt: 'Me leve para a tela de contratos para emitir um aditivo de contrato.',
      },
    ];
  }, [diagnostics]);

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = quickPrompt.trim();
    if (!clean) {
      onOpenAiAgent();
      return;
    }
    setQuickPrompt('');
    onOpenAiAgent(clean);
  };

  const severityMeta = {
    critico: {
      label: 'Crítico',
      tagClass: 'bg-rose-50 text-rose-700 border-rose-200',
      iconColor: 'text-rose-600',
    },
    atencao: {
      label: 'Atenção',
      tagClass: 'bg-amber-50 text-amber-800 border-amber-200',
      iconColor: 'text-amber-600',
    },
    info: {
      label: 'Monitorar',
      tagClass: 'bg-slate-100 text-slate-700 border-slate-200',
      iconColor: 'text-indigo-600',
    },
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Main Operational Command & AI Diagnosis Card */}
      <section className="rounded-2xl bg-slate-900 text-white border border-slate-800 overflow-hidden">
        <div className="p-5 sm:p-7 space-y-5">
          {/* Header Row */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 text-indigo-300 font-medium">
                  <School className="w-3.5 h-3.5" />
                  <span>{schoolInfo.name}</span>
                </span>
                <span>·</span>
                <span className="font-mono tabular-nums">{formattedToday}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Olá, {currentUser.name.split(' ')[0]}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="px-3.5 py-2 rounded-xl bg-slate-800/80 border border-slate-700/80 text-xs">
                <span className="text-slate-400 block text-[10px] uppercase tracking-wider font-semibold">
                  Diagnóstico do Sistema
                </span>
                <span className="font-mono tabular-nums font-bold text-sm text-white">
                  {diagnostics.length === 0 ? (
                    <span className="text-emerald-400">Tudo em dia</span>
                  ) : (
                    <>
                      {diagnostics.length} alerta(s)
                      {criticalCount > 0 && (
                        <span className="text-rose-400"> · {criticalCount} crítico(s)</span>
                      )}
                    </>
                  )}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onOpenAiAgent()}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>Abrir Agente de IA GUIE</span>
              </button>
            </div>
          </div>

          {/* Direct AI Command Bar */}
          <form onSubmit={handleAskSubmit} className="space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Sparkles className="w-4 h-4 text-indigo-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  placeholder="Pergunte ao Agente de IA GUIE o que precisa resolver, peça análises ou mande abrir qualquer tela..."
                  className="w-full pl-10 pr-4 py-3 bg-slate-950/70 border border-slate-700 focus:border-indigo-500 rounded-xl text-sm text-white placeholder:text-slate-400 outline-none transition"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-3 bg-white text-slate-900 hover:bg-indigo-50 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Perguntar ao GUIE</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="text-slate-400 font-medium">Sugestões:</span>
              {quickSuggestions.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onOpenAiAgent(s.prompt)}
                  className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition truncate max-w-xs"
                  title={s.prompt}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </form>
        </div>

        {/* Barra de Recolher / Expandir Prioridades (Seta branca quando sem novidades, piscando quando houver algo) */}
        <button
          type="button"
          onClick={() => setPrioritiesExpanded((prev) => !prev)}
          aria-expanded={prioritiesExpanded}
          className="w-full bg-slate-950/70 hover:bg-slate-950 border-t border-slate-800 px-5 sm:px-7 py-3 flex items-center justify-between gap-3 text-left transition cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldAlert className={`w-4 h-4 shrink-0 ${diagnostics.length > 0 ? 'text-amber-300' : 'text-white/80'}`} />
            <span className="text-xs font-bold text-white truncate">
              Prioridades para Ver e Resolver Agora
            </span>
            <span className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
              · {diagnostics.length === 0
                ? 'Sem pendências novas'
                : `${diagnostics.length} item(ns)${criticalCount > 0 ? ` (${criticalCount} crítico)` : ''}`}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-semibold text-slate-300">
              {prioritiesExpanded ? 'Recolher' : 'Expandir'}
            </span>
            <span
              className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border transition-colors ${
                diagnostics.length > 0
                  ? 'border-amber-400/50 bg-amber-400/10'
                  : 'border-white/25 bg-white/5'
              }`}
              title={
                diagnostics.length > 0
                  ? 'Há prioridades novas aguardando atenção'
                  : 'Nenhuma novidade pendente'
              }
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${
                  prioritiesExpanded ? 'rotate-180' : ''
                } ${diagnostics.length > 0 ? 'guie-arrow-blink' : 'text-white'}`}
              />
            </span>
          </div>
        </button>

        {/* Real-Time Operational Priorities Strip */}
        {prioritiesExpanded && (
        <div className="bg-white text-slate-900 border-t border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-indigo-600" />
                <span>Prioridades para Ver e Resolver Agora</span>
              </h2>
              <p className="text-xs text-slate-500">
                Monitoramento em tempo real de boletos, notas, frequência, documentos, contas e ocorrências.
              </p>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto subtle-scrollbar pb-1 md:pb-0">
              {(
                [
                  { id: 'all', label: 'Tudo' },
                  { id: 'financeiro', label: 'Financeiro' },
                  { id: 'pedagogico', label: 'Pedagógico' },
                  { id: 'secretaria', label: 'Secretaria' },
                  { id: 'ouvidoria_rh', label: 'Ouvidoria & RH' },
                ] as Array<{ id: DomainFilter; label: string }>
              ).map((tab) => {
                const count = domainCounts[tab.id];
                const active = domainFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDomainFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 border ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        active ? 'text-indigo-300' : 'text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {visibleDiagnostics.length === 0 ? (
            <div className="p-5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Nenhuma pendência crítica nesta área
                  </p>
                  <p className="text-xs text-slate-500">
                    Os dados reais desta categoria estão em conformidade no momento.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onOpenAiAgent('Faça uma revisão geral de toda a escola e me diga o que acompanhar hoje.')
                }
                className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0"
              >
                Pedir Revisão ao GUIE
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
              {visibleDiagnostics.map((item) => {
                const meta = severityMeta[item.severity];
                return (
                  <div
                    key={item.id}
                    className="p-4 hover:bg-slate-50/80 transition flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${meta.tagClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                          {getDiagnosticDomainLabel(item.domain)}
                        </span>
                        {item.metricValue && (
                          <span className="text-[11px] font-mono tabular-nums font-bold text-slate-800">
                            · {item.metricValue}
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                      <p className="text-xs text-slate-600">{item.summary}</p>
                      <p className="text-[11px] text-slate-500">
                        <strong className="text-slate-700">O que fazer:</strong> {item.suggestedAction}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenAiAgent(item.aiPrompt)}
                        className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Resolver com IA</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onDeepNavigate(
                            item.entityTarget || {
                              route: item.route,
                              subTab: item.subTab,
                            }
                          )
                        }
                        className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>{item.actionLabel}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        )}
      </section>

      {/* Pending First-Access Approvals Banner (Admin, Sócio & Diretor) */}
      {(currentUser.role === 'master' || currentUser.role === 'socio' || currentUser.role === 'diretor') &&
        pendingUsersCount > 0 &&
        onOpenAccessManagement && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <p className="text-sm font-bold text-amber-950 font-mono tabular-nums">
                  {pendingUsersCount} solicitação(ões) de primeiro acesso aguardando autorização
                </p>
                <p className="text-xs text-amber-800">
                  Novos usuários cadastrados precisam da sua aprovação para entrar no sistema.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenAccessManagement}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <span>Revisar & Aprovar Acessos</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <div
          onClick={() => onDeepNavigate({ route: '/secretaria', subTab: 1 })}
          className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-indigo-300 cursor-pointer transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Alunos Ativos
            </span>
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 font-mono tabular-nums">
            <span className="text-3xl font-bold text-slate-900">{activeStudents.length}</span>
            <span className="text-xs text-slate-400 ml-2">de {students.length} cadastrados</span>
          </div>
          <p className="mt-2 text-xs text-emerald-600 flex items-center gap-1 font-medium">
            <TrendingUp className="w-3.5 h-3.5" /> Matrículas em andamento
          </p>
        </div>

        <div
          onClick={() => onDeepNavigate({ route: '/secretaria', subTab: 2 })}
          className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-indigo-300 cursor-pointer transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Turmas em Curso
            </span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <BookOpen className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 font-mono tabular-nums">
            <span className="text-3xl font-bold text-slate-900">{activeClasses.length}</span>
            <span className="text-xs text-slate-400 ml-2">turmas ativas</span>
          </div>
          <p className="mt-2 text-xs text-indigo-600 font-medium">
            Clique para abrir a grade de turmas
          </p>
        </div>

        <div
          onClick={() => onDeepNavigate({ route: '/secretaria', subTab: 3 })}
          className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-amber-300 cursor-pointer transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Pré-Matrículas
            </span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
              <UserPlus className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 font-mono tabular-nums">
            <span className="text-3xl font-bold text-slate-900">{pendingPreEnrollments.length}</span>
            <span className="text-xs text-slate-400 ml-2">novas solicitações</span>
          </div>
          <p className="mt-2 text-xs text-amber-600 font-medium flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> Aguardando efetivação
          </p>
        </div>

        <div
          onClick={() => onDeepNavigate({ route: '/adm', subTab: 4 })}
          className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-rose-300 cursor-pointer transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Boletos Pendentes
            </span>
            <div className="p-2 bg-rose-50 text-rose-600 rounded-xl">
              <CreditCard className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 font-mono tabular-nums">
            <span className="text-3xl font-bold text-slate-900">{openBillets.length}</span>
            <span className="text-xs text-rose-600 font-semibold ml-2">
              ({overdueBillets.length} vencidos)
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 font-medium">
            Prontos para baixa na administração
          </p>
        </div>
      </div>

      {/* SEÇÃO PRINCIPAL: CALENDÁRIO DE HORÁRIOS AJUSTADO À TELA (16:9) */}
      <div className="space-y-2 scroll-mt-[72px]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-600" />
            <span>Calendário de Horários, Turmas & Eventos</span>
          </h2>
          <p className="text-xs text-slate-500">
            Grade horária com as turmas fixadas e eventos escolares agendados
          </p>
        </div>

        <HorariosCalendarioView
          fitViewport
          onNavigateToClass={() => onDeepNavigate({ route: '/secretaria', subTab: 2 })}
        />
      </div>

      {/* Dados Demográficos: Alunos (Sexo e Faixa Etária) e Leads (Responsável) */}
      <AudienceDemographicsPanel students={students} leads={leads} />

      {/* Bottom Operational Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Grade de Turmas Ativas</h3>
              <p className="text-xs text-slate-500">Cursos regulares e horários</p>
            </div>
            <button
              type="button"
              onClick={() => onDeepNavigate({ route: '/secretaria', subTab: 2 })}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Ver todas</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {classes.slice(0, 6).map((c) => (
              <div
                key={c.id}
                className="py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50 px-2 rounded-lg transition"
              >
                <div className="space-y-0.5">
                  <span className="font-bold text-slate-900 text-sm">{c.name}</span>
                  <p className="text-slate-500">
                    {c.courseName} · {c.teacherName}
                  </p>
                  <p className="text-slate-400">
                    Dias: <strong className="text-slate-600">{c.scheduleDays.join(', ')}</strong> (
                    <span className="font-mono">{c.scheduleTime}</span>) · {c.room}
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-block px-2 py-0.5 bg-indigo-50 text-indigo-700 font-semibold rounded-md text-[11px] font-mono tabular-nums">
                    {c.enrolledStudentIds.length} / {c.maxCapacity} alunos
                  </span>
                  <span className="block text-[10px] text-slate-400 mt-1">Status: {c.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-indigo-900 text-white rounded-2xl p-6 space-y-4 border border-indigo-800">
            <div className="flex items-center space-x-2.5">
              <span className="p-2 bg-white/10 rounded-xl">
                <ExternalLink className="w-5 h-5 text-indigo-200" />
              </span>
              <div>
                <h3 className="font-bold text-sm">Portal de Pré-Matrícula</h3>
                <p className="text-[11px] text-indigo-200">Página pública para novos alunos</p>
              </div>
            </div>
            <p className="text-xs text-indigo-100 leading-relaxed">
              Compartilhe este link com novos interessados para preencherem a matrícula online pelo celular ou computador.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/estudante/matricula')}
              className="w-full py-2.5 bg-white text-indigo-900 hover:bg-indigo-50 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-2"
            >
              <span>Abrir Formulário de Pré-Matrícula</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          {agendaAtivaEnabled && canAccessAgendaAtiva && (
            <div className="bg-slate-900 text-white rounded-2xl p-6 space-y-4 border border-slate-800">
              <div className="flex items-center space-x-2.5">
                <span className="p-2 bg-indigo-500/20 border border-indigo-500/30 rounded-xl">
                  <CalendarClock className="w-5 h-5 text-indigo-400" />
                </span>
                <div>
                  <h3 className="font-bold text-sm">Agenda Ativa</h3>
                  <p className="text-[11px] text-slate-400">Eventos, Links Públicos & QR Codes</p>
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Acesse o motor completo de eventos e agendamentos com sincronização direta para os funis individuais do Comercial e Marketing.
              </p>
              <button
                type="button"
                onClick={() => (onOpenAgendaAtiva ? onOpenAgendaAtiva() : onNavigate('/agenda-ativa'))}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-2"
              >
                <CalendarClock className="w-4 h-4" />
                <span>Entrar no Agenda Ativa</span>
              </button>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Pré-Matrículas Recentes</h3>
              <span className="text-xs font-semibold font-mono tabular-nums px-2 py-0.5 bg-amber-100 text-amber-800 rounded-md">
                {pendingPreEnrollments.length} pendentes
              </span>
            </div>

            <div className="space-y-3 text-xs">
              {preEnrollments.slice(0, 4).map((pre) => (
                <div
                  key={pre.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{pre.studentName}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-md font-semibold ${
                        pre.status === 'Pendente'
                          ? 'bg-amber-100 text-amber-800'
                          : pre.status === 'Matriculado'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {pre.status}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    Interesse: <strong className="text-slate-800">{pre.courseName}</strong> (
                    {pre.preferredShift})
                  </p>
                  <p className="text-[11px] text-slate-400 font-mono">
                    {pre.phone} · {pre.email}
                  </p>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onDeepNavigate({ route: '/secretaria', subTab: 3 })}
              className="w-full mt-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold transition text-center"
            >
              Gerenciar Pré-Matrículas
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
