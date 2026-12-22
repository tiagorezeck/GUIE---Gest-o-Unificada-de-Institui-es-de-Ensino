import React, { useEffect, useState } from 'react';
import {
  Student,
  ClassItem,
  GradeRecord,
  AttendanceRecord,
  Billet,
  StudyMaterial,
  SchoolAnnouncement,
  DocumentRequest,
  CourseAssignment,
  StudentSubmission,
  Contract,
  LessonLog,
  PedagogicalOccurrence,
} from '../../types';
import { StudentPendingAlertsBanner } from './StudentPendingAlertsBanner';
import { AnnouncementsSlider } from './AnnouncementsSlider';
import { ImportantAnnouncementPopup } from './ImportantAnnouncementPopup';
import {
  filterVisibleAnnouncements,
  formatShortBrDate,
  getAnnouncementCategoryMeta,
  getSafeExternalUrl,
  getSeenAnnouncementIds,
  markAnnouncementsSeen,
} from '../../utils/announcementHelpers';
import { syncAppBadge, syncDocumentTitleBadge } from '../../utils/pwaBadge';
import {
  GraduationCap,
  BookOpen,
  Calendar,
  CreditCard,
  FileText,
  Download,
  Bell,
  CheckCircle,
  Clock,
  Award,
  ExternalLink,
  PlusCircle,
  Printer,
  ShieldCheck,
  Send,
  FileCode,
  CheckCircle2,
  AlertCircle,
  Paperclip,
  PenTool,
  Upload,
  RefreshCw,
  FolderOpen,
  Loader2,
  Megaphone,
  AlertTriangle,
  Eye,
} from 'lucide-react';
import { toast } from 'sonner';
import { DriveFileEntry } from '../../services/driveDatabase';
import { googleAppsScriptService } from '../../services/googleAppsScriptService';
import { getGradeAssessmentEntries } from '../../utils/gradingConfig';
import {
  getActiveClassEnrollments,
  getEffectiveContratanteFromStudent,
  summarizeContractedCourses,
} from '../../utils/staffHelpers';
import { downloadFileSmart, useResolvedMediaUrl } from '../../services/offlineStorage';

interface Props {
  student: Student;
  classes: ClassItem[];
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  lessonLogs?: LessonLog[];
  occurrences?: PedagogicalOccurrence[];
  billets: Billet[];
  materials: StudyMaterial[];
  announcements: SchoolAnnouncement[];
  documentRequests?: DocumentRequest[];
  assignments?: CourseAssignment[];
  submissions?: StudentSubmission[];
  contracts?: Contract[];
  onOpenBillet: (billet: Billet) => void;
  onGenerateDeclaration: (student: Student) => void;
  onRequestDoc?: (studentId: string, studentName: string, docType: string, notes?: string) => void;
  onSubmitAssignment?: (sub: Omit<StudentSubmission, 'id' | 'submittedAt' | 'status'>) => void;
  onOpenContract?: (contract: Contract) => void;
}

