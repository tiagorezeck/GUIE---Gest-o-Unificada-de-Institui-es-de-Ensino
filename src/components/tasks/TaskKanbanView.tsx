import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  MessageSquare,
  PanelLeftClose,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  GuieTask,
  GuieTaskFunnelColumn,
  GuieTaskProject,
  GuieTaskStatus,
  GuieTaskTag,
  UserProfile,
} from '../../types';
import {
  canCompleteMainTask,
  computeSubtaskProgress,
  computeTaskTotalSeconds,
  formatDurationCompact,
  isTaskOverdue,
  TASK_PRIORITY_META,
} from '../../utils/taskEngine';

interface TaskKanbanViewProps {
  tasks: GuieTask[];
  tags: GuieTaskTag[];
  projects: GuieTaskProject[];
  currentUser: UserProfile;
  funnelKey: string;
  funnelLabel: string;
  columns: GuieTaskFunnelColumn[];
  isCustomFunnel?: boolean;
  onSaveColumns: (columns: GuieTaskFunnelColumn[]) => void;
  onResetColumns: () => void;
  onDeleteColumnAndMigrate: (
    removeKey: string,
    moveToKey: string,
    nextColumns: GuieTaskFunnelColumn[]
  ) => void;
  onQuickCreateTask?: (title: string, status: GuieTaskStatus) => void;
  onSelectTask: (taskId: string) => void;
  onOpenTaskChat?: (taskId: string) => void;
  onMoveStatus: (
    taskId: string,
    status: GuieTaskStatus,
    opts?: { managerOverride?: boolean }
  ) => { ok: boolean; error?: string };
  onToggleTimer: (taskId: string) => void;
}

const PRESET_STAGE_COLORS = [
  '#64748b',
  '#4f46e5',
  '#0284c7',
  '#d97706',
  '#dc2626',
  '#16a34a',
  '#9333ea',
  '#0d9488',
];

function makeStageKey(label: string): string {
  const slug = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
  return `etapa_${slug || 'col'}_${Date.now().toString(36).slice(-4)}`;
}

