import React from 'react';
import { Student, ClassItem, Course, Room, PreEnrollment } from '../../../types';
import {
  Users,
  BookOpen,
  MapPin,
  TrendingUp,
  UserCheck,
  Clock,
  Sparkles,
  Calendar,
  ArrowRight,
} from 'lucide-react';

interface Props {
  students: Student[];
  classes: ClassItem[];
  courses: Course[];
  rooms: Room[];
  preEnrollments: PreEnrollment[];
  onGoToTab: (index: number) => void;
}

export const SecretariaDashboardTab: React.FC<Props> = ({
  students,
  classes,
  courses,
  rooms,
  preEnrollments,
  onGoToTab,
}) => {
  const activeStudents = students.filter((s) => s.status === 'Ativo');
  const pendingPre = preEnrollments.filter((p) => p.status === 'Pendente');

  const totalCapacity = classes.reduce((acc, c) => acc + c.maxCapacity, 0);
  const totalOccupied = classes.reduce((acc, c) => acc + c.enrolledStudentIds.length, 0);
  const occupancyRate = totalCapacity > 0 ? Math.round((totalOccupied / totalCapacity) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* 4 Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Total de Alunos
            </span>
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold text-slate-900">{students.length}</span>
            <span className="text-xs text-slate-400 ml-2">({activeStudents.length} ativos)</span>
          </div>
          <p className="mt-2 text-xs text-emerald-600 font-medium flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" /> Matrículas regulares
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Turmas Ativas
            </span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <BookOpen className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold text-slate-900">{classes.length}</span>
            <span className="text-xs text-slate-400 ml-2">turmas montadas</span>
          </div>
          <p className="mt-2 text-xs text-indigo-600 font-medium">
            Em todos os períodos
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Taxa de Ocupação
            </span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold text-slate-900">{occupancyRate}%</span>
            <span className="text-xs text-slate-400 ml-2">
              {totalOccupied} de {totalCapacity} vagas
            </span>
          </div>
          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-3">
            <div
              className="bg-emerald-500 h-full rounded-full"
              style={{ width: `${occupancyRate}%` }}
            />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Leads & Pré-Matrícula
            </span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold text-slate-900">{pendingPre.length}</span>
            <span className="text-xs text-amber-600 font-semibold ml-2">aguardando contato</span>
          </div>
          <button
            onClick={() => onGoToTab(3)}
            className="mt-2 text-xs font-semibold text-indigo-600 hover:text-indigo-800 underline block"
          >
            Abrir fila de pré-matrículas →
          </button>
        </div>
      </div>

      {/* Distribution by Course & Rooms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Distribution by Course */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <h3 className="font-bold text-sm text-slate-900">
              Distribuição de Alunos por Curso
            </h3>
            <span className="text-xs text-slate-400">{courses.length} cursos</span>
          </div>

          <div className="space-y-3 text-xs">
            {courses.map((course) => {
              const count = students.filter((s) => s.courseId === course.id).length;
              const pct = students.length > 0 ? Math.round((count / students.length) * 100) : 0;
              return (
                <div key={course.id} className="space-y-1">
                  <div className="flex justify-between font-medium">
                    <span className="text-slate-800">{course.name}</span>
                    <span className="text-slate-600">
                      {count} alunos ({pct}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-indigo-600 h-full rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Occupancy by Room */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <h3 className="font-bold text-sm text-slate-900">
              Status das Salas e Ambientes
            </h3>
            <span className="text-xs text-slate-400">{rooms.length} salas ativas</span>
          </div>

          <div className="space-y-3 text-xs">
            {rooms.map((room) => {
              const roomClasses = classes.filter((c) => {
                if (Array.isArray(c.rooms) && c.rooms.length > 0) {
                  return c.rooms.includes(room.name);
                }
                return (c.room || '')
                  .split(/\s*[+,]\s*/)
                  .map((s) => s.trim())
                  .includes(room.name);
              });
              return (
                <div
                  key={room.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between"
                >
                  <div>
                    <h4 className="font-bold text-slate-900">{room.name}</h4>
                    <p className="text-[11px] text-slate-500">
                      {room.capacity} lugares • {roomClasses.length} turma(s) alocada(s)
                    </p>
                  </div>
                  <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded font-semibold text-[10px]">
                    Disponível
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick link & preview to Horários & Calendário */}
      <div className="bg-gradient-to-r from-indigo-900 via-slate-900 to-indigo-950 text-white rounded-2xl p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-indigo-900/50">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold uppercase tracking-wider">
            <Calendar className="w-4 h-4 text-indigo-400" />
            <span>Grade Horária & Agenda da Escola</span>
          </div>
          <h3 className="text-lg font-black text-white tracking-tight">
            Calendário de Horários com Dias, Turmas e Eventos
          </h3>
          <p className="text-xs text-slate-300 max-w-xl">
            Acompanhe em tabela quadrada estilo Outlook ou em formato lista todas as aulas fixas da semana e os eventos agendados (reuniões, provas, plantões e feriados).
          </p>
        </div>
        <button
          onClick={() => onGoToTab(6)}
          className="px-5 py-2.5 bg-indigo-500 hover:bg-indigo-400 text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-sm transition whitespace-nowrap"
        >
          <span>Abrir Calendário Completo</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
