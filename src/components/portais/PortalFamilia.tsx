import React, { useState } from 'react';
import {
  Student,
  ClassItem,
  GradeRecord,
  AttendanceRecord,
  Billet,
  SchoolAnnouncement,
  UserProfile,
  DocumentRequest,
  PedagogicalOccurrence,
  CourseAssignment,
  StudentSubmission,
  Contract,
  LessonLog,
} from '../../types';
import { StudentPendingAlertsBanner } from './StudentPendingAlertsBanner';
import { ImportantAnnouncementPopup } from './ImportantAnnouncementPopup';
import {
  filterVisibleAnnouncements,
  formatShortBrDate,
  getAnnouncementCategoryMeta,
  getSafeExternalUrl,
} from '../../utils/announcementHelpers';
import {
  Users,
  GraduationCap,
  Calendar,
  CreditCard,
  Bell,
  CheckCircle,
  Award,
  ChevronRight,
  Shield,
  Heart,
  FileText,
  Download,
  PlusCircle,
  Printer,
  ShieldCheck,
  AlertCircle,
  BookOpen,
  PenTool,
  Clock,
  CheckCircle2,
  Megaphone,
  AlertTriangle,
  ExternalLink,
  Eye,
} from 'lucide-react';
import { getGradeAssessmentEntries } from '../../utils/gradingConfig';

interface Props {
  parentUser: UserProfile;
  isAdminPreview?: boolean;
  schoolName?: string;
  schoolPhone?: string;
  students: Student[];
  classes: ClassItem[];
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  lessonLogs?: LessonLog[];
  billets: Billet[];
  announcements: SchoolAnnouncement[];
  documentRequests?: DocumentRequest[];
  occurrences?: PedagogicalOccurrence[];
  assignments?: CourseAssignment[];
  submissions?: StudentSubmission[];
  contracts?: Contract[];
  onOpenBillet: (billet: Billet) => void;
  onGenerateDeclaration: (student: Student) => void;
  onRequestDoc?: (studentId: string, studentName: string, docType: string, notes?: string) => void;
  onOpenContract?: (contract: Contract) => void;
  suppressAutoPopup?: boolean;
}

