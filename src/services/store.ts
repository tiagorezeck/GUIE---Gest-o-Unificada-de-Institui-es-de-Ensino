import { useState, useEffect } from 'react';
import {
  Student,
  ClassItem,
  Course,
  Teacher,
  Room,
  PreEnrollment,
  Billet,
  Transaction,
  Contract,
  AttendanceRecord,
  GradeRecord,
  LessonLog,
  StudyMaterial,
  SchoolAnnouncement,
  NotificationItem,
  SchoolInfo,
  UserProfile,
  DocumentRequest,
  NotificationLog,
  Lead,
  LeadInteraction,
  LeadStage,
  MarketingCampaign,
  PedagogicalOccurrence,
  CourseSubject,
  CourseAssignment,
  StudentSubmission,
  ContractDocument,
  FinancialAccount,
  PlanoContaItem,
  MetaFinanceira,
  ContractTemplate,
  ContractTemplateVersion,
  SchoolRepresentative,
  SchoolCalendarEvent,
  Colaborador,
  PontoRecord,
  OcorrenciaRH,
  CargoRH,
  PontoPausa,
  UserAccount,
  InviteLinkRecord,
} from '../types';
import {
  INITIAL_ATTENDANCE,
  INITIAL_BILLETS,
  INITIAL_CLASSES,
  INITIAL_CONTRACTS,
  INITIAL_COURSES,
  INITIAL_GRADES,
  INITIAL_LESSON_LOGS,
  INITIAL_STUDY_MATERIALS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PROFILES,
  INITIAL_PRE_ENROLLMENTS,
  INITIAL_ROOMS,
  INITIAL_SCHOOL_INFO,
  INITIAL_STUDENTS,
  INITIAL_TEACHERS,
  INITIAL_TRANSACTIONS,
  INITIAL_DOCUMENT_REQUESTS,
  INITIAL_NOTIFICATION_LOGS,
  INITIAL_LEADS,
  INITIAL_CAMPAIGNS,
  INITIAL_OCCURRENCES,
  INITIAL_SUBJECTS,
  INITIAL_ASSIGNMENTS,
  INITIAL_SUBMISSIONS,
  INITIAL_CONTRACT_DOCS,
  INITIAL_FINANCIAL_ACCOUNTS,
  INITIAL_PLANO_CONTAS,
  INITIAL_METAS_FINANCEIRAS,
  INITIAL_CONTRACT_TEMPLATES,
  INITIAL_CONTRACT_TEMPLATE_VERSIONS,
  INITIAL_REPRESENTATIVES,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_COLABORADORES,
  INITIAL_CARGOS_RH,
  INITIAL_PONTOS,
  INITIAL_OCORRENCIAS_RH,
} from './mockData';
import {
  fetchFromGoogleDrive,
  hydrateRuntimeConfig,
  isCloudActive,
  pushToGoogleDrive,
  saveDriveConfig,
} from './driveDatabase';
import {
  initOfflineConnectivityWatcher,
  markDatabaseSyncDirty,
  PatchRecordTarget,
  registerOfflineSyncBridge,
  scheduleDatabaseSnapshotMirror,
} from './offlineStorage';

const PREFIX = 'sistema_escolar_v2_';

const PERSISTED_COLLECTIONS = [
  'schoolInfo',
  'courses',
  'teachers',
  'rooms',
  'classes',
  'students',
  'preEnrollments',
  'billets',
  'transactions',
  'contracts',
  'attendance',
  'grades',
  'lessonLogs',
  'studyMaterials',
  'announcements',
  'notifications',
  'documentRequests',
  'notificationLogs',
  'leads',
  'campaigns',
  'occurrences',
  'subjects',
  'assignments',
  'submissions',
  'contractDocs',
  'financialAccounts',
  'planoContas',
  'metasFinanceiras',
  'contractTemplates',
  'contractTemplateVersions',
  'schoolRepresentatives',
  'events',
  'colaboradores',
  'cargosRH',
  'pontos',
  'ocorrenciasRH',
  'userAccounts',
  'inviteLinks',
] as const;

export interface CloudSyncState {
  bootstrapping: boolean;
  loadedFromCloud: boolean;
  syncing: boolean;
  lastSyncTimestamp: number | null;
  lastError: string | null;
  source: string | null;
}

let cloudState: CloudSyncState = {
  bootstrapping: false,
  loadedFromCloud: false,
  syncing: false,
  lastSyncTimestamp: null,
  lastError: null,
  source: null,
};

let isApplyingCloudSnapshot = false;
let autoSyncTimer: ReturnType<typeof setTimeout> | null = null;
let bootstrapPromise: Promise<boolean> | null = null;

function getStored<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(PREFIX + key);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
}

function setStored<T>(key: string, value: T, skipAutoSync = false): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch (e) {
    console.error('Storage error', e);
  }
  if (key !== 'currentUser') {
    // Always mirror database_root.json locally (PC C:\... or mobile OPFS)
    scheduleDatabaseSnapshotMirror(buildSnapshotFromState());
  }
  if (!skipAutoSync && !isApplyingCloudSnapshot && key !== 'currentUser') {
    scheduleCloudAutoSync();
  }
}

function buildSnapshotFromState(): Record<string, any> {
  const snapshot: Record<string, any> = {};
  if (typeof state === 'undefined') return snapshot;
  for (const key of PERSISTED_COLLECTIONS) {
    snapshot[key] = (state as any)[key];
  }
  return snapshot;
}

function scheduleCloudAutoSync() {
  if (!isCloudActive()) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    markDatabaseSyncDirty(true);
    return;
  }
  if (autoSyncTimer) clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(() => {
    autoSyncTimer = null;
    SchoolStore.pushToCloud({ silent: true }).catch(() => {
      markDatabaseSyncDirty(true);
    });
  }, 350);
}

let state = {
  schoolInfo: getStored<SchoolInfo>('schoolInfo', INITIAL_SCHOOL_INFO),
  courses: getStored<Course[]>('courses', INITIAL_COURSES),
  teachers: getStored<Teacher[]>('teachers', INITIAL_TEACHERS),
  rooms: getStored<Room[]>('rooms', INITIAL_ROOMS),
  classes: getStored<ClassItem[]>('classes', INITIAL_CLASSES),
  students: getStored<Student[]>('students', INITIAL_STUDENTS),
  preEnrollments: getStored<PreEnrollment[]>('preEnrollments', INITIAL_PRE_ENROLLMENTS),
  billets: getStored<Billet[]>('billets', INITIAL_BILLETS),
  transactions: getStored<Transaction[]>('transactions', INITIAL_TRANSACTIONS),
  contracts: getStored<Contract[]>('contracts', INITIAL_CONTRACTS),
  attendance: getStored<AttendanceRecord[]>('attendance', INITIAL_ATTENDANCE),
  grades: getStored<GradeRecord[]>('grades', INITIAL_GRADES),
  lessonLogs: getStored<LessonLog[]>('lessonLogs', INITIAL_LESSON_LOGS),
  studyMaterials: getStored<StudyMaterial[]>('studyMaterials', INITIAL_STUDY_MATERIALS),
  announcements: getStored<SchoolAnnouncement[]>('announcements', INITIAL_ANNOUNCEMENTS),
  notifications: getStored<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS),
  documentRequests: getStored<DocumentRequest[]>('documentRequests', INITIAL_DOCUMENT_REQUESTS),
  notificationLogs: getStored<NotificationLog[]>('notificationLogs', INITIAL_NOTIFICATION_LOGS),
  leads: getStored<Lead[]>('leads', INITIAL_LEADS),
  campaigns: getStored<MarketingCampaign[]>('campaigns', INITIAL_CAMPAIGNS),
  occurrences: getStored<PedagogicalOccurrence[]>('occurrences', INITIAL_OCCURRENCES),
  subjects: getStored<CourseSubject[]>('subjects', INITIAL_SUBJECTS),
  assignments: getStored<CourseAssignment[]>('assignments', INITIAL_ASSIGNMENTS),
  submissions: getStored<StudentSubmission[]>('submissions', INITIAL_SUBMISSIONS),
  contractDocs: getStored<ContractDocument[]>('contractDocs', INITIAL_CONTRACT_DOCS),
  currentUser: getStored<UserProfile>('currentUser', INITIAL_PROFILES[0]),
  financialAccounts: getStored<FinancialAccount[]>('financialAccounts', INITIAL_FINANCIAL_ACCOUNTS),
  planoContas: getStored<PlanoContaItem[]>('planoContas', INITIAL_PLANO_CONTAS),
  metasFinanceiras: getStored<MetaFinanceira[]>('metasFinanceiras', INITIAL_METAS_FINANCEIRAS),
  contractTemplates: getStored<import('../types').ContractTemplate[]>('contractTemplates', INITIAL_CONTRACT_TEMPLATES),
  contractTemplateVersions: getStored<import('../types').ContractTemplateVersion[]>('contractTemplateVersions', INITIAL_CONTRACT_TEMPLATE_VERSIONS),
  schoolRepresentatives: getStored<import('../types').SchoolRepresentative[]>('schoolRepresentatives', INITIAL_REPRESENTATIVES),
  events: getStored<SchoolCalendarEvent[]>('events', INITIAL_CALENDAR_EVENTS),
  colaboradores: getStored<Colaborador[]>('colaboradores', INITIAL_COLABORADORES),
  cargosRH: getStored<CargoRH[]>('cargosRH', INITIAL_CARGOS_RH),
  pontos: getStored<PontoRecord[]>('pontos', INITIAL_PONTOS),
  ocorrenciasRH: getStored<OcorrenciaRH[]>('ocorrenciasRH', INITIAL_OCORRENCIAS_RH),
  userAccounts: getStored<UserAccount[]>('userAccounts', []),
  inviteLinks: getStored<InviteLinkRecord[]>('inviteLinks', []),
};

