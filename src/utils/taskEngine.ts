import {
  Colaborador,
  GuieSubtask,
  GuieTask,
  GuieTaskActiveTimer,
  GuieTaskFilterState,
  GuieTaskFunnelColumn,
  GuieTaskPriority,
  GuieTaskSavedView,
  GuieTaskStatus,
  GuieTaskTag,
  GuieTaskTimeEntry,
  UserProfile,
} from '../types';

export const TASK_STATUS_COLUMNS: Array<{
  key: GuieTaskStatus;
  label: string;
  shortLabel: string;
  dotColor: string;
  headerBg: string;
  textColor: string;
}> = [
  {
    key: 'a_fazer',
    label: 'A Fazer',
    shortLabel: 'A Fazer',
    dotColor: '#64748b',
    headerBg: 'bg-slate-100',
    textColor: 'text-slate-800',
  },
  {
    key: 'em_andamento',
    label: 'Em Andamento',
    shortLabel: 'Andamento',
    dotColor: '#4f46e5',
    headerBg: 'bg-indigo-50',
    textColor: 'text-indigo-900',
  },
  {
    key: 'em_revisao',
    label: 'Em Revisão',
    shortLabel: 'Revisão',
    dotColor: '#d97706',
    headerBg: 'bg-amber-50',
    textColor: 'text-amber-900',
  },
  {
    key: 'aguardando',
    label: 'Bloqueada / Aguardando',
    shortLabel: 'Aguardando',
    dotColor: '#dc2626',
    headerBg: 'bg-rose-50',
    textColor: 'text-rose-900',
  },
  {
    key: 'concluida',
    label: 'Concluída',
    shortLabel: 'Concluída',
    dotColor: '#16a34a',
    headerBg: 'bg-emerald-50',
    textColor: 'text-emerald-900',
  },
];

export function getFunnelKeyForDepartment(department: string): string {
  if (!department || department === 'todos') return '__all__';
  return normalizeTaskDepartment(department) || '__all__';
}

export function getDefaultFunnelColumns(): GuieTaskFunnelColumn[] {
  return TASK_STATUS_COLUMNS.map((col) => ({
    key: col.key,
    label: col.label,
    dotColor: col.dotColor,
    isDoneStage: col.key === 'concluida',
  }));
}

export function resolveFunnelColumns(
  funnelKey: string,
  configs?: Record<string, GuieTaskFunnelColumn[]>
): GuieTaskFunnelColumn[] {
  const custom = configs?.[funnelKey];
  if (Array.isArray(custom) && custom.length > 0) {
    return custom;
  }
  return getDefaultFunnelColumns();
}

export const TASK_PRIORITY_META: Record<
  GuieTaskPriority,
  { label: string; rank: number; textColor: string; dotColor: string }
> = {
  urgente: { label: 'Urgente', rank: 4, textColor: 'text-rose-700', dotColor: '#dc2626' },
  alta: { label: 'Alta', rank: 3, textColor: 'text-amber-700', dotColor: '#d97706' },
  media: { label: 'Média', rank: 2, textColor: 'text-indigo-700', dotColor: '#4f46e5' },
  baixa: { label: 'Baixa', rank: 1, textColor: 'text-slate-600', dotColor: '#64748b' },
};

export const DEFAULT_INSTITUTION_DEPARTMENTS: string[] = [
  'Adm',
  'Comercial',
  'Direção',
  'Financeiro',
  'Mkt',
  'Operacional',
  'Pedagógico',
  'RH',
  'Secretaria',
  'Tecnologia',
];

const TASK_DEPARTMENT_ALIASES: Record<string, string> = {
  adm: 'Adm',
  administrativo: 'Adm',
  comercial: 'Comercial',
  direção: 'Direção',
  direcao: 'Direção',
  financeiro: 'Financeiro',
  mkt: 'Mkt',
  marketing: 'Mkt',
  operacional: 'Operacional',
  'operacional & manutenção': 'Operacional',
  'operacional & manutencao': 'Operacional',
  pedagógico: 'Pedagógico',
  pedagogico: 'Pedagógico',
  'coordenação pedagógica': 'Pedagógico',
  'coordenacao pedagogica': 'Pedagógico',
  rh: 'RH',
  'recursos humanos': 'RH',
  secretaria: 'Secretaria',
  tecnologia: 'Tecnologia',
};

