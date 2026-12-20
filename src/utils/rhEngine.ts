import type {
  Colaborador,
  Contract,
  EmployeeDocumentRecord,
  Lead,
  MetaFinanceira,
  OcorrenciaRH,
  PontoOccurrenceRecord,
  PontoRecord,
  UserAccount,
} from '../types';
import type { GuieTask } from '../types/tasks';
import type {
  ProductivityWeights,
  RhCompetencyItem,
  RhColaboradorProductivity,
  RhColaboradorProfile,
  RhDimensionBreakdown,
  RhEvaluationCycle,
  RhEvaluationRecord,
  RhPdiItem,
  RhProactivityBonus,
  RhScoreOverride,
  RhSettings,
  RhSmartAlert,
  RhVacationRecord,
} from '../types/rh';
import { normalizeTaskDepartment } from './taskEngine';

export const DEFAULT_PRODUCTIVITY_WEIGHTS: ProductivityWeights = {
  tarefas: 35,
  metas: 25,
  pontualidade: 15,
  proatividade: 10,
  qualidadePrazos: 15,
};

export const DEFAULT_RH_SETTINGS: RhSettings = {
  maturityLevel: 'estrategico',
  defaultWeights: { ...DEFAULT_PRODUCTIVITY_WEIGHTS },
  weightsByRole: {},
  taskPriorityPoints: {
    urgente: 10,
    alta: 8,
    media: 5,
    baixa: 2,
  },
  toleranceLateMinutes: 10,
  overloadTasksThreshold: 6,
  recurringLateThreshold: 3,
  recurringAbsenceThreshold: 2,
};

export const DISC_FACTOR_LABELS: Record<'D' | 'I' | 'S' | 'C', { label: string; short: string; color: string }> = {
  D: { label: 'Dominância', short: 'D', color: '#dc2626' },
  I: { label: 'Influência', short: 'I', color: '#d97706' },
  S: { label: 'Estabilidade', short: 'S', color: '#059669' },
  C: { label: 'Conformidade', short: 'C', color: '#4f46e5' },
};

export const DEFAULT_COMPETENCIES: RhCompetencyItem[] = [
  // Comportamentais (12 obrigatórias)
  { id: 'comp-comunicacao', name: 'Comunicação', category: 'comportamental', description: 'Clareza, escuta ativa e assertividade nas interações.', active: true },
  { id: 'comp-trabalho-time', name: 'Trabalho em time', category: 'comportamental', description: 'Colaboração, apoio mútuo e construção coletiva.', active: true },
  { id: 'comp-comprometimento', name: 'Comprometimento', category: 'comportamental', description: 'Engajamento com entregas, propósito e valores da escola.', active: true },
  { id: 'comp-proatividade', name: 'Proatividade', category: 'comportamental', description: 'Iniciativa para antecipar demandas e propor melhorias.', active: true },
  { id: 'comp-organizacao', name: 'Organização', category: 'comportamental', description: 'Planejamento, ordem e gestão de prioridades.', active: true },
  { id: 'comp-intel-emocional', name: 'Inteligência emocional', category: 'comportamental', description: 'Equilíbrio sob pressão e postura construtiva em conflitos.', active: true },
  { id: 'comp-adaptabilidade', name: 'Adaptabilidade', category: 'comportamental', description: 'Flexibilidade frente a mudanças e novos processos.', active: true },
  { id: 'comp-lideranca', name: 'Liderança', category: 'comportamental', description: 'Influência positiva, exemplo e direcionamento.', active: true },
  { id: 'comp-resolucao-problemas', name: 'Resolução de problemas', category: 'comportamental', description: 'Análise objetiva e execução de soluções práticas.', active: true },
  { id: 'comp-etica', name: 'Ética', category: 'comportamental', description: 'Integridade, confidencialidade e respeito às normas.', active: true },
  { id: 'comp-responsabilidade', name: 'Responsabilidade', category: 'comportamental', description: 'Assumir compromissos e responder pelos resultados.', active: true },
  { id: 'comp-relacionamento', name: 'Relacionamento interpessoal', category: 'comportamental', description: 'Empatia e respeito com colegas, alunos e famílias.', active: true },
  // Técnicas — Secretaria
  { id: 'tec-sec-doc', name: 'Organização documental', category: 'tecnica', department: 'Secretaria', active: true },
  { id: 'tec-sec-atend', name: 'Atendimento', category: 'tecnica', department: 'Secretaria', active: true },
  { id: 'tec-sec-proc', name: 'Conhecimento de processos', category: 'tecnica', department: 'Secretaria', active: true },
  { id: 'tec-sec-prec', name: 'Precisão de informações', category: 'tecnica', department: 'Secretaria', active: true },
  { id: 'tec-sec-cump', name: 'Cumprimento de procedimentos', category: 'tecnica', department: 'Secretaria', active: true },
  // Técnicas — Comercial
  { id: 'tec-com-abord', name: 'Abordagem', category: 'tecnica', department: 'Comercial', active: true },
  { id: 'tec-com-negoc', name: 'Negociação', category: 'tecnica', department: 'Comercial', active: true },
  { id: 'tec-com-conv', name: 'Conversão', category: 'tecnica', department: 'Comercial', active: true },
  { id: 'tec-com-prod', name: 'Conhecimento dos produtos', category: 'tecnica', department: 'Comercial', active: true },
  { id: 'tec-com-acomp', name: 'Acompanhamento de clientes', category: 'tecnica', department: 'Comercial', active: true },
  // Técnicas — Pedagógico / Coordenação
  { id: 'tec-ped-plan', name: 'Planejamento pedagógico', category: 'tecnica', department: 'Pedagógico', active: true },
  { id: 'tec-ped-doc', name: 'Acompanhamento docente', category: 'tecnica', department: 'Pedagógico', active: true },
  { id: 'tec-ped-org', name: 'Organização acadêmica', category: 'tecnica', department: 'Pedagógico', active: true },
  { id: 'tec-ped-conf', name: 'Gestão de conflitos', category: 'tecnica', department: 'Pedagógico', active: true },
  { id: 'tec-ped-qual', name: 'Qualidade pedagógica', category: 'tecnica', department: 'Pedagógico', active: true },
  // Liderança / Gestores
  { id: 'lid-planej', name: 'Planejamento', category: 'lideranca', department: 'Direção', active: true },
  { id: 'lid-deleg', name: 'Delegação', category: 'lideranca', department: 'Direção', active: true },
  { id: 'lid-result', name: 'Acompanhamento de resultados', category: 'lideranca', department: 'Direção', active: true },
  { id: 'lid-decisao', name: 'Tomada de decisão', category: 'lideranca', department: 'Direção', active: true },
  { id: 'lid-pessoas', name: 'Desenvolvimento de pessoas', category: 'lideranca', department: 'Direção', active: true },
];

