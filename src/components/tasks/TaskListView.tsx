import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  Columns3,
  Pause,
  Play,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Colaborador,
  GuieTask,
  GuieTaskPriority,
  GuieTaskProject,
  GuieTaskStatus,
  GuieTaskTag,
  UserProfile,
} from '../../types';
import {
  computeSubtaskProgress,
  computeTaskTotalSeconds,
  flattenSubtasks,
  formatDurationCompact,
  isSubtaskOverdue,
  isTaskOverdue,
  TASK_PRIORITY_META,
  TASK_STATUS_COLUMNS,
} from '../../utils/taskEngine';

type SortField = 'dueDate' | 'priority' | 'assignee' | 'status' | 'progress' | 'title';
type ColumnKey =
  | 'departamento'
  | 'projeto'
  | 'responsaveis'
  | 'tags'
  | 'prioridade'
  | 'prazo'
  | 'tempo'
  | 'progresso'
  | 'situacao';

const ALL_COLUMNS: Array<{ key: ColumnKey; label: string }> = [
  { key: 'departamento', label: 'Departamento' },
  { key: 'projeto', label: 'Projeto' },
  { key: 'responsaveis', label: 'Responsáveis' },
  { key: 'tags', label: 'Tags' },
  { key: 'prioridade', label: 'Prioridade' },
  { key: 'prazo', label: 'Prazo' },
  { key: 'tempo', label: 'Tempo' },
  { key: 'progresso', label: 'Subtarefas' },
  { key: 'situacao', label: 'Situação' },
];

interface TaskListViewProps {
  tasks: GuieTask[];
  tags: GuieTaskTag[];
  projects: GuieTaskProject[];
  departments: string[];
  colaboradores: Colaborador[];
  currentUser: UserProfile;
  onSelectTask: (taskId: string) => void;
  onUpdateTask: (
    id: string,
    updates: Partial<GuieTask>,
    opts?: { managerOverride?: boolean }
  ) => { ok: boolean; error?: string };
  onBatchUpdate: (
    ids: string[],
    patch: {
      status?: GuieTaskStatus;
      priority?: GuieTaskPriority;
      addDepartment?: string;
      addTagId?: string;
      assignUser?: { id: string; name: string };
    }
  ) => { updated: number; skippedForSubtasks: number };
  onToggleSubtaskComplete: (taskId: string, subId: string, nextCompleted: boolean) => void;
  onToggleTimer: (taskId: string, subId?: string) => void;
}

