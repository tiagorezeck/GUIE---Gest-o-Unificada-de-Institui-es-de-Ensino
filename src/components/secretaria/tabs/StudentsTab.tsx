import React, { useState } from 'react';
import { Student, ClassItem, Billet } from '../../../types';
import {
  Search,
  Filter,
  Eye,
  Award,
  Edit,
  Trash2,
  UserPlus,
  Users,
  ChevronDown,
  FileText,
  AlertTriangle,
  CreditCard,
  CheckCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '../../shared/ConfirmDialog';

interface Props {
  students: Student[];
  classes: ClassItem[];
  billets?: Billet[];
  onOpenStudentDetails: (student: Student) => void;
  onGenerateDeclaration: (student: Student) => void;
  onEditStudent: (student: Student) => void;
  onDeleteStudent: (id: string) => void;
  onAddNewStudent: () => void;
  onOpenStudentContract?: (student: Student) => void;
  onUpdateStudent?: (id: string, updates: Partial<Student>) => void;
  onOpenBillet?: (billet: Billet) => void;
}

export const StudentsTab: React.FC<Props> = ({
  students,
  classes,
  billets = [],
  onOpenStudentDetails,
  onGenerateDeclaration,
  onEditStudent,
  onDeleteStudent,
  onAddNewStudent,
  onOpenStudentContract,
  onUpdateStudent,
  onOpenBillet,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [studentPendingDelete, setStudentPendingDelete] = useState<Student | null>(null);

  const today = new Date().toISOString().split('T')[0];

  const getStudentOverdueBillets = (studentId: string) => {
    return billets.filter(
      (b) =>
        b.studentId === studentId &&
        (b.status === 'Vencido' || (b.status === 'Aberto' && b.dueDate < today))
    );
  };

  const filteredStudents = students.filter((student) => {
    const matchesSearch =
      student.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      student.cpf.includes(searchTerm) ||
      (student.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      student.className.toLowerCase().includes(searchTerm.toLowerCase());

    const overdueList = getStudentOverdueBillets(student.id);
    const isOverdue = overdueList.length > 0;

    let matchesStatus = true;
    if (statusFilter === 'inadimplente') {
      matchesStatus = isOverdue;
    } else if (statusFilter !== 'all') {
      matchesStatus = student.status === statusFilter;
    }

    const matchesClass =
      classFilter === 'all' || student.classId === classFilter;

    return matchesSearch && matchesStatus && matchesClass;
  });

  const handleDeleteConfirm = (student: Student) => {
    setStudentPendingDelete(student);
  };

  const handleToggleStatus = (student: Student) => {
    if (!onUpdateStudent) return;
    const nextStatus = student.status === 'Ativo' ? 'Inativo' : 'Ativo';
    onUpdateStudent(student.id, { status: nextStatus as any });
    toast.success(`Situação do aluno ${student.name} alterada para "${nextStatus}".`);
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            Quadro de Alunos Matriculados
          </h2>
          <p className="text-xs text-slate-500">
            {filteredStudents.length} de {students.length} alunos listados • Clique no status para alternar entre Ativo e Inativo
          </p>
        </div>

        <button
          onClick={onAddNewStudent}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-2 shadow-xs transition"
        >
          <UserPlus className="w-4 h-4" />
          <span>Matricular Novo Aluno</span>
        </button>
      </div>

      {/* Filter Row */}
      <div className="bg-white p-4 rounded-xl shadow-xs border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Buscar por nome, CPF, turma ou e-mail..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-medium"
          >
            <option value="all">Todos os Status</option>
            <option value="Ativo">Apenas Ativos</option>
            <option value="Inativo">Inativos</option>
            <option value="inadimplente">⚠️ Em Débito / Inadimplentes</option>
            <option value="Trancado">Trancados</option>
            <option value="Concluído">Concluídos</option>
            <option value="Cancelado">Cancelados</option>
          </select>
        </div>

        <div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
          >
            <option value="all">Todas as Turmas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.courseName})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table of Students */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-700 uppercase font-semibold text-[11px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="p-3.5">Aluno</th>
                <th className="p-3.5">Turma & Curso</th>
                <th className="p-3.5">Contatos</th>
                <th className="p-3.5">Mensalidade</th>
                <th className="p-3.5">Status / Financeiro</th>
                <th className="p-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    Nenhum aluno encontrado com os filtros atuais.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => {
                  const overdueList = getStudentOverdueBillets(student.id);
                  const isOverdue = overdueList.length > 0;

                  return (
                    <tr key={student.id} className="hover:bg-slate-50 transition">
                      <td className="p-3.5">
                        <div className="flex items-center space-x-3">
                          <img
                            src={
                              student.photoUrl ||
                              `https://ui-avatars.com/api/?name=${encodeURIComponent(
                                student.name
                              )}&background=4f46e5&color=fff`
                            }
                            alt={student.name}
                            className="w-9 h-9 rounded-full object-cover border border-slate-200"
                          />
                          <div>
                            <p className="font-bold text-slate-900 text-sm">
                              {student.name}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono">
                              CPF: {student.cpf}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="p-3.5">
                        <p className="font-semibold text-slate-900">
                          {student.className}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {student.courseName}
                        </p>
                      </td>

                      <td className="p-3.5">
                        <p className="text-slate-800 font-medium">{student.phone}</p>
                        <p className="text-[11px] text-slate-500">{student.email}</p>
                      </td>

                      <td className="p-3.5">
                        <p className="font-bold text-slate-900">
                          R$ {student.monthlyFee.toFixed(2)}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Venc. dia {student.dueDay}
                        </p>
                      </td>

                      <td className="p-3.5">
                        {isOverdue ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (overdueList.length > 0 && onOpenBillet) {
                                onOpenBillet(overdueList[0]);
                              } else {
                                onOpenStudentDetails(student);
                              }
                            }}
                            className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300 hover:bg-rose-200 transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                            title={`Aluno com ${overdueList.length} boleto(s) em atraso! Clique para abrir os boletos do aluno.`}
                          >
                            <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping inline-block" />
                            <span>Inadimplente ({overdueList.length})</span>
                            <CreditCard className="w-3 h-3 text-rose-600 ml-0.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(student)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer hover:opacity-80 flex items-center gap-1.5 shadow-xs ${
                              student.status === 'Ativo'
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                : student.status === 'Trancado'
                                ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                            }`}
                            title="Clique para alternar entre Ativo e Inativo"
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                student.status === 'Ativo' ? 'bg-emerald-600' : 'bg-slate-500'
                              }`}
                            />
                            <span>{student.status}</span>
                          </button>
                        )}
                      </td>

                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end space-x-1.5">
                          <button
                            onClick={() => onOpenStudentDetails(student)}
                            className="p-1.5 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg text-slate-600 transition"
                            title="Ver Ficha Completa"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onOpenStudentContract?.(student)}
                            className="p-1.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-600 rounded-lg text-slate-600 transition"
                            title="Contrato do Aluno"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onGenerateDeclaration(student)}
                            className="p-1.5 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-600 rounded-lg text-slate-600 transition"
                            title="Gerar Declaração de Matrícula"
                          >
                            <Award className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onEditStudent(student)}
                            className="p-1.5 bg-slate-100 hover:bg-amber-50 hover:text-amber-600 rounded-lg text-slate-600 transition"
                            title="Editar Cadastro"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteConfirm(student)}
                            className="p-1.5 bg-slate-100 hover:bg-rose-50 hover:text-rose-600 rounded-lg text-slate-600 transition"
                            title="Remover Aluno"
                          >
                            <Trash2 className="w-4 h-4" />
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
      <ConfirmDialog
        open={Boolean(studentPendingDelete)}
        title="Remover aluno"
        message={
          studentPendingDelete
            ? `Tem certeza de que deseja remover o(a) aluno(a) ${studentPendingDelete.name}? Esta ação não pode ser desfeita.`
            : ''
        }
        confirmLabel="Remover aluno"
        variant="danger"
        onConfirm={() => {
          if (studentPendingDelete) onDeleteStudent(studentPendingDelete.id);
          setStudentPendingDelete(null);
        }}
        onCancel={() => setStudentPendingDelete(null)}
      />
    </div>
  );
};