export const MATURITY_LEVEL_META = {
  essencial: {
    label: 'RH Essencial',
    short: 'Essencial',
    description: 'Para escolas sem RH estruturado: Dashboard, Colaboradores, Ficha Individual, Frequência, Férias e Alertas.',
    enabledSections: ['dashboard', 'colaboradores', 'frequencia'] as const,
  },
  estruturado: {
    label: 'RH Estruturado',
    short: 'Estruturado',
    description: 'Adiciona Índice de Produtividade 0–10, Avaliação 360° e Desempenho do Time.',
    enabledSections: ['dashboard', 'colaboradores', 'frequencia', 'produtividade', 'desempenho'] as const,
  },
  estrategico: {
    label: 'RH Estratégico',
    short: 'Estratégico',
    description: 'Gestão completa de talentos com PDI, Cargos, Salários, Plano de Carreira e Recrutamento.',
    enabledSections: ['dashboard', 'colaboradores', 'frequencia', 'produtividade', 'desempenho', 'pdi', 'cargos', 'recrutamento'] as const,
  },
};

export function isSectionUnlockedForLevel(section: string, level: RhSettings['maturityLevel']): boolean {
  const list: readonly string[] = MATURITY_LEVEL_META[level]?.enabledSections || MATURITY_LEVEL_META.estrategico.enabledSections;
  return list.includes(section);
}

