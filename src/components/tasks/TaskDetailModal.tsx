import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderKanban,
  History,
  Link2,
  MessageSquare,
  Paperclip,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Colaborador,
  GuieSubtask,
  GuieTask,
  GuieTaskAssignmentMode,
  GuieTaskAttachment,
  GuieTaskFunnelColumn,
  GuieTaskPriority,
  GuieTaskProject,
  GuieTaskStatus,
  GuieTaskTag,
  UserProfile,
} from '../../types';
import {
  canCompleteMainTask,
  computeLoggedSecondsByUser,
  computeSubtaskProgress,
  computeTaskTotalSeconds,
  flattenSubtasks,
  formatDurationCompact,
  formatMinutesAsHours,
  getTodayIsoDate,
  isSubtaskOverdue,
  isTaskOverdue,
  normalizeTaskDepartment,
  TASK_PRIORITY_META,
  TASK_STATUS_COLUMNS,
} from '../../utils/taskEngine';
import { TaskChatSection } from './TaskChatSection';

interface TaskDetailModalProps {
  task: GuieTask;
  allTasks: GuieTask[];
  tags: GuieTaskTag[];
  projects: GuieTaskProject[];
  departments: string[];
  colaboradores: Colaborador[];
  currentUser: UserProfile;
  funnelColumns?: GuieTaskFunnelColumn[];
  initialSection?: 'subtarefas' | 'comentarios' | 'anexos' | 'historico';
  onOpenTask?: (taskId: string) => void;
  onClose: () => void;
  onUpdateTask: (
    id: string,
    updates: Partial<GuieTask>,
    opts?: { managerOverride?: boolean; historyNote?: string }
  ) => { ok: boolean; task?: GuieTask; error?: string };
  onDeleteTask: (id: string) => void;
  onAddSubtask: (
    taskId: string,
    sub: Omit<
      GuieSubtask,
      'id' | 'createdAt' | 'timeLogs' | 'activeTimers' | 'comments' | 'attachments' | 'history'
    >,
    parentSubtaskId?: string
  ) => { ok: boolean; subtask?: GuieSubtask; error?: string };
  onUpdateSubtask: (taskId: string, subId: string, updates: Partial<GuieSubtask>) => void;
  onDeleteSubtask: (taskId: string, subId: string) => void;
  onToggleTimer: (taskId: string, userId: string, userName: string, subId?: string) => void;
  onAddComment: (
    taskId: string,
    text: string,
    subId?: string,
    meta?: { mentions?: string[]; mentionedTaskIds?: string[] }
  ) => void;
  onAddAttachment: (
    taskId: string,
    att: Omit<GuieTaskAttachment, 'id' | 'addedAt'>,
    subId?: string
  ) => void;
}

