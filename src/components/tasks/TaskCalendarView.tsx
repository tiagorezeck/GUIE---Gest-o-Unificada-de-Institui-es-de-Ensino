import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { GuieSubtask, GuieTask } from '../../types';
import {
  addDaysToIso,
  detectCalendarConflicts,
  flattenSubtasks,
  getTodayIsoDate,
  isSubtaskOverdue,
  isTaskOverdue,
  TASK_PRIORITY_META,
} from '../../utils/taskEngine';

type CalendarScale = 'diaria' | 'semanal' | 'mensal';

interface CalendarItem {
  kind: 'task' | 'subtask';
  id: string;
  taskId: string;
  subId?: string;
  title: string;
  parentTitle?: string;
  date: string;
  startTime: string;
  endTime: string;
  priority: GuieTask['priority'];
  departments: string[];
  assignees: string[];
  isCollective: boolean;
  isOverdue: boolean;
  isCompleted: boolean;
}

interface TaskCalendarViewProps {
  tasks: GuieTask[];
  onSelectTask: (taskId: string) => void;
  onRescheduleTask: (
    taskId: string,
    updates: Partial<GuieTask>,
    note?: string
  ) => { ok: boolean; error?: string };
  onRescheduleSubtask: (taskId: string, subId: string, updates: Partial<GuieSubtask>) => void;
}

