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
  Trash2,
  X,
  Repeat,
  CalendarOff,
} from 'lucide-react';
import { toast } from 'sonner';
import { ClassItem, SchoolCalendarEvent } from '../../types';
import { useSchoolStore } from '../../services/store';

interface Props {
  classes?: ClassItem[];
  events?: SchoolCalendarEvent[];
  compact?: boolean;
  onNavigateToClass?: (classId: string) => void;
}

type ViewMode = 'tabela' | 'lista';

const WEEKDAYS = [
  { short: 'Dom', full: 'Domingo', key: 'Domingo' },
  { short: 'Seg', full: 'Segunda-feira', key: 'Segunda' },
  { short: 'Ter', full: 'Terça-feira', key: 'Terça' },
  { short: 'Qua', full: 'Quarta-feira', key: 'Quarta' },
  { short: 'Qui', full: 'Quinta-feira', key: 'Quinta' },
  { short: 'Sex', full: 'Sexta-feira', key: 'Sexta' },
  { short: 'Sáb', full: 'Sábado', key: 'Sábado' },
];

const isClosureEventType = (type?: string) => type === 'feriado' || type === 'fechamento';

function enumerateDateRange(startDate: string, endDate?: string): string[] {
  if (!endDate || endDate <= startDate) return [startDate];
  const dates: string[] = [];
  const start = new Date(startDate + 'T12:00:00');
  const end = new Date(endDate + 'T12:00:00');
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [startDate];

  const cursor = new Date(start);
  let guard = 0;
  while (cursor <= end && guard < 62) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const d = String(cursor.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
    guard++;
  }
  return dates.length > 0 ? dates : [startDate];
}

