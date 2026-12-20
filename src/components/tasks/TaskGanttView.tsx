import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Link2,
} from 'lucide-react';
import { toast } from 'sonner';
import { GuieSubtask, GuieTask, GuieTaskProject } from '../../types';
import {
  addDaysToIso,
  computeSubtaskProgress,
  flattenSubtasks,
  getTodayIsoDate,
  isSubtaskOverdue,
  isTaskOverdue,
} from '../../utils/taskEngine';

interface GanttRow {
  rowKey: string;
  type: 'project' | 'task' | 'subtask';
  label: string;
  meta: string;
  startDate: string;
  dueDate: string;
  progressPercent: number;
  isOverdue: boolean;
  isCritical: boolean;
  taskId?: string;
  subId?: string;
  dependencies?: string[];
  depth: number;
}

interface TaskGanttViewProps {
  tasks: GuieTask[];
  projects: GuieTaskProject[];
  onSelectTask: (taskId: string) => void;
  onShiftTaskDates: (taskId: string, updates: Partial<GuieTask>, note?: string) => void;
  onShiftSubtaskDates: (taskId: string, subId: string, updates: Partial<GuieSubtask>) => void;
}

const ROW_HEIGHT = 40;
const DAY_COL_WIDTH = 42;

function dayOffset(baseIso: string, targetIso: string): number {
  const a = new Date(`${baseIso}T12:00:00`).getTime();
  const b = new Date(`${targetIso}T12:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

export const TaskGanttView: React.FC<TaskGanttViewProps> = ({
  tasks,
  projects,
  onSelectTask,
  onShiftTaskDates,
  onShiftSubtaskDates,
}) => {
  const todayIso = getTodayIsoDate();
  const [windowStart, setWindowStart] = useState<string>(() => addDaysToIso(todayIso, -5));
  const [windowDays, setWindowDays] = useState<number>(21);
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});
  const [expandedTasks, setExpandedTasks] = useState<Record<string, boolean>>({});

  // Which tasks block others (critical / dependency hubs)
  const blockingTaskIds = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((t) => {
      (t.dependencies || []).forEach((depId) => set.add(depId));
    });
    return set;
  }, [tasks]);

  const timelineDays = useMemo(() => {
    return Array.from({ length: windowDays }, (_, i) => {
      const iso = addDaysToIso(windowStart, i);
      const dt = new Date(`${iso}T12:00:00`);
      return {
        iso,
        dayNum: dt.getDate(),
        weekday: dt.toLocaleDateString('pt-BR', { weekday: 'narrow' }),
        isToday: iso === todayIso,
      };
    });
  }, [windowStart, windowDays, todayIso]);

  const rows = useMemo<GanttRow[]>(() => {
    const out: GanttRow[] = [];
    const projGroups = new Map<string, { label: string; tasks: GuieTask[] }>();

    tasks.forEach((t) => {
      const key = t.projectId || '__sem_projeto__';
      if (!projGroups.has(key)) {
        const found = projects.find((p) => p.id === t.projectId);
        projGroups.set(key, {
          label: found?.name || t.projectName || 'Tarefas sem Projeto Vinculado',
          tasks: [],
        });
      }
      projGroups.get(key)!.tasks.push(t);
    });

    projGroups.forEach((grp, key) => {
      const isProjExpanded = expandedProjects[key] !== false;
      const starts = grp.tasks.map((t) => t.startDate).filter(Boolean).sort();
      const ends = grp.tasks.map((t) => t.dueDate).filter(Boolean).sort();
      const doneCount = grp.tasks.filter((t) => t.status === 'concluida').length;
      const projPct = grp.tasks.length ? Math.round((doneCount / grp.tasks.length) * 100) : 0;

      out.push({
        rowKey: `proj-${key}`,
        type: 'project',
        label: grp.label,
        meta: `${grp.tasks.length} tarefa(s)`,
        startDate: starts[0] || todayIso,
        dueDate: ends[ends.length - 1] || todayIso,
        progressPercent: projPct,
        isOverdue: grp.tasks.some((t) => isTaskOverdue(t)),
        isCritical: false,
        depth: 0,
      });

      if (!isProjExpanded) return;

      grp.tasks.forEach((t) => {
        const prog = computeSubtaskProgress(t);
        const overdue = isTaskOverdue(t);
        const isCritical = overdue || blockingTaskIds.has(t.id) || t.priority === 'urgente';
        const pct = t.status === 'concluida' ? 100 : prog.total > 0 ? prog.effectivePercent : 20;

        out.push({
          rowKey: `task-${t.id}`,
          type: 'task',
          label: `${t.code ? `${t.code} ` : ''}${t.title}`,
          meta: t.primaryAssigneeNames?.length
            ? t.primaryAssigneeNames.map((n) => n.split(' ')[0]).join(', ')
            : 'Sem resp.',
          startDate: t.startDate || t.dueDate || todayIso,
          dueDate: t.dueDate || t.startDate || todayIso,
          progressPercent: pct,
          isOverdue: overdue,
          isCritical,
          taskId: t.id,
          dependencies: t.dependencies || [],
          depth: 1,
        });

        if (expandedTasks[t.id]) {
          flattenSubtasks(t.subtasks || []).forEach(({ subtask, depth }) => {
            out.push({
              rowKey: `sub-${subtask.id}`,
              type: 'subtask',
              label: subtask.title,
              meta: subtask.assigneeNames?.join(', ') || 'Sem resp.',
              startDate: subtask.startDate || subtask.dueDate || t.startDate,
              dueDate: subtask.dueDate || subtask.startDate || t.dueDate,
              progressPercent: subtask.completed ? 100 : 15,
              isOverdue: isSubtaskOverdue(subtask),
              isCritical: subtask.isRequired !== false && isSubtaskOverdue(subtask),
              taskId: t.id,
              subId: subtask.id,
              depth: 1 + depth,
            });
          });
        }
      });
    });

    return out;
  }, [tasks, projects, expandedProjects, expandedTasks, blockingTaskIds, todayIso]);

  const rowIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r, idx) => {
      if (r.type === 'task' && r.taskId) map.set(r.taskId, idx);
    });
    return map;
  }, [rows]);

  // Dependency SVG paths
  const dependencyPaths = useMemo(() => {
    const paths: Array<{ key: string; d: string; critical: boolean }> = [];
    rows.forEach((row, targetIdx) => {
      if (row.type !== 'task' || !row.dependencies?.length) return;
      row.dependencies.forEach((depId) => {
        const srcIdx = rowIndexMap.get(depId);
        if (srcIdx === undefined) return;
        const srcRow = rows[srcIdx];
        const srcEndCol = dayOffset(windowStart, srcRow.dueDate) + 1;
        const tgtStartCol = dayOffset(windowStart, row.startDate);

        const x1 = srcEndCol * DAY_COL_WIDTH;
        const y1 = srcIdx * ROW_HEIGHT + ROW_HEIGHT / 2;
        const x2 = tgtStartCol * DAY_COL_WIDTH;
        const y2 = targetIdx * ROW_HEIGHT + ROW_HEIGHT / 2;
        const midX = x1 + (x2 - x1) / 2;

        paths.push({
          key: `${depId}->${row.taskId}`,
          d: `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`,
          critical: srcRow.isOverdue || row.isOverdue,
        });
      });
    });
    return paths;
  }, [rows, rowIndexMap, windowStart]);

  // Daily concurrency counts
  const dailyLoad = useMemo(() => {
    return timelineDays.map((day) => {
      const count = tasks.filter(
        (t) =>
          t.status !== 'concluida' &&
          t.startDate <= day.iso &&
          t.dueDate >= day.iso
      ).length;
      return count;
    });
  }, [timelineDays, tasks]);

  return (
    <div className="space-y-3">
      {/* Timeline toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWindowStart((d) => addDaysToIso(d, -7))}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
            title="Recuar 7 dias"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setWindowStart(addDaysToIso(todayIso, -5))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50"
          >
            Centralizar Hoje
          </button>
          <button
            type="button"
            onClick={() => setWindowStart((d) => addDaysToIso(d, 7))}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
            title="Avançar 7 dias"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <select
            value={windowDays}
            onChange={(e) => setWindowDays(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            <option value={14}>Janela: 14 dias</option>
            <option value={21}>Janela: 21 dias</option>
            <option value={35}>Janela: 35 dias</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600" />
            <span>No prazo</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-600" />
            <span>Atrasada / Crítica</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
            <span>Concluída</span>
          </span>
          <span className="inline-flex items-center gap-1 text-slate-500">
            <Link2 className="w-3.5 h-3.5" />
            <span>Dependências ligadas</span>
          </span>
        </div>
      </div>

      {/* Gantt Grid */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex">
        {/* Left Tree Column */}
        <div className="w-72 sm:w-80 shrink-0 border-r border-slate-200 bg-slate-50/40">
          <div className="h-12 px-3 border-b border-slate-200 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <span>Projeto / Tarefa / Subtarefa</span>
            <span>Ajuste</span>
          </div>

          {rows.map((row) => {
            const projKey = row.rowKey.replace('proj-', '');
            const isProjExp = expandedProjects[projKey] !== false;
            const isTaskExp = row.taskId ? Boolean(expandedTasks[row.taskId]) : false;

            return (
              <div
                key={row.rowKey}
                style={{ height: ROW_HEIGHT }}
                className="px-2.5 border-b border-slate-100 flex items-center justify-between gap-2 text-xs hover:bg-slate-100/70"
              >
                <div
                  className="flex items-center gap-1.5 min-w-0 flex-1"
                  style={{ paddingLeft: `${row.depth * 12}px` }}
                >
                  {row.type === 'project' && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedProjects((p) => ({ ...p, [projKey]: !isProjExp }))
                      }
                      className="text-slate-500 hover:text-slate-900 shrink-0"
                    >
                      {isProjExp ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}

                  {row.type === 'task' && (
                    <button
                      type="button"
                      onClick={() =>
                        row.taskId &&
                        setExpandedTasks((p) => ({ ...p, [row.taskId!]: !isTaskExp }))
                      }
                      className="text-slate-400 hover:text-slate-800 shrink-0"
                      title="Expandir subtarefas no Gantt"
                    >
                      {isTaskExp ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => row.taskId && onSelectTask(row.taskId)}
                    className={`truncate text-left ${
                      row.type === 'project'
                        ? 'font-bold text-slate-900'
                        : row.type === 'task'
                        ? 'font-medium text-slate-800 hover:text-indigo-700'
                        : 'text-slate-600 text-[11px]'
                    }`}
                  >
                    {row.label}
                  </button>
                </div>

                {row.type !== 'project' && row.taskId && (
                  <div className="flex items-center gap-1 shrink-0 font-mono text-[10px]">
                    <button
                      type="button"
                      onClick={() => {
                        if (row.type === 'task') {
                          onShiftTaskDates(
                            row.taskId!,
                            {
                              startDate: addDaysToIso(row.startDate, -1),
                              dueDate: addDaysToIso(row.dueDate, -1),
                            },
                            'Prazo antecipado em 1 dia no Gantt'
                          );
                        } else if (row.subId) {
                          onShiftSubtaskDates(row.taskId!, row.subId, {
                            startDate: addDaysToIso(row.startDate, -1),
                            dueDate: addDaysToIso(row.dueDate, -1),
                          });
                        }
                        toast.success('Prazo ajustado (-1 dia).');
                      }}
                      className="px-1.5 py-0.5 rounded border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                      title="Antecipar 1 dia"
                    >
                      -1d
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (row.type === 'task') {
                          onShiftTaskDates(
                            row.taskId!,
                            {
                              startDate: addDaysToIso(row.startDate, 1),
                              dueDate: addDaysToIso(row.dueDate, 1),
                            },
                            'Prazo estendido em 1 dia no Gantt'
                          );
                        } else if (row.subId) {
                          onShiftSubtaskDates(row.taskId!, row.subId, {
                            startDate: addDaysToIso(row.startDate, 1),
                            dueDate: addDaysToIso(row.dueDate, 1),
                          });
                        }
                        toast.success('Prazo ajustado (+1 dia).');
                      }}
                      className="px-1.5 py-0.5 rounded border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                      title="Estender 1 dia"
                    >
                      +1d
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Right Timeline Bars */}
        <div className="flex-1 overflow-x-auto">
          <div style={{ width: `${windowDays * DAY_COL_WIDTH}px` }} className="relative">
            {/* Header Days + Concurrency */}
            <div className="h-12 border-b border-slate-200 flex bg-slate-50/70">
              {timelineDays.map((day, idx) => (
                <div
                  key={day.iso}
                  style={{ width: DAY_COL_WIDTH }}
                  className={`shrink-0 border-r border-slate-100 flex flex-col items-center justify-center font-mono tabular-nums ${
                    day.isToday ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-500'
                  }`}
                >
                  <span className="text-[9px] uppercase">{day.weekday}</span>
                  <span className="text-[11px] leading-none">{day.dayNum}</span>
                  <span
                    className="text-[8.5px] text-slate-400"
                    title={`${dailyLoad[idx]} tarefas simultâneas`}
                  >
                    {dailyLoad[idx] > 0 ? `${dailyLoad[idx]}x` : ''}
                  </span>
                </div>
              ))}
            </div>

            {/* Rows Canvas */}
            <div
              className="relative"
              style={{ height: `${Math.max(rows.length, 1) * ROW_HEIGHT}px` }}
            >
              {/* Vertical day lines */}
              <div className="absolute inset-0 flex pointer-events-none">
                {timelineDays.map((day) => (
                  <div
                    key={day.iso}
                    style={{ width: DAY_COL_WIDTH }}
                    className={`h-full border-r border-slate-100 ${
                      day.isToday ? 'bg-indigo-50/25' : ''
                    }`}
                  />
                ))}
              </div>

              {/* SVG Dependency Arrows */}
              {dependencyPaths.length > 0 && (
                <svg
                  className="absolute inset-0 pointer-events-none z-10"
                  width={windowDays * DAY_COL_WIDTH}
                  height={rows.length * ROW_HEIGHT}
                >
                  {dependencyPaths.map((p) => (
                    <path
                      key={p.key}
                      d={p.d}
                      fill="none"
                      stroke={p.critical ? '#e11d48' : '#6366f1'}
                      strokeWidth={1.5}
                      strokeDasharray={p.critical ? '3 2' : undefined}
                      opacity={0.75}
                    />
                  ))}
                </svg>
              )}

              {/* Row Bars */}
              {rows.map((row) => {
                const startIdx = dayOffset(windowStart, row.startDate);
                const endIdx = Math.max(startIdx, dayOffset(windowStart, row.dueDate));
                const leftPx = startIdx * DAY_COL_WIDTH + 4;
                const widthPx = Math.max(
                  DAY_COL_WIDTH - 8,
                  (endIdx - startIdx + 1) * DAY_COL_WIDTH - 8
                );

                const barColor =
                  row.type === 'project'
                    ? 'bg-slate-800 text-white'
                    : row.progressPercent >= 100
                    ? 'bg-emerald-600 text-white'
                    : row.isOverdue || row.isCritical
                    ? 'bg-rose-600 text-white'
                    : row.type === 'subtask'
                    ? 'bg-indigo-400 text-white'
                    : 'bg-indigo-600 text-white';

                return (
                  <div
                    key={row.rowKey}
                    style={{ height: ROW_HEIGHT }}
                    className="relative border-b border-slate-100 flex items-center"
                  >
                    <div
                      onClick={() => row.taskId && onSelectTask(row.taskId)}
                      style={{ left: leftPx, width: widthPx }}
                      title={`${row.label} (${row.startDate} → ${row.dueDate}) · ${row.meta}`}
                      className={`absolute h-6 rounded-lg px-2 flex items-center justify-between gap-1.5 text-[10.5px] font-semibold cursor-pointer overflow-hidden shadow-2xs z-20 ${barColor}`}
                    >
                      <span className="truncate flex items-center gap-1">
                        {row.isOverdue && <AlertTriangle className="w-3 h-3 shrink-0" />}
                        <span className="truncate">{row.meta || row.label}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[9.5px] opacity-90 shrink-0">
                        {row.progressPercent}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