const HOURS = Array.from({ length: 15 }, (_, i) => i + 7); // 07:00 - 21:00

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export const TaskCalendarView: React.FC<TaskCalendarViewProps> = ({
  tasks,
  onSelectTask,
  onRescheduleTask,
  onRescheduleSubtask,
}) => {
  const [scale, setScale] = useState<CalendarScale>('semanal');
  const [anchorDate, setAnchorDate] = useState<string>(() => getTodayIsoDate());
  const [includeSubtasks, setIncludeSubtasks] = useState(true);
  const [draggingPayload, setDraggingPayload] = useState<{
    kind: 'task' | 'subtask';
    taskId: string;
    subId?: string;
    oldDate: string;
  } | null>(null);

  const conflicts = useMemo(() => detectCalendarConflicts(tasks), [tasks]);

  const items = useMemo<CalendarItem[]>(() => {
    const out: CalendarItem[] = [];
    for (const t of tasks) {
      const date = t.dueDate || t.startDate;
      if (date) {
        out.push({
          kind: 'task',
          id: `t-${t.id}`,
          taskId: t.id,
          title: `${t.code ? `${t.code} · ` : ''}${t.title}`,
          date,
          startTime: t.startTime || '09:00',
          endTime: t.endTime || '11:00',
          priority: t.priority,
          departments: t.departments || [],
          assignees: t.primaryAssigneeNames || [],
          isCollective: t.assignmentMode !== 'individual',
          isOverdue: isTaskOverdue(t),
          isCompleted: t.status === 'concluida',
        });
      }
      if (includeSubtasks) {
        flattenSubtasks(t.subtasks || []).forEach(({ subtask }) => {
          const sDate = subtask.dueDate || subtask.startDate;
          if (!sDate) return;
          out.push({
            kind: 'subtask',
            id: `s-${subtask.id}`,
            taskId: t.id,
            subId: subtask.id,
            title: subtask.title,
            parentTitle: t.title,
            date: sDate,
            startTime: subtask.startTime || '10:00',
            endTime: subtask.endTime || '12:00',
            priority: subtask.priority,
            departments: [subtask.department],
            assignees: subtask.assigneeNames || [],
            isCollective: (subtask.assigneeIds || []).length > 1,
            isOverdue: isSubtaskOverdue(subtask),
            isCompleted: subtask.completed,
          });
        });
      }
    }
    return out;
  }, [tasks, includeSubtasks]);

  const navigateAnchor = (dir: -1 | 1) => {
    if (scale === 'diaria') setAnchorDate((d) => addDaysToIso(d, dir));
    else if (scale === 'semanal') setAnchorDate((d) => addDaysToIso(d, dir * 7));
    else {
      const dt = new Date(`${anchorDate}T12:00:00`);
      dt.setMonth(dt.getMonth() + dir);
      setAnchorDate(toIsoDate(dt));
    }
  };

  const weekDays = useMemo(() => {
    const dt = new Date(`${anchorDate}T12:00:00`);
    const day = dt.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    const monday = new Date(dt);
    monday.setDate(dt.getDate() + diffToMon);
    return Array.from({ length: 7 }, (_, i) => {
      const cell = new Date(monday);
      cell.setDate(monday.getDate() + i);
      return {
        iso: toIsoDate(cell),
        label: cell.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }),
      };
    });
  }, [anchorDate]);

  const monthCells = useMemo(() => {
    const dt = new Date(`${anchorDate}T12:00:00`);
    const year = dt.getFullYear();
    const month = dt.getMonth();
    const first = new Date(year, month, 1);
    const totalDays = new Date(year, month + 1, 0).getDate();
    const startPad = first.getDay();
    const cells: Array<{ iso: string | null; dayNum?: number }> = [];
    for (let i = 0; i < startPad; i++) cells.push({ iso: null });
    for (let d = 1; d <= totalDays; d++) {
      cells.push({
        iso: `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        dayNum: d,
      });
    }
    return {
      title: first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
      cells,
    };
  }, [anchorDate]);

  const handleDropToDate = (targetDate: string, targetHour?: number) => {
    if (!draggingPayload) return;
    const { kind, taskId, subId, oldDate } = draggingPayload;
    setDraggingPayload(null);

    const newStartTime =
      targetHour !== undefined ? `${String(targetHour).padStart(2, '0')}:00` : undefined;
    const newEndTime =
      targetHour !== undefined
        ? `${String(Math.min(22, targetHour + 2)).padStart(2, '0')}:00`
        : undefined;

    if (kind === 'task') {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;
      const patch: Partial<GuieTask> = { dueDate: targetDate };
      if (!task.startDate || task.startDate > targetDate) patch.startDate = targetDate;
      if (newStartTime) patch.startTime = newStartTime;
      if (newEndTime) patch.endTime = newEndTime;
      onRescheduleTask(
        taskId,
        patch,
        `Reagendado no calendário (${oldDate} → ${targetDate})`
      );
      toast.success(`Tarefa movida para ${targetDate}${newStartTime ? ` às ${newStartTime}` : ''}.`);
    } else if (kind === 'subtask' && subId) {
      const patch: Partial<GuieSubtask> = { dueDate: targetDate };
      if (newStartTime) patch.startTime = newStartTime;
      if (newEndTime) patch.endTime = newEndTime;
      onRescheduleSubtask(taskId, subId, patch);
      toast.success(`Subtarefa movida para ${targetDate}${newStartTime ? ` às ${newStartTime}` : ''}.`);
    }
  };

  const todayIso = getTodayIsoDate();

  return (
    <div className="space-y-3">
      {/* Conflict detection alert */}
      {conflicts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex flex-wrap items-start justify-between gap-2 text-xs text-amber-950">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">
                {conflicts.length} conflito(s) de horário detectado(s):{' '}
              </span>
              {conflicts.slice(0, 2).map((c, i) => (
                <span key={c.id}>
                  {i > 0 ? ' · ' : ''}
                  <strong>{c.personName}</strong> em {c.date} ({c.timeRange}): {c.itemATitle} ↔{' '}
                  {c.itemBTitle}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Calendar Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigateAnchor(-1)}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
            aria-label="Período anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(todayIso)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50"
          >
            Hoje
          </button>
          <button
            type="button"
            onClick={() => navigateAnchor(1)}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
            aria-label="Próximo período"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold text-slate-800 ml-1 capitalize font-mono tabular-nums">
            {scale === 'mensal'
              ? monthCells.title
              : scale === 'semanal'
              ? `${weekDays[0]?.label} — ${weekDays[6]?.label}`
              : anchorDate}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={includeSubtasks}
              onChange={(e) => setIncludeSubtasks(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>Exibir subtarefas</span>
          </label>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
            {(
              [
                { id: 'diaria', label: 'Diária' },
                { id: 'semanal', label: 'Semanal' },
                { id: 'mensal', label: 'Mensal' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScale(opt.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                  scale === opt.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* DAILY VIEW */}
      {scale === 'diaria' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="divide-y divide-slate-100">
            {HOURS.map((hour) => {
              const hourStr = `${String(hour).padStart(2, '0')}:`;
              const hourItems = items.filter(
                (it) => it.date === anchorDate && it.startTime.startsWith(hourStr)
              );

              return (
                <div
                  key={hour}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropToDate(anchorDate, hour)}
                  className="flex min-h-[56px] hover:bg-slate-50/60"
                >
                  <div className="w-20 shrink-0 py-2 px-3 text-xs font-mono tabular-nums text-slate-400 border-r border-slate-100">
                    {String(hour).padStart(2, '0')}:00
                  </div>
                  <div className="flex-1 p-2 flex flex-wrap gap-2">
                    {hourItems.map((it) => (
                      <div
                        key={it.id}
                        draggable
                        onDragStart={() =>
                          setDraggingPayload({
                            kind: it.kind,
                            taskId: it.taskId,
                            subId: it.subId,
                            oldDate: it.date,
                          })
                        }
                        onClick={() => onSelectTask(it.taskId)}
                        className={`px-3 py-1.5 rounded-xl border text-xs cursor-pointer flex items-center gap-2 ${
                          it.isCompleted
                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                            : it.isOverdue
                            ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                            : 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
                        }`}
                      >
                        <span className="font-mono tabular-nums text-[11px] font-bold">
                          {it.startTime}–{it.endTime}
                        </span>
                        <span className="font-semibold">{it.title}</span>
                        <span className="text-[11px] opacity-75">
                          ({it.isCollective ? 'Time' : 'Indiv.'} · {it.assignees.join(', ') || 'Sem resp.'})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* WEEKLY VIEW */}
      {scale === 'semanal' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
          {weekDays.map((wd) => {
            const dayItems = items
              .filter((it) => it.date === wd.iso)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            const isToday = wd.iso === todayIso;

            return (
              <div
                key={wd.iso}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropToDate(wd.iso)}
                className={`rounded-2xl border min-h-[280px] flex flex-col ${
                  isToday ? 'bg-indigo-50/30 border-indigo-300' : 'bg-white border-slate-200'
                }`}
              >
                <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
                  <span
                    className={`text-xs font-bold capitalize ${
                      isToday ? 'text-indigo-700' : 'text-slate-700'
                    }`}
                  >
                    {wd.label}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {dayItems.length}
                  </span>
                </div>

                <div className="p-2 space-y-2 flex-1">
                  {dayItems.map((it) => (
                    <div
                      key={it.id}
                      draggable
                      onDragStart={() =>
                        setDraggingPayload({
                          kind: it.kind,
                          taskId: it.taskId,
                          subId: it.subId,
                          oldDate: it.date,
                        })
                      }
                      onClick={() => onSelectTask(it.taskId)}
                      className={`p-2 rounded-xl border text-[11px] cursor-pointer space-y-1 transition hover:border-slate-300 ${
                        it.isCompleted
                          ? 'bg-emerald-50/60 border-emerald-200'
                          : it.isOverdue
                          ? 'bg-rose-50/60 border-rose-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono tabular-nums text-[10px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" />
                          {it.startTime}–{it.endTime}
                        </span>
                        <span className={TASK_PRIORITY_META[it.priority].textColor}>
                          {TASK_PRIORITY_META[it.priority].label}
                        </span>
                      </div>
                      <p className="font-semibold text-slate-900 leading-snug line-clamp-2">
                        {it.kind === 'subtask' ? `↳ ${it.title}` : it.title}
                      </p>
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span className="inline-flex items-center gap-1 truncate">
                          <Users className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">
                            {it.isCollective ? 'Coletiva' : 'Indiv.'}
                            {it.assignees.length ? ` · ${it.assignees[0].split(' ')[0]}` : ''}
                          </span>
                        </span>
                        {it.kind === 'task' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRescheduleTask(it.taskId, {
                                dueDate: addDaysToIso(it.date, 1),
                              });
                            }}
                            className="font-mono text-indigo-600 hover:underline shrink-0 ml-1"
                            title="Adiar 1 dia"
                          >
                            +1d
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MONTHLY VIEW */}
      {scale === 'mensal' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200 text-center text-[11px] font-bold uppercase text-slate-500 py-2">
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {monthCells.cells.map((cell, idx) => {
              if (!cell.iso) {
                return <div key={`pad-${idx}`} className="min-h-[110px] bg-slate-50/40" />;
              }
              const dayItems = items.filter((it) => it.date === cell.iso);
              const isToday = cell.iso === todayIso;

              return (
                <div
                  key={cell.iso}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropToDate(cell.iso!)}
                  className={`min-h-[110px] p-1.5 space-y-1 ${
                    isToday ? 'bg-indigo-50/30' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between px-1">
                    <span
                      className={`text-xs font-mono tabular-nums font-bold ${
                        isToday ? 'text-indigo-700' : 'text-slate-600'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {dayItems.length > 0 && (
                      <span className="text-[10px] font-mono text-slate-400">
                        {dayItems.length}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    {dayItems.slice(0, 3).map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        draggable
                        onDragStart={() =>
                          setDraggingPayload({
                            kind: it.kind,
                            taskId: it.taskId,
                            subId: it.subId,
                            oldDate: it.date,
                          })
                        }
                        onClick={() => onSelectTask(it.taskId)}
                        className={`w-full text-left px-1.5 py-0.5 rounded border text-[10px] truncate block ${
                          it.isCompleted
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : it.isOverdue
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : 'bg-slate-50 border-slate-200 text-slate-800'
                        }`}
                      >
                        <span className="font-mono">{it.startTime}</span> {it.title}
                      </button>
                    ))}
                    {dayItems.length > 3 && (
                      <span className="block text-[10px] text-indigo-600 font-semibold px-1">
                        +{dayItems.length - 3} itens
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
