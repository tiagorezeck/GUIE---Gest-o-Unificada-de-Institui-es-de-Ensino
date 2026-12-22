import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bookmark,
  Building2,
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  Eye,
  FolderKanban,
  GanttChart,
  KanbanSquare,
  ListChecks,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useSchoolStore } from '../../services/store';
import {
  GuieTaskFilterState,
  GuieTaskPriority,
  GuieTaskStatus,
  GuieTaskViewMode,
} from '../../types';
import {
  EMPTY_TASK_FILTERS,
  filterGuieTasks,
  getFunnelKeyForDepartment,
  getTodayIsoDate,
  isAuthorizedTaskManager,
  isTaskOverdue,
  normalizeTaskDepartment,
  resolveFunnelColumns,
  resolveInstitutionDepartments,
} from '../../utils/taskEngine';
import { NewTaskModal } from './NewTaskModal';
import { TaskCalendarView } from './TaskCalendarView';
import { TaskDetailModal } from './TaskDetailModal';
import { TaskGanttView } from './TaskGanttView';
import { TaskKanbanView } from './TaskKanbanView';
import { TaskListView } from './TaskListView';
import { TaskManagementPanel } from './TaskManagementPanel';

const VIEW_TABS: Array<{
  id: GuieTaskViewMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'kanban', label: 'Kanban', icon: KanbanSquare },
  { id: 'lista', label: 'Lista', icon: ListChecks },
  { id: 'calendario', label: 'Calendário', icon: CalendarIcon },
  { id: 'gantt', label: 'Gantt', icon: GanttChart },
  { id: 'painel', label: 'Painel Gerencial', icon: BarChart3 },
];

