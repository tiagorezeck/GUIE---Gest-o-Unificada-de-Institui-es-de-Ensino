import React, { useState } from 'react';
import { Student, ClassItem, Billet, Contract, SchoolInfo } from '../../../types';
import {
  Search,
  Eye,
  Award,
  Edit,
  Trash2,
  UserPlus,
  Users,
  FileText,
  CreditCard,
  Hash,
  Sliders,
  X,
  Save,
  Sparkles,
  FileCheck2,
  ArrowRightLeft,
  PauseCircle,
  PlayCircle,
  Ban,
  AlertTriangle,
  ClipboardCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatShortScheduleDays, sortClassesByWeekday } from '../../../utils/classSorting';
import { ConfirmDialog } from '../../shared/ConfirmDialog';
import { formatDateBRL, getEnrollmentFeeStatusInfo } from '../../../utils/contractEngine';
import { getActiveClassEnrollments, summarizeContractedCourses } from '../../../utils/staffHelpers';
import { getStudentEvaluationHistory } from '../../../utils/surveyEngine';
import {
  detectSequenceFromExisting,
  formatSequentialNumber,
  previewNextEnrollmentNumber,
  useSchoolStore,
} from '../../../services/store';

interface Props {
  students: Student[];
  classes: ClassItem[];
  billets?: Billet[];
  contracts?: Contract[];
  schoolInfo?: SchoolInfo;
  onUpdateSchoolInfo?: (info: Partial<SchoolInfo>) => void;
  onOpenStudentDetails: (student: Student) => void;
  onGenerateDeclaration: (student: Student) => void;
  onEditStudent: (student: Student) => void;
  onDeleteStudent: (id: string) => void;
  onAddNewStudent: () => void;
  onOpenStudentContract?: (student: Student) => void;
  onUpdateStudent?: (id: string, updates: Partial<Student>) => void;
  onOpenBillet?: (billet: Billet) => void;
  onTransferStudent?: (student: Student) => void;
  onSuspendStudent?: (student: Student) => void;
  onCancelStudent?: (student: Student) => void;
}