type Listener = () => void;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((listener) => listener());
}

export const SchoolStore = {
  get state() {
    return state;
  },

  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  resetDefaults() {
    state = {
      schoolInfo: INITIAL_SCHOOL_INFO,
      courses: INITIAL_COURSES,
      teachers: INITIAL_TEACHERS,
      rooms: INITIAL_ROOMS,
      classes: INITIAL_CLASSES,
      students: INITIAL_STUDENTS,
      preEnrollments: INITIAL_PRE_ENROLLMENTS,
      billets: INITIAL_BILLETS,
      transactions: INITIAL_TRANSACTIONS,
      contracts: INITIAL_CONTRACTS,
      attendance: INITIAL_ATTENDANCE,
      grades: INITIAL_GRADES,
      lessonLogs: INITIAL_LESSON_LOGS,
      studyMaterials: INITIAL_STUDY_MATERIALS,
      announcements: INITIAL_ANNOUNCEMENTS,
      notifications: INITIAL_NOTIFICATIONS,
      documentRequests: INITIAL_DOCUMENT_REQUESTS,
      notificationLogs: INITIAL_NOTIFICATION_LOGS,
      leads: INITIAL_LEADS,
      campaigns: INITIAL_CAMPAIGNS,
      occurrences: INITIAL_OCCURRENCES,
      subjects: INITIAL_SUBJECTS,
      assignments: INITIAL_ASSIGNMENTS,
      submissions: INITIAL_SUBMISSIONS,
      contractDocs: INITIAL_CONTRACT_DOCS,
      currentUser: INITIAL_PROFILES[0],
      financialAccounts: INITIAL_FINANCIAL_ACCOUNTS,
      planoContas: INITIAL_PLANO_CONTAS,
      metasFinanceiras: INITIAL_METAS_FINANCEIRAS,
      contractTemplates: INITIAL_CONTRACT_TEMPLATES,
      contractTemplateVersions: INITIAL_CONTRACT_TEMPLATE_VERSIONS,
      schoolRepresentatives: INITIAL_REPRESENTATIVES,
      events: INITIAL_CALENDAR_EVENTS,
      colaboradores: INITIAL_COLABORADORES,
      cargosRH: INITIAL_CARGOS_RH,
      pontos: INITIAL_PONTOS,
      ocorrenciasRH: INITIAL_OCORRENCIAS_RH,
      userAccounts: state.userAccounts || [],
      inviteLinks: state.inviteLinks || [],
    };

    Object.keys(state).forEach((k) => {
      setStored(k, (state as any)[k], true);
    });
    this.addNotification({
      title: 'Sistema Restaurado',
      message: 'Os dados foram redefinidos para os valores padrão.',
      type: 'info',
    });
    notify();
  },

  getCloudState(): CloudSyncState {
    return cloudState;
  },

  getFullDatabaseSnapshot(): Record<string, any> {
    const snapshot: Record<string, any> = {};
    for (const key of PERSISTED_COLLECTIONS) {
      snapshot[key] = (state as any)[key];
    }
    return snapshot;
  },

  applyDatabaseSnapshot(rawData: Record<string, any>): number {
    if (!rawData || typeof rawData !== 'object') return 0;
    isApplyingCloudSnapshot = true;
    let appliedCount = 0;
    try {
      for (const key of PERSISTED_COLLECTIONS) {
        const candidate = rawData[key] !== undefined ? rawData[key] : rawData[PREFIX + key];
        if (candidate !== undefined) {
          let parsed = candidate;
          if (typeof parsed === 'string') {
            try {
              parsed = JSON.parse(parsed);
            } catch {
              // keep raw if not JSON
            }
          }
          if (parsed !== undefined && parsed !== null) {
            (state as any)[key] = parsed;
            setStored(key, parsed, true);
            appliedCount++;
          }
        }
      }
      if (appliedCount > 0) {
        notify();
      }
    } finally {
      isApplyingCloudSnapshot = false;
    }
    return appliedCount;
  },

  patchRecordMediaUrl(
    target: PatchRecordTarget,
    fileUrl: string,
    downloadUrl?: string,
    driveFileId?: string
  ) {
    if (target.collection === 'schoolInfo') {
      state.schoolInfo = { ...state.schoolInfo, [target.field]: fileUrl };
      setStored('schoolInfo', state.schoolInfo, true);
      notify();
      return;
    }

    const arr = (state as any)[target.collection];
    if (!Array.isArray(arr)) return;

    let changed = false;
    const updated = arr.map((item: any) => {
      if (item && item.id === target.recordId) {
        changed = true;
        const patch: Record<string, any> = { [target.field]: fileUrl };
        if (target.downloadField && downloadUrl) {
          patch[target.downloadField] = downloadUrl;
        }
        if (target.driveFileIdField && driveFileId) {
          patch[target.driveFileIdField] = driveFileId;
        }
        return { ...item, ...patch };
      }
      return item;
    });

    if (changed) {
      (state as any)[target.collection] = updated;
      setStored(target.collection, updated, true);
      notify();
    }
  },

  async bootstrapFromCloud(): Promise<boolean> {
    if (bootstrapPromise) return bootstrapPromise;

    bootstrapPromise = (async () => {
      await hydrateRuntimeConfig();
      scheduleDatabaseSnapshotMirror(this.getFullDatabaseSnapshot());
      if (!isCloudActive()) {
        return false;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return false;
      }

      cloudState = { ...cloudState, bootstrapping: true, lastError: null };
      notify();

      try {
        const res = await fetchFromGoogleDrive(undefined, undefined, { nocache: false });
        const cloudData = res?.data;
        if (cloudData && typeof cloudData === 'object' && Object.keys(cloudData).length > 0) {
          this.applyDatabaseSnapshot(cloudData);
        }
        cloudState = {
          bootstrapping: false,
          loadedFromCloud: true,
          syncing: false,
          lastSyncTimestamp: Date.now(),
          lastError: null,
          source: res?.source || 'cloud',
        };
        notify();
        return true;
      } catch (err: any) {
        cloudState = {
          ...cloudState,
          bootstrapping: false,
          syncing: false,
          lastError: err?.message || 'Erro ao hidratar banco da nuvem.',
        };
        saveDriveConfig({ syncStatus: 'error', lastMessage: cloudState.lastError || undefined });
        notify();
        return false;
      }
    })();

    return bootstrapPromise;
  },

  async pushToCloud(options?: { silent?: boolean }): Promise<any> {
    if (!isCloudActive() && options?.silent) return null;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      markDatabaseSyncDirty(true);
      if (options?.silent) return null;
      throw new Error('Sem conexão com a internet. Dados salvos na pasta local e marcados para envio automático.');
    }

    cloudState = { ...cloudState, syncing: true, lastError: null };
    notify();

    try {
      const snapshot = this.getFullDatabaseSnapshot();
      const res = await pushToGoogleDrive(undefined, snapshot, undefined);
      markDatabaseSyncDirty(false);
      cloudState = {
        ...cloudState,
        syncing: false,
        loadedFromCloud: true,
        lastSyncTimestamp: Date.now(),
        lastError: null,
        source: 'cloud-push',
      };
      notify();
      return res;
    } catch (err: any) {
      const msg = err?.message || 'Erro ao enviar banco de dados para o Google Drive.';
      markDatabaseSyncDirty(true);
      cloudState = { ...cloudState, syncing: false, lastError: msg };
      saveDriveConfig({ syncStatus: 'error', lastMessage: msg });
      notify();
      if (!options?.silent) throw err;
      return null;
    }
  },

  async pullFromCloud(nocache = true): Promise<any> {
    cloudState = { ...cloudState, syncing: true, lastError: null };
    notify();

    try {
      const res = await fetchFromGoogleDrive(undefined, undefined, { nocache });
      const cloudData = res?.data;
      let appliedCount = 0;
      if (cloudData && typeof cloudData === 'object') {
        appliedCount = this.applyDatabaseSnapshot(cloudData);
      }
      cloudState = {
        bootstrapping: false,
        loadedFromCloud: true,
        syncing: false,
        lastSyncTimestamp: Date.now(),
        lastError: null,
        source: res?.source || 'drive-json',
      };
      notify();
      return { ...res, appliedCount };
    } catch (err: any) {
      const msg = err?.message || 'Erro ao puxar dados do Google Drive.';
      cloudState = { ...cloudState, syncing: false, lastError: msg };
      saveDriveConfig({ syncStatus: 'error', lastMessage: msg });
      notify();
      throw err;
    }
  },

  setCurrentUser(user: UserProfile) {
    state.currentUser = user;
    setStored('currentUser', user);
    notify();
  },

  setAuthCollections(
    payload: { userAccounts?: UserAccount[]; inviteLinks?: InviteLinkRecord[] },
    skipCloudSync = true
  ) {
    if (Array.isArray(payload.userAccounts)) {
      state.userAccounts = payload.userAccounts.map((acc: any) => {
        const { passwordHash: _ignored, ...safe } = acc || {};
        return safe as UserAccount;
      });
      setStored('userAccounts', state.userAccounts, skipCloudSync);
    }
    if (Array.isArray(payload.inviteLinks)) {
      state.inviteLinks = payload.inviteLinks;
      setStored('inviteLinks', state.inviteLinks, skipCloudSync);
    }
    notify();
  },

  updateSchoolInfo(info: Partial<SchoolInfo>) {
    state.schoolInfo = { ...state.schoolInfo, ...info };
    setStored('schoolInfo', state.schoolInfo);
    notify();
  },

  addStudent(studentData: Omit<Student, 'id' | 'academicHistory'>): Student {
    const id = 'student-' + Date.now();
    const newStudent: Student = {
      ...studentData,
      id,
      academicHistory: [
        {
          semester: '2026.1',
          courseName: studentData.courseName,
          finalGrade: 0,
          attendancePercentage: 100,
          status: 'Em curso',
        },
      ],
    };

    state.students = [newStudent, ...state.students];
    setStored('students', state.students);

    if (studentData.classId) {
      this.addStudentToClass(studentData.classId, id);
    }

    // Auto generate contract and billets
    const contractNum = 'CTR-2026-' + Math.floor(1000 + Math.random() * 9000);
    const newContract: Contract = {
      id: 'ct-' + Date.now(),
      contractNumber: contractNum,
      studentId: id,
      studentName: newStudent.name,
      studentCpf: newStudent.cpf,
      courseName: newStudent.courseName,
      className: newStudent.className,
      totalAmount: newStudent.monthlyFee * 12,
      installments: 12,
      installmentValue: newStudent.monthlyFee,
      startDate: newStudent.enrollmentDate,
      endDate: '2026-12-20',
      status: 'Assinado',
    };
    state.contracts = [newContract, ...state.contracts];
    setStored('contracts', state.contracts);

    const today = new Date();
    for (let i = 0; i < 3; i++) {
      const due = new Date(today.getFullYear(), today.getMonth() + i, newStudent.dueDay);
      const refMonth = `${String(due.getMonth() + 1).padStart(2, '0')}/${due.getFullYear()}`;
      const billetNumber = `23793.${Math.floor(10000 + Math.random() * 90000)} ${Math.floor(10000 + Math.random() * 90000)}.${Math.floor(100000 + Math.random() * 900000)} ${Math.floor(10000 + Math.random() * 90000)}.${Math.floor(100000 + Math.random() * 900000)} 1 ${String(newStudent.monthlyFee * 100).padStart(14, '0')}`;
      const barcode = `23791${Math.floor(1000000000 + Math.random() * 9000000000)}${Math.floor(1000000000 + Math.random() * 9000000000)}`;

      const billet: Billet = {
        id: 'billet-' + Date.now() + '-' + i,
        billetNumber,
        studentId: id,
        studentName: newStudent.name,
        studentCpf: newStudent.cpf,
        courseName: newStudent.courseName,
        className: newStudent.className,
        amount: newStudent.monthlyFee,
        dueDate: due.toISOString().split('T')[0],
        status: 'Aberto',
        barcode,
        referenceMonth: refMonth,
      };
      state.billets.push(billet);
    }
    setStored('billets', state.billets);

    this.addNotification({
      title: 'Novo Aluno Matriculado',
      message: `${newStudent.name} foi matriculado(a) com sucesso!`,
      type: 'success',
      link: '/secretaria',
    });

    notify();
    return newStudent;
  },

  updateStudent(id: string, updates: Partial<Student>) {
    state.students = state.students.map((s) => (s.id === id ? { ...s, ...updates } : s));
    setStored('students', state.students);
    notify();
  },

  deleteStudent(id: string) {
    const student = state.students.find((s) => s.id === id);
    if (student && student.classId) {
      this.removeStudentFromClass(student.classId, id);
    }
    state.students = state.students.filter((s) => s.id !== id);
    setStored('students', state.students);
    notify();
  },

  addClass(classData: Omit<ClassItem, 'id' | 'enrolledStudentIds'>): ClassItem {
    const newClass: ClassItem = {
      ...classData,
      id: 'class-' + Date.now(),
      enrolledStudentIds: [],
    };
    state.classes = [newClass, ...state.classes];
    setStored('classes', state.classes);
    notify();
    return newClass;
  },

  updateClass(id: string, updates: Partial<ClassItem>) {
    state.classes = state.classes.map((c) => (c.id === id ? { ...c, ...updates } : c));
    setStored('classes', state.classes);
    notify();
  },

  deleteClass(id: string) {
    state.classes = state.classes.filter((c) => c.id !== id);
    setStored('classes', state.classes);
    notify();
  },

  addStudentToClass(classId: string, studentId: string) {
    state.classes = state.classes.map((c) => {
      if (c.id === classId && !c.enrolledStudentIds.includes(studentId)) {
        const updated = [...c.enrolledStudentIds, studentId];
        return {
          ...c,
          enrolledStudentIds: updated,
          status: updated.length >= c.maxCapacity ? 'Lotada' : c.status,
        };
      }
      return c;
    });
    setStored('classes', state.classes);
    notify();
  },

  removeStudentFromClass(classId: string, studentId: string) {
    state.classes = state.classes.map((c) => {
      if (c.id === classId) {
        const updated = c.enrolledStudentIds.filter((id) => id !== studentId);
        return {
          ...c,
          enrolledStudentIds: updated,
          status: updated.length < c.maxCapacity && c.status === 'Lotada' ? 'Aberta' : c.status,
        };
      }
      return c;
    });
    setStored('classes', state.classes);
    notify();
  },

  addPreEnrollment(data: Omit<PreEnrollment, 'id' | 'createdAt' | 'status'>): PreEnrollment {
    const newPre: PreEnrollment = {
      ...data,
      id: 'pre-' + Date.now(),
      createdAt: new Date().toISOString(),
      status: 'Pendente',
    };
    state.preEnrollments = [newPre, ...state.preEnrollments];
    setStored('preEnrollments', state.preEnrollments);
    this.addNotification({
      title: 'Nova Pré-Matrícula Recebida',
      message: `${newPre.studentName} enviou solicitação para ${newPre.courseName}.`,
      type: 'info',
      link: '/secretaria',
    });
    notify();
    return newPre;
  },

  updatePreEnrollmentStatus(id: string, status: PreEnrollment['status']) {
    state.preEnrollments = state.preEnrollments.map((p) => (p.id === id ? { ...p, status } : p));
    setStored('preEnrollments', state.preEnrollments);
    notify();
  },

  convertPreEnrollmentToStudent(preId: string, classId: string): Student | null {
    const pre = state.preEnrollments.find((p) => p.id === preId);
    const cls = state.classes.find((c) => c.id === classId);
    const course = cls ? state.courses.find((co) => co.id === cls.courseId) : null;

    if (!pre || !cls || !course) return null;

    const student = this.addStudent({
      name: pre.studentName,
      cpf: pre.cpf || '000.000.000-00',
      rg: 'Não informado',
      birthDate: pre.birthDate || '2005-01-01',
      gender: 'Outro',
      email: pre.email,
      phone: pre.phone,
      address: {
        street: 'Avenida Paulista',
        number: '1000',
        neighborhood: 'Bela Vista',
        city: 'São Paulo',
        state: 'SP',
        zip: '01310-100',
      },
      parent: {
        name: `${pre.studentName} (Responsável)`,
        cpf: pre.cpf || '000.000.000-00',
        relationship: 'Próprio',
        phone: pre.phone,
        email: pre.email,
        isFinancialResponsible: true,
      },
      classId: cls.id,
      className: cls.name,
      courseId: course.id,
      courseName: course.name,
      enrollmentDate: new Date().toISOString().split('T')[0],
      monthlyFee: course.monthlyFee,
      dueDay: 10,
      status: 'Ativo',
      notes: `Convertido de pré-matrícula em ${new Date().toLocaleDateString('pt-BR')}.`,
      documents: [
        {
          id: 'doc-auto-' + Date.now(),
          name: 'Ficha de Pré-Matrícula Online',
          type: 'Online',
          uploadDate: new Date().toISOString().split('T')[0],
          status: 'Entregue',
        },
      ],
    });

    this.updatePreEnrollmentStatus(preId, 'Matriculado');
    return student;
  },

  writeOffBillet(billetId: string, paymentMethod: 'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro', amountPaid?: number) {
    const billet = state.billets.find((b) => b.id === billetId);
    if (!billet) return;

    const finalAmount = amountPaid ?? billet.amount;
    const paidDate = new Date().toISOString().split('T')[0];

    state.billets = state.billets.map((b) =>
      b.id === billetId
        ? {
            ...b,
            status: 'Pago',
            paidDate,
            paidAmount: finalAmount,
            paymentMethod,
          }
        : b
    );
    setStored('billets', state.billets);

    const tx: Transaction = {
      id: 'tx-' + Date.now(),
      type: 'receita',
      description: `Baixa de Boleto (${billet.referenceMonth}) - ${billet.studentName}`,
      category: 'Mensalidades',
      amount: finalAmount,
      date: paidDate,
      status: 'Confirmado',
      paymentMethod,
    };
    state.transactions = [tx, ...state.transactions];
    setStored('transactions', state.transactions);

    this.addNotification({
      title: 'Baixa de Boleto Realizada',
      message: `Recebimento de R$ ${finalAmount.toFixed(2)} registrado para ${billet.studentName}.`,
      type: 'success',
      link: '/adm',
    });

    notify();
  },

  addCourse(courseData: Omit<Course, 'id'>) {
    const newCourse: Course = { ...courseData, id: 'course-' + Date.now() };
    state.courses = [...state.courses, newCourse];
    setStored('courses', state.courses);
    notify();
  },

  deleteCourse(id: string) {
    state.courses = state.courses.filter((c) => c.id !== id);
    setStored('courses', state.courses);
    notify();
  },

  updateCourse(id: string, updates: Partial<Course>) {
    state.courses = state.courses.map((c) => (c.id === id ? { ...c, ...updates } : c));
    setStored('courses', state.courses);
    notify();
  },

  addRoom(roomData: Omit<Room, 'id'>) {
    const newRoom: Room = { ...roomData, id: 'room-' + Date.now() };
    state.rooms = [...state.rooms, newRoom];
    setStored('rooms', state.rooms);
    notify();
  },

  deleteRoom(id: string) {
    state.rooms = state.rooms.filter((r) => r.id !== id);
    setStored('rooms', state.rooms);
    notify();
  },

  updateRoom(id: string, updates: Partial<Room>) {
    state.rooms = state.rooms.map((r) => (r.id === id ? { ...r, ...updates } : r));
    setStored('rooms', state.rooms);
    notify();
  },

  addTransaction(txData: Omit<Transaction, 'id'>) {
    const newTx: Transaction = { ...txData, id: 'tx-' + Date.now() };
    state.transactions = [newTx, ...state.transactions];
    setStored('transactions', state.transactions);

    notify();
  },

  saveAttendance(record: Omit<AttendanceRecord, 'id'>) {
    const existingIndex = state.attendance.findIndex(
      (a) => a.classId === record.classId && a.date === record.date
    );
    if (existingIndex >= 0) {
      state.attendance[existingIndex] = {
        ...state.attendance[existingIndex],
        entries: record.entries,
      };
    } else {
      state.attendance = [
        { ...record, id: 'att-' + Date.now() },
        ...state.attendance,
      ];
    }
    setStored('attendance', state.attendance);
    notify();
  },

  saveGrade(gradeData: Omit<GradeRecord, 'id' | 'finalAverage' | 'status'>) {
    const avg = Number(((gradeData.exam1 * 0.4) + (gradeData.exam2 * 0.4) + (gradeData.activities * 0.2)).toFixed(1));
    const status: GradeRecord['status'] = avg >= 7 ? 'Aprovado' : avg >= 5 ? 'Recuperação' : 'Reprovado';

    const existingIndex = state.grades.findIndex(
      (g) => g.classId === gradeData.classId && g.studentId === gradeData.studentId
    );

    const fullRecord: GradeRecord = {
      ...gradeData,
      id: existingIndex >= 0 ? state.grades[existingIndex].id : 'grd-' + Date.now(),
      finalAverage: avg,
      status,
    };

    if (existingIndex >= 0) {
      state.grades[existingIndex] = fullRecord;
    } else {
      state.grades = [fullRecord, ...state.grades];
    }

    setStored('grades', state.grades);
    notify();
  },

  addLessonLog(logData: Omit<LessonLog, 'id'>) {
    const newLog: LessonLog = { ...logData, id: 'log-' + Date.now() };
    state.lessonLogs = [newLog, ...state.lessonLogs];
    setStored('lessonLogs', state.lessonLogs);
    notify();
  },

  addStudyMaterial(materialData: Omit<StudyMaterial, 'id' | 'uploadDate'>): StudyMaterial {
    const newMat: StudyMaterial = {
      ...materialData,
      id: 'mat-' + Date.now(),
      uploadDate: new Date().toISOString().split('T')[0],
    };
    state.studyMaterials = [newMat, ...state.studyMaterials];
    setStored('studyMaterials', state.studyMaterials);
    this.addNotification({
      title: 'Novo Material de Estudo',
      message: `Novo arquivo "${newMat.title}" adicionado para a turma.`,
      type: 'success',
      link: '/aluno',
    });
    notify();
    return newMat;
  },

  deleteStudyMaterial(id: string) {
    state.studyMaterials = state.studyMaterials.filter((m) => m.id !== id);
    setStored('studyMaterials', state.studyMaterials);
    notify();
  },

  addAnnouncement(annData: Omit<SchoolAnnouncement, 'id' | 'date'>) {
    const newAnn: SchoolAnnouncement = {
      ...annData,
      id: 'ann-' + Date.now(),
      date: new Date().toISOString().split('T')[0],
    };
    state.announcements = [newAnn, ...state.announcements];
    setStored('announcements', state.announcements);
    notify();
  },

  deleteAnnouncement(id: string) {
    state.announcements = state.announcements.filter((a) => a.id !== id);
    setStored('announcements', state.announcements);
    notify();
  },

  addNotification(n: Omit<NotificationItem, 'id' | 'timestamp' | 'read'>) {
    const notif: NotificationItem = {
      ...n,
      id: 'notif-' + Date.now(),
      timestamp: 'Agora mesmo',
      read: false,
    };
    state.notifications = [notif, ...state.notifications];
    setStored('notifications', state.notifications);
    notify();
  },

  markNotificationRead(id: string) {
    state.notifications = state.notifications.map((n) =>
      n.id === id ? { ...n, read: true } : n
    );
    setStored('notifications', state.notifications);
    notify();
  },

  clearNotifications() {
    state.notifications = [];
    setStored('notifications', []);
    notify();
  },

  createDocumentRequest(studentId: string, studentName: string, docType: string, pickupNotes?: string): DocumentRequest {
    const newReq: DocumentRequest = {
      id: 'dreq-' + Date.now(),
      studentId,
      studentName,
      docType,
      requestDate: new Date().toISOString().split('T')[0],
      status: 'Pendente',
      pickupNotes: pickupNotes || 'Solicitação registrada no sistema.',
    };
    state.documentRequests = [newReq, ...state.documentRequests];
    setStored('documentRequests', state.documentRequests);
    this.addNotification({
      title: 'Nova Solicitação de Documento',
      message: `${studentName} solicitou "${docType}".`,
      type: 'info',
      link: '/secretaria',
    });
    notify();
    return newReq;
  },

  updateDocumentRequestStatus(id: string, status: DocumentRequest['status'], pickupNotes?: string) {
    state.documentRequests = state.documentRequests.map((d) =>
      d.id === id ? { ...d, status, ...(pickupNotes ? { pickupNotes } : {}) } : d
    );
    setStored('documentRequests', state.documentRequests);
    const req = state.documentRequests.find((d) => d.id === id);
    if (req) {
      this.addNotification({
        title: 'Status de Documento Atualizado',
        message: `${req.docType} de ${req.studentName} alterado para "${status}".`,
        type: status === 'Disponível' || status === 'Entregue' ? 'success' : 'info',
        link: '/secretaria',
      });
    }
    notify();
  },

  sendAutomatedNotification(channel: 'WhatsApp' | 'Email', recipientName: string, message: string): NotificationLog {
    const log: NotificationLog = {
      id: 'nlog-' + Date.now(),
      recipientName,
      channel,
      message,
      sentAt: new Date().toISOString(),
      status: 'Entregue',
    };
    state.notificationLogs = [log, ...state.notificationLogs];
    setStored('notificationLogs', state.notificationLogs);
    this.addNotification({
      title: `Disparo via ${channel}`,
      message: `Enviado para ${recipientName}: "${message.slice(0, 40)}..."`,
      type: 'success',
    });
    notify();
    return log;
  },

  addLead(leadData: Omit<Lead, 'id' | 'createdAt' | 'interactions'>): Lead {
    const newLead: Lead = {
      ...leadData,
      id: 'lead-' + Date.now(),
      createdAt: new Date().toISOString(),
      interactions: [],
    };
    state.leads = [newLead, ...state.leads];
    setStored('leads', state.leads);
    this.addNotification({
      title: 'Novo Lead Comercial',
      message: `${newLead.name} (${newLead.courseOfInterest}) adicionado ao funil.`,
      type: 'info',
      link: '/comercial',
    });

    notify();
    return newLead;
  },

  updateLead(id: string, updates: Partial<Lead>) {
    state.leads = state.leads.map((l) => (l.id === id ? { ...l, ...updates } : l));
    setStored('leads', state.leads);
    notify();
  },

  updateLeadStage(id: string, stage: LeadStage) {
    state.leads = state.leads.map((l) => (l.id === id ? { ...l, stage } : l));
    setStored('leads', state.leads);
    notify();
  },

  addLeadInteraction(leadId: string, interaction: Omit<LeadInteraction, 'id'>) {
    const inter: LeadInteraction = {
      ...interaction,
      id: 'inter-' + Date.now(),
    };
    state.leads = state.leads.map((l) =>
      l.id === leadId ? { ...l, interactions: [inter, ...l.interactions] } : l
    );
    setStored('leads', state.leads);
    notify();
  },

  convertLeadToStudent(leadId: string, classId: string): Student | null {
    const lead = state.leads.find((l) => l.id === leadId);
    const cls = state.classes.find((c) => c.id === classId);
    const course = cls ? state.courses.find((co) => co.id === cls.courseId) : null;
    if (!lead || !cls || !course) return null;

    const student = this.addStudent({
      name: lead.name,
      cpf: '000.000.000-00',
      rg: 'A regularizar',
      birthDate: '2004-01-01',
      gender: 'Outro',
      email: lead.email,
      phone: lead.phone,
      address: {
        street: 'Avenida Paulista',
        number: '1420',
        neighborhood: 'Bela Vista',
        city: 'São Paulo',
        state: 'SP',
        zip: '01310-100',
      },
      parent: {
        name: `${lead.name} (Responsável)`,
        cpf: '000.000.000-00',
        relationship: 'Próprio',
        phone: lead.phone,
        email: lead.email,
        isFinancialResponsible: true,
      },
      classId: cls.id,
      className: cls.name,
      courseId: course.id,
      courseName: course.name,
      enrollmentDate: new Date().toISOString().split('T')[0],
      monthlyFee: course.monthlyFee,
      dueDay: 10,
      status: 'Ativo',
      notes: `Convertido do funil comercial em ${new Date().toLocaleDateString('pt-BR')}.`,
      documents: [],
    });

    state.leads = state.leads.map((l) =>
      l.id === leadId ? { ...l, stage: 'matriculado' as LeadStage, convertedStudentId: student.id } : l
    );
    setStored('leads', state.leads);

    this.addNotification({
      title: 'Lead Convertido em Matrícula!',
      message: `${lead.name} agora é aluno(a) na turma ${cls.name}.`,
      type: 'success',
      link: '/comercial',
    });

    notify();
    return student;
  },

  addCampaign(campData: Omit<MarketingCampaign, 'id'>): MarketingCampaign {
    const camp: MarketingCampaign = {
      ...campData,
      id: 'camp-' + Date.now(),
    };
    state.campaigns = [camp, ...state.campaigns];
    setStored('campaigns', state.campaigns);
    this.addNotification({
      title: 'Nova Campanha de Marketing',
      message: `Campanha "${camp.name}" criada com sucesso.`,
      type: 'info',
      link: '/marketing',
    });
    notify();
    return camp;
  },

  updateCampaign(id: string, updates: Partial<MarketingCampaign>) {
    state.campaigns = state.campaigns.map((c) => (c.id === id ? { ...c, ...updates } : c));
    setStored('campaigns', state.campaigns);
    notify();
  },

  addOccurrence(occData: Omit<PedagogicalOccurrence, 'id'>): PedagogicalOccurrence {
    const occ: PedagogicalOccurrence = {
      ...occData,
      id: 'occ-' + Date.now(),
    };
    state.occurrences = [occ, ...state.occurrences];
    setStored('occurrences', state.occurrences);
    this.addNotification({
      title: `Ocorrência Pedagógica: ${occ.type}`,
      message: `${occ.studentName} (${occ.className}) - ${occ.title}`,
      type: occ.type === 'Elogio' ? 'success' : 'warning',
      link: '/professores',
    });
    notify();
    return occ;
  },

  deleteOccurrence(id: string) {
    state.occurrences = state.occurrences.filter((o) => o.id !== id);
    setStored('occurrences', state.occurrences);
    notify();
  },

  addSubject(subjData: Omit<CourseSubject, 'id'>): CourseSubject {
    const subj: CourseSubject = {
      ...subjData,
      id: 'subj-' + Date.now(),
    };
    state.subjects = [...state.subjects, subj];
    setStored('subjects', state.subjects);
    this.addNotification({
      title: 'Matéria Adicionada',
      message: `Disciplina "${subj.name}" vinculada ao curso.`,
      type: 'info',
      link: '/professores',
    });
    notify();
    return subj;
  },

  updateSubject(id: string, updates: Partial<CourseSubject>) {
    state.subjects = state.subjects.map((s) => (s.id === id ? { ...s, ...updates } : s));
    setStored('subjects', state.subjects);
    notify();
  },

  deleteSubject(id: string) {
    state.subjects = state.subjects.filter((s) => s.id !== id);
    setStored('subjects', state.subjects);
    notify();
  },

  addAssignment(asgData: Omit<CourseAssignment, 'id' | 'createdAt'>): CourseAssignment {
    const asg: CourseAssignment = {
      ...asgData,
      id: 'asg-' + Date.now(),
      createdAt: new Date().toISOString(),
    };
    state.assignments = [asg, ...state.assignments];
    setStored('assignments', state.assignments);
    this.addNotification({
      title: 'Novo Exercício Publicado',
      message: `${asg.className}: ${asg.title} (Entrega: ${asg.dueDate})`,
      type: 'info',
      link: '/professores',
    });
    notify();
    return asg;
  },

  updateAssignment(id: string, updates: Partial<CourseAssignment>) {
    state.assignments = state.assignments.map((a) => (a.id === id ? { ...a, ...updates } : a));
    setStored('assignments', state.assignments);
    notify();
  },

  deleteAssignment(id: string) {
    state.assignments = state.assignments.filter((a) => a.id !== id);
    setStored('assignments', state.assignments);
    notify();
  },

  submitAssignment(subData: Omit<StudentSubmission, 'id' | 'submittedAt' | 'status'>): StudentSubmission {
    const sub: StudentSubmission = {
      ...subData,
      id: 'sub-' + Date.now(),
      submittedAt: new Date().toISOString(),
      status: 'Pendente',
    };
    state.submissions = [sub, ...state.submissions];
    setStored('submissions', state.submissions);
    this.addNotification({
      title: 'Exercício Entregue por Aluno',
      message: `${sub.studentName} entregou a tarefa "${sub.assignmentTitle}".`,
      type: 'success',
      link: '/professores',
    });
    notify();
    return sub;
  },

  gradeSubmission(submissionId: string, score: number, teacherFeedback: string, evaluatedBy: string) {
    state.submissions = state.submissions.map((sub) => {
      if (sub.id === submissionId) {
        return {
          ...sub,
          score,
          teacherFeedback,
          evaluatedBy,
          evaluatedAt: new Date().toISOString(),
          status: 'Corrigido',
        };
      }
      return sub;
    });
    setStored('submissions', state.submissions);
    const sub = state.submissions.find((s) => s.id === submissionId);
    if (sub) {
      this.addNotification({
        title: 'Exercício Corrigido',
        message: `Nota ${score.toFixed(1)} atribuída para ${sub.studentName} na tarefa "${sub.assignmentTitle}".`,
        type: 'success',
        link: '/aluno',
      });
    }
    notify();
  },

  createContractDoc(data: Omit<ContractDocument, 'id' | 'hashValidation'>): ContractDocument {
    const hash = 'SHA256:' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    const doc: ContractDocument = {
      ...data,
      id: 'ct-doc-' + Date.now(),
      hashValidation: hash,
    };
    state.contractDocs = [doc, ...state.contractDocs];
    setStored('contractDocs', state.contractDocs);
    notify();
    return doc;
  },

  signContractDoc(id: string, signatureDataUrl: string, signedByName: string) {
    const signedAt = new Date().toISOString();
    const hash = 'SHA256:' + Math.random().toString(36).substring(2, 12) + Math.random().toString(36).substring(2, 12) + Math.random().toString(36).substring(2, 12);
    
    state.contracts = state.contracts.map((c) => {
      if (c.id === id) {
        return {
          ...c,
          status: 'Assinado',
          signatureDataUrl,
          signedByName,
          signedAt,
          hashValidation: c.hashValidation || hash,
        };
      }
      return c;
    });
    setStored('contracts', state.contracts);

    state.contractDocs = state.contractDocs.map((doc) => {
      if (doc.id === id) {
        return {
          ...doc,
          status: 'Assinado',
          signatureDataUrl,
          signedByName,
          signedAt,
          hashValidation: doc.hashValidation || hash,
        };
      }
      return doc;
    });
    setStored('contractDocs', state.contractDocs);

    this.addNotification({
      title: 'Contrato Assinado Digitalmente',
      message: `Contrato de matrícula formalizado por ${signedByName}.`,
      type: 'success',
      link: '/adm',
    });
    notify();
  },

  saveFinancialAccount(account: FinancialAccount) {
    const existing = [...(state.financialAccounts || [])];
    const index = existing.findIndex((c) => c.id === account.id);
    const normalized: FinancialAccount = {
      ...account,
      label: account.label || account.name || account.nome || '',
      name: account.label || account.name || account.nome || '',
      nome: account.label || account.name || account.nome || '',
      institution: account.institution || account.banco || '',
      banco: account.institution || account.banco || '',
      saldo: account.saldo ?? account.initialBalance ?? 0,
      initialBalance: account.initialBalance ?? account.saldo ?? 0,
    };

    if (index >= 0) {
      existing[index] = normalized;
    } else {
      existing.push(normalized);
    }
    state.financialAccounts = existing;
    setStored('financialAccounts', existing);
    this.addNotification({
      title: 'Conta Salva',
      message: `Conta "${normalized.nome}" configurada com sucesso.`,
      type: 'success',
    });
    notify();
  },

  removeFinancialAccount(id: string) {
    state.financialAccounts = (state.financialAccounts || []).filter((c) => c.id !== id);
    setStored('financialAccounts', state.financialAccounts);
    this.addNotification({
      title: 'Conta Removida',
      message: 'A conta financeira foi removida.',
      type: 'info',
    });
    notify();
  },

  savePlanoConta(item: PlanoContaItem) {
    const existing = [...(state.planoContas || [])];
    const idx = existing.findIndex((p) => p.codigo === item.codigo);
    if (idx >= 0) {
      existing[idx] = item;
    } else {
      existing.push(item);
    }
    // Keep sorted by code
    existing.sort((a, b) => a.codigo.localeCompare(b.codigo, undefined, { numeric: true }));
    state.planoContas = existing;
    setStored('planoContas', existing);
    notify();
  },

  deletePlanoConta(codigo: string) {
    // Check for child accounts
    const hasChildren = (state.planoContas || []).some((p) => p.codigo !== codigo && p.codigo.startsWith(codigo + '.'));
    if (hasChildren) {
      throw new Error(`Não é possível excluir a conta ${codigo} pois ela possui subcontas subordinadas.`);
    }
    state.planoContas = (state.planoContas || []).filter((p) => p.codigo !== codigo);
    setStored('planoContas', state.planoContas);
    notify();
  },

  saveMetaFinanceira(meta: MetaFinanceira) {
    const existing = [...(state.metasFinanceiras || [])];
    const idx = existing.findIndex((m) => m.periodo === meta.periodo);
    if (idx >= 0) {
      existing[idx] = meta;
    } else {
      existing.push(meta);
    }
    state.metasFinanceiras = existing;
    setStored('metasFinanceiras', existing);
    notify();
  },

  saveContractTemplate(template: ContractTemplate, changeSummary?: string) {
    const existing = [...(state.contractTemplates || [])];
    const idx = existing.findIndex((t) => t.id === template.id);
    const updatedTemplate: ContractTemplate = {
      ...template,
      version: (template.version || 1) + (idx >= 0 ? 1 : 0),
      updatedAt: new Date().toISOString(),
    };
    if (idx >= 0) {
      existing[idx] = updatedTemplate;
    } else {
      existing.push(updatedTemplate);
    }
    state.contractTemplates = existing;
    setStored('contractTemplates', existing);

    // Save version history
    const versions = [...(state.contractTemplateVersions || [])];
    const newVersion: ContractTemplateVersion = {
      id: 'ver-' + Date.now(),
      templateId: updatedTemplate.id,
      version: updatedTemplate.version,
      title: updatedTemplate.title,
      presentationText: updatedTemplate.presentationText,
      clauses: updatedTemplate.clauses,
      savedAt: new Date().toISOString(),
      savedBy: updatedTemplate.updatedBy || 'Administrador',
      changeSummary: changeSummary || 'Atualização do modelo contratual.',
    };
    versions.unshift(newVersion);
    state.contractTemplateVersions = versions;
    setStored('contractTemplateVersions', versions);

    notify();
  },

  saveSchoolRepresentative(rep: SchoolRepresentative) {
    const existing = [...(state.schoolRepresentatives || [])];
    const idx = existing.findIndex((r) => r.id === rep.id);
    if (idx >= 0) {
      existing[idx] = rep;
    } else {
      existing.push(rep);
    }
    state.schoolRepresentatives = existing;
    setStored('schoolRepresentatives', existing);
    notify();
  },

  saveContract(contract: Contract) {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contract.id);
    if (idx >= 0) {
      existing[idx] = contract;
    } else {
      existing.unshift(contract);
    }
    state.contracts = existing;
    setStored('contracts', existing);
    notify();
  },

  signContractClient(contractId: string, signatureDataUrl: string, signedByName: string) {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx >= 0) {
      const target = existing[idx];
      const isSchoolSigned = !!target.schoolSignatureDataUrl;
      const updated: Contract = {
        ...target,
        signatureDataUrl,
        signedAt: new Date().toISOString(),
        signedByName,
        status: isSchoolSigned ? 'Assinado' : 'Pendente',
      };
      existing[idx] = updated;
      state.contracts = existing;
      setStored('contracts', existing);
      notify();
    }
  },

  signContractSchool(contractId: string, signatureDataUrl: string, schoolSignedByName: string) {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx >= 0) {
      const target = existing[idx];
      const isClientSigned = !!target.signatureDataUrl;
      const updated: Contract = {
        ...target,
        schoolSignatureDataUrl: signatureDataUrl,
        schoolSignedAt: new Date().toISOString(),
        schoolSignedByName,
        status: isClientSigned ? 'Assinado' : 'Pendente',
      };
      existing[idx] = updated;
      state.contracts = existing;
      setStored('contracts', existing);
      notify();
    }
  },

  cancelContract(contractId: string) {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx >= 0) {
      existing[idx] = {
        ...existing[idx],
        status: 'Cancelado',
      };
      state.contracts = existing;
      setStored('contracts', existing);
      notify();
    }
  },

  addEvent(event: Omit<SchoolCalendarEvent, 'id'>): SchoolCalendarEvent {
    const newEvent: SchoolCalendarEvent = {
      ...event,
      id: `evt-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      createdAt: new Date().toISOString(),
    };
    state.events = [newEvent, ...(state.events || [])];
    setStored('events', state.events);
    notify();
    return newEvent;
  },

  updateEvent(id: string, updates: Partial<SchoolCalendarEvent>) {
    state.events = (state.events || []).map((e) => (e.id === id ? { ...e, ...updates } : e));
    setStored('events', state.events);
    notify();
  },

  deleteEvent(id: string) {
    state.events = (state.events || []).filter((e) => e.id !== id);
    setStored('events', state.events);
    notify();
  },

  addColaborador(data: Omit<Colaborador, 'id'>): Colaborador {
    const newColab: Colaborador = {
      ...data,
      id: `colab-${Date.now()}`,
    };
    state.colaboradores = [newColab, ...(state.colaboradores || [])];
    setStored('colaboradores', state.colaboradores);
    this.addNotification({
      title: 'Novo Colaborador Cadastrado',
      message: `${newColab.name} foi adicionado(a) como ${newColab.jobTitle}.`,
      type: 'success',
      link: '/rh',
    });
    notify();
    return newColab;
  },

  updateColaborador(id: string, updates: Partial<Colaborador>) {
    state.colaboradores = (state.colaboradores || []).map((c) =>
      c.id === id ? { ...c, ...updates } : c
    );
    setStored('colaboradores', state.colaboradores);
    notify();
  },

  deleteColaborador(id: string) {
    state.colaboradores = (state.colaboradores || []).filter((c) => c.id !== id);
    setStored('colaboradores', state.colaboradores);
    notify();
  },

  iniciarPontoTurma(
    colaboradorId: string,
    colaboradorNome: string,
    classId: string,
    className: string,
    startTime: string,
    expectedEndTime: string
  ): PontoRecord {
    const today = new Date().toISOString().split('T')[0];
    const newPonto: PontoRecord = {
      id: `ponto-${Date.now()}`,
      colaboradorId,
      colaboradorNome,
      date: today,
      tipo: 'aula_turma',
      classId,
      className,
      startTime,
      expectedEndTime,
      realEndTime: undefined,
      durationMinutes: 0,
      status: 'em_andamento',
      discountMinutes: 0,
    };
    state.pontos = [newPonto, ...(state.pontos || [])];
    setStored('pontos', state.pontos);
    this.addNotification({
      title: 'Ponto de Aula Aberto',
      message: `${colaboradorNome} iniciou a aula de ${className} às ${startTime}.`,
      type: 'info',
      link: '/rh',
    });
    notify();
    return newPonto;
  },

  finalizarPontoTurma(pontoId: string, realEndTime: string): PontoRecord | undefined {
    const existing = [...(state.pontos || [])];
    const idx = existing.findIndex((p) => p.id === pontoId);
    if (idx >= 0) {
      const p = existing[idx];
      const [startH, startM] = p.startTime.split(':').map(Number);
      const [endH, endM] = realEndTime.split(':').map(Number);
      const totalMin = Math.max(0, (endH * 60 + endM) - (startH * 60 + startM));

      const updated: PontoRecord = {
        ...p,
        realEndTime,
        durationMinutes: totalMin,
        status: p.status === 'ajustado_gestor' ? 'ajustado_gestor' : 'finalizado',
      };
      existing[idx] = updated;
      state.pontos = existing;
      setStored('pontos', existing);
      notify();
      return updated;
    }
    return undefined;
  },

  registrarPontoManual(pontoData: Omit<PontoRecord, 'id'>): PontoRecord {
    const newPonto: PontoRecord = {
      ...pontoData,
      id: `ponto-${Date.now()}`,
    };
    state.pontos = [newPonto, ...(state.pontos || [])];
    setStored('pontos', state.pontos);
    notify();
    return newPonto;
  },

  ajustarPontoGestor(
    pontoId: string,
    adjustments: {
      realEndTime?: string;
      discountMinutes?: number;
      discountReason?: string;
      adjustedBy: string;
      notes?: string;
    }
  ) {
    const existing = [...(state.pontos || [])];
    const idx = existing.findIndex((p) => p.id === pontoId);
    if (idx >= 0) {
      const target = existing[idx];
      const realEnd = adjustments.realEndTime || target.realEndTime || target.expectedEndTime || target.startTime;
      const [startH, startM] = target.startTime.split(':').map(Number);
      const [endH, endM] = realEnd.split(':').map(Number);
      const baseDuration = Math.max(0, (endH * 60 + endM) - (startH * 60 + startM));
      const discount = adjustments.discountMinutes ?? target.discountMinutes ?? 0;
      const finalDuration = Math.max(0, baseDuration - discount);

      const updated: PontoRecord = {
        ...target,
        realEndTime: realEnd,
        durationMinutes: finalDuration,
        discountMinutes: discount,
        discountReason: adjustments.discountReason || target.discountReason,
        adjustedBy: adjustments.adjustedBy,
        adjustedAt: new Date().toISOString(),
        notes: adjustments.notes !== undefined ? adjustments.notes : target.notes,
        status: 'ajustado_gestor',
      };
      existing[idx] = updated;
      state.pontos = existing;
      setStored('pontos', existing);
      this.addNotification({
        title: 'Ponto Ajustado pelo Gestor',
        message: `Ponto de ${target.colaboradorNome} ajustado por ${adjustments.adjustedBy}. Desconto: ${discount} min.`,
        type: 'warning',
        link: '/rh',
      });
      notify();
    }
  },

  addOcorrenciaRH(data: Omit<OcorrenciaRH, 'id'>): OcorrenciaRH {
    const newOc: OcorrenciaRH = {
      ...data,
      id: `oc-rh-${Date.now()}`,
    };
    state.ocorrenciasRH = [newOc, ...(state.ocorrenciasRH || [])];
    setStored('ocorrenciasRH', state.ocorrenciasRH);
    notify();
    return newOc;
  },

  updateOcorrenciaRH(id: string, updates: Partial<OcorrenciaRH>) {
    state.ocorrenciasRH = (state.ocorrenciasRH || []).map((o) =>
      o.id === id ? { ...o, ...updates } : o
    );
    setStored('ocorrenciasRH', state.ocorrenciasRH);
    notify();
  },

  deleteOcorrenciaRH(id: string) {
    state.ocorrenciasRH = (state.ocorrenciasRH || []).filter((o) => o.id !== id);
    setStored('ocorrenciasRH', state.ocorrenciasRH);
    notify();
  },

  // Gerenciamento Dinâmico de Cargos RH
  addCargoRH(cargo: Omit<CargoRH, 'id'>): CargoRH {
    const newCargo: CargoRH = {
      ...cargo,
      id: `cargo-${Date.now()}`,
    };
    state.cargosRH = [...(state.cargosRH || []), newCargo];
    setStored('cargosRH', state.cargosRH);
    this.addNotification({
      title: 'Novo Cargo Cadastrado',
      message: `Cargo "${newCargo.title}" cadastrado com sucesso no departamento ${newCargo.department}.`,
      type: 'info',
      link: '/rh',
    });
    notify();
    return newCargo;
  },

  updateCargoRH(id: string, updates: Partial<CargoRH>) {
    state.cargosRH = (state.cargosRH || []).map((c) =>
      c.id === id ? { ...c, ...updates } : c
    );
    setStored('cargosRH', state.cargosRH);
    notify();
  },

  deleteCargoRH(id: string) {
    state.cargosRH = (state.cargosRH || []).filter((c) => c.id !== id);
    setStored('cargosRH', state.cargosRH);
    notify();
  },

  // Pausas e Encerramento de Ponto do Colaborador
  iniciarPausaPonto(pontoId: string, tipo: PontoPausa['tipo'], motivo?: string): PontoPausa | undefined {
    const existing = [...(state.pontos || [])];
    const idx = existing.findIndex((p) => p.id === pontoId);
    if (idx >= 0) {
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const novaPausa: PontoPausa = {
        id: `pausa-${Date.now()}`,
        tipo,
        startTime: timeStr,
        motivo,
      };
      const p = existing[idx];
      const pausas = [...(p.pausas || []), novaPausa];
      existing[idx] = { ...p, pausas };
      state.pontos = existing;
      setStored('pontos', existing);
      notify();
      return novaPausa;
    }
    return undefined;
  },

  finalizarPausaPonto(pontoId: string, pausaId: string): PontoRecord | undefined {
    const existing = [...(state.pontos || [])];
    const idx = existing.findIndex((p) => p.id === pontoId);
    if (idx >= 0) {
      const p = existing[idx];
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const pausas = (p.pausas || []).map((pausa) => {
        if (pausa.id === pausaId && !pausa.endTime) {
          const [sH, sM] = pausa.startTime.split(':').map(Number);
          const [eH, eM] = timeStr.split(':').map(Number);
          const dur = Math.max(0, (eH * 60 + eM) - (sH * 60 + sM));
          return {
            ...pausa,
            endTime: timeStr,
            durationMinutes: dur,
          };
        }
        return pausa;
      });

      const updated = { ...p, pausas };
      existing[idx] = updated;
      state.pontos = existing;
      setStored('pontos', existing);
      notify();
      return updated;
    }
    return undefined;
  },

  fecharPontoColaborador(pontoId: string, realEndTime?: string, notes?: string): PontoRecord | undefined {
    const existing = [...(state.pontos || [])];
    const idx = existing.findIndex((p) => p.id === pontoId);
    if (idx >= 0) {
      const p = existing[idx];
      const now = new Date();
      const endTime = realEndTime || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const [sH, sM] = p.startTime.split(':').map(Number);
      const [eH, eM] = endTime.split(':').map(Number);
      let totalMin = Math.max(0, (eH * 60 + eM) - (sH * 60 + sM));

      // Descontar tempo de pausas não remuneradas (ex: almoço)
      const pausasDuration = (p.pausas || []).reduce((acc, pausa) => {
        return acc + (pausa.durationMinutes || 0);
      }, 0);

      const netDuration = Math.max(0, totalMin - (p.discountMinutes || 0));

      const updated: PontoRecord = {
        ...p,
        realEndTime: endTime,
        durationMinutes: netDuration,
        status: p.status === 'ajustado_gestor' ? 'ajustado_gestor' : 'finalizado',
        notes: notes !== undefined ? notes : p.notes,
      };
      existing[idx] = updated;
      state.pontos = existing;
      setStored('pontos', existing);
      notify();
      return updated;
    }
    return undefined;
  },
};

if (typeof window !== 'undefined') {
  registerOfflineSyncBridge({
    getSnapshot: () => SchoolStore.getFullDatabaseSnapshot(),
    pushSnapshot: () => SchoolStore.pushToCloud({ silent: false }),
    patchRecordMediaUrl: (target, fileUrl, downloadUrl, driveFileId) =>
      SchoolStore.patchRecordMediaUrl(target, fileUrl, downloadUrl, driveFileId),
  });
  initOfflineConnectivityWatcher();
}

export function useSchoolStore() {
  const [, setTick] = useState(0);

  useEffect(() => {
    return SchoolStore.subscribe(() => {
      setTick((t) => t + 1);
    });
  }, []);

  return {
    ...SchoolStore.state,
    resetDefaults: () => SchoolStore.resetDefaults(),
    setCurrentUser: (u: UserProfile) => SchoolStore.setCurrentUser(u),
    updateSchoolInfo: (i: Partial<SchoolInfo>) => SchoolStore.updateSchoolInfo(i),
    addStudent: (s: Omit<Student, 'id' | 'academicHistory'>) => SchoolStore.addStudent(s),
    updateStudent: (id: string, s: Partial<Student>) => SchoolStore.updateStudent(id, s),
    deleteStudent: (id: string) => SchoolStore.deleteStudent(id),
    addClass: (c: Omit<ClassItem, 'id' | 'enrolledStudentIds'>) => SchoolStore.addClass(c),
    updateClass: (id: string, c: Partial<ClassItem>) => SchoolStore.updateClass(id, c),
    deleteClass: (id: string) => SchoolStore.deleteClass(id),
    addPreEnrollment: (p: Omit<PreEnrollment, 'id' | 'createdAt' | 'status'>) => SchoolStore.addPreEnrollment(p),
    updatePreEnrollmentStatus: (id: string, s: PreEnrollment['status']) => SchoolStore.updatePreEnrollmentStatus(id, s),
    convertPreEnrollmentToStudent: (preId: string, classId: string) => SchoolStore.convertPreEnrollmentToStudent(preId, classId),
    writeOffBillet: (bId: string, method: 'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro', amount?: number) =>
      SchoolStore.writeOffBillet(bId, method, amount),
    addCourse: (c: Omit<Course, 'id'>) => SchoolStore.addCourse(c),
    updateCourse: (id: string, c: Partial<Course>) => SchoolStore.updateCourse(id, c),
    deleteCourse: (id: string) => SchoolStore.deleteCourse(id),
    addRoom: (r: Omit<Room, 'id'>) => SchoolStore.addRoom(r),
    updateRoom: (id: string, r: Partial<Room>) => SchoolStore.updateRoom(id, r),
    deleteRoom: (id: string) => SchoolStore.deleteRoom(id),
    addTransaction: (t: Omit<Transaction, 'id'>) => SchoolStore.addTransaction(t),
    saveAttendance: (r: Omit<AttendanceRecord, 'id'>) => SchoolStore.saveAttendance(r),
    saveGrade: (g: Omit<GradeRecord, 'id' | 'finalAverage' | 'status'>) => SchoolStore.saveGrade(g),
    addLessonLog: (l: Omit<LessonLog, 'id'>) => SchoolStore.addLessonLog(l),
    addStudyMaterial: (m: Omit<StudyMaterial, 'id' | 'uploadDate'>) => SchoolStore.addStudyMaterial(m),
    deleteStudyMaterial: (id: string) => SchoolStore.deleteStudyMaterial(id),
    addAnnouncement: (a: Omit<SchoolAnnouncement, 'id' | 'date'>) => SchoolStore.addAnnouncement(a),
    deleteAnnouncement: (id: string) => SchoolStore.deleteAnnouncement(id),
    addNotification: (n: Omit<NotificationItem, 'id' | 'timestamp' | 'read'>) => SchoolStore.addNotification(n),
    markNotificationRead: (id: string) => SchoolStore.markNotificationRead(id),
    clearNotifications: () => SchoolStore.clearNotifications(),
    createDocumentRequest: (studentId: string, studentName: string, docType: string, pickupNotes?: string) =>
      SchoolStore.createDocumentRequest(studentId, studentName, docType, pickupNotes),
    updateDocumentRequestStatus: (id: string, status: DocumentRequest['status'], pickupNotes?: string) =>
      SchoolStore.updateDocumentRequestStatus(id, status, pickupNotes),
    sendAutomatedNotification: (channel: 'WhatsApp' | 'Email', recipientName: string, message: string) =>
      SchoolStore.sendAutomatedNotification(channel, recipientName, message),
    addLead: (l: Omit<Lead, 'id' | 'createdAt' | 'interactions'>) => SchoolStore.addLead(l),
    updateLead: (id: string, u: Partial<Lead>) => SchoolStore.updateLead(id, u),
    updateLeadStage: (id: string, s: LeadStage) => SchoolStore.updateLeadStage(id, s),
    addLeadInteraction: (leadId: string, i: Omit<LeadInteraction, 'id'>) => SchoolStore.addLeadInteraction(leadId, i),
    convertLeadToStudent: (leadId: string, classId: string) => SchoolStore.convertLeadToStudent(leadId, classId),
    addCampaign: (c: Omit<MarketingCampaign, 'id'>) => SchoolStore.addCampaign(c),
    updateCampaign: (id: string, u: Partial<MarketingCampaign>) => SchoolStore.updateCampaign(id, u),
    addOccurrence: (o: Omit<PedagogicalOccurrence, 'id'>) => SchoolStore.addOccurrence(o),
    deleteOccurrence: (id: string) => SchoolStore.deleteOccurrence(id),
    addSubject: (s: Omit<CourseSubject, 'id'>) => SchoolStore.addSubject(s),
    updateSubject: (id: string, u: Partial<CourseSubject>) => SchoolStore.updateSubject(id, u),
    deleteSubject: (id: string) => SchoolStore.deleteSubject(id),
    addAssignment: (a: Omit<CourseAssignment, 'id' | 'createdAt'>) => SchoolStore.addAssignment(a),
    updateAssignment: (id: string, u: Partial<CourseAssignment>) => SchoolStore.updateAssignment(id, u),
    deleteAssignment: (id: string) => SchoolStore.deleteAssignment(id),
    submitAssignment: (s: Omit<StudentSubmission, 'id' | 'submittedAt' | 'status'>) => SchoolStore.submitAssignment(s),
    gradeSubmission: (id: string, score: number, feedback: string, evalBy: string) =>
      SchoolStore.gradeSubmission(id, score, feedback, evalBy),
    createContractDoc: (c: Omit<ContractDocument, 'id' | 'hashValidation'>) => SchoolStore.createContractDoc(c),
    signContractDoc: (id: string, sig: string, name: string) => SchoolStore.signContractDoc(id, sig, name),
    saveFinancialAccount: (account: FinancialAccount) => SchoolStore.saveFinancialAccount(account),
    removeFinancialAccount: (id: string) => SchoolStore.removeFinancialAccount(id),
    savePlanoConta: (item: PlanoContaItem) => SchoolStore.savePlanoConta(item),
    deletePlanoConta: (codigo: string) => SchoolStore.deletePlanoConta(codigo),
    saveContractTemplate: (template: ContractTemplate, summary?: string) => SchoolStore.saveContractTemplate(template, summary),
    saveSchoolRepresentative: (rep: SchoolRepresentative) => SchoolStore.saveSchoolRepresentative(rep),
    saveContract: (contract: Contract) => SchoolStore.saveContract(contract),
    signContractClient: (contractId: string, sig: string, name: string) => SchoolStore.signContractClient(contractId, sig, name),
    signContractSchool: (contractId: string, sig: string, name: string) => SchoolStore.signContractSchool(contractId, sig, name),
    cancelContract: (contractId: string) => SchoolStore.cancelContract(contractId),
    saveMetaFinanceira: (meta: MetaFinanceira) => SchoolStore.saveMetaFinanceira(meta),
    addEvent: (e: Omit<SchoolCalendarEvent, 'id'>) => SchoolStore.addEvent(e),
    updateEvent: (id: string, u: Partial<SchoolCalendarEvent>) => SchoolStore.updateEvent(id, u),
    deleteEvent: (id: string) => SchoolStore.deleteEvent(id),
    // RH & Colaboradores
    addColaborador: (c: Omit<Colaborador, 'id'>) => SchoolStore.addColaborador(c),
    updateColaborador: (id: string, u: Partial<Colaborador>) => SchoolStore.updateColaborador(id, u),
    deleteColaborador: (id: string) => SchoolStore.deleteColaborador(id),
    iniciarPontoTurma: (
      colabId: string,
      colabNome: string,
      classId: string,
      className: string,
      startTime: string,
      expectedEndTime: string
    ) => SchoolStore.iniciarPontoTurma(colabId, colabNome, classId, className, startTime, expectedEndTime),
    finalizarPontoTurma: (pontoId: string, realEndTime: string) =>
      SchoolStore.finalizarPontoTurma(pontoId, realEndTime),
    registrarPontoManual: (p: Omit<PontoRecord, 'id'>) => SchoolStore.registrarPontoManual(p),
    ajustarPontoGestor: (
      pontoId: string,
      adjustments: {
        realEndTime?: string;
        discountMinutes?: number;
        discountReason?: string;
        adjustedBy: string;
        notes?: string;
      }
    ) => SchoolStore.ajustarPontoGestor(pontoId, adjustments),
    addOcorrenciaRH: (o: Omit<OcorrenciaRH, 'id'>) => SchoolStore.addOcorrenciaRH(o),
    updateOcorrenciaRH: (id: string, u: Partial<OcorrenciaRH>) => SchoolStore.updateOcorrenciaRH(id, u),
    deleteOcorrenciaRH: (id: string) => SchoolStore.deleteOcorrenciaRH(id),
    addCargoRH: (c: Omit<CargoRH, 'id'>) => SchoolStore.addCargoRH(c),
    updateCargoRH: (id: string, u: Partial<CargoRH>) => SchoolStore.updateCargoRH(id, u),
    deleteCargoRH: (id: string) => SchoolStore.deleteCargoRH(id),
    iniciarPausaPonto: (pontoId: string, tipo: PontoPausa['tipo'], motivo?: string) => SchoolStore.iniciarPausaPonto(pontoId, tipo, motivo),
    finalizarPausaPonto: (pontoId: string, pausaId: string) => SchoolStore.finalizarPausaPonto(pontoId, pausaId),
    fecharPontoColaborador: (pontoId: string, realEndTime?: string, notes?: string) => SchoolStore.fecharPontoColaborador(pontoId, realEndTime, notes),
    cloudState: SchoolStore.getCloudState(),
    bootstrapFromCloud: () => SchoolStore.bootstrapFromCloud(),
    pushToCloud: (options?: { silent?: boolean }) => SchoolStore.pushToCloud(options),
    pullFromCloud: (nocache?: boolean) => SchoolStore.pullFromCloud(nocache),
    getFullDatabaseSnapshot: () => SchoolStore.getFullDatabaseSnapshot(),
    applyDatabaseSnapshot: (raw: Record<string, any>) => SchoolStore.applyDatabaseSnapshot(raw),
    setAuthCollections: (
      payload: { userAccounts?: UserAccount[]; inviteLinks?: InviteLinkRecord[] },
      skipCloudSync = true
    ) => SchoolStore.setAuthCollections(payload, skipCloudSync),
  };
}

