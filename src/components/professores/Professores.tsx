import React, { useEffect, useState } from 'react';
import {
  Home,
  Users,
  BookOpen,
  CheckCircle,
  XCircle,
  AlertCircle,
  Save,
  PlusCircle,
  Calendar,
  FileCheck,
  FileText,
  Clock,
  Send,
  Trash2,
  ExternalLink,
  MessageSquare,
  Award,
  Layers,
  Search,
  Download,
  Eye,
  FolderPlus,
  CheckSquare,
  Square,
  Sparkles,
  HelpCircle,
  AlertTriangle,
  Info,
  Upload,
  Paperclip,
  Loader2,
  LayoutGrid,
  List,
} from 'lucide-react';
import { toast } from 'sonner';
import { googleAppsScriptService } from '../../services/googleAppsScriptService';
import { attachPatchTargetToQueuedMedia, downloadFileSmart } from '../../services/offlineStorage';
import { formatShortScheduleDays } from '../../utils/classSorting';
import {
  FileSignature,
  CalendarRange,
  Sliders,
} from 'lucide-react';
import {
  Student,
  ClassItem,
  AttendanceRecord,
  GradeRecord,
  LessonLog,
  Teacher,
  UserProfile,
  PedagogicalOccurrence,
  CourseSubject,
  CourseAssignment,
  StudentSubmission,
  Course,
  PontoRecord,
  StudyMaterial,
  Colaborador,
  SchoolInfo,
  TeacherDiaryClosingDocument,
  SchoolAnnouncement,
} from '../../types';
import { TeacherDiaryPeriodView } from './TeacherDiaryPeriodView';
import { GradingConfigModal } from '../shared/GradingConfigModal';
import {
  buildGradePayloadFromScoreMap,
  computeFinalAverageFromScores,
  extractInitialScoreMap,
  getAssessmentWeightSharePct,
  getGradeAssessmentEntries,
  resolveEffectiveGradingConfig,
} from '../../utils/gradingConfig';
import { EMPTY_SCHOOL_INFO, useSchoolStore } from '../../services/store';
import { PedagogicalAlertsTab } from './PedagogicalAlertsTab';
import { PedagogicalDocsTab } from './PedagogicalDocsTab';
import { computePedagogicalCompliance } from '../../utils/pedagogicalComplianceEngine';

