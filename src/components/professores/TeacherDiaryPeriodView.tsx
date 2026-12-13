import React, { useEffect, useMemo, useState } from 'react';
import {
  AttendanceEntry,
  AttendanceRecord,
  ClassItem,
  Colaborador,
  Course,
  CourseSubject,
  DiaryPeriodType,
  GradeRecord,
  LessonLog,
  PedagogicalOccurrence,
  SchoolInfo,
  Student,
  Teacher,
  TeacherDiaryClosingDocument,
  UserProfile,
} from '../../types';
import { DigitalSignaturePad } from '../shared/DigitalSignaturePad';
import { GradingConfigModal } from '../shared/GradingConfigModal';
import {
  buildGradePayloadFromScoreMap,
  computeFinalAverageFromScores,
  extractInitialScoreMap,
  getAssessmentWeightSharePct,
  getGradeAssessmentEntries,
  resolveEffectiveGradingConfig,
} from '../../utils/gradingConfig';
import { generateTeacherDiaryPdf } from '../../utils/teacherDiaryPdf';
import { useResolvedMediaUrl } from '../../services/offlineStorage';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Calendar,
  CalendarRange,
  CheckCircle2,
  Edit3,
  FileCheck2,
  FileDown,
  FileSignature,
  Layers,
  PenTool,
  Plus,
  Printer,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  selectedClass: ClassItem;
  classStudents: Student[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  lessonLogs: LessonLog[];
  occurrences: PedagogicalOccurrence[];
  subjects: CourseSubject[];
  courses: Course[];
  teachers: Teacher[];
  colaboradores: Colaborador[];
  schoolInfo: SchoolInfo;
  currentUser: UserProfile;
  teacherDiaryClosings: TeacherDiaryClosingDocument[];
  initialSubSection?: 'frequencia' | 'modulos' | 'aulas' | 'ocorrencias' | 'fechamento';
  onSaveAttendance: (record: Omit<AttendanceRecord, 'id'>) => void;
  onSaveGrade: (grade: Omit<GradeRecord, 'id' | 'finalAverage' | 'status'> & { id?: string }) => void;
  onDeleteGrade?: (id: string) => void;
  onAddLessonLog: (log: Omit<LessonLog, 'id'>) => void;
  onUpdateLessonLog?: (id: string, updates: Partial<LessonLog>) => void;
  onDeleteLessonLog?: (id: string) => void;
  onSaveTeacherDiaryClosing?: (
    doc: Omit<TeacherDiaryClosingDocument, 'id'> & { id?: string }
  ) => TeacherDiaryClosingDocument;
  onDeleteTeacherDiaryClosing?: (id: string) => void;
  onUpdateClass?: (id: string, updates: Partial<ClassItem>) => void;
  onUpdateSchoolInfo?: (info: Partial<SchoolInfo>) => void;
  onOpenNewOccurrenceModal?: (defaultClassId: string) => void;
}

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getLastDayOfMonth(year: number, monthIndex0: number): string {
  const last = new Date(year, monthIndex0 + 1, 0).getDate();
  return `${year}-${pad2(monthIndex0 + 1)}-${pad2(last)}`;
}

function formatDateBr(iso?: string): string {
  if (!iso) return '-';
  const p = iso.slice(0, 10).split('-');
  if (p.length !== 3) return iso;
  return `${p[2]}/${p[1]}/${p[0]}`;
}