export const PortalAluno: React.FC<Props> = ({
  student,
  classes,
  grades,
  attendance,
  lessonLogs = [],
  occurrences = [],
  billets,
  materials,
  announcements,
  documentRequests = [],
  assignments = [],
  submissions = [],
  contracts = [],
  onOpenBillet,
  onGenerateDeclaration,
  onRequestDoc,
  onSubmitAssignment,
  onOpenContract,
}) => {
  const [activeTab, setActiveTab] = useState<
    | 'boletim'
    | 'exercicios'
    | 'presenca'
    | 'materiais'
    | 'financeiro'
    | 'contratos'
    | 'documentos'
    | 'avisos'
  >('boletim');
  const [showDocModal, setShowDocModal] = useState(false);
  const [docType, setDocType] = useState('Declaração de Matrícula & Frequência');
  const [docNotes, setDocNotes] = useState('');
  const [previewDoc, setPreviewDoc] = useState<DocumentRequest | null>(null);
  const [reopenPopupAnn, setReopenPopupAnn] = useState<SchoolAnnouncement | null>(null);
  const [seenAnnVersion, setSeenAnnVersion] = useState(0);

  // Assignment submission modal state
  const [selectedAssignmentForSub, setSelectedAssignmentForSub] = useState<CourseAssignment | null>(null);
  const [submissionType, setSubmissionType] = useState<'text' | 'file' | 'mixed'>('mixed');
  const [textContent, setTextContent] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [driveFileId, setDriveFileId] = useState('');
  const [externalLink, setExternalLink] = useState('');
  const [uploadingSubmissionFile, setUploadingSubmissionFile] = useState(false);

  // Direct Drive files discovery (Apostilas & Exercicios)
  const [driveApostilas, setDriveApostilas] = useState<DriveFileEntry[]>([]);
  const [driveExercicios, setDriveExercicios] = useState<DriveFileEntry[]>([]);
  const [loadingDriveLibrary, setLoadingDriveLibrary] = useState(false);

  const resolvedStudentPhoto = useResolvedMediaUrl(student.photoUrl);

  const refreshDriveLibrary = async () => {
    if (!googleAppsScriptService.isConfigured() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return;
    }
    setLoadingDriveLibrary(true);
    try {
      const [aposRes, exRes] = await Promise.all([
        googleAppsScriptService.listCategoryFiles('apostilas'),
        googleAppsScriptService.listCategoryFiles('exercicios'),
      ]);
      setDriveApostilas(aposRes.files || []);
      setDriveExercicios(exRes.files || []);
    } finally {
      setLoadingDriveLibrary(false);
    }
  };

  React.useEffect(() => {
    refreshDriveLibrary().catch(() => {});
  }, []);

  const handleDirectDownload = async (opts: {
    fileUrl?: string;
    downloadUrl?: string;
    driveFileId?: string;
    fileName?: string;
  }) => {
    const res = await downloadFileSmart(opts);
    if (res.ok) {
      toast.success(res.message || `Download iniciado: ${opts.fileName || 'arquivo'}`);
    } else {
      toast.info(res.message || 'Nenhum anexo vinculado no Drive para este item.');
    }
  };

  const handleUploadSubmissionFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSubmissionFile(true);
    const toastId = toast.loading(`Salvando entrega "${file.name}"...`);
    try {
      const res = await googleAppsScriptService.uploadFileToDrive(file, 'correcoes');
      setFileName(res.fileName || file.name);
      setFileUrl(res.fileUrl || '');
      setDownloadUrl(res.downloadUrl || '');
      setDriveFileId(res.fileId || '');
      toast.dismiss(toastId);
      if (res.queuedOffline) {
        toast.info('Salvo na pasta offline! Será enviado ao Drive automaticamente quando a internet voltar.');
      } else {
        toast.success('Arquivo salvo direto na pasta /Correcoes do Google Drive!');
      }
    } catch (err: any) {
      toast.dismiss(toastId);
      toast.error(err?.message || 'Erro ao anexar arquivo.');
    } finally {
      setUploadingSubmissionFile(false);
    }
  };

  const activeEnrollments = getActiveClassEnrollments(student, classes);
  const activeClassIds = new Set(
    [
      student.classId,
      ...activeEnrollments.map((ec) => ec.classId),
    ].filter(Boolean) as string[]
  );
  const enrolledSummary =
    student.enrolledCourses && student.enrolledCourses.length > 0
      ? summarizeContractedCourses(student.enrolledCourses)
      : null;

  const contratanteInfo = getEffectiveContratanteFromStudent(student);
  const isSelfResponsible = contratanteInfo.isSelfResponsible;

  useEffect(() => {
    if (!isSelfResponsible && (activeTab === 'financeiro' || activeTab === 'contratos')) {
      setActiveTab('boletim');
    }
  }, [isSelfResponsible, activeTab]);

  const studentDocRequests = documentRequests.filter((d) => d.studentId === student.id);
  const studentClass = classes.find((c) => c.id === student.classId);
  const studentGrades = grades.filter((g) => g.studentId === student.id);
  const studentBillets = isSelfResponsible ? billets.filter((b) => b.studentId === student.id) : [];
  const openBilletsCount = studentBillets.filter(
    (b) => b.status === 'Aberto' || b.status === 'Vencido'
  ).length;
  const overdueBilletsCount = studentBillets.filter((b) => b.status === 'Vencido').length;
  const openBilletsTotal = studentBillets
    .filter((b) => b.status === 'Aberto' || b.status === 'Vencido')
    .reduce((acc, b) => acc + Number(b.amount || 0), 0);
  const paidBilletsTotal = studentBillets
    .filter((b) => b.status === 'Pago')
    .reduce((acc, b) => acc + Number(b.amount || 0), 0);
  const classMaterials = materials.filter((m) => activeClassIds.has(m.classId));
  const classAssignments = assignments.filter((a) => activeClassIds.has(a.classId));
  const studentContracts = isSelfResponsible
    ? contracts.filter((c) => c.studentId === student.id)
    : [];
  const pendingContractsCount = studentContracts.filter((c) => c.status !== 'Assinado').length;

  const visibleAnnouncements = React.useMemo(
    () =>
      filterVisibleAnnouncements(
        announcements,
        isSelfResponsible ? 'aluno_responsavel' : 'aluno'
      ),
    [announcements, isSelfResponsible]
  );
  const popupUserKey = `student:${student.id}`;
  const seenAnnouncementIds = React.useMemo(
    () => getSeenAnnouncementIds(popupUserKey),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [popupUserKey, seenAnnVersion, announcements]
  );
  const unreadAnnouncementsCount = React.useMemo(
    () => visibleAnnouncements.filter((a) => !seenAnnouncementIds.has(a.id)).length,
    [visibleAnnouncements, seenAnnouncementIds]
  );

  useEffect(() => {
    if (activeTab === 'avisos' && visibleAnnouncements.length > 0) {
      markAnnouncementsSeen(
        popupUserKey,
        visibleAnnouncements.map((a) => a.id)
      );
      setSeenAnnVersion((v) => v + 1);
    }
  }, [activeTab, popupUserKey, visibleAnnouncements]);
  const classLessonLogs = lessonLogs
    .filter((l) => activeClassIds.has(l.classId))
    .sort((a, b) => b.date.localeCompare(a.date));
  const studentOccurrences = occurrences
    .filter((o) => o.studentId === student.id && o.showInParentsPortalAndHistory !== false)
    .sort((a, b) => b.date.localeCompare(a.date));

  // Filter student submissions
  const getSubmissionForAssignment = (assignmentId: string) => {
    return submissions.find((s) => s.assignmentId === assignmentId && s.studentId === student.id);
  };

  const pendingAssignmentsCount = classAssignments.filter(
    (a) => !getSubmissionForAssignment(a.id)
  ).length;

  const studentBadgeCount =
    unreadAnnouncementsCount +
    pendingAssignmentsCount +
    (isSelfResponsible ? overdueBilletsCount + pendingContractsCount : 0);

  useEffect(() => {
    syncAppBadge(studentBadgeCount);
    syncDocumentTitleBadge(studentBadgeCount);
  }, [studentBadgeCount]);

  // Calculate overall attendance for this student
  let totalClasses = 0;
  let attendedClasses = 0;
  let absencesCount = 0;
  let justifiedCount = 0;
  const studentAttendanceHistory: Array<{
    id: string;
    date: string;
    status: 'P' | 'F' | 'FJ';
    notes?: string;
    moduleName?: string;
    lessonJustification?: string;
  }> = [];

  attendance.forEach((att) => {
    const entry = att.entries.find((e) => e.studentId === student.id);
    if (entry && (activeClassIds.has(att.classId) || activeClassIds.size === 0)) {
      totalClasses++;
      if (entry.status === 'P') attendedClasses++;
      else if (entry.status === 'FJ') {
        attendedClasses++;
        justifiedCount++;
      } else if (entry.status === 'F') {
        absencesCount++;
      }
      studentAttendanceHistory.push({
        id: att.id,
        date: att.date,
        status: entry.status,
        notes: entry.notes,
        moduleName: att.moduleName,
        lessonJustification: att.lessonJustification,
      });
    }
  });
  studentAttendanceHistory.sort((a, b) => b.date.localeCompare(a.date));
  const attendanceRate = totalClasses > 0 ? Math.round((attendedClasses / totalClasses) * 100) : 100;
  const overallGradeAverage =
    studentGrades.length > 0
      ? Number(
          (studentGrades.reduce((sum, g) => sum + g.finalAverage, 0) / studentGrades.length).toFixed(1)
        )
      : null;

  const handleSubmitAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssignmentForSub) return;

    if (!textContent.trim() && !externalLink.trim() && !fileUrl.trim()) {
      toast.error('Informe a resposta em texto, anexe um arquivo ou informe um link.');
      return;
    }

    onSubmitAssignment?.({
      assignmentId: selectedAssignmentForSub.id,
      assignmentTitle: selectedAssignmentForSub.title,
      classId: student.classId,
      studentId: student.id,
      studentName: student.name,
      submissionType,
      textContent: textContent.trim(),
      fileName: fileName.trim() || undefined,
      fileUrl: fileUrl.trim() || undefined,
      downloadUrl: downloadUrl.trim() || undefined,
      driveFileId: driveFileId.trim() || undefined,
      externalLink: externalLink.trim() || undefined,
    });

    setSelectedAssignmentForSub(null);
    setTextContent('');
    setFileName('');
    setFileUrl('');
    setDownloadUrl('');
    setDriveFileId('');
    setExternalLink('');
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Student Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-4 sm:p-8 rounded-3xl shadow-xl border border-slate-800 flex flex-wrap items-center justify-between gap-4 sm:gap-6">
        <div className="flex items-center space-x-3 sm:space-x-4">
          <img
            src={
              resolvedStudentPhoto ||
              `https://ui-avatars.com/api/?name=${encodeURIComponent(student.name)}&background=4f46e5&color=fff`
            }
            alt={student.name}
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-indigo-400 shadow-md shrink-0"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 bg-indigo-500/20 text-indigo-300 rounded-full text-xs font-semibold border border-indigo-400/30">
                {isSelfResponsible ? 'Portal Integrado · Aluno & Responsável' : 'Portal do Aluno'}
              </span>
              <span className="text-xs text-slate-300">CPF: {student.cpf}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-1">{student.name}</h1>
            <p className="text-xs text-indigo-300 mt-0.5">
              Turma:{' '}
              <strong className="text-white">
                {enrolledSummary?.combinedActiveClassNames || student.className}
              </strong>{' '}
              • {enrolledSummary?.combinedCourseNames || student.courseName}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={() => onGenerateDeclaration(student)}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold flex items-center space-x-2 shadow transition"
          >
            <Award className="w-4 h-4" />
            <span>Emitir Declaração de Matrícula</span>
          </button>
        </div>
      </div>

      {student.status === 'Suspenso' && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-amber-950 shadow-xs">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-sm">
                {isSelfResponsible
                  ? 'Matrícula Suspensa por Pendência Financeira'
                  : 'Matrícula Temporariamente Suspensa'}
              </p>
              <p className="text-amber-900">
                {isSelfResponsible
                  ? student.suspensionInfo?.reason ||
                    'Suas aulas estão temporariamente suspensas até a regularização dos débitos em aberto.'
                  : 'Suas aulas estão temporariamente suspensas. Peça ao seu responsável financeiro para verificar a situação junto à secretaria.'}
              </p>
            </div>
          </div>
          {isSelfResponsible && (
            <button
              type="button"
              onClick={() => setActiveTab('financeiro')}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-xs transition"
            >
              Ver Boletos / Regularizar
            </button>
          )}
        </div>
      )}

      {student.status === 'Cancelado' && (
        <div className="p-4 bg-rose-50 border border-rose-300 rounded-2xl flex items-start gap-3 text-rose-950 shadow-xs">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5">
            <p className="font-bold text-sm">Matrícula Cancelada</p>
            <p className="text-rose-800">
              {student.cancellationInfo?.reason || 'Vínculo acadêmico encerrado junto à secretaria.'}
            </p>
          </div>
        </div>
      )}

      {/* Slide / Carrossel de Avisos, Propagandas e Eventos */}
      {visibleAnnouncements.length > 0 && (
        <AnnouncementsSlider
          announcements={visibleAnnouncements}
          onViewAll={() => setActiveTab('avisos')}
        />
      )}

      {/* Tabs Bar */}
      <div className="sticky top-[65px] z-20 bg-white/95 backdrop-blur-sm rounded-2xl shadow-sm border border-slate-200 overflow-x-auto subtle-scrollbar md:overflow-visible">
        <div className="flex border-b border-slate-200 min-w-max md:min-w-0 md:flex-wrap text-xs font-semibold">
          {[
            { id: 'boletim', label: 'Boletim & Notas', icon: GraduationCap },
            {
              id: 'exercicios',
              label: 'Exercícios & Lições',
              icon: BookOpen,
              badge: pendingAssignmentsCount,
            },
            { id: 'presenca', label: 'Frequência & Aulas', icon: Calendar },
            { id: 'materiais', label: 'Biblioteca & Materiais', icon: BookOpen, badge: classMaterials.length },
            ...(isSelfResponsible
              ? [
                  {
                    id: 'financeiro',
                    label: 'Mensalidades & Boletos',
                    icon: CreditCard,
                    badge: openBilletsCount,
                  },
                  {
                    id: 'contratos',
                    label: 'Contratos',
                    icon: PenTool,
                    badge: pendingContractsCount,
                  },
                ]
              : []),
            {
              id: 'documentos',
              label: 'Documentos',
              icon: FileText,
              badge: studentDocRequests.filter((d) => d.status === 'Disponível').length,
            },
            {
              id: 'avisos',
              label: 'Mural de Avisos',
              icon: Bell,
              badge: unreadAnnouncementsCount > 0 ? unreadAnnouncementsCount : visibleAnnouncements.length,
            },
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
                  <span className="ml-1 px-1.5 py-0.2 bg-indigo-600 text-white rounded-full text-[10px] font-bold">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Contents */}
      <div className="space-y-5 animate-in fade-in duration-200">
        <StudentPendingAlertsBanner
          student={student}
          classes={classes}
          attendance={attendance}
          grades={grades}
          assignments={assignments}
          submissions={submissions}
          heading="Seus avisos e pendências"
          onNavigate={(target) => setActiveTab(target)}
        />
        {/* BOLETIM */}
        {activeTab === 'boletim' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Média Geral dos Módulos</span>
                <p className="text-3xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
                  {overallGradeAverage !== null ? overallGradeAverage.toFixed(1) : '-'}
                </p>
                <p className="text-xs text-emerald-600 mt-1 font-medium">
                  {studentGrades.length > 0
                    ? `${studentGrades.length} módulo(s) lançado(s)`
                    : 'Aguardando lançamento de notas'}
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Frequência Registrada</span>
                <p className="text-3xl font-bold text-slate-900 mt-2 font-mono tabular-nums">{attendanceRate}%</p>
                <p className="text-xs text-indigo-600 mt-1 font-medium font-mono tabular-nums">
                  {totalClasses} chamada(s) • {absencesCount} falta(s) • {justifiedCount} FJ
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Situação Acadêmica</span>
                <p className="text-2xl font-bold text-emerald-600 mt-2">{student.status || 'Ativo'}</p>
                <p className="text-xs text-slate-400 mt-1">
                  {student.className} {student.currentModule ? `• ${student.currentModule}` : ''}
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-4">
              <h3 className="font-bold text-sm text-slate-900">Detalhamento de Notas por Módulo e Avaliações</h3>
              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <div className="overflow-x-auto subtle-scrollbar">
                <table className="w-full text-left min-w-[660px]">
                  <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                    <tr>
                      <th className="p-3">Curso / Módulo</th>
                      <th className="p-3">Período / Data</th>
                      <th className="p-3">Avaliações Realizadas</th>
                      <th className="p-3">Média Final</th>
                      <th className="p-3">Situação</th>
                      <th className="p-3">Parecer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {studentGrades.length > 0 ? (
                      studentGrades.map((g) => {
                        const entries = getGradeAssessmentEntries(g);
                        return (
                          <tr key={g.id} className="hover:bg-slate-50">
                            <td className="p-3">
                              <p className="font-bold text-slate-900">{g.moduleName || 'Módulo Geral'}</p>
                              <p className="text-[11px] text-slate-500">
                                {g.courseName || student.courseName} • {student.className}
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
                            <td className="p-3 text-slate-600 italic">{g.teacherObservations || '-'}</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-slate-400">
                          Notas do período em lançamento pelos professores.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
                </div>
              </div>
            </div>

            {/* Ocorrências Pedagógicas Lançadas no Diário */}
            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-3">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-indigo-600" />
                Ocorrências Pedagógicas &amp; Elogios Registrados ({studentOccurrences.length})
              </h3>
              {studentOccurrences.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Nenhuma ocorrência registrada no seu histórico escolar.
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  {studentOccurrences.map((occ) => (
                    <div key={occ.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded font-bold text-[10px]">
                            {occ.category || 'Pedagógica'} • {occ.type}
                          </span>
                          <span className="font-bold text-slate-900">{occ.title}</span>
                        </div>
                        <span className="text-[11px] text-slate-400 font-mono">{occ.date}</span>
                      </div>
                      <p className="text-slate-700">{occ.description}</p>
                      <p className="text-[10px] text-slate-500 italic">Registrado por: {occ.registeredBy}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* EXERCÍCIOS & LIÇÕES */}
        {activeTab === 'exercicios' && (
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  Exercícios & Tarefas da Turma ({student.className})
                </h3>
                <p className="text-xs text-slate-500">
                  Envie suas respostas em texto, anexos ou links. Acompanhe a nota e o feedback do professor.
                </p>
              </div>
              <span className="px-3 py-1 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-semibold border border-indigo-200">
                {classAssignments.length} Tarefas Publicadas
              </span>
            </div>

            {classAssignments.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs bg-slate-50 rounded-2xl border border-dashed">
                Sua turma não possui tarefas ativas no momento.
              </div>
            ) : (
              <div className="space-y-4">
                {classAssignments.map((assignment) => {
                  const submission = getSubmissionForAssignment(assignment.id);
                  const isGraded = submission?.status === 'Corrigido';
                  const isSubmitted = !!submission;

                  return (
                    <div
                      key={assignment.id}
                      className="p-5 border border-slate-200 rounded-2xl space-y-4 hover:border-slate-300 transition bg-white"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            {assignment.subjectName && (
                              <span className="px-2.5 py-0.5 bg-indigo-100 text-indigo-800 rounded font-bold text-[10px]">
                                {assignment.subjectName}
                              </span>
                            )}
                            <span className="text-[11px] text-slate-400">
                              Professor: <strong>{assignment.teacherName}</strong>
                            </span>
                            <span className="text-[11px] text-slate-400 font-mono">
                              Prazo: {new Date(assignment.dueDate).toLocaleDateString('pt-BR')}
                            </span>
                          </div>
                          <h4 className="font-bold text-slate-900 text-base">{assignment.title}</h4>
                          <p className="text-xs text-slate-600 leading-relaxed">{assignment.description}</p>

                          {assignment.attachmentUrl && assignment.attachmentUrl !== '#' && (
                            <div className="pt-1.5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleDirectDownload({
                                    fileUrl: assignment.attachmentUrl,
                                    downloadUrl: assignment.downloadUrl,
                                    driveFileId: assignment.driveFileId,
                                    fileName: assignment.attachmentName || assignment.title,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold transition"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Baixar Exercício ({assignment.attachmentName || 'Drive'})</span>
                              </button>
                              <a
                                href={assignment.attachmentUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-indigo-700 font-medium"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Abrir no Drive</span>
                              </a>
                            </div>
                          )}
                        </div>

                        {/* Status Badge */}
                        <div>
                          {isGraded ? (
                            <div className="px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              <span>Nota: {submission.score?.toFixed(1)} / {assignment.maxScore}</span>
                            </div>
                          ) : isSubmitted ? (
                            <div className="px-3 py-1.5 bg-blue-50 border border-blue-200 text-blue-800 rounded-xl text-xs font-bold flex items-center gap-1.5">
                              <Clock className="w-4 h-4 text-blue-600" />
                              <span>Entregue (Aguardando Correção)</span>
                            </div>
                          ) : (
                            <div className="px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs font-bold flex items-center gap-1.5">
                              <AlertCircle className="w-4 h-4 text-amber-600" />
                              <span>Aguardando Envio</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Submission Details or Action Button */}
                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                        {isSubmitted ? (
                          <div className="w-full bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-700">
                                Sua Resposta enviada em{' '}
                                {new Date(submission.submittedAt).toLocaleDateString('pt-BR')} às{' '}
                                {new Date(submission.submittedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              {isGraded && (
                                <span className="text-emerald-700 font-bold bg-emerald-100 px-2 py-0.5 rounded text-[10px]">
                                  Corrigido por {submission.evaluatedBy}
                                </span>
                              )}
                            </div>

                            {submission.textContent && (
                              <p className="text-slate-800 bg-white p-3 rounded-lg border border-slate-200 whitespace-pre-line text-xs font-sans">
                                {submission.textContent}
                              </p>
                            )}

                            {submission.externalLink && (
                              <p className="text-xs">
                                <span className="text-slate-500">Link enviado: </span>
                                <a
                                  href={submission.externalLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-indigo-600 hover:underline font-semibold"
                                >
                                  {submission.externalLink}
                                </a>
                              </p>
                            )}

                            {isGraded && submission.teacherFeedback && (
                              <div className="mt-2 p-3 bg-emerald-50/80 border border-emerald-200 rounded-lg space-y-1 text-xs">
                                <span className="font-bold text-emerald-900 block">Parecer e Feedback do Professor:</span>
                                <p className="text-emerald-800 italic">{submission.teacherFeedback}</p>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center justify-between w-full">
                            <span className="text-slate-500">
                              Valendo até <strong>{assignment.maxScore} pontos</strong>
                            </span>
                            <button
                              onClick={() => setSelectedAssignmentForSub(assignment)}
                              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl flex items-center gap-2 shadow-xs transition"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Enviar Resposta da Tarefa</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Arquivos Diretos da Pasta /Exercicios no Google Drive */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-emerald-600" />
                  <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700">
                    Pasta Direta do Google Drive (/Exercicios)
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => refreshDriveLibrary()}
                  disabled={loadingDriveLibrary}
                  className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingDriveLibrary ? 'animate-spin' : ''}`} />
                  <span>Atualizar do Drive</span>
                </button>
              </div>

              {driveExercicios.length === 0 ? (
                <p className="text-xs text-slate-400">
                  {googleAppsScriptService.isConfigured()
                    ? 'Nenhum arquivo adicional encontrado na pasta /Exercicios do Drive.'
                    : 'Motor Google Drive aguardando configuração em Configurações > Banco de Dados.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {driveExercicios.map((f) => (
                    <div
                      key={f.id}
                      className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{f.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {(f.size / 1024).toFixed(1)} KB • Drive /Exercicios
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleDirectDownload({
                            fileUrl: f.url,
                            downloadUrl: f.downloadUrl,
                            driveFileId: f.id,
                            fileName: f.name,
                          })
                        }
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* FREQUÊNCIA & CONTEÚDO DAS AULAS */}
        {activeTab === 'presenca' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Agenda de Aulas &amp; Frequência Individual</h3>
                  <p className="text-xs text-slate-500">
                    Sua turma: <strong>{studentClass?.name || student.className}</strong> • Professor:{' '}
                    <strong>{studentClass?.teacherName || 'A definir'}</strong> ({studentClass?.room || '-'})
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                  <span className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg font-bold">
                    {attendanceRate}% Frequência
                  </span>
                  <span className="px-2.5 py-1 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg font-bold">
                    {absencesCount} Falta(s)
                  </span>
                  <span className="px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg font-bold">
                    {justifiedCount} Justificada(s)
                  </span>
                </div>
              </div>

              {studentClass && (
                <div className="p-4 bg-indigo-50/60 rounded-xl border border-indigo-100 text-xs text-indigo-900 space-y-1">
                  <p>
                    <strong>Dias de Aula:</strong> {studentClass.scheduleDays.join(', ')} às {studentClass.scheduleTime}
                  </p>
                  <p>
                    <strong>Período:</strong> {studentClass.startDate} até {studentClass.endDate}
                  </p>
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <div className="overflow-x-auto subtle-scrollbar">
                  <table className="w-full text-left min-w-[560px]">
                    <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                      <tr>
                        <th className="p-3">Data</th>
                        <th className="p-3">Módulo</th>
                        <th className="p-3">Situação</th>
                        <th className="p-3">Justificativa / Observação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {studentAttendanceHistory.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-slate-400">
                            Nenhuma chamada registrada até o momento.
                          </td>
                        </tr>
                      ) : (
                        studentAttendanceHistory.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50">
                            <td className="p-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                              {new Date(item.date).toLocaleDateString('pt-BR')}
                            </td>
                            <td className="p-3 text-slate-700">{item.moduleName || '-'}</td>
                            <td className="p-3">
                              <span
                                className={`px-2.5 py-0.5 rounded font-bold text-[10px] ${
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

            {/* Aulas Ministradas e Justificativas do Professor */}
            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-4">
              <h3 className="font-bold text-sm text-slate-900">
                Diário de Aulas Ministradas &amp; Conteúdos ({classLessonLogs.length})
              </h3>
              {classLessonLogs.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Nenhum registro de conteúdo de aula lançado para sua turma ainda.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  {classLessonLogs.map((log) => (
                    <div key={log.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {log.moduleName && (
                            <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded font-bold text-[10px]">
                              {log.moduleName}
                            </span>
                          )}
                          <h4 className="font-bold text-slate-900">{log.topic}</h4>
                        </div>
                        <span className="font-mono text-slate-500 font-bold">
                          {new Date(log.date).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                      {log.summary && <p className="text-slate-700">{log.summary}</p>}
                      {log.justification && (
                        <p className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                          <strong>Observação / Justificativa da Aula:</strong> {log.justification}
                        </p>
                      )}
                      {log.homework && (
                        <p className="text-slate-600">
                          <strong>Tarefa / Lição de Casa:</strong> {log.homework}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* MATERIAIS */}
        {activeTab === 'materiais' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Biblioteca Digital & Apostilas da Turma</h3>
                  <p className="text-xs text-slate-500">
                    Baixe apostilas e arquivos diretamente da pasta do Google Drive ou do cofre offline.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => refreshDriveLibrary()}
                  disabled={loadingDriveLibrary}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingDriveLibrary ? 'animate-spin' : ''}`} />
                  <span>Puxar do Google Drive</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {classMaterials.length === 0 ? (
                  <p className="text-slate-400 col-span-2">Nenhum material postado para esta turma recentemente.</p>
                ) : (
                  classMaterials.map((mat) => (
                    <div key={mat.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 font-bold rounded text-[10px]">
                          {mat.fileType}
                        </span>
                        <h4 className="font-bold text-slate-900 text-sm mt-1 truncate">{mat.title}</h4>
                        <p className="text-slate-500">{mat.description}</p>
                        <p className="text-[11px] text-slate-400">Postado por {mat.uploadedBy} em {mat.uploadDate}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleDirectDownload({
                              fileUrl: mat.fileUrl,
                              downloadUrl: mat.downloadUrl,
                              driveFileId: mat.driveFileId,
                              fileName: mat.title,
                            })
                          }
                          className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                          title="Baixar direto do Google Drive"
                        >
                          <Download className="w-4 h-4" />
                          <span>Baixar</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Arquivos Diretos da Pasta /Apostilas no Google Drive */}
            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-emerald-600" />
                  <h4 className="font-bold text-sm text-slate-900">
                    Acervo Direto do Google Drive (/Apostilas)
                  </h4>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {driveApostilas.length} arquivo(s)
                </span>
              </div>

              {driveApostilas.length === 0 ? (
                <p className="text-xs text-slate-400">
                  {googleAppsScriptService.isConfigured()
                    ? 'Nenhum arquivo publicado na pasta /Apostilas do Google Drive no momento.'
                    : 'Conecte o motor Google Drive para listar apostilas diretamente da nuvem.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {driveApostilas.map((file) => (
                    <div
                      key={file.id}
                      className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-bold text-slate-900 truncate">{file.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {(file.size / 1024).toFixed(1)} KB • Atualizado em{' '}
                          {new Date(file.lastUpdated).toLocaleDateString('pt-BR')}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleDirectDownload({
                              fileUrl: file.url,
                              downloadUrl: file.downloadUrl,
                              driveFileId: file.id,
                              fileName: file.name,
                            })
                          }
                          className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Baixar do Drive</span>
                        </button>
                        <a
                          href={file.url}
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-lg"
                          title="Visualizar no Google Drive"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* FINANCEIRO (SOMENTE ALUNO QUE É PRÓPRIO RESPONSÁVEL) */}
        {isSelfResponsible && activeTab === 'financeiro' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <span className="text-[11px] font-semibold text-slate-500 uppercase">Em Aberto / Vencidos</span>
                <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                  R$ {openBilletsTotal.toFixed(2)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {openBilletsCount} parcela(s){overdueBilletsCount > 0 ? ` · ${overdueBilletsCount} vencida(s)` : ''}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <span className="text-[11px] font-semibold text-slate-500 uppercase">Total Pago</span>
                <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                  R$ {paidBilletsTotal.toFixed(2)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {studentBillets.filter((b) => b.status === 'Pago').length} boleto(s) quitado(s)
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <span className="text-[11px] font-semibold text-slate-500 uppercase">Responsável Financeiro</span>
                <p className="text-sm font-bold text-slate-900 mt-1 truncate">{contratanteInfo.name || student.name}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Você mesmo (contratante titular)</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-4">
              <h3 className="font-bold text-sm text-slate-900">Meus Boletos &amp; Carnê de Mensalidades</h3>
              {studentBillets.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  Nenhum boleto lançado no momento.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                  <div className="overflow-x-auto subtle-scrollbar">
                    <table className="w-full text-left min-w-[520px]">
                      <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                        <tr>
                          <th className="p-3">Mês Ref.</th>
                          <th className="p-3">Vencimento</th>
                          <th className="p-3">Valor</th>
                          <th className="p-3">Status</th>
                          <th className="p-3 text-right">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {studentBillets.map((b) => (
                          <tr key={b.id} className="hover:bg-slate-50">
                            <td className="p-3 font-semibold text-slate-900">{b.referenceMonth}</td>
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
              )}
            </div>
          </div>
        )}

        {/* CONTRATOS (SOMENTE ALUNO QUE É PRÓPRIO RESPONSÁVEL) */}
        {isSelfResponsible && activeTab === 'contratos' && (
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <PenTool className="w-4 h-4 text-indigo-600" />
                Meus Contratos de Prestação de Serviços Educacionais
              </h3>
              <p className="text-xs text-slate-500">
                Visualize, imprima ou assine digitalmente seus contratos diretamente por aqui.
              </p>
            </div>

            {studentContracts.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs bg-slate-50 rounded-xl border border-dashed border-slate-200">
                Nenhum contrato formal registrado no momento.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {studentContracts.map((ct) => (
                  <div
                    key={ct.id}
                    className="p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-slate-500 text-[10px]">
                          Contrato Nº {ct.contractNumber}
                        </span>
                        {ct.status === 'Assinado' ? (
                          <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded-full text-[10px] flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                            Assinado Digitalmente
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 font-bold rounded-full text-[10px] flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                            Pendente de Assinatura
                          </span>
                        )}
                      </div>

                      <div>
                        <h4 className="font-bold text-slate-900 text-sm">{ct.courseName}</h4>
                      </div>

                      <div className="pt-2 border-t border-slate-200 text-[11px] space-y-1 text-slate-600">
                        <p>
                          <strong>Valor Total:</strong>{' '}
                          <span className="font-mono tabular-nums">R$ {ct.totalAmount.toFixed(2)}</span>{' '}
                          ({ct.installments}x de R$ {ct.installmentValue.toFixed(2)})
                        </p>
                        <p>
                          <strong>Protocolo:</strong>{' '}
                          <code className="font-mono text-[10px] text-slate-700">
                            {ct.hashValidation || 'Aguardando validação'}
                          </code>
                        </p>
                        {ct.signedAt && (
                          <p className="text-emerald-700 font-medium">
                            Assinado por {ct.signedByName} em{' '}
                            {new Date(ct.signedAt).toLocaleDateString('pt-BR')}
                          </p>
                        )}
                      </div>
                    </div>

                    {onOpenContract && (
                      <button
                        onClick={() => onOpenContract(ct)}
                        className={`w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shadow-xs transition ${
                          ct.status === 'Assinado'
                            ? 'bg-slate-900 hover:bg-slate-800 text-white'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                      >
                        <PenTool className="w-3.5 h-3.5" />
                        <span>
                          {ct.status === 'Assinado'
                            ? 'Visualizar / Imprimir Contrato Assinado'
                            : 'Assinar Contrato Agora na Tela'}
                        </span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* DOCUMENTOS */}
        {activeTab === 'documentos' && (
          <div className="space-y-6">
            {/* Solicitações de Documentos */}
            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-indigo-600" />
                    Minhas Solicitações de Documentos Digitais
                  </h3>
                  <p className="text-xs text-slate-500">
                    Solicite atestados, históricos e declarações oficiais emitidos pela Secretaria com autenticação.
                  </p>
                </div>
                <button
                  onClick={() => setShowDocModal(true)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-2 shadow-xs transition"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Solicitar Novo Documento</span>
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <div className="overflow-x-auto subtle-scrollbar">
                <table className="w-full text-left min-w-[560px]">
                  <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                    <tr>
                      <th className="p-3">Documento</th>
                      <th className="p-3">Data da Solicitação</th>
                      <th className="p-3">Observações</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {studentDocRequests.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-slate-400">
                          Você ainda não solicitou nenhum documento digital.
                        </td>
                      </tr>
                    ) : (
                      studentDocRequests.map((req) => (
                        <tr key={req.id} className="hover:bg-slate-50">
                          <td className="p-3 font-semibold text-slate-900">{req.docType}</td>
                          <td className="p-3 text-slate-500 whitespace-nowrap font-mono tabular-nums">
                            {new Date(req.requestDate).toLocaleDateString('pt-BR')}
                          </td>
                          <td className="p-3 text-slate-600 max-w-xs truncate">
                            {req.pickupNotes || 'Solicitação online'}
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
                              <span className="text-slate-400 text-[11px] italic">Em processamento</span>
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
          </div>
        )}

        {/* AVISOS */}
        {activeTab === 'avisos' && (
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Mural de Avisos, Propagandas &amp; Eventos
                </h3>
                <p className="text-[11px] text-slate-500">
                  Comunicados, novidades e programação da escola direcionados para você.
                </p>
              </div>
              <span className="text-[11px] font-semibold text-slate-500 font-mono tabular-nums">
                {visibleAnnouncements.length} item(ns)
              </span>
            </div>

            {visibleAnnouncements.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                Nenhum aviso, evento ou comunicado ativo no momento.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {visibleAnnouncements.map((ann) => {
                  const meta = getAnnouncementCategoryMeta(ann.category);
                  const safeCtaUrl = getSafeExternalUrl(ann.ctaUrl);
                  const isImportant = ann.priority === 'importante';
                  const CategoryIcon =
                    ann.category === 'propaganda'
                      ? Megaphone
                      : ann.category === 'evento'
                      ? Calendar
                      : Bell;
                  return (
                    <div
                      key={ann.id}
                      className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition ${
                        isImportant
                          ? 'bg-amber-50/40 border-amber-200'
                          : 'bg-slate-50/70 border-slate-200'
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
        )}
      </div>

      {/* Popup automático para avisos importantes (ou reabertura manual) */}
      <ImportantAnnouncementPopup
        announcements={visibleAnnouncements}
        userKey={popupUserKey}
        forceOpenAnnouncement={reopenPopupAnn}
        onCloseForceOpen={() => setReopenPopupAnn(null)}
      />

      {/* Submit Assignment Modal */}
      {selectedAssignmentForSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Send className="w-4 h-4 text-indigo-400" />
                Enviar Resposta da Tarefa
              </h3>
              <button onClick={() => setSelectedAssignmentForSub(null)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleSubmitAssignment} className="p-6 space-y-4 text-xs">
              <div className="bg-indigo-50/70 p-3 rounded-xl border border-indigo-100 space-y-1">
                <span className="font-bold text-indigo-900 block">{selectedAssignmentForSub.title}</span>
                <p className="text-indigo-800 text-[11px]">{selectedAssignmentForSub.description}</p>
                <p className="text-[10px] text-indigo-600 font-mono">
                  Prazo: {new Date(selectedAssignmentForSub.dueDate).toLocaleDateString('pt-BR')} • Valendo {selectedAssignmentForSub.maxScore} pontos
                </p>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Tipo de Envio</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'mixed', label: 'Texto e Link' },
                    { id: 'text', label: 'Somente Texto' },
                    { id: 'file', label: 'Anexo / Link' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSubmissionType(t.id as any)}
                      className={`py-2 px-3 rounded-xl border text-[11px] font-semibold transition ${
                        submissionType === t.id
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {(submissionType === 'text' || submissionType === 'mixed') && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Sua Resposta / Resolução em Texto *</label>
                  <textarea
                    rows={4}
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    placeholder="Escreva a resolução do exercício, dissertação ou resposta solicitada..."
                    className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}

              {(submissionType === 'file' || submissionType === 'mixed') && (
                <div className="space-y-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Enviar Arquivo para Pasta /Correcoes (Drive ou Offline)
                    </label>
                    <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-slate-300 hover:border-indigo-400 rounded-xl bg-slate-50 cursor-pointer transition">
                      {uploadingSubmissionFile ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                          <span className="text-indigo-700 font-semibold">Salvando arquivo...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4 text-indigo-600" />
                          <span className="font-semibold text-slate-700">
                            {fileName ? `Selecionado: ${fileName}` : 'Escolher PDF, DOCX, ZIP ou Imagem do Dispositivo'}
                          </span>
                        </>
                      )}
                      <input
                        type="file"
                        className="hidden"
                        accept=".pdf,.doc,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,.zip"
                        onChange={handleUploadSubmissionFile}
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Link Externo do Trabalho (Opcional)</label>
                    <input
                      type="url"
                      value={externalLink}
                      onChange={(e) => setExternalLink(e.target.value)}
                      placeholder="https://drive.google.com/file/d/..."
                      className="w-full border border-slate-300 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedAssignmentForSub(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Confirmar Envio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Document Modal */}
      {showDocModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm">Solicitar Documento Digital</h3>
              <button onClick={() => setShowDocModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onRequestDoc?.(student.id, student.name, docType, docNotes);
                setShowDocModal(false);
                setDocNotes('');
              }}
              className="p-6 space-y-4 text-xs"
            >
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
                  <option value="Declaração de Quitação Financeira">Declaração de Quitação Financeira</option>
                  <option value="Ementa do Curso & Conteúdo Programático">Ementa do Curso & Conteúdo Programático</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Finalidade / Observações</label>
                <textarea
                  rows={3}
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  placeholder="Ex: Apresentar na empresa para auxílio educação..."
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
                  Enviar Solicitação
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
                Documento Digital Autenticado
              </h3>
              <button onClick={() => setPreviewDoc(null)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <div className="p-8 space-y-6 text-slate-800 bg-slate-50/50">
              <div className="text-center border-b pb-4">
                <h2 className="text-lg font-bold text-slate-900 uppercase tracking-wide">
                  Secretaria Escolar — GUIE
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
                  regularmente matriculado(a) e ativo(a) na turma <strong>{student.className}</strong> ({student.courseName}).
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
                  Assinatura Eletrônica Válida em Território Nacional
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