export const GuieTasksModule: React.FC = () => {
  const store = useSchoolStore();
  const tasks = store.tasks || [];
  const tags = store.taskTags || [];
  const projects = store.taskProjects || [];
  const savedViews = store.taskSavedViews || [];
  const isManager = isAuthorizedTaskManager(store.currentUser?.role);

  const departments = useMemo(
    () =>
      resolveInstitutionDepartments(
        store.colaboradores || [],
        store.taskDepartments || [],
        tasks
      ),
    [store.colaboradores, store.taskDepartments, tasks]
  );

  const [viewMode, setViewMode] = useState<GuieTaskViewMode>('kanban');
  const [filters, setFilters] = useState<GuieTaskFilterState>(EMPTY_TASK_FILTERS);
  const [multiSelectedDepts, setMultiSelectedDepts] = useState<string[]>([]);
  const [selectedSavedViewIds, setSelectedSavedViewIds] = useState<string[]>([]);
  const [openDropdown, setOpenDropdown] = useState<'depts' | 'views' | null>(null);
  const deptDropdownRef = useRef<HTMLDivElement | null>(null);
  const viewsDropdownRef = useRef<HTMLDivElement | null>(null);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [showNewTaskModal, setShowNewTaskModal] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedTaskInitialSection, setSelectedTaskInitialSection] = useState<
    'subtarefas' | 'comentarios'
  >('subtarefas');

  // Close header dropdowns on click outside or Escape
  useEffect(() => {
    if (!openDropdown) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        openDropdown === 'depts' &&
        deptDropdownRef.current &&
        !deptDropdownRef.current.contains(target)
      ) {
        setOpenDropdown(null);
      }
      if (
        openDropdown === 'views' &&
        viewsDropdownRef.current &&
        !viewsDropdownRef.current.contains(target)
      ) {
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenDropdown(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openDropdown]);

  const openTask = (
    taskId: string,
    section: 'subtarefas' | 'comentarios' = 'subtarefas'
  ) => {
    setSelectedTaskInitialSection(section);
    setSelectedTaskId(taskId);
  };

  // Management Modals (Saved View, Tags, Projects, Departments)
  const [showSaveViewModal, setShowSaveViewModal] = useState(false);
  const [newViewName, setNewViewName] = useState('');
  const [showTagsModal, setShowTagsModal] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState('#4f46e5');
  const [showProjectsModal, setShowProjectsModal] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjDept, setNewProjDept] = useState(departments[0] || 'Geral');
  const [newProjColor, setNewProjColor] = useState('#4f46e5');
  const [showDeptsModal, setShowDeptsModal] = useState(false);
  const [newDeptName, setNewDeptName] = useState('');

  const workGroups = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((t) => {
      if (t.workGroupName && t.workGroupName.trim()) set.add(t.workGroupName.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    let base = filterGuieTasks(tasks, filters, store.currentUser?.id);

    // Apply multi-selected saved views (union when 2+ views are checked)
    if (selectedSavedViewIds.length >= 2) {
      const activeViews = savedViews.filter((sv) => selectedSavedViewIds.includes(sv.id));
      if (activeViews.length > 0) {
        const unionIds = new Set<string>();
        activeViews.forEach((sv) => {
          const merged: GuieTaskFilterState = {
            ...EMPTY_TASK_FILTERS,
            ...sv.filters,
            search: filters.search,
          };
          filterGuieTasks(tasks, merged, store.currentUser?.id).forEach((t) =>
            unionIds.add(t.id)
          );
        });
        base = base.filter((t) => unionIds.has(t.id));
      }
    }

    if (multiSelectedDepts.length > 0 && filters.department === 'todos') {
      const targets = multiSelectedDepts.map((d) => normalizeTaskDepartment(d));
      return base.filter((t) =>
        (t.departments || []).some((d) => targets.includes(normalizeTaskDepartment(d)))
      );
    }
    return base;
  }, [tasks, filters, multiSelectedDepts, selectedSavedViewIds, savedViews, store.currentUser?.id]);

  const deptCounts = useMemo(() => {
    const map: Record<string, number> = {};
    tasks.forEach((t) => {
      if (t.status === 'concluida') return;
      const seen = new Set<string>();
      (t.departments || []).forEach((d) => {
        const dep = normalizeTaskDepartment(d);
        if (dep && !seen.has(dep)) {
          seen.add(dep);
          map[dep] = (map[dep] || 0) + 1;
        }
      });
    });
    return map;
  }, [tasks]);

  const activeFunnelKey = useMemo(
    () => getFunnelKeyForDepartment(filters.department),
    [filters.department]
  );

  const activeFunnelLabel =
    activeFunnelKey === '__all__' ? 'Todos os Departamentos' : activeFunnelKey;

  const activeFunnelColumns = useMemo(
    () => resolveFunnelColumns(activeFunnelKey, store.taskFunnelColumns),
    [activeFunnelKey, store.taskFunnelColumns]
  );

  const isCustomFunnel = Boolean(store.taskFunnelColumns?.[activeFunnelKey]?.length);

  const activeTask = selectedTaskId
    ? tasks.find((t) => t.id === selectedTaskId) || null
    : null;

  const openOverdueCount = useMemo(
    () => tasks.filter((t) => isTaskOverdue(t)).length,
    [tasks]
  );

  const hasActiveFilters = useMemo(() => {
    return (
      filters.search !== '' ||
      filters.department !== 'todos' ||
      multiSelectedDepts.length > 0 ||
      selectedSavedViewIds.length > 0 ||
      filters.collaboratorId !== 'todos' ||
      filters.workGroup !== 'todos' ||
      filters.projectId !== 'todos' ||
      filters.tagId !== 'todas' ||
      filters.priority !== 'todas' ||
      filters.status !== 'todos' ||
      filters.assignmentMode !== 'todos' ||
      filters.periodStart !== '' ||
      filters.periodEnd !== '' ||
      filters.onlyOverdue ||
      filters.onlyUrgent ||
      filters.onlyUnassigned ||
      filters.onlyCollective ||
      filters.onlyPendingSubtasks
    );
  }, [filters, multiSelectedDepts, selectedSavedViewIds]);

  const effectiveSelectedDepts = useMemo(() => {
    if (multiSelectedDepts.length > 0) return multiSelectedDepts;
    if (filters.department !== 'todos') return [filters.department];
    return [] as string[];
  }, [multiSelectedDepts, filters.department]);

  const toggleDepartmentOption = (dept: string) => {
    const current = effectiveSelectedDepts;
    const next = current.includes(dept)
      ? current.filter((d) => d !== dept)
      : [...current, dept];
    if (next.length === 0) {
      setMultiSelectedDepts([]);
      setFilters((f) => ({ ...f, department: 'todos' }));
    } else if (next.length === 1) {
      setMultiSelectedDepts([]);
      setFilters((f) => ({ ...f, department: next[0] }));
    } else {
      setFilters((f) => ({ ...f, department: 'todos' }));
      setMultiSelectedDepts(next);
    }
  };

  const resetDepartmentsToAll = () => {
    setMultiSelectedDepts([]);
    setFilters((f) => ({ ...f, department: 'todos' }));
  };

  const toggleSavedViewOption = (viewId: string) => {
    const nextIds = selectedSavedViewIds.includes(viewId)
      ? selectedSavedViewIds.filter((id) => id !== viewId)
      : [...selectedSavedViewIds, viewId];

    setSelectedSavedViewIds(nextIds);

    if (nextIds.length === 0) {
      setFilters((f) => ({
        ...EMPTY_TASK_FILTERS,
        search: f.search,
        department: f.department,
      }));
    } else if (nextIds.length === 1) {
      const sv = savedViews.find((v) => v.id === nextIds[0]);
      if (sv) {
        setViewMode(sv.viewMode);
        setFilters({
          ...EMPTY_TASK_FILTERS,
          ...sv.filters,
          search: filters.search,
        });
        setMultiSelectedDepts([]);
      }
    } else {
      // Multiple saved views checked: union mode (keep current search and department filters)
      setFilters((f) => ({
        ...EMPTY_TASK_FILTERS,
        search: f.search,
        department: f.department,
      }));
    }
  };

  const resetSavedViewsToAll = () => {
    setSelectedSavedViewIds([]);
    setFilters((f) => ({
      ...EMPTY_TASK_FILTERS,
      search: f.search,
      department: f.department,
    }));
  };

  const deptDropdownLabel = useMemo(() => {
    if (effectiveSelectedDepts.length === 0) return 'Todos';
    if (effectiveSelectedDepts.length === 1) return effectiveSelectedDepts[0];
    if (effectiveSelectedDepts.length === 2) {
      return `${effectiveSelectedDepts[0]}, ${effectiveSelectedDepts[1]}`;
    }
    return `${effectiveSelectedDepts.length} selecionados`;
  }, [effectiveSelectedDepts]);

  const viewsDropdownLabel = useMemo(() => {
    if (selectedSavedViewIds.length === 0) return 'Todas';
    if (selectedSavedViewIds.length === 1) {
      return savedViews.find((sv) => sv.id === selectedSavedViewIds[0])?.name || '1 selecionada';
    }
    return `${selectedSavedViewIds.length} selecionadas`;
  }, [selectedSavedViewIds, savedViews]);

  const handleSaveCurrentView = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newViewName.trim()) return;
    store.addTaskSavedView({
      name: newViewName.trim(),
      viewMode,
      filters: { ...filters },
      createdById: store.currentUser?.id,
    });
    setNewViewName('');
    setShowSaveViewModal(false);
    toast.success('Visão personalizada salva!');
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    store.addTaskTag({ name: newTagName.trim(), color: newTagColor });
    setNewTagName('');
    toast.success('Tag criada!');
  };

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    store.addTaskProject({
      name: newProjName.trim(),
      department: newProjDept,
      color: newProjColor,
      status: 'ativo',
    });
    setNewProjName('');
    toast.success('Projeto cadastrado!');
  };

  const handleAddDepartment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim()) return;
    store.addTaskDepartment(newDeptName.trim());
    setNewDeptName('');
    toast.success('Departamento adicionado!');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 lg:h-full gap-2.5">
      {/* Compact 2-Line Unified Header */}
      <div className="shrink-0 bg-white border border-slate-200 rounded-2xl px-3 py-2 space-y-2 relative z-20">
        {/* Line 1: Title + View Tabs + Actions (Projetos, Tags, Setores, Nova Tarefa) */}
        <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <h1 className="text-base font-bold text-slate-900 tracking-tight whitespace-nowrap">
              GUIE Tasks
            </h1>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap">
              {filteredTasks.length}/{tasks.length}
            </span>
            {openOverdueCount > 0 && (
              <span className="text-[11px] font-semibold text-rose-700 font-mono tabular-nums whitespace-nowrap">
                · {openOverdueCount} atras.
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0">
            {/* View Switcher moved right beside Projetos / Tags / Setores */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 overflow-x-auto max-w-full">
              {VIEW_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = viewMode === tab.id;
                const shortLabel = tab.id === 'painel' ? 'Painel' : tab.label;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setViewMode(tab.id)}
                    title={tab.label}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition ${
                      active
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <span className="hidden sm:block h-5 w-px bg-slate-200 mx-0.5" />

            <button
              type="button"
              onClick={() => setShowProjectsModal(true)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <FolderKanban className="w-3.5 h-3.5" />
              <span>Projetos</span>
            </button>

            <button
              type="button"
              onClick={() => setShowTagsModal(true)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Tags</span>
            </button>

            {isManager && (
              <button
                type="button"
                onClick={() => setShowDeptsModal(true)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Setores</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowNewTaskModal(true)}
              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Tarefa</span>
            </button>
          </div>
        </div>

        {/* Line 2: Setores Multi-Select Dropdown + Visões Multi-Select Dropdown + Search + Filtros + Salvar */}
        <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-slate-100">
          {/* Setores Multi-Select Dropdown */}
          <div className="relative" ref={deptDropdownRef}>
            <button
              type="button"
              onClick={() =>
                setOpenDropdown((cur) => (cur === 'depts' ? null : 'depts'))
              }
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                effectiveSelectedDepts.length > 0
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
              <span className="text-slate-400 font-medium">Setores:</span>
              <span className="max-w-[150px] truncate">{deptDropdownLabel}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                  openDropdown === 'depts' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openDropdown === 'depts' && (
              <div className="absolute left-0 top-full mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-lg z-40 py-1.5 text-xs">
                <div className="px-3 py-1 flex items-center justify-between border-b border-slate-100 mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Filtrar setores
                  </span>
                  {effectiveSelectedDepts.length > 0 && (
                    <button
                      type="button"
                      onClick={resetDepartmentsToAll}
                      className="text-[10.5px] font-semibold text-indigo-600 hover:underline"
                    >
                      Todos
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={resetDepartmentsToAll}
                  className={`w-full px-3 py-1.5 flex items-center justify-between text-left hover:bg-slate-50 transition ${
                    effectiveSelectedDepts.length === 0
                      ? 'font-bold text-slate-900 bg-slate-50/70'
                      : 'text-slate-700'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        effectiveSelectedDepts.length === 0
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {effectiveSelectedDepts.length === 0 && <Check className="w-2.5 h-2.5" />}
                    </span>
                    <span>Todos os setores</span>
                  </span>
                  <span className="text-[10.5px] font-mono tabular-nums text-slate-400">
                    {tasks.filter((t) => t.status !== 'concluida').length}
                  </span>
                </button>

                <div className="max-h-64 overflow-y-auto divide-y divide-slate-50 mt-0.5">
                  {departments.map((dept) => {
                    const checked = effectiveSelectedDepts.includes(dept);
                    const count = deptCounts[dept] || 0;
                    return (
                      <button
                        key={dept}
                        type="button"
                        onClick={() => toggleDepartmentOption(dept)}
                        className={`w-full px-3 py-1.5 flex items-center justify-between text-left hover:bg-slate-50 transition ${
                          checked ? 'text-indigo-700 font-semibold bg-indigo-50/40' : 'text-slate-700'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span
                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                              checked
                                ? 'bg-indigo-600 border-indigo-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {checked && <Check className="w-2.5 h-2.5" />}
                          </span>
                          <span className="truncate">{dept}</span>
                        </span>
                        {count > 0 && (
                          <span className="text-[10.5px] font-mono tabular-nums text-slate-400 shrink-0 ml-2">
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Visões Multi-Select Dropdown */}
          {savedViews.length > 0 && (
            <div className="relative" ref={viewsDropdownRef}>
              <button
                type="button"
                onClick={() =>
                  setOpenDropdown((cur) => (cur === 'views' ? null : 'views'))
                }
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                  selectedSavedViewIds.length > 0
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <Eye className="w-3.5 h-3.5 shrink-0 opacity-75" />
                <span className="text-slate-400 font-medium">Visões:</span>
                <span className="max-w-[160px] truncate">{viewsDropdownLabel}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    openDropdown === 'views' ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openDropdown === 'views' && (
                <div className="absolute left-0 top-full mt-1.5 w-72 bg-white border border-slate-200 rounded-xl shadow-lg z-40 py-1.5 text-xs">
                  <div className="px-3 py-1 flex items-center justify-between border-b border-slate-100 mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Visões salvas (marque 1 ou +)
                    </span>
                    {selectedSavedViewIds.length > 0 && (
                      <button
                        type="button"
                        onClick={resetSavedViewsToAll}
                        className="text-[10.5px] font-semibold text-indigo-600 hover:underline"
                      >
                        Todas
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={resetSavedViewsToAll}
                    className={`w-full px-3 py-1.5 flex items-center justify-between text-left hover:bg-slate-50 transition ${
                      selectedSavedViewIds.length === 0
                        ? 'font-bold text-slate-900 bg-slate-50/70'
                        : 'text-slate-700'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          selectedSavedViewIds.length === 0
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {selectedSavedViewIds.length === 0 && <Check className="w-2.5 h-2.5" />}
                      </span>
                      <span>Todas (padrão)</span>
                    </span>
                  </button>

                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-50 mt-0.5">
                    {savedViews.map((sv) => {
                      const checked = selectedSavedViewIds.includes(sv.id);
                      return (
                        <div
                          key={sv.id}
                          className={`px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-slate-50 transition ${
                            checked ? 'bg-indigo-50/40' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleSavedViewOption(sv.id)}
                            className={`flex-1 flex items-center gap-2 text-left min-w-0 ${
                              checked ? 'text-indigo-700 font-semibold' : 'text-slate-700'
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                checked
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check className="w-2.5 h-2.5" />}
                            </span>
                            <span className="truncate">{sv.name}</span>
                          </button>
                          {!sv.isSystemPreset && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSavedViewIds((prev) =>
                                  prev.filter((id) => id !== sv.id)
                                );
                                store.deleteTaskSavedView(sv.id);
                              }}
                              className="p-0.5 text-slate-400 hover:text-rose-600 shrink-0"
                              title="Remover visão salva"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Search & Actions aligned right on the exact same line */}
          <div className="flex items-center gap-1.5 flex-1 justify-end min-w-[200px]">
            <div className="relative flex-1 max-w-xs min-w-[140px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                placeholder="Buscar tarefa, código..."
                className="w-full rounded-lg border border-slate-200 pl-8 pr-2.5 py-1 text-[11px] focus:outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap ${
                showAdvancedFilters || hasActiveFilters
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Filtros</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSaveViewModal(true)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Bookmark className="w-3 h-3" />
              <span>Salvar</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setFilters(EMPTY_TASK_FILTERS);
                  setMultiSelectedDepts([]);
                  setSelectedSavedViewIds([]);
                }}
                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Limpar</span>
              </button>
            )}
          </div>
        </div>

        {/* Expanded Filter Bar */}
        {showAdvancedFilters && (
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <select
                value={filters.collaboratorId}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, collaboratorId: e.target.value }))
                }
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="todos">Colaborador: Todos</option>
                <option value="sem_responsavel">Sem responsável</option>
                {(store.colaboradores || [])
                  .filter((c) => c.status !== 'Desligado')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>

              <select
                value={filters.projectId}
                onChange={(e) => setFilters((f) => ({ ...f, projectId: e.target.value }))}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="todos">Projeto: Todos</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                value={filters.tagId}
                onChange={(e) => setFilters((f) => ({ ...f, tagId: e.target.value }))}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="todas">Tag: Todas</option>
                {tags.map((tg) => (
                  <option key={tg.id} value={tg.id}>
                    {tg.name}
                  </option>
                ))}
              </select>

              <select
                value={filters.priority}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    priority: e.target.value as 'todas' | GuieTaskPriority,
                  }))
                }
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="todas">Prioridade: Todas</option>
                <option value="urgente">Urgente</option>
                <option value="alta">Alta</option>
                <option value="media">Média</option>
                <option value="baixa">Baixa</option>
              </select>

              <select
                value={filters.status}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    status: e.target.value as 'todos' | GuieTaskStatus,
                  }))
                }
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="todos">Status: Todos</option>
                <option value="a_fazer">A Fazer</option>
                <option value="em_andamento">Em Andamento</option>
                <option value="em_revisao">Em Revisão</option>
                <option value="aguardando">Aguardando</option>
                <option value="concluida">Concluída</option>
              </select>

              <select
                value={filters.workGroup}
                onChange={(e) => setFilters((f) => ({ ...f, workGroup: e.target.value }))}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="todos">Grupo / Time: Todos</option>
                {workGroups.map((wg) => (
                  <option key={wg} value={wg}>
                    {wg}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">Período:</span>
                <input
                  type="date"
                  value={filters.periodStart}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, periodStart: e.target.value }))
                  }
                  className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-mono"
                />
                <span className="text-slate-400">até</span>
                <input
                  type="date"
                  value={filters.periodEnd}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, periodEnd: e.target.value }))
                  }
                  className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-mono"
                />
              </div>

              {(
                [
                  { key: 'onlyOverdue', label: 'Atrasadas' },
                  { key: 'onlyUrgent', label: 'Urgentes' },
                  { key: 'onlyUnassigned', label: 'Sem responsável' },
                  { key: 'onlyCollective', label: 'Coletivas / Time' },
                  { key: 'onlyPendingSubtasks', label: 'Com subtarefas pendentes' },
                ] as const
              ).map((chk) => (
                <label
                  key={chk.key}
                  className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={filters[chk.key]}
                    onChange={(e) =>
                      setFilters((f) => ({ ...f, [chk.key]: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>{chk.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Active Synchronized View */}
      {viewMode === 'kanban' ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <TaskKanbanView
            tasks={filteredTasks}
            tags={tags}
            projects={projects}
            currentUser={store.currentUser}
            funnelKey={activeFunnelKey}
            funnelLabel={activeFunnelLabel}
            columns={activeFunnelColumns}
            isCustomFunnel={isCustomFunnel}
            onSaveColumns={(cols) => store.saveTaskFunnelColumns(activeFunnelKey, cols)}
            onResetColumns={() => store.resetTaskFunnelColumns(activeFunnelKey)}
            onDeleteColumnAndMigrate={(removeKey, moveToKey, nextCols) =>
              store.deleteTaskFunnelColumnAndMigrate(
                activeFunnelKey,
                removeKey,
                moveToKey,
                nextCols
              )
            }
            onQuickCreateTask={(title, status) => {
              const today = getTodayIsoDate();
              const dept =
                activeFunnelKey === '__all__' ? departments[0] || 'Adm' : activeFunnelKey;
              store.addTask({
                title,
                status,
                priority: 'media',
                assignmentMode: 'individual',
                departments: [dept],
                primaryAssigneeIds: [store.currentUser.id],
                primaryAssigneeNames: [store.currentUser.name],
                participantIds: [],
                participantNames: [],
                tagIds: [],
                startDate: today,
                dueDate: today,
                estimatedMinutes: 60,
                dependencies: [],
                subtasks: [],
                comments: [],
                attachments: [],
                createdById: store.currentUser.id,
                createdByName: store.currentUser.name,
              });
              toast.success('Tarefa criada no funil!');
            }}
            onSelectTask={(id) => openTask(id, 'subtarefas')}
            onOpenTaskChat={(id) => openTask(id, 'comentarios')}
            onMoveStatus={(id, status, opts) => store.updateTask(id, { status }, opts)}
            onToggleTimer={(id) => {
              const res = store.toggleTaskTimer(
                id,
                store.currentUser.id,
                store.currentUser.name
              );
              toast.success(res.running ? 'Cronômetro iniciado!' : 'Cronômetro pausado e tempo registrado.');
            }}
          />
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto pb-4">
          {viewMode === 'lista' && (
            <TaskListView
              tasks={filteredTasks}
              tags={tags}
              projects={projects}
              departments={departments}
              colaboradores={store.colaboradores || []}
              currentUser={store.currentUser}
              onSelectTask={(id) => setSelectedTaskId(id)}
              onUpdateTask={(id, updates, opts) => store.updateTask(id, updates, opts)}
              onBatchUpdate={(ids, patch) => store.batchUpdateTasks(ids, patch)}
              onToggleSubtaskComplete={(taskId, subId, completed) =>
                store.updateSubtask(taskId, subId, { completed })
              }
              onToggleTimer={(taskId, subId) => {
                const res = store.toggleTaskTimer(
                  taskId,
                  store.currentUser.id,
                  store.currentUser.name,
                  subId
                );
                toast.success(res.running ? 'Cronômetro iniciado!' : 'Tempo salvo.');
              }}
            />
          )}

          {viewMode === 'calendario' && (
            <TaskCalendarView
              tasks={filteredTasks}
              onSelectTask={(id) => setSelectedTaskId(id)}
              onRescheduleTask={(id, updates, note) =>
                store.updateTask(id, updates, { historyNote: note })
              }
              onRescheduleSubtask={(taskId, subId, updates) =>
                store.updateSubtask(taskId, subId, updates)
              }
            />
          )}

          {viewMode === 'gantt' && (
            <TaskGanttView
              tasks={filteredTasks}
              projects={projects}
              onSelectTask={(id) => setSelectedTaskId(id)}
              onShiftTaskDates={(id, updates, note) =>
                store.updateTask(id, updates, { historyNote: note })
              }
              onShiftSubtaskDates={(taskId, subId, updates) =>
                store.updateSubtask(taskId, subId, updates)
              }
            />
          )}

          {viewMode === 'painel' && (
            <TaskManagementPanel
              tasks={filteredTasks}
              projects={projects}
              tags={tags}
              departments={departments}
              colaboradores={store.colaboradores || []}
              onSelectTask={(id) => setSelectedTaskId(id)}
            />
          )}
        </div>
      )}

      {/* Task Detail Modal */}
      {activeTask && (
        <TaskDetailModal
          task={activeTask}
          allTasks={tasks}
          tags={tags}
          projects={projects}
          departments={departments}
          colaboradores={store.colaboradores || []}
          currentUser={store.currentUser}
          funnelColumns={activeFunnelColumns}
          initialSection={selectedTaskInitialSection}
          onOpenTask={(id) => openTask(id, 'comentarios')}
          onClose={() => setSelectedTaskId(null)}
          onUpdateTask={(id, updates, opts) => store.updateTask(id, updates, opts)}
          onDeleteTask={(id) => store.deleteTask(id)}
          onAddSubtask={(taskId, sub, parentSubId) =>
            store.addSubtask(taskId, sub, parentSubId)
          }
          onUpdateSubtask={(taskId, subId, updates) =>
            store.updateSubtask(taskId, subId, updates)
          }
          onDeleteSubtask={(taskId, subId) => store.deleteSubtask(taskId, subId)}
          onToggleTimer={(taskId, userId, userName, subId) => {
            const res = store.toggleTaskTimer(taskId, userId, userName, subId);
            toast.success(res.running ? 'Cronômetro iniciado!' : 'Tempo registrado no colaborador.');
          }}
          onAddComment={(taskId, text, subId, meta) =>
            store.addTaskComment(taskId, text, subId, meta)
          }
          onAddAttachment={(taskId, att, subId) =>
            store.addTaskAttachment(taskId, att, subId)
          }
        />
      )}

      {/* New Task Modal */}
      {showNewTaskModal && (
        <NewTaskModal
          departments={departments}
          projects={projects}
          tags={tags}
          colaboradores={store.colaboradores || []}
          allTasks={tasks}
          currentUser={store.currentUser}
          defaultDepartment={filters.department}
          onClose={() => setShowNewTaskModal(false)}
          onCreateTask={(data) => store.addTask(data)}
        />
      )}

      {/* Save View Modal */}
      {showSaveViewModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCurrentView}
            className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Salvar Visão Atual</h3>
              <button
                type="button"
                onClick={() => setShowSaveViewModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nome da Visão
              </label>
              <input
                type="text"
                required
                value={newViewName}
                onChange={(e) => setNewViewName(e.target.value)}
                placeholder="Ex: Minhas Entregas da Semana"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSaveViewModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                Salvar Visão
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tags Manager Modal */}
      {showTagsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Etiquetas (Tags) Personalizadas</h3>
              <button
                type="button"
                onClick={() => setShowTagsModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddTag} className="flex gap-2">
              <input
                type="color"
                value={newTagColor}
                onChange={(e) => setNewTagColor(e.target.value)}
                className="w-10 h-9 rounded-lg border border-slate-200 p-0.5 cursor-pointer"
              />
              <input
                type="text"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="Nova etiqueta (ex: Pós-Venda, Auditoria)..."
                className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                Criar Tag
              </button>
            </form>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
              {tags.map((tg) => (
                <div key={tg.id} className="py-2 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 font-medium text-slate-800">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: tg.color }}
                    />
                    <span>{tg.name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => store.deleteTaskTag(tg.id)}
                    className="text-slate-400 hover:text-rose-600"
                    title="Remover tag"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Projects Manager Modal */}
      {showProjectsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Projetos & Iniciativas</h3>
              <button
                type="button"
                onClick={() => setShowProjectsModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddProject} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={newProjName}
                onChange={(e) => setNewProjName(e.target.value)}
                placeholder="Nome do projeto..."
                className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              />
              <select
                value={newProjDept}
                onChange={(e) => setNewProjDept(e.target.value)}
                className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs bg-white"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <div className="flex gap-1.5">
                <input
                  type="color"
                  value={newProjColor}
                  onChange={(e) => setNewProjColor(e.target.value)}
                  className="w-9 h-8 rounded-lg border border-slate-200 p-0.5"
                />
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                >
                  Criar
                </button>
              </div>
            </form>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
              {projects.map((p) => (
                <div key={p.id} className="py-2 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 truncate">{p.name}</p>
                      <p className="text-[11px] text-slate-500">{p.department}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => store.deleteTaskProject(p.id)}
                    className="text-slate-400 hover:text-rose-600 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Custom Departments Modal */}
      {showDeptsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Departamentos & Setores</h3>
              <button
                type="button"
                onClick={() => setShowDeptsModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddDepartment} className="flex gap-2">
              <input
                type="text"
                value={newDeptName}
                onChange={(e) => setNewDeptName(e.target.value)}
                placeholder="Novo setor (ex: Núcleo de Eventos)..."
                className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                Adicionar
              </button>
            </form>

            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
              {departments.map((d) => {
                const isCustom = (store.taskDepartments || []).includes(d);
                return (
                  <div key={d} className="py-2 flex items-center justify-between">
                    <span className="font-medium text-slate-800">{d}</span>
                    {isCustom ? (
                      <button
                        type="button"
                        onClick={() => store.deleteTaskDepartment(d)}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span className="text-[10.5px] text-slate-400">Padrão / RH</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