export const TaskKanbanView: React.FC<TaskKanbanViewProps> = ({
  tasks,
  tags,
  projects,
  currentUser,
  funnelKey,
  funnelLabel,
  columns,
  isCustomFunnel = false,
  onSaveColumns,
  onResetColumns,
  onDeleteColumnAndMigrate,
  onQuickCreateTask,
  onSelectTask,
  onOpenTaskChat,
  onMoveStatus,
  onToggleTimer,
}) => {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<GuieTaskStatus | null>(null);
  const [overridePrompt, setOverridePrompt] = useState<{
    taskId: string;
    taskTitle: string;
    targetStatus: GuieTaskStatus;
    pendingCount: number;
  } | null>(null);

  // Per-funnel collapsed empty columns
  const [collapsedColsMap, setCollapsedColsMap] = useState<Record<string, string[]>>({});
  // Inline funnel editor card toggle
  const [showFunnelEditor, setShowFunnelEditor] = useState(false);
  // Inline stage rename on column header
  const [editingColKey, setEditingColKey] = useState<string | null>(null);
  const [editingColLabel, setEditingColLabel] = useState('');
  // Inline add new stage (inside editor card or right-edge dashed card)
  const [showAddStageCard, setShowAddStageCard] = useState(false);
  const [newStageName, setNewStageName] = useState('');
  const [newStageColor, setNewStageColor] = useState('#4f46e5');
  // Delete column migration confirmation
  const [deletePrompt, setDeletePrompt] = useState<{
    col: GuieTaskFunnelColumn;
    taskCount: number;
    moveToKey: string;
  } | null>(null);
  // Quick inline task creation inside a column
  const [quickTaskColKey, setQuickTaskColKey] = useState<string | null>(null);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');

  // Clear inline states when switching funnel
  useEffect(() => {
    setEditingColKey(null);
    setDeletePrompt(null);
    setShowAddStageCard(false);
    setQuickTaskColKey(null);
  }, [funnelKey]);

  const tagMap = new Map(tags.map((t) => [t.id, t]));
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const collapsedForFunnel = useMemo(
    () => new Set(collapsedColsMap[funnelKey] || []),
    [collapsedColsMap, funnelKey]
  );

  // Detect tasks whose status does not exist in current funnel columns (avoid hiding them)
  const knownKeys = useMemo(() => new Set(columns.map((c) => c.key)), [columns]);
  const unmatchedTasks = useMemo(
    () => tasks.filter((t) => !knownKeys.has(t.status)),
    [tasks, knownKeys]
  );

  const emptyColumnKeys = useMemo(
    () =>
      columns
        .filter((col) => tasks.every((t) => t.status !== col.key))
        .map((c) => c.key),
    [columns, tasks]
  );

  const allEmptyCollapsed =
    emptyColumnKeys.length > 0 &&
    emptyColumnKeys.every((k) => collapsedForFunnel.has(k));

  const setColumnCollapsed = (key: string, collapsed: boolean) => {
    setCollapsedColsMap((prev) => {
      const cur = new Set(prev[funnelKey] || []);
      if (collapsed) cur.add(key);
      else cur.delete(key);
      return { ...prev, [funnelKey]: Array.from(cur) };
    });
  };

  const toggleCollapseAllEmpty = () => {
    if (emptyColumnKeys.length === 0) return;
    setCollapsedColsMap((prev) => {
      const cur = new Set(prev[funnelKey] || []);
      if (allEmptyCollapsed) {
        emptyColumnKeys.forEach((k) => cur.delete(k));
      } else {
        emptyColumnKeys.forEach((k) => cur.add(k));
      }
      return { ...prev, [funnelKey]: Array.from(cur) };
    });
  };

  const isDoneColumn = (statusKey: GuieTaskStatus) => {
    if (statusKey === 'concluida') return true;
    return Boolean(columns.find((c) => c.key === statusKey)?.isDoneStage);
  };

  const tryMove = (task: GuieTask, targetStatus: GuieTaskStatus) => {
    if (task.status === targetStatus) return;
    if (isDoneColumn(targetStatus)) {
      const check = canCompleteMainTask(task, currentUser.role);
      if (!check.allowedWithoutOverride) {
        if (check.canManagerOverride) {
          setOverridePrompt({
            taskId: task.id,
            taskTitle: task.title,
            targetStatus,
            pendingCount: check.pendingRequiredCount,
          });
          return;
        }
        toast.error(
          `Existem ${check.pendingRequiredCount} subtarefa(s) obrigatória(s) em aberto. Conclua-as antes de finalizar "${task.title}".`
        );
        return;
      }
    }
    const res = onMoveStatus(task.id, targetStatus);
    if (!res.ok && res.error) toast.error(res.error);
    // Auto-expand column if a task was dropped into a collapsed rail
    if (collapsedForFunnel.has(targetStatus)) {
      setColumnCollapsed(targetStatus, false);
    }
  };

  // Funnel column CRUD
  const handleAddStage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = newStageName.trim();
    if (!clean) return;
    const nextCol: GuieTaskFunnelColumn = {
      key: makeStageKey(clean),
      label: clean,
      dotColor: newStageColor,
      isDoneStage: false,
    };
    onSaveColumns([...columns, nextCol]);
    setNewStageName('');
    setShowAddStageCard(false);
    toast.success(`Etapa "${clean}" adicionada ao funil ${funnelLabel}.`);
  };

  const handleRenameColumn = (key: string, label: string) => {
    const clean = label.trim();
    if (!clean) {
      setEditingColKey(null);
      return;
    }
    const next = columns.map((c) => (c.key === key ? { ...c, label: clean } : c));
    onSaveColumns(next);
    setEditingColKey(null);
  };

  const handleChangeColColor = (key: string, dotColor: string) => {
    onSaveColumns(columns.map((c) => (c.key === key ? { ...c, dotColor } : c)));
  };

  const handleMoveColOrder = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= columns.length) return;
    const next = [...columns];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onSaveColumns(next);
  };

  const requestDeleteColumn = (col: GuieTaskFunnelColumn) => {
    if (columns.length <= 1) {
      toast.warning('O funil precisa ter pelo menos uma etapa.');
      return;
    }
    const colTasks = tasks.filter((t) => t.status === col.key);
    if (colTasks.length === 0) {
      onSaveColumns(columns.filter((c) => c.key !== col.key));
      toast.success(`Etapa "${col.label}" removida.`);
      return;
    }
    const fallback = columns.find((c) => c.key !== col.key);
    if (!fallback) return;
    setDeletePrompt({
      col,
      taskCount: colTasks.length,
      moveToKey: fallback.key,
    });
  };

  const confirmDeleteColumn = () => {
    if (!deletePrompt) return;
    const nextCols = columns.filter((c) => c.key !== deletePrompt.col.key);
    if (nextCols.length === 0) return;
    onDeleteColumnAndMigrate(deletePrompt.col.key, deletePrompt.moveToKey, nextCols);
    toast.success(
      `Etapa "${deletePrompt.col.label}" excluída e tarefas movidas com segurança.`
    );
    setDeletePrompt(null);
  };

  const handleQuickCreateSubmit = (statusKey: GuieTaskStatus) => {
    const clean = quickTaskTitle.trim();
    if (!clean || !onQuickCreateTask) return;
    onQuickCreateTask(clean, statusKey);
    setQuickTaskTitle('');
    setQuickTaskColKey(null);
  };

  const renderTaskCard = (task: GuieTask) => {
    const progress = computeSubtaskProgress(task);
    const overdue = isTaskOverdue(task);
    const isRunning = Boolean(task.activeTimers?.[currentUser.id]);
    const totalSecs = computeTaskTotalSeconds(task);
    const prio = TASK_PRIORITY_META[task.priority];
    const proj = task.projectId ? projectMap.get(task.projectId) : undefined;
    const taskTags = (task.tagIds || [])
      .map((id) => tagMap.get(id))
      .filter(Boolean) as GuieTaskTag[];

    return (
      <div
        key={task.id}
        draggable
        onDragStart={(e) => {
          setDraggingId(task.id);
          e.dataTransfer.setData('text/plain', task.id);
        }}
        onDragEnd={() => {
          setDraggingId(null);
          setDragOverCol(null);
        }}
        onClick={() => onSelectTask(task.id)}
        className={`bg-white border rounded-xl p-2.5 cursor-pointer transition hover:border-slate-300 space-y-1.5 ${
          draggingId === task.id
            ? 'opacity-60 border-indigo-400'
            : overdue
            ? 'border-rose-200'
            : 'border-slate-200'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-mono font-bold text-slate-400">
              {task.code || 'TSK'}
            </span>
            <span className="text-slate-300">·</span>
            <span className={`font-semibold ${prio.textColor}`}>{prio.label}</span>
          </div>

          {overdue && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 shrink-0">
              <AlertTriangle className="w-3 h-3" />
              <span>Atrasada</span>
            </span>
          )}
        </div>

        <h4 className="text-xs font-bold text-slate-900 leading-snug line-clamp-2">
          {task.title}
        </h4>

        <div className="text-[10.5px] text-slate-500 truncate">
          {(task.departments || []).join(', ')}
          {proj ? ` · ${proj.name}` : ''}
        </div>

        {taskTags.length > 0 && (
          <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-slate-600">
            {taskTags.slice(0, 3).map((tg) => (
              <span key={tg.id} className="inline-flex items-center gap-1">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: tg.color }}
                />
                <span>{tg.name}</span>
              </span>
            ))}
            {taskTags.length > 3 && (
              <span className="text-slate-400 font-mono">+{taskTags.length - 3}</span>
            )}
          </div>
        )}

        {progress.total > 0 && (
          <div className="space-y-0.5 pt-0.5">
            <div className="flex items-center justify-between text-[10px] text-slate-600 font-mono tabular-nums">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-slate-400" />
                <span>
                  {progress.completed}/{progress.total}
                </span>
              </span>
              <span>{progress.effectivePercent}%</span>
            </div>
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600"
                style={{ width: `${Math.min(100, progress.effectivePercent)}%` }}
              />
            </div>
          </div>
        )}

        <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1 min-w-0 text-slate-600">
            <Users className="w-3 h-3 text-slate-400 shrink-0" />
            <span className="truncate">
              {task.assignmentMode === 'time' && task.workGroupName
                ? task.workGroupName
                : task.primaryAssigneeNames?.length
                ? task.primaryAssigneeNames.map((n) => n.split(' ')[0]).join(', ')
                : 'Sem resp.'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`inline-flex items-center gap-1 font-mono tabular-nums text-[10.5px] ${
                overdue ? 'text-rose-700 font-semibold' : 'text-slate-500'
              }`}
            >
              <Calendar className="w-3 h-3" />
              <span>{task.dueDate.slice(5).split('-').reverse().join('/')}</span>
            </span>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (onOpenTaskChat) {
                  onOpenTaskChat(task.id);
                } else {
                  onSelectTask(task.id);
                }
              }}
              className={`px-1.5 py-0.5 rounded-md border transition inline-flex items-center gap-1 font-mono tabular-nums ${
                (task.comments || []).length > 0
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                  : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-indigo-700 hover:border-indigo-200'
              }`}
              title="Abrir chat da tarefa (marque pessoas com @ e tarefas com #)"
            >
              <MessageSquare className="w-3 h-3" />
              <span className="text-[10px] font-semibold">
                {(task.comments || []).length}
              </span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleTimer(task.id);
              }}
              className={`p-1 rounded-md border transition ${
                isRunning
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-900'
              }`}
              title={
                isRunning
                  ? 'Pausar meu cronômetro'
                  : `Iniciar cronômetro (${formatDurationCompact(totalSecs)} acum.)`
              }
            >
              {isRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            </button>
          </div>
        </div>

        <div onClick={(e) => e.stopPropagation()}>
          <select
            aria-label={`Mover ${task.title}`}
            value={task.status}
            onChange={(e) => tryMove(task, e.target.value as GuieTaskStatus)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-0.5 text-[10.5px] text-slate-600 focus:outline-none focus:border-indigo-400"
          >
            {!knownKeys.has(task.status) && (
              <option value={task.status}>Etapa atual ({task.status})</option>
            )}
            {columns.map((opt) => (
              <option key={opt.key} value={opt.key}>
                Etapa: {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2">
      {/* Compact Funnel Controls Bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span className="font-semibold text-slate-800">Funil: {funnelLabel}</span>
          <span className="text-[11px] font-mono tabular-nums text-slate-400">
            {columns.length} etapa(s)
          </span>
          {isCustomFunnel && (
            <span className="text-[10.5px] font-semibold text-indigo-600">
              · personalizado
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {emptyColumnKeys.length > 0 && (
            <button
              type="button"
              onClick={toggleCollapseAllEmpty}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5 transition"
              title="Recolher ou expandir todas as etapas sem tarefas"
            >
              {allEmptyCollapsed ? (
                <>
                  <ChevronRight className="w-3.5 h-3.5" />
                  <span>Expandir vazios ({emptyColumnKeys.length})</span>
                </>
              ) : (
                <>
                  <PanelLeftClose className="w-3.5 h-3.5" />
                  <span>Recolher vazios ({emptyColumnKeys.length})</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowFunnelEditor((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition ${
              showFunnelEditor
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300 hover:text-indigo-700'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>{showFunnelEditor ? 'Fechar edição' : 'Editar funil'}</span>
          </button>
        </div>
      </div>

      {/* Inline Funnel Editor Card directly on screen */}
      {showFunnelEditor && (
        <div className="shrink-0 max-h-[38vh] overflow-y-auto bg-white border border-indigo-200 rounded-2xl p-3 space-y-2.5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-900">
              Editar etapas do funil: <span className="text-indigo-700">{funnelLabel}</span>
            </div>
            <div className="flex items-center gap-2">
              {isCustomFunnel && (
                <button
                  type="button"
                  onClick={() => {
                    onResetColumns();
                    toast.success(`Funil ${funnelLabel} restaurado para o padrão.`);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restaurar padrão</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowFunnelEditor(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
                title="Fechar editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {columns.map((col, idx) => {
              const count = tasks.filter((t) => t.status === col.key).length;
              return (
                <div
                  key={col.key}
                  className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5"
                >
                  <input
                    type="color"
                    value={col.dotColor}
                    onChange={(e) => handleChangeColColor(col.key, e.target.value)}
                    className="w-6 h-6 rounded border border-slate-200 p-0.5 cursor-pointer shrink-0 bg-white"
                    title="Cor da etapa"
                  />
                  <input
                    type="text"
                    value={col.label}
                    onChange={(e) =>
                      onSaveColumns(
                        columns.map((c) =>
                          c.key === col.key ? { ...c, label: e.target.value } : c
                        )
                      )
                    }
                    className="flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                    aria-label={`Nome da etapa ${col.label}`}
                  />
                  <span className="text-[10.5px] font-mono tabular-nums text-slate-400 px-1 shrink-0">
                    {count}
                  </span>
                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveColOrder(idx, -1)}
                      className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-25"
                      title="Mover para a esquerda"
                    >
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === columns.length - 1}
                      onClick={() => handleMoveColOrder(idx, 1)}
                      className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-25"
                      title="Mover para a direita"
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={columns.length <= 1}
                      onClick={() => requestDeleteColumn(col)}
                      className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-25"
                      title="Excluir etapa"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleAddStage}
            className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-slate-100"
          >
            <input
              type="color"
              value={newStageColor}
              onChange={(e) => setNewStageColor(e.target.value)}
              className="w-8 h-8 rounded-lg border border-slate-200 p-0.5 cursor-pointer bg-white"
              title="Cor da nova etapa"
            />
            <div className="flex items-center gap-1">
              {PRESET_STAGE_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewStageColor(hex)}
                  className={`w-4 h-4 rounded-full border ${
                    newStageColor === hex ? 'border-slate-900 scale-110' : 'border-white'
                  }`}
                  style={{ backgroundColor: hex }}
                  title={`Usar cor ${hex}`}
                />
              ))}
            </div>
            <input
              type="text"
              value={newStageName}
              onChange={(e) => setNewStageName(e.target.value)}
              placeholder="Nome da nova etapa (ex: Aprovação, Triagem)..."
              className="flex-1 min-w-[200px] rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={!newStageName.trim()}
              className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar etapa</span>
            </button>
          </form>
        </div>
      )}

      {/* Delete non-empty column migration confirmation */}
      {deletePrompt && (
        <div className="shrink-0 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-rose-950">
            <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              A etapa <strong>{deletePrompt.col.label}</strong> tem{' '}
              <strong>{deletePrompt.taskCount}</strong> tarefa(s). Mover para:
            </span>
            <select
              value={deletePrompt.moveToKey}
              onChange={(e) =>
                setDeletePrompt((p) => (p ? { ...p, moveToKey: e.target.value } : null))
              }
              className="rounded-lg border border-rose-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
            >
              {columns
                .filter((c) => c.key !== deletePrompt.col.key)
                .map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={confirmDeleteColumn}
              className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
            >
              Mover e excluir
            </button>
            <button
              type="button"
              onClick={() => setDeletePrompt(null)}
              className="px-3 py-1 rounded-lg bg-white border border-rose-200 text-slate-700 text-xs font-semibold"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Manager override confirmation */}
      {overridePrompt && (
        <div className="shrink-0 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-amber-950">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>{overridePrompt.taskTitle}</strong> ainda possui{' '}
              <strong>{overridePrompt.pendingCount}</strong> subtarefa(s) obrigatória(s) em
              aberto. Autorizar conclusão mesmo assim?
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onMoveStatus(overridePrompt.taskId, overridePrompt.targetStatus, {
                  managerOverride: true,
                });
                setOverridePrompt(null);
                toast.success('Tarefa concluída com autorização gerencial.');
              }}
              className="px-3 py-1 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700"
            >
              Autorizar e Concluir
            </button>
            <button
              type="button"
              onClick={() => setOverridePrompt(null)}
              className="px-3 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-semibold"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Full-height Kanban Board with horizontal scrollbar pinned to bottom edge */}
      <div className="flex-1 min-h-0 flex items-stretch gap-2.5 overflow-x-auto pb-1.5">
        {columns.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.key);
          const isOver = dragOverCol === col.key;
          const isEmpty = colTasks.length === 0;
          const isCollapsed = isEmpty && collapsedForFunnel.has(col.key);

          if (isCollapsed) {
            return (
              <button
                key={col.key}
                type="button"
                onClick={() => setColumnCollapsed(col.key, false)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(col.key);
                }}
                onDragLeave={() => setDragOverCol((cur) => (cur === col.key ? null : cur))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverCol(null);
                  const id = e.dataTransfer.getData('text/plain') || draggingId;
                  setDraggingId(null);
                  if (!id) return;
                  const task = tasks.find((t) => t.id === id);
                  if (task) tryMove(task, col.key);
                }}
                title={`Expandir "${col.label}" (vazia)`}
                className={`w-11 shrink-0 min-h-[300px] lg:min-h-0 h-full rounded-2xl border flex flex-col items-center py-3 gap-3 transition ${
                  isOver
                    ? 'bg-indigo-50 border-indigo-400 text-indigo-700'
                    : 'bg-slate-100/80 border-slate-200 hover:bg-slate-200/70 text-slate-600'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: col.dotColor }}
                />
                <span className="text-[10px] font-mono tabular-nums font-bold text-slate-500">
                  0
                </span>
                <span className="text-[11px] font-bold tracking-wide [writing-mode:vertical-rl] rotate-180 whitespace-nowrap">
                  {col.label}
                </span>
              </button>
            );
          }

          return (
            <div
              key={col.key}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol(col.key);
              }}
              onDragLeave={() => setDragOverCol((cur) => (cur === col.key ? null : cur))}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverCol(null);
                const id = e.dataTransfer.getData('text/plain') || draggingId;
                setDraggingId(null);
                if (!id) return;
                const task = tasks.find((t) => t.id === id);
                if (task) tryMove(task, col.key);
              }}
              className={`flex-1 min-w-[260px] rounded-2xl border transition-colors min-h-[300px] lg:min-h-0 h-full flex flex-col overflow-hidden ${
                isOver
                  ? 'bg-indigo-50/70 border-indigo-300'
                  : 'bg-slate-100/80 border-slate-200'
              }`}
            >
              {/* Column header with inline rename, collapse-when-empty, and delete */}
              <div className="shrink-0 px-3 py-2 border-b border-slate-200/80 flex items-center justify-between gap-1.5 group">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: col.dotColor }}
                  />
                  {editingColKey === col.key ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleRenameColumn(col.key, editingColLabel);
                      }}
                      className="flex items-center gap-1 flex-1 min-w-0"
                    >
                      <input
                        autoFocus
                        type="text"
                        value={editingColLabel}
                        onChange={(e) => setEditingColLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setEditingColKey(null);
                        }}
                        onBlur={() => handleRenameColumn(col.key, editingColLabel)}
                        className="flex-1 min-w-0 rounded-md border border-indigo-400 bg-white px-1.5 py-0.5 text-xs font-bold text-slate-900 focus:outline-none"
                      />
                      <button
                        type="submit"
                        onMouseDown={(e) => e.preventDefault()}
                        className="p-0.5 text-indigo-600 hover:text-indigo-800 shrink-0"
                        title="Salvar nome"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  ) : (
                    <span
                      onDoubleClick={() => {
                        setEditingColKey(col.key);
                        setEditingColLabel(col.label);
                      }}
                      title="Duplo clique para renomear"
                      className="text-xs font-bold text-slate-800 truncate cursor-text"
                    >
                      {col.label}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {editingColKey !== col.key && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingColKey(col.key);
                          setEditingColLabel(col.label);
                        }}
                        className="p-1 rounded-md text-slate-400 hover:text-indigo-700 hover:bg-white transition opacity-70 group-hover:opacity-100"
                        title="Renomear etapa"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      {isEmpty && (
                        <button
                          type="button"
                          onClick={() => setColumnCollapsed(col.key, true)}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-white transition"
                          title="Recolher etapa vazia"
                        >
                          <PanelLeftClose className="w-3 h-3" />
                        </button>
                      )}
                      {columns.length > 1 && (
                        <button
                          type="button"
                          onClick={() => requestDeleteColumn(col)}
                          className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-white transition opacity-70 group-hover:opacity-100"
                          title="Excluir etapa"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </>
                  )}
                  <span className="text-[11px] font-mono tabular-nums font-bold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded-md">
                    {colTasks.length}
                  </span>
                </div>
              </div>

              {/* Cards (scroll vertically inside column while keeping horizontal scrollbar at bottom) */}
              <div className="p-2 space-y-2 flex-1 min-h-0 overflow-y-auto subtle-scrollbar">
                {colTasks.length === 0 ? (
                  <div className="py-8 text-center text-[11px] text-slate-400">
                    Arraste tarefas aqui
                  </div>
                ) : (
                  colTasks.map(renderTaskCard)
                )}
              </div>

              {/* Inline quick task add */}
              {onQuickCreateTask && (
                <div className="shrink-0 px-2 pb-2 pt-1">
                  {quickTaskColKey === col.key ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleQuickCreateSubmit(col.key);
                      }}
                      className="space-y-1.5 bg-white border border-indigo-200 rounded-xl p-2"
                    >
                      <input
                        autoFocus
                        type="text"
                        value={quickTaskTitle}
                        onChange={(e) => setQuickTaskTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setQuickTaskColKey(null);
                            setQuickTaskTitle('');
                          }
                        }}
                        placeholder="Título da nova tarefa..."
                        className="w-full text-xs px-2 py-1 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-500"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setQuickTaskColKey(null);
                            setQuickTaskTitle('');
                          }}
                          className="px-2 py-0.5 text-[11px] text-slate-500 hover:text-slate-800"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={!quickTaskTitle.trim()}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 disabled:opacity-40 text-white text-[11px] font-semibold"
                        >
                          Adicionar
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickTaskColKey(col.key);
                        setQuickTaskTitle('');
                      }}
                      className="w-full py-1.5 rounded-xl text-[11px] font-semibold text-slate-500 hover:text-slate-900 hover:bg-white/80 inline-flex items-center justify-center gap-1 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Nova tarefa</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Fallback column if tasks exist in a custom status from another funnel */}
        {unmatchedTasks.length > 0 && (
          <div className="flex-1 min-w-[260px] rounded-2xl border border-dashed border-amber-300 bg-amber-50/40 min-h-[300px] lg:min-h-0 h-full flex flex-col overflow-hidden">
            <div className="shrink-0 px-3 py-2 border-b border-amber-200 flex items-center justify-between">
              <span className="text-xs font-bold text-amber-900 truncate">
                Outras etapas
              </span>
              <span className="text-[11px] font-mono tabular-nums font-bold text-amber-800 bg-white border border-amber-200 px-1.5 py-0.5 rounded-md">
                {unmatchedTasks.length}
              </span>
            </div>
            <div className="p-2 space-y-2 flex-1 min-h-0 overflow-y-auto subtle-scrollbar">{unmatchedTasks.map(renderTaskCard)}</div>
          </div>
        )}

        {/* Right-edge inline "+ Nova etapa" card */}
        <div className="w-56 shrink-0 self-start">
          {showAddStageCard ? (
            <form
              onSubmit={handleAddStage}
              className="bg-white border border-indigo-200 rounded-2xl p-3 space-y-2.5"
            >
              <div className="text-xs font-bold text-slate-800">Nova etapa no funil</div>
              <input
                autoFocus
                type="text"
                value={newStageName}
                onChange={(e) => setNewStageName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setShowAddStageCard(false);
                }}
                placeholder="Ex: Aguardando Cliente"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
              />
              <div className="flex items-center gap-1.5 flex-wrap">
                {PRESET_STAGE_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setNewStageColor(hex)}
                    className={`w-4 h-4 rounded-full border ${
                      newStageColor === hex ? 'border-slate-900 scale-110' : 'border-white'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAddStageCard(false)}
                  className="px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!newStageName.trim()}
                  className="px-3 py-1 rounded-lg bg-slate-900 disabled:opacity-40 text-white text-[11px] font-semibold"
                >
                  Criar etapa
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setNewStageName('');
                setShowAddStageCard(true);
              }}
              className="w-full min-h-[84px] rounded-2xl border border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/40 text-slate-500 hover:text-indigo-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Nova etapa</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
