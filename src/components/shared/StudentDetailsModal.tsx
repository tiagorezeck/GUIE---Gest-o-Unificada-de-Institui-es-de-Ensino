import React, { useState } from 'react';
import { Student, Billet, SchoolInfo, GradeRecord } from '../../types';
import {
  X,
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  CreditCard,
  FileText,
  GraduationCap,
  Award,
  AlertCircle,
  CheckCircle,
  Eye,
  Printer,
  Upload,
  ArrowRightLeft,
  ArrowRight,
  PauseCircle,
  PlayCircle,
  Ban,
  History,
  AlertTriangle,
  ClipboardCheck,
  Gift,
} from 'lucide-react';
import { getGradeAssessmentEntries } from '../../utils/gradingConfig';
import {
  formatSafeDateBRL,
  getCertificateReleaseStatus,
  getEnrollmentFeeStatusInfo,
} from '../../utils/contractEngine';
import {
  isStudentSelfResponsible,
  summarizeContractedCourses,
} from '../../utils/staffHelpers';
import { getStudentEvaluationHistory } from '../../utils/surveyEngine';
import { useSchoolStore } from '../../services/store';

interface Props {
  student: Student | null;
  billets: Billet[];
  grades: GradeRecord[];
  schoolInfo: SchoolInfo;
  onClose: () => void;
  onOpenBillet: (billet: Billet) => void;
  onGenerateDeclaration: (student: Student) => void;
  onEditStudent: (student: Student) => void;
  onTransferStudent?: (student: Student) => void;
  onSuspendStudent?: (student: Student) => void;
  onCancelStudent?: (student: Student) => void;
}

