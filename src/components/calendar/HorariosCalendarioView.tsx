import React, { useState, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Clock,
  MapPin,
  User,
  Users,
  BookOpen,
  Filter,
  Search,
  List,
  Grid,
  Sparkles,
  AlertCircle,
  Tag,
  CheckCircle2,
  Trash2,
  X,
  FileText,
  Repeat,
} from 'lucide-react';
import { ClassItem, SchoolCalendarEvent } from '../../types';
import { useSchoolStore } from '../../services/store';

interface Props {
  classes?: ClassItem[];
  events?: SchoolCalendarEvent[];
  compact?: boolean;
  onNavigateToClass?: (classId: string) => void;
}

type ViewMode = 'tabela' | 'semana' | 'lista';

const WEEKDAYS = [
  { short: 'Dom', full: 'Domingo', key: 'Domingo' },
  { short: 'Seg', full: 'Segunda-feira', key: 'Segunda' },
  { short: 'Ter', full: 'Terça-feira', key: 'Terça' },
  { short: 'Qua', full: 'Quarta-feira', key: 'Quarta' },
  { short: 'Qui', full: 'Quinta-feira', key: 'Quinta' },
  { short: 'Sex', full: 'Sexta-feira', key: 'Sexta' },
  { short: 'Sáb', full: 'Sábado', key: 'Sábado' },
];