export function normalizeTaskDepartment(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  return TASK_DEPARTMENT_ALIASES[trimmed.toLowerCase()] || trimmed;
}

export const DEFAULT_TASK_TAGS: GuieTaskTag[] = [
  { id: 'tag-urgente', name: 'Urgente', color: '#dc2626', description: 'Prioridade imediata de execução' },
  { id: 'tag-reuniao', name: 'Reunião', color: '#4f46e5', description: 'Pauta ou alinhamento em grupo' },
  { id: 'tag-atendimento', name: 'Atendimento', color: '#0284c7', description: 'Demanda ligada a alunos ou pais' },
  { id: 'tag-documentacao', name: 'Documentação', color: '#64748b', description: 'Contratos, arquivos e registros' },
  { id: 'tag-matricula', name: 'Matrícula', color: '#059669', description: 'Processo comercial e secretaria' },
  { id: 'tag-financeiro', name: 'Financeiro', color: '#d97706', description: 'Pagamentos, cobrança ou orçamento' },
  { id: 'tag-evento', name: 'Evento', color: '#9333ea', description: 'Eventos escolares e projetos' },
  { id: 'tag-manutencao', name: 'Manutenção', color: '#ea580c', description: 'Infraestrutura, salas e laboratórios' },
  { id: 'tag-projeto-especial', name: 'Projeto Especial', color: '#0d9488', description: 'Iniciativa estratégica' },
  { id: 'tag-pendencia-externa', name: 'Pendência Externa', color: '#be123c', description: 'Dependência de terceiros ou fornecedor' },
];

export const EMPTY_TASK_FILTERS: GuieTaskFilterState = {
  search: '',
  department: 'todos',
  collaboratorId: 'todos',
  workGroup: 'todos',
  projectId: 'todos',
  tagId: 'todas',
  priority: 'todas',
  status: 'todos',
  assignmentMode: 'todos',
  periodStart: '',
  periodEnd: '',
  onlyOverdue: false,
  onlyUrgent: false,
  onlyUnassigned: false,
  onlyCollective: false,
  onlyPendingSubtasks: false,
};

export function createDefaultSavedViews(): GuieTaskSavedView[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'view-secretaria',
      name: 'Todas da Secretaria',
      description: 'Painel completo de demandas da Secretaria Escolar',
      viewMode: 'lista',
      filters: { ...EMPTY_TASK_FILTERS, department: 'Secretaria' },
      isSystemPreset: true,
      createdAt: now,
    },
    {
      id: 'view-comercial-urgente',
      name: 'Urgentes do Comercial',
      description: 'Demandas prioritárias e urgentes de vendas e captação',
      viewMode: 'kanban',
      filters: { ...EMPTY_TASK_FILTERS, department: 'Comercial', onlyUrgent: true },
      isSystemPreset: true,
      createdAt: now,
    },
    {
      id: 'view-atrasadas',
      name: 'Atrasadas',
      description: 'Tarefas fora do prazo em aberto',
      viewMode: 'lista',
      filters: { ...EMPTY_TASK_FILTERS, onlyOverdue: true },
      isSystemPreset: true,
      createdAt: now,
    },
    {
      id: 'view-coletivas',
      name: 'Projetos Coletivos',
      description: 'Tarefas em time ou múltiplos responsáveis',
      viewMode: 'gantt',
      filters: { ...EMPTY_TASK_FILTERS, onlyCollective: true },
      isSystemPreset: true,
      createdAt: now,
    },
    {
      id: 'view-revisao',
      name: 'Precisam de Revisão',
      description: 'Entregas aguardando validação de gestor',
      viewMode: 'kanban',
      filters: { ...EMPTY_TASK_FILTERS, status: 'em_revisao' },
      isSystemPreset: true,
      createdAt: now,
    },
  ];
}

