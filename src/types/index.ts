export interface Address {
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
  zip: string;
}

export interface ParentInfo {
  name: string;
  cpf: string;
  relationship: string;
  phone: string;
  email: string;
  isFinancialResponsible: boolean;
}

export interface AcademicRecord {
  semester: string;
  courseName: string;
  finalGrade: number;
  attendancePercentage: number;
  status: 'Aprovado' | 'Reprovado' | 'Em curso';
}

export interface StudentDocument {
  id: string;
  name: string;
  type: string;
  uploadDate: string;
  status: 'Entregue' | 'Pendente';
}

export interface Student {
  id: string;
  name: string;
  cpf: string;
  rg: string;
  birthDate: string;
  gender: 'Masculino' | 'Feminino' | 'Outro';
  email: string;
  phone: string;
  address: Address;
  parent: ParentInfo;
  classId: string;
  className: string;
  courseId: string;
  courseName: string;
  enrollmentDate: string;
  monthlyFee: number;
  dueDay: number;
  status: 'Ativo' | 'Trancado' | 'Concluído' | 'Cancelado';
  photoUrl?: string;
  notes?: string;
  documents: StudentDocument[];
  academicHistory: AcademicRecord[];
}

export interface ClassItem {
  id: string;
  name: string;
  courseId: string;
  courseName: string;
  teacherId: string;
  teacherName: string;
  room: string;
  scheduleDays: string[];
  scheduleTime: string;
  maxCapacity: number;
  status: 'Aberta' | 'Em andamento' | 'Lotada' | 'Encerrada';
  startDate: string;
  endDate: string;
  enrolledStudentIds: string[];
}

export interface Course {
  id: string;
  name: string;
  level: string;
  workloadHours: number;
  monthlyFee: number;
  durationMonths: number;
  description: string;
}

export interface Teacher {
  id: string;
  name: string;
  email: string;
  phone: string;
  specialty: string;
}

export interface Room {
  id: string;
  name: string;
  capacity: number;
  equipment: string;
}

export interface PreEnrollment {
  id: string;
  studentName: string;
  email: string;
  phone: string;
  cpf: string;
  birthDate: string;
  courseId: string;
  courseName: string;
  preferredShift: 'Manhã' | 'Tarde' | 'Noite' | 'Sábado';
  comments: string;
  createdAt: string;
  status: 'Pendente' | 'Em Contato' | 'Matriculado' | 'Cancelado';
}

export interface Billet {
  id: string;
  billetNumber: string;
  studentId: string;
  studentName: string;
  studentCpf: string;
  courseName: string;
  className: string;
  amount: number;
  dueDate: string;
  status: 'Aberto' | 'Pago' | 'Vencido' | 'Cancelado';
  paidDate?: string;
  paidAmount?: number;
  paymentMethod?: 'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro';
  barcode: string;
  referenceMonth: string;
}

export interface Transaction {
  id: string;
  type: 'receita' | 'despesa';
  description: string;
  category: string;
  amount: number;
  date: string;
  status: 'Confirmado' | 'Pendente';
  paymentMethod: string;
}

export interface Contract {
  id: string;
  contractNumber: string;
  studentId: string;
  studentName: string;
  studentCpf: string;
  courseName: string;
  className: string;
  totalAmount: number;
  installments: number;
  installmentValue: number;
  startDate: string;
  endDate: string;
  status: 'Assinado' | 'Pendente' | 'Cancelado';
}

export interface AttendanceEntry {
  studentId: string;
  studentName: string;
  status: 'P' | 'F' | 'FJ';
  notes?: string;
}

export interface AttendanceRecord {
  id: string;
  classId: string;
  date: string;
  entries: AttendanceEntry[];
}

export interface GradeRecord {
  id: string;
  classId: string;
  studentId: string;
  studentName: string;
  exam1: number;
  exam2: number;
  activities: number;
  finalAverage: number;
  status: 'Aprovado' | 'Recuperação' | 'Reprovado' | 'Cursando';
  teacherObservations?: string;
}

export interface LessonLog {
  id: string;
  classId: string;
  date: string;
  topic: string;
  summary: string;
  homework: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  type: 'info' | 'success' | 'warning' | 'error';
  link?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: 'master' | 'secretaria' | 'professor' | 'aluno';
  avatar: string;
  teacherId?: string;
}

export interface SchoolInfo {
  name: string;
  cnpj: string;
  razaoSocial: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  directorName: string;
  pedagogicalCoordinator: string;
}
