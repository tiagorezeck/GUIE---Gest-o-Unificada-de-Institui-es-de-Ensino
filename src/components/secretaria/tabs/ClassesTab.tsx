import React, { useState } from 'react';
import { ClassItem, Student } from '../../../types';
import {
  BookOpen,
  Calendar,
  Clock,
  MapPin,
  User,
  Users,
  PlusCircle,
  Eye,
  Trash2,
  CheckCircle,
} from 'lucide-react';

interface Props {
  classes: ClassItem[];
  students: Student[];
  onAddNewClass: () => void;
  onOpenStudentDetails: (student: Student) => void;
  onDeleteClass: (id: string) => void;
}

export const ClassesTab: React.FC<Props> = ({
  classes,
  students,
  onAddNewClass,
  onOpenStudentDetails,
  onDeleteClass,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || '');

  const selectedClass = classes.find((c) => c.id === selectedClassId) || classes[0];
  const enrolledStudents = selectedClass
    ? students.filter((s) => selectedClass.enrolledStudentIds.includes(s.id))
    : [];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            Gestão de Turmas e Horários
          </h2>
          <p className="text-xs text-slate-500">
            {classes.length} turmas cadastradas na unidade
          </p>
        </div>

        <button
          onClick={onAddNewClass}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-2 shadow-xs transition"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Nova Turma</span>
        </button>
      </div>

      {/* Grid of Class Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {classes.map((cls) => {
          const isSelected = cls.id === selectedClass?.id;
          const occupancy = Math.round((cls.enrolledStudentIds.length / cls.maxCapacity) * 100);

          return (
            <div
              key={cls.id}
              onClick={() => setSelectedClassId(cls.id)}
              className={`p-5 rounded-2xl border cursor-pointer transition shadow-xs ${
                isSelected
                  ? 'bg-indigo-50/60 border-indigo-400 ring-2 ring-indigo-500/20'
                  : 'bg-white border-slate-200 hover:border-indigo-200 hover:bg-slate-50/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-sm">{cls.name}</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                    cls.status === 'Lotada'
                      ? 'bg-rose-100 text-rose-800'
                      : cls.status === 'Aberta'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-indigo-100 text-indigo-800'
                  }`}
                >
                  {cls.status}
                </span>
              </div>

              <p className="text-xs text-slate-600 font-medium mt-1 truncate">
                {cls.courseName}
              </p>

              <div className="mt-3 space-y-1 text-slate-500 text-[11px]">
                <p className="flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate">{cls.teacherName}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate">{cls.room}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {cls.scheduleDays.join(', ')} ({cls.scheduleTime})
                  </span>
                </p>
              </div>

              {/* Occupancy bar */}
              <div className="mt-4 pt-3 border-t border-slate-200/60">
                <div className="flex justify-between text-[11px] mb-1 font-medium">
                  <span className="text-slate-500">Ocupação</span>
                  <span className="text-slate-800 font-semibold">
                    {cls.enrolledStudentIds.length}/{cls.maxCapacity} alunos ({occupancy}%)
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
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Professor: <strong>{selectedClass.teacherName}</strong> • {selectedClass.room} • {selectedClass.scheduleDays.join(', ')} às {selectedClass.scheduleTime}
              </p>
            </div>

            <button
              onClick={() => {
                if (window.confirm(`Excluir a turma ${selectedClass.name}?`)) {
                  onDeleteClass(selectedClass.id);
                }
              }}
              className="px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg flex items-center space-x-1.5 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Excluir Turma</span>
            </button>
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
                    <th className="p-3">CPF</th>
                    <th className="p-3">Telefone</th>
                    <th className="p-3">Data Matrícula</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {enrolledStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-400">
                        Nenhum aluno matriculado nesta turma ainda.
                      </td>
                    </tr>
                  ) : (
                    enrolledStudents.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="p-3 font-semibold text-slate-900">{s.name}</td>
                        <td className="p-3 text-slate-600">{s.cpf}</td>
                        <td className="p-3 text-slate-600">{s.phone}</td>
                        <td className="p-3 text-slate-600">
                          {new Date(s.enrollmentDate).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                            {s.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => onOpenStudentDetails(s)}
                            className="px-2.5 py-1 text-xs bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 rounded font-medium transition"
                          >
                            Ver Ficha
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