export function HorariosCalendarioView({ compact = false, onNavigateToClass }: Props) {
  const store = useSchoolStore();
  const classes = store.classes || [];
  const events = store.events || [];

  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [viewMode, setViewMode] = useState<ViewMode>('tabela');
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all'); // all, aulas, eventos
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [isAddEventOpen, setIsAddEventOpen] = useState(false);
  const [selectedItemDetail, setSelectedItemDetail] = useState<{
    type: 'class' | 'event';
    item: any;
    dateStr: string;
  } | null>(null);

  // New Event Form
  const [newEvent, setNewEvent] = useState<Omit<SchoolCalendarEvent, 'id'>>({
    title: '',
    date: new Date().toISOString().split('T')[0],
    startTime: '09:00',
    endTime: '10:30',
    type: 'evento',
    classId: '',
    className: '',
    room: 'Sala 01 - Oxford Room',
    teacherName: 'Dra. Helena Cavalcanti',
    color: 'amber',
    description: '',
    audience: 'todos',
    isRecurring: false,
  });

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  // Navigation handlers
  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Month Title (e.g., "Outubro 2026")
  const monthTitle = useMemo(() => {
    const formatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
    const formatted = formatter.format(currentDate);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, [currentDate]);

  // Calendar Grid Days Calculation
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    const firstDayWeekday = firstDayOfMonth.getDay(); // 0 is Sunday
    const daysInMonth = lastDayOfMonth.getDate();

    // Previous month days to pad
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    const days: Array<{
      date: Date;
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      weekdayKey: string;
    }> = [];

    const todayStr = new Date().toISOString().split('T')[0];

    // Pad previous month days
    for (let i = firstDayWeekday - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLastDay - i);
      const dateStr = d.toISOString().split('T')[0];
      days.push({
        date: d,
        dateStr,
        dayNumber: prevMonthLastDay - i,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        weekdayKey: WEEKDAYS[d.getDay()].key,
      });
    }

    // Current month days
    for (let i = 1; i <= daysInMonth; i++) {
      const d = new Date(year, month, i);
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      days.push({
        date: d,
        dateStr,
        dayNumber: i,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        weekdayKey: WEEKDAYS[d.getDay()].key,
      });
    }

    // Pad next month days to complete 35 or 42 cells (multiple of 7)
    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      const dateStr = d.toISOString().split('T')[0];
      days.push({
        date: d,
        dateStr,
        dayNumber: i,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        weekdayKey: WEEKDAYS[d.getDay()].key,
      });
    }

    return days;
  }, [year, month]);

  // Match Classes for each Day based on scheduleDays
  const getDaySchedule = (weekdayKey: string, dateStr: string) => {
    // 1. Fixed Classes on this weekday
    const matchedClasses = classes
      .filter((c) => {
        if (selectedClassId !== 'all' && c.id !== selectedClassId) return false;
        if (selectedType === 'eventos') return false;

        // Check if class meets on this weekday
        const meetsOnDay = (c.scheduleDays || []).some((day) =>
          day.toLowerCase().includes(weekdayKey.toLowerCase().slice(0, 3))
        );
        if (!meetsOnDay) return false;

        // Check date range if specified
        if (c.startDate && dateStr < c.startDate) return false;
        if (c.endDate && dateStr > c.endDate) return false;

        // Filter search term
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const matchName = c.name.toLowerCase().includes(q);
          const matchCourse = c.courseName.toLowerCase().includes(q);
          const matchRoom = (c.room || '').toLowerCase().includes(q);
          const matchTeacher = (c.teacherName || '').toLowerCase().includes(q);
          if (!matchName && !matchCourse && !matchRoom && !matchTeacher) return false;
        }

        return true;
      })
      .map((c) => ({
        type: 'class' as const,
        id: `class-${c.id}-${dateStr}`,
        rawId: c.id,
        title: c.name,
        subtitle: `${c.courseName} • ${c.room}`,
        time: c.scheduleTime,
        teacher: c.teacherName,
        room: c.room,
        color: 'sky',
        isRecurring: true,
        item: c,
      }));

    // 2. Scheduled Events on this exact date
    const matchedEvents = events
      .filter((e) => {
        if (e.date !== dateStr) return false;
        if (selectedClassId !== 'all' && e.classId && e.classId !== selectedClassId) return false;
        if (selectedType === 'aulas') return false;

        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const matchTitle = e.title.toLowerCase().includes(q);
          const matchDesc = (e.description || '').toLowerCase().includes(q);
          const matchRoom = (e.room || '').toLowerCase().includes(q);
          if (!matchTitle && !matchDesc && !matchRoom) return false;
        }

        return true;
      })
      .map((e) => ({
        type: 'event' as const,
        id: e.id,
        rawId: e.id,
        title: e.title,
        subtitle: `${e.type.toUpperCase()} • ${e.room || 'Geral'}`,
        time: e.endTime ? `${e.startTime} - ${e.endTime}` : e.startTime,
        teacher: e.teacherName || 'Coordenação',
        room: e.room,
        color: e.color || 'amber',
        isRecurring: !!e.isRecurring,
        item: e,
      }));

    // Combine and sort by time
    return [...matchedClasses, ...matchedEvents].sort((a, b) => a.time.localeCompare(b.time));
  };

  // Color helper for badges and chips
  const getColorStyles = (color?: string, isClass?: boolean) => {
    if (isClass) {
      return {
        bg: 'bg-sky-100/90 text-sky-900 border-sky-300 hover:bg-sky-200',
        dot: 'bg-sky-600',
        badge: 'bg-sky-500 text-white',
      };
    }
    switch (color) {
      case 'amber':
        return {
          bg: 'bg-amber-100/95 text-amber-950 border-amber-300 hover:bg-amber-200',
          dot: 'bg-amber-600',
          badge: 'bg-amber-500 text-white',
        };
      case 'rose':
        return {
          bg: 'bg-rose-100/95 text-rose-950 border-rose-300 hover:bg-rose-200',
          dot: 'bg-rose-600',
          badge: 'bg-rose-500 text-white',
        };
      case 'purple':
        return {
          bg: 'bg-purple-100/95 text-purple-950 border-purple-300 hover:bg-purple-200',
          dot: 'bg-purple-600',
          badge: 'bg-purple-500 text-white',
        };
      case 'emerald':
        return {
          bg: 'bg-emerald-100/95 text-emerald-950 border-emerald-300 hover:bg-emerald-200',
          dot: 'bg-emerald-600',
          badge: 'bg-emerald-500 text-white',
        };
      case 'indigo':
        return {
          bg: 'bg-indigo-100/95 text-indigo-950 border-indigo-300 hover:bg-indigo-200',
          dot: 'bg-indigo-600',
          badge: 'bg-indigo-500 text-white',
        };
      case 'slate':
      default:
        return {
          bg: 'bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200',
          dot: 'bg-slate-500',
          badge: 'bg-slate-600 text-white',
        };
    }
  };

  // Handle Save New Event
  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEvent.title.trim()) return;

    store.addEvent({
      ...newEvent,
      className: newEvent.classId
        ? classes.find((c) => c.id === newEvent.classId)?.name
        : 'Toda a Escola (Geral)',
    });

    setIsAddEventOpen(false);
    setNewEvent({
      title: '',
      date: new Date().toISOString().split('T')[0],
      startTime: '09:00',
      endTime: '10:30',
      type: 'evento',
      classId: '',
      className: '',
      room: 'Sala 01 - Oxford Room',
      teacherName: 'Dra. Helena Cavalcanti',
      color: 'amber',
      description: '',
      audience: 'todos',
      isRecurring: false,
    });
  };

  // Agenda List items for current month
  const agendaList = useMemo(() => {
    const list: Array<{
      dateStr: string;
      date: Date;
      formattedDate: string;
      items: ReturnType<typeof getDaySchedule>;
    }> = [];

    calendarDays
      .filter((d) => d.isCurrentMonth)
      .forEach((d) => {
        const schedule = getDaySchedule(d.weekdayKey, d.dateStr);
        if (schedule.length > 0) {
          const dateObj = new Date(d.dateStr + 'T12:00:00');
          const formatted = new Intl.DateTimeFormat('pt-BR', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          }).format(dateObj);

          list.push({
            dateStr: d.dateStr,
            date: dateObj,
            formattedDate: formatted.charAt(0).toUpperCase() + formatted.slice(1),
            items: schedule,
          });
        }
      });

    return list;
  }, [calendarDays, classes, events, selectedClassId, selectedType, searchTerm]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* OUTLOOK-STYLE TOP BAR */}
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left: Title & Month Picker */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setIsAddEventOpen(true)}
              className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Evento</span>
            </button>

            {/* Navigation Buttons: < Today > */}
            <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5 shadow-2xs">
              <button
                onClick={handlePrevMonth}
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition"
                title="Mês Anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={handleToday}
                className="px-3 py-1 text-xs font-bold text-slate-700 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition"
              >
                Hoje
              </button>
              <button
                onClick={handleNextMonth}
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition"
                title="Próximo Mês"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-indigo-600" />
              <span>{monthTitle}</span>
            </h2>
          </div>

          {/* Right: View Toggles & Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Buttons (Tabela Quadrada vs Lista) */}
            <div className="flex items-center bg-white border border-slate-200 p-0.5 rounded-xl shadow-2xs">
              <button
                onClick={() => setViewMode('tabela')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  viewMode === 'tabela'
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                <span>Tabela Quadrada</span>
              </button>

              <button
                onClick={() => setViewMode('lista')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  viewMode === 'lista'
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Lista (Agenda)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-200/60">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Turma Filter */}
            <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 border border-slate-200 rounded-xl">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="bg-transparent font-medium text-slate-700 outline-none cursor-pointer"
              >
                <option value="all">Todas as Turmas ({classes.length})</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.courseName})
                  </option>
                ))}
              </select>
            </div>

            {/* Type Filter */}
            <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 border border-slate-200 rounded-xl">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="bg-transparent font-medium text-slate-700 outline-none cursor-pointer"
              >
                <option value="all">Aulas e Eventos</option>
                <option value="aulas">Apenas Turmas Fixas</option>
                <option value="eventos">Apenas Eventos Agendados</option>
              </select>
            </div>
          </div>

          {/* Quick Search */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar turma, sala, professor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* VIEW MODE 1: TABELA QUADRADA (MONTH GRID LIKE OUTLOOK) */}
      {viewMode === 'tabela' && (
        <div className="overflow-x-auto">
          <div className="min-w-[850px]">
            {/* Weekday Column Headers */}
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-100/80 text-center font-bold text-[11px] text-slate-600 uppercase tracking-wider">
              {WEEKDAYS.map((w, idx) => (
                <div key={idx} className="py-2.5 border-r border-slate-200 last:border-r-0">
                  <span className="hidden sm:inline">{w.full}</span>
                  <span className="sm:hidden">{w.short}</span>
                </div>
              ))}
            </div>

            {/* Square Days Grid */}
            <div className="grid grid-cols-7 divide-y divide-slate-200 border-b border-slate-200">
              {calendarDays.map((day, idx) => {
                const daySchedule = getDaySchedule(day.weekdayKey, day.dateStr);
                const hasItems = daySchedule.length > 0;

                return (
                  <div
                    key={idx}
                    className={`min-h-[110px] p-1.5 sm:p-2 border-r border-slate-200 last:border-r-0 flex flex-col justify-between transition group hover:bg-slate-50/70 ${
                      !day.isCurrentMonth ? 'bg-slate-50/40 text-slate-400' : 'bg-white'
                    }`}
                  >
                    {/* Day Number Header */}
                    <div className="flex items-center justify-between mb-1">
                      <span
                        className={`inline-flex items-center justify-center text-xs font-bold rounded-full w-6 h-6 ${
                          day.isToday
                            ? 'bg-blue-600 text-white shadow-xs'
                            : day.isCurrentMonth
                            ? 'text-slate-800'
                            : 'text-slate-400'
                        }`}
                      >
                        {day.dayNumber}
                      </span>

                      {/* Quick Add Button on Hover */}
                      <button
                        onClick={() => {
                          setNewEvent((prev) => ({ ...prev, date: day.dateStr }));
                          setIsAddEventOpen(true);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-indigo-50 hover:text-indigo-600 text-slate-400 rounded transition"
                        title="Agendar neste dia"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Stacked Schedule Pills (Classes & Events) */}
                    <div className="space-y-1 flex-1">
                      {daySchedule.slice(0, 3).map((item) => {
                        const isClass = item.type === 'class';
                        const colorStyle = getColorStyles(item.color, isClass);

                        return (
                          <div
                            key={item.id}
                            onClick={() =>
                              setSelectedItemDetail({
                                type: item.type,
                                item: item.item,
                                dateStr: day.dateStr,
                              })
                            }
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border flex items-center justify-between cursor-pointer transition shadow-2xs truncate ${colorStyle.bg}`}
                            title={`${item.time} - ${item.title} (${item.room || ''})`}
                          >
                            <div className="flex items-center gap-1 truncate">
                              {isClass ? (
                                <Repeat className="w-2.5 h-2.5 text-sky-700 shrink-0" />
                              ) : (
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${colorStyle.dot}`} />
                              )}
                              <span className="font-mono text-[9px] font-bold text-slate-700 shrink-0">
                                {item.time.split('-')[0].trim()}
                              </span>
                              <span className="truncate">{item.title}</span>
                            </div>
                          </div>
                        );
                      })}

                      {/* "+ X mais" if exceeding limit */}
                      {daySchedule.length > 3 && (
                        <button
                          onClick={() => {
                            // Open agenda view or modal showing full day
                            setViewMode('lista');
                          }}
                          className="w-full text-left px-1.5 py-0.5 text-[9px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline"
                        >
                          +{daySchedule.length - 3} mais itens...
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW MODE 2: LISTA (AGENDA COM DIAS E TURMAS) */}
      {viewMode === 'lista' && (
        <div className="p-5 space-y-6">
          {agendaList.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <CalendarIcon className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <p className="font-bold text-sm text-slate-600">Nenhum evento ou turma encontrada</p>
              <p className="text-xs text-slate-400">Tente ajustar os filtros acima ou adicione um novo evento.</p>
            </div>
          ) : (
            agendaList.map((dayGroup) => (
              <div key={dayGroup.dateStr} className="space-y-2.5">
                <div className="flex items-center gap-2 pb-1 border-b border-slate-200">
                  <div className="w-2 h-2 rounded-full bg-indigo-600" />
                  <h3 className="font-black text-sm text-slate-900 tracking-tight">
                    {dayGroup.formattedDate}
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full">
                    {dayGroup.items.length} {dayGroup.items.length === 1 ? 'atividade' : 'atividades'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {dayGroup.items.map((item) => {
                    const isClass = item.type === 'class';
                    const colorStyle = getColorStyles(item.color, isClass);

                    return (
                      <div
                        key={item.id}
                        onClick={() =>
                          setSelectedItemDetail({
                            type: item.type,
                            item: item.item,
                            dateStr: dayGroup.dateStr,
                          })
                        }
                        className="p-3.5 rounded-2xl border border-slate-200 hover:border-indigo-300 bg-white shadow-2xs hover:shadow-xs transition cursor-pointer flex flex-col justify-between space-y-2 group"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider ${colorStyle.badge}`}
                            >
                              {isClass ? (
                                <>
                                  <Repeat className="w-2.5 h-2.5" />
                                  TURMA FIXA
                                </>
                              ) : (
                                <>
                                  <CalendarIcon className="w-2.5 h-2.5" />
                                  {item.item.type || 'EVENTO'}
                                </>
                              )}
                            </span>
                            <h4 className="font-bold text-sm text-slate-900 mt-1 group-hover:text-indigo-600 transition">
                              {item.title}
                            </h4>
                            <p className="text-xs text-slate-500">{item.subtitle}</p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-slate-500 gap-2">
                          <span className="flex items-center gap-1 font-mono font-bold text-slate-700 text-[11px]">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {item.time}
                          </span>
                          <span className="flex items-center gap-1 text-[11px]">
                            <MapPin className="w-3 h-3 text-slate-400" />
                            {item.room || 'Presencial'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MODAL: NOVO EVENTO AGENDADO */}
      {isAddEventOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 bg-indigo-100 text-indigo-700 rounded-xl flex items-center justify-center font-bold">
                  <CalendarIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Agendar Novo Evento</h3>
                  <p className="text-xs text-slate-500">Adicione reuniões, avaliações, plantões ou feriados</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddEventOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="space-y-3.5 text-xs">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                  Título do Evento *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Reunião Pedagógica, Prova Prática de Informática, Feriado..."
                  value={newEvent.title}
                  onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Tipo de Atividade
                  </label>
                  <select
                    value={newEvent.type}
                    onChange={(e) => setNewEvent({ ...newEvent, type: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none"
                  >
                    <option value="evento">Evento Geral</option>
                    <option value="reuniao">Reunião de Pais / Professores</option>
                    <option value="avaliacao">Avaliação / Prova</option>
                    <option value="reposicao">Plantão / Reforço / Reposição</option>
                    <option value="workshop">Workshop / Palestra</option>
                    <option value="feriado">Feriado / Recesso</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Cor do Marcador
                  </label>
                  <select
                    value={newEvent.color}
                    onChange={(e) => setNewEvent({ ...newEvent, color: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none"
                  >
                    <option value="amber">Laranja / Âmbar (Reuniões)</option>
                    <option value="rose">Rosa / Vermelho (Provas)</option>
                    <option value="purple">Roxo / Violeta (Workshops)</option>
                    <option value="emerald">Verde Esmeralda (Reforços)</option>
                    <option value="indigo">Azul Índigo</option>
                    <option value="slate">Cinza (Feriados/Recessos)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Data *
                  </label>
                  <input
                    type="date"
                    required
                    value={newEvent.date}
                    onChange={(e) => setNewEvent({ ...newEvent, date: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono outline-none"
                  >
                  </input>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Início
                  </label>
                  <input
                    type="time"
                    value={newEvent.startTime}
                    onChange={(e) => setNewEvent({ ...newEvent, startTime: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono outline-none"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Término
                  </label>
                  <input
                    type="time"
                    value={newEvent.endTime}
                    onChange={(e) => setNewEvent({ ...newEvent, endTime: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Vincular a uma Turma
                  </label>
                  <select
                    value={newEvent.classId}
                    onChange={(e) => setNewEvent({ ...newEvent, classId: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none"
                  >
                    <option value="">Geral (Toda a Escola)</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.courseName})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Sala / Local
                  </label>
                  <input
                    type="text"
                    value={newEvent.room}
                    onChange={(e) => setNewEvent({ ...newEvent, room: e.target.value })}
                    placeholder="Ex: Laboratório 01, Auditório..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                  Descrição / Pauta
                </label>
                <textarea
                  rows={2}
                  value={newEvent.description}
                  onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })}
                  placeholder="Informações adicionais para alunos, professores ou responsáveis..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddEventOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-sm transition"
                >
                  Salvar Evento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DETALHES DO ITEM (TURMA OU EVENTO) */}
      {selectedItemDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
                    selectedItemDetail.type === 'class'
                      ? 'bg-sky-100 text-sky-700'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {selectedItemDetail.type === 'class' ? (
                    <BookOpen className="w-5 h-5" />
                  ) : (
                    <CalendarIcon className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    {selectedItemDetail.type === 'class'
                      ? selectedItemDetail.item.name
                      : selectedItemDetail.item.title}
                  </h3>
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    {selectedItemDetail.type === 'class'
                      ? 'Turma Regular Fixada'
                      : `Evento • ${selectedItemDetail.item.type || 'Geral'}`}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedItemDetail(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600">
              {selectedItemDetail.type === 'class' ? (
                <>
                  <div className="p-3 bg-slate-50 rounded-xl space-y-1.5 border border-slate-200">
                    <p className="font-bold text-slate-800 text-sm">
                      {selectedItemDetail.item.courseName}
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-600">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      Professor: <strong>{selectedItemDetail.item.teacherName}</strong>
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      Sala: <strong>{selectedItemDetail.item.room}</strong>
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-600">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      Horário: <strong>{selectedItemDetail.item.scheduleTime}</strong> (
                      {selectedItemDetail.item.scheduleDays.join(', ')})
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-600">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      Ocupação: <strong>{selectedItemDetail.item.enrolledStudentIds.length}</strong> /{' '}
                      {selectedItemDetail.item.maxCapacity} alunos
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="p-3 bg-slate-50 rounded-xl space-y-1.5 border border-slate-200">
                    <p className="flex items-center gap-1.5 text-slate-600">
                      <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
                      Data: <strong>{selectedItemDetail.item.date}</strong>
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-600">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      Horário:{' '}
                      <strong>
                        {selectedItemDetail.item.startTime}
                        {selectedItemDetail.item.endTime ? ` às ${selectedItemDetail.item.endTime}` : ''}
                      </strong>
                    </p>
                    {selectedItemDetail.item.room && (
                      <p className="flex items-center gap-1.5 text-slate-600">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        Local: <strong>{selectedItemDetail.item.room}</strong>
                      </p>
                    )}
                    {selectedItemDetail.item.className && (
                      <p className="flex items-center gap-1.5 text-slate-600">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        Público: <strong>{selectedItemDetail.item.className}</strong>
                      </p>
                    )}
                    {selectedItemDetail.item.description && (
                      <div className="mt-2 pt-2 border-t border-slate-200 text-slate-700">
                        <span className="font-bold text-[10px] uppercase text-slate-400 block">
                          Descrição / Pauta:
                        </span>
                        <p className="mt-0.5">{selectedItemDetail.item.description}</p>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-slate-100">
              {selectedItemDetail.type === 'event' && (
                <button
                  type="button"
                  onClick={() => {
                    store.deleteEvent(selectedItemDetail.item.id);
                    setSelectedItemDetail(null);
                  }}
                  className="px-3 py-1.5 text-rose-600 hover:bg-rose-50 rounded-xl font-bold text-xs flex items-center gap-1 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir Evento</span>
                </button>
              )}

              <div className="flex gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setSelectedItemDetail(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