export const TaskListView: React.FC<TaskListViewProps> = ({
  tasks,
  tags,
  projects,
  departments,
  colaboradores,
  currentUser,
  onSelectTask,
  onUpdateTask,
  onBatchUpdate,
  onToggleSubtaskComplete,
  onToggleTimer,
}) => {
  const [sortBy, setSortBy] = useState<SortField>('dueDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>({});
  const [showColMenu, setShowColMenu] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Record<ColumnKey, boolean>>({
    departamento: true,
    projeto: true,
    responsaveis: true,
    tags: true,
    prioridade: true,
    prazo: true,
    tempo: true,
    progresso: true,
    situacao: true,
  });

  // Batch edit controls
  const [batchStatus, setBatchStatus] = useState<string>('');
  const [batchPriority, setBatchPriority] = useState<string>('');
  const [batchDept, setBatchDept] = useState<string>('');
  const [batchTag, setBatchTag] = useState<string>('');
  const [batchAssignee, setBatchAssignee] = useState<string>('');

  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const sortedTasks = useMemo(() => {
    const arr = [...tasks];
    arr.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'dueDate') {
        cmp = (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
      } else if (sortBy === 'priority') {
        cmp = TASK_PRIORITY_META[a.priority].rank - TASK_PRIORITY_META[b.priority].rank;
      } else if (sortBy === 'assignee') {
        cmp = (a.primaryAssigneeNames?.[0] || 'zzz').localeCompare(
          b.primaryAssigneeNames?.[0] || 'zzz',
          'pt-BR'
        );
      } else if (sortBy === 'status') {
        cmp = a.status.localeCompare(b.status);
      } else if (sortBy === 'progress') {
        cmp =
          computeSubtaskProgress(a).effectivePercent -
          computeSubtaskProgress(b).effectivePercent;
      } else {
        cmp = a.title.localeCompare(b.title, 'pt-BR');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [tasks, sortBy, sortDir]);

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'priority' ? 'desc' : 'asc');
    }
  };

  const allSelected = sortedTasks.length > 0 && selectedIds.length === sortedTasks.length;

  const applyBatchChanges = () => {
    if (selectedIds.length === 0) return;
    const assignCol = batchAssignee
      ? colaboradores.find((c) => c.id === batchAssignee)
      : undefined;

    const res = onBatchUpdate(selectedIds, {
      status: batchStatus ? (batchStatus as GuieTaskStatus) : undefined,
      priority: batchPriority ? (batchPriority as GuieTaskPriority) : undefined,
      addDepartment: batchDept || undefined,
      addTagId: batchTag || undefined,
      assignUser: assignCol ? { id: assignCol.id, name: assignCol.name } : undefined,
    });

    if (res.skippedForSubtasks > 0) {
      toast.warning(
        `${res.updated} tarefa(s) atualizada(s). ${res.skippedForSubtasks} não concluída(s) por subtarefas obrigatórias pendentes.`
      );
    } else {
      toast.success(`${res.updated} tarefa(s) atualizada(s) em lote.`);
    }
    setBatchStatus('');
    setBatchPriority('');
    setBatchDept('');
    setBatchTag('');
    setBatchAssignee('');
    setSelectedIds([]);
  };

  return (
    <div className="space-y-3">
      {/* Toolbar: Column Config + Batch Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-slate-500 font-mono tabular-nums">
          {sortedTasks.length} tarefa(s) listada(s)
          {selectedIds.length > 0 ? ` · ${selectedIds.length} selecionada(s)` : ''}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowColMenu((v) => !v)}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Columns3 className="w-3.5 h-3.5" />
            <span>Personalizar Colunas</span>
          </button>

          {showColMenu && (
            <div className="absolute right-0 mt-1.5 z-30 w-52 bg-white border border-slate-200 rounded-xl shadow-lg p-2 space-y-1">
              {ALL_COLUMNS.map((col) => (
                <label
                  key={col.key}
                  className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-50 text-xs text-slate-700 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={visibleCols[col.key]}
                    onChange={() =>
                      setVisibleCols((prev) => ({ ...prev, [col.key]: !prev[col.key] }))
                    }
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>{col.label}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Multi-select batch edit toolbar */}
      {selectedIds.length > 0 && (
        <div className="bg-slate-900 text-white rounded-xl p-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold mr-1 font-mono tabular-nums">
            Lote ({selectedIds.length}):
          </span>

          <select
            value={batchStatus}
            onChange={(e) => setBatchStatus(e.target.value)}
            className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-xs"
          >
            <option value="">Status...</option>
            {TASK_STATUS_COLUMNS.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={batchPriority}
            onChange={(e) => setBatchPriority(e.target.value)}
            className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-xs"
          >
            <option value="">Prioridade...</option>
            <option value="urgente">Urgente</option>
            <option value="alta">Alta</option>
            <option value="media">Média</option>
            <option value="baixa">Baixa</option>
          </select>

          <select
            value={batchDept}
            onChange={(e) => setBatchDept(e.target.value)}
            className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-xs"
          >
            <option value="">+ Departamento...</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={batchTag}
            onChange={(e) => setBatchTag(e.target.value)}
            className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-xs"
          >
            <option value="">+ Tag...</option>
            {tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <select
            value={batchAssignee}
            onChange={(e) => setBatchAssignee(e.target.value)}
            className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-xs"
          >
            <option value="">+ Responsável...</option>
            {colaboradores
              .filter((c) => c.status !== 'Desligado')
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>

          <button
            type="button"
            onClick={applyBatchChanges}
            className="px-3 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold whitespace-nowrap"
          >
            Aplicar em Lote
          </button>

          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="px-2 py-1 text-xs text-slate-300 hover:text-white ml-auto"
          >
            Limpar seleção
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pl-3 pr-2 w-8">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) =>
                      setSelectedIds(
                        e.target.checked ? sortedTasks.map((t) => t.id) : []
                      )
                    }
                    className="rounded border-slate-300 text-indigo-600"
                    aria-label="Selecionar todas as tarefas"
                  />
                </th>
                <th className="py-2.5 px-2">
                  <button
                    type="button"
                    onClick={() => toggleSort('title')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    <span>Tarefa</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                {visibleCols.departamento && <th className="py-2.5 px-2">Departamento</th>}
                {visibleCols.projeto && <th className="py-2.5 px-2">Projeto</th>}
                {visibleCols.responsaveis && (
                  <th className="py-2.5 px-2">
                    <button
                      type="button"
                      onClick={() => toggleSort('assignee')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      <span>Responsáveis</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                {visibleCols.tags && <th className="py-2.5 px-2">Tags</th>}
                {visibleCols.prioridade && (
                  <th className="py-2.5 px-2">
                    <button
                      type="button"
                      onClick={() => toggleSort('priority')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      <span>Prioridade</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                {visibleCols.prazo && (
                  <th className="py-2.5 px-2">
                    <button
                      type="button"
                      onClick={() => toggleSort('dueDate')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      <span>Prazo</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                {visibleCols.tempo && <th className="py-2.5 px-2">Tempo</th>}
                {visibleCols.progresso && (
                  <th className="py-2.5 px-2">
                    <button
                      type="button"
                      onClick={() => toggleSort('progress')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      <span>Subtarefas</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                {visibleCols.situacao && (
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('status')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      <span>Situação</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {sortedTasks.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-400">
                    Nenhuma tarefa encontrada com os filtros atuais.
                  </td>
                </tr>
              ) : (
                sortedTasks.map((task) => {
                  const flatSubs = flattenSubtasks(task.subtasks || []);
                  const hasSubs = flatSubs.length > 0;
                  const isExpanded = Boolean(expandedTaskIds[task.id]);
                  const isSelected = selectedIds.includes(task.id);
                  const progress = computeSubtaskProgress(task);
                  const overdue = isTaskOverdue(task);
                  const prio = TASK_PRIORITY_META[task.priority];
                  const proj = task.projectId ? projectMap.get(task.projectId) : undefined;
                  const taskTags = (task.tagIds || [])
                    .map((id) => tagMap.get(id))
                    .filter(Boolean) as GuieTaskTag[];
                  const isRunning = Boolean(task.activeTimers?.[currentUser.id]);
                  const totalSecs = computeTaskTotalSeconds(task);

                  return (
                    <React.Fragment key={task.id}>
                      <tr className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 pl-3 pr-2 align-middle">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, task.id]
                                  : prev.filter((id) => id !== task.id)
                              )
                            }
                            className="rounded border-slate-300 text-indigo-600"
                          />
                        </td>

                        <td className="py-2.5 px-2 align-middle max-w-[300px]">
                          <div className="flex items-center gap-1.5">
                            {hasSubs ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedTaskIds((p) => ({
                                    ...p,
                                    [task.id]: !isExpanded,
                                  }))
                                }
                                className="p-0.5 rounded text-slate-400 hover:text-slate-800 shrink-0"
                                title="Expandir subtarefas"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-4 h-4" />
                                ) : (
                                  <ChevronRight className="w-4 h-4" />
                                )}
                              </button>
                            ) : (
                              <span className="w-5 shrink-0" />
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectTask(task.id)}
                              className="text-left min-w-0 group"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[10.5px] text-slate-400 shrink-0">
                                  {task.code}
                                </span>
                                <span className="font-semibold text-slate-900 group-hover:text-indigo-700 truncate">
                                  {task.title}
                                </span>
                              </div>
                            </button>
                          </div>
                        </td>

                        {visibleCols.departamento && (
                          <td className="py-2.5 px-2 align-middle text-slate-600 whitespace-nowrap">
                            {(task.departments || []).join(', ')}
                          </td>
                        )}

                        {visibleCols.projeto && (
                          <td className="py-2.5 px-2 align-middle text-slate-600 max-w-[160px] truncate">
                            {proj?.name || task.projectName || '—'}
                          </td>
                        )}

                        {visibleCols.responsaveis && (
                          <td className="py-2.5 px-2 align-middle text-slate-700 max-w-[190px] truncate">
                            {task.assignmentMode === 'time' && task.workGroupName
                              ? `${task.workGroupName} (${task.primaryAssigneeNames?.length || 0})`
                              : task.primaryAssigneeNames?.length
                              ? task.primaryAssigneeNames.join(', ')
                              : 'Sem responsável'}
                          </td>
                        )}

                        {visibleCols.tags && (
                          <td className="py-2.5 px-2 align-middle">
                            <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
                              {taskTags.slice(0, 2).map((tg) => (
                                <span key={tg.id} className="inline-flex items-center gap-1 whitespace-nowrap">
                                  <span
                                    className="w-1.5 h-1.5 rounded-full"
                                    style={{ backgroundColor: tg.color }}
                                  />
                                  <span>{tg.name}</span>
                                </span>
                              ))}
                              {taskTags.length > 2 && (
                                <span className="text-slate-400 font-mono">
                                  +{taskTags.length - 2}
                                </span>
                              )}
                            </div>
                          </td>
                        )}

                        {visibleCols.prioridade && (
                          <td className="py-2.5 px-2 align-middle whitespace-nowrap">
                            <span className={`font-semibold ${prio.textColor}`}>
                              {prio.label}
                            </span>
                          </td>
                        )}

                        {visibleCols.prazo && (
                          <td className="py-2.5 px-2 align-middle whitespace-nowrap font-mono tabular-nums">
                            <span
                              className={`inline-flex items-center gap-1 ${
                                overdue ? 'text-rose-700 font-bold' : 'text-slate-600'
                              }`}
                            >
                              {overdue && <AlertTriangle className="w-3 h-3" />}
                              <span>{task.dueDate}</span>
                            </span>
                          </td>
                        )}

                        {visibleCols.tempo && (
                          <td className="py-2.5 px-2 align-middle whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onToggleTimer(task.id)}
                              className={`px-2 py-1 rounded-lg border text-[11px] font-mono tabular-nums inline-flex items-center gap-1 ${
                                isRunning
                                  ? 'bg-rose-50 border-rose-200 text-rose-700 font-semibold'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {isRunning ? (
                                <Pause className="w-3 h-3" />
                              ) : (
                                <Play className="w-3 h-3" />
                              )}
                              <span>{formatDurationCompact(totalSecs)}</span>
                            </button>
                          </td>
                        )}

                        {visibleCols.progresso && (
                          <td className="py-2.5 px-2 align-middle whitespace-nowrap font-mono tabular-nums">
                            {progress.total > 0 ? (
                              <span className="text-slate-700">
                                {progress.completed}/{progress.total} ({progress.effectivePercent}%)
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        )}

                        {visibleCols.situacao && (
                          <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                            <select
                              value={task.status}
                              onChange={(e) => {
                                const res = onUpdateTask(task.id, {
                                  status: e.target.value as GuieTaskStatus,
                                });
                                if (!res.ok && res.error) toast.error(res.error);
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                            >
                              {TASK_STATUS_COLUMNS.map((c) => (
                                <option key={c.key} value={c.key}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </td>
                        )}
                      </tr>

                      {/* Expanded Subtasks inline */}
                      {isExpanded &&
                        flatSubs.map(({ subtask, depth }) => {
                          const subOverdue = isSubtaskOverdue(subtask);
                          const subRunning = Boolean(subtask.activeTimers?.[currentUser.id]);
                          return (
                            <tr key={subtask.id} className="bg-slate-50/70">
                              <td />
                              <td colSpan={4} className="py-2 px-2">
                                <div
                                  className="flex items-center gap-2"
                                  style={{ paddingLeft: `${depth * 18}px` }}
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onToggleSubtaskComplete(
                                        task.id,
                                        subtask.id,
                                        !subtask.completed
                                      )
                                    }
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                      subtask.completed
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'border-slate-300 bg-white'
                                    }`}
                                  >
                                    {subtask.completed && <Check className="w-3 h-3" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onSelectTask(task.id)}
                                    className={`text-left text-xs ${
                                      subtask.completed
                                        ? 'line-through text-slate-400'
                                        : 'text-slate-800 font-medium'
                                    }`}
                                  >
                                    {subtask.title}
                                  </button>
                                  <span className="text-[11px] text-slate-500">
                                    · {subtask.assigneeNames?.join(', ') || 'Sem resp.'}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2 px-2 text-[11px] text-slate-500">
                                {subtask.department}
                              </td>
                              <td className="py-2 px-2 text-[11px]">
                                <span className={TASK_PRIORITY_META[subtask.priority].textColor}>
                                  {TASK_PRIORITY_META[subtask.priority].label}
                                </span>
                              </td>
                              <td
                                className={`py-2 px-2 text-[11px] font-mono tabular-nums ${
                                  subOverdue ? 'text-rose-700 font-bold' : 'text-slate-500'
                                }`}
                              >
                                {subtask.dueDate}
                              </td>
                              <td className="py-2 px-2">
                                <button
                                  type="button"
                                  onClick={() => onToggleTimer(task.id, subtask.id)}
                                  className={`px-2 py-0.5 rounded border text-[10.5px] font-mono inline-flex items-center gap-1 ${
                                    subRunning
                                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                                      : 'bg-white border-slate-200 text-slate-600'
                                  }`}
                                >
                                  {subRunning ? (
                                    <Pause className="w-2.5 h-2.5" />
                                  ) : (
                                    <Play className="w-2.5 h-2.5" />
                                  )}
                                  <span>{subRunning ? 'Ativo' : 'Tempo'}</span>
                                </button>
                              </td>
                              <td colSpan={2} className="py-2 px-3 text-[11px] text-slate-500">
                                {subtask.completed ? 'Concluída' : 'Pendente'}
                              </td>
                            </tr>
                          );
                        })}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