interface Props {
  classes: ClassItem[];
  students: Student[];
  teachers: Teacher[];
  colaboradores?: Colaborador[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  lessonLogs: LessonLog[];
  occurrences: PedagogicalOccurrence[];
  currentUser: UserProfile;
  subjects?: CourseSubject[];
  assignments?: CourseAssignment[];
  submissions?: StudentSubmission[];
  studyMaterials?: StudyMaterial[];
  courses?: Course[];
  pontos?: PontoRecord[];
  schoolInfo?: SchoolInfo;
  teacherDiaryClosings?: TeacherDiaryClosingDocument[];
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
  onAddOccurrence: (occ: Omit<PedagogicalOccurrence, 'id'>) => void;
  onDeleteOccurrence?: (id: string) => void;
  onOpenStudentDetails: (student: Student) => void;
  onAddSubject?: (subj: Omit<CourseSubject, 'id'>) => void;
  onDeleteSubject?: (id: string) => void;
  onAddAssignment?: (asg: Omit<CourseAssignment, 'id' | 'createdAt'>) => CourseAssignment | void;
  onDeleteAssignment?: (id: string) => void;
  onAddStudyMaterial?: (mat: Omit<StudyMaterial, 'id' | 'uploadDate'>) => StudyMaterial | void;
  onDeleteStudyMaterial?: (id: string) => void;
  onGradeSubmission?: (submissionId: string, score: number, feedback: string, evalBy: string) => void;
  onUpdateStudent?: (id: string, updates: Partial<Student>) => void;
  onUpdateClass?: (id: string, updates: Partial<ClassItem>) => void;
  onUpdateSchoolInfo?: (info: Partial<SchoolInfo>) => void;
  onIniciarPontoTurma?: (
    colabId: string,
    colabNome: string,
    classId: string,
    className: string,
    startTime: string,
    expectedEndTime: string
  ) => void;
  onFinalizarPontoTurma?: (pontoId: string, realEndTime: string) => void;
  initialTab?: number;
  tabSyncNonce?: number;
  announcements?: SchoolAnnouncement[];
}

export const Professores: React.FC<Props> = ({
  classes,
  students,
  teachers,
  colaboradores = [],
  attendance,
  grades,
  lessonLogs,
  occurrences,
  currentUser,
  subjects = [],
  assignments = [],
  submissions = [],
  studyMaterials = [],
  courses = [],
  pontos = [],
  schoolInfo = EMPTY_SCHOOL_INFO,
  teacherDiaryClosings = [],
  announcements = [],
  onSaveAttendance,
  onSaveGrade,
  onDeleteGrade,
  onAddLessonLog,
  onUpdateLessonLog,
  onDeleteLessonLog,
  onSaveTeacherDiaryClosing,
  onDeleteTeacherDiaryClosing,
  onAddOccurrence,
  onDeleteOccurrence,
  onOpenStudentDetails,
  onAddSubject,
  onDeleteSubject,
  onAddAssignment,
  onDeleteAssignment,
  onAddStudyMaterial,
  onDeleteStudyMaterial,
  onGradeSubmission,
  onUpdateStudent,
  onUpdateClass,
  onUpdateSchoolInfo,
  onIniciarPontoTurma,
  onFinalizarPontoTurma,
  initialTab = 1,
  tabSyncNonce = 0,
}) => {
  const normalizedUserEmail = (currentUser.email || '').trim().toLowerCase();
  const normalizedUserName = (currentUser.name || '').trim().toLowerCase();

  const resolvedTeacher = React.useMemo(() => {
    if (currentUser.teacherId) {
      const byId = teachers.find((t) => t.id === currentUser.teacherId);
      if (byId) return byId;
    }
    if (normalizedUserEmail) {
      const byEmail = teachers.find((t) => (t.email || '').trim().toLowerCase() === normalizedUserEmail);
      if (byEmail) return byEmail;
    }
    if (normalizedUserName) {
      const byName = teachers.find((t) => (t.name || '').trim().toLowerCase() === normalizedUserName);
      if (byName) return byName;
    }
    return undefined;
  }, [teachers, currentUser.teacherId, normalizedUserEmail, normalizedUserName]);

  const resolvedColab = React.useMemo(() => {
    if (currentUser.colaboradorId) {
      const byId = colaboradores.find((c) => c.id === currentUser.colaboradorId);
      if (byId) return byId;
    }
    if (resolvedTeacher?.id) {
      const byTeacher = colaboradores.find((c) => c.teacherId === resolvedTeacher.id);
      if (byTeacher) return byTeacher;
    }
    if (normalizedUserEmail) {
      const byEmail = colaboradores.find((c) => (c.email || '').trim().toLowerCase() === normalizedUserEmail);
      if (byEmail) return byEmail;
    }
    if (normalizedUserName) {
      const byName = colaboradores.find((c) => (c.name || '').trim().toLowerCase() === normalizedUserName);
      if (byName) return byName;
    }
    return undefined;
  }, [colaboradores, currentUser.colaboradorId, resolvedTeacher?.id, normalizedUserEmail, normalizedUserName]);

  const isProfessorRole = currentUser.role === 'professor';
  const [showAllClasses, setShowAllClasses] = useState(false);

  const teacherAssignedClasses = React.useMemo(() => {
    if (!isProfessorRole) return classes;
    return classes.filter((c) => {
      if (resolvedTeacher && c.teacherId === resolvedTeacher.id) return true;
      if (currentUser.teacherId && c.teacherId === currentUser.teacherId) return true;
      if (normalizedUserName && (c.teacherName || '').trim().toLowerCase() === normalizedUserName) return true;
      return false;
    });
  }, [classes, isProfessorRole, resolvedTeacher, currentUser.teacherId, normalizedUserName]);

  const visibleClasses = isProfessorRole && !showAllClasses ? teacherAssignedClasses : classes;

  const schoolStore = useSchoolStore();
  const [ppiSuggestedStudentId, setPpiSuggestedStudentId] = useState<string | undefined>(undefined);

  const scopedClassIdsForCompliance = React.useMemo(
    () => (isProfessorRole && !showAllClasses ? teacherAssignedClasses.map((c) => c.id) : undefined),
    [isProfessorRole, showAllClasses, teacherAssignedClasses]
  );

  const pedagogicalComplianceSummary = React.useMemo(() => {
    const allowedSet = scopedClassIdsForCompliance ? new Set(scopedClassIdsForCompliance) : null;
    const scopedClasses = allowedSet ? classes.filter((c) => allowedSet.has(c.id)) : classes;
    const scopedStudents = allowedSet
      ? students.filter(
          (s) =>
            allowedSet.has(s.classId) ||
            scopedClasses.some((c) => (c.enrolledStudentIds || []).includes(s.id))
        )
      : students;
    return computePedagogicalCompliance({
      schoolInfo,
      classes: scopedClasses,
      students: scopedStudents,
      teachers,
      colaboradores,
      events: schoolStore.events,
      attendance,
      lessonLogs,
      grades,
      assignments,
      submissions,
      occurrences,
      ppiDocuments: schoolStore.pedagogicalPpis || [],
      lessonPlans: schoolStore.pedagogicalLessonPlans || [],
      alertAcks: schoolStore.pedagogicalAlertAcks || [],
    }).summary;
  }, [
    scopedClassIdsForCompliance,
    schoolInfo,
    classes,
    students,
    teachers,
    colaboradores,
    schoolStore.events,
    attendance,
    lessonLogs,
    grades,
    assignments,
    submissions,
    occurrences,
    schoolStore.pedagogicalPpis,
    schoolStore.pedagogicalLessonPlans,
    schoolStore.pedagogicalAlertAcks,
  ]);

  // Tabs: 0: Dashboard, 1: Turmas & Diário, 2: Exercícios & Tarefas, 3: Central de Correções, 4: Meus Alunos, 5: Ocorrências, 6: Pendências & Alertas, 7: PPI & Planos
  const [activeTab, setActiveTab] = useState<number>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, tabSyncNonce]);
  const [selectedClassId, setSelectedClassId] = useState<string>(visibleClasses[0]?.id || classes[0]?.id || '');
  const [diarySubTab, setDiarySubTab] = useState<
    'chamada' | 'notas' | 'aulas' | 'materias' | 'periodos' | 'fechamento'
  >('chamada');

  // Course & Module Editable Maps per Student
  const [studentCourseMap, setStudentCourseMap] = useState<Record<string, string>>({});
  const [studentModuleMap, setStudentModuleMap] = useState<Record<string, string>>({});

  // Searchable Autocomplete Options for Courses and Modules
  const availableCourseOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    const addUnique = (val?: string) => {
      const clean = String(val || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    courses.forEach((c) => addUnique(c.name));
    classes.forEach((c) => addUnique(c.courseName));
    subjects.forEach((s) => addUnique(s.courseName));
    students.forEach((s) => addUnique(s.individualCourseName || s.courseName));
    if (map.size === 0) {
      ['Informática Básica', 'Programação Python', 'Excel Avançado', 'Power BI & Analytics', 'Design Gráfico'].forEach(addUnique);
    }
    return Array.from(map.values());
  }, [courses, classes, subjects, students]);

  const availableModuleOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    const addUnique = (val?: string) => {
      const clean = String(val || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    courses.forEach((c) => {
      (c.modules || []).forEach(addUnique);
    });
    subjects.forEach((s) => addUnique(s.name));
    students.forEach((s) => addUnique(s.currentModule));
    if (map.size === 0) {
      [
        'Módulo 1: Fundamentos & Prática',
        'Módulo 2: Excel do Básico ao Avançado',
        'Módulo 3: PowerPoint & Apresentações',
      ].forEach(addUnique);
    }
    return Array.from(map.values());
  }, [courses, subjects, students]);

  const handleUpdateStudentCourse = (studentId: string, courseName: string) => {
    setStudentCourseMap((prev) => ({ ...prev, [studentId]: courseName }));
    const st = students.find((s) => s.id === studentId);
    if (st) st.individualCourseName = courseName;
    if (onUpdateStudent) onUpdateStudent(studentId, { individualCourseName: courseName });
  };

  const handleUpdateStudentModule = (studentId: string, moduleName: string) => {
    setStudentModuleMap((prev) => ({ ...prev, [studentId]: moduleName }));
    const st = students.find((s) => s.id === studentId);
    if (st) st.currentModule = moduleName;
    if (onUpdateStudent) onUpdateStudent(studentId, { currentModule: moduleName });
  };

  // Selected Class & Enrolled Students
  const selectedClass =
    visibleClasses.find((c) => c.id === selectedClassId) || visibleClasses[0] || undefined;
  const classStudents = selectedClass
    ? students.filter((s) => selectedClass.enrolledStudentIds.includes(s.id))
    : [];

  const [showGradingConfigModal, setShowGradingConfigModal] = useState(false);
  const effectiveGrading = React.useMemo(
    () => resolveEffectiveGradingConfig(schoolInfo, selectedClass),
    [schoolInfo, selectedClass]
  );

  // Tab 4: Meus Alunos (Class Filter + Search + Cards/Lista View)
  const [myStudentsClassFilter, setMyStudentsClassFilter] = useState<string>('todas');
  const [myStudentsSearch, setMyStudentsSearch] = useState<string>('');
  const [myStudentsViewMode, setMyStudentsViewMode] = useState<'cards' | 'lista'>('cards');

  const filteredMyStudents = React.useMemo(() => {
    const query = myStudentsSearch.trim().toLowerCase();
    let list = students;
    if (myStudentsClassFilter !== 'todas') {
      const targetCls = visibleClasses.find((c) => c.id === myStudentsClassFilter);
      list = students.filter(
        (s) =>
          s.classId === myStudentsClassFilter ||
          Boolean(targetCls?.enrolledStudentIds.includes(s.id))
      );
    } else {
      const enrolledSet = new Set<string>();
      visibleClasses.forEach((c) => c.enrolledStudentIds.forEach((id) => enrolledSet.add(id)));
      if (isProfessorRole && !showAllClasses) {
        list = students.filter(
          (s) => enrolledSet.has(s.id) || visibleClasses.some((c) => c.id === s.classId)
        );
      } else if (enrolledSet.size > 0) {
        list = students.filter(
          (s) => enrolledSet.has(s.id) || visibleClasses.some((c) => c.id === s.classId)
        );
      }
    }

    if (!query) return list;
    const queryDigits = myStudentsSearch.replace(/\D/g, '');
    return list.filter(
      (s) =>
        (s.name || '').toLowerCase().includes(query) ||
        (s.cpf || '').toLowerCase().includes(query) ||
        (queryDigits.length > 0 && (s.cpf || '').replace(/\D/g, '').includes(queryDigits)) ||
        (s.phone || '').includes(myStudentsSearch.trim()) ||
        (queryDigits.length > 0 && (s.phone || '').replace(/\D/g, '').includes(queryDigits)) ||
        (s.individualCourseName || s.courseName || '').toLowerCase().includes(query) ||
        (s.className || '').toLowerCase().includes(query)
    );
  }, [students, visibleClasses, isProfessorRole, showAllClasses, myStudentsClassFilter, myStudentsSearch]);

  // Filtered Subjects for the class course
  const classSubjects = subjects.filter(
    (s) => s.courseId === selectedClass?.courseId || s.courseName === selectedClass?.courseName
  );

  // Attendance state
  const [attendanceDate, setAttendanceDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const currentAttendanceRecord = attendance.find(
    (a) => a.classId === selectedClass?.id && a.date === attendanceDate
  );
  const [localAttendanceMap, setLocalAttendanceMap] = useState<Record<string, 'P' | 'F' | 'FJ'>>({});
  const [localAttendanceNotesMap, setLocalAttendanceNotesMap] = useState<Record<string, string>>({});
  const [localLessonJustification, setLocalLessonJustification] = useState<string>('');

  React.useEffect(() => {
    const map: Record<string, 'P' | 'F' | 'FJ'> = {};
    const notesMap: Record<string, string> = {};
    classStudents.forEach((st) => {
      const existing = currentAttendanceRecord?.entries.find((e) => e.studentId === st.id);
      if (st.status === 'Suspenso') {
        map[st.id] = existing && existing.status !== 'P' ? existing.status : 'F';
      } else {
        map[st.id] = existing ? existing.status : 'P';
      }
      notesMap[st.id] = existing?.notes || '';
    });
    setLocalAttendanceMap(map);
    setLocalAttendanceNotesMap(notesMap);
    setLocalLessonJustification(currentAttendanceRecord?.lessonJustification || '');
  }, [selectedClassId, attendanceDate, currentAttendanceRecord]);

  const handleSetStatus = (studentId: string, status: 'P' | 'F' | 'FJ') => {
    const targetStudent = classStudents.find((s) => s.id === studentId);
    if (targetStudent?.status === 'Suspenso' && status === 'P') {
      toast.warning(
        `${targetStudent.name} está SUSPENSO das aulas por falta de pagamento até o acerto financeiro.`
      );
      return;
    }
    setLocalAttendanceMap((prev) => ({ ...prev, [studentId]: status }));
  };

  const handleSaveAttendance = () => {
    if (!selectedClass) return;
    const entries = classStudents.map((st) => ({
      studentId: st.id,
      studentName: st.name,
      status:
        st.status === 'Suspenso' && (localAttendanceMap[st.id] || 'F') === 'P'
          ? 'F'
          : localAttendanceMap[st.id] || (st.status === 'Suspenso' ? 'F' : 'P'),
      notes: localAttendanceNotesMap[st.id]?.trim() || undefined,
    }));

    onSaveAttendance({
      classId: selectedClass.id,
      date: attendanceDate,
      lessonJustification: localLessonJustification.trim() || undefined,
      entries,
    });
    toast.success('Lista de presença e justificativas salvas!');
  };

  // Student Individual Course & Module Grade State
  const [editingGradeStudentId, setEditingGradeStudentId] = useState<string | null>(null);
  const [gradeCourseName, setGradeCourseName] = useState<string>('');
  const [gradeModuleName, setGradeModuleName] = useState<string>('');
  const [gradeScoresMap, setGradeScoresMap] = useState<Record<string, number>>({});
  const [gradeObs, setGradeObs] = useState<string>('');

  const handleStartEditGrade = (st: Student) => {
    const existing = grades.find(
      (g) => g.classId === selectedClass?.id && g.studentId === st.id
    );

    // Calculate average score of graded exercises for this student
    const studentGradesList = submissions.filter(
      (s) => s.studentId === st.id && s.status === 'Corrigido' && s.score !== undefined
    );
    const avgActivitiesScore =
      studentGradesList.length > 0
        ? Math.round((studentGradesList.reduce((acc, c) => acc + (c.score || 0), 0) / studentGradesList.length) * 10) / 10
        : 8.0;

    setEditingGradeStudentId(st.id);
    setGradeCourseName(st.individualCourseName || selectedClass?.courseName || 'Informática Básica');
    setGradeModuleName(existing?.moduleName || st.currentModule || 'Módulo 1: Fundamentos & Prática');
    setGradeScoresMap(extractInitialScoreMap(existing, effectiveGrading.config, avgActivitiesScore));
    setGradeObs(existing?.teacherObservations || '');
  };

  const handleSaveGradeForm = (e: React.FormEvent, st: Student) => {
    e.preventDefault();
    if (!selectedClass) return;

    const payload = buildGradePayloadFromScoreMap(gradeScoresMap, effectiveGrading.config);
    onSaveGrade({
      classId: selectedClass.id,
      studentId: st.id,
      studentName: st.name,
      courseName: gradeCourseName,
      moduleName: gradeModuleName,
      assessments: payload.assessments,
      exam1: payload.exam1,
      exam2: payload.exam2,
      activities: payload.activities,
      teacherObservations: gradeObs,
    });

    setEditingGradeStudentId(null);
    toast.success(`Notas de ${st.name} salvas e calculadas com sucesso!`);
  };

  // Lesson Log & Syllabus Checklist State
  const [logDate, setLogDate] = useState(new Date().toISOString().split('T')[0]);
  const [logModule, setLogModule] = useState('');
  const [logTopic, setLogTopic] = useState('');
  const [logSummary, setLogSummary] = useState('');
  const [logHomework, setLogHomework] = useState('');
  const [logJustification, setLogJustification] = useState('');
  const [showAddLogModal, setShowAddLogModal] = useState(false);

  // Interactive Syllabus Checklist (Plano de Aula)
  const [completedSyllabusUnits, setCompletedSyllabusUnits] = useState<Record<string, boolean>>({
    'unit-1': true,
    'unit-2': true,
    'unit-3': false,
    'unit-4': false,
    'unit-5': false,
  });

  const toggleSyllabusUnit = (unitId: string) => {
    setCompletedSyllabusUnits((prev) => ({ ...prev, [unitId]: !prev[unitId] }));
  };

  const handleSaveLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass || !logTopic.trim()) return;

    onAddLessonLog({
      classId: selectedClass.id,
      date: logDate,
      moduleName: logModule.trim() || undefined,
      topic: logTopic,
      summary: logSummary,
      homework: logHomework,
      justification: logJustification.trim() || undefined,
      teacherName: currentUser.name,
    });

    setLogModule('');
    setLogTopic('');
    setLogSummary('');
    setLogHomework('');
    setLogJustification('');
    setShowAddLogModal(false);
    toast.success('Aula e justificativa registradas no diário!');
  };

  const classLogs = selectedClass
    ? lessonLogs.filter((l) => l.classId === selectedClass.id)
    : [];

  // Subject Modal State
  const [showAddSubjectModal, setShowAddSubjectModal] = useState(false);
  const [subjectName, setSubjectName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [subjectWorkload, setSubjectWorkload] = useState(40);
  const [subjectDesc, setSubjectDesc] = useState('');

  const handleSaveSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass || !subjectName.trim()) return;

    if (onAddSubject) {
      onAddSubject({
        courseId: selectedClass.courseId,
        courseName: selectedClass.courseName,
        name: subjectName,
        code: subjectCode || 'MOD-' + Math.floor(Math.random() * 900 + 100),
        workloadHours: Number(subjectWorkload) || 40,
        description: subjectDesc,
        order: classSubjects.length + 1,
      });
    }

    setSubjectName('');
    setSubjectCode('');
    setSubjectDesc('');
    setShowAddSubjectModal(false);
  };

  // Assignment (Exercise) Creation State
  const [showAddAssignmentModal, setShowAddAssignmentModal] = useState(false);
  const [asgClassId, setAsgClassId] = useState(selectedClassId);
  const [asgSubjectId, setAsgSubjectId] = useState(classSubjects[0]?.id || '');
  const [asgTitle, setAsgTitle] = useState('');
  const [asgDesc, setAsgDesc] = useState('');
  const [asgDueDate, setAsgDueDate] = useState(
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [asgMaxScore, setAsgMaxScore] = useState(10);
  const [asgAttachmentName, setAsgAttachmentName] = useState('');
  const [asgAttachmentUrl, setAsgAttachmentUrl] = useState('');
  const [asgDownloadUrl, setAsgDownloadUrl] = useState('');
  const [asgDriveFileId, setAsgDriveFileId] = useState('');
  const [asgAllowUpload, setAsgAllowUpload] = useState(true);
  const [asgUploading, setAsgUploading] = useState(false);
  const exerciseFileInputRef = React.useRef<HTMLInputElement>(null);

  // Study Material (Apostilas) Creation State
  const [showAddMaterialModal, setShowAddMaterialModal] = useState(false);
  const [matClassId, setMatClassId] = useState(selectedClassId);
  const [matTitle, setMatTitle] = useState('');
  const [matDesc, setMatDesc] = useState('');
  const [matFileType, setMatFileType] = useState<StudyMaterial['fileType']>('PDF');
  const [matFileName, setMatFileName] = useState('');
  const [matFileUrl, setMatFileUrl] = useState('');
  const [matDownloadUrl, setMatDownloadUrl] = useState('');
  const [matDriveFileId, setMatDriveFileId] = useState('');
  const [matUploading, setMatUploading] = useState(false);
  const materialFileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileUploadToDrive = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAsgUploading(true);
    const toastId = toast.loading(`Salvando "${file.name}" na pasta /exercicios (Offline + Drive)...`);
    try {
      const res = await googleAppsScriptService.uploadFileToDrive(file, 'exercicios');
      setAsgAttachmentName(res.fileName || file.name || '');
      setAsgAttachmentUrl(res.fileUrl || '');
      setAsgDownloadUrl(res.downloadUrl || res.fileUrl || '');
      setAsgDriveFileId(res.isDriveWebhook ? res.fileId || '' : '');
      toast.dismiss(toastId);
      if (res.isDriveWebhook) {
        toast.success(`Arquivo enviado com sucesso para o Google Drive (/Exercicios)!`);
      } else {
        toast.success(`Arquivo salvo na pasta offline e agendado para envio ao Drive!`);
      }
    } catch (err: any) {
      toast.dismiss(toastId);
      toast.error(`Falha no upload: ${err.message || 'Erro desconhecido'}`);
    } finally {
      setAsgUploading(false);
    }
  };

  const handleSaveAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    const targetClass = classes.find((c) => c.id === asgClassId) || selectedClass;
    if (!targetClass || !asgTitle.trim()) return;

    const targetSubj = subjects.find((s) => s.id === asgSubjectId);

    if (onAddAssignment) {
      const created = onAddAssignment({
        classId: targetClass.id,
        className: targetClass.name,
        subjectId: targetSubj?.id,
        subjectName: targetSubj?.name || 'Módulo Geral',
        teacherId: resolvedTeacher?.id || targetClass.teacherId || currentUser.id,
        teacherName: resolvedTeacher?.name || currentUser.name || targetClass.teacherName,
        title: asgTitle,
        description: asgDesc,
        dueDate: asgDueDate,
        maxScore: asgMaxScore,
        attachmentName: asgAttachmentName || 'exercicios_praticos_modulo.pdf',
        attachmentUrl: asgAttachmentUrl || '#',
        downloadUrl: asgDownloadUrl || undefined,
        driveFileId: asgDriveFileId || undefined,
        allowFileUpload: asgAllowUpload,
      });

      if (created && asgAttachmentUrl.startsWith('offline-media://')) {
        void attachPatchTargetToQueuedMedia(asgAttachmentUrl, {
          collection: 'assignments',
          recordId: created.id,
          field: 'attachmentUrl',
          downloadField: 'downloadUrl',
          driveFileIdField: 'driveFileId',
        });
      }
    }

    setAsgTitle('');
    setAsgDesc('');
    setAsgAttachmentName('');
    setAsgAttachmentUrl('');
    setAsgDownloadUrl('');
    setAsgDriveFileId('');
    setShowAddAssignmentModal(false);
  };

  const handleUploadStudyMaterialToDrive = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setMatUploading(true);
    const toastId = toast.loading(`Salvando apostila "${file.name}" na pasta /apostilas (Offline + Drive)...`);
    try {
      const res = await googleAppsScriptService.uploadFileToDrive(file, 'apostilas');
      setMatFileName(res.fileName || file.name);
      setMatFileUrl(res.fileUrl || '');
      setMatDownloadUrl(res.downloadUrl || res.fileUrl || '');
      setMatDriveFileId(res.isDriveWebhook ? res.fileId || '' : '');
      if (!matTitle.trim()) {
        setMatTitle(file.name.replace(/\.[^/.]+$/, ''));
      }
      toast.dismiss(toastId);
      toast.success(
        res.isDriveWebhook
          ? 'Apostila enviada para o Google Drive (/Apostilas)!'
          : 'Apostila salva na pasta offline e agendada para envio ao Drive!'
      );
    } catch (err: any) {
      toast.dismiss(toastId);
      toast.error(`Erro no upload: ${err?.message || 'Erro desconhecido'}`);
    } finally {
      setMatUploading(false);
    }
  };

  const handleSaveStudyMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    const targetClass = classes.find((c) => c.id === matClassId) || selectedClass;
    if (!targetClass || !matTitle.trim() || !onAddStudyMaterial) return;

    const created = onAddStudyMaterial({
      classId: targetClass.id,
      className: targetClass.name,
      title: matTitle.trim(),
      description: matDesc.trim() || 'Material de estudo disponível para download no Portal do Aluno.',
      fileType: matFileType,
      fileUrl: matFileUrl || '#',
      downloadUrl: matDownloadUrl || undefined,
      driveFileId: matDriveFileId || undefined,
      uploadedBy: currentUser.name,
    });

    if (created && matFileUrl.startsWith('offline-media://')) {
      void attachPatchTargetToQueuedMedia(matFileUrl, {
        collection: 'studyMaterials',
        recordId: created.id,
        field: 'fileUrl',
        downloadField: 'downloadUrl',
        driveFileIdField: 'driveFileId',
      });
    }

    toast.success('Apostila publicada para os alunos!');
    setMatTitle('');
    setMatDesc('');
    setMatFileName('');
    setMatFileUrl('');
    setMatDownloadUrl('');
    setMatDriveFileId('');
    setShowAddMaterialModal(false);
  };

  // Central de Correções, Student File Viewer & Auto Consolidated Exercise Average
  const [selectedSubmissionToGrade, setSelectedSubmissionToGrade] = useState<StudentSubmission | null>(null);
  const [previewingSubmission, setPreviewingSubmission] = useState<StudentSubmission | null>(null);
  const [gradeInputScore, setGradeInputScore] = useState<number>(10);
  const [gradeInputFeedback, setGradeInputFeedback] = useState<string>('');
  const [correctionsStatusFilter, setCorrectionsStatusFilter] = useState<'todos' | 'pendentes' | 'corrigidos'>('pendentes');
  const [correctionsSearch, setCorrectionsSearch] = useState('');

  const filteredSubmissions = submissions.filter((sub) => {
    const matchesClass = !selectedClassId || sub.classId === selectedClassId;
    const matchesStatus =
      correctionsStatusFilter === 'todos'
        ? true
        : correctionsStatusFilter === 'pendentes'
        ? sub.status === 'Pendente'
        : sub.status === 'Corrigido';
    const matchesSearch =
      sub.studentName.toLowerCase().includes(correctionsSearch.toLowerCase()) ||
      sub.assignmentTitle.toLowerCase().includes(correctionsSearch.toLowerCase());
    return matchesClass && matchesStatus && matchesSearch;
  });

  const handleOpenGradeModal = (sub: StudentSubmission) => {
    setSelectedSubmissionToGrade(sub);
    setGradeInputScore(sub.score !== undefined ? sub.score : 9.0);
    setGradeInputFeedback(sub.teacherFeedback || '');
  };

  const handleSaveSubmissionGrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubmissionToGrade || !onGradeSubmission) return;

    const newScore = Number(gradeInputScore);

    onGradeSubmission(
      selectedSubmissionToGrade.id,
      newScore,
      gradeInputFeedback,
      currentUser.name
    );

    // Calculate auto consolidated exercise grade average for this student
    const studentOtherScores = submissions
      .filter((s) => s.studentId === selectedSubmissionToGrade.studentId && s.id !== selectedSubmissionToGrade.id && s.score !== undefined)
      .map((s) => s.score || 0);
    const allScores = [...studentOtherScores, newScore];
    const consolidatedAverage = Math.round((allScores.reduce((a, b) => a + b, 0) / allScores.length) * 10) / 10;

    const targetStudent = students.find((s) => s.id === selectedSubmissionToGrade.studentId);
    if (targetStudent && selectedClass) {
      const existingGrade = grades.find((g) => g.studentId === targetStudent.id && g.classId === selectedClass.id);
      const updatedAssessments = existingGrade?.assessments?.length
        ? existingGrade.assessments.map((a, idx) =>
            idx === existingGrade.assessments!.length - 1 || /ativ|exerc|trab/i.test(a.name)
              ? { ...a, score: consolidatedAverage }
              : a
          )
        : undefined;
      onSaveGrade({
        classId: selectedClass.id,
        studentId: targetStudent.id,
        studentName: targetStudent.name,
        courseName: targetStudent.individualCourseName || selectedClass.courseName,
        moduleName: targetStudent.currentModule || 'Módulo 1: Fundamentos',
        exam1: existingGrade ? existingGrade.exam1 : 8.0,
        exam2: existingGrade ? existingGrade.exam2 : 8.0,
        activities: consolidatedAverage,
        assessments: updatedAssessments,
        teacherObservations: existingGrade?.teacherObservations || `Nota de exercícios consolidada (Média: ${consolidatedAverage})`,
      });
    }

    setSelectedSubmissionToGrade(null);
  };

  // Categorized Occurrence State
  const [showAddOccModal, setShowAddOccModal] = useState(false);
  const [occStudentId, setOccStudentId] = useState(students[0]?.id || '');
  const [occClassId, setOccClassId] = useState(classes[0]?.id || '');
  const [occCategory, setOccCategory] = useState<'Pedagógica' | 'Comportamental' | 'Disciplinar'>('Pedagógica');
  const [occType, setOccType] = useState<PedagogicalOccurrence['type']>('Elogio');
  const [occSeverity, setOccSeverity] = useState<PedagogicalOccurrence['severity']>('baixa');
  const [occTitle, setOccTitle] = useState('');
  const [occDesc, setOccDesc] = useState('');
  const [occShowParentsAndHistory, setOccShowParentsAndHistory] = useState(true);

  // Filtered occurrences list category
  const [occCategoryFilter, setOccCategoryFilter] = useState<'todas' | 'Pedagógica' | 'Comportamental' | 'Disciplinar'>('todas');

  const filteredOccurrences = occurrences.filter((occ) => {
    return occCategoryFilter === 'todas' || occ.category === occCategoryFilter;
  });

  // Pending homework count
  const pendingCorrectionsCount = submissions.filter((s) => s.status === 'Pendente').length;

  // Class Clock-in / Ponto Eletrônico da Turma
  const todayStr = new Date().toISOString().split('T')[0];
  const activeClassPonto = (pontos || []).find(
    (p) => p.classId === selectedClass?.id && p.date === todayStr && p.status === 'em_andamento'
  );
  const completedClassPonto = (pontos || []).find(
    (p) => p.classId === selectedClass?.id && p.date === todayStr && p.status !== 'em_andamento'
  );

  const handleStartClassClock = () => {
    if (!selectedClass || !onIniciarPontoTurma) return;
    const now = new Date();
    const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const endMinutes = now.getHours() * 60 + now.getMinutes() + 100;
    const endH = Math.floor(endMinutes / 60) % 24;
    const endM = endMinutes % 60;
    const expectedHHMM = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;

    const teacherName = resolvedColab?.name || resolvedTeacher?.name || currentUser.name || selectedClass.teacherName;
    const teacherColabId =
      resolvedColab?.id || currentUser.colaboradorId || resolvedTeacher?.id || currentUser.id;

    onIniciarPontoTurma(
      teacherColabId,
      teacherName,
      selectedClass.id,
      selectedClass.name,
      currentHHMM,
      expectedHHMM
    );
    if (!resolvedColab && colaboradores.length > 0) {
      toast.warning(
        `Ponto iniciado às ${currentHHMM}, mas seu usuário ainda não está vinculado a um colaborador no RH. Peça ao administrador para vincular em Configurações > Usuários.`
      );
    } else {
      toast.success(`Ponto da aula iniciado para ${selectedClass.name} às ${currentHHMM}.`);
    }
  };

  const handleFinishClassClock = () => {
    if (!activeClassPonto || !onFinalizarPontoTurma) return;
    const now = new Date();
    const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    onFinalizarPontoTurma(activeClassPonto.id, currentHHMM);
    toast.success(`Aula encerrada e ponto registrado às ${currentHHMM}.`);
  };

  return (
    <div className="space-y-6">
      {/* Searchable Autocomplete Datalists for Courses & Modules */}
      <datalist id="registered-courses-list">
        {availableCourseOptions.map((c, idx) => (
          <option key={`c-opt-${idx}`} value={c} />
        ))}
      </datalist>

      <datalist id="registered-modules-list">
        {availableModuleOptions.map((m, idx) => (
          <option key={`m-opt-${idx}`} value={m} />
        ))}
      </datalist>

      {/* Top Tab Bar */}
      <div className="sticky top-[65px] z-20 bg-white/95 backdrop-blur-sm rounded-2xl shadow-sm border border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-2 overflow-x-clip">
        <div className="flex overflow-x-auto subtle-scrollbar md:overflow-visible md:flex-wrap border-b xl:border-b-0 border-slate-200">
          {[
            { label: 'Visão Geral & Dashboard', icon: Home, idx: 0 },
            { label: 'Diário & Turmas', icon: BookOpen, idx: 1 },
            { label: 'Exercícios & Tarefas', icon: FileText, idx: 2 },
            {
              label: `Central de Correções (${pendingCorrectionsCount} pendentes)`,
              icon: FileCheck,
              idx: 3,
              highlight: pendingCorrectionsCount > 0,
            },
            { label: 'Meus Alunos', icon: Users, idx: 4 },
            { label: 'Ocorrências Pedagógicas', icon: AlertCircle, idx: 5 },
            {
              label:
                pedagogicalComplianceSummary.total > 0
                  ? `Pendências & Alertas (${pedagogicalComplianceSummary.total})`
                  : 'Pendências & Alertas',
              icon: AlertTriangle,
              idx: 6,
              highlight: pedagogicalComplianceSummary.critical > 0,
            },
            { label: 'PPI & Planos', icon: FileSignature, idx: 7 },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.idx;
            return (
              <button
                key={tab.label}
                onClick={() => setActiveTab(tab.idx)}
                className={`py-3 px-4 lg:px-5 flex items-center space-x-2 text-xs font-semibold border-b-2 transition whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-indigo-600 text-indigo-600 bg-indigo-50/40'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    isActive
                      ? 'text-indigo-600'
                      : tab.highlight
                      ? 'text-amber-500 font-bold'
                      : 'text-slate-400'
                  }`}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        <div className="px-3 py-2 xl:py-0 flex items-center justify-end shrink-0 bg-slate-50/70 xl:bg-transparent">
          <a
            href="/ponto?app=ponto"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold transition whitespace-nowrap"
            title="Abrir Portal do Time / Ponto Eletrônico com GPS e Biometria"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>App Ponto (GPS)</span>
            <ExternalLink className="w-3 h-3 opacity-70" />
          </a>
        </div>
      </div>

      {isProfessorRole && (
        <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-indigo-900">
            {teacherAssignedClasses.length > 0 ? (
              <span>
                Exibindo <strong>{showAllClasses ? `todas as ${classes.length} turmas` : `${teacherAssignedClasses.length} turma(s) atribuída(s) a você`}</strong>
                {resolvedTeacher ? ` (${resolvedTeacher.name})` : ''}.
              </span>
            ) : (
              <span>
                Nenhuma turma foi atribuída diretamente ao seu perfil ainda.
                {showAllClasses
                  ? ' Mostrando todas as turmas da escola.'
                  : ' Solicite o vínculo na Secretaria ou clique ao lado para visualizar todas as turmas.'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowAllClasses((prev) => !prev)}
            className="px-3 py-1 rounded-lg bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-semibold transition"
          >
            {showAllClasses ? 'Ver apenas minhas turmas' : `Ver todas (${classes.length})`}
          </button>
        </div>
      )}

      {/* TAB 0: DASHBOARD DO PROFESSOR */}
      {activeTab === 0 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Minhas Turmas</span>
              <p className="text-3xl font-bold text-slate-900 mt-2 font-mono tabular-nums">{visibleClasses.length}</p>
              <p className="text-xs text-indigo-600 mt-1">Turmas ativas sob regência</p>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Exercícios Postados</span>
              <p className="text-3xl font-bold text-slate-900 mt-2 font-mono tabular-nums">{assignments.length}</p>
              <p className="text-xs text-slate-500 mt-1">Tarefas ativas para os alunos</p>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Tarefas para Corrigir</span>
              <p className="text-3xl font-bold text-amber-600 mt-2 font-mono tabular-nums">{pendingCorrectionsCount}</p>
              <p className="text-xs text-amber-700 mt-1">Entregas aguardando nota</p>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Total de Alunos</span>
              <p className="text-3xl font-bold text-slate-900 mt-2 font-mono tabular-nums">{students.length}</p>
              <p className="text-xs text-emerald-600 mt-1">Alunos matriculados</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Últimos Exercícios Publicados</h3>
                  <p className="text-xs text-slate-500">Lições de casa e provas ativas</p>
                </div>
                <button
                  onClick={() => {
                    setActiveTab(2);
                    setShowAddAssignmentModal(true);
                  }}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium flex items-center space-x-1"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Publicar Novo</span>
                </button>
              </div>

              <div className="space-y-2">
                {assignments.slice(0, 4).map((asg) => (
                  <div key={asg.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex items-center justify-between">
                    <div>
                      <p className="font-bold text-slate-900">{asg.title}</p>
                      <p className="text-[11px] text-slate-500">{asg.className} • Entrega: {asg.dueDate}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 font-bold text-[10px]">
                      Até {asg.maxScore} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 space-y-4">
              <h3 className="font-bold text-sm text-slate-900">Atalhos do Pedagógico</h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => {
                    setActiveTab(1);
                    setDiarySubTab('chamada');
                  }}
                  className="p-4 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 rounded-2xl border border-indigo-100 font-bold text-xs text-left transition flex flex-col items-start gap-2"
                >
                  <CheckCircle className="w-5 h-5 text-indigo-600" />
                  <span>Realizar Chamada Hoje</span>
                </button>
                <button
                  onClick={() => {
                    setActiveTab(1);
                    setDiarySubTab('notas');
                  }}
                  className="p-4 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 rounded-2xl border border-emerald-100 font-bold text-xs text-left transition flex flex-col items-start gap-2"
                >
                  <FileCheck className="w-5 h-5 text-emerald-600" />
                  <span>Lançar Notas & Módulos</span>
                </button>
                <button
                  onClick={() => setActiveTab(3)}
                  className="p-4 bg-amber-50 hover:bg-amber-100 text-amber-900 rounded-2xl border border-amber-100 font-bold text-xs text-left transition flex flex-col items-start gap-2"
                >
                  <FileText className="w-5 h-5 text-amber-600" />
                  <span>Central de Correções ({pendingCorrectionsCount})</span>
                </button>
                <button
                  onClick={() => {
                    setActiveTab(5);
                    setShowAddOccModal(true);
                  }}
                  className="p-4 bg-rose-50 hover:bg-rose-100 text-rose-900 rounded-2xl border border-rose-100 font-bold text-xs text-left transition flex flex-col items-start gap-2"
                >
                  <AlertCircle className="w-5 h-5 text-rose-600" />
                  <span>Registrar Ocorrência</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: DIÁRIO DE CLASSE & TURMAS */}
      {activeTab === 1 && (
        <div className="space-y-6">
          {/* Class Header Toolbar */}
          <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-slate-400 font-medium block">Turma Selecionada</span>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="font-bold text-base text-slate-900 bg-transparent border-none outline-none cursor-pointer"
                >
                  {visibleClasses.map((cls) => {
                    const daysLabel = formatShortScheduleDays(cls, '/');
                    return (
                      <option key={cls.id} value={cls.id}>
                        {daysLabel ? `${daysLabel} • ` : ''}
                        {cls.name} - {cls.courseName} ({cls.scheduleTime})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div className="flex items-center space-x-2 text-xs">
              <span className="text-slate-500">
                Professor: <strong>{selectedClass?.teacherName}</strong> • Sala: {selectedClass?.room}
              </span>
            </div>
          </div>

          {/* Smart Ponto Eletrônico da Turma / Abertura de Aula */}
          {selectedClass && (
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`p-2.5 rounded-xl ${
                    activeClassPonto
                      ? 'bg-emerald-600 text-white animate-pulse'
                      : completedClassPonto
                      ? 'bg-slate-100 text-slate-700'
                      : 'bg-indigo-50 text-indigo-700'
                  }`}
                >
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-slate-900">
                      Ponto Eletrônico da Turma ({selectedClass.name})
                    </span>
                    {activeClassPonto ? (
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-bold text-[10px] inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                        Aula em Curso • Ponto Aberto
                      </span>
                    ) : completedClassPonto ? (
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-full font-bold text-[10px]">
                        ✓ Ponto Finalizado Hoje
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full font-bold text-[10px]">
                        Aguardando Abertura de Aula
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {activeClassPonto ? (
                      <span>
                        Iniciado às <strong className="text-slate-800 font-mono">{activeClassPonto.startTime}</strong> • Término previsto às{' '}
                        <strong className="text-indigo-600 font-mono">{activeClassPonto.expectedEndTime}</strong>. Fechará automaticamente ao término da turma.
                      </span>
                    ) : completedClassPonto ? (
                      <span>
                        Registro de hoje: <strong className="font-mono">{completedClassPonto.startTime}</strong> às{' '}
                        <strong className="font-mono">{completedClassPonto.realEndTime}</strong> ({completedClassPonto.durationMinutes} min).
                        {completedClassPonto.discountMinutes > 0 && (
                          <span className="text-rose-600 font-bold ml-1">
                            (-{completedClassPonto.discountMinutes} min descontados pelo Gestor)
                          </span>
                        )}
                      </span>
                    ) : (
                      <span>
                        Ao habilitar e iniciar a turma, seu ponto de aula é registrado automaticamente para cálculo de horas-aula.
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeClassPonto ? (
                  <button
                    type="button"
                    onClick={handleFinishClassClock}
                    className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
                  >
                    <span>⏹️ Finalizar Aula & Fechar Ponto</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartClassClock}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
                  >
                    <span>▶️ Iniciar Turma & Abrir Ponto</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Sub Navigation */}
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
            <div className="flex border-b border-slate-200 bg-slate-50 px-3 sm:px-4 text-xs font-semibold overflow-x-auto subtle-scrollbar md:overflow-visible md:flex-wrap">
              <button
                onClick={() => setDiarySubTab('chamada')}
                className={`py-3 px-3.5 border-b-2 transition flex items-center space-x-1.5 whitespace-nowrap ${
                  diarySubTab === 'chamada'
                    ? 'border-indigo-600 text-indigo-600 bg-white font-bold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <CheckCircle className="w-4 h-4 shrink-0" />
                <span>Lista de Presença</span>
              </button>

              <button
                onClick={() => setDiarySubTab('notas')}
                className={`py-3 px-3.5 border-b-2 transition flex items-center space-x-1.5 whitespace-nowrap ${
                  diarySubTab === 'notas'
                    ? 'border-indigo-600 text-indigo-600 bg-white font-bold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileCheck className="w-4 h-4 shrink-0" />
                <span>Notas e Avaliações</span>
              </button>

              <button
                onClick={() => setDiarySubTab('aulas')}
                className={`py-3 px-3.5 border-b-2 transition flex items-center space-x-1.5 whitespace-nowrap ${
                  diarySubTab === 'aulas'
                    ? 'border-indigo-600 text-indigo-600 bg-white font-bold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Calendar className="w-4 h-4 shrink-0" />
                <span>Plano de Aula</span>
              </button>

              <button
                onClick={() => setDiarySubTab('materias')}
                className={`py-3 px-3.5 border-b-2 transition flex items-center space-x-1.5 whitespace-nowrap ${
                  diarySubTab === 'materias'
                    ? 'border-indigo-600 text-indigo-600 bg-white font-bold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-4 h-4 shrink-0" />
                <span>Material e Grade Curricular</span>
              </button>

              <button
                onClick={() => setDiarySubTab('periodos')}
                className={`py-3 px-3.5 border-b-2 transition flex items-center space-x-1.5 whitespace-nowrap ${
                  diarySubTab === 'periodos'
                    ? 'border-indigo-600 text-indigo-600 bg-white font-bold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarRange className="w-4 h-4 shrink-0" />
                <span>Diário Completo</span>
              </button>

              <button
                onClick={() => setDiarySubTab('fechamento')}
                className={`py-3 px-3.5 border-b-2 transition flex items-center space-x-1.5 whitespace-nowrap ${
                  diarySubTab === 'fechamento'
                    ? 'border-emerald-600 text-emerald-700 bg-white font-bold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileSignature className="w-4 h-4 shrink-0" />
                <span>Fechamento e Assinatura</span>
              </button>
            </div>

            {/* SUB-PANEL 1: CHAMADA / LISTA DE PRESENÇA REDESENHADA */}
            {diarySubTab === 'chamada' && (
              <div className="p-4 sm:p-6 space-y-5 text-xs animate-in fade-in">
                <div className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-4 rounded-2xl shadow-sm">
                  <div className="flex items-center space-x-3">
                    <label className="font-bold text-slate-200">Data da Aula:</label>
                    <input
                      type="date"
                      value={attendanceDate}
                      onChange={(e) => setAttendanceDate(e.target.value)}
                      className="border border-slate-700 rounded-xl p-2 bg-slate-800 text-white outline-none focus:ring-2 focus:ring-indigo-500 font-semibold font-mono"
                    />
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => {
                        const allP: Record<string, 'P' | 'F' | 'FJ'> = {};
                        classStudents.forEach(
                          (st) => (allP[st.id] = st.status === 'Suspenso' ? 'F' : 'P')
                        );
                        setLocalAttendanceMap(allP);
                      }}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold border border-slate-700 transition"
                    >
                      ✓ Marcar Todos Presentes (P)
                    </button>
                    <button
                      onClick={handleSaveAttendance}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center space-x-1.5 shadow transition"
                    >
                      <Save className="w-4 h-4" />
                      <span>Salvar Lista de Presença</span>
                    </button>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-2">
                  <label className="font-bold text-slate-700 shrink-0">
                    Justificativa / Observação da Aula ({attendanceDate}):
                  </label>
                  <input
                    type="text"
                    value={localLessonJustification}
                    onChange={(e) => setLocalLessonJustification(e.target.value)}
                    placeholder="Opcional: observação da aula, reposição, ocorrências do dia ou motivo de alteração..."
                    className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 bg-white text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto subtle-scrollbar">
                  <table className="w-full text-left min-w-[780px]">
                    <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-bold border-b border-slate-200">
                      <tr>
                        <th className="p-3">#</th>
                        <th className="p-3">Aluno</th>
                        <th className="p-3">Curso & Módulo Atual</th>
                        <th className="p-3">Status de Presença</th>
                        <th className="p-3">Justificativa / Obs. do Aluno</th>
                        <th className="p-3 text-right">Ficha</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {classStudents.map((st, i) => {
                        const isSuspended = st.status === 'Suspenso';
                        const status = isSuspended
                          ? localAttendanceMap[st.id] === 'FJ'
                            ? 'FJ'
                            : 'F'
                          : localAttendanceMap[st.id] || 'P';
                        return (
                          <tr
                            key={st.id}
                            className={`transition ${
                              isSuspended ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="p-3 text-slate-400 font-mono">{i + 1}</td>
                            <td className="p-3">
                              <div className="flex items-center space-x-2.5">
                                <img
                                  src={st.photoUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(st.name)}&background=4f46e5&color=fff`}
                                  alt={st.name}
                                  className="w-8 h-8 rounded-full object-cover border"
                                />
                                <div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="font-bold text-slate-900">{st.name}</p>
                                    {isSuspended && (
                                      <span
                                        className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold"
                                        title={
                                          st.suspensionInfo?.reason ||
                                          'Suspenso por falta de pagamento até acerto financeiro'
                                        }
                                      >
                                        Suspenso (Financeiro)
                                      </span>
                                    )}
                                  </div>
                                  {st.enrollmentNumber && (
                                    <p className="text-[10px] text-slate-400 font-mono">Mat. {st.enrollmentNumber}</p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="p-3">
                              <div className="space-y-1 max-w-[210px]">
                                <div className="relative flex items-center">
                                  <input
                                    type="text"
                                    list="registered-courses-list"
                                    placeholder="Buscar/Selecionar curso..."
                                    value={studentCourseMap[st.id] ?? (st.individualCourseName || selectedClass?.courseName || '')}
                                    onChange={(e) => handleUpdateStudentCourse(st.id, e.target.value)}
                                    className="w-full px-2.5 py-1 text-[11px] font-bold text-indigo-900 bg-indigo-50/90 hover:bg-indigo-100/90 border border-indigo-200 rounded-lg outline-none focus:ring-1 focus:ring-indigo-500 transition shadow-2xs cursor-pointer"
                                    title="Digite para buscar ou selecione um curso na lista suspensa"
                                  />
                                </div>
                                <div className="relative flex items-center">
                                  <input
                                    type="text"
                                    list="registered-modules-list"
                                    placeholder="Buscar/Selecionar módulo..."
                                    value={studentModuleMap[st.id] ?? (st.currentModule || '')}
                                    onChange={(e) => handleUpdateStudentModule(st.id, e.target.value)}
                                    className="w-full px-2.5 py-0.5 text-[10px] font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-1 focus:ring-indigo-500 transition cursor-pointer"
                                    title="Digite para buscar ou selecione um módulo na lista suspensa"
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="p-3">
                              <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200">
                                <button
                                  type="button"
                                  disabled={isSuspended}
                                  onClick={() => handleSetStatus(st.id, 'P')}
                                  title={
                                    isSuspended
                                      ? 'Aluno suspenso das aulas até regularização financeira'
                                      : 'Marcar Presente (P)'
                                  }
                                  className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                                    isSuspended
                                      ? 'opacity-40 cursor-not-allowed text-slate-400'
                                      : status === 'P'
                                      ? 'bg-emerald-600 text-white shadow-2xs'
                                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                                  }`}
                                >
                                  <span>✓</span>
                                  <span>P</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSetStatus(st.id, 'F')}
                                  title="Marcar Falta (F)"
                                  className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                                    status === 'F'
                                      ? 'bg-rose-600 text-white shadow-2xs'
                                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                                  }`}
                                >
                                  <span>✕</span>
                                  <span>F</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSetStatus(st.id, 'FJ')}
                                  title="Marcar Falta Justificada (FJ)"
                                  className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                                    status === 'FJ'
                                      ? 'bg-amber-500 text-white shadow-2xs'
                                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                                  }`}
                                >
                                  <span>⚡</span>
                                  <span>FJ</span>
                                </button>
                              </div>
                            </td>
                            <td className="p-3">
                              <input
                                type="text"
                                value={localAttendanceNotesMap[st.id] || ''}
                                onChange={(e) =>
                                  setLocalAttendanceNotesMap((prev) => ({
                                    ...prev,
                                    [st.id]: e.target.value,
                                  }))
                                }
                                placeholder={
                                  status === 'P'
                                    ? 'Observação opcional...'
                                    : 'Justificativa da falta / atestado...'
                                }
                                className="w-full min-w-[170px] border border-slate-200 rounded-lg px-2.5 py-1 text-[11px] bg-white focus:ring-1 focus:ring-indigo-500 outline-none"
                              />
                            </td>
                            <td className="p-3 text-right">
                              <button
                                onClick={() => onOpenStudentDetails(st)}
                                className="px-2.5 py-1 text-slate-600 hover:text-indigo-600 font-semibold hover:bg-indigo-50 rounded-lg transition"
                              >
                                Ficha do Aluno
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                </div>
              </div>
            )}

            {/* SUB-PANEL 2: NOTAS & MÓDULOS POR ALUNO */}
            {diarySubTab === 'notas' && (
              <div className="p-4 sm:p-6 space-y-4 text-xs animate-in fade-in">
                <div className="bg-indigo-50 p-4 rounded-2xl border border-indigo-100 text-indigo-900 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold">Lançamento de Notas por Curso e Módulo Individual</p>
                    <p className="text-[11px] text-indigo-700">
                      {effectiveGrading.config.assessments.length} avaliações ({effectiveGrading.config.calculationMode === 'simples' ? 'Média Simples' : 'Média Ponderada'}) •{' '}
                      {effectiveGrading.source === 'turma' ? `Regra personalizada da turma ${selectedClass?.name}` : 'Padrão Geral da Escola'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-1 bg-indigo-600 text-white font-mono font-bold rounded-lg text-xs">
                      Média Aprovação: {effectiveGrading.config.passingAverage.toFixed(1)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowGradingConfigModal(true)}
                      className="px-3 py-1.5 bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-300 rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-2xs transition"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Configurar Média & Avaliações</span>
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto subtle-scrollbar">
                  <table className="w-full text-left min-w-[780px]">
                    <thead className="bg-slate-900 text-white text-[11px] uppercase font-bold">
                      <tr>
                        <th className="p-3">Aluno</th>
                        <th className="p-3">Curso & Módulo Específico</th>
                        {effectiveGrading.config.assessments.map((av) => (
                          <th key={av.id} className="p-3 text-center whitespace-nowrap">
                            <div>{av.name}</div>
                            <div className="text-[9px] text-indigo-300 font-normal">
                              {effectiveGrading.config.calculationMode === 'simples'
                                ? `0–${av.maxScore}`
                                : `${getAssessmentWeightSharePct(av, effectiveGrading.config)}% • máx ${av.maxScore}`}
                            </div>
                          </th>
                        ))}
                        <th className="p-3 text-center">Média Final</th>
                        <th className="p-3">Situação / Parecer</th>
                        <th className="p-3 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {classStudents.map((st) => {
                        const grade = grades.find(
                          (g) => g.classId === selectedClass?.id && g.studentId === st.id
                        );
                        const isEditing = editingGradeStudentId === st.id;

                        if (isEditing) {
                          const liveCalc = computeFinalAverageFromScores(
                            effectiveGrading.config.assessments.map((av) => ({
                              assessmentId: av.id,
                              score: Number(gradeScoresMap[av.id]) || 0,
                              weight: av.weight,
                              maxScore: av.maxScore,
                            })),
                            effectiveGrading.config
                          );
                          return (
                            <tr key={st.id} className="bg-indigo-50/60">
                              <td className="p-3 font-bold text-indigo-900">{st.name}</td>
                              <td className="p-3 space-y-1">
                                <input
                                  type="text"
                                  list="registered-courses-list"
                                  placeholder="Buscar ou selecionar curso..."
                                  value={gradeCourseName}
                                  onChange={(e) => setGradeCourseName(e.target.value)}
                                  className="w-full border border-slate-300 rounded p-1 text-xs font-bold text-indigo-900 bg-white focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                                  title="Digite para buscar ou selecione um curso na lista suspensa"
                                />
                                <input
                                  type="text"
                                  list="registered-modules-list"
                                  placeholder="Buscar ou selecionar módulo..."
                                  value={gradeModuleName}
                                  onChange={(e) => setGradeModuleName(e.target.value)}
                                  className="w-full border border-slate-300 rounded p-1 text-[11px] text-slate-700 bg-white focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                                  title="Digite para buscar ou selecione um módulo na lista suspensa"
                                />
                              </td>
                              {effectiveGrading.config.assessments.map((av) => (
                                <td key={av.id} className="p-3 text-center">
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
                                    className="w-16 border border-slate-300 rounded p-1 bg-white font-bold font-mono text-xs text-center"
                                  />
                                </td>
                              ))}
                              <td className="p-3 text-center font-bold text-slate-900 font-mono">
                                <div>{liveCalc.average.toFixed(1)}</div>
                                <span
                                  className={`inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold ${
                                    liveCalc.status === 'Aprovado'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : liveCalc.status === 'Recuperação'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {liveCalc.status}
                                </span>
                              </td>
                              <td className="p-3">
                                <input
                                  type="text"
                                  placeholder="Parecer..."
                                  value={gradeObs}
                                  onChange={(e) => setGradeObs(e.target.value)}
                                  className="w-full border border-slate-300 rounded p-1 bg-white text-xs"
                                />
                              </td>
                              <td className="p-3 text-right">
                                <div className="flex justify-end gap-1">
                                  <button
                                    onClick={(e) => handleSaveGradeForm(e, st)}
                                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold text-xs shadow-2xs"
                                  >
                                    Salvar
                                  </button>
                                  <button
                                    onClick={() => setEditingGradeStudentId(null)}
                                    className="px-2 py-1 text-slate-600 hover:bg-slate-200 rounded"
                                  >
                                    ✕
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        }

                        const gradeEntries = grade
                          ? getGradeAssessmentEntries(grade, effectiveGrading.config)
                          : [];

                        return (
                          <tr key={st.id} className="hover:bg-slate-50">
                            <td className="p-3 font-bold text-slate-900">{st.name}</td>
                            <td className="p-3">
                              <p className="font-bold text-indigo-700">{st.individualCourseName || selectedClass?.courseName}</p>
                              <p className="text-[10px] text-slate-500 font-medium">
                                {grade?.moduleName || st.currentModule || 'Módulo 1: Fundamentos'}
                              </p>
                            </td>
                            {effectiveGrading.config.assessments.map((av, idx) => {
                              const matched =
                                gradeEntries.find((e) => e.assessmentId === av.id) ||
                                gradeEntries.find(
                                  (e) => e.name.trim().toLowerCase() === av.name.trim().toLowerCase()
                                ) ||
                                (!grade?.assessments?.length ? gradeEntries[idx] : undefined);
                              return (
                                <td key={av.id} className="p-3 text-center font-mono font-semibold">
                                  {matched ? matched.score.toFixed(1) : '-'}
                                </td>
                              );
                            })}
                            <td className="p-3 text-center font-bold text-slate-900 font-mono">
                              {grade ? grade.finalAverage.toFixed(1) : '-'}
                            </td>
                            <td className="p-3">
                              {grade ? (
                                <span
                                  className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                    grade.status === 'Aprovado'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : grade.status === 'Recuperação'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {grade.status}
                                </span>
                              ) : (
                                <span className="text-slate-400">Pendente</span>
                              )}
                            </td>
                            <td className="p-3 text-right">
                              <button
                                onClick={() => handleStartEditGrade(st)}
                                className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs transition shadow-2xs"
                              >
                                Lançar Nota & Módulo
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                </div>
              </div>
            )}

            {/* SUB-PANEL 3: PLANO DE AULA & CONTEÚDO PROGRAMÁTICO */}
            {diarySubTab === 'aulas' && (
              <div className="p-4 sm:p-6 space-y-6 text-xs animate-in fade-in">
                {/* Header with Working "+ Registrar Aula" button */}
                <div className="flex flex-wrap justify-between items-center gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">Plano de Aula & Conteúdo Programático</h4>
                    <p className="text-slate-500">
                      Cumpra o cronograma pedagógico da turma assinalando os tópicos ministrados em cada encontro.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowAddLogModal(true)}
                    className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center space-x-1.5 shadow-md transition"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>+ Registrar Aula</span>
                  </button>
                </div>

                {/* Conteúdo Programático Checklist */}
                <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h5 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-indigo-600" />
                      Conteúdo Programático do Curso ({selectedClass?.courseName})
                    </h5>
                    <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-100">
                      Aulas Ministradas: {classLogs.length} / Total Previsto: 24
                    </span>
                  </div>

                  <div className="space-y-2">
                    {[
                      { id: 'unit-1', code: 'Unidade 1', title: 'Apresentação & Conceitos Fundamentais', desc: 'Introdução geral à disciplina e ambientação dos estudantes.' },
                      { id: 'unit-2', code: 'Unidade 2', title: 'Sintaxe Básica, Regras & Exercícios Práticos', desc: 'Estruturação de exemplos simples e correção individual.' },
                      { id: 'unit-3', code: 'Unidade 3', title: 'Projetos Intermediários & Resolução de Casos', desc: 'Desenvolvimento em grupo com suporte do professor.' },
                      { id: 'unit-4', code: 'Unidade 4', title: 'Laboratório de Conversação / Prática Guiada', desc: 'Simulações reais do cotidiano profissional.' },
                      { id: 'unit-5', code: 'Unidade 5', title: 'Avaliação Final & Consolidação do Módulo', desc: 'Provas teóricas e feedback pedagógico final.' },
                    ].map((unit) => {
                      const isDone = completedSyllabusUnits[unit.id];
                      return (
                        <div
                          key={unit.id}
                          onClick={() => toggleSyllabusUnit(unit.id)}
                          className={`p-3 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                            isDone
                              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                              : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <div className="pt-0.5">
                            {isDone ? (
                              <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0" />
                            ) : (
                              <Square className="w-5 h-5 text-slate-400 shrink-0" />
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-xs flex items-center gap-2">
                              <span>{unit.code}: {unit.title}</span>
                              {isDone && (
                                <span className="px-2 py-0.2 bg-emerald-200 text-emerald-900 rounded font-bold text-[9px] uppercase">
                                  Ministrado em Aula
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">{unit.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Historico de Aulas Ministradas */}
                <div className="space-y-3">
                  <h5 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                    Histórico de Aulas Ministradas ({classLogs.length})
                  </h5>

                  {classLogs.length === 0 ? (
                    <div className="p-6 text-center text-slate-400 border border-slate-200 rounded-xl bg-slate-50">
                      Nenhuma aula registrada para esta turma ainda. Clique no botão acima "+ Registrar Aula".
                    </div>
                  ) : (
                    classLogs.map((log) => (
                      <div key={log.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {log.moduleName && (
                              <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded font-bold text-[10px]">
                                {log.moduleName}
                              </span>
                            )}
                            <h4 className="font-bold text-slate-900 text-sm">{log.topic}</h4>
                          </div>
                          <span className="text-slate-500 font-bold font-mono text-xs">
                            {new Date(log.date).toLocaleDateString('pt-BR')}
                          </span>
                        </div>
                        <p className="text-slate-700 leading-relaxed">{log.summary}</p>
                        {log.justification && (
                          <div className="p-2.5 bg-amber-100/70 border border-amber-300 rounded-lg text-amber-950 font-medium">
                            <strong>Justificativa / Ocorrência da Aula:</strong> {log.justification}
                          </div>
                        )}
                        {log.homework && (
                          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 font-medium">
                            <strong>Lição de Casa (Homework):</strong> {log.homework}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* SUB-PANEL 4: MATÉRIAS */}
            {diarySubTab === 'materias' && (
              <div className="p-4 sm:p-6 space-y-4 text-xs animate-in fade-in">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-2">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">
                      Matérias e Módulos do Curso: {selectedClass?.courseName}
                    </h4>
                    <p className="text-slate-500">
                      Organize a ementa, disciplinas e tópicos que compõem este nível de ensino.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowAddSubjectModal(true)}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center space-x-1.5 shadow-xs transition"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Nova Disciplina / Módulo</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {classSubjects.length === 0 ? (
                    <div className="col-span-full p-8 text-center text-slate-400 border border-slate-200 rounded-xl">
                      Nenhuma matéria vinculada a este curso ainda.
                    </div>
                  ) : (
                    classSubjects.map((subj) => (
                      <div
                        key={subj.id}
                        className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-indigo-600">{subj.code || 'MOD'}</span>
                            <span className="text-[10px] text-slate-400 font-bold">{subj.workloadHours}h/a</span>
                          </div>
                          <h5 className="font-bold text-slate-900 text-sm">{subj.name}</h5>
                          <p className="text-slate-600 text-xs mt-1 leading-relaxed">{subj.description}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* SUB-PANEL 5 & 6: DIÁRIO COMPLETO POR PERÍODOS & FECHAMENTO / PDF */}
            {(diarySubTab === 'periodos' || diarySubTab === 'fechamento') && selectedClass && (
              <TeacherDiaryPeriodView
                selectedClass={selectedClass}
                classStudents={classStudents}
                attendance={attendance}
                grades={grades}
                lessonLogs={lessonLogs}
                occurrences={occurrences}
                subjects={subjects}
                courses={courses}
                teachers={teachers}
                colaboradores={colaboradores}
                schoolInfo={schoolInfo}
                currentUser={currentUser}
                teacherDiaryClosings={teacherDiaryClosings}
                initialSubSection={diarySubTab === 'fechamento' ? 'fechamento' : 'frequencia'}
                onSaveAttendance={onSaveAttendance}
                onSaveGrade={onSaveGrade}
                onDeleteGrade={onDeleteGrade}
                onAddLessonLog={onAddLessonLog}
                onUpdateLessonLog={onUpdateLessonLog}
                onDeleteLessonLog={onDeleteLessonLog}
                onSaveTeacherDiaryClosing={onSaveTeacherDiaryClosing}
                onDeleteTeacherDiaryClosing={onDeleteTeacherDiaryClosing}
                onUpdateClass={onUpdateClass}
                onUpdateSchoolInfo={onUpdateSchoolInfo}
                onOpenNewOccurrenceModal={(classId) => {
                  setOccClassId(classId);
                  const firstSt = students.find((s) => s.classId === classId);
                  if (firstSt) setOccStudentId(firstSt.id);
                  setShowAddOccModal(true);
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* TAB 2: EXERCÍCIOS & TAREFAS (INTEGRAÇÃO GOOGLE DRIVE & APPSCRIPT) */}
      {activeTab === 2 && (
        <div className="space-y-6 text-xs">
          {/* Google Drive Integration Banner */}
          <div className="p-4 sm:p-5 bg-gradient-to-r from-blue-900 via-indigo-950 to-slate-900 rounded-2xl text-white shadow-md space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderPlus className="w-6 h-6 text-blue-400 shrink-0" />
                <div>
                  <h3 className="font-bold text-sm text-white">
                    Integração Google Drive (Pasta /Exercicios via AppScript)
                  </h3>
                  <p className="text-xs text-blue-200">
                    Sincronização automática com documentos em PDF, DOCX, XLSX, PPTX, PNG e JPEG
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 bg-blue-500/30 text-blue-300 border border-blue-400/30 rounded-full font-bold text-[11px]">
                ● Conectado ao Drive
              </span>
            </div>

            <p className="text-blue-100 text-xs leading-relaxed">
              O script salva os arquivos na pasta <strong>/Exercicios</strong> do Google Drive. Documentos de apoio publicados pelo professor e arquivos de resposta dos estudantes (PDF, Word, Excel, PowerPoint, Imagens) ficam organizados na pasta do curso e disponíveis para download imediato.
            </p>
          </div>

          {/* Assignment Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Lista de Exercícios & Provas</h3>
              <p className="text-slate-500 text-xs">Tarefas criadas para as turmas</p>
            </div>
            <button
              onClick={() => setShowAddAssignmentModal(true)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-xs transition flex items-center gap-1.5"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Publicar Novo Exercício</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {assignments.map((asg) => (
              <div key={asg.id} className="p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px] uppercase">
                      {asg.className}
                    </span>
                    <span className="font-mono text-amber-600 font-bold text-xs">
                      Entrega: {asg.dueDate}
                    </span>
                  </div>

                  <h4 className="font-bold text-slate-900 text-sm">{asg.title}</h4>
                  <p className="text-slate-600 leading-relaxed">{asg.description}</p>

                  {asg.attachmentName && (
                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-indigo-700 font-bold">
                      <span className="truncate">📎 Material: {asg.attachmentName}</span>
                      {(asg.downloadUrl || (asg.attachmentUrl && asg.attachmentUrl !== '#')) ? (
                        <button
                          type="button"
                          onClick={() =>
                            downloadFileSmart({
                              fileUrl: asg.attachmentUrl,
                              downloadUrl: asg.downloadUrl,
                              driveFileId: asg.driveFileId,
                              fileName: asg.attachmentName,
                            }).then((r) => {
                              if (r.ok && r.message) toast.success(r.message);
                            })
                          }
                          className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-[10px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3 h-3" />
                          <span>Baixar</span>
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400 uppercase font-mono">PDF / DOCX</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">Vale até {asg.maxScore} pontos</span>
                  <button
                    onClick={() => setActiveTab(3)}
                    className="text-indigo-600 font-bold hover:underline"
                  >
                    Ver Entregas dos Alunos →
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Apostilas & Materiais de Estudo (Pasta Drive /Apostilas) */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  Apostilas &amp; Materiais de Estudo (Pasta /Apostilas)
                </h3>
                <p className="text-slate-500 text-xs">
                  Publicados diretamente na pasta Apostilas do Google Drive e disponíveis para download imediato pelo aluno
                </p>
              </div>
              {onAddStudyMaterial && (
                <button
                  type="button"
                  onClick={() => setShowAddMaterialModal(true)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Upload className="w-4 h-4" />
                  <span>Publicar Apostila</span>
                </button>
              )}
            </div>

            {studyMaterials.length === 0 ? (
              <div className="p-6 text-center bg-white border border-slate-200 rounded-2xl text-slate-400">
                Nenhuma apostila cadastrada ainda. Clique em &quot;Publicar Apostila&quot; para subir um PDF ou slide ao Google Drive.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {studyMaterials.map((mat) => (
                  <div
                    key={mat.id}
                    className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold text-[10px] uppercase">
                          {mat.fileType}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-400">
                          {mat.uploadDate}
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-900 text-sm">{mat.title}</h4>
                      <p className="text-[11px] text-indigo-600 font-semibold">{mat.className}</p>
                      <p className="text-slate-600 text-xs line-clamp-2">{mat.description}</p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          downloadFileSmart({
                            fileUrl: mat.fileUrl,
                            downloadUrl: mat.downloadUrl,
                            driveFileId: mat.driveFileId,
                            fileName: mat.title,
                          }).then((r) => {
                            if (r.ok && r.message) toast.success(r.message);
                            else if (!r.ok && r.message) toast.error(r.message);
                          })
                        }
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar Arquivo</span>
                      </button>

                      {onDeleteStudyMaterial && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteStudyMaterial(mat.id);
                            toast.success('Apostila removida.');
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition"
                          title="Excluir Apostila"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* TAB 3: CENTRAL DE CORREÇÕES & AVALIAÇÃO DE EXERCÍCIOS */}
      {activeTab === 3 && (
        <div className="space-y-5 text-xs">
          <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-md flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-base">Central de Correções & Consolidação de Notas</h3>
              <p className="text-slate-300 text-xs">
                Abra e leia o documento do aluno na pasta /Correcoes e atribua a nota do exercício. A nota final de exercícios é atualizada automaticamente pela média!
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full font-bold">
                {pendingCorrectionsCount} Entregas Pendentes
              </span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(['pendentes', 'corrigidos', 'todos'] as const).map((stFilter) => (
                <button
                  key={stFilter}
                  onClick={() => setCorrectionsStatusFilter(stFilter)}
                  className={`px-3 py-1.5 rounded-xl font-bold uppercase text-[10px] transition ${
                    correctionsStatusFilter === stFilter
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {stFilter}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar por aluno ou tarefa..."
                value={correctionsSearch}
                onChange={(e) => setCorrectionsSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
            <div className="overflow-x-auto subtle-scrollbar">
            <table className="w-full text-left min-w-[700px]">
              <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3">Aluno</th>
                  <th className="p-3">Exercício / Tarefa</th>
                  <th className="p-3">Arquivo Enviado</th>
                  <th className="p-3">Data Envio</th>
                  <th className="p-3">Nota Atribuída</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredSubmissions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      Nenhuma entrega de exercício encontrada.
                    </td>
                  </tr>
                ) : (
                  filteredSubmissions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50 transition">
                      <td className="p-3 font-bold text-slate-900">{sub.studentName}</td>
                      <td className="p-3 font-medium text-slate-800">{sub.assignmentTitle}</td>
                      <td className="p-3">
                        <button
                          onClick={() => setPreviewingSubmission(sub)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-indigo-50 text-indigo-700 border border-slate-300 rounded-lg font-bold flex items-center gap-1.5 transition"
                        >
                          <Eye className="w-3.5 h-3.5 text-indigo-600" />
                          <span>{sub.fileName || 'documento_exercicio.pdf'}</span>
                        </button>
                      </td>
                      <td className="p-3 font-mono text-slate-500">{sub.submittedAt}</td>
                      <td className="p-3 font-mono font-bold text-slate-900">
                        {sub.score !== undefined ? `${sub.score.toFixed(1)} / 10` : '-'}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                            sub.status === 'Corrigido'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {sub.status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => handleOpenGradeModal(sub)}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold transition shadow-2xs"
                        >
                          {sub.status === 'Corrigido' ? 'Alterar Nota' : 'Avaliar & Dar Nota'}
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

      {/* TAB 4: MEUS ALUNOS */}
      {activeTab === 4 && (
        <div className="space-y-4 text-xs">
          {/* Header & Filters Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-600" />
                  <span>Meus Alunos</span>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-mono font-bold">
                    {filteredMyStudents.length}
                  </span>
                </h3>
                <p className="text-slate-500 text-[11px]">
                  Filtre por turma, pesquise por nome/CPF e alterne entre visualização em Cards ou Lista
                </p>
              </div>

              {/* View Mode Toggle: Cards vs Lista */}
              <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setMyStudentsViewMode('cards')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                    myStudentsViewMode === 'cards'
                      ? 'bg-white text-indigo-600 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMyStudentsViewMode('lista')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                    myStudentsViewMode === 'lista'
                      ? 'bg-white text-indigo-600 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Lista</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="sm:w-72">
                <label className="sr-only">Filtrar por turma</label>
                <select
                  value={myStudentsClassFilter}
                  onChange={(e) => setMyStudentsClassFilter(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="todas">Todas as Turmas Visíveis ({filteredMyStudents.length} alunos)</option>
                  {visibleClasses.map((cls) => {
                    const count = students.filter(
                      (s) => s.classId === cls.id || cls.enrolledStudentIds.includes(s.id)
                    ).length;
                    return (
                      <option key={cls.id} value={cls.id}>
                        {cls.name} — {cls.courseName} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar aluno por nome, CPF, telefone ou curso..."
                  value={myStudentsSearch}
                  onChange={(e) => setMyStudentsSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                />
              </div>
            </div>
          </div>

          {filteredMyStudents.length === 0 ? (
            <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-400">
              Nenhum aluno encontrado para esta turma ou filtro.
            </div>
          ) : myStudentsViewMode === 'cards' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {filteredMyStudents.map((st) => {
                const stClass = classes.find(
                  (c) => c.id === st.classId || c.enrolledStudentIds.includes(st.id)
                );
                return (
                  <div
                    key={st.id}
                    className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between hover:border-indigo-200 transition"
                  >
                    <div className="flex items-start space-x-3">
                      <img
                        src={
                          st.photoUrl ||
                          `https://ui-avatars.com/api/?name=${encodeURIComponent(st.name)}&background=4f46e5&color=fff`
                        }
                        alt={st.name}
                        className="w-11 h-11 rounded-full object-cover border shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className="font-bold text-slate-900 text-xs truncate">{st.name}</h4>
                        {st.cpf && (
                          <p className="text-[10px] text-slate-500 font-mono truncate">CPF: {st.cpf}</p>
                        )}
                        <p className="text-[10px] text-indigo-600 font-semibold truncate">
                          {st.individualCourseName || stClass?.courseName || st.courseName}
                        </p>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                            {stClass?.name || st.className || 'Sem turma'}
                          </span>
                          {st.status === 'Suspenso' && (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[10px]">
                              Suspenso (Inadimplência)
                            </span>
                          )}
                          {st.status === 'Cancelado' && (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px]">
                              Cancelado
                            </span>
                          )}
                          {st.currentModule && (
                            <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium text-[10px] truncate max-w-[160px]">
                              {st.currentModule}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                      <div className="min-w-0 text-slate-500 font-medium truncate">
                        <span className="font-mono">{st.phone || st.email || '—'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenStudentDetails(st)}
                        className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-lg transition whitespace-nowrap shrink-0"
                      >
                        Ver Ficha Completa
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto subtle-scrollbar">
                <table className="w-full text-left min-w-[640px]">
                  <thead className="bg-slate-50 text-slate-600 text-[10.5px] uppercase font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3.5">Aluno</th>
                      <th className="p-3.5">Turma</th>
                      <th className="p-3.5">Curso & Módulo</th>
                      <th className="p-3.5">Contato</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMyStudents.map((st) => {
                      const stClass = classes.find(
                        (c) => c.id === st.classId || c.enrolledStudentIds.includes(st.id)
                      );
                      return (
                        <tr key={st.id} className="hover:bg-slate-50/80 transition">
                          <td className="p-3.5">
                            <div className="flex items-center gap-2.5">
                              <img
                                src={
                                  st.photoUrl ||
                                  `https://ui-avatars.com/api/?name=${encodeURIComponent(st.name)}&background=4f46e5&color=fff`
                                }
                                alt={st.name}
                                className="w-8 h-8 rounded-full object-cover border shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 truncate">{st.name}</p>
                                {st.cpf && (
                                  <p className="text-[10px] text-slate-500 font-mono">CPF: {st.cpf}</p>
                                )}
                                {st.phone && (
                                  <p className="text-[10px] text-slate-400 font-mono">{st.phone}</p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="p-3.5">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10.5px] whitespace-nowrap">
                              {stClass?.name || st.className || 'Sem turma'}
                            </span>
                          </td>
                          <td className="p-3.5">
                            <p className="font-semibold text-indigo-700">
                              {st.individualCourseName || stClass?.courseName || st.courseName}
                            </p>
                            {st.currentModule && (
                              <p className="text-[10px] text-slate-500">{st.currentModule}</p>
                            )}
                          </td>
                          <td className="p-3.5 font-mono text-slate-600 text-[11px]">
                            {st.phone || st.email || '—'}
                          </td>
                          <td className="p-3.5">
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                                st.status === 'Ativo'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : st.status === 'Suspenso'
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                  : st.status === 'Cancelado'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {st.status || 'Ativo'}
                            </span>
                          </td>
                          <td className="p-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => onOpenStudentDetails(st)}
                              className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-lg transition whitespace-nowrap"
                            >
                              Ver Ficha
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: OCORRÊNCIAS PEDAGÓGICAS CATEGORIZADAS */}
      {activeTab === 5 && (
        <div className="space-y-5 text-xs">
          <div className="bg-gradient-to-r from-slate-900 to-rose-950 text-white p-5 rounded-2xl shadow-md flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-base">Central de Ocorrências Pedagógicas & Disciplinares</h3>
              <p className="text-slate-300 text-xs">
                Classificadas em Pedagógicas (aprendizagem), Comportamentais e Disciplinares (encaminhadas à Direção).
              </p>
            </div>
            <button
              onClick={() => setShowAddOccModal(true)}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold shadow transition flex items-center gap-1.5"
            >
              <PlusCircle className="w-4 h-4" />
              <span>+ Registrar Ocorrência</span>
            </button>
          </div>

          {/* Category Filter */}
          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pr-2">Categorias:</span>
            {(['todas', 'Pedagógica', 'Comportamental', 'Disciplinar'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setOccCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-xl font-bold uppercase text-[10px] transition ${
                  occCategoryFilter === cat
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filteredOccurrences.length === 0 ? (
              <div className="p-8 text-center text-slate-400 bg-white rounded-2xl border border-slate-200">
                Nenhuma ocorrência registrada nesta categoria.
              </div>
            ) : (
              filteredOccurrences.map((occ) => (
                <div key={occ.id} className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded font-black text-[10px] uppercase border ${
                          occ.category === 'Disciplinar'
                            ? 'bg-rose-100 text-rose-800 border-rose-200'
                            : occ.category === 'Comportamental'
                            ? 'bg-amber-100 text-amber-800 border-amber-200'
                            : 'bg-indigo-100 text-indigo-800 border-indigo-200'
                        }`}
                      >
                        {occ.category || 'Pedagógica'}
                      </span>
                      <h4 className="font-bold text-slate-900 text-sm">{occ.title}</h4>
                    </div>

                    <div className="flex items-center gap-2">
                      {occ.showInParentsPortalAndHistory && (
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[10px] font-bold">
                          👁️ Visível aos Pais
                        </span>
                      )}
                      <span className="text-slate-400 font-mono text-xs">{occ.date}</span>
                    </div>
                  </div>

                  <p className="text-slate-700 leading-relaxed font-medium">{occ.description}</p>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Aluno: <strong className="text-slate-900">{occ.studentName}</strong> ({occ.className})</span>
                    <span>Registrado por: <strong>{occ.registeredBy}</strong></span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 6: CENTRAL DE PENDÊNCIAS & ALERTAS */}
      {activeTab === 6 && (
        <PedagogicalAlertsTab
          currentUser={currentUser}
          scopedClassIds={scopedClassIdsForCompliance}
          onJumpToTab={(targetTab, classId, _sourceDocId, studentId) => {
            if (classId) setSelectedClassId(classId);
            if (targetTab === 7 && studentId) {
              setPpiSuggestedStudentId(studentId);
            } else {
              setPpiSuggestedStudentId(undefined);
            }
            setActiveTab(targetTab);
          }}
        />
      )}

      {/* TAB 7: PPI & PLANOS DE AULA */}
      {activeTab === 7 && (
        <PedagogicalDocsTab
          currentUser={currentUser}
          scopedClassIds={scopedClassIdsForCompliance}
          initialStudentIdForPpi={ppiSuggestedStudentId}
        />
      )}

      {/* MODAL 1: REGISTRAR AULA (SUBTAB 3 FIX) */}
      {showAddLogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-base text-slate-900">Registrar Nova Aula Ministrada</h3>
              <button onClick={() => setShowAddLogModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <form onSubmit={handleSaveLog} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Data da Aula *</label>
                  <input
                    type="date"
                    required
                    value={logDate}
                    onChange={(e) => setLogDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none font-bold font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Módulo</label>
                  <input
                    type="text"
                    list="registered-modules-list"
                    placeholder="Ex: Módulo 1..."
                    value={logModule}
                    onChange={(e) => setLogModule(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tópico Principal da Aula *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Unit 7: Past Simple - Regular Verbs"
                  value={logTopic}
                  onChange={(e) => setLogTopic(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none font-semibold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Resumo das Atividades Executadas *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Explique o conteúdo ministrado e exercícios realizados..."
                  value={logSummary}
                  onChange={(e) => setLogSummary(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Justificativa da Aula / Alteração / Observações
                </label>
                <textarea
                  rows={2}
                  placeholder="Ex: Reposição de aula, adaptação de conteúdo, motivo de reagendamento..."
                  value={logJustification}
                  onChange={(e) => setLogJustification(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none bg-amber-50/40"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Lição de Casa (Homework)</label>
                <input
                  type="text"
                  placeholder="Ex: Student Book páginas 54 e 55, exercícios 1 a 4"
                  value={logHomework}
                  onChange={(e) => setLogHomework(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddLogModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs"
                >
                  Salvar Registro de Aula
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: VISUALIZADOR DE DOCUMENTO DO ALUNO (CORREÇÃO) */}
      {previewingSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  📄 Arquivo Enviado pelo Aluno: {previewingSubmission.studentName}
                </h3>
                <p className="text-xs text-indigo-600 font-semibold">{previewingSubmission.assignmentTitle}</p>
              </div>
              <button onClick={() => setPreviewingSubmission(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <div className="p-6 bg-slate-900 rounded-2xl text-white space-y-4">
              <div className="flex items-center justify-between p-3 bg-slate-800 rounded-xl border border-slate-700">
                <span className="font-bold font-mono text-xs">{previewingSubmission.fileName || 'exercicio_resolvido.pdf'}</span>
                {previewingSubmission.fileUrl && previewingSubmission.fileUrl !== '#' ? (
                  <a
                    href={previewingSubmission.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 rounded text-[11px] font-bold flex items-center gap-1 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir no Google Drive</span>
                  </a>
                ) : (
                  <span className="px-2 py-0.5 bg-blue-500/30 text-blue-300 rounded text-[10px] font-bold uppercase">
                    Drive /Correcoes
                  </span>
                )}
              </div>

              <div className="p-4 bg-white/10 rounded-xl border border-white/10 text-xs space-y-2">
                <span className="font-bold text-indigo-300 block uppercase text-[10px]">Conteúdo da Resposta / Transcrição:</span>
                <p className="text-slate-200 italic leading-relaxed">
                  "{previewingSubmission.textContent || 'O estudante enviou o arquivo completo em PDF com a resolução dos exercícios do Módulo. Documento analisado pela ferramenta.'}"
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setPreviewingSubmission(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs"
              >
                Fechar Visualizador
              </button>
              <button
                onClick={() => {
                  const sub = previewingSubmission;
                  setPreviewingSubmission(null);
                  handleOpenGradeModal(sub);
                }}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-xs"
              >
                Atribuir Nota Agora
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: AVALIAR SUBMISSÃO DO ALUNO */}
      {selectedSubmissionToGrade && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="font-bold text-base text-slate-900">Avaliar Exercício do Aluno</h3>
                <p className="text-xs text-emerald-600 font-semibold">{selectedSubmissionToGrade.studentName}</p>
              </div>
              <button onClick={() => setSelectedSubmissionToGrade(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <form onSubmit={handleSaveSubmissionGrade} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nota Atribuída (0 a 10) *</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="10"
                  required
                  value={gradeInputScore}
                  onChange={(e) => setGradeInputScore(Number(e.target.value))}
                  className="w-32 border border-slate-300 rounded-lg p-2 font-bold font-mono text-base outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Parecer / Feedback Pedagógico *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Ex: Excelente argumentação e vocabulário! Preste atenção na concordância..."
                  value={gradeInputFeedback}
                  onChange={(e) => setGradeInputFeedback(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 font-medium">
                ⚡ <strong>Consolidação Automática:</strong> Ao salvar, a nota deste exercício será somada às anteriores e calculará a média geral de exercícios na ficha do aluno.
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedSubmissionToGrade(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-xs flex items-center space-x-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>Salvar Avaliação & Devolver Nota</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: PUBLICAÇÃO DE EXERCÍCIO */}
      {showAddAssignmentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-base text-slate-900">Publicar Exercício / Prova para a Turma</h3>
              <button onClick={() => setShowAddAssignmentModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <form onSubmit={handleSaveAssignment} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Turma Destino *</label>
                  <select
                    value={asgClassId}
                    onChange={(e) => setAsgClassId(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Disciplina / Matéria</label>
                  <select
                    value={asgSubjectId}
                    onChange={(e) => setAsgSubjectId(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold"
                  >
                    {classSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                    <option value="">Módulo Geral / Sem Matéria</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Título do Exercício ou Avaliação *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Exercício 05: Apresentação de Diálogos & Verbos"
                  value={asgTitle}
                  onChange={(e) => setAsgTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 font-semibold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Instruções e Enunciado *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Explique o que o aluno deve fazer, critérios de pontuação e referências do livro..."
                  value={asgDesc}
                  onChange={(e) => setAsgDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Data Limite de Entrega *</label>
                  <input
                    type="date"
                    required
                    value={asgDueDate}
                    onChange={(e) => setAsgDueDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 font-semibold font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nota Máxima</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={asgMaxScore}
                    onChange={(e) => setAsgMaxScore(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2.5 font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-semibold text-slate-700">Material de Apoio (Drive /Exercicios)</label>
                  <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded-full">
                    PDF, DOCX, XLSX, PPTX, PNG, JPEG
                  </span>
                </div>

                <input
                  type="file"
                  ref={exerciseFileInputRef}
                  accept=".pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation,image/png,image/jpeg"
                  onChange={handleFileUploadToDrive}
                  className="hidden"
                />

                <div className="p-3 border-2 border-dashed border-slate-200 hover:border-indigo-400 rounded-xl bg-slate-50 transition text-center space-y-2">
                  {asgUploading ? (
                    <div className="py-2 flex items-center justify-center gap-2 text-indigo-600">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span className="font-semibold text-xs">Sincronizando com a pasta Google Drive /exercicios...</span>
                    </div>
                  ) : asgAttachmentName ? (
                    <div className="flex items-center justify-between bg-white p-2.5 rounded-lg border border-indigo-100 shadow-2xs">
                      <div className="flex items-center gap-2 overflow-hidden text-left">
                        <Paperclip className="w-4 h-4 text-indigo-600 shrink-0" />
                        <div className="truncate">
                          <p className="font-bold text-slate-800 truncate">{asgAttachmentName}</p>
                          <p className="text-[10px] text-emerald-600 font-semibold">
                            {asgAttachmentUrl && asgAttachmentUrl !== '#' ? '✓ Pronto no Google Drive' : '✓ Arquivo anexado'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {asgAttachmentUrl && asgAttachmentUrl !== '#' && (
                          <a
                            href={asgAttachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg text-[10px] font-bold"
                            title="Abrir no Google Drive"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setAsgAttachmentName('');
                            setAsgAttachmentUrl('');
                          }}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg text-[10px]"
                          title="Remover anexo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="py-1">
                      <button
                        type="button"
                        onClick={() => exerciseFileInputRef.current?.click()}
                        className="px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-indigo-50 hover:border-indigo-300 text-indigo-700 rounded-lg font-bold text-xs shadow-2xs inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Escolher Arquivo para o Google Drive</span>
                      </button>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Ou digite o nome do arquivo abaixo se já estiver no Drive
                      </p>
                    </div>
                  )}

                  {!asgUploading && (
                    <input
                      type="text"
                      placeholder="Nome do arquivo (ex: apostila_modulo_03.pdf)"
                      value={asgAttachmentName}
                      onChange={(e) => setAsgAttachmentName(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs font-mono"
                    />
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button type="button" onClick={() => setShowAddAssignmentModal(false)} className="px-4 py-2 border border-slate-300 rounded-xl">
                  Cancelar
                </button>
                <button type="submit" className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs">
                  Publicar Exercício
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4B: PUBLICAR APOSTILA / MATERIAL DE ESTUDO */}
      {showAddMaterialModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-base text-slate-900">Publicar Apostila ou Material (Drive /Apostilas)</h3>
              <button onClick={() => setShowAddMaterialModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <form onSubmit={handleSaveStudyMaterial} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Turma Destino *</label>
                  <select
                    value={matClassId}
                    onChange={(e) => setMatClassId(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tipo de Mídia</label>
                  <select
                    value={matFileType}
                    onChange={(e) => setMatFileType(e.target.value as StudyMaterial['fileType'])}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold"
                  >
                    <option value="PDF">Apostila / PDF / Slides</option>
                    <option value="Audio">Áudio / Listening</option>
                    <option value="Video">Vídeo / Aula Gravada</option>
                    <option value="Link">Link / Recurso Externo</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Título da Apostila / Material *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Apostila Completa Módulo 02 - Gramática & Diálogos"
                  value={matTitle}
                  onChange={(e) => setMatTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 font-semibold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Resumo / Conteúdo</label>
                <textarea
                  rows={2}
                  placeholder="Breve descrição do conteúdo para orientar o aluno..."
                  value={matDesc}
                  onChange={(e) => setMatDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Arquivo da Apostila (salvo em /apostilas offline &amp; Drive)
                </label>
                <input
                  type="file"
                  ref={materialFileInputRef}
                  accept=".pdf,.docx,.pptx,.xlsx,.mp3,.mp4,.png,.jpg,.jpeg"
                  onChange={handleUploadStudyMaterialToDrive}
                  className="hidden"
                />
                <div className="p-3 border-2 border-dashed border-slate-200 hover:border-emerald-400 rounded-xl bg-slate-50 text-center space-y-2">
                  {matUploading ? (
                    <div className="py-2 flex items-center justify-center gap-2 text-emerald-700">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span className="font-semibold">Salvando apostila na pasta /apostilas...</span>
                    </div>
                  ) : matFileUrl ? (
                    <div className="flex items-center justify-between bg-white p-2.5 rounded-lg border border-emerald-200">
                      <span className="font-semibold text-slate-800 truncate">
                        ✓ {matFileName || matTitle || 'Arquivo anexado'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setMatFileName('');
                          setMatFileUrl('');
                          setMatDownloadUrl('');
                          setMatDriveFileId('');
                        }}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => materialFileInputRef.current?.click()}
                      className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-emerald-50 hover:border-emerald-300 text-emerald-700 rounded-lg font-bold inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Selecionar Apostila / PDF para Upload</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddMaterialModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-xs"
                >
                  Publicar Apostila
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: REGISTRAR OCORRÊNCIA CATEGORIZADA */}
      {showAddOccModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-base text-slate-900">Registrar Ocorrência Pedagógica / Disciplinar</h3>
              <button onClick={() => setShowAddOccModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const student = students.find((s) => s.id === occStudentId);
                const cls = classes.find((c) => c.id === occClassId);
                if (!student || !cls || !occTitle || !occDesc) return;

                onAddOccurrence({
                  studentId: student.id,
                  studentName: student.name,
                  classId: cls.id,
                  className: cls.name,
                  date: new Date().toISOString().split('T')[0],
                  category: occCategory,
                  type: occType,
                  severity: occSeverity,
                  title: occTitle,
                  description: occDesc,
                  registeredBy: currentUser.name,
                  notifiedParents: occShowParentsAndHistory,
                  showInParentsPortalAndHistory: occShowParentsAndHistory,
                });

                setOccTitle('');
                setOccDesc('');
                setShowAddOccModal(false);
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Turma *</label>
                  <select
                    value={occClassId}
                    onChange={(e) => {
                      setOccClassId(e.target.value);
                      const matchingStudents = students.filter((s) => s.classId === e.target.value);
                      if (matchingStudents[0]) setOccStudentId(matchingStudents[0].id);
                    }}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Aluno *</label>
                  <select
                    value={occStudentId}
                    onChange={(e) => setOccStudentId(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.className})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Category Selector */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Categoria da Ocorrência *</label>
                <select
                  value={occCategory}
                  onChange={(e) => setOccCategory(e.target.value as any)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                >
                  <option value="Pedagógica">📘 Pedagógica (Dificuldades ou Méritos na Aprendizagem)</option>
                  <option value="Comportamental">🟧 Comportamental (Bons e Maus Comportamentos)</option>
                  <option value="Disciplinar">📕 Disciplinar (Encaminhada do Professor para a Direção)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tipo de Registro *</label>
                  <select
                    value={occType}
                    onChange={(e) => setOccType(e.target.value as any)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="Elogio">Elogio / Destaque</option>
                    <option value="Advertência">Advertência Disciplinar</option>
                    <option value="Atraso">Atraso Recorrente</option>
                    <option value="Dificuldade de Aprendizagem">Dificuldade de Aprendizagem</option>
                    <option value="Atendimento aos Pais">Atendimento aos Pais</option>
                    <option value="Outro">Outro</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Gravidade</label>
                  <select
                    value={occSeverity}
                    onChange={(e) => setOccSeverity(e.target.value as any)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="baixa">Baixa (Informativo)</option>
                    <option value="média">Média (Atenção)</option>
                    <option value="alta">Alta (Crítico / Encaminhado)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Título da Ocorrência *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Excelente participação na atividade prática do módulo"
                  value={occTitle}
                  onChange={(e) => setOccTitle(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Relato Detalhado dos Fatos *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Descreva o ocorrido e orientações fornecidas ao estudante..."
                  value={occDesc}
                  onChange={(e) => setOccDesc(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              {/* Checkbox for Student History and Parent Portal */}
              <div className="flex items-center space-x-2 pt-2 bg-indigo-50/70 p-3 rounded-xl border border-indigo-100">
                <input
                  type="checkbox"
                  id="showParentsHistoryCheck"
                  checked={occShowParentsAndHistory}
                  onChange={(e) => setOccShowParentsAndHistory(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4 cursor-pointer"
                />
                <label htmlFor="showParentsHistoryCheck" className="text-slate-800 font-bold text-xs cursor-pointer">
                  Exibir no Histórico do Aluno e no Portal dos Pais
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAddOccModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold shadow-xs"
                >
                  Salvar Ocorrência
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: NOVA DISCIPLINA / MÓDULO */}
      {showAddSubjectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Cadastrar Nova Disciplina / Módulo</h3>
                  <p className="text-xs text-slate-500">Adicione uma matéria para a grade do curso</p>
                </div>
              </div>
              <button
                onClick={() => setShowAddSubjectModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveSubject} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Curso Vinculado</label>
                <input
                  type="text"
                  disabled
                  value={selectedClass?.courseName || 'Curso Geral'}
                  className="w-full p-2.5 bg-slate-100 border border-slate-200 rounded-xl font-bold text-slate-700 cursor-not-allowed"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Nome do Módulo / Disciplina *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Excel Avançado & Fórmulas"
                    value={subjectName}
                    onChange={(e) => setSubjectName(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-semibold outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Código / Sigla</label>
                  <input
                    type="text"
                    placeholder="Ex: MOD-EXC"
                    value={subjectCode}
                    onChange={(e) => setSubjectCode(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono uppercase font-semibold outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Carga Horária (Horas/Aula)</label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={subjectWorkload}
                  onChange={(e) => setSubjectWorkload(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-mono font-semibold outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ementa / Descrição do Módulo</label>
                <textarea
                  rows={3}
                  placeholder="Descreva os tópicos do módulo e objetivos pedagógicos..."
                  value={subjectDesc}
                  onChange={(e) => setSubjectDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddSubjectModal(false)}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs flex items-center space-x-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>Salvar Disciplina</span>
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
