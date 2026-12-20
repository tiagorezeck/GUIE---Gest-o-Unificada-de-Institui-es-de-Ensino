import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  Colaborador,
  GuieSubtask,
  GuieTask,
  GuieTaskAssignmentMode,
  GuieTaskPriority,
  GuieTaskProject,
  GuieTaskTag,
  UserProfile,
} from '../../types';
import { addDaysToIso, getTodayIsoDate } from '../../utils/taskEngine';

interface DraftSubtask {
  tempId: string;
  title: string;
  assigneeIds: string[];
  department: string;
  priority: GuieTaskPriority;
  dueDate: string;
  estimatedMinutes: number;
  isRequired: boolean;
}

interface NewTaskModalProps {
  departments: string[];
  projects: GuieTaskProject[];
  tags: GuieTaskTag[];
  colaboradores: Colaborador[];
  allTasks: GuieTask[];
  currentUser: UserProfile;
  defaultDepartment?: string;
  onClose: () => void;
  onCreateTask: (
    data: Omit<GuieTask, 'id' | 'createdAt' | 'updatedAt' | 'history' | 'timeLogs' | 'activeTimers'>
  ) => GuieTask;
}

export const NewTaskModal: React.FC<NewTaskModalProps> = ({
  departments,
  projects,
  tags,
  colaboradores,
  allTasks,
  currentUser,
  defaultDepartment,
  onClose,
  onCreateTask,
}) => {
  const today = getTodayIsoDate();
  const activeColabs = useMemo(
    () => colaboradores.filter((c) => c.status !== 'Desligado'),
    [colaboradores]
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<GuieTaskPriority>('media');
  const [assignmentMode, setAssignmentMode] = useState<GuieTaskAssignmentMode>('individual');
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>(() =>
    defaultDepartment && defaultDepartment !== 'todos'
      ? [defaultDepartment]
      : [departments[0] || 'Secretaria']
  );
  const [workGroupName, setWorkGroupName] = useState('');
  const [projectId, setProjectId] = useState('');
  const [primaryAssigneeIds, setPrimaryAssigneeIds] = useState<string[]>([]);
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState(today);
  const [dueDate, setDueDate] = useState(addDaysToIso(today, 2));
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [estimatedMinutes, setEstimatedMinutes] = useState(120);
  const [dependencies, setDependencies] = useState<string[]>([]);
  const [draftSubtasks, setDraftSubtasks] = useState<DraftSubtask[]>([]);
  const [subTitleInput, setSubTitleInput] = useState('');
  const [subAssigneesInput, setSubAssigneesInput] = useState<string[]>([]);

  const toggleDept = (d: string) => {
    setSelectedDepartments((prev) => {
      if (prev.includes(d)) {
        return prev.length > 1 ? prev.filter((x) => x !== d) : prev;
      }
      return [...prev, d];
    });
  };

  const toggleAssignee = (id: string) => {
    setPrimaryAssigneeIds((prev) => {
      if (assignmentMode === 'individual') {
        return prev.includes(id) ? [] : [id];
      }
      return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    });
  };

  const addDraftSubtask = () => {
    if (!subTitleInput.trim()) return;
    setDraftSubtasks((prev) => [
      ...prev,
      {
        tempId: `ds-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title: subTitleInput.trim(),
        assigneeIds: subAssigneesInput,
        department: selectedDepartments[0] || departments[0] || 'Geral',
        priority,
        dueDate,
        estimatedMinutes: 45,
        isRequired: true,
      },
    ]);
    setSubTitleInput('');
    setSubAssigneesInput([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.warning('Informe o título da tarefa.');
      return;
    }
    const proj = projects.find((p) => p.id === projectId);
    const primaryAssigneeNames = primaryAssigneeIds.map(
      (id) => activeColabs.find((c) => c.id === id)?.name || id
    );
    const participantNames = participantIds.map(
      (id) => activeColabs.find((c) => c.id === id)?.name || id
    );

    const nowIso = new Date().toISOString();
    const subtasks: GuieSubtask[] = draftSubtasks.map((ds, idx) => ({
      id: `sub-${Date.now()}-${idx}`,
      title: ds.title,
      assigneeIds: ds.assigneeIds,
      assigneeNames: ds.assigneeIds.map(
        (id) => activeColabs.find((c) => c.id === id)?.name || id
      ),
      department: ds.department,
      priority: ds.priority,
      tagIds: [],
      startDate,
      startTime: '09:00',
      dueDate: ds.dueDate,
      endTime: '12:00',
      estimatedMinutes: ds.estimatedMinutes,
      weight: 1,
      isRequired: ds.isRequired,
      status: 'a_fazer',
      completed: false,
      timeLogs: [],
      activeTimers: {},
      comments: [],
      attachments: [],
      history: [
        {
          id: `hst-${Date.now()}-${idx}`,
          at: nowIso,
          actorId: currentUser.id,
          actorName: currentUser.name,
          action: 'Subtarefa criada',
        },
      ],
      subtasks: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    }));

    onCreateTask({
      title: title.trim(),
      description: description.trim() || undefined,
      status: 'a_fazer',
      priority,
      assignmentMode,
      departments: selectedDepartments,
      workGroupName: assignmentMode === 'time' ? workGroupName.trim() || undefined : undefined,
      projectId: proj?.id,
      projectName: proj?.name,
      primaryAssigneeIds,
      primaryAssigneeNames,
      participantIds,
      participantNames,
      tagIds,
      startDate,
      startTime,
      dueDate,
      endTime,
      estimatedMinutes: Math.max(10, Number(estimatedMinutes) || 60),
      dependencies,
      maxSubtaskDepth: 3,
      subtasks,
      comments: [],
      attachments: [],
      createdById: currentUser.id,
      createdByName: currentUser.name,
    });
    toast.success('Tarefa criada e sincronizada em todas as visualizações!');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Nova Tarefa no GUIE Tasks</h2>
            <p className="text-[11px] text-slate-500">
              Base única sincronizada entre Kanban, Lista, Calendário, Gantt e Painel Gerencial
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Título da Tarefa *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Organizar campanha de rematrícula do semestre"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Prioridade
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as GuieTaskPriority)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium bg-white"
              >
                <option value="urgente">Urgente</option>
                <option value="alta">Alta</option>
                <option value="media">Média</option>
                <option value="baixa">Baixa</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Descrição / Instruções
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalhes operacionais, metas e orientações para os envolvidos..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Tipo de Atribuição
              </label>
              <select
                value={assignmentMode}
                onChange={(e) => {
                  const nextMode = e.target.value as GuieTaskAssignmentMode;
                  setAssignmentMode(nextMode);
                  if (nextMode === 'individual' && primaryAssigneeIds.length > 1) {
                    setPrimaryAssigneeIds([primaryAssigneeIds[0]]);
                  }
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium bg-white"
              >
                <option value="individual">Tarefa Individual</option>
                <option value="multiplos">Múltiplos Responsáveis</option>
                <option value="time">Tarefa do Time — Geral</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Projeto (opcional)
              </label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium bg-white"
              >
                <option value="">Sem projeto</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Estimativa (minutos)
              </label>
              <input
                type="number"
                min={10}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          {assignmentMode === 'time' && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Nome do Time / Grupo de Trabalho
              </label>
              <input
                type="text"
                value={workGroupName}
                onChange={(e) => setWorkGroupName(e.target.value)}
                placeholder="Ex: Time Comercial · Matrículas, Equipe de Eventos..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          )}

          {/* Departments multi-select */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Departamentos Envolvidos (sem duplicar tarefa)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {departments.map((d) => {
                const selected = selectedDepartments.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleDept(d)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition ${
                      selected
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Assignees */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Responsáveis Principais ({primaryAssigneeIds.length})
            </label>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {activeColabs.map((c) => {
                const picked = primaryAssigneeIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleAssignee(c.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition ${
                      picked
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {c.name} · <span className="opacity-75">{c.department}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {assignmentMode !== 'individual' && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Participantes do Time (opcional)
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {activeColabs.map((c) => {
                  const picked = participantIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setParticipantIds((prev) =>
                          picked ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                        )
                      }
                      className={`px-2 py-0.5 rounded-lg border text-[11px] transition ${
                        picked
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dates and Times */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Data Início
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Hora Início
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Prazo Final
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Hora Término
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
          </div>

          {/* Tags */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Etiquetas (Tags)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((t) => {
                const picked = tagIds.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      setTagIds((prev) =>
                        picked ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition ${
                      picked
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: t.color }}
                    />
                    <span>{t.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dependencies */}
          {allTasks.length > 0 && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Dependências (tarefas anteriores necessárias)
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                {allTasks.slice(0, 18).map((other) => {
                  const picked = dependencies.includes(other.id);
                  return (
                    <button
                      key={other.id}
                      type="button"
                      onClick={() =>
                        setDependencies((prev) =>
                          picked ? prev.filter((id) => id !== other.id) : [...prev, other.id]
                        )
                      }
                      className={`px-2 py-0.5 rounded-lg border text-[11px] transition ${
                        picked
                          ? 'bg-amber-600 border-amber-600 text-white'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {other.code || ''} {other.title.slice(0, 28)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Initial subtasks builder */}
          <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/70 space-y-2.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Subtarefas Iniciais (opcional — {draftSubtasks.length})
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={subTitleInput}
                onChange={(e) => setSubTitleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addDraftSubtask();
                  }
                }}
                placeholder="Ex: Contatar leads da base fria..."
                className="flex-1 min-w-[200px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={addDraftSubtask}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1 hover:bg-indigo-700"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar</span>
              </button>
            </div>
            {subTitleInput.trim().length > 0 && (
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                <span className="text-slate-500 mr-1">Atribuir subtarefa a:</span>
                {activeColabs.slice(0, 8).map((c) => {
                  const picked = subAssigneesInput.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setSubAssigneesInput((prev) =>
                          picked ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                        )
                      }
                      className={`px-2 py-0.5 rounded border ${
                        picked
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {c.name.split(' ')[0]}
                    </button>
                  );
                })}
              </div>
            )}

            {draftSubtasks.length > 0 && (
              <div className="space-y-1.5">
                {draftSubtasks.map((ds) => (
                  <div
                    key={ds.tempId}
                    className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-slate-800">{ds.title}</span>
                      {ds.assigneeIds.length > 0 && (
                        <span className="ml-2 text-[11px] text-slate-500">
                          (
                          {ds.assigneeIds
                            .map((id) => activeColabs.find((c) => c.id === id)?.name.split(' ')[0] || id)
                            .join(', ')}
                          )
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftSubtasks((prev) => prev.filter((x) => x.tempId !== ds.tempId))
                      }
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              Criar Tarefa
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