export function resolveInstitutionDepartments(
  colaboradores: Colaborador[] = [],
  extraDepartments: string[] = [],
  tasks: GuieTask[] = []
): string[] {
  const set = new Set<string>(DEFAULT_INSTITUTION_DEPARTMENTS);
  colaboradores.forEach((c) => {
    const dep = normalizeTaskDepartment(c.department);
    if (dep) set.add(dep);
    (c.funcoes || []).forEach((f) => {
      const fDep = normalizeTaskDepartment(f.department);
      if (fDep) set.add(fDep);
    });
  });
  extraDepartments.forEach((d) => {
    const dep = normalizeTaskDepartment(d);
    if (dep) set.add(dep);
  });
  tasks.forEach((t) => {
    (t.departments || []).forEach((d) => {
      const dep = normalizeTaskDepartment(d);
      if (dep) set.add(dep);
    });
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function getTodayIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function isTaskOverdue(
  task: Pick<GuieTask, 'status' | 'dueDate' | 'endTime'>,
  nowDate = new Date()
): boolean {
  if (task.status === 'concluida') return false;
  if (!task.dueDate) return false;
  const todayIso = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(nowDate.getDate()).padStart(2, '0')}`;
  if (task.dueDate < todayIso) return true;
  if (task.dueDate === todayIso && task.endTime) {
    const [hh, mm] = task.endTime.split(':').map(Number);
    if (Number.isFinite(hh) && Number.isFinite(mm)) {
      const nowMin = nowDate.getHours() * 60 + nowDate.getMinutes();
      return nowMin > hh * 60 + mm;
    }
  }
  return false;
}

export function isSubtaskOverdue(
  sub: Pick<GuieSubtask, 'completed' | 'status' | 'dueDate' | 'endTime'>,
  nowDate = new Date()
): boolean {
  if (sub.completed || sub.status === 'concluida') return false;
  return isTaskOverdue(
    { status: sub.status, dueDate: sub.dueDate, endTime: sub.endTime },
    nowDate
  );
}

export interface FlattenedSubtask {
  subtask: GuieSubtask;
  depth: number;
  parentSubtaskId?: string;
}

export function flattenSubtasks(
  subtasks: GuieSubtask[] = [],
  depth = 1,
  parentSubtaskId?: string
): FlattenedSubtask[] {
  const result: FlattenedSubtask[] = [];
  for (const sub of subtasks) {
    result.push({ subtask: sub, depth, parentSubtaskId });
    if (Array.isArray(sub.subtasks) && sub.subtasks.length > 0) {
      result.push(...flattenSubtasks(sub.subtasks, depth + 1, sub.id));
    }
  }
  return result;
}

export interface SubtaskProgressStats {
  total: number;
  completed: number;
  pending: number;
  overdue: number;
  inProgress: number;
  requiredTotal: number;
  requiredCompleted: number;
  requiredPending: number;
  totalWeight: number;
  completedWeight: number;
  percentByCount: number;
  percentByWeight: number;
  effectivePercent: number;
}

export function computeSubtaskProgress(task: Pick<GuieTask, 'subtasks'>): SubtaskProgressStats {
  const flat = flattenSubtasks(task.subtasks || []);
  if (flat.length === 0) {
    return {
      total: 0,
      completed: 0,
      pending: 0,
      overdue: 0,
      inProgress: 0,
      requiredTotal: 0,
      requiredCompleted: 0,
      requiredPending: 0,
      totalWeight: 0,
      completedWeight: 0,
      percentByCount: 0,
      percentByWeight: 0,
      effectivePercent: 0,
    };
  }

  const now = new Date();
  let completed = 0;
  let overdue = 0;
  let inProgress = 0;
  let requiredTotal = 0;
  let requiredCompleted = 0;
  let totalWeight = 0;
  let completedWeight = 0;

  for (const { subtask } of flat) {
    const w = Math.max(0.1, Number(subtask.weight || 1));
    totalWeight += w;
    if (subtask.isRequired !== false) requiredTotal += 1;

    if (subtask.completed || subtask.status === 'concluida') {
      completed += 1;
      completedWeight += w;
      if (subtask.isRequired !== false) requiredCompleted += 1;
    } else {
      if (isSubtaskOverdue(subtask, now)) overdue += 1;
      if (subtask.status === 'em_andamento' || subtask.status === 'em_revisao') {
        inProgress += 1;
      }
    }
  }

  const total = flat.length;
  const pending = total - completed;
  const requiredPending = requiredTotal - requiredCompleted;
  const percentByCount = total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0;
  const percentByWeight =
    totalWeight > 0 ? Number(((completedWeight / totalWeight) * 100).toFixed(1)) : 0;
  const hasCustomWeights = flat.some((f) => Number(f.subtask.weight || 1) !== 1);

  return {
    total,
    completed,
    pending,
    overdue,
    inProgress,
    requiredTotal,
    requiredCompleted,
    requiredPending,
    totalWeight,
    completedWeight,
    percentByCount,
    percentByWeight,
    effectivePercent: hasCustomWeights ? percentByWeight : percentByCount,
  };
}

export function isAuthorizedTaskManager(userRole?: UserProfile['role']): boolean {
  return (
    userRole === 'master' ||
    userRole === 'socio' ||
    userRole === 'diretor' ||
    userRole === 'coordenador' as any
  );
}

export function canCompleteMainTask(
  task: Pick<GuieTask, 'subtasks'>,
  userRole?: UserProfile['role']
): {
  allowedWithoutOverride: boolean;
  pendingRequiredCount: number;
  canManagerOverride: boolean;
} {
  const stats = computeSubtaskProgress(task);
  return {
    allowedWithoutOverride: stats.requiredPending === 0,
    pendingRequiredCount: stats.requiredPending,
    canManagerOverride: isAuthorizedTaskManager(userRole),
  };
}

export function updateSubtaskInTree(
  subtasks: GuieSubtask[] = [],
  subtaskId: string,
  updater: (sub: GuieSubtask) => GuieSubtask
): GuieSubtask[] {
  return subtasks.map((sub) => {
    const nextSub = sub.id === subtaskId ? updater(sub) : sub;
    if (Array.isArray(nextSub.subtasks) && nextSub.subtasks.length > 0) {
      return {
        ...nextSub,
        subtasks: updateSubtaskInTree(nextSub.subtasks, subtaskId, updater),
      };
    }
    return nextSub;
  });
}

export function addSubtaskInTree(
  subtasks: GuieSubtask[] = [],
  newSubtask: GuieSubtask,
  parentSubtaskId?: string,
  maxDepth = 3,
  currentDepth = 1
): { subtasks: GuieSubtask[]; added: boolean } {
  if (!parentSubtaskId) {
    return { subtasks: [...subtasks, newSubtask], added: true };
  }
  if (currentDepth >= maxDepth) {
    return { subtasks, added: false };
  }
  let added = false;
  const next = subtasks.map((sub) => {
    if (sub.id === parentSubtaskId) {
      added = true;
      return {
        ...sub,
        subtasks: [...(sub.subtasks || []), newSubtask],
      };
    }
    if (sub.subtasks && sub.subtasks.length > 0) {
      const childRes = addSubtaskInTree(
        sub.subtasks,
        newSubtask,
        parentSubtaskId,
        maxDepth,
        currentDepth + 1
      );
      if (childRes.added) {
        added = true;
        return { ...sub, subtasks: childRes.subtasks };
      }
    }
    return sub;
  });
  return { subtasks: next, added };
}

export function deleteSubtaskInTree(subtasks: GuieSubtask[] = [], subtaskId: string): GuieSubtask[] {
  return subtasks
    .filter((s) => s.id !== subtaskId)
    .map((s) => ({
      ...s,
      subtasks: s.subtasks ? deleteSubtaskInTree(s.subtasks, subtaskId) : [],
    }));
}

// Per-person time tracking calculations (no double-counting in collective tasks)
export function getActiveTimerElapsedSeconds(
  timer?: GuieTaskActiveTimer,
  nowMs = Date.now()
): number {
  if (!timer?.startedAt) return 0;
  const startMs = new Date(timer.startedAt).getTime();
  if (!Number.isFinite(startMs)) return 0;
  return Math.max(0, Math.floor((nowMs - startMs) / 1000));
}

export function computeLoggedSecondsByUser(
  timeLogs: GuieTaskTimeEntry[] = [],
  activeTimers: Record<string, GuieTaskActiveTimer> = {},
  nowMs = Date.now()
): Record<string, { userId: string; userName: string; seconds: number; isRunning: boolean }> {
  const map: Record<
    string,
    { userId: string; userName: string; seconds: number; isRunning: boolean }
  > = {};

  for (const entry of timeLogs) {
    const key = entry.userId || entry.userName;
    if (!map[key]) {
      map[key] = { userId: entry.userId, userName: entry.userName, seconds: 0, isRunning: false };
    }
    map[key].seconds += Math.max(0, Number(entry.durationSeconds || 0));
  }

  for (const [uid, timer] of Object.entries(activeTimers || {})) {
    if (!timer) continue;
    const key = timer.userId || uid;
    if (!map[key]) {
      map[key] = { userId: key, userName: timer.userName, seconds: 0, isRunning: true };
    }
    map[key].isRunning = true;
    map[key].seconds += getActiveTimerElapsedSeconds(timer, nowMs);
  }

  return map;
}

export function computeTaskTotalSeconds(
  task: Pick<GuieTask, 'timeLogs' | 'activeTimers' | 'subtasks'>,
  nowMs = Date.now()
): number {
  const ownSeconds =
    (task.timeLogs || []).reduce((acc, e) => acc + Math.max(0, Number(e.durationSeconds || 0)), 0) +
    Object.values(task.activeTimers || {}).reduce(
      (acc, t) => acc + getActiveTimerElapsedSeconds(t, nowMs),
      0
    );

  const subSeconds = flattenSubtasks(task.subtasks || []).reduce((acc, { subtask }) => {
    const logged = (subtask.timeLogs || []).reduce(
      (s, e) => s + Math.max(0, Number(e.durationSeconds || 0)),
      0
    );
    const active = Object.values(subtask.activeTimers || {}).reduce(
      (s, t) => s + getActiveTimerElapsedSeconds(t, nowMs),
      0
    );
    return acc + logged + active;
  }, 0);

  return ownSeconds + subSeconds;
}

export function formatDurationCompact(totalSeconds: number): string {
  const secs = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

export function formatMinutesAsHours(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h${m > 0 ? `${String(m).padStart(2, '0')}m` : ''}` : `${m}m`;
}

export function getAllInvolvedUserIds(task: GuieTask): string[] {
  const set = new Set<string>([
    ...(task.primaryAssigneeIds || []),
    ...(task.participantIds || []),
  ]);
  flattenSubtasks(task.subtasks || []).forEach(({ subtask }) => {
    (subtask.assigneeIds || []).forEach((id) => set.add(id));
  });
  return Array.from(set);
}

export function filterGuieTasks(
  tasks: GuieTask[],
  filters: GuieTaskFilterState,
  currentUserId?: string
): GuieTask[] {
  const q = filters.search.trim().toLowerCase();
  const now = new Date();

  return tasks.filter((t) => {
    if (filters.department !== 'todos') {
      const targetDep = normalizeTaskDepartment(filters.department);
      if (!(t.departments || []).some((d) => normalizeTaskDepartment(d) === targetDep)) {
        return false;
      }
    }

    if (filters.collaboratorId === 'sem_responsavel') {
      if ((t.primaryAssigneeIds || []).length > 0) return false;
    } else if (filters.collaboratorId !== 'todos') {
      const involved = getAllInvolvedUserIds(t);
      if (!involved.includes(filters.collaboratorId)) return false;
    }

    if (filters.workGroup !== 'todos') {
      if ((t.workGroupName || '') !== filters.workGroup) return false;
    }

    if (filters.projectId !== 'todos') {
      if ((t.projectId || '') !== filters.projectId) return false;
    }

    if (filters.tagId !== 'todas') {
      const subTags = flattenSubtasks(t.subtasks || []).flatMap((f) => f.subtask.tagIds || []);
      if (!(t.tagIds || []).includes(filters.tagId) && !subTags.includes(filters.tagId)) {
        return false;
      }
    }

    if (filters.priority !== 'todas' && t.priority !== filters.priority) return false;
    if (filters.status !== 'todos' && t.status !== filters.status) return false;
    if (filters.assignmentMode !== 'todos' && t.assignmentMode !== filters.assignmentMode) {
      return false;
    }

    if (filters.periodStart && t.dueDate && t.dueDate < filters.periodStart) return false;
    if (filters.periodEnd && t.startDate && t.startDate > filters.periodEnd) return false;

    if (filters.onlyOverdue && !isTaskOverdue(t, now)) return false;
    if (filters.onlyUrgent && t.priority !== 'urgente') return false;
    if (filters.onlyUnassigned && (t.primaryAssigneeIds || []).length > 0) return false;
    if (filters.onlyCollective && t.assignmentMode === 'individual') return false;

    if (filters.onlyPendingSubtasks) {
      const stats = computeSubtaskProgress(t);
      if (stats.pending === 0) return false;
    }

    if (q) {
      const haystack = [
        t.title,
        t.code,
        t.description,
        t.projectName,
        t.workGroupName,
        ...(t.departments || []),
        ...(t.primaryAssigneeNames || []),
        ...(t.participantNames || []),
        ...flattenSubtasks(t.subtasks || []).map((f) => f.subtask.title),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    // Touch currentUserId cleanly for optional personal filters if needed
    void currentUserId;
    return true;
  });
}

export interface CalendarScheduleConflict {
  id: string;
  date: string;
  personId: string;
  personName: string;
  itemATitle: string;
  itemBTitle: string;
  timeRange: string;
}

function toMinutes(hhmm?: string, fallback = 9 * 60): number {
  if (!hhmm) return fallback;
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return fallback;
  return h * 60 + m;
}

export function detectCalendarConflicts(tasks: GuieTask[]): CalendarScheduleConflict[] {
  interface Slot {
    id: string;
    title: string;
    date: string;
    startMin: number;
    endMin: number;
    personId: string;
    personName: string;
  }

  const slots: Slot[] = [];
  for (const t of tasks) {
    if (t.status === 'concluida') continue;
    const date = t.dueDate || t.startDate;
    if (!date) continue;
    const sMin = toMinutes(t.startTime, 9 * 60);
    const eMin = Math.max(sMin + 30, toMinutes(t.endTime, sMin + 60));
    (t.primaryAssigneeIds || []).forEach((pid, idx) => {
      slots.push({
        id: `t-${t.id}`,
        title: t.title,
        date,
        startMin: sMin,
        endMin: eMin,
        personId: pid,
        personName: t.primaryAssigneeNames?.[idx] || pid,
      });
    });

    flattenSubtasks(t.subtasks || []).forEach(({ subtask }) => {
      if (subtask.completed || subtask.status === 'concluida') return;
      const subDate = subtask.dueDate || subtask.startDate;
      if (!subDate) return;
      const ssMin = toMinutes(subtask.startTime, 10 * 60);
      const seMin = Math.max(ssMin + 30, toMinutes(subtask.endTime, ssMin + 60));
      (subtask.assigneeIds || []).forEach((pid, idx) => {
        slots.push({
          id: `s-${subtask.id}`,
          title: `${t.title} → ${subtask.title}`,
          date: subDate,
          startMin: ssMin,
          endMin: seMin,
          personId: pid,
          personName: subtask.assigneeNames?.[idx] || pid,
        });
      });
    });
  }

  const conflicts: CalendarScheduleConflict[] = [];
  const seenPairs = new Set<string>();

  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      if (a.date !== b.date || a.personId !== b.personId || a.id === b.id) continue;
      if (a.startMin < b.endMin && b.startMin < a.endMin) {
        const pairKey = [a.personId, a.date, [a.id, b.id].sort().join('|')].join('::');
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);
        const oStart = Math.max(a.startMin, b.startMin);
        const oEnd = Math.min(a.endMin, b.endMin);
        const fmt = (m: number) =>
          `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        conflicts.push({
          id: pairKey,
          date: a.date,
          personId: a.personId,
          personName: a.personName,
          itemATitle: a.title,
          itemBTitle: b.title,
          timeRange: `${fmt(oStart)}–${fmt(oEnd)}`,
        });
      }
    }
  }

  return conflicts;
}

export function addDaysToIso(dateStr: string, deltaDays: number): string {
  if (!dateStr) return getTodayIsoDate();
  const base = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(base.getTime())) return dateStr;
  base.setDate(base.getDate() + deltaDays);
  return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(
    base.getDate()
  ).padStart(2, '0')}`;
}