export function HorariosCalendarioView({ compact: _compact = false }: Props) {
  const store = useSchoolStore();
  const classes = store.classes || [];
  const events = store.events || [];

  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [viewMode, setViewMode] = useState<ViewMode>('tabela');
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all'); // all, aulas, eventos, fechamentos
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [isAddEventOpen, setIsAddEventOpen] = useState(false);
  const [isAddClosureOpen, setIsAddClosureOpen] = useState(false);
  const [selectedItemDetail, setSelectedItemDetail] = useState<{
    type: 'class' | 'event';
    item: any;
    dateStr: string;
  } | null>(null);

  // New Event Form (extra activities default green)
  const [newEvent, setNewEvent] = useState<Omit<SchoolCalendarEvent, 'id'>>({
    title: '',
    date: new Date().toISOString().split('T')[0],
    startTime: '09:00',
    endTime: '10:30',
    type: 'evento',
    classId: '',
    className: '',
    room: '',
    teacherName: '',
    color: 'emerald',
    description: '',
    audience: 'todos',
    isRecurring: false,
  });

  // New Holiday / School Closure Form
  const [closureForm, setClosureForm] = useState<{
    title: string;
    type: 'feriado' | 'fechamento';
    startDate: string;
    endDate: string;
    suspendClasses: boolean;
    description: string;
  }>({
    title: '',
    type: 'feriado',
    startDate: new Date().toISOString().split('T')[0],
    endDate: '',
    suspendClasses: true,
    description: '',
  });

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  const monthTitle = useMemo(() => {
    const formatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
    const formatted = formatter.format(currentDate);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, [currentDate]);

  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    const firstDayWeekday = firstDayOfMonth.getDay();
    const daysInMonth = lastDayOfMonth.getDate();

    const prevMonthLastDay = new Date(year, month, 0).getDate();
    const days: Array<{
      date: Date;
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      weekdayKey: string;
    }> = [];

    const todayObj = new Date();
    const todayStr = `${todayObj.getFullYear()}-${String(todayObj.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(todayObj.getDate()).padStart(2, '0')}`;

    const formatLocal = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;

    for (let i = firstDayWeekday - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLastDay - i);
      const dateStr = formatLocal(d);
      days.push({
        date: d,
        dateStr,
        dayNumber: prevMonthLastDay - i,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        weekdayKey: WEEKDAYS[d.getDay()].key,
      });
    }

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

    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      const dateStr = formatLocal(d);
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

  const eventMatchesDate = (ev: SchoolCalendarEvent, dateStr: string) => {
    if (ev.date === dateStr) return true;
    if (ev.endDate && ev.date <= dateStr && dateStr <= ev.endDate) return true;
    return false;
  };

  // Match Classes & Events for each Day
  const getDayData = (weekdayKey: string, dateStr: string) => {
    const rawEventsOnDay = events.filter((e) => eventMatchesDate(e, dateStr));
    const closureEventsOnDay = rawEventsOnDay.filter((e) => isClosureEventType(e.type));
    const extraEventsOnDay = rawEventsOnDay.filter((e) => !isClosureEventType(e.type));
    const hasClosure = closureEventsOnDay.length > 0;
    const suspendsClasses = closureEventsOnDay.some((e) => e.suspendClasses !== false);
    const hasExtraActivity = extraEventsOnDay.length > 0;

    // 1. Fixed Classes on this weekday (suppressed if school is closed with suspendClasses)
    const matchedClasses =
      suspendsClasses || selectedType === 'eventos' || selectedType === 'fechamentos'
        ? []
        : classes
            .filter((c) => {
              if (selectedClassId !== 'all' && c.id !== selectedClassId) return false;

              const meetsOnDay = (c.scheduleDays || []).some((day) =>
                day.toLowerCase().includes(weekdayKey.toLowerCase().slice(0, 3))
              );
              if (!meetsOnDay) return false;

              if (c.startDate && dateStr < c.startDate) return false;
              if (c.endDate && dateStr > c.endDate) return false;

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
              isClosure: false,
              isExtraEvent: false,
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

    // 2. Scheduled Events & Closures on this date
    const matchedEvents =
      selectedType === 'aulas'
        ? []
        : rawEventsOnDay
            .filter((e) => {
              const closure = isClosureEventType(e.type);
              if (selectedType === 'fechamentos' && !closure) return false;
              if (selectedType === 'eventos' && closure) return false;
              if (!closure && selectedClassId !== 'all' && e.classId && e.classId !== selectedClassId) {
                return false;
              }

              if (searchTerm.trim()) {
                const q = searchTerm.toLowerCase();
                const matchTitle = e.title.toLowerCase().includes(q);
                const matchDesc = (e.description || '').toLowerCase().includes(q);
                const matchRoom = (e.room || '').toLowerCase().includes(q);
                if (!matchTitle && !matchDesc && !matchRoom) return false;
              }

              return true;
            })
            .map((e) => {
              const closure = isClosureEventType(e.type);
              return {
                type: 'event' as const,
                isClosure: closure,
                isExtraEvent: !closure,
                id: `${e.id}-${dateStr}`,
                rawId: e.id,
                title: e.title,
                subtitle: closure
                  ? e.type === 'feriado'
                    ? 'FERIADO • Escola Fechada'
                    : 'FECHAMENTO • Sem Atendimento'
                  : `${e.type.toUpperCase()} • ${e.room || 'Atividade Extra'}`,
                time: closure ? 'Dia todo' : e.endTime ? `${e.startTime} - ${e.endTime}` : e.startTime,
                teacher: e.teacherName || 'Coordenação',
                room: e.room,
                color: closure ? 'rose' : 'emerald',
                isRecurring: !!e.isRecurring,
                item: e,
              };
            });

    // Closures first, then sorted by time
    const items = [...matchedEvents.filter((m) => m.isClosure), ...matchedClasses, ...matchedEvents.filter((m) => !m.isClosure)].sort(
      (a, b) => {
        if (a.isClosure !== b.isClosure) return a.isClosure ? -1 : 1;
        return a.time.localeCompare(b.time);
      }
    );

    return {
      items,
      hasClosure,
      suspendsClasses,
      hasExtraActivity,
    };
  };

  // Color helper for badges and chips:
  // - Regular classes: sky blue
  // - Extra events (outside regular classes): GREEN
  // - Holidays / School closures: ROSE / RED
  const getColorStyles = (isClass?: boolean, isClosure?: boolean) => {
    if (isClosure) {
      return {
        bg: 'bg-rose-100 text-rose-950 border-rose-300 hover:bg-rose-200',
        dot: 'bg-rose-600',
        badge: 'bg-rose-600 text-white',
      };
    }
    if (!isClass) {
      return {
        bg: 'bg-emerald-100/95 text-emerald-950 border-emerald-400 hover:bg-emerald-200',
        dot: 'bg-emerald-600',
        badge: 'bg-emerald-600 text-white',
      };
    }
    return {
      bg: 'bg-sky-100/90 text-sky-900 border-sky-300 hover:bg-sky-200',
      dot: 'bg-sky-600',
      badge: 'bg-sky-500 text-white',
    };
  };

  // Handle Save New Event
  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEvent.title.trim()) return;

    const closure = isClosureEventType(newEvent.type);
    store.addEvent({
      ...newEvent,
      color: closure ? 'rose' : 'emerald',
      suspendClasses: closure ? true : false,
      className: newEvent.classId
        ? classes.find((c) => c.id === newEvent.classId)?.name
        : 'Toda a Escola (Geral)',
    });

    toast.success(
      closure
        ? `Feriado/Fechamento "${newEvent.title}" registrado no calendário!`
        : `Atividade extra "${newEvent.title}" adicionada ao calendário!`
    );

    setIsAddEventOpen(false);
    setNewEvent({
      title: '',
      date: new Date().toISOString().split('T')[0],
      startTime: '09:00',
      endTime: '10:30',
      type: 'evento',
      classId: '',
      className: '',
      room: '',
      teacherName: '',
      color: 'emerald',
      description: '',
      audience: 'todos',
      isRecurring: false,
    });
  };

  // Handle Save Holiday / School Closure
  const handleSaveClosure = (e: React.FormEvent) => {
    e.preventDefault();
    if (!closureForm.title.trim() || !closureForm.startDate) return;

    const dates = enumerateDateRange(closureForm.startDate, closureForm.endDate);
    dates.forEach((dStr) => {
      store.addEvent({
        title: closureForm.title.trim(),
        date: dStr,
        startTime: '00:00',
        endTime: '23:59',
        type: closureForm.type,
        classId: '',
        className: 'Toda a Escola (Fechada)',
        room: 'Unidade Fechada',
        color: 'rose',
        suspendClasses: closureForm.suspendClasses,
        description:
          closureForm.description.trim() ||
          (closureForm.type === 'feriado'
            ? 'Feriado cadastrado — sem expediente escolar.'
            : 'Fechamento programado — unidade não abrirá nesta data.'),
        audience: 'todos',
        isRecurring: false,
      });
    });

    toast.success(
      dates.length > 1
        ? `${dates.length} dias marcados como "${closureForm.title}" (escola fechada).`
        : `Dia marcado como "${closureForm.title}" (escola fechada).`
    );

    setIsAddClosureOpen(false);
    setClosureForm({
      title: '',
      type: 'feriado',
      startDate: new Date().toISOString().split('T')[0],
      endDate: '',
      suspendClasses: true,
      description: '',
    });
  };

  const agendaList = useMemo(() => {
    const list: Array<{
      dateStr: string;
      date: Date;
      formattedDate: string;
      hasClosure: boolean;
      hasExtraActivity: boolean;
      items: ReturnType<typeof getDayData>['items'];
    }> = [];

    calendarDays
      .filter((d) => d.isCurrentMonth)
      .forEach((d) => {
        const dayData = getDayData(d.weekdayKey, d.dateStr);
        if (dayData.items.length > 0) {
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
            hasClosure: dayData.hasClosure,
            hasExtraActivity: dayData.hasExtraActivity,
            items: dayData.items,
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
          {/* Left: Actions & Month Picker */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsAddEventOpen(true)}
              className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Evento</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAddClosureOpen(true)}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition"
            >
              <CalendarOff className="w-4 h-4" />
              <span>Feriado / Fechamento</span>
            </button>

            {/* Navigation Buttons: < Today > */}
            <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition"
                title="Mês Anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleToday}
                className="px-3 py-1 text-xs font-bold text-slate-700 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition"
              >
                Hoje
              </button>
              <button
                type="button"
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

          {/* Right: View Toggles */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-white border border-slate-200 p-0.5 rounded-xl shadow-2xs">
              <button
                type="button"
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
                type="button"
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

        {/* Filter Bar + Visual Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/60">
          <div className="flex flex-wrap items-center gap-2 text-xs">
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

            <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 border border-slate-200 rounded-xl">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="bg-transparent font-medium text-slate-700 outline-none cursor-pointer"
              >
                <option value="all">Aulas, Eventos e Feriados</option>
                <option value="aulas">Apenas Turmas Fixas</option>
                <option value="eventos">Apenas Atividades Extras (Eventos)</option>
                <option value="fechamentos">Apenas Feriados e Fechamentos</option>
              </select>
            </div>

            {/* Legenda visual rápida */}
            <div className="hidden xl:flex items-center gap-3 pl-2 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-200 border border-sky-400" />
                Aulas comuns
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 border-2 border-emerald-600 inline-block" />
                Atividades extras
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-full bg-rose-600 inline-block" />
                Feriado / Fechado
              </span>
            </div>
          </div>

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

      {/* VIEW MODE 1: TABELA QUADRADA (2-COL CARDS UP TO 8 VISIBLE + INTERNAL SCROLL) */}
      {viewMode === 'tabela' && (
        <div className="overflow-x-auto">
          <div className="min-w-[920px]">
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
                const { items: daySchedule, hasClosure, hasExtraActivity } = getDayData(
                  day.weekdayKey,
                  day.dateStr
                );
                const hasMoreThanEight = daySchedule.length > 8;

                const cellBgClass = hasClosure
                  ? day.isCurrentMonth
                    ? 'bg-rose-50/90 hover:bg-rose-100/70'
                    : 'bg-rose-50/45 text-slate-500'
                  : !day.isCurrentMonth
                  ? 'bg-slate-50/40 text-slate-400 hover:bg-slate-100/50'
                  : 'bg-white hover:bg-slate-50/60';

                const dayNumberBadgeClass = hasClosure
                  ? 'bg-rose-600 text-white border-2 border-rose-700 shadow-xs'
                  : hasExtraActivity
                  ? day.isToday
                    ? 'bg-emerald-600 text-white border-2 border-emerald-700 ring-2 ring-blue-500 ring-offset-1 shadow-xs'
                    : 'bg-emerald-100 text-emerald-900 border-2 border-emerald-600 font-extrabold shadow-2xs'
                  : day.isToday
                  ? 'bg-blue-600 text-white shadow-xs'
                  : day.isCurrentMonth
                  ? 'text-slate-800'
                  : 'text-slate-400';

                return (
                  <div
                    key={idx}
                    className={`h-[168px] p-1.5 border-r border-slate-200 last:border-r-0 flex flex-col transition group overflow-hidden ${cellBgClass}`}
                  >
                    {/* Pinned Day Number Header */}
                    <div className="shrink-0 flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-1">
                        <span
                          className={`inline-flex items-center justify-center text-xs font-bold rounded-full w-6 h-6 transition ${dayNumberBadgeClass}`}
                          title={
                            hasClosure
                              ? 'Dia de feriado / escola fechada'
                              : hasExtraActivity
                              ? 'Dia com atividades extras agendadas'
                              : undefined
                          }
                        >
                          {day.dayNumber}
                        </span>
                        {hasMoreThanEight && (
                          <span
                            className="px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-800 text-[9px] font-extrabold"
                            title={`${daySchedule.length} itens neste dia — role para baixo dentro do dia`}
                          >
                            +{daySchedule.length - 8} ↓
                          </span>
                        )}
                      </div>

                      {/* Quick Add Event or Closure on Hover */}
                      <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition">
                        <button
                          type="button"
                          onClick={() => {
                            setClosureForm((prev) => ({
                              ...prev,
                              startDate: day.dateStr,
                              endDate: '',
                            }));
                            setIsAddClosureOpen(true);
                          }}
                          className="p-0.5 hover:bg-rose-100 hover:text-rose-700 text-slate-400 rounded transition"
                          title="Marcar Feriado / Fechamento neste dia"
                        >
                          <CalendarOff className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNewEvent((prev) => ({ ...prev, date: day.dateStr }));
                            setIsAddEventOpen(true);
                          }}
                          className="p-0.5 hover:bg-emerald-100 hover:text-emerald-700 text-slate-400 rounded transition"
                          title="Agendar atividade extra neste dia"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Half-width 2-Column Scrollable Cards Container (fits 8 visible without scroll; scrolls downward on > 8) */}
                    <div className="flex-1 min-h-0 overflow-y-auto subtle-scrollbar pr-0.5">
                      <div className="grid grid-cols-2 gap-1 content-start">
                        {daySchedule.map((item) => {
                          const isClass = item.type === 'class';
                          const colorStyle = getColorStyles(isClass, item.isClosure);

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
                              className={`${
                                item.isClosure ? 'col-span-2' : 'col-span-1'
                              } px-1.5 py-1 rounded-md text-[9.5px] font-semibold border flex items-center gap-1 cursor-pointer transition shadow-2xs min-w-0 ${colorStyle.bg}`}
                              title={`${item.time} - ${item.title}${item.room ? ` (${item.room})` : ''}`}
                            >
                              {item.isClosure ? (
                                <CalendarOff className="w-2.5 h-2.5 text-rose-700 shrink-0" />
                              ) : isClass ? (
                                <Repeat className="w-2.5 h-2.5 text-sky-700 shrink-0" />
                              ) : (
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${colorStyle.dot}`} />
                              )}
                              {!item.isClosure && (
                                <span className="font-mono text-[8.5px] font-bold opacity-80 shrink-0">
                                  {item.time.split('-')[0].trim().replace(':00', 'h')}
                                </span>
                              )}
                              <span className="truncate">{item.title}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW MODE 2: LISTA (AGENDA COM DIAS, EVENTOS VERDES E FECHAMENTOS VERMELHOS) */}
      {viewMode === 'lista' && (
        <div className="p-5 space-y-6">
          {agendaList.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <CalendarIcon className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <p className="font-bold text-sm text-slate-600">Nenhum evento, feriado ou turma encontrada</p>
              <p className="text-xs text-slate-400">Tente ajustar os filtros acima ou adicione um novo evento.</p>
            </div>
          ) : (
            agendaList.map((dayGroup) => (
              <div
                key={dayGroup.dateStr}
                className={`space-y-2.5 p-3.5 rounded-2xl border ${
                  dayGroup.hasClosure
                    ? 'bg-rose-50/70 border-rose-200'
                    : dayGroup.hasExtraActivity
                    ? 'bg-emerald-50/40 border-emerald-200'
                    : 'bg-white border-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200/80">
                  <div
                    className={`w-2.5 h-2.5 rounded-full ${
                      dayGroup.hasClosure
                        ? 'bg-rose-600'
                        : dayGroup.hasExtraActivity
                        ? 'bg-emerald-600'
                        : 'bg-indigo-600'
                    }`}
                  />
                  <h3 className="font-black text-sm text-slate-900 tracking-tight">
                    {dayGroup.formattedDate}
                  </h3>
                  {dayGroup.hasClosure && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 bg-rose-600 text-white rounded-full">
                      Escola Fechada
                    </span>
                  )}
                  {!dayGroup.hasClosure && dayGroup.hasExtraActivity && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 bg-emerald-600 text-white rounded-full">
                      Atividades Extras
                    </span>
                  )}
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-white text-slate-600 border border-slate-200 rounded-full ml-auto">
                    {dayGroup.items.length} {dayGroup.items.length === 1 ? 'item' : 'itens'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {dayGroup.items.map((item) => {
                    const isClass = item.type === 'class';
                    const colorStyle = getColorStyles(isClass, item.isClosure);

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
                        className={`p-3.5 rounded-2xl border shadow-2xs hover:shadow-xs transition cursor-pointer flex flex-col justify-between space-y-2 group ${
                          item.isClosure
                            ? 'bg-rose-100/70 border-rose-300 hover:border-rose-400'
                            : !isClass
                            ? 'bg-emerald-50/80 border-emerald-300 hover:border-emerald-400'
                            : 'bg-white border-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider ${colorStyle.badge}`}
                            >
                              {item.isClosure ? (
                                <>
                                  <CalendarOff className="w-2.5 h-2.5" />
                                  {(item.item as SchoolCalendarEvent).type === 'feriado' ? 'FERIADO' : 'FECHAMENTO'}
                                </>
                              ) : isClass ? (
                                <>
                                  <Repeat className="w-2.5 h-2.5" />
                                  TURMA FIXA
                                </>
                              ) : (
                                <>
                                  <CalendarIcon className="w-2.5 h-2.5" />
                                  {(item.item as SchoolCalendarEvent).type || 'ATIVIDADE EXTRA'}
                                </>
                              )}
                            </span>
                            <h4 className="font-bold text-sm text-slate-900 mt-1 group-hover:text-indigo-700 transition">
                              {item.title}
                            </h4>
                            <p className="text-xs text-slate-600">{item.subtitle}</p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between text-xs text-slate-600 gap-2">
                          <span className="flex items-center gap-1 font-mono font-bold text-slate-800 text-[11px]">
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

      {/* MODAL: NOVO EVENTO AGENDADO (ATIVIDADE EXTRA EM VERDE) */}
      {isAddEventOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 bg-emerald-100 text-emerald-700 rounded-xl flex items-center justify-center font-bold">
                  <CalendarIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Agendar Atividade Extra / Evento</h3>
                  <p className="text-xs text-slate-500">
                    Os cards de eventos extras ficam em verde e circulam a data de verde no calendário
                  </p>
                </div>
              </div>
              <button
                type="button"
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
                  placeholder="Ex: Reunião Pedagógica, Prova Prática, Palestra, Plantão..."
                  value={newEvent.title}
                  onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Tipo de Atividade
                  </label>
                  <select
                    value={newEvent.type}
                    onChange={(e) => {
                      const nextType = e.target.value as SchoolCalendarEvent['type'];
                      setNewEvent({
                        ...newEvent,
                        type: nextType,
                        color: isClosureEventType(nextType) ? 'rose' : 'emerald',
                      });
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none"
                  >
                    <option value="evento">Evento Geral / Atividade Extra</option>
                    <option value="reuniao">Reunião de Pais / Professores</option>
                    <option value="avaliacao">Avaliação / Prova</option>
                    <option value="reposicao">Plantão / Reforço / Reposição</option>
                    <option value="workshop">Workshop / Palestra</option>
                    <option value="feriado">Feriado (Escola Fechada)</option>
                    <option value="fechamento">Fechamento (Sem Aula)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Destaque no Calendário
                  </label>
                  <div className="w-full px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl font-bold text-emerald-800 flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        isClosureEventType(newEvent.type) ? 'bg-rose-600' : 'bg-emerald-600'
                      }`}
                    />
                    <span>
                      {isClosureEventType(newEvent.type)
                        ? 'Vermelho (Fechamento)'
                        : 'Verde (Atividade Extra)'}
                    </span>
                  </div>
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
                  />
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
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-sm transition"
                >
                  Salvar Evento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CADASTRAR FERIADO E FECHAMENTO DA ESCOLA */}
      {isAddClosureOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 bg-rose-100 text-rose-700 rounded-xl flex items-center justify-center font-bold">
                  <CalendarOff className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    Cadastrar Feriado ou Fechamento
                  </h3>
                  <p className="text-xs text-rose-700 font-medium">
                    Os dias marcados ficam em vermelho claro e a data destacada em vermelho
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddClosureOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveClosure} className="space-y-3.5 text-xs">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                  Motivo / Nome do Feriado ou Fechamento *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Feriado de Natal, Recesso Escolar, Dedetização, Ponto Facultativo..."
                  value={closureForm.title}
                  onChange={(e) => setClosureForm({ ...closureForm, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-rose-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Categoria
                  </label>
                  <select
                    value={closureForm.type}
                    onChange={(e) =>
                      setClosureForm({
                        ...closureForm,
                        type: e.target.value as 'feriado' | 'fechamento',
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none"
                  >
                    <option value="feriado">Feriado</option>
                    <option value="fechamento">Fechamento / Recesso</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Data Inicial *
                  </label>
                  <input
                    type="date"
                    required
                    value={closureForm.startDate}
                    onChange={(e) =>
                      setClosureForm({ ...closureForm, startDate: e.target.value })
                    }
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono outline-none"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Até (opc. período)
                  </label>
                  <input
                    type="date"
                    min={closureForm.startDate}
                    value={closureForm.endDate}
                    onChange={(e) =>
                      setClosureForm({ ...closureForm, endDate: e.target.value })
                    }
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono outline-none"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50/80 border border-rose-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={closureForm.suspendClasses}
                  onChange={(e) =>
                    setClosureForm({ ...closureForm, suspendClasses: e.target.checked })
                  }
                  className="mt-0.5 w-4 h-4 text-rose-600 rounded border-rose-300"
                />
                <span>
                  <strong className="text-rose-950 block">
                    Suspender aulas regulares nestes dias
                  </strong>
                  <span className="text-[11px] text-rose-800">
                    Oculta os cards das turmas comuns na(s) data(s) fechada(s) para deixar claro que a unidade não abrirá.
                  </span>
                </span>
              </label>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={closureForm.description}
                  onChange={(e) =>
                    setClosureForm({ ...closureForm, description: e.target.value })
                  }
                  placeholder="Detalhes sobre reposição ou comunicado..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddClosureOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-sm transition"
                >
                  Salvar Feriado / Fechamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DETALHES DO ITEM (TURMA, ATIVIDADE EXTRA OU FECHAMENTO) */}
      {selectedItemDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
                    selectedItemDetail.type === 'class'
                      ? 'bg-sky-100 text-sky-700'
                      : isClosureEventType(selectedItemDetail.item.type)
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {selectedItemDetail.type === 'class' ? (
                    <BookOpen className="w-5 h-5" />
                  ) : isClosureEventType(selectedItemDetail.item.type) ? (
                    <CalendarOff className="w-5 h-5" />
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
                      : isClosureEventType(selectedItemDetail.item.type)
                      ? 'Feriado / Fechamento da Escola'
                      : `Atividade Extra • ${selectedItemDetail.item.type || 'Evento'}`}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItemDetail(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600">
              {selectedItemDetail.type === 'class' ? (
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
                    {(selectedItemDetail.item.scheduleDays || []).join(', ')})
                  </p>
                  <p className="flex items-center gap-1.5 text-slate-600">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    Ocupação: <strong>{selectedItemDetail.item.enrolledStudentIds.length}</strong> /{' '}
                    {selectedItemDetail.item.maxCapacity} alunos
                  </p>
                </div>
              ) : (
                <div className="p-3 bg-slate-50 rounded-xl space-y-1.5 border border-slate-200">
                  <p className="flex items-center gap-1.5 text-slate-600">
                    <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
                    Data: <strong>{selectedItemDetail.item.date}</strong>
                  </p>
                  {!isClosureEventType(selectedItemDetail.item.type) && (
                    <p className="flex items-center gap-1.5 text-slate-600">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      Horário:{' '}
                      <strong>
                        {selectedItemDetail.item.startTime}
                        {selectedItemDetail.item.endTime
                          ? ` às ${selectedItemDetail.item.endTime}`
                          : ''}
                      </strong>
                    </p>
                  )}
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
                  <span>
                    {isClosureEventType(selectedItemDetail.item.type)
                      ? 'Excluir Feriado / Fechamento'
                      : 'Excluir Evento'}
                  </span>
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