export const TeacherDiaryPeriodView: React.FC<Props> = ({
  selectedClass,
  classStudents,
  attendance,
  grades,
  lessonLogs,
  occurrences,
  subjects,
  courses,
  teachers,
  colaboradores,
  schoolInfo,
  currentUser,
  teacherDiaryClosings,
  initialSubSection = 'frequencia',
  onSaveAttendance,
  onSaveGrade,
  onDeleteGrade,
  onAddLessonLog,
  onUpdateLessonLog,
  onDeleteLessonLog,
  onSaveTeacherDiaryClosing,
  onDeleteTeacherDiaryClosing,
  onUpdateClass,
  onUpdateSchoolInfo,
  onOpenNewOccurrenceModal,
}) => {
  const [showGradingConfigModal, setShowGradingConfigModal] = useState<boolean>(false);
  const effectiveGrading = useMemo(
    () => resolveEffectiveGradingConfig(schoolInfo, selectedClass),
    [schoolInfo, selectedClass]
  );

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();

  const [periodType, setPeriodType] = useState<DiaryPeriodType>('mensal');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [selectedBimestre, setSelectedBimestre] = useState<number>(Math.floor(currentMonth / 3) + 1);
  const [selectedTrimestre, setSelectedTrimestre] = useState<number>(Math.floor(currentMonth / 4) + 1);
  const [selectedSemestre, setSelectedSemestre] = useState<number>(currentMonth < 6 ? 1 : 2);
  const [customStartDate, setCustomStartDate] = useState<string>(`${currentYear}-01-01`);
  const [customEndDate, setCustomEndDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [openAllHistory, setOpenAllHistory] = useState<boolean>(false);

  const [subSection, setSubSection] = useState<
    'frequencia' | 'modulos' | 'aulas' | 'ocorrencias' | 'fechamento'
  >(initialSubSection);

  useEffect(() => {
    setSubSection(initialSubSection);
  }, [initialSubSection]);

  // Calcula intervalo e rótulo oficial do período
  const periodInfo = useMemo(() => {
    if (openAllHistory) {
      return {
        startDate: '2000-01-01',
        endDate: '2099-12-31',
        label: `Aberto Total (Todo o Histórico • ${selectedYear})`,
        displayRange: 'Todo o histórico da turma',
      };
    }

    if (periodType === 'mensal') {
      const startDate = `${selectedYear}-${pad2(selectedMonth + 1)}-01`;
      const endDate = getLastDayOfMonth(selectedYear, selectedMonth);
      return {
        startDate,
        endDate,
        label: `${MONTH_NAMES[selectedMonth]} / ${selectedYear}`,
        displayRange: `${formatDateBr(startDate)} a ${formatDateBr(endDate)}`,
      };
    }

    if (periodType === 'bimestral') {
      const ranges: Record<number, { startM: number; endM: number; name: string }> = {
        1: { startM: 0, endM: 2, name: '1º Bimestre' },
        2: { startM: 3, endM: 4, name: '2º Bimestre' },
        3: { startM: 6, endM: 8, name: '3º Bimestre' },
        4: { startM: 9, endM: 11, name: '4º Bimestre' },
      };
      // Padrão escolar completo cobrindo todos os meses do ano sem lacunas (Jan-Mar, Abr-Jun, Jul-Set, Out-Dez) ou bimestres 1..4 de 3 meses / 2-3 meses
      const fullRanges: Record<number, { startM: number; endM: number; name: string }> = {
        1: { startM: 0, endM: 2, name: '1º Bimestre (Jan–Mar)' },
        2: { startM: 3, endM: 5, name: '2º Bimestre (Abr–Jun)' },
        3: { startM: 6, endM: 8, name: '3º Bimestre (Jul–Set)' },
        4: { startM: 9, endM: 11, name: '4º Bimestre (Out–Dez)' },
      };
      const cfg = fullRanges[selectedBimestre] || ranges[1];
      const startDate = `${selectedYear}-${pad2(cfg.startM + 1)}-01`;
      const endDate = getLastDayOfMonth(selectedYear, cfg.endM);
      return {
        startDate,
        endDate,
        label: `${cfg.name} / ${selectedYear}`,
        displayRange: `${formatDateBr(startDate)} a ${formatDateBr(endDate)}`,
      };
    }

    if (periodType === 'trimestral') {
      const trimRanges: Record<number, { startM: number; endM: number; name: string }> = {
        1: { startM: 0, endM: 3, name: '1º Trimestre (Jan–Abr)' },
        2: { startM: 4, endM: 7, name: '2º Trimestre (Mai–Ago)' },
        3: { startM: 8, endM: 11, name: '3º Trimestre (Set–Dez)' },
      };
      const cfg = trimRanges[selectedTrimestre] || trimRanges[1];
      const startDate = `${selectedYear}-${pad2(cfg.startM + 1)}-01`;
      const endDate = getLastDayOfMonth(selectedYear, cfg.endM);
      return {
        startDate,
        endDate,
        label: `${cfg.name} / ${selectedYear}`,
        displayRange: `${formatDateBr(startDate)} a ${formatDateBr(endDate)}`,
      };
    }

    if (periodType === 'semestral') {
      const startM = selectedSemestre === 1 ? 0 : 6;
      const endM = selectedSemestre === 1 ? 5 : 11;
      const startDate = `${selectedYear}-${pad2(startM + 1)}-01`;
      const endDate = getLastDayOfMonth(selectedYear, endM);
      return {
        startDate,
        endDate,
        label: `${selectedSemestre}º Semestre / ${selectedYear}`,
        displayRange: `${formatDateBr(startDate)} a ${formatDateBr(endDate)}`,
      };
    }

    if (periodType === 'anual') {
      const startDate = `${selectedYear}-01-01`;
      const endDate = `${selectedYear}-12-31`;
      return {
        startDate,
        endDate,
        label: `Ano Letivo ${selectedYear}`,
        displayRange: `${formatDateBr(startDate)} a ${formatDateBr(endDate)}`,
      };
    }

    const startDate = customStartDate || `${selectedYear}-01-01`;
    const endDate = customEndDate || new Date().toISOString().split('T')[0];
    return {
      startDate,
      endDate,
      label: `Período ${formatDateBr(startDate)} a ${formatDateBr(endDate)}`,
      displayRange: `${formatDateBr(startDate)} a ${formatDateBr(endDate)}`,
    };
  }, [
    openAllHistory,
    periodType,
    selectedYear,
    selectedMonth,
    selectedBimestre,
    selectedTrimestre,
    selectedSemestre,
    customStartDate,
    customEndDate,
  ]);

  const inRange = (dateStr?: string) => {
    if (!dateStr) return false;
    if (openAllHistory) return true;
    const clean = dateStr.slice(0, 10);
    return clean >= periodInfo.startDate && clean <= periodInfo.endDate;
  };

  // Registros filtrados para a turma e período selecionado
  const classAttendance = useMemo(
    () =>
      attendance
        .filter((a) => a.classId === selectedClass.id && inRange(a.date))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [attendance, selectedClass.id, periodInfo, openAllHistory]
  );

  const classLessonLogs = useMemo(
    () =>
      lessonLogs
        .filter((l) => l.classId === selectedClass.id && inRange(l.date))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [lessonLogs, selectedClass.id, periodInfo, openAllHistory]
  );

  const classOccurrences = useMemo(
    () =>
      occurrences
        .filter((o) => o.classId === selectedClass.id && inRange(o.date))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [occurrences, selectedClass.id, periodInfo, openAllHistory]
  );

  const classGradesAll = useMemo(
    () => grades.filter((g) => g.classId === selectedClass.id),
    [grades, selectedClass.id]
  );

  const classGradesInPeriod = useMemo(() => {
    return classGradesAll.filter((g) => {
      if (openAllHistory || !g.evaluationDate) return true;
      return inRange(g.evaluationDate);
    });
  }, [classGradesAll, openAllHistory, periodInfo]);

  // Módulos disponíveis (curso, matérias, notas já lançadas e alunos)
  const moduleOptions = useMemo(() => {
    const map = new Map<string, string>();
    const pushMod = (val?: string) => {
      const clean = String(val || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    const clsCourse = courses.find(
      (c) => c.id === selectedClass.courseId || c.name === selectedClass.courseName
    );
    (clsCourse?.modules || []).forEach(pushMod);
    subjects
      .filter((s) => s.courseId === selectedClass.courseId || s.courseName === selectedClass.courseName)
      .forEach((s) => pushMod(s.name));
    classGradesAll.forEach((g) => pushMod(g.moduleName));
    classStudents.forEach((s) => pushMod(s.currentModule));
    if (map.size === 0) {
      pushMod('Módulo 1: Fundamentos');
    }
    return Array.from(map.values());
  }, [courses, subjects, selectedClass, classGradesAll, classStudents]);

  // ==========================================================
  // SEÇÃO 1: FREQUÊNCIA, FALTAS & JUSTIFICATIVAS POR DATA
  // ==========================================================
  const [editingDate, setEditingDate] = useState<string>(
    () => classAttendance[0]?.date || new Date().toISOString().split('T')[0]
  );

  useEffect(() => {
    const existingDates = attendance
      .filter((a) => a.classId === selectedClass.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    setEditingDate(existingDates[0]?.date || new Date().toISOString().split('T')[0]);
  }, [selectedClass.id]);

  const activeDateAttendance = useMemo(
    () => attendance.find((a) => a.classId === selectedClass.id && a.date === editingDate),
    [attendance, selectedClass.id, editingDate]
  );

  const [draftEntries, setDraftEntries] = useState<Record<string, AttendanceEntry>>({});
  const [draftDateModule, setDraftDateModule] = useState<string>('');
  const [draftLessonJustification, setDraftLessonJustification] = useState<string>('');

  useEffect(() => {
    const map: Record<string, AttendanceEntry> = {};
    classStudents.forEach((st) => {
      const found = activeDateAttendance?.entries.find((e) => e.studentId === st.id);
      const safeStatus: 'P' | 'F' | 'FJ' =
        st.status === 'Suspenso'
          ? found && found.status !== 'P'
            ? found.status
            : 'F'
          : found?.status || 'P';
      map[st.id] = {
        studentId: st.id,
        studentName: st.name,
        status: safeStatus,
        notes: found?.notes || '',
      };
    });
    setDraftEntries(map);
    setDraftDateModule(activeDateAttendance?.moduleName || moduleOptions[0] || '');
    setDraftLessonJustification(activeDateAttendance?.lessonJustification || '');
  }, [activeDateAttendance, editingDate, selectedClass.id, classStudents.length]);

  const handleUpdateStudentEntry = (
    studentId: string,
    patch: Partial<Pick<AttendanceEntry, 'status' | 'notes'>>
  ) => {
    const st = classStudents.find((s) => s.id === studentId);
    if (st?.status === 'Suspenso' && patch.status === 'P') {
      toast.warning(
        `${st.name} está SUSPENSO por pendência financeira. Só é possível lançar Falta (F) ou Falta Justificada (FJ) até o acerto.`
      );
      return;
    }
    setDraftEntries((prev) => {
      const current = prev[studentId] || {
        studentId,
        studentName: st?.name || '',
        status: st?.status === 'Suspenso' ? 'F' : 'P',
        notes: '',
      };
      return {
        ...prev,
        [studentId]: { ...current, ...patch },
      };
    });
  };

  const handleSaveEditedDateAttendance = () => {
    if (!editingDate) {
      toast.error('Selecione uma data válida para salvar a chamada.');
      return;
    }
    const entries: AttendanceEntry[] = classStudents.map((st) => {
      const cur = draftEntries[st.id];
      const finalStatus: 'P' | 'F' | 'FJ' =
        st.status === 'Suspenso' && (cur?.status || 'F') === 'P' ? 'F' : cur?.status || 'P';
      return {
        studentId: st.id,
        studentName: st.name,
        status: finalStatus,
        notes: cur?.notes?.trim() || undefined,
      };
    });

    onSaveAttendance({
      classId: selectedClass.id,
      date: editingDate,
      moduleName: draftDateModule.trim() || undefined,
      lessonJustification: draftLessonJustification.trim() || undefined,
      entries,
    });
    toast.success(`Chamada e justificativas de ${formatDateBr(editingDate)} atualizadas no Diário e Portais!`);
  };

  // Matriz consolidada de frequência por aluno no período
  const studentPeriodStats = useMemo(() => {
    return classStudents.map((st) => {
      let p = 0;
      let f = 0;
      let fj = 0;
      const justifications: Array<{ date: string; status: 'F' | 'FJ'; note: string }> = [];
      classAttendance.forEach((rec) => {
        const entry = rec.entries.find((e) => e.studentId === st.id);
        if (!entry) return;
        if (entry.status === 'P') p++;
        else if (entry.status === 'F') {
          f++;
          justifications.push({ date: rec.date, status: 'F', note: entry.notes || '' });
        } else if (entry.status === 'FJ') {
          fj++;
          justifications.push({ date: rec.date, status: 'FJ', note: entry.notes || '' });
        }
      });
      const total = p + f + fj;
      const freqPct = total > 0 ? Math.round(((p + fj) / total) * 100) : 100;
      const stGrades = classGradesInPeriod.filter((g) => g.studentId === st.id);
      return { student: st, p, f, fj, total, freqPct, justifications, grades: stGrades };
    });
  }, [classStudents, classAttendance, classGradesInPeriod]);

  // ==========================================================
  // SEÇÃO 2: NOTAS POR MÓDULO (MULTIMÓDULOS POR ALUNO)
  // ==========================================================
  const [selectedModuleFilter, setSelectedModuleFilter] = useState<string>('todos');
  const [gradeModalOpen, setGradeModalOpen] = useState<boolean>(false);
  const [editingGradeId, setEditingGradeId] = useState<string | undefined>(undefined);
  const [gradeStudentId, setGradeStudentId] = useState<string>(classStudents[0]?.id || '');
  const [gradeModuleInput, setGradeModuleInput] = useState<string>(moduleOptions[0] || '');
  const [gradeCourseInput, setGradeCourseInput] = useState<string>(selectedClass.courseName || '');
  const [gradeScoresMap, setGradeScoresMap] = useState<Record<string, number>>({});
  const [gradeEvalDate, setGradeEvalDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [gradeObs, setGradeObs] = useState<string>('');

  const openNewGradeModal = (studentId?: string, prefillModule?: string, existing?: GradeRecord) => {
    const st = classStudents.find((s) => s.id === (existing?.studentId || studentId)) || classStudents[0];
    setEditingGradeId(existing?.id);
    setGradeStudentId(st?.id || '');
    setGradeModuleInput(
      existing?.moduleName || prefillModule || st?.currentModule || moduleOptions[0] || 'Módulo 1'
    );
    setGradeCourseInput(
      existing?.courseName || st?.individualCourseName || selectedClass.courseName || ''
    );
    setGradeScoresMap(extractInitialScoreMap(existing, effectiveGrading.config, 8.0));
    setGradeEvalDate(existing?.evaluationDate || new Date().toISOString().split('T')[0]);
    setGradeObs(existing?.teacherObservations || '');
    setGradeModalOpen(true);
  };

  const handleSubmitModuleGrade = (e: React.FormEvent) => {
    e.preventDefault();
    const st = classStudents.find((s) => s.id === gradeStudentId);
    if (!st) {
      toast.error('Selecione o aluno.');
      return;
    }
    if (!gradeModuleInput.trim()) {
      toast.error('Informe o nome do módulo.');
      return;
    }
    const payload = buildGradePayloadFromScoreMap(gradeScoresMap, effectiveGrading.config);
    onSaveGrade({
      id: editingGradeId,
      classId: selectedClass.id,
      studentId: st.id,
      studentName: st.name,
      courseName: gradeCourseInput.trim() || selectedClass.courseName,
      moduleName: gradeModuleInput.trim(),
      periodLabel: periodInfo.label,
      evaluationDate: gradeEvalDate || undefined,
      assessments: payload.assessments,
      exam1: payload.exam1,
      exam2: payload.exam2,
      activities: payload.activities,
      teacherObservations: gradeObs.trim() || undefined,
    });
    setGradeModalOpen(false);
    toast.success(`Nota do módulo "${gradeModuleInput.trim()}" salva para ${st.name} e enviada aos portais.`);
  };

  // ==========================================================
  // SEÇÃO 3: AULAS MINISTRADAS & JUSTIFICATIVAS DE AULA
  // ==========================================================
  const [lessonModalOpen, setLessonModalOpen] = useState<boolean>(false);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonDate, setLessonDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [lessonModule, setLessonModule] = useState<string>(moduleOptions[0] || '');
  const [lessonTopic, setLessonTopic] = useState<string>('');
  const [lessonSummary, setLessonSummary] = useState<string>('');
  const [lessonHomework, setLessonHomework] = useState<string>('');
  const [lessonJustification, setLessonJustification] = useState<string>('');

  const openLessonModal = (existing?: LessonLog) => {
    if (existing) {
      setEditingLessonId(existing.id);
      setLessonDate(existing.date);
      setLessonModule(existing.moduleName || moduleOptions[0] || '');
      setLessonTopic(existing.topic);
      setLessonSummary(existing.summary);
      setLessonHomework(existing.homework || '');
      setLessonJustification(existing.justification || '');
    } else {
      setEditingLessonId(null);
      setLessonDate(editingDate || new Date().toISOString().split('T')[0]);
      setLessonModule(moduleOptions[0] || '');
      setLessonTopic('');
      setLessonSummary('');
      setLessonHomework('');
      setLessonJustification('');
    }
    setLessonModalOpen(true);
  };

  const handleSaveLessonModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonTopic.trim()) {
      toast.error('Informe o tópico/título da aula.');
      return;
    }
    if (editingLessonId && onUpdateLessonLog) {
      onUpdateLessonLog(editingLessonId, {
        date: lessonDate,
        moduleName: lessonModule.trim() || undefined,
        topic: lessonTopic.trim(),
        summary: lessonSummary.trim(),
        homework: lessonHomework.trim(),
        justification: lessonJustification.trim() || undefined,
        teacherName: currentUser.name,
      });
      toast.success('Registro e justificativa da aula atualizados.');
    } else {
      onAddLessonLog({
        classId: selectedClass.id,
        date: lessonDate,
        moduleName: lessonModule.trim() || undefined,
        topic: lessonTopic.trim(),
        summary: lessonSummary.trim(),
        homework: lessonHomework.trim(),
        justification: lessonJustification.trim() || undefined,
        teacherName: currentUser.name,
      });
      toast.success('Aula e justificativa lançadas no diário e nos portais.');
    }
    setLessonModalOpen(false);
  };

  // ==========================================================
  // SEÇÃO 5: DOCUMENTO DE FECHAMENTO, ASSINATURA & PDF
  // ==========================================================
  const classTeacherRecord = useMemo(() => {
    return (
      teachers.find((t) => t.id === selectedClass.teacherId) ||
      teachers.find((t) => t.name.trim().toLowerCase() === (selectedClass.teacherName || '').trim().toLowerCase())
    );
  }, [teachers, selectedClass]);

  const matchedTeacherColab = useMemo(() => {
    // Prioriza o colaborador da turma ou o próprio usuário logado se tiver assinatura cadastrada
    const byClassTeacher = colaboradores.find(
      (c) =>
        (classTeacherRecord?.id && c.teacherId === classTeacherRecord.id) ||
        (selectedClass.teacherName && c.name.trim().toLowerCase() === selectedClass.teacherName.trim().toLowerCase())
    );
    if (byClassTeacher?.signatureDataUrl) return byClassTeacher;

    const byCurrentUser = colaboradores.find(
      (c) =>
        (currentUser.colaboradorId && c.id === currentUser.colaboradorId) ||
        (currentUser.email && c.email && c.email.toLowerCase() === currentUser.email.toLowerCase()) ||
        c.name.trim().toLowerCase() === currentUser.name.trim().toLowerCase()
    );
    if (byCurrentUser?.signatureDataUrl) return byCurrentUser;

    return byClassTeacher || byCurrentUser;
  }, [colaboradores, classTeacherRecord, selectedClass.teacherName, currentUser]);

  const registeredSigRaw = matchedTeacherColab?.signatureDataUrl || '';
  const resolvedRegisteredSig = useResolvedMediaUrl(registeredSigRaw);

  const [signatureMode, setSignatureMode] = useState<'cadastro' | 'manuscrita'>(() =>
    registeredSigRaw ? 'cadastro' : 'manuscrita'
  );
  const [handwrittenSigUrl, setHandwrittenSigUrl] = useState<string>('');
  const [closingObservations, setClosingObservations] = useState<string>('');
  const [generatingPdf, setGeneratingPdf] = useState<boolean>(false);

  useEffect(() => {
    if (registeredSigRaw && !handwrittenSigUrl) {
      setSignatureMode('cadastro');
    } else if (!registeredSigRaw) {
      setSignatureMode('manuscrita');
    }
  }, [registeredSigRaw]);

  const classClosingDocs = useMemo(
    () =>
      (teacherDiaryClosings || [])
        .filter((d) => d.classId === selectedClass.id)
        .sort((a, b) => b.signedAt.localeCompare(a.signedAt)),
    [teacherDiaryClosings, selectedClass.id]
  );

  const summaryStats = useMemo(() => {
    let p = 0;
    let f = 0;
    let fj = 0;
    classAttendance.forEach((r) => {
      r.entries.forEach((e) => {
        if (e.status === 'P') p++;
        else if (e.status === 'F') f++;
        else if (e.status === 'FJ') fj++;
      });
    });
    const total = p + f + fj;
    const avgAttendancePct = total > 0 ? Math.round(((p + fj) / total) * 100) : 100;
    const uniqueModules = new Set(
      classGradesInPeriod.map((g) => (g.moduleName || 'Módulo Geral').trim().toLowerCase())
    );
    return {
      studentsCount: classStudents.length,
      avgAttendancePct,
      modulesCount: uniqueModules.size,
      gradesCount: classGradesInPeriod.length,
      occurrencesCount: classOccurrences.length,
      absencesCount: f,
      justifiedAbsencesCount: fj,
    };
  }, [classAttendance, classStudents.length, classGradesInPeriod, classOccurrences.length]);

  const activeSignatureDataUrl =
    signatureMode === 'cadastro' ? resolvedRegisteredSig || registeredSigRaw : handwrittenSigUrl;

  const handleGeneratePdfOnly = async (existingDoc?: TeacherDiaryClosingDocument) => {
    setGeneratingPdf(true);
    try {
      const targetStart = existingDoc ? existingDoc.startDate : periodInfo.startDate;
      const targetEnd = existingDoc ? existingDoc.endDate : periodInfo.endDate;
      const targetAtt = existingDoc
        ? attendance.filter((a) => a.classId === selectedClass.id && a.date >= targetStart && a.date <= targetEnd)
        : classAttendance;
      const targetLogs = existingDoc
        ? lessonLogs.filter((l) => l.classId === selectedClass.id && l.date >= targetStart && l.date <= targetEnd)
        : classLessonLogs;
      const targetOccs = existingDoc
        ? occurrences.filter((o) => o.classId === selectedClass.id && o.date >= targetStart && o.date <= targetEnd)
        : classOccurrences;
      const targetGrades = existingDoc
        ? classGradesAll.filter(
            (g) => !g.evaluationDate || (g.evaluationDate >= targetStart && g.evaluationDate <= targetEnd)
          )
        : classGradesInPeriod;

      await generateTeacherDiaryPdf(
        {
          schoolInfo,
          classItem: selectedClass,
          students: classStudents,
          attendanceRecords: targetAtt,
          gradeRecords: targetGrades,
          lessonLogs: targetLogs,
          occurrences: targetOccs,
          periodLabel: existingDoc ? existingDoc.periodLabel : periodInfo.label,
          startDate: targetStart,
          endDate: targetEnd,
          teacherName: existingDoc?.teacherName || selectedClass.teacherName || currentUser.name,
          summaryObservations: existingDoc ? existingDoc.summaryObservations : closingObservations,
          signatureDataUrl: existingDoc ? existingDoc.signatureDataUrl : activeSignatureDataUrl,
          signatureSource: existingDoc
            ? existingDoc.signatureSource
            : activeSignatureDataUrl
            ? signatureMode
            : undefined,
          signedBy: existingDoc?.signedBy || (activeSignatureDataUrl ? currentUser.name : undefined),
          signedAt: existingDoc?.signedAt,
          closingDoc: existingDoc,
        },
        { autoDownload: true }
      );
      toast.success('PDF do Diário do Professor gerado e baixado para impressão/arquivamento!');
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível gerar o PDF do diário.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleSignAndClosePeriod = async () => {
    const sigToUse = activeSignatureDataUrl;
    if (!sigToUse) {
      toast.error('Assine pelo mouse/dedo ou selecione a assinatura cadastrada do professor antes de fechar.');
      return;
    }

    setGeneratingPdf(true);
    try {
      const signedAt = new Date().toISOString();
      const signerName = matchedTeacherColab?.name || selectedClass.teacherName || currentUser.name;
      const pdfResult = await generateTeacherDiaryPdf(
        {
          schoolInfo,
          classItem: selectedClass,
          students: classStudents,
          attendanceRecords: classAttendance,
          gradeRecords: classGradesInPeriod,
          lessonLogs: classLessonLogs,
          occurrences: classOccurrences,
          periodLabel: periodInfo.label,
          startDate: periodInfo.startDate,
          endDate: periodInfo.endDate,
          teacherName: selectedClass.teacherName || signerName,
          summaryObservations: closingObservations,
          signatureDataUrl: sigToUse,
          signatureSource: signatureMode,
          signedBy: signerName,
          signedAt,
        },
        { autoDownload: true }
      );

      if (onSaveTeacherDiaryClosing) {
        onSaveTeacherDiaryClosing({
          classId: selectedClass.id,
          className: selectedClass.name,
          courseName: selectedClass.courseName,
          teacherId: selectedClass.teacherId,
          teacherName: selectedClass.teacherName || signerName,
          year: selectedYear,
          periodType: openAllHistory ? 'personalizado' : periodType,
          periodLabel: periodInfo.label,
          startDate: periodInfo.startDate,
          endDate: periodInfo.endDate,
          totalLessons: Math.max(classAttendance.length, classLessonLogs.length),
          summaryObservations: closingObservations.trim() || undefined,
          signatureDataUrl: sigToUse,
          signatureSource: signatureMode,
          signedAt,
          signedBy: signerName,
          verificationHash: pdfResult.sha256,
          statsSnapshot: summaryStats,
        });
      }

      toast.success(
        `Diário de ${periodInfo.label} assinado por ${signerName}, arquivado no sistema e baixado em PDF!`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao assinar e fechar documento do diário.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 text-xs animate-in fade-in">
      {/* Barra de Seleção de Período / Visão Aberta */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <CalendarRange className="w-4 h-4 text-indigo-600" />
              Diário Consolidado por Período &amp; Edição Retroativa
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Alterne entre visão Mensal, Bimestral, Trimestral, Semestral, Anual ou Período Livre para editar faltas, justificativas, módulos, notas e fechar o documento assinado.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOpenAllHistory((prev) => !prev)}
              className={`px-3 py-1.5 rounded-xl font-bold border transition whitespace-nowrap ${
                openAllHistory
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {openAllHistory ? '✓ Modo Aberto Total (Todo Histórico)' : 'Abrir Tudo (Sem Filtro de Data)'}
            </button>
          </div>
        </div>

        {/* Botões de Tipo de Período */}
        <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200">
          {(
            [
              { id: 'mensal', label: 'Mensal' },
              { id: 'bimestral', label: 'Bimestral' },
              { id: 'trimestral', label: 'Trimestral' },
              { id: 'semestral', label: 'Semestral' },
              { id: 'anual', label: 'Anual' },
              { id: 'personalizado', label: 'Datas Específicas' },
            ] as Array<{ id: DiaryPeriodType; label: string }>
          ).map((mode) => {
            const active = !openAllHistory && periodType === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  setOpenAllHistory(false);
                  setPeriodType(mode.id);
                }}
                className={`px-3.5 py-1.5 rounded-lg font-bold transition whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        {/* Controles específicos do período */}
        {!openAllHistory && (
          <div className="flex flex-wrap items-end gap-3 pt-1">
            {periodType !== 'personalizado' && (
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Ano Letivo</label>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="border border-slate-300 rounded-xl px-3 py-2 bg-white font-bold font-mono text-slate-800"
                >
                  {[currentYear - 2, currentYear - 1, currentYear, currentYear + 1].map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {periodType === 'mensal' && (
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Mês</label>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="border border-slate-300 rounded-xl px-3 py-2 bg-white font-bold text-slate-800"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={m} value={idx}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {periodType === 'bimestral' && (
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Bimestre</label>
                <select
                  value={selectedBimestre}
                  onChange={(e) => setSelectedBimestre(Number(e.target.value))}
                  className="border border-slate-300 rounded-xl px-3 py-2 bg-white font-bold text-slate-800"
                >
                  <option value={1}>1º Bimestre (Jan – Mar)</option>
                  <option value={2}>2º Bimestre (Abr – Jun)</option>
                  <option value={3}>3º Bimestre (Jul – Set)</option>
                  <option value={4}>4º Bimestre (Out – Dez)</option>
                </select>
              </div>
            )}

            {periodType === 'trimestral' && (
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Trimestre</label>
                <select
                  value={selectedTrimestre}
                  onChange={(e) => setSelectedTrimestre(Number(e.target.value))}
                  className="border border-slate-300 rounded-xl px-3 py-2 bg-white font-bold text-slate-800"
                >
                  <option value={1}>1º Trimestre (Jan – Abr)</option>
                  <option value={2}>2º Trimestre (Mai – Ago)</option>
                  <option value={3}>3º Trimestre (Set – Dez)</option>
                </select>
              </div>
            )}

            {periodType === 'semestral' && (
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Semestre</label>
                <select
                  value={selectedSemestre}
                  onChange={(e) => setSelectedSemestre(Number(e.target.value))}
                  className="border border-slate-300 rounded-xl px-3 py-2 bg-white font-bold text-slate-800"
                >
                  <option value={1}>1º Semestre (Jan – Jun)</option>
                  <option value={2}>2º Semestre (Jul – Dez)</option>
                </select>
              </div>
            )}

            {periodType === 'personalizado' && (
              <>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Data Inicial</label>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="border border-slate-300 rounded-xl px-3 py-2 bg-white font-bold font-mono text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Data Final</label>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="border border-slate-300 rounded-xl px-3 py-2 bg-white font-bold font-mono text-slate-800"
                  />
                </div>
              </>
            )}

            <div className="ml-auto bg-white border border-slate-200 rounded-xl px-3.5 py-2 flex items-center gap-3">
              <div>
                <span className="block text-[10px] uppercase font-bold text-slate-400">Período Ativo</span>
                <span className="font-bold text-slate-900">{periodInfo.label}</span>
              </div>
              <div className="h-6 w-px bg-slate-200" />
              <div className="font-mono tabular-nums text-[11px] text-slate-600">
                {periodInfo.displayRange}
              </div>
            </div>
          </div>
        )}

        {/* Resumo Numérico do Período */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Chamadas no Período</span>
            <span className="text-lg font-extrabold text-slate-900 font-mono tabular-nums">
              {classAttendance.length}
            </span>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Frequência Média</span>
            <span className="text-lg font-extrabold text-emerald-700 font-mono tabular-nums">
              {summaryStats.avgAttendancePct}%
            </span>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Faltas / Justificadas</span>
            <span className="text-lg font-extrabold text-rose-700 font-mono tabular-nums">
              {summaryStats.absencesCount}{' '}
              <span className="text-amber-600 text-xs">/ {summaryStats.justifiedAbsencesCount} FJ</span>
            </span>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Aulas &amp; Módulos</span>
            <span className="text-lg font-extrabold text-indigo-700 font-mono tabular-nums">
              {classLessonLogs.length} aulas • {summaryStats.modulesCount} mód.
            </span>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Ocorrências</span>
            <span className="text-lg font-extrabold text-slate-900 font-mono tabular-nums">
              {classOccurrences.length}
            </span>
          </div>
        </div>
      </div>

      {/* Sub-abas do Diário Consolidado */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {[
          { id: 'frequencia', label: 'Faltas & Justificativas por Data', icon: UserCheck },
          { id: 'modulos', label: `Módulos & Notas (${classGradesInPeriod.length})`, icon: Layers },
          { id: 'aulas', label: `Aulas & Justificativas (${classLessonLogs.length})`, icon: BookOpen },
          { id: 'ocorrencias', label: `Ocorrências (${classOccurrences.length})`, icon: AlertTriangle },
          { id: 'fechamento', label: 'Fechamento, Assinatura & PDF Oficial', icon: FileSignature },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubSection(tab.id as any)}
              className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
                active
                  ? tab.id === 'fechamento'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ABA 1: FREQUÊNCIA, FALTAS E JUSTIFICATIVAS POR DATA */}
      {subSection === 'frequencia' && (
        <div className="space-y-5">
          {/* Seletor rápido de data específica + Datas já lançadas */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h5 className="font-bold text-slate-900 text-sm">
                  Abrir ou Alterar Chamada de Data Específica
                </h5>
                <p className="text-[11px] text-slate-500">
                  Escolha qualquer data lançada abaixo ou informe uma data específica para alterar presenças, faltas (F/FJ) e justificativas individuais.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="font-semibold text-slate-600">Data Específica:</label>
                <input
                  type="date"
                  value={editingDate}
                  onChange={(e) => setEditingDate(e.target.value)}
                  className="border border-slate-300 rounded-xl px-3 py-1.5 font-bold font-mono bg-slate-50 text-slate-900"
                />
              </div>
            </div>

            {classAttendance.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-slate-500 font-semibold mr-1">
                  Datas com registro no período:
                </span>
                {classAttendance.map((rec) => {
                  const isSelected = rec.date === editingDate;
                  const fCount = rec.entries.filter((e) => e.status === 'F').length;
                  const fjCount = rec.entries.filter((e) => e.status === 'FJ').length;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setEditingDate(rec.date)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition ${
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50'
                      }`}
                    >
                      {formatDateBr(rec.date)}
                      {(fCount > 0 || fjCount > 0) && (
                        <span className={`ml-1.5 ${isSelected ? 'text-indigo-100' : 'text-rose-600'}`}>
                          ({fCount}F/{fjCount}FJ)
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Metadados e justificativa da aula nessa data */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Módulo Trabalhado na Data
                </label>
                <input
                  type="text"
                  list="period-module-options"
                  value={draftDateModule}
                  onChange={(e) => setDraftDateModule(e.target.value)}
                  placeholder="Ex: Módulo 2 - Planilhas"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white font-semibold"
                />
                <datalist id="period-module-options">
                  {moduleOptions.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Justificativa / Observação Geral da Aula ({formatDateBr(editingDate)})
                </label>
                <input
                  type="text"
                  value={draftLessonJustification}
                  onChange={(e) => setDraftLessonJustification(e.target.value)}
                  placeholder="Ex: Aula reposição, atividade avaliativa aplicada, justificativa de alteração ou observação da turma..."
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white"
                />
              </div>
            </div>

            {/* Grade editável da data selecionada */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto subtle-scrollbar">
                <table className="w-full text-left min-w-[700px]">
                  <thead className="bg-slate-900 text-white text-[11px] uppercase font-bold">
                    <tr>
                      <th className="p-3">Aluno</th>
                      <th className="p-3">Presença / Falta ({formatDateBr(editingDate)})</th>
                      <th className="p-3">Justificativa Individual / Atestado / Motivo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {classStudents.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="p-6 text-center text-slate-400">
                          Nenhum aluno matriculado nesta turma.
                        </td>
                      </tr>
                    ) : (
                      classStudents.map((st) => {
                        const entry = draftEntries[st.id];
                        const isSuspended = st.status === 'Suspenso';
                        const status = isSuspended
                          ? entry?.status === 'FJ'
                            ? 'FJ'
                            : 'F'
                          : entry?.status || 'P';
                        return (
                          <tr key={st.id} className={isSuspended ? 'bg-amber-50/40' : 'hover:bg-slate-50'}>
                            <td className="p-3">
                              <div className="font-bold text-slate-900">{st.name}</div>
                              <div className="text-[10px] text-slate-500">
                                {st.currentModule || 'Sem módulo definido'}
                                {isSuspended && (
                                  <span className="ml-1.5 text-amber-800 font-bold">• Suspenso (Financeiro)</span>
                                )}
                              </div>
                            </td>
                            <td className="p-3">
                              <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200">
                                <button
                                  type="button"
                                  disabled={isSuspended}
                                  onClick={() => handleUpdateStudentEntry(st.id, { status: 'P' })}
                                  className={`px-3 py-1 rounded-lg font-bold transition ${
                                    isSuspended
                                      ? 'opacity-40 cursor-not-allowed text-slate-400'
                                      : status === 'P'
                                      ? 'bg-emerald-600 text-white'
                                      : 'text-slate-600 hover:bg-slate-200'
                                  }`}
                                >
                                  P
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateStudentEntry(st.id, { status: 'F' })}
                                  className={`px-3 py-1 rounded-lg font-bold transition ${
                                    status === 'F'
                                      ? 'bg-rose-600 text-white'
                                      : 'text-slate-600 hover:bg-slate-200'
                                  }`}
                                >
                                  F
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateStudentEntry(st.id, { status: 'FJ' })}
                                  className={`px-3 py-1 rounded-lg font-bold transition ${
                                    status === 'FJ'
                                      ? 'bg-amber-500 text-white'
                                      : 'text-slate-600 hover:bg-slate-200'
                                  }`}
                                >
                                  FJ
                                </button>
                              </div>
                            </td>
                            <td className="p-3">
                              <input
                                type="text"
                                value={entry?.notes || ''}
                                onChange={(e) =>
                                  handleUpdateStudentEntry(st.id, { notes: e.target.value })
                                }
                                placeholder={
                                  status === 'P'
                                    ? 'Observação opcional na aula...'
                                    : 'Descreva a justificativa da falta (ex: atestado médico, motivo familiar)...'
                                }
                                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500">
                {activeDateAttendance
                  ? `Editando chamada existente de ${formatDateBr(editingDate)}.`
                  : `Nova chamada avulsa para ${formatDateBr(editingDate)}.`}
              </span>
              <button
                type="button"
                onClick={handleSaveEditedDateAttendance}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-xs transition"
              >
                <Save className="w-4 h-4" />
                <span>Salvar Alterações de {formatDateBr(editingDate)}</span>
              </button>
            </div>
          </div>

          {/* Consolidado de Frequência do Período por Aluno */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <h5 className="font-bold text-slate-900 text-sm">
              Consolidado de Frequência &amp; Justificativas no Período ({periodInfo.label})
            </h5>
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto subtle-scrollbar">
                <table className="w-full text-left min-w-[700px]">
                  <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-bold">
                    <tr>
                      <th className="p-3">Aluno</th>
                      <th className="p-3 text-center">P</th>
                      <th className="p-3 text-center">F</th>
                      <th className="p-3 text-center">FJ</th>
                      <th className="p-3 text-center">% Freq</th>
                      <th className="p-3">Faltas e Justificativas Registradas no Período</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {studentPeriodStats.map(({ student, p, f, fj, freqPct, justifications }) => (
                      <tr key={student.id} className="hover:bg-slate-50">
                        <td className="p-3 font-bold text-slate-900">{student.name}</td>
                        <td className="p-3 text-center font-mono tabular-nums font-bold text-emerald-700">{p}</td>
                        <td className="p-3 text-center font-mono tabular-nums font-bold text-rose-700">{f}</td>
                        <td className="p-3 text-center font-mono tabular-nums font-bold text-amber-700">{fj}</td>
                        <td className="p-3 text-center font-mono tabular-nums font-bold">
                          <span className={freqPct < 75 ? 'text-rose-700' : 'text-slate-900'}>{freqPct}%</span>
                        </td>
                        <td className="p-3">
                          {justifications.length === 0 ? (
                            <span className="text-slate-400">Sem faltas neste período</span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {justifications.map((j, idx) => (
                                <button
                                  key={`${j.date}-${idx}`}
                                  type="button"
                                  onClick={() => setEditingDate(j.date)}
                                  className={`px-2 py-0.5 rounded border text-[10px] font-medium text-left transition ${
                                    j.status === 'FJ'
                                      ? 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'
                                      : 'bg-rose-50 border-rose-200 text-rose-900 hover:bg-rose-100'
                                  }`}
                                  title="Clique para abrir esta data e editar"
                                >
                                  <strong className="font-mono">{formatDateBr(j.date)}</strong> ({j.status})
                                  {j.note ? `: ${j.note}` : ' — Editar justificativa'}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: MÓDULOS E NOTAS POR MÓDULO */}
      {subSection === 'modulos' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h5 className="font-bold text-slate-900 text-sm">
                Controle de Módulos e Notas por Aluno ({periodInfo.label})
              </h5>
              <p className="text-[11px] text-slate-500">
                Cada aluno pode possuir vários módulos avaliados independentemente. Todas as notas lançadas aparecem automaticamente no Portal do Aluno e da Família.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-800 rounded-xl font-bold font-mono text-[11px]">
                Média &ge; {effectiveGrading.config.passingAverage.toFixed(1)} • {effectiveGrading.config.assessments.length} aval.
              </span>
              <button
                type="button"
                onClick={() => setShowGradingConfigModal(true)}
                className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl font-bold flex items-center gap-1.5 shadow-2xs transition"
              >
                <Sliders className="w-3.5 h-3.5 text-indigo-600" />
                <span>Configurar Média & Avaliações</span>
              </button>
              <select
                value={selectedModuleFilter}
                onChange={(e) => setSelectedModuleFilter(e.target.value)}
                className="border border-slate-300 rounded-xl px-3 py-2 bg-slate-50 font-semibold text-slate-800"
              >
                <option value="todos">Todos os Módulos ({moduleOptions.length})</option>
                {moduleOptions.map((mod) => (
                  <option key={mod} value={mod}>
                    {mod}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => openNewGradeModal(classStudents[0]?.id)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-xs transition"
              >
                <Plus className="w-4 h-4" />
                <span>Lançar Nota de Módulo</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {classStudents.map((st) => {
              const studentMods = classGradesInPeriod.filter((g) => {
                if (g.studentId !== st.id) return false;
                if (selectedModuleFilter === 'todos') return true;
                return (
                  (g.moduleName || '').trim().toLowerCase() ===
                  selectedModuleFilter.trim().toLowerCase()
                );
              });

              const avgAll =
                studentMods.length > 0
                  ? (
                      studentMods.reduce((acc, item) => acc + item.finalAverage, 0) /
                      studentMods.length
                    ).toFixed(1)
                  : '-';

              return (
                <div key={st.id} className="border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900 text-sm">{st.name}</span>
                      <span className="ml-2 text-[11px] text-slate-500">
                        Curso: {st.individualCourseName || selectedClass.courseName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                        Média Geral Módulos: <strong className="text-indigo-700">{avgAll}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          openNewGradeModal(
                            st.id,
                            selectedModuleFilter !== 'todos' ? selectedModuleFilter : undefined
                          )
                        }
                        className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg font-bold text-[11px] flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Novo Módulo / Nota</span>
                      </button>
                    </div>
                  </div>

                  {studentMods.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">
                      Nenhuma nota de módulo registrada neste recorte para {st.name}.
                    </p>
                  ) : (
                    <div className="overflow-x-auto subtle-scrollbar border border-slate-100 rounded-lg">
                      <table className="w-full text-left min-w-[640px]">
                        <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase font-bold">
                          <tr>
                            <th className="p-2">Módulo</th>
                            <th className="p-2">Período / Data</th>
                            {effectiveGrading.config.assessments.map((av) => (
                              <th key={av.id} className="p-2 text-center whitespace-nowrap">
                                {av.shortName || av.name}{' '}
                                <span className="font-normal text-slate-400">
                                  ({effectiveGrading.config.calculationMode === 'simples'
                                    ? `/${av.maxScore}`
                                    : `${getAssessmentWeightSharePct(av, effectiveGrading.config)}%`})
                                </span>
                              </th>
                            ))}
                            <th className="p-2 text-center">Média</th>
                            <th className="p-2">Situação</th>
                            <th className="p-2">Parecer</th>
                            <th className="p-2 text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {studentMods.map((g) => {
                            const entries = getGradeAssessmentEntries(g, effectiveGrading.config);
                            return (
                              <tr key={g.id} className="hover:bg-slate-50">
                                <td className="p-2 font-bold text-indigo-900">
                                  {g.moduleName || 'Módulo Geral'}
                                </td>
                                <td className="p-2 text-[11px] text-slate-500 font-mono">
                                  {g.periodLabel || formatDateBr(g.evaluationDate)}
                                </td>
                                {effectiveGrading.config.assessments.map((av, idx) => {
                                  const matched =
                                    entries.find((e) => e.assessmentId === av.id) ||
                                    entries.find(
                                      (e) => e.name.trim().toLowerCase() === av.name.trim().toLowerCase()
                                    ) ||
                                    (!g.assessments?.length ? entries[idx] : undefined);
                                  return (
                                    <td key={av.id} className="p-2 text-center font-mono tabular-nums">
                                      {matched ? matched.score.toFixed(1) : '-'}
                                    </td>
                                  );
                                })}
                                <td className="p-2 text-center font-mono tabular-nums font-bold text-slate-900">
                                  {g.finalAverage.toFixed(1)}
                                </td>
                                <td className="p-2">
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
                              <td className="p-2 text-[11px] text-slate-600 max-w-[180px] truncate">
                                {g.teacherObservations || '-'}
                              </td>
                              <td className="p-2 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => openNewGradeModal(st.id, g.moduleName, g)}
                                  className="p-1 text-indigo-600 hover:bg-indigo-50 rounded mr-1"
                                  title="Editar nota"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                {onDeleteGrade && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteGrade(g.id);
                                      toast.success('Registro de nota removido.');
                                    }}
                                    className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                                    title="Excluir nota"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </td>
                            </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ABA 3: AULAS & JUSTIFICATIVAS DE AULA */}
      {subSection === 'aulas' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h5 className="font-bold text-slate-900 text-sm">
                Registros de Aulas &amp; Justificativas ({periodInfo.label})
              </h5>
              <p className="text-[11px] text-slate-500">
                Consulte, edite ou escreva novas justificativas e conteúdos para qualquer aula do período.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openLessonModal()}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-xs transition"
            >
              <Plus className="w-4 h-4" />
              <span>Registrar Aula / Justificativa</span>
            </button>
          </div>

          {classLessonLogs.length === 0 ? (
            <div className="p-8 text-center text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-xl">
              Nenhuma aula registrada no período selecionado. Clique em "Registrar Aula / Justificativa" ou ative "Abrir Tudo".
            </div>
          ) : (
            <div className="space-y-3">
              {classLessonLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 bg-slate-900 text-white rounded font-mono text-[10px] font-bold">
                          {formatDateBr(log.date)}
                        </span>
                        {log.moduleName && (
                          <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded font-bold text-[10px]">
                            {log.moduleName}
                          </span>
                        )}
                        <h6 className="font-bold text-slate-900 text-sm">{log.topic}</h6>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {onUpdateLessonLog && (
                        <button
                          type="button"
                          onClick={() => openLessonModal(log)}
                          className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-indigo-50 text-slate-700 rounded-lg font-semibold flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                      )}
                      {onDeleteLessonLog && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteLessonLog(log.id);
                            toast.success('Registro de aula excluído.');
                          }}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                          title="Excluir registro"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {log.summary && <p className="text-slate-700 leading-relaxed">{log.summary}</p>}

                  {log.justification && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-950">
                      <strong className="font-bold">Justificativa / Ocorrência da Aula:</strong>{' '}
                      {log.justification}
                    </div>
                  )}

                  {log.homework && (
                    <div className="p-2 bg-white border border-slate-200 rounded-lg text-slate-700">
                      <strong>Tarefa / Lição de Casa:</strong> {log.homework}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 4: OCORRÊNCIAS PEDAGÓGICAS */}
      {subSection === 'ocorrencias' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h5 className="font-bold text-slate-900 text-sm">
                Ocorrências Pedagógicas, Comportamentais e Disciplinares ({periodInfo.label})
              </h5>
              <p className="text-[11px] text-slate-500">
                Todas as ocorrências deste recorte serão incorporadas ao documento oficial de fechamento do diário.
              </p>
            </div>
            {onOpenNewOccurrenceModal && (
              <button
                type="button"
                onClick={() => onOpenNewOccurrenceModal(selectedClass.id)}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-xs transition"
              >
                <Plus className="w-4 h-4" />
                <span>Nova Ocorrência</span>
              </button>
            )}
          </div>

          {classOccurrences.length === 0 ? (
            <div className="p-8 text-center text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-xl">
              Nenhuma ocorrência registrada para esta turma no período selecionado.
            </div>
          ) : (
            <div className="space-y-2.5">
              {classOccurrences.map((occ) => (
                <div key={occ.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded font-bold text-[10px] uppercase bg-indigo-100 text-indigo-800">
                        {occ.category || 'Pedagógica'} • {occ.type}
                      </span>
                      <span className="font-bold text-slate-900">{occ.title}</span>
                    </div>
                    <span className="text-[11px] text-slate-500 font-mono">{formatDateBr(occ.date)}</span>
                  </div>
                  <p className="text-slate-700">{occ.description}</p>
                  <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                    <span>
                      Aluno: <strong className="text-slate-800">{occ.studentName}</strong>
                    </span>
                    <span>
                      Registrado por: <strong>{occ.registeredBy}</strong>
                      {occ.showInParentsPortalAndHistory !== false ? ' • Visível aos Pais/Aluno' : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 5: FECHAMENTO DO DIÁRIO, ASSINATURA DIGITAL E PDF */}
      {subSection === 'fechamento' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h5 className="font-bold text-slate-900 text-base flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-emerald-600" />
                  Documento Oficial de Fechamento &amp; Assinatura do Professor
                </h5>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Consolida todas as presenças, faltas, justificativas de alunos e aulas, módulos, notas e ocorrências do período{' '}
                  <strong className="text-slate-800">{periodInfo.label}</strong> em um único documento assinado e exportável em PDF.
                </p>
              </div>
              <button
                type="button"
                disabled={generatingPdf}
                onClick={() => handleGeneratePdfOnly()}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-xs transition disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                <span>{generatingPdf ? 'Gerando PDF...' : 'Gerar PDF (Prévia / Impressão)'}</span>
              </button>
            </div>

            {/* Parecer final do professor */}
            <div>
              <label className="block font-bold text-slate-800 mb-1.5">
                Parecer Pedagógico Final / Observações de Fechamento do Período
              </label>
              <textarea
                rows={3}
                value={closingObservations}
                onChange={(e) => setClosingObservations(e.target.value)}
                placeholder="Ex: Turma concluiu os módulos previstos com aproveitamento satisfatório. Encaminhamentos de recuperação e justificativas devidamente registrados no diário."
                className="w-full border border-slate-300 rounded-xl p-3 bg-slate-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Seleção da Assinatura do Professor */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h6 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                    <PenTool className="w-4 h-4 text-indigo-600" />
                    Assinatura do Professor Responsável
                  </h6>
                  <p className="text-[11px] text-slate-500">
                    Utilize a assinatura digital salva no cadastro do professor ou assine agora na tela com o dedo, caneta ou mouse.
                  </p>
                </div>

                <div className="inline-flex p-1 bg-white rounded-xl border border-slate-200">
                  <button
                    type="button"
                    disabled={!registeredSigRaw}
                    onClick={() => setSignatureMode('cadastro')}
                    className={`px-3 py-1.5 rounded-lg font-bold transition ${
                      !registeredSigRaw
                        ? 'opacity-40 cursor-not-allowed text-slate-400'
                        : signatureMode === 'cadastro'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Usar Assinatura do Cadastro
                  </button>
                  <button
                    type="button"
                    onClick={() => setSignatureMode('manuscrita')}
                    className={`px-3 py-1.5 rounded-lg font-bold transition ${
                      signatureMode === 'manuscrita'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Assinar com Dedo / Mouse
                  </button>
                </div>
              </div>

              {signatureMode === 'cadastro' ? (
                registeredSigRaw ? (
                  <div className="bg-white border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-56 h-20 border border-slate-200 rounded-lg bg-white flex items-center justify-center p-2">
                        <img
                          src={resolvedRegisteredSig || registeredSigRaw}
                          alt="Assinatura Cadastrada do Professor"
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="space-y-0.5">
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-xs">
                          <ShieldCheck className="w-4 h-4" />
                          Assinatura do cadastro vinculada
                        </span>
                        <p className="font-bold text-slate-900">
                          {matchedTeacherColab?.name || selectedClass.teacherName || currentUser.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Pronta para autenticação no PDF oficial de fechamento.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-900">
                    Este professor ainda não possui assinatura cadastrada na ficha de Colaboradores/RH. Use a opção "Assinar com Dedo / Mouse" ao lado.
                  </div>
                )
              ) : (
                <div className="space-y-2">
                  <DigitalSignaturePad
                    signeeName={matchedTeacherColab?.name || selectedClass.teacherName || currentUser.name}
                    initialDataUrl={handwrittenSigUrl || undefined}
                    confirmLabel="Validar Traço da Assinatura"
                    title="Assine com o dedo (tela touch) ou com o mouse"
                    onChange={(url) => setHandwrittenSigUrl(url || '')}
                    onConfirm={(url) => {
                      setHandwrittenSigUrl(url);
                      toast.success('Assinatura manuscrita validada! Clique abaixo em "Assinar, Arquivar & Baixar PDF".');
                    }}
                  />
                  {handwrittenSigUrl && (
                    <p className="text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Traço capturado e pronto para assinatura do documento.
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <div className="text-[11px] text-slate-500">
                  O fechamento salva uma cópia autenticada com código SHA-256 no histórico da turma e baixa o PDF completo.
                </div>
                <button
                  type="button"
                  disabled={generatingPdf || !activeSignatureDataUrl}
                  onClick={handleSignAndClosePeriod}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 text-white rounded-xl font-bold flex items-center gap-2 shadow-sm transition"
                >
                  <FileSignature className="w-4 h-4" />
                  <span>
                    {generatingPdf ? 'Processando Documento...' : 'Assinar, Arquivar & Baixar PDF Oficial'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Histórico de Documentos Assinados e Arquivados */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h5 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Award className="w-4 h-4 text-indigo-600" />
              Documentos de Fechamento Assinados &amp; Arquivados ({classClosingDocs.length})
            </h5>
            {classClosingDocs.length === 0 ? (
              <div className="p-6 text-center text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-xl">
                Nenhum documento de fechamento assinado para a turma {selectedClass.name} ainda.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {classClosingDocs.map((docItem) => (
                  <div
                    key={docItem.id}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 text-sm">{docItem.periodLabel}</span>
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px]">
                          Assinado ({docItem.signatureSource === 'cadastro' ? 'Cadastro' : 'Manuscrita'})
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 font-mono">
                        Intervalo: {formatDateBr(docItem.startDate)} a {formatDateBr(docItem.endDate)}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        Assinado por <strong>{docItem.signedBy}</strong> em{' '}
                        {new Date(docItem.signedAt).toLocaleString('pt-BR')}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono truncate">
                        Hash: {docItem.verificationHash}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => handleGeneratePdfOnly(docItem)}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center gap-1.5"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>Baixar PDF Arquivado</span>
                      </button>
                      {onDeleteTeacherDiaryClosing && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTeacherDiaryClosing(docItem.id);
                            toast.success('Registro de fechamento removido do histórico.');
                          }}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                          title="Excluir registro"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: LANÇAR / EDITAR NOTA DE MÓDULO (só fecha no X ou Salvar/Cancelar) */}
      {gradeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-base text-slate-900">
                {editingGradeId ? 'Editar Nota de Módulo' : 'Lançar Nota por Módulo'}
              </h3>
              <button
                type="button"
                onClick={() => setGradeModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitModuleGrade} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Aluno *</label>
                <select
                  value={gradeStudentId}
                  disabled={Boolean(editingGradeId)}
                  onChange={(e) => setGradeStudentId(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 bg-white font-bold"
                >
                  {classStudents.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Módulo *</label>
                  <input
                    type="text"
                    required
                    list="modal-module-options"
                    value={gradeModuleInput}
                    onChange={(e) => setGradeModuleInput(e.target.value)}
                    placeholder="Ex: Módulo 2: Excel"
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-semibold"
                  />
                  <datalist id="modal-module-options">
                    {moduleOptions.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Data da Avaliação</label>
                  <input
                    type="date"
                    value={gradeEvalDate}
                    onChange={(e) => setGradeEvalDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">
                    Avaliações ({effectiveGrading.config.assessments.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowGradingConfigModal(true)}
                    className="text-[11px] font-bold text-indigo-600 hover:underline flex items-center gap-1"
                  >
                    <Sliders className="w-3 h-3" />
                    <span>Editar nomes / quantidade</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {effectiveGrading.config.assessments.map((av) => (
                    <div key={av.id}>
                      <label className="block font-semibold text-slate-700 mb-1 truncate" title={av.name}>
                        {av.name}{' '}
                        <span className="text-[10px] text-slate-500 font-normal">
                          ({effectiveGrading.config.calculationMode === 'simples'
                            ? `0–${av.maxScore}`
                            : `${getAssessmentWeightSharePct(av, effectiveGrading.config)}%`})
                        </span>
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max={av.maxScore || 10}
                        value={gradeScoresMap[av.id] ?? 0}
                        onChange={(e) =>
                          setGradeScoresMap((prev) => ({
                            ...prev,
                            [av.id]: Number(e.target.value),
                          }))
                        }
                        className="w-full border border-slate-300 rounded-xl p-2.5 font-mono font-bold"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {(() => {
                const live = computeFinalAverageFromScores(
                  effectiveGrading.config.assessments.map((av) => ({
                    assessmentId: av.id,
                    score: Number(gradeScoresMap[av.id]) || 0,
                    weight: av.weight,
                    maxScore: av.maxScore,
                  })),
                  effectiveGrading.config
                );
                return (
                  <div className="p-2.5 bg-indigo-50 border border-indigo-100 rounded-xl flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-indigo-900">
                      {effectiveGrading.config.calculationMode === 'simples'
                        ? 'Média Simples Calculada'
                        : 'Média Ponderada Calculada'}{' '}
                      (Aprovação &ge; {effectiveGrading.config.passingAverage.toFixed(1)}):
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-extrabold text-sm text-indigo-700">
                        {live.average.toFixed(1)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          live.status === 'Aprovado'
                            ? 'bg-emerald-100 text-emerald-800'
                            : live.status === 'Recuperação'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {live.status}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Parecer Pedagógico</label>
                <textarea
                  rows={2}
                  value={gradeObs}
                  onChange={(e) => setGradeObs(e.target.value)}
                  placeholder="Observações do módulo visíveis no boletim..."
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGradeModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-xs flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>Salvar Nota</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REGISTRAR / EDITAR AULA & JUSTIFICATIVA (só fecha no X ou Salvar/Cancelar) */}
      {lessonModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-base text-slate-900">
                {editingLessonId ? 'Editar Registro & Justificativa da Aula' : 'Registrar Aula & Justificativa'}
              </h3>
              <button
                type="button"
                onClick={() => setLessonModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLessonModal} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Data da Aula *</label>
                  <input
                    type="date"
                    required
                    value={lessonDate}
                    onChange={(e) => setLessonDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Módulo</label>
                  <input
                    type="text"
                    list="lesson-module-options"
                    value={lessonModule}
                    onChange={(e) => setLessonModule(e.target.value)}
                    placeholder="Ex: Módulo 2"
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-semibold"
                  />
                  <datalist id="lesson-module-options">
                    {moduleOptions.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tópico / Conteúdo Principal *</label>
                <input
                  type="text"
                  required
                  value={lessonTopic}
                  onChange={(e) => setLessonTopic(e.target.value)}
                  placeholder="Ex: Funções Condicionais SE e PROCV"
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-semibold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Resumo das Atividades</label>
                <textarea
                  rows={2}
                  value={lessonSummary}
                  onChange={(e) => setLessonSummary(e.target.value)}
                  placeholder="Detalhe o conteúdo aplicado..."
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Justificativa da Aula / Ocorrência / Alteração
                </label>
                <textarea
                  rows={2}
                  value={lessonJustification}
                  onChange={(e) => setLessonJustification(e.target.value)}
                  placeholder="Ex: Reposição do feriado, ajuste de ritmo do módulo, justificativa pedagógica..."
                  className="w-full border border-slate-300 rounded-xl p-2.5 bg-amber-50/40"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Lição de Casa / Tarefa</label>
                <input
                  type="text"
                  value={lessonHomework}
                  onChange={(e) => setLessonHomework(e.target.value)}
                  placeholder="Opcional..."
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLessonModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>Salvar Aula</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <GradingConfigModal
        isOpen={showGradingConfigModal}
        onClose={() => setShowGradingConfigModal(false)}
        schoolInfo={schoolInfo}
        classItem={selectedClass}
        onSaveSchoolConfig={(cfg) => onUpdateSchoolInfo?.({ gradingConfig: cfg })}
        onSaveClassConfig={(clsId, cfg) => onUpdateClass?.(clsId, { gradingConfig: cfg })}
      />
    </div>
  );
};
