export type GuieTaskStatus =
  | 'a_fazer'
  | 'em_andamento'
  | 'em_revisao'
  | 'aguardando'
  | 'concluida'
  | (string & {});

export interface GuieTaskFunnelColumn {
  key: GuieTaskStatus;
  label: string;
  dotColor: string;
  isDoneStage?: boolean;
}

export type GuieTaskPriority = 'urgente' | 'alta' | 'media' | 'baixa';

export type GuieTaskAssignmentMode = 'individual' | 'multiplos' | 'time';

export type GuieTaskViewMode = 'kanban' | 'lista' | 'calendario' | 'gantt' | 'painel';

export interface GuieTaskTag {
  id: string;
  name: string;
  color: string; // Hex color (e.g. '#ef4444')
  description?: string;
  createdAt?: string;
}

export interface GuieTaskProject {
  id: string;
  name: string;
  description?: string;
  department: string;
  color: string;
  ownerId?: string;
  ownerName?: string;
  startDate?: string;
  dueDate?: string;
  status: 'ativo' | 'pausado' | 'concluido';
  createdAt: string;
}

export interface GuieTaskTimeEntry {
  id: string;
  userId: string;
  userName: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  note?: string;
}

export interface GuieTaskActiveTimer {
  userId: string;
  userName: string;
  startedAt: string; // ISO string
}

export interface GuieTaskComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole?: string;
  text: string;
  mentions?: string[];
  mentionedTaskIds?: string[];
  createdAt: string;
}

export interface GuieTaskAttachment {
  id: string;
  name: string;
  url: string;
  type: 'link' | 'arquivo' | 'documento';
  addedBy: string;
  addedAt: string;
}

export interface GuieTaskHistoryEntry {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  action: string;
  details?: string;
}

export interface GuieSubtask {
  id: string;
  title: string;
  description?: string;
  assigneeIds: string[];
  assigneeNames: string[];
  department: string;
  priority: GuieTaskPriority;
  tagIds: string[];
  startDate: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  dueDate: string; // YYYY-MM-DD
  endTime?: string; // HH:mm
  estimatedMinutes: number;
  weight: number; // default 1
  isRequired: boolean; // default true
  status: GuieTaskStatus;
  completed: boolean;
  completedAt?: string;
  completedBy?: string;
  timeLogs: GuieTaskTimeEntry[];
  activeTimers: Record<string, GuieTaskActiveTimer>;
  comments: GuieTaskComment[];
  attachments: GuieTaskAttachment[];
  history: GuieTaskHistoryEntry[];
  subtasks?: GuieSubtask[];
  createdAt: string;
  updatedAt?: string;
}

export interface GuieTask {
  id: string;
  code?: string; // e.g. TSK-101
  title: string;
  description?: string;
  status: GuieTaskStatus;
  priority: GuieTaskPriority;
  assignmentMode: GuieTaskAssignmentMode;
  departments: string[]; // Supports 1 or multiple departments without duplicating
  workGroupName?: string; // Optional squad/working group (e.g. "Time de Eventos")
  projectId?: string;
  projectName?: string;
  primaryAssigneeIds: string[];
  primaryAssigneeNames: string[];
  participantIds: string[];
  participantNames: string[];
  tagIds: string[];
  startDate: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  dueDate: string; // YYYY-MM-DD
  endTime?: string; // HH:mm
  estimatedMinutes: number;
  dependencies: string[]; // IDs of tasks that must finish before this one
  maxSubtaskDepth?: number; // Configurable depth, default 3
  subtasks: GuieSubtask[];
  timeLogs: GuieTaskTimeEntry[];
  activeTimers: Record<string, GuieTaskActiveTimer>; // Keyed by userId for per-person stopwatch
  comments: GuieTaskComment[];
  attachments: GuieTaskAttachment[];
  history: GuieTaskHistoryEntry[];
  completedAt?: string;
  completedBy?: string;
  managerOverrideCompleted?: boolean;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface GuieTaskFilterState {
  search: string;
  department: string; // 'todos' or department name
  collaboratorId: string; // 'todos' | 'sem_responsavel' | colaboradorId
  workGroup: string; // 'todos' or group name
  projectId: string; // 'todos' or projectId
  tagId: string; // 'todas' or tagId
  priority: 'todas' | GuieTaskPriority;
  status: 'todos' | GuieTaskStatus;
  assignmentMode: 'todos' | GuieTaskAssignmentMode;
  periodStart: string;
  periodEnd: string;
  onlyOverdue: boolean;
  onlyUrgent: boolean;
  onlyUnassigned: boolean;
  onlyCollective: boolean;
  onlyPendingSubtasks: boolean;
}

export interface GuieTaskSavedView {
  id: string;
  name: string;
  description?: string;
  viewMode: GuieTaskViewMode;
  filters: GuieTaskFilterState;
  createdById?: string;
  isSystemPreset?: boolean;
  createdAt: string;
}