export const PortalFamilia: React.FC<Props> = ({
  parentUser,
  isAdminPreview = false,
  schoolName = 'escola',
  schoolPhone,
  students,
  classes,
  grades,
  attendance,
  lessonLogs = [],
  billets,
  announcements,
  documentRequests = [],
  occurrences = [],
  assignments = [],
  submissions = [],
  contracts = [],
  onOpenBillet,
  onGenerateDeclaration,
  onRequestDoc,
  onOpenContract,
  suppressAutoPopup = false,
}) => {
  // Strictly resolve linked students (never expose unrelated students to family accounts)
  const explicitLinkedIds = Array.isArray(parentUser.linkedStudentIds)
    ? parentUser.linkedStudentIds.filter(Boolean)
    : [];
  const emailMatchedIds =
    explicitLinkedIds.length === 0 && parentUser.email
      ? students
          .filter(
            (s) =>
              s.parent?.email &&
              s.parent.email.trim().toLowerCase() === parentUser.email.trim().toLowerCase()
          )
          .map((s) => s.id)
      : [];
  const linkedStudentIds =
    explicitLinkedIds.length > 0
      ? explicitLinkedIds
      : emailMatchedIds.length > 0
      ? emailMatchedIds
      : isAdminPreview
      ? students.slice(0, 2).map((s) => s.id)
      : [];
  const children = students.filter((s) => linkedStudentIds.includes(s.id));

  const [selectedChildId, setSelectedChildId] = useState<string>(children[0]?.id || '');
  const [activeTab, setActiveTab] = useState<'academico' | 'tarefas' | 'financeiro' | 'contratos' | 'documentos' | 'avisos'>('academico');
  const [showDocModal, setShowDocModal] = useState(false);
  const [docType, setDocType] = useState('Declaração de Matrícula & Frequência');
  const [docNotes, setDocNotes] = useState('');
  const [previewDoc, setPreviewDoc] = useState<DocumentRequest | null>(null);
  const [reopenPopupAnn, setReopenPopupAnn] = useState<SchoolAnnouncement | null>(null);

  const visibleAnnouncements = React.useMemo(
    () => filterVisibleAnnouncements(announcements, 'pais'),
    [announcements]
  );
  const popupUserKey = `parent:${parentUser.id}`;

  if (children.length === 0) {
    return (
      <div className="max-w-xl mx-auto mt-10 bg-white rounded-3xl border border-slate-200 shadow-xs p-8 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
          <Users className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">
          Conta ativa — aguardando vínculo de dependentes
        </h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Olá, <strong>{parentUser.name}</strong>! Por segurança e privacidade, nenhum aluno é exibido automaticamente antes do vínculo oficial. Solicite à secretaria da{' '}
          <strong>{schoolName}</strong> que associe o(s) aluno(s) à sua conta em{' '}
          <em>Configurações → Usuários &amp; Acessos</em>.
        </p>
        {schoolPhone && (
          <p className="text-xs font-mono text-indigo-700 pt-1">
            Atendimento: {schoolPhone}
          </p>
        )}
      </div>
    );
  }

  const currentChild = children.find((c) => c.id === selectedChildId) || children[0];
  const childClass = classes.find((c) => c.id === currentChild?.classId);
  const childGrades = grades.filter((g) => g.studentId === currentChild?.id);
  const familyBillets = billets.filter((b) => linkedStudentIds.includes(b.studentId));
  const familyDocRequests = documentRequests.filter((d) => linkedStudentIds.includes(d.studentId));
  const childAssignments = assignments.filter((a) => a.classId === currentChild?.classId);
  const familyContracts = contracts.filter((c) => linkedStudentIds.includes(c.studentId));
  const childLessonLogs = lessonLogs
    .filter((l) => l.classId === currentChild?.classId)
    .sort((a, b) => b.date.localeCompare(a.date));

  let childTotalAtt = 0;
  let childAttended = 0;
  let childAbsences = 0;
  let childJustified = 0;
  const childAttendanceHistory: Array<{
    id: string;
    date: string;
    status: 'P' | 'F' | 'FJ';
    notes?: string;
    moduleName?: string;
    lessonJustification?: string;
  }> = [];

  if (currentChild) {
    attendance.forEach((att) => {
      const entry = att.entries.find((e) => e.studentId === currentChild.id);
      if (entry && (att.classId === currentChild.classId || !currentChild.classId)) {
        childTotalAtt++;
        if (entry.status === 'P') childAttended++;
        else if (entry.status === 'FJ') {
          childAttended++;
          childJustified++;
        } else if (entry.status === 'F') {
          childAbsences++;
        }
        childAttendanceHistory.push({
          id: att.id,
          date: att.date,
          status: entry.status,
          notes: entry.notes,
          moduleName: att.moduleName,
          lessonJustification: att.lessonJustification,
        });
      }
    });
    childAttendanceHistory.sort((a, b) => b.date.localeCompare(a.date));
  }

  const childAttendancePct =
    childTotalAtt > 0 ? Math.round((childAttended / childTotalAtt) * 100) : 100;
  const childOverallAverage =
    childGrades.length > 0
      ? Number((childGrades.reduce((sum, g) => sum + g.finalAverage, 0) / childGrades.length).toFixed(1))
      : null;

  const getChildSubmission = (assignmentId: string) => {
    return submissions.find((s) => s.assignmentId === assignmentId && s.studentId === currentChild?.id);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Family Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-4 sm:p-8 rounded-3xl shadow-xl border border-slate-800 flex flex-wrap items-center justify-between gap-4 sm:gap-6">
        <div className="flex items-center space-x-3 sm:space-x-4">
          <img
            src={parentUser.avatar}
            alt={parentUser.name}
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-indigo-400 shadow-md shrink-0"
          />
          <div>
            <div className="flex items-center space-x-2">
              <span className="px-2.5 py-0.5 bg-emerald-500/20 text-emerald-300 rounded-full text-xs font-semibold border border-emerald-400/30">
                Portal da Família / Responsável
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-1">{parentUser.name}</h1>
            <p className="text-xs text-slate-300 mt-0.5">
              Acompanhamento integrado de {children.length} aluno(s) matriculado(s).
            </p>
          </div>
        </div>

        {/* Child Switcher Pills */}
        <div className="flex flex-wrap gap-2 bg-slate-800/80 p-2 rounded-2xl border border-slate-700">
          {children.map((child) => {
            const isSelected = child.id === selectedChildId;
            return (
              <button
                key={child.id}
                onClick={() => setSelectedChildId(child.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center space-x-2 ${
                  isSelected
                    ? 'bg-indigo-600 text-white shadow'
                    : 'bg-slate-700/60 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <img
                  src={child.photoUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(child.name)}`}
                  alt=""
                  className="w-5 h-5 rounded-full object-cover"
                />
                <span>{child.name.split(' ')[0]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Child Quick Card */}
      {currentChild && (
        <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <img
              src={
                currentChild.photoUrl ||
                `https://ui-avatars.com/api/?name=${encodeURIComponent(currentChild.name)}&background=4f46e5&color=fff`
              }
              alt=""
              className="w-12 h-12 rounded-full object-cover border"
            />
            <div>
              <h3 className="font-bold text-base text-slate-900">{currentChild.name}</h3>
              <p className="text-xs text-slate-500">
                Turma: <strong className="text-slate-800">{currentChild.className}</strong> ({currentChild.courseName}) • Vencimento dia {currentChild.dueDay}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => onGenerateDeclaration(currentChild)}
              className="px-3.5 py-2 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-700 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition"
            >
              <Award className="w-4 h-4" />
              <span>Declaração de Matrícula</span>
            </button>
          </div>
        </div>
      )}

      {currentChild?.status === 'Suspenso' && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-amber-950 shadow-xs">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-sm">
                Frequência Suspensa por Pendência Financeira ({currentChild.name})
              </p>
              <p className="text-amber-900">
                {currentChild.suspensionInfo?.reason ||
                  'Participação nas aulas suspensa até o acerto financeiro das parcelas em atraso.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('financeiro')}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-xs transition"
          >
            Ver Mensalidades / Regularizar
          </button>
        </div>
      )}

      {currentChild?.status === 'Cancelado' && (
        <div className="p-4 bg-rose-50 border border-rose-300 rounded-2xl flex items-start gap-3 text-rose-950 shadow-xs">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5">
            <p className="font-bold text-sm">Matrícula Cancelada ({currentChild.name})</p>
            <p className="text-rose-800">
              {currentChild.cancellationInfo?.reason || 'Vínculo encerrado junto à secretaria.'}
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="sticky top-[65px] z-20 bg-white/95 backdrop-blur-sm rounded-2xl shadow-sm border border-slate-200 overflow-x-auto subtle-scrollbar md:overflow-visible">
        <div className="flex border-b border-slate-200 min-w-max md:min-w-0 md:flex-wrap text-xs font-semibold">
          {[
            { id: 'academico', label: `Boletim de ${currentChild?.name.split(' ')[0]}`, icon: GraduationCap },
            { id: 'tarefas', label: `Tarefas & Exercícios (${childAssignments.length})`, icon: BookOpen },
            { id: 'financeiro', label: 'Mensalidades & Boletos', icon: CreditCard, badge: familyBillets.filter(b => b.status === 'Aberto' || b.status === 'Vencido').length },
            { id: 'contratos', label: 'Contratos da Família', icon: PenTool, badge: familyContracts.filter(c => c.status === 'Pendente').length },
            { id: 'documentos', label: 'Documentos & Pedidos', icon: FileText, badge: familyDocRequests.filter(d => d.status === 'Disponível').length },
            { id: 'avisos', label: 'Mural de Avisos', icon: Bell },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-3 sm:py-3.5 px-3.5 sm:px-5 flex items-center space-x-2 border-b-2 transition whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-indigo-600 text-indigo-600 bg-indigo-50/40'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="ml-1 px-1.5 py-0.2 bg-rose-500 text-white rounded-full text-[10px] font-bold">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div className="space-y-5 animate-in fade-in duration-200">
        {currentChild && (
          <StudentPendingAlertsBanner
            student={currentChild}
            classes={classes}
            attendance={attendance}
            grades={grades}
            assignments={assignments}
            submissions={submissions}
            heading={`Avisos pedagógicos de ${currentChild.name.split(' ')[0]}`}
            onNavigate={(target) => {
              if (target === 'exercicios') setActiveTab('tarefas');
              else setActiveTab('academico');
            }}
          />
        )}
        {/* BOLETIM */}
        {activeTab === 'academico' && currentChild && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Média Geral dos Módulos</span>
                <p className="text-3xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
                  {childOverallAverage !== null ? childOverallAverage.toFixed(1) : '-'}
                </p>
                <p className="text-xs text-emerald-600 mt-1 font-medium">
                  {childGrades.length > 0
                    ? `${childGrades.length} módulo(s) avaliado(s)`
                    : 'Em acompanhamento'}
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Frequência Registrada</span>
                <p className="text-3xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
                  {childAttendancePct}%
                </p>
                <p className="text-xs text-indigo-600 mt-1 font-medium font-mono tabular-nums">
                  {childTotalAtt} aula(s) • {childAbsences}F • {childJustified}FJ
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Professor Responsável</span>
                <p className="text-lg font-bold text-slate-900 mt-2">{childClass?.teacherName || 'A definir'}</p>
                <p className="text-xs text-indigo-600 mt-1">{childClass?.room || '-'}</p>
              </div>

              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Status de Matrícula</span>
                <p className="text-2xl font-bold text-emerald-600 mt-2">{currentChild.status}</p>
                <p className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
                  Mensalidade: R$ {currentChild.monthlyFee.toFixed(2)}
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-5">
              <h3 className="font-bold text-sm text-slate-900">Boletim Escolar Detalhado por Módulo</h3>
              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <div className="overflow-x-auto subtle-scrollbar">
                <table className="w-full text-left min-w-[660px]">
                  <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                    <tr>
                      <th className="p-3">Módulo / Curso</th>
                      <th className="p-3">Período / Data</th>
                      <th className="p-3">Avaliações Realizadas</th>
                      <th className="p-3">Média</th>
                      <th className="p-3">Situação</th>
                      <th className="p-3">Parecer do Professor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {childGrades.length > 0 ? (
                      childGrades.map((g) => {
                        const entries = getGradeAssessmentEntries(g);
                        return (
                          <tr key={g.id} className="hover:bg-slate-50">
                            <td className="p-3">
                              <p className="font-bold text-slate-900">{g.moduleName || 'Módulo Geral'}</p>
                              <p className="text-[11px] text-slate-500">
                                {g.courseName || currentChild.courseName} • {currentChild.className}
                              </p>
                            </td>
                            <td className="p-3 text-[11px] text-slate-500 font-mono">
                              {g.periodLabel || (g.evaluationDate ? new Date(g.evaluationDate).toLocaleDateString('pt-BR') : '-')}
                            </td>
                            <td className="p-3">
                              <div className="flex flex-wrap gap-1.5">
                                {entries.map((av) => (
                                  <span
                                    key={av.assessmentId || av.name}
                                    className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-[11px] text-slate-800"
                                  >
                                    <span className="font-sans font-semibold text-slate-600">{av.name}:</span>{' '}
                                    <strong>{av.score.toFixed(1)}</strong>
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="p-3 font-bold text-indigo-700 font-mono tabular-nums">{g.finalAverage.toFixed(1)}</td>
                            <td className="p-3">
                              <span
                                className={`px-2 py-0.5 rounded font-semibold text-[10px] ${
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
                            <td className="p-3 text-slate-500 italic">{g.teacherObservations || '-'}</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-slate-400">
                          Ainda não há notas lançadas para este período.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
                </div>
              </div>

              {/* Frequência, Faltas & Justificativas */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-600" />
                  Registro de Frequência, Faltas &amp; Justificativas ({childAttendanceHistory.length})
                </h4>
                <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                  <div className="overflow-x-auto subtle-scrollbar">
                    <table className="w-full text-left min-w-[540px]">
                      <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                        <tr>
                          <th className="p-3">Data</th>
                          <th className="p-3">Módulo</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Justificativa / Observação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {childAttendanceHistory.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="p-5 text-center text-slate-400">
                              Nenhuma chamada registrada até o momento.
                            </td>
                          </tr>
                        ) : (
                          childAttendanceHistory.map((item) => (
                            <tr key={item.id} className="hover:bg-slate-50">
                              <td className="p-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                                {new Date(item.date).toLocaleDateString('pt-BR')}
                              </td>
                              <td className="p-3 text-slate-700">{item.moduleName || '-'}</td>
                              <td className="p-3">
                                <span
                                  className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                    item.status === 'P'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : item.status === 'FJ'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {item.status === 'P'
                                    ? 'Presente (P)'
                                    : item.status === 'FJ'
                                    ? 'Falta Justificada (FJ)'
                                    : 'Falta (F)'}
                                </span>
                              </td>
                              <td className="p-3 text-slate-600">
                                {item.notes || item.lessonJustification || '-'}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Diário de Aulas & Conteúdos Ministrados */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  Aulas Ministradas &amp; Justificativas da Turma ({childLessonLogs.length})
                </h4>
                {childLessonLogs.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Nenhum registro de aula lançado para a turma de {currentChild.name} ainda.
                  </p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {childLessonLogs.map((log) => (
                      <div key={log.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {log.moduleName && (
                              <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded font-bold text-[10px]">
                                {log.moduleName}
                              </span>
                            )}
                            <span className="font-bold text-slate-900">{log.topic}</span>
                          </div>
                          <span className="text-[11px] text-slate-500 font-mono">
                            {new Date(log.date).toLocaleDateString('pt-BR')}
                          </span>
                        </div>
                        {log.summary && <p className="text-slate-700">{log.summary}</p>}
                        {log.justification && (
                          <p className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                            <strong>Justificativa / Obs. da Aula:</strong> {log.justification}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Ocorrências Pedagógicas, Comportamentais e Disciplinares para os Pais */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600" />
                  Ocorrências & Acompanhamento de {currentChild.name}
                </h4>

                {(() => {
                  const childOccurrences = occurrences.filter(
                    (o) => o.studentId === currentChild.id && o.showInParentsPortalAndHistory !== false
                  );

                  if (childOccurrences.length === 0) {
                    return (
                      <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-900 text-xs text-center font-medium">
                        ✓ Nenhuma ocorrência negativa ou advertência registrada para {currentChild.name}.
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-2 text-xs">
                      {childOccurrences.map((occ) => (
                        <div key={occ.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded font-black text-[9px] uppercase border ${
                                  occ.category === 'Disciplinar'
                                    ? 'bg-rose-100 text-rose-800 border-rose-200'
                                    : occ.category === 'Comportamental'
                                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                                    : 'bg-indigo-100 text-indigo-800 border-indigo-200'
                                }`}
                              >
                                {occ.category || 'Pedagógica'}
                              </span>
                              <h5 className="font-bold text-slate-900">{occ.title}</h5>
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono">{occ.date}</span>
                          </div>
                          <p className="text-slate-700 leading-relaxed">{occ.description}</p>
                          <p className="text-[10px] text-slate-500 italic">Registrado por: {occ.registeredBy}</p>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* TAREFAS DOS FILHOS */}
        {activeTab === 'tarefas' && (
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  Exercícios & Tarefas Passadas para {currentChild?.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Acompanhe a realização dos deveres de casa, notas recebidas e orientações pedagógicas.
                </p>
              </div>
            </div>

            {childAssignments.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs bg-slate-50 rounded-xl border border-dashed">
                Nenhum exercício cadastrado para a turma de {currentChild?.name}.
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                {childAssignments.map((assignment) => {
                  const sub = getChildSubmission(assignment.id);
                  const isGraded = sub?.status === 'Corrigido';
                  const isSubmitted = !!sub;

                  return (
                    <div
                      key={assignment.id}
                      className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            {assignment.subjectName && (
                              <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded font-bold text-[10px]">
                                {assignment.subjectName}
                              </span>
                            )}
                            <span className="text-slate-400 font-mono text-[10px]">
                              Prazo: {new Date(assignment.dueDate).toLocaleDateString('pt-BR')}
                            </span>
                          </div>
                          <h4 className="font-bold text-slate-900 text-sm mt-1">{assignment.title}</h4>
                          <p className="text-slate-600 text-xs mt-0.5">{assignment.description}</p>
                        </div>

                        <div>
                          {isGraded ? (
                            <span className="px-3 py-1 bg-emerald-100 text-emerald-800 font-bold rounded-lg text-xs flex items-center gap-1 font-mono tabular-nums">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              Nota {sub.score?.toFixed(1)} / {assignment.maxScore}
                            </span>
                          ) : isSubmitted ? (
                            <span className="px-3 py-1 bg-blue-100 text-blue-800 font-semibold rounded-lg text-xs flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-blue-600" />
                              Entregue (Aguardando Correção)
                            </span>
                          ) : (
                            <span className="px-3 py-1 bg-amber-100 text-amber-800 font-semibold rounded-lg text-xs flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                              Não Entregue
                            </span>
                          )}
                        </div>
                      </div>

                      {isSubmitted && (
                        <div className="p-3 bg-white rounded-lg border border-slate-200 text-[11px] space-y-1">
                          <p className="text-slate-700">
                            <strong>Resposta do Aluno:</strong> {sub.textContent || 'Arquivo/Link Anexado'}
                          </p>
                          {isGraded && sub.teacherFeedback && (
                            <p className="text-emerald-800 font-medium bg-emerald-50 p-2 rounded border border-emerald-100 mt-1">
                              <strong>Feedback do Professor ({sub.evaluatedBy}):</strong> {sub.teacherFeedback}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* FINANCEIRO */}
        {activeTab === 'financeiro' && (
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-4">
            <h3 className="font-bold text-sm text-slate-900">Carnê de Mensalidades da Família</h3>
            <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
              <div className="overflow-x-auto subtle-scrollbar">
              <table className="w-full text-left min-w-[540px]">
                <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                  <tr>
                    <th className="p-3">Aluno(a)</th>
                    <th className="p-3">Mês Ref.</th>
                    <th className="p-3">Vencimento</th>
                    <th className="p-3">Valor</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {familyBillets.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="p-3 font-semibold text-slate-900">{b.studentName}</td>
                      <td className="p-3">{b.referenceMonth}</td>
                      <td className="p-3 font-mono tabular-nums">{new Date(b.dueDate).toLocaleDateString('pt-BR')}</td>
                      <td className="p-3 font-bold font-mono tabular-nums">R$ {b.amount.toFixed(2)}</td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded font-semibold text-[10px] ${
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
                      <td className="p-3 text-right">
                        <button
                          onClick={() => onOpenBillet(b)}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-medium transition"
                        >
                          Ver Boleto / PIX
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        )}

        {/* CONTRATOS DA FAMÍLIA */}
        {activeTab === 'contratos' && (
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <PenTool className="w-4 h-4 text-indigo-600" />
                  Gestão de Contratos de Prestação de Serviços Educacionais
                </h3>
                <p className="text-xs text-slate-500">
                  Contratos formais de matrícula dos seus dependentes com assinatura digital e validade jurídica.
                </p>
              </div>
            </div>

            {familyContracts.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs bg-slate-50 rounded-xl border border-dashed">
                Nenhum contrato formal registrado para seus dependentes no momento.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {familyContracts.map((ct) => (
                  <div
                    key={ct.id}
                    className="p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-slate-500 text-[10px]">Contrato Nº {ct.contractNumber}</span>
                        {ct.status === 'Assinado' ? (
                          <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded-full text-[10px] flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                            Assinado
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 font-bold rounded-full text-[10px] flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                            Pendente Assinatura
                          </span>
                        )}
                      </div>

                      <div>
                        <h4 className="font-bold text-slate-900 text-sm">{ct.studentName}</h4>
                        <p className="text-indigo-600 font-semibold">{ct.courseName}</p>
                      </div>

                      <div className="pt-2 border-t border-slate-200 text-[11px] space-y-1 text-slate-600">
                        <p>
                          <strong>Valor Total:</strong> <span className="font-mono tabular-nums">R$ {ct.totalAmount.toFixed(2)}</span> ({ct.installments}x de R$ {ct.installmentValue.toFixed(2)})
                        </p>
                        <p>
                          <strong>Validação Digital:</strong>{' '}
                          <code className="font-mono text-[10px] text-slate-700">{ct.hashValidation}</code>
                        </p>
                        {ct.signedAt && (
                          <p className="text-emerald-700 font-medium">
                            Assinado por {ct.signedByName} em {new Date(ct.signedAt).toLocaleDateString('pt-BR')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex justify-end">
                      {onOpenContract && (
                        <button
                          onClick={() => onOpenContract(ct)}
                          className={`w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shadow-xs transition ${
                            ct.status === 'Assinado'
                              ? 'bg-slate-800 hover:bg-slate-700 text-white'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          }`}
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          <span>
                            {ct.status === 'Assinado' ? 'Ver / Imprimir Contrato Assinado' : 'Assinar Contrato na Tela'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* DOCUMENTOS & PEDIDOS */}
        {activeTab === 'documentos' && (
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  Documentos & Declarações Escolares dos Filhos
                </h3>
                <p className="text-xs text-slate-500">
                  Emita declarações de matrícula, atestados de frequência e histórico escolar com validade jurídica.
                </p>
              </div>
              <button
                onClick={() => setShowDocModal(true)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-2 shadow-xs transition"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Solicitar Documento p/ Secretaria</span>
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
              <div className="overflow-x-auto subtle-scrollbar">
              <table className="w-full text-left min-w-[540px]">
                <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                  <tr>
                    <th className="p-3">Aluno(a)</th>
                    <th className="p-3">Documento Solicitado</th>
                    <th className="p-3">Data do Pedido</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {familyDocRequests.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-400">
                        Nenhum pedido de documento registrado para seus dependentes.
                      </td>
                    </tr>
                  ) : (
                    familyDocRequests.map((req) => (
                      <tr key={req.id} className="hover:bg-slate-50">
                        <td className="p-3 font-bold text-slate-900">{req.studentName}</td>
                        <td className="p-3 font-semibold text-slate-800">{req.docType}</td>
                        <td className="p-3 text-slate-500 whitespace-nowrap font-mono tabular-nums">
                          {new Date(req.requestDate).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                              req.status === 'Disponível' || req.status === 'Entregue'
                                ? 'bg-emerald-100 text-emerald-800'
                                : req.status === 'Processando'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {req.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          {req.status === 'Disponível' || req.status === 'Entregue' ? (
                            <button
                              onClick={() => setPreviewDoc(req)}
                              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium inline-flex items-center gap-1 shadow-xs transition"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Baixar / Imprimir</span>
                            </button>
                          ) : (
                            <span className="text-slate-400 text-[11px] italic">Em processamento pela escola</span>
                          )}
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

        {/* AVISOS & OCORRÊNCIAS */}
        {activeTab === 'avisos' && (
          <div className="space-y-6">
            {/* Ocorrências Pedagógicas dos Filhos */}
            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-500" />
                  Ocorrências & Elogios Pedagógicos dos Filhos
                </h3>
                <span className="text-[11px] text-slate-400">Registrado pelos Professores</span>
              </div>

              {occurrences.filter((o) => linkedStudentIds.includes(o.studentId) && o.notifiedParents).length === 0 ? (
                <div className="p-4 text-center text-slate-400 text-xs bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  Nenhuma ocorrência registrada para seus dependentes no momento.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {occurrences
                    .filter((o) => linkedStudentIds.includes(o.studentId) && o.notifiedParents)
                    .map((occ) => {
                      const badgeColor =
                        occ.type === 'Elogio'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : occ.type === 'Advertência'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : occ.type === 'Atraso'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-blue-50 text-blue-700 border-blue-200';

                      return (
                        <div
                          key={occ.id}
                          className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${badgeColor}`}>
                              {occ.type}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">{occ.date}</span>
                          </div>
                          <div>
                            <h4 className="font-bold text-slate-900">{occ.title}</h4>
                            <p className="text-[11px] text-indigo-600 font-medium">
                              {occ.studentName} • {occ.className}
                            </p>
                          </div>
                          <p className="text-slate-600 leading-relaxed text-[11px]">{occ.description}</p>
                          <span className="text-[10px] text-slate-400 block pt-1 border-t border-slate-200">
                            Professor: {occ.registeredBy}
                          </span>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Avisos Gerais da Escola */}
            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-sm text-slate-900">Mural de Avisos da Direção</h3>
                <span className="text-[11px] font-semibold text-slate-500">
                  {visibleAnnouncements.length} ativo(s)
                </span>
              </div>
              {visibleAnnouncements.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                  Nenhum aviso, evento ou comunicado publicado para responsáveis no momento.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {visibleAnnouncements.map((ann) => {
                    const meta = getAnnouncementCategoryMeta(ann.category);
                    const safeCtaUrl = getSafeExternalUrl(ann.ctaUrl);
                    const isImportant = String(ann.priority || '').toLowerCase() === 'importante';
                    const CategoryIcon =
                      ann.category === 'propaganda'
                        ? Megaphone
                        : ann.category === 'evento'
                          ? Calendar
                          : Bell;
                    return (
                      <div
                        key={ann.id}
                        className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition hover:shadow-sm ${
                          isImportant
                            ? 'border-amber-300 bg-amber-50/40'
                            : 'border-slate-200 bg-slate-50/70'
                        }`}
                      >
                        <div>
                          {ann.imageUrl && (
                            <button
                              type="button"
                              onClick={() => setReopenPopupAnn(ann)}
                              className="w-full h-40 bg-slate-900 overflow-hidden block cursor-pointer group"
                            >
                              <img
                                src={ann.imageUrl}
                                alt={ann.title}
                                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                              />
                            </button>
                          )}
                          <div className="p-4 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}
                                >
                                  <CategoryIcon className="w-3 h-3" />
                                  {meta.label}
                                </span>
                                {isImportant && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                    <AlertTriangle className="w-3 h-3" />
                                    Importante
                                  </span>
                                )}
                                {ann.eventDate && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono tabular-nums">
                                    <Calendar className="w-3 h-3" />
                                    {formatShortBrDate(ann.eventDate)}
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-slate-500 font-mono tabular-nums">
                                {formatShortBrDate(ann.date)}
                              </span>
                            </div>
                            <h4 className="font-bold text-slate-900 text-sm leading-snug">
                              {ann.title}
                            </h4>
                            <p className="text-slate-600 leading-relaxed whitespace-pre-line">
                              {ann.content}
                            </p>
                          </div>
                        </div>

                        <div className="px-4 py-2.5 border-t border-slate-200/80 bg-white/70 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] text-slate-500">{ann.author}</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setReopenPopupAnn(ann)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Visualizar
                            </button>
                            {safeCtaUrl && (
                              <a
                                href={safeCtaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold transition"
                              >
                                <span>{ann.ctaLabel?.trim() || 'Acessar'}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Popup automático para avisos importantes (ou visualização manual) */}
      <ImportantAnnouncementPopup
        announcements={visibleAnnouncements}
        userKey={popupUserKey}
        forceOpenAnnouncement={reopenPopupAnn}
        onCloseForceOpen={() => setReopenPopupAnn(null)}
        suppressAutoPopup={suppressAutoPopup}
      />

      {/* New Request Modal */}
      {showDocModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm">Solicitar Documento p/ Filho(a)</h3>
              <button onClick={() => setShowDocModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (currentChild) {
                  onRequestDoc?.(currentChild.id, currentChild.name, docType, docNotes);
                }
                setShowDocModal(false);
                setDocNotes('');
              }}
              className="p-6 space-y-4 text-xs"
            >
              <div>
                <label className="block font-medium text-slate-700 mb-1">Filho(a) Solicitante *</label>
                <select
                  value={selectedChildId}
                  onChange={(e) => setSelectedChildId(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none bg-white font-semibold"
                >
                  {children.map((child) => (
                    <option key={child.id} value={child.id}>
                      {child.name} ({child.className})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Tipo de Documento Desejado *</label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none bg-white font-semibold"
                >
                  <option value="Declaração de Matrícula & Frequência">Declaração de Matrícula & Frequência</option>
                  <option value="Histórico Escolar Parcial">Histórico Escolar Parcial</option>
                  <option value="Certificado de Conclusão de Módulo">Certificado de Conclusão de Módulo</option>
                  <option value="Declaração de Quitação Anual de Mensalidades (IRPF)">Declaração de Quitação Anual de Mensalidades (IRPF)</option>
                  <option value="Atestado de Matrícula para Convênio Médico">Atestado de Matrícula para Convênio Médico</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Finalidade / Observações</label>
                <textarea
                  rows={3}
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  placeholder="Ex: Para comprovação no Imposto de Renda / Plano de Saúde..."
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowDocModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Enviar Pedido
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Digital Document Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Documento Digital Escolar - Autenticado
              </h3>
              <button onClick={() => setPreviewDoc(null)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <div className="p-8 space-y-6 text-slate-800 bg-slate-50/50">
              <div className="text-center border-b pb-4">
                <h2 className="text-lg font-bold text-slate-900 uppercase tracking-wide">
                  {schoolName || 'Secretaria Escolar — GUIE'}
                </h2>
                <p className="text-xs text-slate-500">Secretaria Escolar Geral • Documento Digital</p>
                <div className="mt-4 inline-block px-3 py-1 bg-emerald-100 text-emerald-900 font-bold rounded-lg text-xs">
                  {previewDoc.docType}
                </div>
              </div>

              <div className="text-xs space-y-3 leading-relaxed">
                <p>
                  Certificamos para os devidos fins que o(a) aluno(a){' '}
                  <strong className="text-slate-900 font-bold underline">{previewDoc.studentName}</strong> está
                  regularmente matriculado(a) sob responsabilidade financeira de{' '}
                  <strong>{parentUser.name}</strong>.
                </p>
                <p>
                  Documento emitido eletronicamente em{' '}
                  {new Date(previewDoc.requestDate).toLocaleDateString('pt-BR')}, sob o protocolo digital{' '}
                  <code className="bg-slate-200 px-1.5 py-0.5 rounded font-mono text-slate-800">{previewDoc.id}</code>.
                </p>
              </div>

              <div className="border-t pt-4 flex items-center justify-between text-[11px] text-slate-500">
                <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                  <ShieldCheck className="w-4 h-4" />
                  Assinatura Eletrônica Válida
                </div>
                <span>Autenticação: {previewDoc.id.toUpperCase()}-VERIFIED</span>
              </div>
            </div>

            <div className="p-4 bg-slate-100 flex justify-end gap-2 border-t border-slate-200">
              <button
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold"
              >
                Fechar
              </button>
              <button
                onClick={() => window.print()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir / Salvar PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