export function normalizeTextKey(val?: string): string {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function mapRhDepartment(raw?: string): string {
  return normalizeTaskDepartment(raw || 'Geral');
}

export function getColaboradorMatchTokens(
  colab: Colaborador,
  userAccounts: UserAccount[] = []
): Set<string> {
  const tokens = new Set<string>();
  if (colab.id) tokens.add(colab.id);
  if (colab.userProfileId) tokens.add(colab.userProfileId);
  if (colab.teacherId) tokens.add(colab.teacherId);
  userAccounts
    .filter((u) => u.colaboradorId === colab.id || (colab.email && normalizeTextKey(u.email) === normalizeTextKey(colab.email)))
    .forEach((u) => {
      if (u.id) tokens.add(u.id);
    });
  return tokens;
}

export function formatMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getDaysUntil(dateStr?: string): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function getColaboradorInitials(name: string): string {
  return String(name || 'CL')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

export function canViewSensitiveRhData(role?: string): boolean {
  return ['master', 'socio', 'diretor'].includes(String(role || '').toLowerCase());
}

export function canManageRh(role?: string): boolean {
  return ['master', 'socio', 'diretor', 'secretaria'].includes(String(role || '').toLowerCase());
}

export function getEffectiveWeights(settings: RhSettings, colab: Colaborador): ProductivityWeights {
  const custom = settings.weightsByRole?.[colab.role] || settings.weightsByRole?.[colab.jobTitle];
  return custom ? { ...custom } : { ...(settings.defaultWeights || DEFAULT_PRODUCTIVITY_WEIGHTS) };
}

export function computeColaboradorProductivity(params: {
  colab: Colaborador;
  period: string; // YYYY-MM
  settings: RhSettings;
  tasks: GuieTask[];
  pontos: PontoRecord[];
  pontoOccurrences: PontoOccurrenceRecord[];
  ocorrenciasRH: OcorrenciaRH[];
  leads: Lead[];
  contracts?: Contract[];
  metasFinanceiras: MetaFinanceira[];
  proactivityBonuses: RhProactivityBonus[];
  overrides: RhScoreOverride[];
  userAccounts?: UserAccount[];
}): RhColaboradorProductivity {
  const {
    colab,
    period,
    settings,
    tasks,
    pontos,
    pontoOccurrences,
    ocorrenciasRH,
    leads,
    metasFinanceiras,
    proactivityBonuses,
    overrides,
    userAccounts = [],
  } = params;

  const tokens = getColaboradorMatchTokens(colab, userAccounts);
  const nameKey = normalizeTextKey(colab.name);
  const todayIso = new Date().toISOString().slice(0, 10);

  // --- 1. Tasks (GUIE Tasks) ---
  const relevantTasks = (tasks || []).filter((t) => {
    const taskPeriod = (t.dueDate || t.startDate || t.createdAt || '').slice(0, 7);
    const completedPeriod = (t.completedAt || '').slice(0, 7);
    if (taskPeriod !== period && completedPeriod !== period && t.status === 'concluida') return false;
    const isPrimary = (t.primaryAssigneeIds || []).some((id) => tokens.has(id));
    const isParticipant = (t.participantIds || []).some((id) => tokens.has(id));
    const byName =
      (t.primaryAssigneeNames || []).some((n) => normalizeTextKey(n) === nameKey) ||
      (t.participantNames || []).some((n) => normalizeTextKey(n) === nameKey);
    return isPrimary || isParticipant || byName;
  });

  // Exclude cancelled tasks
  const activeTasks = relevantTasks.filter((t) => String(t.status) !== 'cancelada');
  let earnedPts = 0;
  let maxPts = 0;
  let tasksCompleted = 0;
  let tasksOverdue = 0;
  let tasksUrgent = 0;
  let tasksInProgress = 0;
  let onTimeCompleted = 0;
  let tasksPlannedMinutes = 0;
  let tasksRealMinutes = 0;

  const priorityMap = settings.taskPriorityPoints || DEFAULT_RH_SETTINGS.taskPriorityPoints;

  activeTasks.forEach((t) => {
    const basePts = priorityMap[t.priority] ?? 5;
    const involvedCount = Math.max(
      1,
      new Set([...(t.primaryAssigneeIds || []), ...(t.participantIds || [])]).size
    );
    const shareFactor = t.assignmentMode === 'individual' ? 1 : Math.max(0.4, 1 / Math.sqrt(involvedCount));
    const weightPts = basePts * shareFactor;
    maxPts += weightPts;

    if (t.priority === 'urgente') tasksUrgent += 1;
    tasksPlannedMinutes += Number(t.estimatedMinutes || 0);
    const loggedSec = (t.timeLogs || [])
      .filter((l) => tokens.has(l.userId) || normalizeTextKey(l.userName) === nameKey)
      .reduce((acc, l) => acc + Number(l.durationSeconds || 0), 0);
    tasksRealMinutes += Math.round(loggedSec / 60);

    if (t.status === 'concluida') {
      tasksCompleted += 1;
      const doneDate = (t.completedAt || '').slice(0, 10);
      const isOnTime = !t.dueDate || !doneDate || doneDate <= t.dueDate;
      if (isOnTime) {
        onTimeCompleted += 1;
        earnedPts += weightPts;
      } else {
        earnedPts += weightPts * 0.78;
      }
    } else {
      tasksInProgress += 1;
      if (t.dueDate && t.dueDate < todayIso) {
        tasksOverdue += 1;
      }
    }
  });

  const tasksScore10: number | null =
    maxPts > 0 ? Math.min(10, Math.max(0, Number(((earnedPts / maxPts) * 10).toFixed(1)))) : null;

  // Quality & Deadlines score
  let qualityScore10: number | null = null;
  if (tasksCompleted > 0 || tasksOverdue > 0) {
    const totalEval = tasksCompleted + tasksOverdue;
    const ratio = totalEval > 0 ? onTimeCompleted / totalEval : 1;
    qualityScore10 = Number(Math.min(10, Math.max(0, ratio * 10)).toFixed(1));
  }

  // --- 2. Commercial Goals & Results ---
  const isCommercialRole =
    colab.role === 'comercial' ||
    colab.department === 'Comercial' ||
    (colab.funcoes || []).some((f) => f.role === 'comercial' || f.department === 'Comercial');

  const wonLeads = (leads || []).filter((l) => {
    if (l.stage !== 'matriculado') return false;
    const dt = (l.closedAt || l.createdAt || '').slice(0, 7);
    if (dt !== period) return false;
    if (l.closingSplits && l.closingSplits.length > 0) {
      return l.closingSplits.some((s) => s.colaboradorId === colab.id);
    }
    return tokens.has(l.assignedTo) || normalizeTextKey(l.assignedTo) === nameKey;
  });

  let salesValue = 0;
  let salesCount = 0;
  wonLeads.forEach((l) => {
    const split = (l.closingSplits || []).find((s) => s.colaboradorId === colab.id);
    if (split) {
      salesValue += Number(split.computedAmount ?? ((l.closedValue || l.estimatedValue || 0) * ((split.computedPercent ?? 100) / 100)));
      salesCount += (split.computedPercent ?? 100) / 100;
    } else {
      salesValue += Number(l.closedValue || l.estimatedValue || 0);
      salesCount += 1;
    }
  });
  salesCount = Number(salesCount.toFixed(1));

  const monthMeta = (metasFinanceiras || []).find((m) => m.periodo === period);
  const sellerMeta = (monthMeta?.metasVendedores || []).find(
    (v) => v.vendedorId === colab.id || normalizeTextKey(v.vendedorNome) === nameKey
  );
  const salesGoalValue = Number(sellerMeta?.metaValor || 0);
  let salesGoalPercent: number | null = null;
  let goalsScore10: number | null = null;

  if (salesGoalValue > 0) {
    const actual = Math.max(salesValue, Number(sellerMeta?.realizadoValor || 0));
    salesGoalPercent = Number(((actual / salesGoalValue) * 100).toFixed(1));
    goalsScore10 = Number(Math.min(10, Math.max(0, (actual / salesGoalValue) * 10)).toFixed(1));
  } else if (isCommercialRole && salesCount > 0) {
    goalsScore10 = Math.min(10, 6 + salesCount * 0.8);
  }

  // --- 3. Punctuality & Attendance ---
  const monthPontos = (pontos || []).filter(
    (p) => (p.colaboradorId === colab.id || tokens.has(p.colaboradorId)) && (p.date || '').slice(0, 7) === period
  );
  const monthPontoOcc = (pontoOccurrences || []).filter(
    (o) => o.colaboradorId === colab.id && (o.date || '').slice(0, 7) === period
  );
  const monthRhOcc = (ocorrenciasRH || []).filter(
    (o) => o.colaboradorId === colab.id && (o.date || '').slice(0, 7) === period
  );

  const lateCount =
    monthPontoOcc.filter((o) => o.type === 'atraso' && !o.isAbonada).length +
    monthRhOcc.filter((o) => o.type === 'Atraso' && !o.isAbonado && o.status !== 'Recusado').length;
  const unjustifiedAbsences =
    monthPontoOcc.filter((o) => o.type === 'falta_injustificada' && !o.isAbonada).length +
    monthRhOcc.filter((o) => o.type === 'Falta' && !o.isAbonado && o.status !== 'Recusado').length;
  const justifiedAbsences =
    monthPontoOcc.filter((o) => o.type === 'falta_justificada' || o.isAbonada).length +
    monthRhOcc.filter((o) => (o.type === 'Atestado Médico' || (o.type === 'Falta' && o.isAbonado))).length;
  const earlyExits = monthPontoOcc.filter((o) => o.type === 'saida_antecipada' && !o.isAbonada).length;

  let punctualityScore10: number | null = null;
  if (monthPontos.length > 0 || lateCount > 0 || unjustifiedAbsences > 0 || earlyExits > 0) {
    // Only penalize unjustified occurrences — vacations, leaves & justified absences never deduct
    const penalty = unjustifiedAbsences * 2.0 + lateCount * 0.65 + earlyExits * 0.6;
    punctualityScore10 = Number(Math.min(10, Math.max(0, 10 - penalty)).toFixed(1));
  }

  // --- 4. Proactivity ---
  const approvedBonuses = (proactivityBonuses || []).filter(
    (b) => b.colaboradorId === colab.id && b.period === period && b.status === 'aprovado'
  );
  const selfStartedDone = activeTasks.filter(
    (t) =>
      t.status === 'concluida' &&
      tokens.has(t.createdById) &&
      (t.primaryAssigneeIds || []).includes(colab.id) &&
      t.assignmentMode === 'individual'
  );
  const proactivityBonusPoints = Number(
    approvedBonuses.reduce((s, b) => s + Number(b.points || 0), 0).toFixed(1)
  );
  let proactivityScore10: number | null = null;
  if (approvedBonuses.length > 0) {
    proactivityScore10 = Number(Math.min(10, Math.max(0, proactivityBonusPoints)).toFixed(1));
  } else if (selfStartedDone.length > 0) {
    proactivityScore10 = Number(Math.min(10, 5 + selfStartedDone.length * 1.25).toFixed(1));
  }

  // Combine with dynamic weight renormalization so missing integrations never penalize collaborator
  const rawWeights = getEffectiveWeights(settings, colab);
  const dimDefs: Array<{
    key: keyof ProductivityWeights;
    label: string;
    score10: number | null;
    details: string;
  }> = [
    {
      key: 'tarefas',
      label: 'Execução de Tarefas',
      score10: tasksScore10,
      details:
        activeTasks.length > 0
          ? `${tasksCompleted}/${activeTasks.length} concluída(s) · ${earnedPts.toFixed(1)}/${maxPts.toFixed(1)} pts`
          : 'Sem tarefas atribuídas neste período (peso redistribuído)',
    },
    {
      key: 'metas',
      label: 'Metas e Resultados',
      score10: goalsScore10,
      details:
        salesGoalValue > 0
          ? `${salesGoalPercent}% da meta (${salesCount} matrícula(s))`
          : salesCount > 0
          ? `${salesCount} matrícula(s) fechada(s) sem meta cadastrada`
          : 'Sem meta aplicável neste período (peso redistribuído)',
    },
    {
      key: 'pontualidade',
      label: 'Pontualidade e Assiduidade',
      score10: punctualityScore10,
      details:
        punctualityScore10 !== null
          ? `${monthPontos.length} ponto(s) · ${lateCount} atraso(s) · ${unjustifiedAbsences} falta(s) injust.`
          : 'Sem registros de ponto neste período (peso redistribuído)',
    },
    {
      key: 'proatividade',
      label: 'Proatividade',
      score10: proactivityScore10,
      details:
        approvedBonuses.length > 0
          ? `${approvedBonuses.length} entrega(s) aprovada(s) pelo gestor`
          : selfStartedDone.length > 0
          ? `${selfStartedDone.length} iniciativa(s) concluída(s) no Tasks`
          : 'Sem bônus de proatividade registrado (peso redistribuído)',
    },
    {
      key: 'qualidadePrazos',
      label: 'Qualidade e Prazos',
      score10: qualityScore10,
      details:
        qualityScore10 !== null
          ? `${onTimeCompleted} no prazo · ${tasksOverdue} em atraso`
          : 'Sem entregas avaliáveis neste período (peso redistribuído)',
    },
  ];

  // Apply dimension overrides
  const colabOverrides = (overrides || []).filter(
    (o) => o.colaboradorId === colab.id && o.period === period
  );
  const dimOverrideMap = new Map<string, RhScoreOverride>();
  colabOverrides.forEach((o) => dimOverrideMap.set(o.dimension, o));

  const appliedDims = dimDefs.map((d) => {
    const ov = dimOverrideMap.get(d.key);
    const finalScore = ov ? ov.adjustedValue : d.score10;
    return {
      ...d,
      score10: finalScore,
      details: ov ? `${d.details} · Revisado: ${ov.reason}` : d.details,
    };
  });

  const applicableSum = appliedDims.reduce(
    (sum, d) => sum + (d.score10 !== null ? rawWeights[d.key] : 0),
    0
  );

  const dimensions: RhDimensionBreakdown[] = appliedDims.map((d) => {
    const applicable = d.score10 !== null;
    const effectiveWeight =
      applicable && applicableSum > 0
        ? Number(((rawWeights[d.key] / applicableSum) * 100).toFixed(1))
        : 0;
    return {
      key: d.key,
      label: d.label,
      weight: rawWeights[d.key],
      effectiveWeight,
      score10: d.score10,
      applicable,
      details: d.details,
    };
  });

  let overallScore10 =
    applicableSum > 0
      ? Number(
          dimensions
            .reduce(
              (acc, d) => acc + (d.score10 !== null ? d.score10 * (d.effectiveWeight / 100) : 0),
              0
            )
            .toFixed(1)
        )
      : 0;

  const generalOv = dimOverrideMap.get('geral');
  if (generalOv) {
    overallScore10 = Number(Math.min(10, Math.max(0, generalOv.adjustedValue)).toFixed(1));
  }

  return {
    colaboradorId: colab.id,
    period,
    overallScore10,
    dimensions,
    tasksCompleted,
    tasksOverdue,
    tasksUrgent,
    tasksInProgress,
    tasksPointsEarned: Number(earnedPts.toFixed(1)),
    tasksPlannedMinutes,
    tasksRealMinutes,
    proactivityBonusPoints,
    proactivityItemsCount: approvedBonuses.length + selfStartedDone.length,
    lateCount,
    unjustifiedAbsences,
    justifiedAbsences,
    earlyExits,
    salesCount,
    salesValue,
    salesGoalValue,
    salesGoalPercent,
    hasOverride: colabOverrides.length > 0,
    overrideReason: generalOv?.reason || colabOverrides[0]?.reason,
  };
}

export function computeEvaluationDossier(params: {
  colaboradorId: string;
  evaluations: RhEvaluationRecord[];
  competencies: RhCompetencyItem[];
  cycleId?: string;
}) {
  const { colaboradorId, evaluations, competencies, cycleId } = params;
  const filtered = (evaluations || []).filter(
    (e) => e.evaluatedId === colaboradorId && (!cycleId || e.cycleId === cycleId)
  );
  if (filtered.length === 0) {
    return {
      count: 0,
      overall5: null as number | null,
      overall10: null as number | null,
      technical5: null as number | null,
      behavioral5: null as number | null,
      self5: null as number | null,
      peers5: null as number | null,
      subordinates5: null as number | null,
      manager5: null as number | null,
      external5: null as number | null,
      radarData: [] as Array<{ competency: string; external: number; self: number; fullMark: number }>,
      strengths: [] as Array<{ name: string; score: number }>,
      improvements: [] as Array<{ name: string; score: number }>,
    };
  }

  const avg = (arr: number[]) =>
    arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : null;

  const selfEvals = filtered.filter((e) => e.relation === 'autoavaliacao');
  const peerEvals = filtered.filter((e) => e.relation === 'par');
  const subEvals = filtered.filter((e) => e.relation === 'liderado');
  const mgrEvals = filtered.filter((e) => e.relation === 'gestor' || e.relation === 'superior');
  const extEvals = filtered.filter((e) => e.relation !== 'autoavaliacao');

  const overall5 = avg(filtered.map((e) => e.averageScore5));
  const techValues = filtered.map((e) => e.technicalAverage5).filter((v): v is number => v !== null);
  const behValues = filtered.map((e) => e.behavioralAverage5).filter((v): v is number => v !== null);

  const compMap = new Map(competencies.map((c) => [c.id, c]));
  const compIds = new Set<string>();
  filtered.forEach((e) => Object.keys(e.scores || {}).forEach((id) => compIds.add(id)));

  const radarData: Array<{ competency: string; external: number; self: number; fullMark: number }> = [];
  const scoredComps: Array<{ name: string; score: number }> = [];

  compIds.forEach((cid) => {
    const meta = compMap.get(cid);
    const label = meta?.name || cid;
    const extScores = extEvals.map((e) => e.scores[cid]).filter((v) => typeof v === 'number');
    const selfScores = selfEvals.map((e) => e.scores[cid]).filter((v) => typeof v === 'number');
    const allScores = [...extScores, ...selfScores];
    const extAvg = avg(extScores) ?? avg(allScores) ?? 0;
    const selfAvg = avg(selfScores) ?? 0;
    const combinedAvg = avg(allScores) ?? 0;
    radarData.push({
      competency: label.length > 18 ? `${label.slice(0, 16)}…` : label,
      external: extAvg,
      self: selfAvg,
      fullMark: 5,
    });
    scoredComps.push({ name: label, score: combinedAvg });
  });

  scoredComps.sort((a, b) => b.score - a.score);

  return {
    count: filtered.length,
    overall5,
    overall10: overall5 !== null ? Number((overall5 * 2).toFixed(1)) : null,
    technical5: avg(techValues),
    behavioral5: avg(behValues),
    self5: avg(selfEvals.map((e) => e.averageScore5)),
    peers5: avg(peerEvals.map((e) => e.averageScore5)),
    subordinates5: avg(subEvals.map((e) => e.averageScore5)),
    manager5: avg(mgrEvals.map((e) => e.averageScore5)),
    external5: avg(extEvals.map((e) => e.averageScore5)),
    radarData: radarData.slice(0, 10),
    strengths: scoredComps.slice(0, 3),
    improvements: scoredComps.slice(-3).reverse().filter((c) => c.score < 4),
  };
}

export function generateRhSmartAlerts(params: {
  colaboradores: Colaborador[];
  profiles: RhColaboradorProfile[];
  productivityMap: Map<string, RhColaboradorProductivity>;
  vacations: RhVacationRecord[];
  pdis: RhPdiItem[];
  cycles: RhEvaluationCycle[];
  evaluations: RhEvaluationRecord[];
  documents: EmployeeDocumentRecord[];
  settings: RhSettings;
}): RhSmartAlert[] {
  const {
    colaboradores,
    profiles,
    productivityMap,
    vacations,
    pdis,
    cycles,
    evaluations,
    documents,
    settings,
  } = params;

  const alerts: RhSmartAlert[] = [];
  const activeColabs = colaboradores.filter((c) => c.status !== 'Desligado');
  const profileByColab = new Map(profiles.map((p) => [p.colaboradorId, p]));
  const activeCycles = cycles.filter((c) => c.status === 'ativo');

  activeColabs.forEach((colab) => {
    const prod = productivityMap.get(colab.id);
    const prof = profileByColab.get(colab.id);

    if (prod) {
      if (prod.lateCount >= settings.recurringLateThreshold) {
        alerts.push({
          id: `late-${colab.id}-${prod.period}`,
          category: 'atraso_recorrente',
          severity: prod.lateCount >= settings.recurringLateThreshold + 2 ? 'critico' : 'atencao',
          title: `Atrasos recorrentes: ${colab.name}`,
          evidence: `${prod.lateCount} atraso(s) injustificado(s) registrados no período ${prod.period}.`,
          recommendation: 'Conduzir conversa de alinhamento sobre jornada e verificar possíveis impedimentos.',
          colaboradorId: colab.id,
          colaboradorName: colab.name,
          targetSection: 'frequencia',
          count: prod.lateCount,
        });
      }
      if (prod.unjustifiedAbsences >= settings.recurringAbsenceThreshold) {
        alerts.push({
          id: `abs-${colab.id}-${prod.period}`,
          category: 'falta_recorrente',
          severity: 'critico',
          title: `Faltas injustificadas: ${colab.name}`,
          evidence: `${prod.unjustifiedAbsences} falta(s) injustificada(s) no período ${prod.period}.`,
          recommendation: 'Revisar ocorrências e confirmar se há justificativa ou atestado pendente.',
          colaboradorId: colab.id,
          colaboradorName: colab.name,
          targetSection: 'frequencia',
          count: prod.unjustifiedAbsences,
        });
      }
      if (prod.tasksInProgress >= settings.overloadTasksThreshold) {
        alerts.push({
          id: `over-${colab.id}`,
          category: 'sobrecarga_tarefas',
          severity: 'atencao',
          title: `Sobrecarga de tarefas: ${colab.name}`,
          evidence: `${prod.tasksInProgress} tarefa(s) em aberto simultaneamente (${prod.tasksOverdue} em atraso).`,
          recommendation: 'Reequilibrar prazos ou redistribuir entregas no GUIE Tasks.',
          colaboradorId: colab.id,
          colaboradorName: colab.name,
          targetSection: 'produtividade',
          count: prod.tasksInProgress,
        });
      }
      if (prod.salesGoalPercent !== null && prod.salesGoalPercent < 60) {
        alerts.push({
          id: `goal-${colab.id}-${prod.period}`,
          category: 'meta_abaixo',
          severity: 'atencao',
          title: `Meta comercial abaixo do esperado: ${colab.name}`,
          evidence: `${prod.salesGoalPercent}% atingido da meta cadastrada (${prod.salesCount} matrícula(s)).`,
          recommendation: 'Acompanhar pipeline no Comercial e revisar plano de ação semanal.',
          colaboradorId: colab.id,
          colaboradorName: colab.name,
          targetSection: 'produtividade',
        });
      }
    }

    if (prof?.probationEndDate) {
      const days = getDaysUntil(prof.probationEndDate);
      if (days !== null && days >= -5 && days <= 20) {
        alerts.push({
          id: `prob-${colab.id}`,
          category: 'experiencia_vencendo',
          severity: days <= 7 ? 'critico' : 'atencao',
          title: `Período de experiência: ${colab.name}`,
          evidence:
            days < 0
              ? `Venceu há ${Math.abs(days)} dia(s) (${prof.probationEndDate}).`
              : `Termina em ${days} dia(s) (${prof.probationEndDate}).`,
          recommendation: 'Formalizar feedback e decisão de efetivação ou encerramento.',
          colaboradorId: colab.id,
          colaboradorName: colab.name,
          targetSection: 'colaboradores',
        });
      }
    }

    if (prof?.asoExpiryDate) {
      const days = getDaysUntil(prof.asoExpiryDate);
      if (days !== null && days <= 30) {
        alerts.push({
          id: `aso-${colab.id}`,
          category: 'aso_vencendo',
          severity: days < 0 ? 'critico' : 'atencao',
          title: `Exame ocupacional (ASO): ${colab.name}`,
          evidence:
            days < 0
              ? `ASO vencido há ${Math.abs(days)} dia(s) (${prof.asoExpiryDate}).`
              : `ASO vence em ${days} dia(s) (${prof.asoExpiryDate}).`,
          recommendation: 'Agendar exame ocupacional periódico e anexar comprovante na ficha.',
          colaboradorId: colab.id,
          colaboradorName: colab.name,
          targetSection: 'frequencia',
        });
      }
    }

    const pendingDocs = documents.filter(
      (d) => d.colaboradorId === colab.id && d.requiresSignature && d.status !== 'Assinado'
    );
    if (pendingDocs.length > 0) {
      alerts.push({
        id: `doc-${colab.id}`,
        category: 'documento_pendente',
        severity: 'info',
        title: `Documento(s) pendente(s): ${colab.name}`,
        evidence: `${pendingDocs.length} documento(s) aguardando assinatura.`,
        recommendation: 'Lembrar colaborador de assinar na aba Holerites & Docs.',
        colaboradorId: colab.id,
        colaboradorName: colab.name,
        targetSection: 'frequencia',
        count: pendingDocs.length,
      });
    }
  });

  // Pending vacations near concession limit
  vacations.forEach((v) => {
    if (v.status === 'concluida' || v.status === 'cancelada') return;
    const days = getDaysUntil(v.concessionLimit);
    if (days !== null && days <= 60) {
      alerts.push({
        id: `vac-${v.id}`,
        category: 'ferias_vencendo',
        severity: days <= 20 ? 'critico' : 'atencao',
        title: `Férias próximas do vencimento: ${v.colaboradorNome}`,
        evidence: `Limite concessivo em ${v.concessionLimit} (${days < 0 ? `vencido há ${Math.abs(days)}d` : `faltam ${days}d`}).`,
        recommendation: 'Programar e aprovar o período de férias antes do limite concessivo.',
        colaboradorId: v.colaboradorId,
        colaboradorName: v.colaboradorNome,
        targetSection: 'frequencia',
      });
    }
  });

  // PDIs without progress
  pdis.forEach((pdi) => {
    if (pdi.status === 'concluido' || pdi.status === 'cancelado') return;
    const days = getDaysUntil(pdi.dueDate);
    if ((days !== null && days <= 15 && pdi.progressPercent < 50) || (days !== null && days < 0)) {
      alerts.push({
        id: `pdi-${pdi.id}`,
        category: 'pdi_sem_evolucao',
        severity: days !== null && days < 0 ? 'critico' : 'atencao',
        title: `PDI sem evolução: ${pdi.colaboradorNome}`,
        evidence: `"${pdi.title}" está em ${pdi.progressPercent}% com prazo ${pdi.dueDate}.`,
        recommendation: 'Realizar acompanhamento 1:1 com o colaborador e atualizar evidências.',
        colaboradorId: pdi.colaboradorId,
        colaboradorName: pdi.colaboradorNome,
        targetSection: 'pdi',
      });
    }
  });

  // Active evaluation cycles missing evaluations
  activeCycles.forEach((cycle) => {
    const missingCount = activeColabs.filter(
      (c) => !evaluations.some((e) => e.cycleId === cycle.id && e.evaluatedId === c.id)
    ).length;
    if (missingCount > 0) {
      alerts.push({
        id: `eval-${cycle.id}`,
        category: 'avaliacao_pendente',
        severity: 'atencao',
        title: `Avaliações pendentes no ciclo "${cycle.title}"`,
        evidence: `${missingCount} colaborador(es) ativo(s) ainda não possuem avaliação registrada.`,
        recommendation: 'Convidar gestores e pares a concluir o ciclo antes de ' + cycle.endDate + '.',
        targetSection: 'desempenho',
        count: missingCount,
      });
    }
  });

  const severityOrder = { critico: 0, atencao: 1, info: 2 };
  return alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
}

export function buildAutoPdiProposals(params: {
  colaborador: Colaborador;
  profile?: RhColaboradorProfile;
  prod?: RhColaboradorProductivity;
  dossier: ReturnType<typeof computeEvaluationDossier>;
  surveyScore10?: number | null;
}): Array<Omit<RhPdiItem, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'evidences'>> {
  const { colaborador, profile, prod, dossier, surveyScore10 } = params;
  const dueDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const proposals: Array<Omit<RhPdiItem, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'evidences'>> = [];

  dossier.improvements.slice(0, 2).forEach((imp) => {
    proposals.push({
      colaboradorId: colaborador.id,
      colaboradorNome: colaborador.name,
      title: `Evoluir ${imp.name}`,
      competencyName: imp.name,
      origin: 'avaliacao_360',
      currentDiagnosis: `Média ${imp.score.toFixed(1)}/5 na avaliação 360° nesta competência.`,
      objective: `Elevar a percepção de ${imp.name} para no mínimo 4,0/5 no próximo ciclo.`,
      targetMetric: 'Nota ≥ 4,0/5 na próxima avaliação 360°',
      developmentAction: `Plano prático guiado com feedback quinzenal sobre ${imp.name} e registro de evidências.`,
      responsibleName: profile?.managerName || 'Gestor Imediato',
      dueDate,
      progressPercent: 0,
      status: 'proposta',
    });
  });

  if (prod && prod.tasksOverdue > 0) {
    proposals.push({
      colaboradorId: colaborador.id,
      colaboradorNome: colaborador.name,
      title: 'Gestão de prazos e priorização no Tasks',
      competencyName: 'Organização',
      origin: 'produtividade',
      currentDiagnosis: `${prod.tasksOverdue} entrega(s) em atraso no período ${prod.period}.`,
      objective: 'Reduzir atrasos a zero e manter taxa de entrega no prazo acima de 90%.',
      targetMetric: '≥ 90% das tarefas concluídas dentro do prazo',
      developmentAction: 'Revisão semanal de prioridades e estimativa realista de tempo no GUIE Tasks.',
      responsibleName: profile?.managerName || 'Gestor Imediato',
      dueDate,
      progressPercent: 0,
      status: 'proposta',
    });
  }

  if (surveyScore10 !== undefined && surveyScore10 !== null && surveyScore10 < 7.5) {
    proposals.push({
      colaboradorId: colaborador.id,
      colaboradorNome: colaborador.name,
      title: 'Fortalecer percepção de alunos e famílias',
      competencyName: 'Relacionamento interpessoal',
      origin: 'pesquisa',
      currentDiagnosis: `Média atual de ${surveyScore10.toFixed(1)}/10 nas Pesquisas & Avaliações.`,
      objective: 'Alcançar nota igual ou superior a 8,5/10 na próxima pesquisa institucional.',
      targetMetric: 'Média ≥ 8,5/10 nas pesquisas vinculadas',
      developmentAction: 'Analisar feedbacks qualitativos e alinhar ações de atendimento e clareza na comunicação.',
      responsibleName: profile?.managerName || 'Gestor Imediato',
      dueDate,
      progressPercent: 0,
      status: 'proposta',
    });
  }

  return proposals;
}
