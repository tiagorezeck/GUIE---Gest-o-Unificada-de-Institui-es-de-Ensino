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
  NotificationItem,
  SchoolInfo,
  UserProfile,
} from '../types';
import {
  INITIAL_ATTENDANCE,
  INITIAL_BILLETS,
  INITIAL_CLASSES,
  INITIAL_CONTRACTS,
  INITIAL_COURSES,
  INITIAL_GRADES,
  INITIAL_LESSON_LOGS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PROFILES,
  INITIAL_PRE_ENROLLMENTS,
  INITIAL_ROOMS,
  INITIAL_SCHOOL_INFO,
  INITIAL_STUDENTS,
  INITIAL_TEACHERS,
  INITIAL_TRANSACTIONS,
} from './mockData';

const PREFIX = 'sistema_escolar_v1_';

function getStored<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(PREFIX + key);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
}

function setStored<T>(key: string, value: T): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch (e) {
    console.error('Storage error', e);
  }
}

// In-memory global state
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
  notifications: getStored<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS),
  currentUser: getStored<UserProfile>('currentUser', INITIAL_PROFILES[0]),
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

  // RESET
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
      notifications: INITIAL_NOTIFICATIONS,
      currentUser: INITIAL_PROFILES[0],
    };
    Object.keys(state).forEach((k) => {
      setStored(k, (state as any)[k]);
    });
    this.addNotification({
      title: 'Sistema Restaurado',
      message: 'Os dados foram redefinidos para os valores de demonstração padrão.',
      type: 'info',
    });
    notify();
  },

  // USERS
  setCurrentUser(user: UserProfile) {
    state.currentUser = user;
    setStored('currentUser', user);
    notify();
  },

  // SCHOOL INFO
  updateSchoolInfo(info: Partial<SchoolInfo>) {
    state.schoolInfo = { ...state.schoolInfo, ...info };
    setStored('schoolInfo', state.schoolInfo);
    notify();
  },

  // STUDENTS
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

    // Add to class enrolled list
    if (studentData.classId) {
      this.addStudentToClass(studentData.classId, id);
    }

    // Auto-generate Contract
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

    // Auto-generate First 3 Billets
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
      message: `${newStudent.name} foi matriculado(a) com sucesso na turma ${newStudent.className}!`,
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

  // CLASSES
  addClass(classData: Omit<ClassItem, 'id' | 'enrolledStudentIds'>): ClassItem {
    const newClass: ClassItem = {
      ...classData,
      id: 'class-' + Date.now(),
      enrolledStudentIds: [],
    };
    state.classes = [newClass, ...state.classes];
    setStored('classes', state.classes);
    this.addNotification({
      title: 'Nova Turma Criada',
      message: `Turma "${newClass.name}" criada com sucesso para o curso ${newClass.courseName}.`,
      type: 'success',
      link: '/secretaria',
    });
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

  // PRE-ENROLLMENTS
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
      message: `${newPre.studentName} enviou solicitação para ${newPre.courseName} (${newPre.preferredShift}).`,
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
        name: `${pre.studentName} (Próprio/Responsável)`,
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
      notes: `Convertido de pré-matrícula em ${new Date().toLocaleDateString('pt-BR')}. Obs: ${pre.comments}`,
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

  // BILLETS (BAIXA DE BOLETOS)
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

    // Register income transaction in finances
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
      message: `Recebimento de R$ ${finalAmount.toFixed(2)} registrado para ${billet.studentName} via ${paymentMethod}.`,
      type: 'success',
      link: '/adm',
    });

    notify();
  },

  // COURSES & ROOMS
  addCourse(courseData: Omit<Course, 'id'>) {
    const newCourse: Course = { ...courseData, id: 'course-' + Date.now() };
    state.courses = [...state.courses, newCourse];
    setStored('courses', state.courses);
    notify();
  },

  updateCourse(id: string, updates: Partial<Course>) {
    state.courses = state.courses.map((c) => (c.id === id ? { ...c, ...updates } : c));
    setStored('courses', state.courses);
    notify();
  },

  deleteCourse(id: string) {
    state.courses = state.courses.filter((c) => c.id !== id);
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

  // FINANCES & TRANSACTIONS
  addTransaction(txData: Omit<Transaction, 'id'>) {
    const newTx: Transaction = { ...txData, id: 'tx-' + Date.now() };
    state.transactions = [newTx, ...state.transactions];
    setStored('transactions', state.transactions);
    notify();
  },

  // ATTENDANCE & GRADES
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
    this.addNotification({
      title: 'Chamada Salva com Sucesso',
      message: `Lista de presença salva para a data ${record.date}.`,
      type: 'success',
    });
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
    this.addNotification({
      title: 'Nota Lançada',
      message: `Média ${avg} salva para ${gradeData.studentName} (${status}).`,
      type: 'success',
    });
    notify();
  },

  addLessonLog(logData: Omit<LessonLog, 'id'>) {
    const newLog: LessonLog = { ...logData, id: 'log-' + Date.now() };
    state.lessonLogs = [newLog, ...state.lessonLogs];
    setStored('lessonLogs', state.lessonLogs);
    this.addNotification({
      title: 'Diário de Conteúdo Registrado',
      message: `Aula registrada: "${newLog.topic}".`,
      type: 'success',
    });
    notify();
  },

  // NOTIFICATIONS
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
};

// React hook for easy component consumption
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
    deleteRoom: (id: string) => SchoolStore.deleteRoom(id),
    addTransaction: (t: Omit<Transaction, 'id'>) => SchoolStore.addTransaction(t),
    saveAttendance: (r: Omit<AttendanceRecord, 'id'>) => SchoolStore.saveAttendance(r),
    saveGrade: (g: Omit<GradeRecord, 'id' | 'finalAverage' | 'status'>) => SchoolStore.saveGrade(g),
    addLessonLog: (l: Omit<LessonLog, 'id'>) => SchoolStore.addLessonLog(l),
    addNotification: (n: Omit<NotificationItem, 'id' | 'timestamp' | 'read'>) => SchoolStore.addNotification(n),
    markNotificationRead: (id: string) => SchoolStore.markNotificationRead(id),
    clearNotifications: () => SchoolStore.clearNotifications(),
  };
}
