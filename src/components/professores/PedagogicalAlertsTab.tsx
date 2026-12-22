import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileWarning,
  Info,
  MessageCircle,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { PedagogicalAlertItem, PedagogicalAlertSeverity, UserProfile } from '../../types';
import { useSchoolStore } from '../../services/store';
import {
  buildPedagogicalWhatsAppUrl,
  computePedagogicalCompliance,
} from '../../utils/pedagogicalComplianceEngine';

interface PedagogicalAlertsTabProps {
  currentUser: UserProfile;
  scopedClassIds?: string[];
  onJumpToTab: (targetTab: number, classId?: string, sourceDocId?: string, studentId?: string) => void;
}

type AudienceFilter = 'professor' | 'aluno' | 'conformidade';

const SEVERITY_META: Record<
  PedagogicalAlertSeverity,
  { label: string; textClass: string; bgClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  critico: {
    label: 'Crítico',
    textClass: 'text-rose-700',
    bgClass: 'bg-rose-50',
    icon: AlertTriangle,
  },
  atencao: {
    label: 'Atenção',
    textClass: 'text-amber-700',
    bgClass: 'bg-amber-50',
    icon: AlertCircle,
  },
  info: {
    label: 'Info',
    textClass: 'text-indigo-700',
    bgClass: 'bg-indigo-50',
    icon: Info,
  },
};