export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({
  task,
  allTasks,
  tags,
  projects,
  departments,
  colaboradores,
  currentUser,
  funnelColumns,
  initialSection = 'subtarefas',
  onOpenTask,
  onClose,
  onUpdateTask,
  onDeleteTask,
  onAddSubtask,
  onUpdateSubtask,
  onDeleteSubtask,
  onToggleTimer,
  onAddComment,
  onAddAttachment,
}) => {
  const [activeSection, setActiveSection] = useState<'subtarefas' | 'comentarios' | 'anexos' | 'historico'>(
    initialSection
  );
  const [titleDraft, setTitleDraft] = useState(task.title);
  const [descDraft, setDescDraft] = useState(task.description || '');
  const [attName, setAttName] = useState('');
  const [attUrl, setAttUrl] = useState('');
  const [attType, setAttType] = useState<'link' | 'arquivo' | 'documento'>('link');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingOverrideCount, setPendingOverrideCount] = useState<number | null>(null);

  // New subtask form
  const [showSubForm, setShowSubForm] = useState(false);
  const [parentSubIdForNew, setParentSubIdForNew] = useState<string | undefined>(undefined);
  const [subTitle, setSubTitle] = useState('');
  const [subDept, setSubDept] = useState(task.departments?.[0] || departments[0] || 'Geral');
  const [subPriority, setSubPriority] = useState<GuieTaskPriority>('media');
  const [subAssignees, setSubAssignees] = useState<string[]>([]);
  const [subTagIds, setSubTagIds] = useState<string[]>([]);
  const [subStartDate, setSubStartDate] = useState(task.startDate || getTodayIsoDate());
  const [subDueDate, setSubDueDate] = useState(task.dueDate || getTodayIsoDate());
  const [subStartTime, setSubStartTime] = useState('09:00');
  const [subEndTime, setSubEndTime] = useState('11:00');
  const [subEstMinutes, setSubEstMinutes] = useState(60);
  const [subWeight, setSubWeight] = useState(1);
  const [subRequired, setSubRequired] = useState(true);

  // Selected subtask inline inspector (comments + attachments)
  const [focusedSubId, setFocusedSubId] = useState<string | null>(null);
  const [subCommentDraft, setSubCommentDraft] = useState('');
  const [expandedSubIds, setExpandedSubIds] = useState<Record<string, boolean>>({});

  // Live 1-second tick only when a timer is running
  const hasAnyRunningTimer = useMemo(() => {
    if (Object.keys(task.activeTimers || {}).length > 0) return true;
    return flattenSubtasks(task.subtasks || []).some(
      (f) => Object.keys(f.subtask.activeTimers || {}).length > 0
    );
  }, [task]);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!hasAnyRunningTimer) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasAnyRunningTimer]);

  useEffect(() => {
    setTitleDraft(task.title);
    setDescDraft(task.description || '');
  }, [task.id, task.title, task.description]);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [task.id, initialSection]);

  const activeColaboradores = useMemo(
    () => colaboradores.filter((c) => c.status !== 'Desligado'),
    [colaboradores]
  );

  const progress = useMemo(() => computeSubtaskProgress(task), [task]);
  const overdue = isTaskOverdue(task);
  const totalTaskSeconds = computeTaskTotalSeconds(task, nowMs);
  const perPersonLogs = useMemo(() => {
    const map: Record<string, { userId: string; userName: string; seconds: number; isRunning: boolean }> =
      {};
    const own = computeLoggedSecondsByUser(task.timeLogs, task.activeTimers, nowMs);
    Object.values(own).forEach((entry) => {
      map[entry.userId] = { ...entry };
    });
    flattenSubtasks(task.subtasks || []).forEach(({ subtask }) => {
      const subMap = computeLoggedSecondsByUser(subtask.timeLogs, subtask.activeTimers, nowMs);
      Object.values(subMap).forEach((entry) => {
        if (!map[entry.userId]) {
          map[entry.userId] = { ...entry };
        } else {
          map[entry.userId].seconds += entry.seconds;
          map[entry.userId].isRunning = map[entry.userId].isRunning || entry.isRunning;
        }
      });
    });
    return Object.values(map).sort((a, b) => b.seconds - a.seconds);
  }, [task, nowMs]);

  const isMyTimerRunning = Boolean(task.activeTimers?.[currentUser.id]);

  const handleStatusChange = (nextStatus: GuieTaskStatus) => {
    if (nextStatus === 'concluida' && task.status !== 'concluida') {
      const check = canCompleteMainTask(task, currentUser.role);
      if (!check.allowedWithoutOverride) {
        if (check.canManagerOverride) {
          setPendingOverrideCount(check.pendingRequiredCount);
          return;
        }
        toast.error(
          `Existem ${check.pendingRequiredCount} subtarefa(s) obrigatória(s) em aberto. Conclua-as antes de finalizar a tarefa.`
        );
        return;
      }
    }
    const res = onUpdateTask(task.id, { status: nextStatus });
    if (!res.ok && res.error) {
      toast.error(res.error);
    }
  };

  const confirmManagerOverrideComplete = () => {
    const res = onUpdateTask(
      task.id,
      { status: 'concluida' },
      {
        managerOverride: true,
        historyNote: 'Gestor autorizou conclusão com subtarefas obrigatórias pendentes.',
      }
    );
    setPendingOverrideCount(null);
    if (res.ok) {
      toast.success('Tarefa concluída com autorização gerencial.');
    } else if (res.error) {
      toast.error(res.error);
    }
  };

  const toggleDepartment = (dept: string) => {
    const target = normalizeTaskDepartment(dept);
    const cur = (task.departments || []).map((d) => normalizeTaskDepartment(d)).filter(Boolean);
    const uniqueCur = Array.from(new Set(cur));
    const next = uniqueCur.includes(target)
      ? uniqueCur.filter((d) => d !== target)
      : [...uniqueCur, target];
    if (next.length === 0) {
      toast.warning('Mantenha pelo menos um departamento vinculado à tarefa.');
      return;
    }
    onUpdateTask(task.id, { departments: next });
  };

  const toggleTag = (tagId: string) => {
    const cur = task.tagIds || [];
    const next = cur.includes(tagId) ? cur.filter((id) => id !== tagId) : [...cur, tagId];
    onUpdateTask(task.id, { tagIds: next });
  };

  const togglePrimaryAssignee = (colab: Colaborador) => {
    const ids = task.primaryAssigneeIds || [];
    const exists = ids.includes(colab.id);
    let nextIds: string[];
    let nextNames: string[];
    if (exists) {
      nextIds = ids.filter((id) => id !== colab.id);
      nextNames = nextIds.map(
        (id) => activeColaboradores.find((c) => c.id === id)?.name || id
      );
    } else {
      nextIds =
        task.assignmentMode === 'individual' ? [colab.id] : [...ids, colab.id];
      nextNames = nextIds.map(
        (id) => activeColaboradores.find((c) => c.id === id)?.name || id
      );
    }
    onUpdateTask(task.id, {
      primaryAssigneeIds: nextIds,
      primaryAssigneeNames: nextNames,
    });
  };

  const toggleParticipant = (colab: Colaborador) => {
    const ids = task.participantIds || [];
    const exists = ids.includes(colab.id);
    const nextIds = exists ? ids.filter((id) => id !== colab.id) : [...ids, colab.id];
    const nextNames = nextIds.map(
      (id) => activeColaboradores.find((c) => c.id === id)?.name || id
    );
    onUpdateTask(task.id, {
      participantIds: nextIds,
      participantNames: nextNames,
    });
  };

  const toggleDependency = (depId: string) => {
    const cur = task.dependencies || [];
    const next = cur.includes(depId) ? cur.filter((id) => id !== depId) : [...cur, depId];
    onUpdateTask(task.id, { dependencies: next });
  };

  const handleCreateSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subTitle.trim()) {
      toast.warning('Informe o título da subtarefa.');
      return;
    }
    const assigneeNames = subAssignees.map(
      (id) => activeColaboradores.find((c) => c.id === id)?.name || id
    );
    const res = onAddSubtask(
      task.id,
      {
        title: subTitle.trim(),
        assigneeIds: subAssignees,
        assigneeNames,
        department: subDept,
        priority: subPriority,
        tagIds: subTagIds,
        startDate: subStartDate,
        startTime: subStartTime,
        dueDate: subDueDate,
        endTime: subEndTime,
        estimatedMinutes: Math.max(5, Number(subEstMinutes) || 30),
        weight: Math.max(0.5, Number(subWeight) || 1),
        isRequired: subRequired,
        status: 'a_fazer',
        completed: false,
      },
      parentSubIdForNew
    );
    if (!res.ok) {
      toast.error(res.error || 'Não foi possível criar a subtarefa.');
      return;
    }
    if (parentSubIdForNew) {
      setExpandedSubIds((prev) => ({ ...prev, [parentSubIdForNew]: true }));
    }
    setSubTitle('');
    setSubAssignees([]);
    setSubTagIds([]);
    setParentSubIdForNew(undefined);
    setShowSubForm(false);
    toast.success('Subtarefa adicionada.');
  };

  const handleAddTaskAttachment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!attName.trim() || !attUrl.trim()) {
      toast.warning('Preencha nome e link/referência do anexo.');
      return;
    }
    onAddAttachment(task.id, {
      name: attName.trim(),
      url: attUrl.trim(),
      type: attType,
      addedBy: currentUser.name,
    });
    setAttName('');
    setAttUrl('');
    toast.success('Anexo vinculado à tarefa.');
  };

  const renderSubtaskNode = (sub: GuieSubtask, depth: number) => {
    const subOverdue = isSubtaskOverdue(sub);
    const subRunning = Boolean(sub.activeTimers?.[currentUser.id]);
    const subTotalSec = Object.values(
      computeLoggedSecondsByUser(sub.timeLogs, sub.activeTimers, nowMs)
    ).reduce((acc, x) => acc + x.seconds, 0);
    const hasChildren = (sub.subtasks || []).length > 0;
    const isExpanded = expandedSubIds[sub.id] !== false;
    const isFocused = focusedSubId === sub.id;
    const canNestFurther = depth < (task.maxSubtaskDepth || 3);

    return (
      <div key={sub.id} className={depth > 1 ? 'ml-5 pl-3 border-l border-slate-200' : ''}>
        <div
          className={`rounded-xl border p-3 transition-colors ${
            sub.completed
              ? 'bg-slate-50/70 border-slate-200'
              : subOverdue
              ? 'bg-rose-50/40 border-rose-200'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() =>
                    setExpandedSubIds((p) => ({ ...p, [sub.id]: !isExpanded }))
                  }
                  className="mt-0.5 text-slate-400 hover:text-slate-700"
                  title="Expandir/recolher sub-itens"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>
              ) : (
                <span className="w-4 shrink-0" />
              )}

              <button
                type="button"
                onClick={() =>
                  onUpdateSubtask(task.id, sub.id, { completed: !sub.completed })
                }
                aria-label={sub.completed ? 'Reabrir subtarefa' : 'Concluir subtarefa'}
                className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                  sub.completed
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'border-slate-300 bg-white hover:border-indigo-500'
                }`}
              >
                {sub.completed && <Check className="w-3 h-3" />}
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-xs font-semibold ${
                      sub.completed ? 'line-through text-slate-400' : 'text-slate-900'
                    }`}
                  >
                    {sub.title}
                  </span>
                  {sub.isRequired !== false && (
                    <span className="text-[10px] font-semibold text-indigo-700">
                      Obrigatória
                    </span>
                  )}
                  {Number(sub.weight || 1) !== 1 && (
                    <span className="text-[10px] font-mono tabular-nums text-slate-500">
                      Peso {sub.weight}
                    </span>
                  )}
                  {subOverdue && (
                    <span className="text-[10px] font-semibold text-rose-700">
                      Atrasada
                    </span>
                  )}
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                  <span>{sub.department}</span>
                  <span>·</span>
                  <span className={TASK_PRIORITY_META[sub.priority].textColor}>
                    {TASK_PRIORITY_META[sub.priority].label}
                  </span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">
                    {sub.dueDate}
                    {sub.endTime ? ` ${sub.endTime}` : ''}
                  </span>
                  <span>·</span>
                  <span className="truncate">
                    {sub.assigneeNames?.length
                      ? sub.assigneeNames.join(', ')
                      : 'Sem responsável'}
                  </span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">
                    Est. {formatMinutesAsHours(sub.estimatedMinutes || 0)} / Real{' '}
                    {formatDurationCompact(subTotalSec)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onToggleTimer(task.id, currentUser.id, currentUser.name, sub.id)
                }
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition whitespace-nowrap ${
                  subRunning
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                title={subRunning ? 'Pausar meu cronômetro' : 'Iniciar meu cronômetro'}
              >
                {subRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span className="font-mono tabular-nums">
                  {subRunning ? 'Rodando' : 'Tempo'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFocusedSubId(isFocused ? null : sub.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition ${
                  isFocused
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
                title="Comentários e detalhes da subtarefa"
              >
                <MessageSquare className="w-3 h-3" />
                <span className="font-mono tabular-nums">{(sub.comments || []).length}</span>
              </button>

              {canNestFurther && (
                <button
                  type="button"
                  onClick={() => {
                    setParentSubIdForNew(sub.id);
                    setSubDept(sub.department || task.departments?.[0] || 'Geral');
                    setShowSubForm(true);
                  }}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-indigo-700 hover:border-indigo-200"
                  title="Adicionar sub-item aninhado"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => onDeleteSubtask(task.id, sub.id)}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200"
                title="Excluir subtarefa"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {isFocused && (
            <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <label className="text-slate-500 font-medium">Alterar responsáveis:</label>
                <div className="flex flex-wrap gap-1">
                  {activeColaboradores.slice(0, 10).map((col) => {
                    const selected = (sub.assigneeIds || []).includes(col.id);
                    return (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => {
                          const curIds = sub.assigneeIds || [];
                          const nextIds = selected
                            ? curIds.filter((id) => id !== col.id)
                            : [...curIds, col.id];
                          const nextNames = nextIds.map(
                            (id) => activeColaboradores.find((c) => c.id === id)?.name || id
                          );
                          onUpdateSubtask(task.id, sub.id, {
                            assigneeIds: nextIds,
                            assigneeNames: nextNames,
                          });
                        }}
                        className={`px-2 py-0.5 rounded border text-[11px] transition ${
                          selected
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {col.name.split(' ')[0]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {(sub.comments || []).length > 0 && (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {(sub.comments || []).map((c) => (
                    <div key={c.id} className="bg-slate-50 rounded-lg px-2.5 py-1.5 text-[11px]">
                      <span className="font-semibold text-slate-800">{c.authorName}: </span>
                      <span className="text-slate-700">{c.text}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={subCommentDraft}
                  onChange={(e) => setSubCommentDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && subCommentDraft.trim()) {
                      e.preventDefault();
                      onAddComment(task.id, subCommentDraft.trim(), sub.id);
                      setSubCommentDraft('');
                    }
                  }}
                  placeholder="Comentar nesta subtarefa..."
                  className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!subCommentDraft.trim()) return;
                    onAddComment(task.id, subCommentDraft.trim(), sub.id);
                    setSubCommentDraft('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                >
                  Enviar
                </button>
              </div>
            </div>
          )}
        </div>

        {hasChildren && isExpanded && (
          <div className="mt-2 space-y-2">
            {(sub.subtasks || []).map((child) => renderSubtaskNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="text-xs font-mono font-bold text-slate-500">
              {task.code || task.id.slice(0, 8)}
            </span>
            <span className="text-slate-300">·</span>
            <select
              value={task.status}
              onChange={(e) => handleStatusChange(e.target.value as GuieTaskStatus)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
            >
              {(() => {
                const cols = funnelColumns && funnelColumns.length > 0 ? funnelColumns : TASK_STATUS_COLUMNS;
                const hasCurrent = cols.some((c) => c.key === task.status);
                return (
                  <>
                    {!hasCurrent && (
                      <option value={task.status}>{task.status}</option>
                    )}
                    {cols.map((col) => (
                      <option key={col.key} value={col.key}>
                        {col.label}
                      </option>
                    ))}
                  </>
                );
              })()}
            </select>

            <select
              value={task.priority}
              onChange={(e) =>
                onUpdateTask(task.id, { priority: e.target.value as GuieTaskPriority })
              }
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
            >
              {Object.entries(TASK_PRIORITY_META).map(([k, meta]) => (
                <option key={k} value={k}>
                  Prioridade: {meta.label}
                </option>
              ))}
            </select>

            {overdue && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Em atraso</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleTimer(task.id, currentUser.id, currentUser.name)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition whitespace-nowrap ${
                isMyTimerRunning
                  ? 'bg-rose-600 border-rose-600 text-white hover:bg-rose-700'
                  : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100'
              }`}
            >
              {isMyTimerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isMyTimerRunning ? 'Pausar Meu Cronômetro' : 'Iniciar Cronômetro'}</span>
            </button>

            {confirmDelete ? (
              <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                <span className="text-[11px] font-semibold text-rose-800">Excluir?</span>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteTask(task.id);
                    onClose();
                    toast.success('Tarefa excluída.');
                  }}
                  className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700"
                >
                  Sim
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-1.5 py-0.5 text-[11px] text-slate-600 hover:text-slate-900"
                >
                  Não
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200"
                title="Excluir tarefa"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              aria-label="Fechar janela"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Manager override confirmation banner */}
        {pendingOverrideCount !== null && (
          <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-amber-950">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Há <strong>{pendingOverrideCount}</strong> subtarefa(s) obrigatória(s) em aberto. Deseja autorizar a conclusão da tarefa principal mesmo assim?
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={confirmManagerOverrideComplete}
                className="px-3 py-1 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700"
              >
                Autorizar e Concluir
              </button>
              <button
                type="button"
                onClick={() => setPendingOverrideCount(null)}
                className="px-3 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-semibold"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Two-column body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Left: Title, description, subtasks & activity */}
          <div className="lg:col-span-8 p-5 space-y-5">
            <div className="space-y-2">
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => {
                  const clean = titleDraft.trim();
                  if (clean && clean !== task.title) {
                    onUpdateTask(task.id, { title: clean });
                  }
                }}
                className="w-full text-lg font-bold text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-indigo-400 focus:bg-white rounded-lg px-2 py-1 -mx-2 focus:outline-none"
              />
              <textarea
                rows={3}
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
                onBlur={() => {
                  if (descDraft !== (task.description || '')) {
                    onUpdateTask(task.id, { description: descDraft });
                  }
                }}
                placeholder="Descreva o objetivo, critérios de entrega e instruções para o time..."
                className="w-full text-xs text-slate-700 bg-slate-50/70 border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:bg-white focus:border-indigo-400"
              />
            </div>

            {/* Subtask Progress Summary */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-800 font-mono tabular-nums">
                  {progress.total > 0
                    ? `${progress.completed} de ${progress.total} subtarefas concluídas — ${progress.effectivePercent}%`
                    : 'Nenhuma subtarefa cadastrada ainda'}
                </div>
                {progress.total > 0 && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 font-mono tabular-nums">
                    <span>Pendentes: {progress.pending}</span>
                    <span>Em andamento: {progress.inProgress}</span>
                    <span className={progress.overdue > 0 ? 'text-rose-700 font-semibold' : ''}>
                      Atrasadas: {progress.overdue}
                    </span>
                    <span className="text-emerald-700 font-semibold">
                      Concluídas: {progress.completed}
                    </span>
                  </div>
                )}
              </div>
              <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all duration-300"
                  style={{ width: `${Math.min(100, progress.effectivePercent)}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Concluir todas as subtarefas não finaliza a tarefa principal automaticamente; a entrega final exige validação da tarefa mãe.
              </p>
            </div>

            {/* Tabs inside detail */}
            <div className="flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'subtarefas', label: `Subtarefas (${progress.total})`, icon: CheckCircle2 },
                    { id: 'comentarios', label: `Chat (${(task.comments || []).length})`, icon: MessageSquare },
                    { id: 'anexos', label: `Anexos (${(task.attachments || []).length})`, icon: Paperclip },
                    { id: 'historico', label: `Histórico (${(task.history || []).length})`, icon: History },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeSection === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveSection(tab.id)}
                      className={`px-3 py-2 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                        active
                          ? 'border-indigo-600 text-indigo-700'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {activeSection === 'subtarefas' && (
                <button
                  type="button"
                  onClick={() => {
                    setParentSubIdForNew(undefined);
                    setShowSubForm((v) => !v);
                  }}
                  className="px-2.5 py-1 mb-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1 hover:bg-indigo-700 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Subtarefa</span>
                </button>
              )}
            </div>

            {activeSection === 'subtarefas' && (
              <div className="space-y-3">
                {showSubForm && (
                  <form
                    onSubmit={handleCreateSubtask}
                    className="bg-indigo-50/40 border border-indigo-200 rounded-xl p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-indigo-900">
                        {parentSubIdForNew
                          ? 'Adicionar sub-item aninhado'
                          : 'Adicionar nova subtarefa'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowSubForm(false);
                          setParentSubIdForNew(undefined);
                        }}
                        className="text-xs text-slate-500 hover:text-slate-800"
                      >
                        Fechar
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={subTitle}
                        onChange={(e) => setSubTitle(e.target.value)}
                        placeholder="Título da subtarefa..."
                        className="sm:col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
                      />
                      <select
                        value={subDept}
                        onChange={(e) => setSubDept(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      >
                        {departments.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                          Início
                        </label>
                        <input
                          type="date"
                          value={subStartDate}
                          onChange={(e) => setSubStartDate(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                          Prazo
                        </label>
                        <input
                          type="date"
                          value={subDueDate}
                          onChange={(e) => setSubDueDate(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                          Hora Início/Fim
                        </label>
                        <div className="flex gap-1">
                          <input
                            type="time"
                            value={subStartTime}
                            onChange={(e) => setSubStartTime(e.target.value)}
                            className="w-1/2 rounded-lg border border-slate-200 bg-white px-1 py-1 text-[11px] font-mono"
                          />
                          <input
                            type="time"
                            value={subEndTime}
                            onChange={(e) => setSubEndTime(e.target.value)}
                            className="w-1/2 rounded-lg border border-slate-200 bg-white px-1 py-1 text-[11px] font-mono"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                          Prioridade
                        </label>
                        <select
                          value={subPriority}
                          onChange={(e) => setSubPriority(e.target.value as GuieTaskPriority)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                        >
                          <option value="urgente">Urgente</option>
                          <option value="alta">Alta</option>
                          <option value="media">Média</option>
                          <option value="baixa">Baixa</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                          Est. (min) / Peso
                        </label>
                        <div className="flex gap-1">
                          <input
                            type="number"
                            min={5}
                            value={subEstMinutes}
                            onChange={(e) => setSubEstMinutes(Number(e.target.value))}
                            className="w-1/2 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs font-mono"
                          />
                          <input
                            type="number"
                            min={0.5}
                            step={0.5}
                            value={subWeight}
                            onChange={(e) => setSubWeight(Number(e.target.value))}
                            className="w-1/2 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-semibold text-slate-600">
                        Responsáveis da subtarefa (1 ou mais):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {activeColaboradores.map((col) => {
                          const picked = subAssignees.includes(col.id);
                          return (
                            <button
                              key={col.id}
                              type="button"
                              onClick={() =>
                                setSubAssignees((prev) =>
                                  picked ? prev.filter((id) => id !== col.id) : [...prev, col.id]
                                )
                              }
                              className={`px-2 py-0.5 rounded-lg border text-[11px] font-medium transition ${
                                picked
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                              }`}
                            >
                              {col.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={subRequired}
                          onChange={(e) => setSubRequired(e.target.checked)}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        <span>Subtarefa obrigatória para concluir a tarefa principal</span>
                      </label>
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                      >
                        Salvar Subtarefa
                      </button>
                    </div>
                  </form>
                )}

                {(task.subtasks || []).length === 0 ? (
                  <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                    Nenhuma subtarefa cadastrada. Divida entregas coletivas delegando subtarefas por colaborador.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {(task.subtasks || []).map((sub) => renderSubtaskNode(sub, 1))}
                  </div>
                )}
              </div>
            )}

            {activeSection === 'comentarios' && (
              <TaskChatSection
                comments={task.comments || []}
                colaboradores={colaboradores}
                allTasks={allTasks}
                currentTaskId={task.id}
                currentUserId={currentUser.id}
                onSend={(text, meta) => onAddComment(task.id, text, undefined, meta)}
                onOpenTask={onOpenTask}
              />
            )}

            {activeSection === 'anexos' && (
              <div className="space-y-3">
                <form
                  onSubmit={handleAddTaskAttachment}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3"
                >
                  <input
                    type="text"
                    value={attName}
                    onChange={(e) => setAttName(e.target.value)}
                    placeholder="Nome do documento/link"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={attUrl}
                    onChange={(e) => setAttUrl(e.target.value)}
                    placeholder="https://... ou caminho Drive"
                    className="sm:col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex gap-1.5">
                    <select
                      value={attType}
                      onChange={(e) => setAttType(e.target.value as any)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                    >
                      <option value="link">Link</option>
                      <option value="documento">Doc</option>
                      <option value="arquivo">Arquivo</option>
                    </select>
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap"
                    >
                      Anexar
                    </button>
                  </div>
                </form>

                {(task.attachments || []).length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Nenhum anexo ou documento vinculado.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(task.attachments || []).map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between border border-slate-200 rounded-xl px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 truncate">{att.name}</p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {att.type.toUpperCase()} · por {att.addedBy}
                          </p>
                        </div>
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-600 hover:text-indigo-800 font-semibold shrink-0 ml-3"
                        >
                          Abrir
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeSection === 'historico' && (
              <div className="space-y-2">
                {(task.history || []).map((h) => (
                  <div
                    key={h.id}
                    className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">{h.actorName}</span>{' '}
                      <span className="text-slate-600">{h.action}</span>
                      {h.details && <p className="text-[11px] text-slate-500 mt-0.5">{h.details}</p>}
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                      {new Date(h.at).toLocaleString('pt-BR')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Metadata, departments, assignment, tags, deadlines, dependencies, per-person timer */}
          <div className="lg:col-span-4 p-5 space-y-5 bg-slate-50/40">
            {/* Assignment Mode */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>Modelo de Atribuição</span>
              </label>
              <select
                value={task.assignmentMode}
                onChange={(e) =>
                  onUpdateTask(task.id, {
                    assignmentMode: e.target.value as GuieTaskAssignmentMode,
                  })
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="individual">Individual (1 responsável)</option>
                <option value="multiplos">Múltiplos Responsáveis</option>
                <option value="time">Tarefa do Time — Geral</option>
              </select>

              {task.assignmentMode === 'time' && (
                <input
                  type="text"
                  defaultValue={task.workGroupName || ''}
                  onBlur={(e) =>
                    onUpdateTask(task.id, { workGroupName: e.target.value.trim() || undefined })
                  }
                  placeholder="Nome do time / grupo (ex: Time de Eventos)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              )}
            </div>

            {/* Project */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <FolderKanban className="w-3.5 h-3.5" />
                <span>Projeto</span>
              </label>
              <select
                value={task.projectId || ''}
                onChange={(e) => {
                  const proj = projects.find((p) => p.id === e.target.value);
                  onUpdateTask(task.id, {
                    projectId: proj?.id || undefined,
                    projectName: proj?.name || undefined,
                  });
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
              >
                <option value="">Sem projeto vinculado (avulsa)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.department})
                  </option>
                ))}
              </select>
            </div>

            {/* Departments (Multi-department without duplicating) */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Departamentos Envolvidos
              </label>
              <div className="flex flex-wrap gap-1.5">
                {departments.map((dept) => {
                  const target = normalizeTaskDepartment(dept);
                  const active = (task.departments || []).some(
                    (d) => normalizeTaskDepartment(d) === target
                  );
                  return (
                    <button
                      key={dept}
                      type="button"
                      onClick={() => toggleDepartment(dept)}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition ${
                        active
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {dept}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary Assignees */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Responsáveis Principais ({(task.primaryAssigneeIds || []).length})
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {activeColaboradores.map((col) => {
                  const active = (task.primaryAssigneeIds || []).includes(col.id);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => togglePrimaryAssignee(col)}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition ${
                        active
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {col.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Participants */}
            {task.assignmentMode !== 'individual' && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  Participantes ({(task.participantIds || []).length})
                </label>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {activeColaboradores.map((col) => {
                    const active = (task.participantIds || []).includes(col.id);
                    return (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => toggleParticipant(col)}
                        className={`px-2 py-0.5 rounded-lg border text-[11px] transition ${
                          active
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {col.name.split(' ')[0]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Schedule & Deadlines */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                <span>Planejamento de Datas & Horários</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="block text-[10px] text-slate-500 mb-0.5">Data Início</span>
                  <input
                    type="date"
                    value={task.startDate}
                    onChange={(e) => onUpdateTask(task.id, { startDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500 mb-0.5">Hora Início</span>
                  <input
                    type="time"
                    value={task.startTime || '09:00'}
                    onChange={(e) => onUpdateTask(task.id, { startTime: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500 mb-0.5">Prazo Final</span>
                  <input
                    type="date"
                    value={task.dueDate}
                    onChange={(e) => onUpdateTask(task.id, { dueDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500 mb-0.5">Hora Término</span>
                  <input
                    type="time"
                    value={task.endTime || '18:00'}
                    onChange={(e) => onUpdateTask(task.id, { endTime: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <span className="block text-[10px] text-slate-500 mb-0.5">
                  Tempo Estimado (minutos)
                </span>
                <input
                  type="number"
                  min={5}
                  value={task.estimatedMinutes}
                  onChange={(e) =>
                    onUpdateTask(task.id, {
                      estimatedMinutes: Math.max(5, Number(e.target.value) || 30),
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono"
                />
              </div>
            </div>

            {/* Tags */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5" />
                <span>Etiquetas (Tags)</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tg) => {
                  const active = (task.tagIds || []).includes(tg.id);
                  return (
                    <button
                      key={tg.id}
                      type="button"
                      onClick={() => toggleTag(tg.id)}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition ${
                        active
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: tg.color }}
                      />
                      <span>{tg.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dependencies */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5" />
                <span>Depende de (Bloqueadores)</span>
              </label>
              <div className="max-h-28 overflow-y-auto space-y-1 border border-slate-200 bg-white rounded-lg p-2">
                {allTasks.filter((other) => other.id !== task.id).length === 0 ? (
                  <p className="text-[11px] text-slate-400">Nenhuma outra tarefa disponível.</p>
                ) : (
                  allTasks
                    .filter((other) => other.id !== task.id)
                    .map((other) => {
                      const checked = (task.dependencies || []).includes(other.id);
                      return (
                        <label
                          key={other.id}
                          className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer hover:bg-slate-50 px-1 py-0.5 rounded"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDependency(other.id)}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          <span className="font-mono text-slate-400">{other.code}</span>
                          <span className="truncate">{other.title}</span>
                        </label>
                      );
                    })
                )}
              </div>
            </div>

            {/* Per-person time log breakdown */}
            <div className="space-y-2 border-t border-slate-200 pt-3">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Tempo por Pessoa</span>
                </span>
                <span className="font-mono tabular-nums text-slate-800">
                  Total {formatDurationCompact(totalTaskSeconds)}
                </span>
              </div>
              {perPersonLogs.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Nenhum tempo registrado ainda. Cada pessoa registra seu próprio cronômetro sem duplicidade.
                </p>
              ) : (
                <div className="space-y-1">
                  {perPersonLogs.map((entry) => (
                    <div
                      key={entry.userId}
                      className="flex items-center justify-between text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
                    >
                      <span className="font-medium text-slate-700 truncate">
                        {entry.userName}
                        {entry.isRunning && (
                          <span className="ml-1.5 text-[10px] font-semibold text-rose-600">
                            (ativo)
                          </span>
                        )}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {formatDurationCompact(entry.seconds)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