export const StudentDetailsModal: React.FC<Props> = ({
  student,
  billets,
  grades,
  schoolInfo,
  onClose,
  onOpenBillet,
  onGenerateDeclaration,
  onEditStudent,
  onTransferStudent,
  onSuspendStudent,
  onCancelStudent,
}) => {
  const [activeTab, setActiveTab] = useState<'info' | 'parents' | 'history' | 'billets' | 'docs'>('info');
  const store = useSchoolStore();
  const currentYear = new Date().getFullYear();

  if (!student) return null;

  const studentBillets = billets.filter((b) => b.studentId === student.id);
  const studentGrades = grades.filter((g) => g.studentId === student.id);
  const enrollmentStatusInfo = getEnrollmentFeeStatusInfo({
    enrollmentPaymentStatus: student.enrollmentPaymentStatus,
    enrollmentDueDate: student.enrollmentDueDate || student.enrollmentDate,
    enrollmentDate: student.enrollmentDate,
    studentBillets,
  });
  const certReleaseStatus = getCertificateReleaseStatus(student.id, billets);
  const evalHistory = getStudentEvaluationHistory(
    student,
    store.surveys || [],
    store.surveyParticipations || [],
    store.surveyResponses || []
  );
  const evaluatedCurrentYear = evalHistory.hasEvaluatedInYear(currentYear);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Modal Top Bar */}
        <div className="bg-slate-900 text-white p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <img
              src={student.photoUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(student.name)}&background=4f46e5&color=fff`}
              alt={student.name}
              className="w-14 h-14 rounded-full object-cover border-2 border-indigo-400 shadow-md"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold">{student.name}</h2>
                {student.enrollmentNumber && (
                  <span className="text-xs px-2 py-0.5 rounded-full font-mono font-bold bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
                    Matrícula: {student.enrollmentNumber}
                  </span>
                )}
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    student.status === 'Ativo'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : student.status === 'Suspenso'
                      ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                      : student.status === 'Cancelado'
                      ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                      : 'bg-slate-500/20 text-slate-300 border border-slate-500/30'
                  }`}
                >
                  {student.status}
                </span>
                {evalHistory.items.length > 0 && (
                  <span
                    title={`Anos com avaliação registrada: ${evalHistory.evaluatedYears.join(', ')}`}
                    className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-semibold border tabular-nums ${
                      evaluatedCurrentYear
                        ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                        : 'bg-slate-600/40 text-slate-200 border-slate-400/30'
                    }`}
                  >
                    <ClipboardCheck className="w-3 h-3" />
                    {evaluatedCurrentYear
                      ? `Avaliou ${currentYear}`
                      : `Avaliou ${evalHistory.evaluatedYears[0]}`}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300">
                CPF: {student.cpf} • Turma:{' '}
                <span className="font-semibold text-white">
                  {student.enrolledCourses && student.enrolledCourses.length > 1
                    ? summarizeContractedCourses(student.enrolledCourses).combinedActiveClassNames ||
                      student.className
                    : student.className}
                </span>{' '}
                (
                {student.enrolledCourses && student.enrolledCourses.length > 1
                  ? summarizeContractedCourses(student.enrolledCourses).combinedCourseNames ||
                    student.courseName
                  : student.courseName}
                )
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onTransferStudent && student.status !== 'Cancelado' && (
              <button
                type="button"
                onClick={() => onTransferStudent(student)}
                className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-400/30 rounded-lg flex items-center space-x-1.5 transition"
                title="Transferir aluno para outra turma"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Transferir Turma</span>
              </button>
            )}
            {onSuspendStudent && student.status !== 'Cancelado' && (
              <button
                type="button"
                onClick={() => onSuspendStudent(student)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg flex items-center space-x-1.5 transition ${
                  student.status === 'Suspenso'
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/30'
                }`}
                title={
                  student.status === 'Suspenso'
                    ? 'Reativar matrícula após acerto financeiro'
                    : 'Suspender por falta de pagamento'
                }
              >
                {student.status === 'Suspenso' ? (
                  <PlayCircle className="w-3.5 h-3.5" />
                ) : (
                  <PauseCircle className="w-3.5 h-3.5" />
                )}
                <span>{student.status === 'Suspenso' ? 'Reativar' : 'Suspender'}</span>
              </button>
            )}
            {onCancelStudent && student.status !== 'Cancelado' && (
              <button
                type="button"
                onClick={() => onCancelStudent(student)}
                className="px-3 py-1.5 text-xs font-medium bg-rose-600/20 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-400/30 rounded-lg flex items-center space-x-1.5 transition"
                title="Cancelar matrícula e contrato"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Cancelar</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onGenerateDeclaration(student)}
              className="px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg flex items-center space-x-1.5 shadow transition"
            >
              <Award className="w-4 h-4" />
              <span>Declaração</span>
            </button>
            <button
              type="button"
              onClick={() => onEditStudent(student)}
              className="px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition"
            >
              Editar
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-6 text-xs font-medium text-slate-600 overflow-x-auto">
          <button
            onClick={() => setActiveTab('info')}
            className={`py-3 px-4 border-b-2 transition flex items-center space-x-2 whitespace-nowrap ${
              activeTab === 'info'
                ? 'border-indigo-600 text-indigo-600 font-semibold bg-white'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Dados Pessoais</span>
          </button>
          <button
            onClick={() => setActiveTab('parents')}
            className={`py-3 px-4 border-b-2 transition flex items-center space-x-2 whitespace-nowrap ${
              activeTab === 'parents'
                ? 'border-indigo-600 text-indigo-600 font-semibold bg-white'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            <AlertCircle className="w-4 h-4" />
            <span>Responsáveis</span>
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-3 px-4 border-b-2 transition flex items-center space-x-2 whitespace-nowrap ${
              activeTab === 'history'
                ? 'border-indigo-600 text-indigo-600 font-semibold bg-white'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            <span>Histórico & Notas</span>
          </button>
          <button
            onClick={() => setActiveTab('billets')}
            className={`py-3 px-4 border-b-2 transition flex items-center space-x-2 whitespace-nowrap ${
              activeTab === 'billets'
                ? 'border-indigo-600 text-indigo-600 font-semibold bg-white'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Boletos & Mensalidades ({studentBillets.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('docs')}
            className={`py-3 px-4 border-b-2 transition flex items-center space-x-2 whitespace-nowrap ${
              activeTab === 'docs'
                ? 'border-indigo-600 text-indigo-600 font-semibold bg-white'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Documentos ({student.documents.length})</span>
          </button>
        </div>

        {/* Tab Contents */}
        <div className="p-6 max-h-[60vh] overflow-y-auto">
          {/* TAB 1: DADOS PESSOAIS */}
          {activeTab === 'info' && (
            <div className="space-y-6 text-xs text-slate-700">
              {student.status === 'Suspenso' && (
                <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl flex flex-wrap items-center justify-between gap-3 text-amber-950">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-sm">Aluno Suspenso das Aulas (Inadimplência)</p>
                      <p className="text-xs text-amber-800 mt-0.5">
                        {student.suspensionInfo?.reason || 'Suspenso por falta de pagamento até regularização financeira.'}
                        {student.suspensionInfo?.suspendedAt
                          ? ` • Desde ${new Date(student.suspensionInfo.suspendedAt).toLocaleDateString('pt-BR')}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  {onSuspendStudent && (
                    <button
                      type="button"
                      onClick={() => onSuspendStudent(student)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-xs"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>Reativar após Acerto</span>
                    </button>
                  )}
                </div>
              )}

              {student.status === 'Cancelado' && (
                <div className="p-4 bg-rose-50 border border-rose-300 rounded-xl flex items-start gap-2.5 text-rose-950">
                  <Ban className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-sm">Matrícula Cancelada</p>
                    <p className="text-xs text-rose-800 mt-0.5">
                      Motivo: <strong>{student.cancellationInfo?.reason || 'Cancelamento administrativo'}</strong>
                      {student.cancellationInfo?.canceledAt
                        ? ` • Em ${new Date(student.cancellationInfo.canceledAt).toLocaleDateString('pt-BR')}`
                        : ''}
                    </p>
                    {student.cancellationInfo?.notes && (
                      <p className="text-xs text-rose-700 mt-1">{student.cancellationInfo.notes}</p>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                  <span className="text-slate-400 block mb-1">Identificação</span>
                  <p className="font-semibold text-slate-800 text-sm">{student.name}</p>
                  <p className="text-slate-600 mt-1">CPF: {student.cpf}</p>
                  <p className="text-slate-600">RG: {student.rg}</p>
                  <p className="text-slate-600">Gênero: {student.gender}</p>
                  {student.profession && (
                    <p className="text-slate-600">Profissão: {student.profession}</p>
                  )}
                  <p className="text-slate-600">
                    Nascimento:{' '}
                    {student.birthDate
                      ? new Date(student.birthDate + 'T00:00:00').toLocaleDateString('pt-BR')
                      : '—'}
                  </p>
                </div>

                <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                  <span className="text-slate-400 block mb-1">Contatos</span>
                  <p className="flex items-center text-slate-700 gap-1.5 mt-1">
                    <Mail className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{student.email}</span>
                  </p>
                  <p className="flex items-center text-slate-700 gap-1.5 mt-2">
                    <Phone className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{student.phone}</span>
                  </p>
                  <div className="mt-3 pt-2 border-t border-slate-200">
                    <span className="text-slate-400 block mb-1">Matrícula & Horário</span>
                    {student.enrollmentNumber && (
                      <p className="font-mono font-bold text-indigo-700">Nº Matrícula: {student.enrollmentNumber}</p>
                    )}
                    <p className="font-medium text-slate-800">
                      Matrícula:{' '}
                      {formatSafeDateBRL(student.enrollmentDate)}
                    </p>
                    {typeof student.enrollmentFee === 'number' && student.enrollmentFee > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span className="text-slate-600">
                          Taxa Matrícula: R$ {student.enrollmentFee.toFixed(2)}
                          {student.enrollmentDueDate
                            ? ` (Venc. ${formatSafeDateBRL(student.enrollmentDueDate)})`
                            : ''}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            enrollmentStatusInfo.effectiveStatus === 'Pago'
                              ? 'bg-emerald-100 text-emerald-800'
                              : enrollmentStatusInfo.effectiveStatus === 'Pendente'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {enrollmentStatusInfo.effectiveStatus}
                        </span>
                      </div>
                    )}
                    <p className="text-slate-600 mt-0.5">Mensalidade: R$ {student.monthlyFee.toFixed(2)}</p>
                    <p className="text-slate-600">Dia de Vencimento (Boleto): {student.dueDay}</p>
                    {(student.customScheduleDays?.length || student.customScheduleTime) && (
                      <p className="text-indigo-700 font-semibold mt-1">
                        Horário Individual:{' '}
                        {student.customScheduleDays?.join(', ') || ''}{' '}
                        {student.customScheduleTime || ''}
                      </p>
                    )}
                  </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                  <span className="text-slate-400 block mb-1">Endereço Residencial</span>
                  <p className="flex items-start text-slate-700 gap-1.5 mt-1">
                    <MapPin className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>
                      {student.address.street}, {student.address.number}
                      {student.address.complement ? ` - ${student.address.complement}` : ''}
                      <br />
                      {student.address.neighborhood} - {student.address.city}/{student.address.state}
                      <br />
                      CEP: {student.address.zip}
                    </span>
                  </p>
                </div>
              </div>

              {student.enrolledCourses && student.enrolledCourses.length > 0 && (
                <div className="p-4 bg-indigo-50/40 border border-indigo-200 rounded-xl space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-indigo-950 text-xs uppercase tracking-wider">
                      Cursos, Turmas e Horários Contratados ({student.enrolledCourses.length})
                    </span>
                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                      {summarizeContractedCourses(student.enrolledCourses).deliveryMode === 'sequencial'
                        ? 'Modo Sequencial (Turma Vigente Ativa)'
                        : 'Modo Simultâneo'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {student.enrolledCourses.map((ec, idx) => (
                      <div
                        key={ec.id || idx}
                        className="p-3 bg-white border border-slate-200 rounded-lg space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">{ec.courseName}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              ec.status === 'Em andamento'
                                ? 'bg-emerald-100 text-emerald-800'
                                : ec.status === 'Concluído'
                                ? 'bg-slate-200 text-slate-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {ec.status === 'Em andamento' ? 'Vigente / Em andamento' : ec.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-700">
                          Turma: <strong>{ec.className || 'A definir'}</strong>
                          {ec.initialModule ? ` • Módulo: ${ec.initialModule}` : ''}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {(ec.scheduleDays || []).join(', ') || 'Dias da turma'} •{' '}
                          {ec.scheduleTime || 'Horário da turma'}
                          {ec.room ? ` • Sala: ${ec.room}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {student.notes && (
                <div className="p-4 bg-indigo-50/60 border border-indigo-100 rounded-lg">
                  <span className="font-semibold text-indigo-900 block mb-1">Observações da Secretaria / Pedagógicas:</span>
                  <p className="text-indigo-800">{student.notes}</p>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: RESPONSÁVEIS */}
          {activeTab === 'parents' && (
            <div className="space-y-4 text-xs text-slate-700">
              {(() => {
                const selfResp = isStudentSelfResponsible(student.parent, student);
                return (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg max-w-xl">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-3">
                      <h4 className="font-bold text-slate-900 text-sm">
                        {selfResp ? student.name : student.parent.name}
                      </h4>
                      <span className="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded text-[11px] font-semibold">
                        {selfResp ? 'Próprio Aluno (+18)' : student.parent.relationship}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div>
                        <span className="text-slate-400 block">CPF / CNPJ do Contratante</span>
                        <p className="font-medium text-slate-800">
                          {(selfResp ? student.cpf : student.parent.cpf) || '—'}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400 block">RG</span>
                        <p className="font-medium text-slate-800">
                          {(selfResp ? student.rg : student.parent.rg) || '—'}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Data de Nascimento</span>
                        <p className="font-medium text-slate-800">
                          {formatSafeDateBRL(selfResp ? student.birthDate : student.parent.birthDate)}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Profissão</span>
                        <p className="font-medium text-slate-800">
                          {(selfResp ? student.profession : student.parent.profession) || '—'}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Telefone / WhatsApp</span>
                        <p className="font-medium text-slate-800">
                          {(selfResp ? student.phone : student.parent.phone) || '—'}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400 block">E-mail</span>
                        <p className="font-medium text-slate-800">
                          {(selfResp ? student.email : student.parent.email) || '—'}
                        </p>
                      </div>
                      <div className="col-span-2 sm:col-span-2">
                        <span className="text-slate-400 block">Responsável Financeiro?</span>
                        <p className="font-medium text-emerald-700 flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" />{' '}
                          {selfResp
                            ? 'O aluno é o próprio responsável (+18)'
                            : student.parent.isFinancialResponsible
                            ? 'Sim, contratante legal'
                            : 'Aluno é o próprio contratante'}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 3: HISTÓRICO ESCOLAR COMPLETO & ATRASO POR FALTAS */}
          {activeTab === 'history' && (
            <div className="space-y-5 text-xs text-slate-700">
              {/* HISTÓRICO DE TURMAS, ORIGENS E MOVIMENTAÇÕES */}
              {(() => {
                const transfers = student.classTransferHistory || [];
                const lifecycle = student.lifecycleHistory || [];
                const originalClass =
                  transfers.length > 0
                    ? transfers[transfers.length - 1].fromClassName
                    : student.className || 'Não informada';

                return (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                          <History className="w-4 h-4 text-indigo-600" />
                          <span>Histórico de Turmas &amp; Origens</span>
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Turma de origem inicial: <strong className="text-slate-800">{originalClass}</strong> • Turma atual:{' '}
                          <strong className="text-indigo-700">{student.className || 'Sem turma'}</strong>
                        </p>
                      </div>

                      {onTransferStudent && student.status !== 'Cancelado' && (
                        <button
                          type="button"
                          onClick={() => onTransferStudent(student)}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 shadow-2xs transition"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          <span>Transferir de Turma</span>
                        </button>
                      )}
                    </div>

                    {transfers.length === 0 && lifecycle.length === 0 ? (
                      <div className="p-3 bg-white border border-slate-200 rounded-xl text-slate-500 text-[11px]">
                        Aluno permanece na turma de origem desde a matrícula ({formatSafeDateBRL(student.enrollmentDate)}).
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {transfers.length > 0 && (
                          <div className="space-y-1.5">
                            <span className="text-[10px] font-bold uppercase text-indigo-700 tracking-wide">
                              Transferências de Turma ({transfers.length})
                            </span>
                            {transfers.map((tr) => (
                              <div
                                key={tr.id}
                                className="p-2.5 bg-white border border-indigo-100 rounded-xl flex flex-wrap items-center justify-between gap-2"
                              >
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                                    <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-700">
                                      {tr.fromClassName}
                                    </span>
                                    <ArrowRight className="w-3.5 h-3.5 text-indigo-600" />
                                    <span className="px-2 py-0.5 bg-indigo-50 text-indigo-800 rounded border border-indigo-200">
                                      {tr.toClassName}
                                    </span>
                                  </div>
                                  {tr.reason && (
                                    <p className="text-[11px] text-slate-600">Motivo: {tr.reason}</p>
                                  )}
                                </div>
                                <div className="text-right text-[10.5px] text-slate-500">
                                  <span className="font-mono block">
                                    {new Date(tr.date).toLocaleDateString('pt-BR')}
                                  </span>
                                  {tr.transferredBy && <span>Por: {tr.transferredBy}</span>}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {lifecycle.filter((ev) => ev.type !== 'transferencia').length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wide">
                              Suspensões, Reativações e Cancelamentos
                            </span>
                            {lifecycle
                              .filter((ev) => ev.type !== 'transferencia')
                              .map((ev) => (
                                <div
                                  key={ev.id}
                                  className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                                    ev.type === 'cancelamento'
                                      ? 'bg-rose-50/70 border-rose-200'
                                      : ev.type === 'suspensao'
                                      ? 'bg-amber-50/70 border-amber-200'
                                      : 'bg-emerald-50/70 border-emerald-200'
                                  }`}
                                >
                                  <div className="space-y-0.5">
                                    <p className="font-bold text-slate-900">{ev.title}</p>
                                    {ev.details && (
                                      <p className="text-[11px] text-slate-700">{ev.details}</p>
                                    )}
                                    {ev.reason && (
                                      <p className="text-[10.5px] text-slate-500">Motivo: {ev.reason}</p>
                                    )}
                                  </div>
                                  <div className="text-right text-[10.5px] text-slate-500">
                                    <span className="font-mono block">
                                      {new Date(ev.date).toLocaleDateString('pt-BR')}
                                    </span>
                                    {ev.performedBy && <span>Por: {ev.performedBy}</span>}
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
              {/* Indicador de Cronograma & Atraso na Conclusão por Faltas */}
              {(() => {
                const missedClasses = 5; // Default or calculated missed classes
                const totalPlannedClasses = 24;
                const totalAttended = totalPlannedClasses - missedClasses;
                const attendancePct = Math.round((totalAttended / totalPlannedClasses) * 100);
                const daysDelayed = missedClasses * 7; // Estimated ~7 days extension per missed class

                return (
                  <div className="p-4 bg-gradient-to-r from-slate-900 to-indigo-950 rounded-2xl text-white shadow-md space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="p-1.5 bg-amber-500/20 text-amber-300 rounded-lg text-sm">⏱️</span>
                        <div>
                          <h4 className="font-bold text-sm text-white">
                            Acompanhamento de Cronograma & Atraso por Faltas
                          </h4>
                          <p className="text-[11px] text-slate-300">
                            Frequência mínima exigida: <strong>75%</strong>
                          </p>
                        </div>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold border ${
                          missedClasses > 0
                            ? 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
                        }`}
                      >
                        {missedClasses > 0 ? `⚠️ Em Atraso (+${missedClasses} aulas)` : '⏱️ Cronograma Em Dia'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center">
                      <div className="bg-white/10 p-2 rounded-xl border border-white/10">
                        <span className="text-[10px] text-slate-300 uppercase block">Aulas Dadas</span>
                        <span className="font-mono font-bold text-sm text-white">{totalPlannedClasses} aulas</span>
                      </div>
                      <div className="bg-white/10 p-2 rounded-xl border border-white/10">
                        <span className="text-[10px] text-slate-300 uppercase block">Faltas Acumuladas</span>
                        <span className="font-mono font-bold text-sm text-rose-300">{missedClasses} faltas</span>
                      </div>
                      <div className="bg-white/10 p-2 rounded-xl border border-white/10">
                        <span className="text-[10px] text-slate-300 uppercase block">Frequência Geral</span>
                        <span className="font-mono font-bold text-sm text-emerald-300">{attendancePct}%</span>
                      </div>
                      <div className="bg-white/10 p-2 rounded-xl border border-white/10">
                        <span className="text-[10px] text-amber-300 uppercase block font-bold">Prorrogação Prevista</span>
                        <span className="font-mono font-bold text-sm text-amber-300">+{daysDelayed} dias (~1 mês)</span>
                      </div>
                    </div>

                    {missedClasses > 0 && (
                      <p className="text-[11px] text-amber-200 bg-amber-950/50 p-2.5 rounded-xl border border-amber-500/30">
                        <strong>Aviso de Prorrogação:</strong> Devido às <strong>{missedClasses} faltas não reposicionadas</strong>, o encerramento do curso deste aluno foi postergado em <strong>{missedClasses} aulas (~{daysDelayed} dias)</strong> além da data contratual inicial.
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Módulos do Aluno & Notas */}
              <div>
                <h4 className="font-bold text-slate-900 text-sm mb-2 flex items-center justify-between">
                  <span>📜 Histórico de Cursos & Módulos</span>
                  <span className="text-xs font-normal text-indigo-600 font-semibold">
                    Curso Atual: {student.individualCourseName || student.courseName}
                  </span>
                </h4>

                {studentGrades.length > 0 || (student.enrolledModules && student.enrolledModules.length > 0) ? (
                  <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-900 text-white text-[11px] uppercase font-bold">
                        <tr>
                          <th className="p-2.5">Curso & Módulo</th>
                          <th className="p-2.5">Avaliações</th>
                          <th className="p-2.5">Média Final</th>
                          <th className="p-2.5">Situação</th>
                          <th className="p-2.5">Observações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {/* Custom enrolled modules if available */}
                        {student.enrolledModules && student.enrolledModules.map((m) => (
                          <tr key={m.id} className="hover:bg-slate-50">
                            <td className="p-2.5 font-bold text-slate-900">
                              <div>{m.moduleName}</div>
                              <span className="text-[10px] text-indigo-600 font-semibold">{m.courseName}</span>
                            </td>
                            <td className="p-2.5">
                              <div className="flex flex-wrap gap-1 font-mono text-[11px]">
                                {m.gradeExam1 !== undefined && (
                                  <span className="px-1.5 py-0.5 bg-slate-100 rounded">Av1: {m.gradeExam1.toFixed(1)}</span>
                                )}
                                {m.gradeExam2 !== undefined && (
                                  <span className="px-1.5 py-0.5 bg-slate-100 rounded">Av2: {m.gradeExam2.toFixed(1)}</span>
                                )}
                                {m.gradeActivities !== undefined && (
                                  <span className="px-1.5 py-0.5 bg-slate-100 rounded">Ativ: {m.gradeActivities.toFixed(1)}</span>
                                )}
                              </div>
                            </td>
                            <td className="p-2.5 font-bold text-slate-900 font-mono">{m.finalGrade?.toFixed(1) || '-'}</td>
                            <td className="p-2.5">
                              <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-emerald-100 text-emerald-800">
                                {m.status || 'Aprovado'}
                              </span>
                            </td>
                            <td className="p-2.5 text-slate-500 italic">Módulo concluído no prazo</td>
                          </tr>
                        ))}

                        {/* Standard grades list */}
                        {studentGrades.map((g) => {
                          const entries = getGradeAssessmentEntries(g);
                          return (
                            <tr key={g.id} className="hover:bg-slate-50">
                              <td className="p-2.5 font-bold text-slate-900">
                                <div>{g.moduleName || student.currentModule || 'Módulo 1: Introdução & Fundamentos'}</div>
                                <span className="text-[10px] text-indigo-600 font-semibold">{g.courseName || student.individualCourseName || student.courseName}</span>
                              </td>
                              <td className="p-2.5">
                                <div className="flex flex-wrap gap-1">
                                  {entries.map((av) => (
                                    <span
                                      key={av.assessmentId || av.name}
                                      className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded font-mono text-[11px]"
                                    >
                                      {av.name}: <strong>{av.score.toFixed(1)}</strong>
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="p-2.5 font-bold text-slate-900 font-mono">{g.finalAverage.toFixed(1)}</td>
                              <td className="p-2.5">
                                <span
                                  className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                    g.status === 'Aprovado'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : g.status === 'Recuperação'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {g.status}
                                </span>
                              </td>
                              <td className="p-2.5 text-slate-500 italic">{g.teacherObservations || 'Sem ressalvas'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-slate-500 text-center">
                    Ainda não há notas e módulos registrados para este aluno.
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-2">Histórico Acadêmico Anterior</h4>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase">
                      <tr>
                        <th className="p-2.5">Semestre</th>
                        <th className="p-2.5">Curso / Nível</th>
                        <th className="p-2.5">Nota Final</th>
                        <th className="p-2.5">Frequência</th>
                        <th className="p-2.5">Resultado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {student.academicHistory.map((h, i) => (
                        <tr key={i}>
                          <td className="p-2.5 font-medium">{h.semester}</td>
                          <td className="p-2.5">{h.courseName}</td>
                          <td className="p-2.5 font-semibold">{h.finalGrade > 0 ? h.finalGrade.toFixed(1) : '-'}</td>
                          <td className="p-2.5">{h.attendancePercentage}%</td>
                          <td className="p-2.5">
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-100 text-indigo-800">
                              {h.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                    <ClipboardCheck className="w-4 h-4 text-indigo-600" />
                    <span>Histórico de Avaliações Internas</span>
                  </h4>
                  {evalHistory.evaluatedYears.length > 0 && (
                    <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                      Anos registrados: {evalHistory.evaluatedYears.join(', ')}
                    </span>
                  )}
                </div>

                {evalHistory.items.length === 0 ? (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-slate-500 text-center">
                    Este aluno ainda não respondeu nenhuma avaliação interna.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-left">
                      <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase">
                        <tr>
                          <th className="p-2.5">Ano</th>
                          <th className="p-2.5">Avaliação / Pesquisa</th>
                          <th className="p-2.5">Data</th>
                          <th className="p-2.5">Modo / Nota</th>
                          <th className="p-2.5">Recompensa</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {evalHistory.items.map((item) => (
                          <tr key={item.key}>
                            <td className="p-2.5 font-mono font-bold text-indigo-700 tabular-nums">
                              {item.year}
                            </td>
                            <td className="p-2.5 font-semibold text-slate-900">
                              {item.surveyTitle}
                            </td>
                            <td className="p-2.5 text-slate-600 tabular-nums">
                              {new Date(item.respondedAt).toLocaleDateString('pt-BR')}
                            </td>
                            <td className="p-2.5">
                              {item.anonymous ? (
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                  Anônima
                                </span>
                              ) : typeof item.score10 === 'number' ? (
                                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold font-mono tabular-nums">
                                  {item.score10.toFixed(1)}/10
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                                  Registrada
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 text-slate-600">
                              {item.rewardTitle ? (
                                <span className="inline-flex items-center gap-1 text-amber-700 font-semibold text-[11px]">
                                  <Gift className="w-3 h-3" />
                                  {item.rewardTitle}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: BOLETOS */}
          {activeTab === 'billets' && (
            <div className="space-y-4 text-xs text-slate-700">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <p className="text-slate-500">Carnê de mensalidades vinculado a este cadastro:</p>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1.5 ${
                    certReleaseStatus.canRelease && certReleaseStatus.hasBillets
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-900 border-amber-200'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>
                    {certReleaseStatus.hasBillets
                      ? certReleaseStatus.canRelease
                        ? `Última parcela quitada (${certReleaseStatus.paidCount}/${certReleaseStatus.totalInstallments}) • Certificado liberado`
                        : `Certificado retido até pagamento da última parcela (${certReleaseStatus.paidCount}/${certReleaseStatus.totalInstallments} pagas)`
                      : 'Certificado liberado somente após o pagamento da última parcela'}
                  </span>
                </span>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase">
                    <tr>
                      <th className="p-2.5">Mês Ref.</th>
                      <th className="p-2.5">Vencimento</th>
                      <th className="p-2.5">Valor</th>
                      <th className="p-2.5">Status</th>
                      <th className="p-2.5">Pagamento</th>
                      <th className="p-2.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {studentBillets.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50">
                        <td className="p-2.5 font-semibold text-slate-900">{b.referenceMonth}</td>
                        <td className="p-2.5">{new Date(b.dueDate).toLocaleDateString('pt-BR')}</td>
                        <td className="p-2.5 font-bold">R$ {b.amount.toFixed(2)}</td>
                        <td className="p-2.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              b.status === 'Pago'
                                ? 'bg-emerald-100 text-emerald-800'
                                : b.status === 'Vencido'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td className="p-2.5 text-slate-500">
                          {b.paidDate ? `${new Date(b.paidDate).toLocaleDateString('pt-BR')} (${b.paymentMethod})` : '-'}
                        </td>
                        <td className="p-2.5 text-right">
                          <button
                            onClick={() => onOpenBillet(b)}
                            className="px-2.5 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-white rounded font-medium inline-flex items-center gap-1 transition"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Ver Boleto</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: DOCUMENTOS */}
          {activeTab === 'docs' && (
            <div className="space-y-4 text-xs text-slate-700">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {student.documents.map((doc) => (
                  <div key={doc.id} className="p-3 border border-slate-200 rounded-lg flex items-center justify-between bg-slate-50">
                    <div className="flex items-center space-x-3">
                      <div className="p-2 bg-indigo-100 text-indigo-600 rounded">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800">{doc.name}</p>
                        <p className="text-[11px] text-slate-500">Formato {doc.type} • Entregue em {doc.uploadDate}</p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-[10px] font-bold rounded">
                      {doc.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Bottom Footer */}
        <div className="p-4 bg-slate-100 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium rounded-lg transition"
          >
            Fechar Janela
          </button>
        </div>
      </div>
    </div>
  );
};