export const PedagogicalAlertsTab: React.FC<PedagogicalAlertsTabProps> = ({
  currentUser,
  scopedClassIds,
  onJumpToTab,
}) => {
  const store = useSchoolStore();

  const [audienceTab, setAudienceTab] = useState<AudienceFilter>('professor');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [teacherFilter, setTeacherFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // WhatsApp modal state
  const [waAlert, setWaAlert] = useState<PedagogicalAlertItem | null>(null);
  const [waTargetPhone, setWaTargetPhone] = useState<string>('');
  const [waMessage, setWaMessage] = useState<string>('');

  const compliance = useMemo(() => {
    const allowedSet = scopedClassIds ? new Set(scopedClassIds) : null;
    const classes = allowedSet
      ? (store.classes || []).filter((c) => allowedSet.has(c.id))
      : store.classes || [];
    const students = allowedSet
      ? (store.students || []).filter(
          (s) =>
            allowedSet.has(s.classId) ||
            classes.some((c) => (c.enrolledStudentIds || []).includes(s.id))
        )
      : store.students || [];

    return computePedagogicalCompliance({
      schoolInfo: store.schoolInfo,
      classes,
      students,
      teachers: store.teachers,
      colaboradores: store.colaboradores,
      events: store.events,
      attendance: store.attendance || [],
      lessonLogs: store.lessonLogs || [],
      grades: store.grades || [],
      assignments: store.assignments || [],
      submissions: store.submissions || [],
      occurrences: store.occurrences || [],
      ppiDocuments: store.pedagogicalPpis || [],
      lessonPlans: store.pedagogicalLessonPlans || [],
      alertAcks: store.pedagogicalAlertAcks || [],
    });
  }, [
    scopedClassIds,
    store.schoolInfo,
    store.classes,
    store.students,
    store.teachers,
    store.colaboradores,
    store.events,
    store.attendance,
    store.lessonLogs,
    store.grades,
    store.assignments,
    store.submissions,
    store.occurrences,
    store.pedagogicalPpis,
    store.pedagogicalLessonPlans,
    store.pedagogicalAlertAcks,
  ]);

  const classOptions = useMemo(() => {
    const allowedSet = scopedClassIds ? new Set(scopedClassIds) : null;
    return (store.classes || [])
      .filter((c) => c.status !== 'Encerrada')
      .filter((c) => !allowedSet || allowedSet.has(c.id))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [store.classes, scopedClassIds]);

  const teacherOptions = useMemo(() => {
    const names = new Set<string>();
    compliance.alerts.forEach((a) => {
      if (a.teacherName?.trim()) names.add(a.teacherName.trim());
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [compliance.alerts]);

  const ackMap = useMemo(() => {
    const map = new Map<string, { action: string; actorName: string; createdAt: string }>();
    (store.pedagogicalAlertAcks || []).forEach((ack) => {
      if (!map.has(ack.alertKey)) {
        map.set(ack.alertKey, {
          action: ack.action,
          actorName: ack.actorName,
          createdAt: ack.createdAt,
        });
      }
    });
    return map;
  }, [store.pedagogicalAlertAcks]);

  const activeSourceList = useMemo(() => {
    if (audienceTab === 'professor') return compliance.teacherAlerts;
    if (audienceTab === 'aluno') return compliance.studentAlerts;
    return compliance.complianceAlerts;
  }, [audienceTab, compliance]);

  const filteredAlerts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeSourceList.filter((item) => {
      if (classFilter !== 'all' && item.classId !== classFilter) return false;
      if (teacherFilter !== 'all' && (item.teacherName || '').trim() !== teacherFilter) return false;
      if (severityFilter !== 'all' && item.severity !== severityFilter) return false;
      if (q) {
        const hay = [
          item.title,
          item.description,
          item.className,
          item.teacherName,
          item.studentName,
          item.metaLabel,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeSourceList, classFilter, teacherFilter, severityFilter, searchTerm]);

  const openWhatsAppModal = (alert: PedagogicalAlertItem) => {
    const defaultPhone = alert.parentPhone || alert.phone || '';
    setWaAlert(alert);
    setWaTargetPhone(defaultPhone);
    setWaMessage(alert.whatsappMessage || alert.description);
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(waMessage);
      toast.success('Mensagem copiada.');
    } catch {
      toast.error('Não foi possível copiar automaticamente.');
    }
  };

  const handleLogWhatsAppSent = () => {
    if (!waAlert) return;
    store.addPedagogicalAlertAck({
      alertKey: waAlert.key,
      action: 'whatsapp_enviado',
      note: waTargetPhone ? `Enviado para ${waTargetPhone}` : 'Aviso WhatsApp registrado',
      actorName: currentUser.name,
    });
    toast.success('Registro de envio salvo.');
  };

  const handleResolveAlert = (alert: PedagogicalAlertItem) => {
    store.addPedagogicalAlertAck({
      alertKey: alert.key,
      action: 'resolvido',
      note: 'Marcado como resolvido / ciência registrada',
      actorName: currentUser.name,
    });
    toast.success('Pendência marcada como resolvida.');
  };

  const waUrl = waAlert ? buildPedagogicalWhatsAppUrl(waTargetPhone, waMessage) : null;

  const docsTotalCount =
    compliance.summary.nonCompliantDocsCount + compliance.summary.awaitingReviewDocsCount;

  return (
    <div className="space-y-5">
      {/* KPI Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          {
            label: 'Total Abertos',
            value: compliance.summary.total,
            sub: 'pendências ativas',
            tone: compliance.summary.total > 0 ? 'text-slate-900' : 'text-emerald-700',
            icon: ClipboardCheck,
            iconTone: compliance.summary.total > 0 ? 'text-indigo-600' : 'text-emerald-600',
          },
          {
            label: 'Críticos',
            value: compliance.summary.critical,
            sub: 'ação imediata',
            tone: compliance.summary.critical > 0 ? 'text-rose-700' : 'text-slate-700',
            icon: AlertTriangle,
            iconTone: compliance.summary.critical > 0 ? 'text-rose-600' : 'text-slate-400',
          },
          {
            label: 'Professores',
            value: compliance.teacherAlerts.length,
            sub: 'chamada, notas, correções',
            tone: compliance.teacherAlerts.length > 0 ? 'text-amber-700' : 'text-slate-700',
            icon: UserCheck,
            iconTone: compliance.teacherAlerts.length > 0 ? 'text-amber-600' : 'text-slate-400',
          },
          {
            label: 'Alunos',
            value: compliance.studentAlerts.length,
            sub: 'atrasos, faltas, notas',
            tone: compliance.studentAlerts.length > 0 ? 'text-amber-700' : 'text-slate-700',
            icon: Users,
            iconTone: compliance.studentAlerts.length > 0 ? 'text-amber-600' : 'text-slate-400',
          },
          {
            label: 'Conformidade Docs',
            value: docsTotalCount,
            sub: `${compliance.summary.awaitingReviewDocsCount} em revisão`,
            tone: docsTotalCount > 0 ? 'text-indigo-700' : 'text-emerald-700',
            icon: FileWarning,
            iconTone: docsTotalCount > 0 ? 'text-indigo-600' : 'text-emerald-600',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600">{kpi.label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${kpi.iconTone}`} />
              </div>
              <div className={`text-2xl font-bold tabular-nums mt-2 ${kpi.tone}`}>{kpi.value}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{kpi.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Main Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {/* Segmented Audience Tabs + Info */}
        <div className="px-4 pt-3 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto subtle-scrollbar">
            {(
              [
                {
                  id: 'professor' as const,
                  label: 'Pendências de Professores',
                  count: compliance.teacherAlerts.length,
                },
                {
                  id: 'aluno' as const,
                  label: 'Pendências de Alunos',
                  count: compliance.studentAlerts.length,
                },
                {
                  id: 'conformidade' as const,
                  label: 'Conformidade Documental',
                  count: compliance.complianceAlerts.length,
                },
              ]
            ).map((tab) => {
              const isActive = audienceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAudienceTab(tab.id)}
                  className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    isActive
                      ? 'border-indigo-600 text-indigo-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`tabular-nums text-[11px] font-bold ${
                      isActive ? 'text-indigo-700' : 'text-slate-400'
                    }`}
                  >
                    ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>
          <div className="text-[11px] text-slate-500 pb-2.5 whitespace-nowrap">
            Chamada no mesmo dia · Notas em até 7 dias · Feriados ignorados
          </div>
        </div>

        {/* Single-row Filter Bar */}
        <div className="p-3 bg-slate-50/60 border-b border-slate-200 flex flex-wrap lg:flex-nowrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar turma, aluno, professor ou documento..."
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 shrink-0"
          >
            <option value="all">Todas as turmas</option>
            {classOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={teacherFilter}
            onChange={(e) => setTeacherFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 shrink-0"
          >
            <option value="all">Todos os professores</option>
            {teacherOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 shrink-0"
          >
            <option value="all">Todas severidades</option>
            <option value="critico">Crítico</option>
            <option value="atencao">Atenção</option>
            <option value="info">Info / Revisão</option>
          </select>
        </div>

        {/* Alert Rows */}
        {filteredAlerts.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto mb-2.5" />
            <p className="text-sm font-semibold text-slate-800">
              Nenhuma pendência encontrada neste filtro
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {activeSourceList.length === 0
                ? 'Tudo em dia nesta categoria pedagógica.'
                : 'Tente ajustar a turma, professor, severidade ou busca.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredAlerts.map((alert) => {
              const sev = SEVERITY_META[alert.severity];
              const SevIcon = sev.icon;
              const lastAck = ackMap.get(alert.key);
              const metaParts = [
                alert.className,
                alert.teacherName ? `Prof. ${alert.teacherName}` : null,
                alert.metaLabel,
              ].filter(Boolean);

              return (
                <div
                  key={alert.key}
                  className="px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 transition"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${sev.bgClass} ${sev.textClass}`}
                      >
                        <SevIcon className="w-3 h-3" />
                        {sev.label}
                      </span>
                      <h4 className="text-sm font-semibold text-slate-900 truncate">
                        {alert.title}
                      </h4>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{alert.description}</p>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                      {metaParts.map((part, idx) => (
                        <React.Fragment key={`${alert.key}-m-${idx}`}>
                          {idx > 0 && <span aria-hidden="true">·</span>}
                          <span>{part}</span>
                        </React.Fragment>
                      ))}
                      {lastAck?.action === 'whatsapp_enviado' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-medium">
                            WhatsApp avisado por {lastAck.actorName}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToTab(alert.targetTab, alert.classId, alert.sourceDocId, alert.studentId)
                      }
                      className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                    >
                      <span>{alert.actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    {alert.audience === 'aluno' && (
                      <button
                        type="button"
                        onClick={() => openWhatsAppModal(alert)}
                        className="h-8 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleResolveAlert(alert)}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 transition whitespace-nowrap"
                      title="Marcar esta pendência como resolvida ou dar ciência"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-slate-500" />
                      <span>Resolver</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* WhatsApp Editable Message Modal */}
      {waAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Avisar via WhatsApp</h3>
                <p className="text-[11px] text-slate-500">{waAlert.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setWaAlert(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Contact chooser if both exist */}
              {(waAlert.parentPhone || waAlert.phone) && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-500 font-medium">Destinatário:</span>
                  {waAlert.parentPhone && (
                    <button
                      type="button"
                      onClick={() => setWaTargetPhone(waAlert.parentPhone || '')}
                      className={`px-2.5 py-1 rounded-lg border font-medium transition ${
                        waTargetPhone === waAlert.parentPhone
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Responsável{waAlert.parentName ? ` (${waAlert.parentName})` : ''} ·{' '}
                      {waAlert.parentPhone}
                    </button>
                  )}
                  {waAlert.phone && (
                    <button
                      type="button"
                      onClick={() => setWaTargetPhone(waAlert.phone || '')}
                      className={`px-2.5 py-1 rounded-lg border font-medium transition ${
                        waTargetPhone === waAlert.phone
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Aluno · {waAlert.phone}
                    </button>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Telefone (com DDD)
                </label>
                <input
                  type="text"
                  value={waTargetPhone}
                  onChange={(e) => setWaTargetPhone(e.target.value)}
                  placeholder="Ex: (11) 99999-9999"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 tabular-nums"
                />
                {!waUrl && (
                  <p className="text-[11px] text-amber-700 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    Informe um telefone válido com DDD para abrir o link do WhatsApp.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mensagem (editável)
                </label>
                <textarea
                  rows={5}
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  className="w-full p-3 rounded-lg border border-slate-200 text-xs text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar Mensagem</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWaAlert(null)}
                    className="h-9 px-3 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium"
                  >
                    Fechar
                  </button>
                  {waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        handleLogWhatsAppSent();
                        setWaAlert(null);
                      }}
                      className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Abrir WhatsApp e Registrar</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        handleLogWhatsAppSent();
                        setWaAlert(null);
                      }}
                      className="h-9 px-4 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold"
                    >
                      Registrar Aviso
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
