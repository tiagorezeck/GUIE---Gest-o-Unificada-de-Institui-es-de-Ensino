import React, { useState } from 'react';
import { ClassItem, Student, Course, Teacher, Room } from '../../../types';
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
  Edit,
  X,
  Save,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '../../shared/ConfirmDialog';

interface Props {
  classes: ClassItem[];
  students: Student[];
  courses?: Course[];
  teachers?: Teacher[];
  rooms?: Room[];
  onAddNewClass: () => void;
  onOpenStudentDetails: (student: Student) => void;
  onDeleteClass: (id: string) => void;
  onUpdateClass?: (id: string, updates: Partial<ClassItem>) => void;
}

const ALL_DAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export const ClassesTab: React.FC<Props> = ({
  classes,
  students,
  courses = [],
  teachers = [],
  rooms = [],
  onAddNewClass,
  onOpenStudentDetails,
  onDeleteClass,
  onUpdateClass,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || '');
  const [editingClass, setEditingClass] = useState<ClassItem | null>(null);
  const [classPendingDelete, setClassPendingDelete] = useState<ClassItem | null>(null);

  // Edit form state
  const [editName, setEditName] = useState('');
  const [editCourseId, setEditCourseId] = useState('');
  const [editTeacherName, setEditTeacherName] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editScheduleDays, setEditScheduleDays] = useState<string[]>([]);
  const [editScheduleTime, setEditScheduleTime] = useState('');
  const [editMaxCapacity, setEditMaxCapacity] = useState(16);
  const [editStatus, setEditStatus] = useState<ClassItem['status']>('Aberta');

  const selectedClass = classes.find((c) => c.id === selectedClassId) || classes[0];
  const enrolledStudents = selectedClass
    ? students.filter((s) => selectedClass.enrolledStudentIds.includes(s.id))
    : [];

  const handleOpenEdit = (cls: ClassItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingClass(cls);
    setEditName(cls.name);
    setEditCourseId(cls.courseId);
    setEditTeacherName(cls.teacherName);
    setEditRoom(cls.room);
    setEditScheduleDays(cls.scheduleDays || []);
    setEditScheduleTime(cls.scheduleTime);
    setEditMaxCapacity(cls.maxCapacity);
    setEditStatus(cls.status);
  };

  const handleToggleDay = (day: string) => {
    setEditScheduleDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClass || !onUpdateClass) return;

    const matchedCourse = courses.find((c) => c.id === editCourseId);

    onUpdateClass(editingClass.id, {
      name: editName,
      courseId: editCourseId,
      courseName: matchedCourse ? matchedCourse.name : editingClass.courseName,
      teacherName: editTeacherName,
      room: editRoom,
      scheduleDays: editScheduleDays.length > 0 ? editScheduleDays : editingClass.scheduleDays,
      scheduleTime: editScheduleTime,
      maxCapacity: editMaxCapacity,
      status: editStatus,
    });

    toast.success(`Turma "${editName}" atualizada com sucesso!`);
    setEditingClass(null);
  };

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
            {classes.length} turmas cadastradas na unidade escolar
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
              className={`p-5 rounded-2xl border cursor-pointer transition shadow-xs relative group ${
                isSelected
                  ? 'bg-indigo-50/60 border-indigo-400 ring-2 ring-indigo-500/20'
                  : 'bg-white border-slate-200 hover:border-indigo-200 hover:bg-slate-50/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-sm truncate max-w-[150px]">{cls.name}</span>
                <div className="flex items-center gap-1.5">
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
                  <button
                    onClick={(e) => handleOpenEdit(cls, e)}
                    className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-100/50 rounded-lg transition"
                    title="Editar Turma"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                </div>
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

            <div className="flex items-center space-x-2">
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
                        <td className="p-3 text-slate-600 font-mono">{s.cpf}</td>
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
                  <label className="block font-medium text-slate-700 mb-1">Professor Responsável</label>
                  <input
                    type="text"
                    value={editTeacherName}
                    onChange={(e) => setEditTeacherName(e.target.value)}
                    placeholder="Ex: Prof. Marcos Souza"
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Sala / Ambiente</label>
                  <input
                    type="text"
                    value={editRoom}
                    onChange={(e) => setEditRoom(e.target.value)}
                    placeholder="Ex: Sala 01 - Smart Lab"
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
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
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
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

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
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
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(classPendingDelete)}
        title="Excluir turma"
        message={classPendingDelete ? `Deseja excluir a turma "${classPendingDelete.name}"?` : ''}
        confirmLabel="Excluir turma"
        variant="danger"
        onConfirm={() => {
          if (classPendingDelete) onDeleteClass(classPendingDelete.id);
          setClassPendingDelete(null);
        }}
        onCancel={() => setClassPendingDelete(null)}
      />
    </div>
  );
};
