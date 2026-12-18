import React, { useMemo, useState } from 'react';
import { ClassItem, Student, Course, Teacher, Room, Colaborador, SchoolInfo } from '../../../types';
import {
  BookOpen,
  Calendar,
  MapPin,
  User,
  Users,
  PlusCircle,
  Trash2,
  Edit,
  X,
  Save,
  Search,
  Check,
  AlertTriangle,
  LayoutGrid,
  List,
  ArrowRightLeft,
  ClipboardList,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '../../shared/ConfirmDialog';
import { ManualAttendanceTab } from './ManualAttendanceTab';
import { formatSafeDateBRL } from '../../../utils/contractEngine';
import {
  WEEKDAY_CANONICAL_NAMES,
  WEEKDAY_FULL_LABELS,
  WEEKDAY_SHORT_NAMES,
  extractClassWeekdayIndices,
  extractStartMinutes,
  formatRoomList,
  formatShortScheduleDays,
  getPrimaryWeekdayIndex,
  parseRoomList,
  sortClassesByWeekday,
  sortScheduleDays,
} from '../../../utils/classSorting';

interface Props {
  classes: ClassItem[];
  students: Student[];
  courses?: Course[];
  teachers?: Teacher[];
  colaboradores?: Colaborador[];
  rooms?: Room[];
  schoolInfo: SchoolInfo;
  onAddNewClass: () => void;
  onOpenStudentDetails: (student: Student) => void;
  onTransferStudent?: (student: Student) => void;
  onDeleteClass: (id: string) => void;
  onUpdateClass?: (id: string, updates: Partial<ClassItem>) => void;
}

const ALL_DAYS = [...WEEKDAY_CANONICAL_NAMES];

export const ClassesTab: React.FC<Props> = ({
  classes,
  students,
  courses = [],
  teachers = [],
  colaboradores = [],
  rooms = [],
  schoolInfo,
  onAddNewClass,
  onOpenStudentDetails,
  onTransferStudent,
  onDeleteClass,
  onUpdateClass,
}) => {
  const sortedClasses = useMemo(() => sortClassesByWeekday(classes), [classes]);
  const [subTab, setSubTab] = useState<'turmas' | 'chamada'>('turmas');
  const [attendanceClassFilter, setAttendanceClassFilter] = useState<string>('all');
  const [selectedClassId, setSelectedClassId] = useState<string>(sortedClasses[0]?.id || '');
  const [weekdayFilter, setWeekdayFilter] = useState<number | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'lista'>('cards');
  const [editingClass, setEditingClass] = useState<ClassItem | null>(null);
  const [classPendingDelete, setClassPendingDelete] = useState<ClassItem | null>(null);

  // Edit form state
  const [editName, setEditName] = useState('');
  const [editCourseId, setEditCourseId] = useState('');
  const [editTeacherId, setEditTeacherId] = useState('');
  const [editRooms, setEditRooms] = useState<string[]>([]);
  const [editScheduleDays, setEditScheduleDays] = useState<string[]>([]);
  const [editScheduleTime, setEditScheduleTime] = useState('');
  const [editMaxCapacity, setEditMaxCapacity] = useState(16);
  const [editStatus, setEditStatus] = useState<ClassItem['status']>('Aberta');

  const registeredTeachers = useMemo(() => {
    return teachers.filter((t) => {
      const colab = colaboradores.find(
        (c) =>
          c.teacherId === t.id ||
          (c.email && t.email && c.email.toLowerCase() === t.email.toLowerCase()) ||
          c.name.trim().toLowerCase() === t.name.trim().toLowerCase()
      );
      return !colab || colab.status !== 'Desligado';
    });
  }, [teachers, colaboradores]);

  const isTeacherFreelancer = (t: Teacher) => {
    const colab = colaboradores.find(
      (c) =>
        c.teacherId === t.id ||
        (c.email && t.email && c.email.toLowerCase() === t.email.toLowerCase()) ||
        c.name.trim().toLowerCase() === t.name.trim().toLowerCase()
    );
    if (!colab) return false;
    return (
      colab.contractType === 'Freelancer' ||
      colab.role === 'freelancer' ||
      (Array.isArray(colab.secondaryRoles) && colab.secondaryRoles.includes('freelancer')) ||
      (Array.isArray(colab.funcoes) &&
        colab.funcoes.some((f) => f.role === 'freelancer' || f.contractType === 'Freelancer'))
    );
  };

  const weekdayCounts = useMemo(() => {
    const counts = new Map<number, number>();
    sortedClasses.forEach((cls) => {
      const indices = extractClassWeekdayIndices(cls);
      indices.forEach((idx) => {
        counts.set(idx, (counts.get(idx) || 0) + 1);
      });
    });
    return counts;
  }, [sortedClasses]);

  const filteredClasses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedClasses.filter((cls) => {
      if (weekdayFilter !== 'all') {
        const indices = extractClassWeekdayIndices(cls);
        if (!indices.includes(weekdayFilter)) return false;
      }
      if (!q) return true;
      return (
        (cls.name || '').toLowerCase().includes(q) ||
        (cls.courseName || '').toLowerCase().includes(q) ||
        (cls.teacherName || '').toLowerCase().includes(q) ||
        (cls.room || '').toLowerCase().includes(q) ||
        (cls.scheduleTime || '').toLowerCase().includes(q) ||
        formatShortScheduleDays(cls).toLowerCase().includes(q)
      );
    });
  }, [sortedClasses, weekdayFilter, searchTerm]);

  const groupedByWeekday = useMemo(() => {
    if (weekdayFilter !== 'all') {
      const sortedForDay = [...filteredClasses].sort((a, b) => {
        const diff = extractStartMinutes(a.scheduleTime) - extractStartMinutes(b.scheduleTime);
        if (diff !== 0) return diff;
        return (a.name || '').localeCompare(b.name || '', 'pt-BR', { sensitivity: 'base' });
      });
      return [
        {
          dayIndex: weekdayFilter,
          shortLabel: WEEKDAY_SHORT_NAMES[weekdayFilter] || 'Dia',
          title: WEEKDAY_FULL_LABELS[weekdayFilter] || 'Turmas do dia',
          items: sortedForDay,
        },
      ].filter((g) => g.items.length > 0);
    }

    const groups = new Map<number, ClassItem[]>();
    filteredClasses.forEach((cls) => {
      const primary = getPrimaryWeekdayIndex(cls);
      const list = groups.get(primary) || [];
      list.push(cls);
      groups.set(primary, list);
    });

    return Array.from(groups.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([dayIndex, items]) => ({
        dayIndex,
        shortLabel: dayIndex >= 0 && dayIndex <= 6 ? WEEKDAY_SHORT_NAMES[dayIndex] : 'Sem dia',
        title:
          dayIndex >= 0 && dayIndex <= 6
            ? WEEKDAY_FULL_LABELS[dayIndex]
            : 'Outros / Sem dia definido',
        items,
      }));
  }, [filteredClasses, weekdayFilter]);

  const selectedClass =
    sortedClasses.find((c) => c.id === selectedClassId) ||
    filteredClasses[0] ||
    sortedClasses[0];
  const enrolledStudents = selectedClass
    ? students.filter((s) => selectedClass.enrolledStudentIds.includes(s.id))
    : [];

  const handleOpenEdit = (cls: ClassItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingClass(cls);
    setEditName(cls.name);
    setEditCourseId(cls.courseId);
    const matchedTeacher =
      registeredTeachers.find((t) => t.id === cls.teacherId) ||
      registeredTeachers.find(
        (t) => t.name.trim().toLowerCase() === (cls.teacherName || '').trim().toLowerCase()
      );
    setEditTeacherId(matchedTeacher?.id || '');
    setEditRooms(parseRoomList(cls.room, cls.rooms));
    setEditScheduleDays(cls.scheduleDays || []);
    setEditScheduleTime(cls.scheduleTime);
    setEditMaxCapacity(cls.maxCapacity);
    setEditStatus(cls.status);
  };

  const handleToggleDay = (day: string) => {
    setEditScheduleDays((prev) => {
      const next = prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day];
      return sortScheduleDays(next);
    });
  };

  const handleToggleEditRoom = (roomName: string) => {
    setEditRooms((prev) =>
      prev.includes(roomName) ? prev.filter((item) => item !== roomName) : [...prev, roomName]
    );
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClass || !onUpdateClass) return;

    const selectedTeacher = registeredTeachers.find((t) => t.id === editTeacherId);
    if (!selectedTeacher) {
      toast.error(
        'Selecione um professor cadastrado no sistema (inclusive Freelancer cadastrado como professor).'
      );
      return;
    }

    if (rooms.length > 0 && editRooms.length === 0) {
      toast.error('Selecione pelo menos uma sala para a turma.');
      return;
    }

    const matchedCourse = courses.find((c) => c.id === editCourseId);
    const orderedDays = sortScheduleDays(
      editScheduleDays.length > 0 ? editScheduleDays : editingClass.scheduleDays
    );

    try {
      onUpdateClass(editingClass.id, {
        name: editName,
        courseId: editCourseId,
        courseName: matchedCourse ? matchedCourse.name : editingClass.courseName,
        teacherId: selectedTeacher.id,
        teacherName: selectedTeacher.name,
        rooms: editRooms,
        room: editRooms.length > 0 ? formatRoomList(editRooms) : editingClass.room,
        scheduleDays: orderedDays,
        scheduleTime: editScheduleTime,
        maxCapacity: editMaxCapacity,
        status: editStatus,
      });

      toast.success(`Turma "${editName}" atualizada com sucesso!`);
      setEditingClass(null);
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível salvar as alterações da turma.');
    }
  };

  const subTabSwitcher = (
    <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/80 text-xs">
      <button
        type="button"
        onClick={() => setSubTab('turmas')}
        className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition ${
          subTab === 'turmas'
            ? 'bg-white text-indigo-700 shadow-2xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <BookOpen className="w-3.5 h-3.5" />
        <span>Turmas e Horários</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setAttendanceClassFilter('all');
          setSubTab('chamada');
        }}
        className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition ${
          subTab === 'chamada'
            ? 'bg-white text-indigo-700 shadow-2xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <ClipboardList className="w-3.5 h-3.5" />
        <span>Lista de chamada</span>
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      {subTab === 'chamada' ? (
        <ManualAttendanceTab
          key={`attendance-${attendanceClassFilter}`}
          classes={classes}
          students={students}
          schoolInfo={schoolInfo}
          onOpenStudentDetails={onOpenStudentDetails}
          initialClassFilter={attendanceClassFilter}
          headerAction={subTabSwitcher}
        />
      ) : (
      <>
      {/* Top Banner + Weekday Filter */}
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-600" />
              Gestão de Turmas e Horários
            </h2>
            <p className="text-xs text-slate-500">
              {sortedClasses.length} turmas organizadas por dia da semana (Seg, Ter, Qua...) e horário
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {subTabSwitcher}

            {/* Toggle Cards / Lista */}
            <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/80 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition ${
                  viewMode === 'cards'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('lista')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition ${
                  viewMode === 'lista'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Lista</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar turma, curso ou horário..."
                className="pl-8 pr-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500 w-56"
              />
            </div>

            <button
              onClick={onAddNewClass}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-2 shadow-xs transition"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Nova Turma</span>
            </button>
          </div>
        </div>

        {/* Segmented Day-of-Week Selector */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/80 text-xs">
          <button
            type="button"
            onClick={() => setWeekdayFilter('all')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition flex items-center gap-1.5 ${
              weekdayFilter === 'all'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Todos os dias</span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700">
              {sortedClasses.length}
            </span>
          </button>

          {WEEKDAY_SHORT_NAMES.map((shortName, idx) => {
            const count = weekdayCounts.get(idx) || 0;
            const active = weekdayFilter === idx;
            return (
              <button
                key={shortName}
                type="button"
                onClick={() => setWeekdayFilter(idx)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition flex items-center gap-1.5 ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : count > 0
                    ? 'text-slate-700 hover:bg-white/70'
                    : 'text-slate-400 hover:bg-white/40'
                }`}
              >
                <span>{shortName}</span>
                {count > 0 && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      active ? 'bg-indigo-500 text-white' : 'bg-slate-200/70 text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Class Sections Grouped by Weekday */}
      {groupedByWeekday.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          Nenhuma turma encontrada para o filtro selecionado.
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByWeekday.map((group) => (
            <div key={`group-${group.dayIndex}`} className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold uppercase tracking-wide">
                    {group.shortLabel}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">{group.title}</h3>
                </div>
                <span className="text-xs font-medium text-slate-500">
                  {group.items.length} {group.items.length === 1 ? 'turma' : 'turmas'}
                </span>
              </div>

              {viewMode === 'cards' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                  {group.items.map((cls) => {
                    const isSelected = cls.id === selectedClass?.id;
                    const occupancy = Math.round(
                      (cls.enrolledStudentIds.length / Math.max(1, cls.maxCapacity)) * 100
                    );
                    const shortDays = formatShortScheduleDays(cls);

                    return (
                      <div
                        key={cls.id}
                        onClick={() => setSelectedClassId(cls.id)}
                        className={`p-4 sm:p-5 sm:aspect-square min-h-[220px] rounded-2xl border cursor-pointer transition shadow-xs relative group flex flex-col justify-between gap-3 ${
                          isSelected
                            ? 'bg-indigo-50/75 border-indigo-400 ring-2 ring-indigo-500/20'
                            : 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-slate-50/60'
                        }`}
                      >
                        {/* Topo: Código, Status, Editar e Curso */}
                        <div className="space-y-2 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-extrabold text-slate-900 text-base tracking-tight leading-tight truncate">
                              {cls.name}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${
                                  cls.status === 'Lotada'
                                    ? 'bg-rose-100 text-rose-800'
                                    : cls.status === 'Aberta'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-indigo-100 text-indigo-800'
                                }`}
                              >
                                {cls.status}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => handleOpenEdit(cls, e)}
                                className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-100/60 rounded-lg transition shrink-0"
                                title="Editar Turma"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setClassPendingDelete(cls);
                                }}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-100/70 rounded-lg transition shrink-0"
                                title="Excluir Turma"
                                aria-label={`Excluir turma ${cls.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <p
                            className="text-xs font-semibold text-indigo-700 bg-indigo-50/90 border border-indigo-100 px-2 py-1 rounded-lg line-clamp-2 leading-snug"
                            title={cls.courseName}
                          >
                            {cls.courseName}
                          </p>
                        </div>

                        {/* Meio: Dia/Horário, Professor e Sala */}
                        <div className="space-y-1.5 text-[11.5px] text-slate-600 min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold text-indigo-950 truncate">
                            <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <span className="truncate">
                              {shortDays || 'Sem dias'} • {cls.scheduleTime}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 truncate">
                            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{cls.teacherName}</span>
                          </div>
                          <div className="flex items-center gap-1.5 truncate">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{cls.room}</span>
                          </div>
                        </div>

                        {/* Rodapé: Ocupação e Barra */}
                        <div className="pt-2.5 border-t border-slate-200/70 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-slate-500 font-medium">Ocupação</span>
                            <span className="font-bold text-slate-800 whitespace-nowrap">
                              {cls.enrolledStudentIds.length}/{cls.maxCapacity} ({occupancy}%)
                            </span>
                          </div>

                          <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                occupancy >= 90
                                  ? 'bg-rose-500'
                                  : occupancy >= 60
                                  ? 'bg-indigo-600'
                                  : 'bg-emerald-500'
                              }`}
                              style={{ width: `${Math.min(occupancy, 100)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto subtle-scrollbar">
                    <table className="w-full text-left text-xs text-slate-700 min-w-[780px]">
                      <thead className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-4">Turma</th>
                          <th className="py-2.5 px-4">Curso</th>
                          <th className="py-2.5 px-4">Dias &amp; Horário</th>
                          <th className="py-2.5 px-4">Professor</th>
                          <th className="py-2.5 px-4">Sala(s)</th>
                          <th className="py-2.5 px-4">Ocupação</th>
                          <th className="py-2.5 px-4">Status</th>
                          <th className="py-2.5 px-4 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {group.items.map((cls) => {
                          const isSelected = cls.id === selectedClass?.id;
                          const occupancy = Math.round(
                            (cls.enrolledStudentIds.length / Math.max(1, cls.maxCapacity)) * 100
                          );
                          const shortDays = formatShortScheduleDays(cls);
                          return (
                            <tr
                              key={cls.id}
                              onClick={() => setSelectedClassId(cls.id)}
                              className={`cursor-pointer transition ${
                                isSelected ? 'bg-indigo-50/70' : 'hover:bg-slate-50/80'
                              }`}
                            >
                              <td className="py-2.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                                {cls.name}
                              </td>
                              <td className="py-2.5 px-4 font-medium text-indigo-700">
                                {cls.courseName}
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-slate-800">
                                {shortDays || 'Sem dias'} • {cls.scheduleTime}
                              </td>
                              <td className="py-2.5 px-4">{cls.teacherName}</td>
                              <td className="py-2.5 px-4 text-slate-600">{cls.room}</td>
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-semibold text-slate-800">
                                    {cls.enrolledStudentIds.length}/{cls.maxCapacity} ({occupancy}%)
                                  </span>
                                  <div className="w-16 bg-slate-200 h-1.5 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        occupancy >= 90
                                          ? 'bg-rose-500'
                                          : occupancy >= 60
                                          ? 'bg-indigo-600'
                                          : 'bg-emerald-500'
                                      }`}
                                      style={{ width: `${Math.min(occupancy, 100)}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                <span
                                  className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${
                                    cls.status === 'Lotada'
                                      ? 'bg-rose-100 text-rose-800'
                                      : cls.status === 'Aberta'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-indigo-100 text-indigo-800'
                                  }`}
                                >
                                  {cls.status}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={(e) => handleOpenEdit(cls, e)}
                                    className="px-2.5 py-1 bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-700 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition"
                                  >
                                    <Edit className="w-3 h-3" />
                                    <span>Editar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setClassPendingDelete(cls);
                                    }}
                                    className="p-1.5 bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-600 rounded-lg transition"
                                    title="Excluir Turma"
                                    aria-label={`Excluir turma ${cls.name}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Selected Class Detail Panel */}
      {selectedClass && (
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <div className="flex items-center space-x-3">
                <h3 className="text-lg font-bold text-slate-900">
                  {selectedClass.name} - Detalhes da Turma
                </h3>
                <span className="px-2.5 py-0.5 bg-indigo-100 text-indigo-800 font-semibold text-xs rounded-full">
                  {selectedClass.courseName}
                </span>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                    selectedClass.status === 'Lotada'
                      ? 'bg-rose-100 text-rose-800'
                      : selectedClass.status === 'Aberta'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-indigo-100 text-indigo-800'
                  }`}
                >
                  {selectedClass.status}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Professor: <strong>{selectedClass.teacherName}</strong> • {selectedClass.room} • {selectedClass.scheduleDays.join(', ')} às {selectedClass.scheduleTime}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAttendanceClassFilter(selectedClass.id);
                  setSubTab('chamada');
                }}
                className="px-3.5 py-1.5 text-xs text-slate-700 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 rounded-lg flex items-center space-x-1.5 font-semibold transition"
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Lista de chamada</span>
              </button>
              <button
                onClick={() => handleOpenEdit(selectedClass)}
                className="px-3.5 py-1.5 text-xs text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg flex items-center space-x-1.5 font-semibold transition"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Editar Turma</span>
              </button>
              <button
                onClick={() => setClassPendingDelete(selectedClass)}
                className="px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg flex items-center space-x-1.5 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Excluir Turma</span>
              </button>
            </div>
          </div>

          {/* Enrolled Students Table in this class */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-indigo-600" />
                Alunos Matriculados nesta Turma ({enrolledStudents.length})
              </h4>
              <span className="text-xs text-slate-400">
                Capacidade: {selectedClass.enrolledStudentIds.length} / {selectedClass.maxCapacity}
              </span>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                  <tr>
                    <th className="p-3">Aluno</th>
                    <th className="p-3">Telefone</th>
                    <th className="p-3">Data Matrícula</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {enrolledStudents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-400">
                        Nenhum aluno matriculado nesta turma ainda.
                      </td>
                    </tr>
                  ) : (
                    enrolledStudents.map((s) => {
                      const effectiveStatus = s.status || 'Ativo';
                      return (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="p-3 font-semibold text-slate-900">{s.name}</td>
                        <td className="p-3 text-slate-600">{s.phone || '—'}</td>
                        <td className="p-3 text-slate-600">
                          {formatSafeDateBRL(s.enrollmentDate)}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              effectiveStatus === 'Ativo'
                                ? 'bg-emerald-100 text-emerald-800'
                                : effectiveStatus === 'Suspenso'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : effectiveStatus === 'Cancelado'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {effectiveStatus === 'Suspenso' ? 'Suspenso (Inadimplência)' : effectiveStatus}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {onTransferStudent && s.status !== 'Cancelado' && (
                              <button
                                type="button"
                                onClick={() => onTransferStudent(s)}
                                className="px-2.5 py-1 text-xs bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded font-medium inline-flex items-center gap-1 transition"
                                title="Transferir aluno para outra turma"
                              >
                                <ArrowRightLeft className="w-3 h-3" />
                                <span>Transferir</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenStudentDetails(s)}
                              className="px-2.5 py-1 text-xs bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 rounded font-medium transition"
                            >
                              Ver Ficha
                            </button>
                          </div>
                        </td>
                      </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      </>
      )}

      {/* Edit Class Modal */}
      {editingClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 my-8">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Edit className="w-4 h-4 text-indigo-400" />
                <h3 className="font-bold text-sm">Editar Turma: {editingClass.name}</h3>
              </div>
              <button
                onClick={() => setEditingClass(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nome / Código da Turma *</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                    required
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Status da Turma</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                  >
                    <option value="Aberta">Aberta (Aceitando Matrículas)</option>
                    <option value="Em Andamento">Em Andamento</option>
                    <option value="Lotada">Lotada</option>
                    <option value="Concluída">Concluída</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Curso Vinculado</label>
                  <select
                    value={editCourseId}
                    onChange={(e) => setEditCourseId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Professor Responsável * (cadastrados, incl. Freelancer)
                  </label>
                  <select
                    value={editTeacherId}
                    onChange={(e) => setEditTeacherId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    required
                  >
                    <option value="">Selecione um professor cadastrado...</option>
                    {registeredTeachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                        {isTeacherFreelancer(t) ? ' • Freelancer' : ''} ({t.specialty || 'Docente'})
                      </option>
                    ))}
                  </select>
                  {!editTeacherId && editingClass.teacherName && (
                    <p className="mt-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Professor anterior ({editingClass.teacherName}) não está cadastrado. Escolha um professor cadastrado.
                      </span>
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-medium text-slate-700">
                      Salas / Ambientes * (selecione uma ou mais)
                    </label>
                    <span className="text-[10px] font-semibold text-indigo-600">
                      {editRooms.length} selecionada(s)
                    </span>
                  </div>
                  {rooms.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 p-2.5 border border-slate-300 rounded-lg bg-slate-50/70 max-h-32 overflow-y-auto">
                      {rooms.map((r) => {
                        const active = editRooms.includes(r.name);
                        return (
                          <button
                            key={`edit-room-${r.id}`}
                            type="button"
                            onClick={() => handleToggleEditRoom(r.name)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition ${
                              active
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                            }`}
                          >
                            {active ? <Check className="w-3 h-3" /> : <MapPin className="w-3 h-3 text-slate-400" />}
                            <span>{r.name}</span>
                          </button>
                        );
                      })}
                      {editRooms
                        .filter((rn) => !rooms.some((r) => r.name === rn))
                        .map((legacyRoom) => (
                          <button
                            key={`legacy-room-${legacyRoom}`}
                            type="button"
                            onClick={() => handleToggleEditRoom(legacyRoom)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold bg-amber-100 text-amber-900 border-amber-300"
                            title="Sala legada — clique para remover"
                          >
                            <span>{legacyRoom}</span>
                            <X className="w-3 h-3" />
                          </button>
                        ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                      Cadastre salas em Conf. da Escola para selecionar ambientes.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Capacidade Máxima (Vagas)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={editMaxCapacity}
                    onChange={(e) => setEditMaxCapacity(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Dias de Aula</label>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {ALL_DAYS.map((day) => {
                    const checked = editScheduleDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => handleToggleDay(day)}
                        className={`py-2 px-2 rounded-lg text-center font-semibold text-xs border transition ${
                          checked
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {day.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Horário das Aulas</label>
                <input
                  type="text"
                  value={editScheduleTime}
                  onChange={(e) => setEditScheduleTime(e.target.value)}
                  placeholder="Ex: 19:00 - 20:30 ou Sábados 08:30 - 12:00"
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    const target = editingClass;
                    setEditingClass(null);
                    setClassPendingDelete(target);
                  }}
                  className="px-3.5 py-2 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl font-semibold flex items-center gap-1.5 transition"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Excluir Turma</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingClass(null)}
                    className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl font-medium transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs flex items-center gap-1.5 transition"
                  >
                    <Save className="w-4 h-4" />
                    <span>Salvar Alterações</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(classPendingDelete)}
        title="Excluir turma"
        message={
          classPendingDelete
            ? (() => {
                const linkedCount = students.filter(
                  (s) =>
                    classPendingDelete.enrolledStudentIds.includes(s.id) ||
                    s.classId === classPendingDelete.id ||
                    (Array.isArray(s.enrolledCourses) &&
                      s.enrolledCourses.some((ec) => ec.classId === classPendingDelete.id))
                ).length;
                return linkedCount > 0
                  ? `Tem certeza que deseja excluir a turma "${classPendingDelete.name}"? Os ${linkedCount} aluno(s) cadastrado(s) nesta turma não serão removidos e ficarão sem turma.`
                  : `Tem certeza que deseja excluir a turma "${classPendingDelete.name}"? Caso existam alunos vinculados, eles permanecerão cadastrados e ficarão sem turma.`;
              })()
            : ''
        }
        confirmLabel="Sim, excluir turma"
        variant="danger"
        onConfirm={() => {
          if (classPendingDelete) {
            const deleted = classPendingDelete;
            onDeleteClass(deleted.id);
            if (selectedClassId === deleted.id) {
              setSelectedClassId('');
            }
            toast.success(`Turma "${deleted.name}" excluída. Os alunos vinculados ficaram sem turma.`);
          }
          setClassPendingDelete(null);
        }}
        onCancel={() => setClassPendingDelete(null)}
      />
    </div>
  );
};
