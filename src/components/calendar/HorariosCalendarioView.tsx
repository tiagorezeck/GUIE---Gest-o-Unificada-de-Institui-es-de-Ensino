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
  CheckCircle2,
  Cake,
  Phone,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { ClassItem, SchoolCalendarEvent } from '../../types';
import { useSchoolStore } from '../../services/store';

interface BirthdayEntry {
  id: string;
  name: string;
  category: 'Aluno' | 'Colaborador';
  detail: string;
  phone?: string;
  month: number; // 1-12
  day: number; // 1-31
  birthYear: number | null;
  turningAge: number | null;
  birthDateRaw: string;
}

function parseBirthMonthDay(raw?: string): { month: number; day: number; year: number | null } | null {
  if (!raw) return null;
  const s = String(raw).trim().slice(0, 10);
  // YYYY-MM-DD
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { month, day, year: year >= 1920 && year <= 2100 ? year : null };
    }
  }
  // DD/MM/YYYY
  const brMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]);
    const year = Number(brMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { month, day, year: year >= 1920 && year <= 2100 ? year : null };
    }
  }
  return null;
}

interface Props {
  classes?: ClassItem[];
  events?: SchoolCalendarEvent[];
  compact?: boolean;
  fitViewport?: boolean;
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

const isClosureEventType = (type?: string) =>
  type === 'feriado' || type === 'fechamento' || type === 'cancelado';

function extractScheduleEndMinutes(scheduleTime?: string): number | null {
  if (!scheduleTime) return null;
  const matches = String(scheduleTime).match(/(\d{1,2})[:h](\d{2})?/g);
  if (!matches || matches.length < 2) return null;
  const last = matches[matches.length - 1];
  const parts = last.split(/[:h]/);
  const hh = Number(parts[0]);
  const mm = Number(parts[1] || 0);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  return hh * 60 + mm;
}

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

export function HorariosCalendarioView({ compact: _compact = false, fitViewport = false }: Props) {
  const store = useSchoolStore();
  const classes = store.classes || [];
  const events = store.events || [];
  const lessonLogs = store.lessonLogs || [];
  const attendance = store.attendance || [];
  const pedagogicalExecutions = store.pedagogicalExecutions || [];
  const students = store.students || [];
  const colaboradores = store.colaboradores || [];

  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [viewMode, setViewMode] = useState<ViewMode>('tabela');
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all'); // all, aulas, realizadas, eventos, fechamentos, aniversariantes
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [isAddEventOpen, setIsAddEventOpen] = useState(false);
  const [isAddClosureOpen, setIsAddClosureOpen] = useState(false);
  const [birthdayModalData, setBirthdayModalData] = useState<{
    mode: 'day' | 'month';
    dateStr?: string;
    title: string;
    entries: BirthdayEntry[];
  } | null>(null);
  const [selectedItemDetail, setSelectedItemDetail] = useState<{
    type: 'class' | 'event';
    item: any;
    dateStr: string;
    isCompleted?: boolean;
    completionReason?: string;
    isCancelled?: boolean;
    cancellationEvent?: SchoolCalendarEvent;
  } | null>(null);

  // New Event Form (extra activities default yellow/amber)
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
    color: 'amber',
    description: '',
    audience: 'todos',
    isRecurring: false,
  });

  // New Holiday / School Closure / Class Cancellation Form
  const [closureForm, setClosureForm] = useState<{
    title: string;
    type: 'feriado' | 'fechamento' | 'cancelado';
    classId: string;
    startDate: string;
    endDate: string;
    suspendClasses: boolean;
    description: string;
  }>({
    title: '',
    type: 'feriado',
    classId: '',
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
      isLastDayOfMonth: boolean;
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

    const lastDayOfMonthDate = new Date(year, month + 1, 0).getDate();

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
        isLastDayOfMonth: false,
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
        isLastDayOfMonth: i === lastDayOfMonthDate,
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
        isLastDayOfMonth: false,
      });
    }

    return days as Array<{
      date: Date;
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      weekdayKey: string;
      isLastDayOfMonth: boolean;
    }>;
  }, [year, month]);

  // All active students & collaborators with parsed birthdays
  const allBirthdayEntries = useMemo(() => {
    const map = new Map<string, BirthdayEntry>();
    const q = searchTerm.trim().toLowerCase();

    students.forEach((st) => {
      if (st.status === 'Cancelado') return;
      if (selectedClassId !== 'all' && st.classId !== selectedClassId) return;
      const parsed = parseBirthMonthDay(st.birthDate);
      if (!parsed) return;
      const detail = `${st.className || 'Sem turma'} · ${st.courseName || 'Aluno'}`;
      if (q && !st.name.toLowerCase().includes(q) && !detail.toLowerCase().includes(q)) return;
      map.set(`st-${st.id}`, {
        id: `st-${st.id}`,
        name: st.name,
        category: 'Aluno',
        detail,
        phone: st.phone,
        month: parsed.month,
        day: parsed.day,
        birthYear: parsed.year,
        turningAge: parsed.year ? year - parsed.year : null,
        birthDateRaw: st.birthDate,
      });
    });

    if (selectedClassId === 'all') {
      colaboradores.forEach((col) => {
        if (col.status === 'Desligado') return;
        const parsed = parseBirthMonthDay(col.birthDate);
        if (!parsed) return;
        const detail = `${col.jobTitle || col.role} · ${col.department || 'Equipe'}`;
        if (q && !col.name.toLowerCase().includes(q) && !detail.toLowerCase().includes(q)) return;
        map.set(`col-${col.id}`, {
          id: `col-${col.id}`,
          name: col.name,
          category: 'Colaborador',
          detail,
          phone: col.phone,
          month: parsed.month,
          day: parsed.day,
          birthYear: parsed.year,
          turningAge: parsed.year ? year - parsed.year : null,
          birthDateRaw: col.birthDate || '',
        });
      });
    }

    return Array.from(map.values());
  }, [students, colaboradores, year, selectedClassId, searchTerm]);

  const monthBirthdays = useMemo(() => {
    const targetMonth = month + 1;
    return allBirthdayEntries
      .filter((b) => b.month === targetMonth)
      .sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));
  }, [allBirthdayEntries, month]);

  const getBirthdaysForDateStr = (dateStr: string): BirthdayEntry[] => {
    const m = Number(dateStr.slice(5, 7));
    const d = Number(dateStr.slice(8, 10));
    return allBirthdayEntries
      .filter((b) => b.month === m && b.day === d)
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  };

  const eventMatchesDate = (ev: SchoolCalendarEvent, dateStr: string) => {
    if (ev.date === dateStr) return true;
    if (ev.endDate && ev.date <= dateStr && dateStr <= ev.endDate) return true;
    return false;
  };

  const nowLocal = new Date();
  const todayStr = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(nowLocal.getDate()).padStart(2, '0')}`;
  const nowMinutes = nowLocal.getHours() * 60 + nowLocal.getMinutes();

  // Match Classes & Events for each Day
  const getDayData = (weekdayKey: string, dateStr: string) => {
    const rawEventsOnDay = events.filter((e) => eventMatchesDate(e, dateStr));
    const schoolWideClosures = rawEventsOnDay.filter(
      (e) => isClosureEventType(e.type) && !e.classId
    );
    const classScopedClosures = rawEventsOnDay.filter(
      (e) => isClosureEventType(e.type) && Boolean(e.classId)
    );
    const extraEventsOnDay = rawEventsOnDay.filter((e) => !isClosureEventType(e.type));
    const hasClosure = schoolWideClosures.length > 0;
    const suspendsClasses = schoolWideClosures.some((e) => e.suspendClasses !== false);
    const hasExtraActivity = extraEventsOnDay.length > 0;
    const matchedClassIdsOnDay = new Set<string>();

    const birthdaysOnDay =
      selectedType === 'all' || selectedType === 'aniversariantes'
        ? getBirthdaysForDateStr(dateStr)
        : [];

    // 1. Fixed Classes on this weekday (suppressed if school-wide closure suspends all classes)
    const matchedClasses =
      suspendsClasses || selectedType === 'eventos' || selectedType === 'aniversariantes'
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
            .map((c) => {
              matchedClassIdsOnDay.add(c.id);
              const cancellationEvent = classScopedClosures.find((e) => e.classId === c.id);
              const isCancelled = Boolean(cancellationEvent);

              const hasExecutedPonto = pedagogicalExecutions.some(
                (ex) =>
                  ex.classId === c.id &&
                  ex.date === dateStr &&
                  (ex.status === 'encerrada' || ex.status === 'ajustada')
              );
              const hasLog = lessonLogs.some((l) => l.classId === c.id && l.date === dateStr);
              const hasAttendance = attendance.some(
                (a) => a.classId === c.id && a.date === dateStr && (a.entries?.length || 0) > 0
              );
              const endMins = extractScheduleEndMinutes(c.scheduleTime);
              const hasElapsedByTime =
                dateStr < todayStr ||
                (dateStr === todayStr && endMins !== null && nowMinutes >= endMins) ||
                c.status === 'Encerrada';

              const isCompleted =
                !isCancelled && (hasExecutedPonto || hasLog || hasAttendance || hasElapsedByTime);
              const completionReason = hasExecutedPonto
                ? 'Ponto Pedagógico encerrado'
                : hasLog || hasAttendance
                ? 'Diário / chamada registrada'
                : hasElapsedByTime
                ? 'Horário da aula já concluído'
                : undefined;

              return {
                type: 'class' as const,
                isClosure: false,
                isCancelled,
                isCompleted,
                completionReason,
                cancellationEvent,
                isExtraEvent: false,
                id: `class-${c.id}-${dateStr}`,
                rawId: c.id,
                title: c.name,
                subtitle: isCancelled
                  ? `CANCELADA • ${cancellationEvent?.title || 'Sem aula neste dia'}`
                  : isCompleted
                  ? `${c.courseName} • Aula realizada`
                  : `${c.courseName} • ${c.room}`,
                time: c.scheduleTime,
                teacher: c.teacherName,
                room: c.room,
                color: isCancelled ? 'rose' : isCompleted ? 'emerald' : 'sky',
                isRecurring: true,
                item: c,
              };
            })
            .filter((entry) => {
              if (selectedType === 'realizadas') return entry.isCompleted;
              if (selectedType === 'fechamentos') return entry.isCancelled;
              return true;
            });

    // 2. Scheduled Events & Closures on this date
    const matchedEvents =
      selectedType === 'aulas' ||
      selectedType === 'realizadas' ||
      selectedType === 'aniversariantes'
        ? []
        : rawEventsOnDay
            .filter((e) => {
              const closure = isClosureEventType(e.type);
              // Skip duplicate standalone event chip if the class-specific cancellation already renders directly on that class card
              if (closure && e.classId && matchedClassIdsOnDay.has(e.classId)) {
                return false;
              }
              if (selectedType === 'fechamentos' && !closure) return false;
              if (selectedType === 'eventos' && closure) return false;
              if (!closure && selectedClassId !== 'all' && e.classId && e.classId !== selectedClassId) {
                return false;
              }
              if (closure && e.classId && selectedClassId !== 'all' && e.classId !== selectedClassId) {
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
                isCancelled: e.type === 'cancelado',
                isCompleted: false,
                completionReason: undefined as string | undefined,
                cancellationEvent: undefined as SchoolCalendarEvent | undefined,
                isExtraEvent: !closure,
                id: `${e.id}-${dateStr}`,
                rawId: e.id,
                title: e.title,
                subtitle: closure
                  ? e.type === 'feriado'
                    ? 'FERIADO • Escola Fechada'
                    : e.type === 'cancelado'
                    ? `CANCELADA • ${e.className || 'Sem Aula'}`
                    : 'FECHAMENTO • Sem Atendimento'
                  : `${e.type.toUpperCase()} • ${e.room || 'Atividade Extra'}`,
                time: closure ? 'Dia todo' : e.endTime ? `${e.startTime} - ${e.endTime}` : e.startTime,
                teacher: e.teacherName || 'Coordenação',
                room: e.room,
                color: closure ? 'rose' : 'amber',
                isRecurring: !!e.isRecurring,
                item: e,
              };
            });

    // Closures/Cancellations first, then sorted by time
    const items = [
      ...matchedEvents.filter((m) => m.isClosure),
      ...matchedClasses,
      ...matchedEvents.filter((m) => !m.isClosure),
    ].sort((a, b) => {
      if (a.isClosure !== b.isClosure) return a.isClosure ? -1 : 1;
      return a.time.localeCompare(b.time);
    });

    return {
      items,
      birthdaysOnDay,
      hasClosure,
      suspendsClasses,
      hasExtraActivity,
    };
  };

  // Color helper for badges and chips:
  // - Regular upcoming classes: sky blue
  // - Completed classes ("Aulas já realizadas"): GREEN (emerald)
  // - Extra events ("Atividades extras"): YELLOW (amber)
  // - Holidays / School closures / Cancelled classes ("sem aula"): RED (rose)
  const getColorStyles = (opts: {
    isClass?: boolean;
    isClosure?: boolean;
    isCancelled?: boolean;
    isCompleted?: boolean;
  }) => {
    if (opts.isClosure || opts.isCancelled) {
      return {
        bg: 'bg-rose-100 text-rose-950 border-rose-300 hover:bg-rose-200',
        dot: 'bg-rose-600',
        badge: 'bg-rose-600 text-white',
      };
    }
    if (opts.isCompleted) {
      return {
        bg: 'bg-emerald-100/95 text-emerald-950 border-emerald-400 hover:bg-emerald-200',
        dot: 'bg-emerald-600',
        badge: 'bg-emerald-600 text-white',
      };
    }
    if (!opts.isClass) {
      return {
        bg: 'bg-amber-100/95 text-amber-950 border-amber-400 hover:bg-amber-200',
        dot: 'bg-amber-500',
        badge: 'bg-amber-400 text-amber-950',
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
      color: closure ? 'rose' : 'amber',
      suspendClasses: closure ? true : false,
      className: newEvent.classId
        ? classes.find((c) => c.id === newEvent.classId)?.name
        : 'Toda a Escola (Geral)',
    });

    toast.success(
      closure
        ? `Feriado/Cancelamento "${newEvent.title}" registrado em vermelho no calendário!`
        : `Atividade extra "${newEvent.title}" adicionada em amarelo ao calendário!`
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
      color: 'amber',
      description: '',
      audience: 'todos',
      isRecurring: false,
    });
  };

  // Handle Save Holiday / School Closure / Class Cancellation
  const handleSaveClosure = (e: React.FormEvent) => {
    e.preventDefault();
    if (!closureForm.title.trim() || !closureForm.startDate) return;

    const targetCls =
      closureForm.type === 'cancelado' && closureForm.classId
        ? classes.find((c) => c.id === closureForm.classId)
        : undefined;

    const dates = enumerateDateRange(closureForm.startDate, closureForm.endDate);
    dates.forEach((dStr) => {
      store.addEvent({
        title: closureForm.title.trim(),
        date: dStr,
        startTime: targetCls ? targetCls.scheduleTime.split('-')[0].trim() : '00:00',
        endTime: targetCls ? targetCls.scheduleTime.split('-')[1]?.trim() || '23:59' : '23:59',
        type: closureForm.type,
        classId: targetCls?.id || '',
        className: targetCls ? targetCls.name : 'Toda a Escola (Fechada)',
        room: targetCls ? targetCls.room : 'Unidade Fechada',
        color: 'rose',
        suspendClasses: targetCls ? true : closureForm.suspendClasses,
        description:
          closureForm.description.trim() ||
          (closureForm.type === 'feriado'
            ? 'Feriado cadastrado — sem expediente escolar.'
            : closureForm.type === 'cancelado'
            ? 'Aula cancelada — não ocorrerá nesta data.'
            : 'Fechamento programado — unidade não abrirá nesta data.'),
        audience: targetCls ? 'turma' : 'todos',
        isRecurring: false,
      });
    });

    toast.success(
      dates.length > 1
        ? `${dates.length} dias marcados em vermelho como "${closureForm.title}".`
        : `Dia marcado em vermelho como "${closureForm.title}".`
    );

    setIsAddClosureOpen(false);
    setClosureForm({
      title: '',
      type: 'feriado',
      classId: '',
      startDate: new Date().toISOString().split('T')[0],
      endDate: '',
      suspendClasses: true,
      description: '',
    });
  };

  const handleToggleCancelClassOnDate = (cls: ClassItem, dateStr: string, existingCancel?: SchoolCalendarEvent) => {
    if (existingCancel) {
      store.deleteEvent(existingCancel.id);
      toast.success(`Aula de "${cls.name}" em ${dateStr} reativada no calendário.`);
      setSelectedItemDetail(null);
      return;
    }
    store.addEvent({
      title: `Cancelada: ${cls.name}`,
      date: dateStr,
      startTime: cls.scheduleTime.split('-')[0]?.trim() || '00:00',
      endTime: cls.scheduleTime.split('-')[1]?.trim() || '23:59',
      type: 'cancelado',
      classId: cls.id,
      className: cls.name,
      room: cls.room,
      teacherName: cls.teacherName,
      color: 'rose',
      suspendClasses: true,
      description: 'Aula cancelada manualmente no calendário de horários.',
      audience: 'turma',
      isRecurring: false,
    });
    toast.success(`Aula de "${cls.name}" marcada como cancelada (vermelho) em ${dateStr}.`);
    setSelectedItemDetail(null);
  };

  const agendaList = useMemo(() => {
    const list: Array<{
      dateStr: string;
      date: Date;
      formattedDate: string;
      hasClosure: boolean;
      hasExtraActivity: boolean;
      birthdaysOnDay: BirthdayEntry[];
      items: ReturnType<typeof getDayData>['items'];
    }> = [];

    calendarDays
      .filter((d) => d.isCurrentMonth)
      .forEach((d) => {
        const dayData = getDayData(d.weekdayKey, d.dateStr);
        if (dayData.items.length > 0 || dayData.birthdaysOnDay.length > 0) {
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
            birthdaysOnDay: dayData.birthdaysOnDay,
            items: dayData.items,
          });
        }
      });

    return list;
  }, [
    calendarDays,
    classes,
    events,
    lessonLogs,
    attendance,
    pedagogicalExecutions,
    allBirthdayEntries,
    selectedClassId,
    selectedType,
    searchTerm,
  ]);

  const weekRows = Math.max(4, Math.ceil(calendarDays.length / 7));
  const gridRowsClass =
    weekRows <= 4
      ? 'lg:grid-rows-4'
      : weekRows === 5
      ? 'lg:grid-rows-5'
      : 'lg:grid-rows-6';

  return (
    <div className="space-y-5">
      <div
        className={`bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col ${
          fitViewport ? 'lg:h-[calc(100dvh-108px)] lg:min-h-[500px]' : ''
        }`}
      >
        {/* SINGLE-ROW COMPACT HEADER */}
        <div className="shrink-0 border-b border-slate-200 bg-slate-50/80 px-2.5 py-1.5">
          <div className="flex items-center gap-1.5 overflow-x-auto subtle-scrollbar">
            <button
              type="button"
              onClick={() => setIsAddEventOpen(true)}
              className="h-7 px-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-[11px] flex items-center gap-1 transition whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Evento</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAddClosureOpen(true)}
              className="h-7 px-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-[11px] flex items-center gap-1 transition whitespace-nowrap shrink-0"
            >
              <CalendarOff className="w-3.5 h-3.5" />
              <span>Fechado</span>
            </button>

            <div className="flex items-center h-7 bg-white border border-slate-200 rounded-lg p-0.5 shrink-0">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition"
                title="Mês Anterior"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleToday}
                className="px-1.5 py-0.5 text-[11px] font-bold text-slate-700 hover:text-indigo-600 hover:bg-slate-100 rounded transition whitespace-nowrap"
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition"
                title="Próximo Mês"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <h2 className="text-xs xl:text-sm font-black text-slate-900 tracking-tight flex items-center gap-1 px-0.5 whitespace-nowrap shrink-0">
              <CalendarIcon className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>{monthTitle}</span>
            </h2>

            <div className="h-4 w-px bg-slate-200 shrink-0 mx-0.5" aria-hidden="true" />

            <div className="flex items-center gap-1 h-7 bg-white px-1.5 border border-slate-200 rounded-lg text-[11px] shrink-0">
              <Users className="w-3 h-3 text-slate-400 shrink-0" />
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="bg-transparent font-medium text-slate-700 outline-none cursor-pointer max-w-[130px] xl:max-w-[155px]"
              >
                <option value="all">Turmas ({classes.length})</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.courseName})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1 h-7 bg-white px-1.5 border border-slate-200 rounded-lg text-[11px] shrink-0">
              <Filter className="w-3 h-3 text-slate-400 shrink-0" />
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="bg-transparent font-medium text-slate-700 outline-none cursor-pointer max-w-[125px] xl:max-w-[150px]"
              >
                <option value="all">Todos os itens</option>
                <option value="aulas">Turmas Fixas</option>
                <option value="realizadas">Aulas Realizadas</option>
                <option value="eventos">Eventos Extras</option>
                <option value="fechamentos">Feriados / Fechado</option>
                <option value="aniversariantes">Aniv. ({monthBirthdays.length})</option>
              </select>
            </div>

            <div className="relative flex-1 min-w-[120px] max-w-[210px] shrink-0">
              <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar turma, sala..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-7 pl-6 pr-2 bg-white border border-slate-200 rounded-lg text-[11px] outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center h-7 bg-white border border-slate-200 p-0.5 rounded-lg shrink-0 ml-auto">
              <button
                type="button"
                onClick={() => setViewMode('tabela')}
                className={`h-full px-2 rounded text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
                  viewMode === 'tabela'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Grid className="w-3 h-3" />
                <span>Datas</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('lista')}
                className={`h-full px-2 rounded text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
                  viewMode === 'lista'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <List className="w-3 h-3" />
                <span>Lista</span>
              </button>
            </div>
          </div>
        </div>

      {/* VIEW MODE 1: TABELA QUADRADA (2-COL CARDS UP TO 8 VISIBLE + INTERNAL SCROLL) */}
      {viewMode === 'tabela' && (
        <div className={`overflow-x-auto ${fitViewport ? 'flex-1 min-h-0 flex flex-col' : ''}`}>
          <div
            className={`${
              fitViewport ? 'min-w-[780px] xl:min-w-0 flex-1 min-h-0 flex flex-col' : 'min-w-[920px]'
            }`}
          >
            {/* Weekday Column Headers */}
            <div className="shrink-0 grid grid-cols-7 border-b border-slate-200 bg-slate-100/80 text-center font-bold text-[11px] text-slate-600 uppercase tracking-wider">
              {WEEKDAYS.map((w, idx) => (
                <div
                  key={idx}
                  className={`${
                    fitViewport ? 'py-1.5' : 'py-2.5'
                  } border-r border-slate-200 last:border-r-0`}
                >
                  <span className="hidden sm:inline">{w.full}</span>
                  <span className="sm:hidden">{w.short}</span>
                </div>
              ))}
            </div>

            {/* Square Days Grid */}
            <div
              className={`grid grid-cols-7 divide-y divide-slate-200 border-b border-slate-200 ${
                fitViewport ? `flex-1 min-h-0 ${gridRowsClass}` : ''
              }`}
            >
              {calendarDays.map((day, idx) => {
                const {
                  items: daySchedule,
                  birthdaysOnDay,
                  hasClosure,
                  hasExtraActivity,
                } = getDayData(day.weekdayKey, day.dateStr);
                const totalChipsOnDay =
                  daySchedule.length + (day.isLastDayOfMonth ? 1 : 0);
                const hasMoreThanEight = totalChipsOnDay > 8;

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
                    ? 'bg-amber-500 text-slate-950 border-2 border-amber-600 ring-2 ring-blue-500 ring-offset-1 shadow-xs'
                    : 'bg-amber-100 text-amber-950 border-2 border-amber-500 font-extrabold shadow-2xs'
                  : day.isToday
                  ? 'bg-blue-600 text-white shadow-xs'
                  : day.isCurrentMonth
                  ? 'text-slate-800'
                  : 'text-slate-400';

                return (
                  <div
                    key={idx}
                    className={`${
                      fitViewport ? 'h-[140px] lg:h-auto lg:min-h-0' : 'h-[168px]'
                    } p-1.5 border-r border-slate-200 last:border-r-0 flex flex-col transition group overflow-hidden ${cellBgClass}`}
                  >
                    {/* Pinned Day Number Header */}
                    <div className={`shrink-0 flex items-center justify-between gap-1 ${fitViewport ? 'mb-1' : 'mb-1.5'}`}>
                      <div className="flex items-center gap-1 min-w-0 flex-1">
                        <span
                          className={`inline-flex items-center justify-center text-xs font-bold rounded-full w-6 h-6 shrink-0 transition ${dayNumberBadgeClass}`}
                          title={
                            hasClosure
                              ? 'Dia de feriado / escola fechada / sem aula'
                              : hasExtraActivity
                              ? 'Dia com atividades extras agendadas'
                              : undefined
                          }
                        >
                          {day.dayNumber}
                        </span>
                        {birthdaysOnDay.length > 0 && (
                          <>
                            <span className="text-[11px] font-bold text-slate-400 shrink-0">-</span>
                            <button
                              type="button"
                              onClick={() =>
                                setBirthdayModalData({
                                  mode: 'day',
                                  dateStr: day.dateStr,
                                  title: `Aniversariantes do dia ${day.dayNumber}/${String(
                                    day.date.getMonth() + 1
                                  ).padStart(2, '0')}`,
                                  entries: birthdaysOnDay,
                                })
                              }
                              className="flex items-center gap-1 min-w-0 text-left px-1.5 py-0.5 rounded-md text-[9.5px] font-bold border border-fuchsia-300 bg-fuchsia-100/90 hover:bg-fuchsia-200 text-fuchsia-950 cursor-pointer transition"
                              title={birthdaysOnDay.map((b) => `${b.name} (${b.category})`).join(', ')}
                            >
                              <Cake className="w-2.5 h-2.5 text-fuchsia-700 shrink-0" />
                              <span className="truncate">
                                {birthdaysOnDay.length === 1
                                  ? `Aniv: ${birthdaysOnDay[0].name}`
                                  : `${birthdaysOnDay.length} Aniv: ${birthdaysOnDay[0].name.split(' ')[0]}…`}
                              </span>
                            </button>
                          </>
                        )}
                        {hasMoreThanEight && (
                          <span
                            className="px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-800 text-[9px] font-extrabold shrink-0"
                            title={`${daySchedule.length} itens neste dia — role para baixo dentro do dia`}
                          >
                            +{daySchedule.length - 8} ↓
                          </span>
                        )}
                      </div>

                      {/* Quick Add Event or Closure on Hover */}
                      <div className="hidden group-hover:flex items-center gap-0.5 shrink-0 transition">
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
                          title="Marcar Feriado / Fechamento / Cancelar Aula"
                        >
                          <CalendarOff className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNewEvent((prev) => ({ ...prev, date: day.dateStr }));
                            setIsAddEventOpen(true);
                          }}
                          className="p-0.5 hover:bg-amber-100 hover:text-amber-700 text-slate-400 rounded transition"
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
                          const colorStyle = getColorStyles({
                            isClass,
                            isClosure: item.isClosure,
                            isCancelled: item.isCancelled,
                            isCompleted: item.isCompleted,
                          });

                          return (
                            <div
                              key={item.id}
                              onClick={() =>
                                setSelectedItemDetail({
                                  type: item.type,
                                  item: item.item,
                                  dateStr: day.dateStr,
                                  isCompleted: item.isCompleted,
                                  completionReason: item.completionReason,
                                  isCancelled: item.isCancelled,
                                  cancellationEvent: item.cancellationEvent,
                                })
                              }
                              className={`${
                                item.isClosure ? 'col-span-2' : 'col-span-1'
                              } px-1.5 py-1 rounded-md text-[9.5px] font-semibold border flex items-center gap-1 cursor-pointer transition shadow-2xs min-w-0 ${colorStyle.bg}`}
                              title={`${item.time} - ${item.title}${item.isCompleted ? ' (Aula realizada)' : ''}${
                                item.isCancelled ? ' (Cancelada / Sem aula)' : ''
                              }${item.room ? ` (${item.room})` : ''}`}
                            >
                              {item.isClosure || item.isCancelled ? (
                                <CalendarOff className="w-2.5 h-2.5 text-rose-700 shrink-0" />
                              ) : item.isCompleted ? (
                                <CheckCircle2 className="w-2.5 h-2.5 text-emerald-700 shrink-0" />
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
                              <span className={`truncate ${item.isCancelled ? 'line-through' : ''}`}>
                                {item.title}
                              </span>
                            </div>
                          );
                        })}

                        {day.isLastDayOfMonth && (
                          <button
                            type="button"
                            onClick={() =>
                              setBirthdayModalData({
                                mode: 'month',
                                dateStr: day.dateStr,
                                title: `Lista Completa — Aniversariantes de ${monthTitle}`,
                                entries: monthBirthdays,
                              })
                            }
                            className="col-span-2 px-1.5 py-1 rounded-md text-[9.5px] font-extrabold border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 flex items-center justify-between gap-1 cursor-pointer transition min-w-0"
                            title="Ver lista completa de aniversariantes do mês no fechamento do mês"
                          >
                            <span className="inline-flex items-center gap-1 truncate">
                              <Sparkles className="w-2.5 h-2.5 text-indigo-600 shrink-0" />
                              <span className="truncate">Aniversariantes do Mês</span>
                            </span>
                            <span className="font-mono tabular-nums text-[9px] font-bold shrink-0">
                              {monthBirthdays.length}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW MODE 2: LISTA (AGENDA COM DIAS, AULAS REALIZADAS VERDES, EXTRAS AMARELOS E SEM AULA VERMELHOS) */}
      {viewMode === 'lista' && (
        <div
          className={`space-y-6 ${
            fitViewport ? 'flex-1 min-h-0 overflow-y-auto subtle-scrollbar p-4' : 'p-5'
          }`}
        >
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
                    ? 'bg-amber-50/60 border-amber-200'
                    : 'bg-white border-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200/80">
                  <div
                    className={`w-2.5 h-2.5 rounded-full ${
                      dayGroup.hasClosure
                        ? 'bg-rose-600'
                        : dayGroup.hasExtraActivity
                        ? 'bg-amber-500'
                        : 'bg-indigo-600'
                    }`}
                  />
                  <h3 className="font-black text-sm text-slate-900 tracking-tight">
                    {dayGroup.formattedDate}
                  </h3>
                  {dayGroup.hasClosure && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 bg-rose-600 text-white rounded-full">
                      Sem Aula / Escola Fechada
                    </span>
                  )}
                  {!dayGroup.hasClosure && dayGroup.hasExtraActivity && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 bg-amber-400 text-amber-950 rounded-full">
                      Atividades Extras
                    </span>
                  )}
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-white text-slate-600 border border-slate-200 rounded-full ml-auto">
                    {dayGroup.items.length + (dayGroup.birthdaysOnDay.length > 0 ? 1 : 0)}{' '}
                    {dayGroup.items.length + (dayGroup.birthdaysOnDay.length > 0 ? 1 : 0) === 1 ? 'item' : 'itens'}
                  </span>
                </div>

                {dayGroup.birthdaysOnDay.length > 0 && (
                  <div className="p-3 rounded-xl border border-fuchsia-200 bg-fuchsia-50/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Cake className="w-4 h-4 text-fuchsia-700 shrink-0" />
                      <div>
                        <span className="font-bold text-fuchsia-950">
                          Aniversariantes do dia ({dayGroup.birthdaysOnDay.length}):{' '}
                        </span>
                        <span className="text-fuchsia-900">
                          {dayGroup.birthdaysOnDay
                            .map((b) => `${b.name} (${b.category})`)
                            .join(' · ')}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setBirthdayModalData({
                          mode: 'day',
                          dateStr: dayGroup.dateStr,
                          title: `Aniversariantes — ${dayGroup.formattedDate}`,
                          entries: dayGroup.birthdaysOnDay,
                        })
                      }
                      className="text-xs font-bold text-fuchsia-800 hover:underline shrink-0"
                    >
                      Ver detalhes
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {dayGroup.items.map((item) => {
                    const isClass = item.type === 'class';
                    const colorStyle = getColorStyles({
                      isClass,
                      isClosure: item.isClosure,
                      isCancelled: item.isCancelled,
                      isCompleted: item.isCompleted,
                    });

                    return (
                      <div
                        key={item.id}
                        onClick={() =>
                          setSelectedItemDetail({
                            type: item.type,
                            item: item.item,
                            dateStr: dayGroup.dateStr,
                            isCompleted: item.isCompleted,
                            completionReason: item.completionReason,
                            isCancelled: item.isCancelled,
                            cancellationEvent: item.cancellationEvent,
                          })
                        }
                        className={`p-3.5 rounded-2xl border shadow-2xs hover:shadow-xs transition cursor-pointer flex flex-col justify-between space-y-2 group ${
                          item.isClosure || item.isCancelled
                            ? 'bg-rose-100/70 border-rose-300 hover:border-rose-400'
                            : item.isCompleted
                            ? 'bg-emerald-50/85 border-emerald-300 hover:border-emerald-400'
                            : !isClass
                            ? 'bg-amber-50/85 border-amber-300 hover:border-amber-400'
                            : 'bg-white border-slate-200 hover:border-sky-300'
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
                                  {(item.item as SchoolCalendarEvent).type === 'feriado'
                                    ? 'FERIADO'
                                    : (item.item as SchoolCalendarEvent).type === 'cancelado'
                                    ? 'CANCELADO'
                                    : 'FECHAMENTO'}
                                </>
                              ) : item.isCancelled ? (
                                <>
                                  <CalendarOff className="w-2.5 h-2.5" />
                                  AULA CANCELADA
                                </>
                              ) : item.isCompleted ? (
                                <>
                                  <CheckCircle2 className="w-2.5 h-2.5" />
                                  AULA REALIZADA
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
                            <h4
                              className={`font-bold text-sm text-slate-900 mt-1 group-hover:text-indigo-700 transition ${
                                item.isCancelled ? 'line-through' : ''
                              }`}
                            >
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

      {/* COMPACT LEGEND FOOTER BELOW CALENDAR */}
      <div className="shrink-0 bg-slate-50/80 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-200 border-2 border-sky-500 inline-block" />
            Aulas comuns
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-200 border-2 border-emerald-600 inline-block" />
            Aulas já realizadas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-200 border-2 border-amber-500 inline-block" />
            Atividades extras
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" />
            Feriado / Fechado / Cancelado
          </span>
        </div>

        <button
          type="button"
          onClick={() =>
            setBirthdayModalData({
              mode: 'month',
              title: `Aniversariantes de ${monthTitle}`,
              entries: monthBirthdays,
            })
          }
          className="inline-flex items-center gap-1 text-fuchsia-700 hover:underline font-bold cursor-pointer whitespace-nowrap"
          title="Abrir lista completa de aniversariantes do mês"
        >
          <Cake className="w-3.5 h-3.5 text-fuchsia-600" />
          <span>Aniversariantes do mês ({monthBirthdays.length})</span>
        </button>
      </div>
      </div>

      {/* FIM DO MÊS: LISTA COMPLETA DE TODOS OS ANIVERSARIANTES DO MÊS (ABAIXO DO CALENDÁRIO) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-fuchsia-100 text-fuchsia-700 flex items-center justify-center shrink-0">
              <Cake className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Lembrete de Fim do Mês — Aniversariantes de {monthTitle}
              </h3>
              <p className="text-xs text-slate-500">
                Lista completa de todos os alunos e colaboradores aniversariantes do mês ({monthBirthdays.length} no total)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setBirthdayModalData({
                mode: 'month',
                title: `Lista Completa — Aniversariantes de ${monthTitle}`,
                entries: monthBirthdays,
              })
            }
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-fuchsia-50 hover:border-fuchsia-300 text-xs font-bold text-fuchsia-800 transition whitespace-nowrap"
          >
            Abrir Lista em Tela Cheia ({monthBirthdays.length})
          </button>
        </div>

        {monthBirthdays.length === 0 ? (
          <div className="p-4 bg-white border border-slate-200 rounded-xl text-xs text-slate-500">
            Nenhum aluno ou colaborador com aniversário cadastrado em {monthTitle}.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {monthBirthdays.map((b) => (
              <div
                key={b.id}
                className="bg-white border border-slate-200 rounded-xl p-3 flex items-start justify-between gap-2 text-xs hover:border-fuchsia-300 transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums font-bold text-fuchsia-700">
                    <span>
                      {String(b.day).padStart(2, '0')}/{String(b.month).padStart(2, '0')}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="font-sans text-slate-500 font-semibold">{b.category}</span>
                  </div>
                  <p className="font-bold text-slate-900 truncate mt-0.5">{b.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">{b.detail}</p>
                </div>
                {b.turningAge !== null && b.turningAge > 0 && (
                  <span className="font-mono tabular-nums text-[11px] font-bold text-slate-700 shrink-0">
                    {b.turningAge} anos
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MODAL: ANIVERSARIANTES (DO DIA OU LISTA COMPLETA DO MÊS) */}
      {birthdayModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-fuchsia-100 text-fuchsia-700 flex items-center justify-center">
                  <Cake className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">{birthdayModalData.title}</h3>
                  <p className="text-xs text-slate-500">
                    {birthdayModalData.entries.length} aniversariante(s) encontrado(s) · Alunos e Equipe
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBirthdayModalData(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto subtle-scrollbar divide-y divide-slate-100">
              {birthdayModalData.entries.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Nenhum aniversariante registrado para este período.
                </div>
              ) : (
                birthdayModalData.entries.map((entry) => (
                  <div key={entry.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-fuchsia-50 border border-fuchsia-200 flex flex-col items-center justify-center shrink-0 font-mono tabular-nums">
                        <span className="text-sm font-black text-fuchsia-700 leading-none">
                          {String(entry.day).padStart(2, '0')}
                        </span>
                        <span className="text-[10px] font-bold text-fuchsia-600">
                          /{String(entry.month).padStart(2, '0')}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-slate-900 truncate">{entry.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {entry.category} · {entry.detail}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                      {entry.turningAge !== null && entry.turningAge > 0 && (
                        <span className="text-xs font-bold text-slate-700">
                          {entry.turningAge} anos
                        </span>
                      )}
                      {entry.phone && (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {entry.phone}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100 shrink-0">
              <button
                type="button"
                onClick={() => setBirthdayModalData(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: NOVO EVENTO AGENDADO (ATIVIDADE EXTRA EM AMARELO) */}
      {isAddEventOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 bg-amber-100 text-amber-700 rounded-xl flex items-center justify-center font-bold">
                  <CalendarIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Agendar Atividade Extra / Evento</h3>
                  <p className="text-xs text-slate-500">
                    Os cards de eventos extras ficam em amarelo e circulam a data de amarelo no calendário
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
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-amber-400"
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
                        color: isClosureEventType(nextType) ? 'rose' : 'amber',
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
                    <option value="cancelado">Cancelamento (Sem Aula)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Destaque no Calendário
                  </label>
                  <div
                    className={`w-full px-3 py-2 rounded-xl font-bold flex items-center gap-2 border ${
                      isClosureEventType(newEvent.type)
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        isClosureEventType(newEvent.type) ? 'bg-rose-600' : 'bg-amber-500'
                      }`}
                    />
                    <span>
                      {isClosureEventType(newEvent.type)
                        ? 'Vermelho (Sem Aula)'
                        : 'Amarelo (Atividade Extra)'}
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
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl shadow-sm transition"
                >
                  Salvar Evento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CADASTRAR FERIADO, FECHAMENTO OU CANCELAMENTO DE AULA */}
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
                    Feriado, Fechamento ou Cancelamento
                  </h3>
                  <p className="text-xs text-rose-700 font-medium">
                    Sempre que não houver aula (feriado, fechado ou cancelado), o destaque fica vermelho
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
                  Motivo / Nome do Feriado, Fechamento ou Cancelamento *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Feriado de Natal, Recesso, Aula cancelada por chuva, Dedetização..."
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
                    onChange={(e) => {
                      const nextType = e.target.value as 'feriado' | 'fechamento' | 'cancelado';
                      setClosureForm({
                        ...closureForm,
                        type: nextType,
                        classId: nextType === 'cancelado' ? closureForm.classId : '',
                      });
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none"
                  >
                    <option value="feriado">Feriado</option>
                    <option value="fechamento">Fechamento / Recesso</option>
                    <option value="cancelado">Aula Cancelada / Sem Aula</option>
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

              {closureForm.type === 'cancelado' && (
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">
                    Turma Cancelada (opcional)
                  </label>
                  <select
                    value={closureForm.classId}
                    onChange={(e) => setClosureForm({ ...closureForm, classId: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium outline-none"
                  >
                    <option value="">Todas as turmas (dia inteiro sem aula)</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.courseName} • {c.scheduleTime})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {!closureForm.classId && (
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
                      Oculta os cards das turmas comuns na(s) data(s) fechada(s) para deixar claro que não haverá aula.
                    </span>
                  </span>
                </label>
              )}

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
                  Salvar em Vermelho
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DETALHES DO ITEM (TURMA, AULA REALIZADA, ATIVIDADE EXTRA OU FECHAMENTO/CANCELAMENTO) */}
      {selectedItemDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
                    selectedItemDetail.isCancelled ||
                    (selectedItemDetail.type === 'event' &&
                      isClosureEventType(selectedItemDetail.item.type))
                      ? 'bg-rose-100 text-rose-700'
                      : selectedItemDetail.type === 'class' && selectedItemDetail.isCompleted
                      ? 'bg-emerald-100 text-emerald-700'
                      : selectedItemDetail.type === 'class'
                      ? 'bg-sky-100 text-sky-700'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {selectedItemDetail.isCancelled ||
                  (selectedItemDetail.type === 'event' &&
                    isClosureEventType(selectedItemDetail.item.type)) ? (
                    <CalendarOff className="w-5 h-5" />
                  ) : selectedItemDetail.type === 'class' && selectedItemDetail.isCompleted ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : selectedItemDetail.type === 'class' ? (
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
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    {selectedItemDetail.isCancelled
                      ? 'Aula Cancelada / Sem Aula'
                      : selectedItemDetail.type === 'class' && selectedItemDetail.isCompleted
                      ? `Aula Já Realizada${
                          selectedItemDetail.completionReason
                            ? ` • ${selectedItemDetail.completionReason}`
                            : ''
                        }`
                      : selectedItemDetail.type === 'class'
                      ? 'Turma Regular Prevista'
                      : isClosureEventType(selectedItemDetail.item.type)
                      ? 'Feriado / Fechamento / Sem Aula'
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
                    <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
                    Data selecionada: <strong>{selectedItemDetail.dateStr}</strong>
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

            <div className="flex justify-between items-center pt-3 border-t border-slate-100 gap-2">
              {selectedItemDetail.type === 'class' ? (
                <button
                  type="button"
                  onClick={() =>
                    handleToggleCancelClassOnDate(
                      selectedItemDetail.item,
                      selectedItemDetail.dateStr,
                      selectedItemDetail.cancellationEvent
                    )
                  }
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition ${
                    selectedItemDetail.isCancelled
                      ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                      : 'text-rose-600 hover:bg-rose-50 border border-rose-200'
                  }`}
                >
                  <CalendarOff className="w-3.5 h-3.5" />
                  <span>
                    {selectedItemDetail.isCancelled
                      ? 'Reativar Aula neste Dia'
                      : 'Cancelar Aula neste Dia'}
                  </span>
                </button>
              ) : (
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
                      ? 'Excluir Feriado / Cancelamento'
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