export const StudentsTab: React.FC<Props> = ({
  students,
  classes,
  billets = [],
  contracts = [],
  schoolInfo,
  onUpdateSchoolInfo,
  onOpenStudentDetails,
  onGenerateDeclaration,
  onEditStudent,
  onDeleteStudent,
  onAddNewStudent,
  onOpenStudentContract,
  onUpdateStudent,
  onOpenBillet,
  onTransferStudent,
  onSuspendStudent,
  onCancelStudent,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [studentPendingDelete, setStudentPendingDelete] = useState<Student | null>(null);
  const store = useSchoolStore();
  const currentYear = new Date().getFullYear();

  // Sequência de numeração (matrículas e contratos futuros)
  const [showSeqModal, setShowSeqModal] = useState(false);
  const [seqEnrPrefix, setSeqEnrPrefix] = useState(schoolInfo?.enrollmentSeqPrefix || '');
  const [seqEnrNext, setSeqEnrNext] = useState<number>(schoolInfo?.enrollmentSeqNext || 1);
  const [seqEnrPadding, setSeqEnrPadding] = useState<number>(schoolInfo?.enrollmentSeqPadding ?? 4);
  const [seqCtrPrefix, setSeqCtrPrefix] = useState(
    schoolInfo?.contractSeqPrefix ?? `CTR-${new Date().getFullYear()}-`
  );
  const [seqCtrNext, setSeqCtrNext] = useState<number>(schoolInfo?.contractSeqNext || 1);
  const [seqCtrPadding, setSeqCtrPadding] = useState<number>(schoolInfo?.contractSeqPadding ?? 4);

  const openSequenceModal = () => {
    const detectedEnr = detectSequenceFromExisting(students.map((s) => s.enrollmentNumber));
    const detectedCtr = detectSequenceFromExisting(contracts.map((c) => c.contractNumber));

    setSeqEnrPrefix(
      schoolInfo?.enrollmentSeqPrefix !== undefined ? schoolInfo.enrollmentSeqPrefix : detectedEnr.prefix
    );
    setSeqEnrNext(schoolInfo?.enrollmentSeqNext || detectedEnr.nextNumber || 1);
    setSeqEnrPadding(schoolInfo?.enrollmentSeqPadding ?? detectedEnr.padding ?? 4);

    setSeqCtrPrefix(
      schoolInfo?.contractSeqPrefix !== undefined
        ? schoolInfo.contractSeqPrefix
        : detectedCtr.prefix || `CTR-${new Date().getFullYear()}-`
    );
    setSeqCtrNext(schoolInfo?.contractSeqNext || detectedCtr.nextNumber || 1);
    setSeqCtrPadding(schoolInfo?.contractSeqPadding ?? detectedCtr.padding ?? 4);
    setShowSeqModal(true);
  };

  const handleSaveSequence = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateSchoolInfo) return;
    onUpdateSchoolInfo({
      enrollmentSeqPrefix: seqEnrPrefix,
      enrollmentSeqNext: Math.max(1, Number(seqEnrNext) || 1),
      enrollmentSeqPadding: Math.max(1, Math.min(10, Number(seqEnrPadding) || 4)),
      contractSeqPrefix: seqCtrPrefix,
      contractSeqNext: Math.max(1, Number(seqCtrNext) || 1),
      contractSeqPadding: Math.max(1, Math.min(10, Number(seqCtrPadding) || 4)),
    });
    toast.success(
      `Sequência salva! Próxima matrícula automática: ${formatSequentialNumber(
        seqEnrPrefix,
        seqEnrNext,
        seqEnrPadding
      )}`
    );
    setShowSeqModal(false);
  };

  const today = new Date().toISOString().split('T')[0];

  const getStudentOverdueBillets = (studentId: string) => {
    return billets.filter(
      (b) =>
        b.studentId === studentId &&
        (b.status === 'Vencido' || (b.status === 'Aberto' && b.dueDate < today))
    );
  };

  const trimmedSearch = searchTerm.trim();
  const normalizedSearch = trimmedSearch.toLowerCase();
  const searchDigits = trimmedSearch.replace(/\D/g, '');

  const filteredStudents = students.filter((student) => {
    const matchesSearch =
      !normalizedSearch ||
      (student.name || '').toLowerCase().includes(normalizedSearch) ||
      (student.cpf || '').toLowerCase().includes(normalizedSearch) ||
      (searchDigits.length > 0 && (student.cpf || '').replace(/\D/g, '').includes(searchDigits)) ||
      (student.parent?.cpf || '').toLowerCase().includes(normalizedSearch) ||
      (searchDigits.length > 0 && (student.parent?.cpf || '').replace(/\D/g, '').includes(searchDigits)) ||
      (student.enrollmentNumber || '').toLowerCase().includes(normalizedSearch) ||
      (student.email || '').toLowerCase().includes(normalizedSearch) ||
      (student.phone || '').toLowerCase().includes(normalizedSearch) ||
      (searchDigits.length > 0 && (student.phone || '').replace(/\D/g, '').includes(searchDigits)) ||
      (student.className || '').toLowerCase().includes(normalizedSearch) ||
      (student.courseName || '').toLowerCase().includes(normalizedSearch);

    const overdueList = getStudentOverdueBillets(student.id);
    const studentContract = contracts.find((c) => c.studentId === student.id);
    const studentBillets = billets.filter((b) => b.studentId === student.id);
    const enrollmentInfo = getEnrollmentFeeStatusInfo({
      enrollmentPaymentStatus:
        student.enrollmentPaymentStatus || studentContract?.enrollmentPaymentStatus,
      enrollmentDueDate:
        student.enrollmentDueDate || studentContract?.enrollmentDueDate || student.enrollmentDate,
      enrollmentDate: student.enrollmentDate,
      studentBillets,
      referenceDate: today,
    });
    const isOverdue = overdueList.length > 0 || enrollmentInfo.isOverdue;

    let matchesStatus = true;
    if (statusFilter === 'inadimplente') {
      matchesStatus = isOverdue;
    } else if (statusFilter !== 'all') {
      matchesStatus = student.status === statusFilter;
    }

    const activeEnrollments = getActiveClassEnrollments(student, classes);
    const hasNoClass =
      !student.classId &&
      !student.className &&
      activeEnrollments.every((ec) => !ec.classId && !ec.className);
    const matchesClass =
      classFilter === 'all' ||
      (classFilter === 'sem-turma'
        ? hasNoClass
        : student.classId === classFilter ||
          activeEnrollments.some((ec) => ec.classId === classFilter));

    return matchesSearch && matchesStatus && matchesClass;
  });

  const handleDeleteConfirm = (student: Student) => {
    setStudentPendingDelete(student);
  };

  const handleToggleStatus = (student: Student) => {
    if (student.status === 'Suspenso') {
      if (onSuspendStudent) {
        onSuspendStudent(student);
        return;
      }
    }
    if (student.status === 'Cancelado') {
      toast.info('Matrícula cancelada. Para reativar um ex-aluno, edite o cadastro manualmente.');
      return;
    }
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

        <div className="flex flex-wrap items-center gap-2">
          {onUpdateSchoolInfo && (
            <button
              type="button"
              onClick={openSequenceModal}
              className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-xs font-semibold flex items-center space-x-2 transition"
              title={`Próxima matrícula automática: ${previewNextEnrollmentNumber(schoolInfo, students)}`}
            >
              <Sliders className="w-4 h-4 text-indigo-600" />
              <span>Sequência de Matrículas</span>
            </button>
          )}
          <button
            onClick={onAddNewStudent}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-2 shadow-xs transition"
          >
            <UserPlus className="w-4 h-4" />
            <span>Matricular Novo Aluno</span>
          </button>
        </div>
      </div>

      {/* Filter Row */}
      <div className="bg-white p-4 rounded-xl shadow-xs border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Buscar por nome, matrícula, CPF, turma ou e-mail..."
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
            <option value="Suspenso">Suspensos (Falta de Pagamento)</option>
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
            <option value="sem-turma">Sem turma (Aguardando enturmação)</option>
            {sortClassesByWeekday(classes).map((c) => {
              const daysLabel = formatShortScheduleDays(c);
              return (
                <option key={c.id} value={c.id}>
                  {daysLabel ? `${daysLabel} • ` : ''}
                  {c.name} ({c.courseName})
                </option>
              );
            })}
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
                  const studentContract = contracts.find((c) => c.studentId === student.id);
                  const studentBillets = billets.filter((b) => b.studentId === student.id);
                  const enrollmentInfo = getEnrollmentFeeStatusInfo({
                    enrollmentPaymentStatus:
                      student.enrollmentPaymentStatus || studentContract?.enrollmentPaymentStatus,
                    enrollmentDueDate:
                      student.enrollmentDueDate ||
                      studentContract?.enrollmentDueDate ||
                      student.enrollmentDate,
                    enrollmentDate: student.enrollmentDate,
                    studentBillets,
                    referenceDate: today,
                  });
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
                            <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                              CPF: {student.cpf || 'Não informado'}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              {student.enrollmentNumber && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px] font-bold">
                                  <Hash className="w-2.5 h-2.5" />
                                  {student.enrollmentNumber}
                                </span>
                              )}
                              {studentContract?.manualSigned && (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold"
                                  title={`Contrato nº ${studentContract.contractNumber} já assinado manualmente`}
                                >
                                  <FileCheck2 className="w-2.5 h-2.5" />
                                  Ctr. {studentContract.contractNumber} (Manual)
                                </span>
                              )}
                              {(() => {
                                const evalHist = getStudentEvaluationHistory(
                                  student,
                                  store.surveys || [],
                                  store.surveyParticipations || [],
                                  store.surveyResponses || []
                                );
                                if (evalHist.items.length === 0) return null;
                                const didCurrentYear = evalHist.hasEvaluatedInYear(currentYear);
                                const tooltip = evalHist.items
                                  .map((i) => `${i.year}: ${i.surveyTitle}`)
                                  .join('\n');
                                return (
                                  <span
                                    title={`Avaliações internas registradas:\n${tooltip}`}
                                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-bold tabular-nums ${
                                      didCurrentYear
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-slate-100 text-slate-600 border-slate-200'
                                    }`}
                                  >
                                    <ClipboardCheck className="w-2.5 h-2.5" />
                                    {didCurrentYear
                                      ? `Avaliou ${currentYear}`
                                      : `Avaliou ${evalHist.evaluatedYears[0]}`}
                                  </span>
                                );
                              })()}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="p-3.5">
                        {student.enrolledCourses && student.enrolledCourses.length > 1 ? (
                          (() => {
                            const sum = summarizeContractedCourses(student.enrolledCourses);
                            return (
                              <div className="space-y-0.5">
                                <p className="font-semibold text-slate-900">
                                  {sum.combinedActiveClassNames || student.className || (
                                    <span className="text-amber-700">Sem turma</span>
                                  )}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {sum.combinedCourseNames || student.courseName}
                                </p>
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                                  {student.enrolledCourses.length} cursos ({sum.deliveryMode === 'sequencial' ? 'Sequencial' : 'Simultâneo'})
                                </span>
                              </div>
                            );
                          })()
                        ) : (
                          <>
                            <p className="font-semibold text-slate-900">
                              {student.className || <span className="text-amber-700">Sem turma</span>}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {student.courseName}
                            </p>
                          </>
                        )}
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
                        <div className="flex flex-col items-start gap-1">
                          {student.status === 'Suspenso' ? (
                            <button
                              type="button"
                              onClick={() => onSuspendStudent?.(student)}
                              className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                              title={
                                student.suspensionInfo?.reason ||
                                'Suspenso das aulas por falta de pagamento. Clique para reativar.'
                              }
                            >
                              <PauseCircle className="w-3 h-3 text-amber-700" />
                              <span>Suspenso</span>
                            </button>
                          ) : student.status === 'Cancelado' ? (
                            <span
                              className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200 inline-flex items-center gap-1.5"
                              title={student.cancellationInfo?.reason || 'Matrícula cancelada'}
                            >
                              <Ban className="w-3 h-3 text-rose-600" />
                              <span>Cancelado</span>
                            </span>
                          ) : !isOverdue ? (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(student)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer hover:opacity-80 flex items-center gap-1.5 shadow-xs ${
                                !student.status || student.status === 'Ativo'
                                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                  : student.status === 'Trancado'
                                  ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                              }`}
                              title="Clique para alternar entre Ativo e Inativo"
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  !student.status || student.status === 'Ativo' ? 'bg-emerald-600' : 'bg-slate-500'
                                }`}
                              />
                              <span>{student.status || 'Ativo'}</span>
                            </button>
                          ) : null}

                          {enrollmentInfo.isOverdue && (
                            <button
                              type="button"
                              onClick={() => onEditStudent(student)}
                              className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300 hover:bg-rose-200 transition shadow-xs flex items-center gap-1 cursor-pointer"
                              title={`Matrícula agendada para ${formatDateBRL(
                                enrollmentInfo.dueDate
                              )} venceu e está pendente! Clique para atualizar.`}
                            >
                              <AlertTriangle className="w-3 h-3 text-rose-600" />
                              <span>Matrícula Pendente</span>
                            </button>
                          )}

                          {isOverdue && (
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
                          )}
                        </div>
                      </td>

                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end space-x-1">
                          <button
                            onClick={() => onOpenStudentDetails(student)}
                            className="p-1.5 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg text-slate-600 transition"
                            title="Ver Ficha Completa"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {onTransferStudent && student.status !== 'Cancelado' && (
                            <button
                              type="button"
                              onClick={() => onTransferStudent(student)}
                              className="p-1.5 bg-slate-100 hover:bg-indigo-100 hover:text-indigo-700 rounded-lg text-slate-600 transition"
                              title="Transferir de Turma"
                            >
                              <ArrowRightLeft className="w-4 h-4" />
                            </button>
                          )}
                          {onSuspendStudent && student.status !== 'Cancelado' && (
                            <button
                              type="button"
                              onClick={() => onSuspendStudent(student)}
                              className={`p-1.5 rounded-lg transition ${
                                student.status === 'Suspenso'
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'bg-slate-100 hover:bg-amber-100 hover:text-amber-700 text-slate-600'
                              }`}
                              title={
                                student.status === 'Suspenso'
                                  ? 'Reativar Aluno (Acerto Financeiro)'
                                  : 'Suspender por Falta de Pagamento'
                              }
                            >
                              {student.status === 'Suspenso' ? (
                                <PlayCircle className="w-4 h-4" />
                              ) : (
                                <PauseCircle className="w-4 h-4" />
                              )}
                            </button>
                          )}
                          {onCancelStudent && student.status !== 'Cancelado' && (
                            <button
                              type="button"
                              onClick={() => onCancelStudent(student)}
                              className="p-1.5 bg-slate-100 hover:bg-rose-100 hover:text-rose-700 rounded-lg text-slate-600 transition"
                              title="Cancelar Matrícula & Contrato"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => onOpenStudentContract?.(student)}
                            className={`p-1.5 rounded-lg transition ${
                              studentContract?.manualSigned
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-slate-100 hover:bg-blue-50 hover:text-blue-600 text-slate-600'
                            }`}
                            title={
                              studentContract?.manualSigned
                                ? `Contrato nº ${studentContract.contractNumber} já assinado manualmente`
                                : 'Contrato do Aluno'
                            }
                          >
                            {studentContract?.manualSigned ? (
                              <FileCheck2 className="w-4 h-4" />
                            ) : (
                              <FileText className="w-4 h-4" />
                            )}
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

      {showSeqModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 my-8">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-indigo-300" />
                <h3 className="font-bold text-sm">Sequência Numérica (Matrículas & Contratos)</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSeqModal(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSequence} className="p-6 space-y-5 text-xs">
              <p className="text-slate-600 leading-relaxed">
                Defina o padrão numeral que continuará automaticamente para os <strong>novos alunos</strong> após você concluir o lançamento dos alunos legados já matriculados.
              </p>

              {/* Matrícula Sequence */}
              <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-indigo-950 flex items-center gap-1.5">
                    <Hash className="w-4 h-4 text-indigo-600" />
                    Sequência de Matrículas
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const d = detectSequenceFromExisting(students.map((s) => s.enrollmentNumber));
                      setSeqEnrPrefix(d.prefix);
                      setSeqEnrNext(d.nextNumber);
                      setSeqEnrPadding(d.padding);
                      toast.info('Padrão detectado a partir das matrículas já cadastradas.');
                    }}
                    className="text-[11px] font-bold text-indigo-700 hover:underline flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" /> Detectar dos Lançados
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Prefixo (Opcional)</label>
                    <input
                      type="text"
                      placeholder="Ex: MAT-2026-"
                      value={seqEnrPrefix}
                      onChange={(e) => setSeqEnrPrefix(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-lg p-2 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Próximo Nº *</label>
                    <input
                      type="number"
                      min={1}
                      value={seqEnrNext}
                      onChange={(e) => setSeqEnrNext(Number(e.target.value))}
                      className="w-full border border-slate-300 bg-white rounded-lg p-2 font-mono font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Qtd. Dígitos</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={seqEnrPadding}
                      onChange={(e) => setSeqEnrPadding(Number(e.target.value))}
                      className="w-full border border-slate-300 bg-white rounded-lg p-2 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="text-[11px] bg-white px-3 py-2 rounded-lg border border-indigo-200 flex items-center justify-between">
                  <span className="text-slate-600">Próxima matrícula automática gerada:</span>
                  <strong className="font-mono text-indigo-800 text-xs">
                    {formatSequentialNumber(seqEnrPrefix, seqEnrNext, seqEnrPadding)}
                  </strong>
                </div>
              </div>

              {/* Contrato Sequence */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-slate-600" />
                    Sequência de Contratos Novos
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const d = detectSequenceFromExisting(contracts.map((c) => c.contractNumber));
                      if (d.prefix) setSeqCtrPrefix(d.prefix);
                      setSeqCtrNext(d.nextNumber);
                      setSeqCtrPadding(d.padding);
                      toast.info('Padrão detectado a partir dos contratos já lançados.');
                    }}
                    className="text-[11px] font-bold text-indigo-700 hover:underline flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" /> Detectar dos Lançados
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Prefixo (Opcional)</label>
                    <input
                      type="text"
                      placeholder="Ex: CTR-2026-"
                      value={seqCtrPrefix}
                      onChange={(e) => setSeqCtrPrefix(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-lg p-2 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Próximo Nº *</label>
                    <input
                      type="number"
                      min={1}
                      value={seqCtrNext}
                      onChange={(e) => setSeqCtrNext(Number(e.target.value))}
                      className="w-full border border-slate-300 bg-white rounded-lg p-2 font-mono font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Qtd. Dígitos</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={seqCtrPadding}
                      onChange={(e) => setSeqCtrPadding(Number(e.target.value))}
                      className="w-full border border-slate-300 bg-white rounded-lg p-2 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="text-[11px] bg-white px-3 py-2 rounded-lg border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-600">Próximo contrato automático gerado:</span>
                  <strong className="font-mono text-slate-900 text-xs">
                    {formatSequentialNumber(seqCtrPrefix, seqCtrNext, seqCtrPadding)}
                  </strong>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowSeqModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center gap-1.5 shadow-xs"
                >
                  <Save className="w-4 h-4" />
                  <span>Salvar Sequência</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
