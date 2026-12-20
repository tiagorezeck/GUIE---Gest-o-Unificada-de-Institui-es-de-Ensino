import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Clock,
  Layers,
  Users,
} from 'lucide-react';
import { Colaborador, GuieTask, GuieTaskProject, GuieTaskTag } from '../../types';
import {
  computeSubtaskProgress,
  computeTaskTotalSeconds,
  flattenSubtasks,
  formatDurationCompact,
  formatMinutesAsHours,
  isTaskOverdue,
} from '../../utils/taskEngine';

interface TaskManagementPanelProps {
  tasks: GuieTask[];
  projects: GuieTaskProject[];
  tags: GuieTaskTag[];
  departments: string[];
  colaboradores: Colaborador[];
  onSelectTask: (taskId: string) => void;
}

export const TaskManagementPanel: React.FC<TaskManagementPanelProps> = ({
  tasks,
  projects,
  tags,
  departments,
  colaboradores,
  onSelectTask,
}) => {
  // 7-level drill-down state: Instituição -> Departamento -> Projeto -> Time -> Colaborador -> Tarefa -> Subtarefa
  const [drillDept, setDrillDept] = useState<string | null>(null);
  const [drillProject, setDrillProject] = useState<string | null>(null);
  const [drillTeam, setDrillTeam] = useState<string | null>(null);
  const [drillColabId, setDrillColabId] = useState<string | null>(null);
  const [drillTaskId, setDrillTaskId] = useState<string | null>(null);

  const scopedTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (drillDept && !(t.departments || []).includes(drillDept)) return false;
      if (drillProject && (t.projectId || '__avulsa__') !== drillProject) return false;
      if (drillTeam && (t.workGroupName || 'Atribuição Direta') !== drillTeam) return false;
      if (drillColabId) {
        const subAssignees = flattenSubtasks(t.subtasks || []).flatMap(
          (f) => f.subtask.assigneeIds || []
        );
        const all = new Set([
          ...(t.primaryAssigneeIds || []),
          ...(t.participantIds || []),
          ...subAssignees,
        ]);
        if (!all.has(drillColabId)) return false;
      }
      if (drillTaskId && t.id !== drillTaskId) return false;
      return true;
    });
  }, [tasks, drillDept, drillProject, drillTeam, drillColabId, drillTaskId]);

  const kpis = useMemo(() => {
    const total = scopedTasks.length;
    const completed = scopedTasks.filter((t) => t.status === 'concluida').length;
    const overdue = scopedTasks.filter((t) => isTaskOverdue(t)).length;

    let subTotal = 0;
    let subCompleted = 0;
    let estimatedMins = 0;
    let loggedSeconds = 0;
    let onTimeDone = 0;

    scopedTasks.forEach((t) => {
      const p = computeSubtaskProgress(t);
      subTotal += p.total;
      subCompleted += p.completed;
      estimatedMins += Number(t.estimatedMinutes || 0);
      loggedSeconds += computeTaskTotalSeconds(t);
      if (t.status === 'concluida') {
        const doneDate = (t.completedAt || '').slice(0, 10);
        if (!doneDate || !t.dueDate || doneDate <= t.dueDate) {
          onTimeDone += 1;
        }
      }
    });

    const taskRate = total ? Math.round((completed / total) * 100) : 0;
    const subRate = subTotal ? Math.round((subCompleted / subTotal) * 100) : 0;
    const slaRate = completed ? Math.round((onTimeDone / completed) * 100) : 100;

    return {
      total,
      completed,
      overdue,
      subTotal,
      subCompleted,
      taskRate,
      subRate,
      slaRate,
      estimatedMins,
      loggedSeconds,
    };
  }, [scopedTasks]);

  const deptStats = useMemo(() => {
    return departments
      .map((dept) => {
        const list = scopedTasks.filter((t) => (t.departments || []).includes(dept));
        const done = list.filter((t) => t.status === 'concluida').length;
        const late = list.filter((t) => isTaskOverdue(t)).length;
        return { dept, total: list.length, done, late };
      })
      .filter((x) => x.total > 0)
      .sort((a, b) => b.total - a.total);
  }, [departments, scopedTasks]);

  const colabWorkload = useMemo(() => {
    const active = colaboradores.filter((c) => c.status !== 'Desligado');
    return active
      .map((col) => {
        const openTasks = scopedTasks.filter(
          (t) =>
            t.status !== 'concluida' && (t.primaryAssigneeIds || []).includes(col.id)
        );
        const openSubs = scopedTasks.reduce((acc, t) => {
          return (
            acc +
            flattenSubtasks(t.subtasks || []).filter(
              (f) => !f.subtask.completed && (f.subtask.assigneeIds || []).includes(col.id)
            ).length
          );
        }, 0);
        const late = openTasks.filter((t) => isTaskOverdue(t)).length;
        const totalLoad = openTasks.length + openSubs;
        return {
          id: col.id,
          name: col.name,
          department: col.department,
          openTasks: openTasks.length,
          openSubs,
          late,
          totalLoad,
          overloaded: totalLoad >= 5 || late >= 2,
        };
      })
      .filter((x) => x.totalLoad > 0)
      .sort((a, b) => b.totalLoad - a.totalLoad);
  }, [colaboradores, scopedTasks]);

  const tagReport = useMemo(() => {
    return tags
      .map((tg) => {
        const count = scopedTasks.filter((t) => (t.tagIds || []).includes(tg.id)).length;
        return { ...tg, count };
      })
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [tags, scopedTasks]);

  const drillTask = drillTaskId ? tasks.find((t) => t.id === drillTaskId) : null;

  // Next level list for interactive drill-down navigation
  const currentDrillLevel = drillTaskId
    ? 6
    : drillColabId
    ? 5
    : drillTeam
    ? 4
    : drillProject
    ? 3
    : drillDept
    ? 2
    : 1;

  return (
    <div className="space-y-4">
      {/* 7-Level Drill-Down Breadcrumb */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Navegação 7 Níveis:
          </span>

          <button
            type="button"
            onClick={() => {
              setDrillDept(null);
              setDrillProject(null);
              setDrillTeam(null);
              setDrillColabId(null);
              setDrillTaskId(null);
            }}
            className={`font-semibold ${
              currentDrillLevel === 1 ? 'text-indigo-700' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            1. Instituição
          </button>

          {drillDept && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <button
                type="button"
                onClick={() => {
                  setDrillProject(null);
                  setDrillTeam(null);
                  setDrillColabId(null);
                  setDrillTaskId(null);
                }}
                className="font-semibold text-slate-700 hover:text-indigo-700"
              >
                2. {drillDept}
              </button>
            </>
          )}

          {drillProject && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <button
                type="button"
                onClick={() => {
                  setDrillTeam(null);
                  setDrillColabId(null);
                  setDrillTaskId(null);
                }}
                className="font-semibold text-slate-700 hover:text-indigo-700"
              >
                3. {projects.find((p) => p.id === drillProject)?.name || 'Avulsas'}
              </button>
            </>
          )}

          {drillTeam && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <button
                type="button"
                onClick={() => {
                  setDrillColabId(null);
                  setDrillTaskId(null);
                }}
                className="font-semibold text-slate-700 hover:text-indigo-700"
              >
                4. {drillTeam}
              </button>
            </>
          )}

          {drillColabId && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <button
                type="button"
                onClick={() => setDrillTaskId(null)}
                className="font-semibold text-slate-700 hover:text-indigo-700"
              >
                5. {colaboradores.find((c) => c.id === drillColabId)?.name || drillColabId}
              </button>
            </>
          )}

          {drillTask && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-semibold text-indigo-700">
                6. {drillTask.title} → 7. Subtarefas ({flattenSubtasks(drillTask.subtasks).length})
              </span>
            </>
          )}
        </div>

        {/* Contextual Drill Buttons */}
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
          {!drillDept &&
            deptStats.map((d) => (
              <button
                key={d.dept}
                type="button"
                onClick={() => setDrillDept(d.dept)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-indigo-300 text-xs font-medium text-slate-700"
              >
                {d.dept} <span className="font-mono text-slate-400">({d.total})</span>
              </button>
            ))}

          {drillDept && !drillProject && (
            <>
              {Array.from(
                new Set(scopedTasks.map((t) => t.projectId || '__avulsa__'))
              ).map((pId) => (
                <button
                  key={pId}
                  type="button"
                  onClick={() => setDrillProject(pId)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-indigo-300 text-xs font-medium text-slate-700"
                >
                  {projects.find((p) => p.id === pId)?.name || 'Sem Projeto'}
                </button>
              ))}
            </>
          )}

          {drillProject && !drillTeam && (
            <>
              {Array.from(
                new Set(scopedTasks.map((t) => t.workGroupName || 'Atribuição Direta'))
              ).map((tm) => (
                <button
                  key={tm}
                  type="button"
                  onClick={() => setDrillTeam(tm)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-indigo-300 text-xs font-medium text-slate-700"
                >
                  Time: {tm}
                </button>
              ))}
            </>
          )}

          {drillTeam && !drillColabId && (
            <>
              {colabWorkload.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setDrillColabId(c.id)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-indigo-300 text-xs font-medium text-slate-700"
                >
                  {c.name} ({c.totalLoad})
                </button>
              ))}
            </>
          )}

          {drillColabId && !drillTaskId && (
            <>
              {scopedTasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDrillTaskId(t.id)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-indigo-300 text-xs font-medium text-slate-700"
                >
                  {t.code} · {t.title}
                </button>
              ))}
            </>
          )}

          {drillTask && (
            <div className="w-full space-y-1.5 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  Nível 7 — Subtarefas de {drillTask.title}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectTask(drillTask.id)}
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  Abrir Tarefa Completa
                </button>
              </div>
              {flattenSubtasks(drillTask.subtasks || []).map(({ subtask }) => (
                <div
                  key={subtask.id}
                  className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                >
                  <span className={subtask.completed ? 'line-through text-slate-400' : 'text-slate-800'}>
                    {subtask.title}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {subtask.assigneeNames?.join(', ') || 'Sem resp.'} · {subtask.dueDate}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Conclusão de Tarefas</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {kpis.taskRate}%
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            {kpis.completed} de {kpis.total} concluídas
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Subtarefas Concluídas</span>
            <Layers className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {kpis.subRate}%
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            {kpis.subCompleted} de {kpis.subTotal} subtarefas
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Entregas no Prazo (SLA)</span>
            <BarChart3 className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {kpis.slaRate}%
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Sobre tarefas finalizadas</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Atrasos em Aberto</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <p
            className={`text-2xl font-bold font-mono tabular-nums ${
              kpis.overdue > 0 ? 'text-rose-700' : 'text-slate-900'
            }`}
          >
            {kpis.overdue}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Exigem ação ou replanejamento</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Estimado vs. Realizado</span>
            <Clock className="w-4 h-4 text-slate-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatDurationCompact(kpis.loggedSeconds)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            Previsto: {formatMinutesAsHours(kpis.estimatedMins)}
          </p>
        </div>
      </div>

      {/* Workload & Department Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Workload & Overload */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              <span>Carga por Colaborador & Sobrecarga</span>
            </h3>
            <span className="text-[11px] text-slate-500">Em aberto (tarefas + subtarefas)</span>
          </div>

          {colabWorkload.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              Nenhuma demanda aberta atribuída aos colaboradores neste recorte.
            </p>
          ) : (
            <div className="space-y-2">
              {colabWorkload.map((w) => (
                <div
                  key={w.id}
                  onClick={() => setDrillColabId(w.id)}
                  className="border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between gap-3 cursor-pointer hover:border-indigo-300"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {w.name}
                      </span>
                      {w.overloaded && (
                        <span className="text-[10px] font-bold text-rose-700">Sobrecarga</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">{w.department}</p>
                  </div>

                  <div className="text-right font-mono tabular-nums text-xs shrink-0">
                    <span className="font-bold text-slate-900">
                      {w.openTasks} tar · {w.openSubs} sub
                    </span>
                    {w.late > 0 && (
                      <span className="block text-[10px] text-rose-700 font-semibold">
                        {w.late} em atraso
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Volume by Sector & Tags */}
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Volume por Departamento</h3>
            <div className="space-y-2">
              {deptStats.map((d) => {
                const pct = d.total ? Math.round((d.done / d.total) * 100) : 0;
                return (
                  <div
                    key={d.dept}
                    onClick={() => setDrillDept(d.dept)}
                    className="space-y-1 cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 group-hover:text-indigo-700">
                        {d.dept}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {d.done}/{d.total} ({pct}%)
                        {d.late > 0 ? ` · ${d.late} atraso` : ''}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Relatório por Categoria (Tags)</h3>
            {tagReport.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhuma tag vinculada neste filtro.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {tagReport.map((tg) => (
                  <div
                    key={tg.id}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs inline-flex items-center gap-2"
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: tg.color }}
                    />
                    <span className="font-medium text-slate-800">{tg.name}</span>
                    <span className="font-mono tabular-nums font-bold text-slate-500">
                      {tg.count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
