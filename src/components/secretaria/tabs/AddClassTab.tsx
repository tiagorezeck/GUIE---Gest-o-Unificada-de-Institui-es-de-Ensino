import React, { useState } from 'react';
import { Course, Teacher, Room, ClassItem } from '../../../types';
import { PlusCircle, BookOpen, Clock, Calendar, CheckCircle } from 'lucide-react';

interface Props {
  courses: Course[];
  teachers: Teacher[];
  rooms: Room[];
  onAddClass: (classData: Omit<ClassItem, 'id' | 'enrolledStudentIds'>) => void;
  onSuccess: () => void;
}

export const AddClassTab: React.FC<Props> = ({
  courses,
  teachers,
  rooms,
  onAddClass,
  onSuccess,
}) => {
  const [name, setName] = useState('');
  const [courseId, setCourseId] = useState(courses[0]?.id || '');
  const [teacherId, setTeacherId] = useState(teachers[0]?.id || '');
  const [room, setRoom] = useState(rooms[0]?.name || 'Sala 01');
  const [scheduleDays, setScheduleDays] = useState<string[]>(['Segunda', 'Quarta']);
  const [startTime, setStartTime] = useState('19:00');
  const [endTime, setEndTime] = useState('20:30');
  const [maxCapacity, setMaxCapacity] = useState(16);
  const [startDate, setStartDate] = useState('2026-03-01');
  const [endDate, setEndDate] = useState('2026-12-15');

  const daysOfWeek = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

  const toggleDay = (day: string) => {
    if (scheduleDays.includes(day)) {
      setScheduleDays(scheduleDays.filter((d) => d !== day));
    } else {
      setScheduleDays([...scheduleDays, day]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const selectedCourse = courses.find((c) => c.id === courseId) || courses[0];
    const selectedTeacher = teachers.find((t) => t.id === teacherId) || teachers[0];

    onAddClass({
      name: name || `${selectedCourse.name.substring(0, 3).toUpperCase()}-${startTime.replace(':', '')}`,
      courseId: selectedCourse.id,
      courseName: selectedCourse.name,
      teacherId: selectedTeacher.id,
      teacherName: selectedTeacher.name,
      room,
      scheduleDays: scheduleDays.length > 0 ? scheduleDays : ['Segunda'],
      scheduleTime: `${startTime} - ${endTime}`,
      maxCapacity,
      status: 'Aberta',
      startDate,
      endDate,
    });

    onSuccess();
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200">
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-indigo-600" />
          Abertura de Nova Turma
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Defina o cronograma de aulas, professor responsável, sala equipada e limite de alunos.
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
              onChange={(e) => setCourseId(e.target.value)}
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
            <label className="block font-medium text-slate-700 mb-1">Professor Responsável *</label>
            <select
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.specialty})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Sala de Aula *</label>
            <select
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.name}>
                  {r.name} (Capacidade: {r.capacity} lugares)
                </option>
              ))}
            </select>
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
            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center space-x-2 shadow-md transition"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Cadastrar Turma</span>
          </button>
        </div>
      </form>
    </div>
  );
};
