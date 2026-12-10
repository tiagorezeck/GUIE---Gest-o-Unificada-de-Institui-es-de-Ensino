import React, { useMemo, useState } from 'react';
import { Course, Teacher, Room, ClassItem, Colaborador } from '../../../types';
import { PlusCircle, BookOpen, Check, MapPin, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { formatRoomList } from '../../../utils/classSorting';

interface Props {
  courses: Course[];
  teachers: Teacher[];
  colaboradores?: Colaborador[];
  rooms: Room[];
  onAddClass: (classData: Omit<ClassItem, 'id' | 'enrolledStudentIds'>) => void;
  onSuccess: () => void;
}

export const AddClassTab: React.FC<Props> = ({
  courses,
  teachers,
  colaboradores = [],
  rooms,
  onAddClass,
  onSuccess,
}) => {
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

  const initialCourse = courses[0];
  const getDefaultRoomsForCourse = (course?: Course): string[] => {
    if (course && Array.isArray(course.rooms) && course.rooms.length > 0) {
      const valid = course.rooms.filter((rn) => rooms.some((r) => r.name === rn));
      if (valid.length > 0) return valid;
    }
    return rooms[0]?.name ? [rooms[0].name] : [];
  };

  const [name, setName] = useState('');
  const [courseId, setCourseId] = useState(initialCourse?.id || '');
  const [teacherId, setTeacherId] = useState(registeredTeachers[0]?.id || '');
  const [selectedRooms, setSelectedRooms] = useState<string[]>(() =>
    getDefaultRoomsForCourse(initialCourse)
  );
  const [scheduleDays, setScheduleDays] = useState<string[]>(['Segunda', 'Quarta']);
  const [startTime, setStartTime] = useState('19:00');
  const [endTime, setEndTime] = useState('20:30');
  const [maxCapacity, setMaxCapacity] = useState(16);
  const [startDate, setStartDate] = useState('2026-03-01');
  const [endDate, setEndDate] = useState('2026-12-15');

  const daysOfWeek = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

  const sortDaysOrder = (days: string[]) =>
    [...days].sort((a, b) => daysOfWeek.indexOf(a) - daysOfWeek.indexOf(b));

  const toggleDay = (day: string) => {
    if (scheduleDays.includes(day)) {
      setScheduleDays(scheduleDays.filter((d) => d !== day));
    } else {
      setScheduleDays(sortDaysOrder([...scheduleDays, day]));
    }
  };

  const toggleRoom = (roomName: string) => {
    setSelectedRooms((prev) =>
      prev.includes(roomName) ? prev.filter((item) => item !== roomName) : [...prev, roomName]
    );
  };

  const handleCourseChange = (nextCourseId: string) => {
    setCourseId(nextCourseId);
    const nextCourse = courses.find((c) => c.id === nextCourseId);
    if (nextCourse && Array.isArray(nextCourse.rooms) && nextCourse.rooms.length > 0) {
      const matched = nextCourse.rooms.filter((rn) => rooms.some((r) => r.name === rn));
      if (matched.length > 0) {
        setSelectedRooms(matched);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const selectedCourse = courses.find((c) => c.id === courseId) || courses[0];
    if (!selectedCourse) {
      toast.error('Cadastre um curso antes de abrir uma turma.');
      return;
    }

    const selectedTeacher = registeredTeachers.find((t) => t.id === teacherId);
    if (!selectedTeacher) {
      toast.error(
        'Selecione um professor cadastrado no sistema (inclusive Freelancer cadastrado como professor).'
      );
      return;
    }

    if (rooms.length > 0 && selectedRooms.length === 0) {
      toast.error('Selecione pelo menos uma sala para a turma.');
      return;
    }

    try {
      onAddClass({
        name: name || `${selectedCourse.name.substring(0, 3).toUpperCase()}-${startTime.replace(':', '')}`,
        courseId: selectedCourse.id,
        courseName: selectedCourse.name,
        teacherId: selectedTeacher.id,
        teacherName: selectedTeacher.name,
        room: selectedRooms.length > 0 ? formatRoomList(selectedRooms) : 'Sala a definir',
        rooms: selectedRooms,
        scheduleDays: scheduleDays.length > 0 ? sortDaysOrder(scheduleDays) : ['Segunda'],
        scheduleTime: `${startTime} - ${endTime}`,
        maxCapacity,
        status: 'Aberta',
        startDate,
        endDate,
      });
      toast.success('Turma cadastrada com sucesso!');
      onSuccess();
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível cadastrar a turma.');
    }
  };

  return (
    <div className="w-full space-y-6">
      <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200">
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-indigo-600" />
          Abertura de Nova Turma
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Defina o cronograma de aulas, professor cadastrado (CLT, PJ ou Freelancer), uma ou mais salas e limite de alunos.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-2xl shadow-xs border border-slate-200 space-y-5 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Código / Nome da Turma *
            </label>
            <input
              type="text"
              placeholder="Ex: ING-A2-SABADO"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
              required
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Curso Vinculado *</label>
            <select
              value={courseId}
              onChange={(e) => handleCourseChange(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.level})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Professor Responsável * (apenas professores cadastrados, incl. Freelancer)
            </label>
            <select
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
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
            {registeredTeachers.length === 0 && (
              <p className="mt-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Nenhum professor cadastrado. Cadastre um professor (ou Freelancer em Docência) no RH.</span>
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block font-medium text-slate-700">
                Salas de Aula * (selecione uma ou mais)
              </label>
              <span className="text-[10px] font-semibold text-indigo-600">
                {selectedRooms.length} selecionada(s)
              </span>
            </div>
            {rooms.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 p-2.5 border border-slate-300 rounded-lg bg-slate-50/70">
                {rooms.map((r) => {
                  const active = selectedRooms.includes(r.name);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => toggleRoom(r.name)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      {active ? <Check className="w-3 h-3" /> : <MapPin className="w-3 h-3 text-slate-400" />}
                      <span>{r.name}</span>
                      <span className={`text-[10px] ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                        ({r.capacity} lug.)
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                Cadastre salas em Conf. da Escola para selecionar ambientes.
              </p>
            )}
          </div>
        </div>

        {/* Days of Week */}
        <div>
          <label className="block font-medium text-slate-700 mb-2">
            Dias da Semana das Aulas *
          </label>
          <div className="flex flex-wrap gap-2">
            {daysOfWeek.map((day) => {
              const active = scheduleDays.includes(day);
              return (
                <button
                  type="button"
                  key={day}
                  onClick={() => toggleDay(day)}
                  className={`px-3 py-1.5 rounded-lg font-medium text-xs border transition ${
                    active
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        {/* Schedule & Capacity */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Horário de Início</label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
              required
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Horário de Término</label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
              required
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Capacidade Máxima (Vagas)
            </label>
            <input
              type="number"
              min="5"
              max="40"
              value={maxCapacity}
              onChange={(e) => setMaxCapacity(Number(e.target.value))}
              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
              required
            />
          </div>
        </div>

        {/* Start / End Dates */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Data de Início do Período</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
              required
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Data Prevista de Término</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
              required
            />
          </div>
        </div>

        <div className="flex justify-end pt-4 border-t border-slate-200">
          <button
            type="submit"
            disabled={registeredTeachers.length === 0}
            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl font-semibold flex items-center space-x-2 shadow-md transition"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Cadastrar Turma</span>
          </button>
        </div>
      </form>
    </div>
  );
};
