export type PedagogicalDocStatus =
  | 'rascunho'
  | 'em_revisao'
  | 'conforme'
  | 'ajuste_solicitado';

export interface PedagogicalPpiDocument {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  teacherId?: string;
  teacherName: string;
  periodLabel: string;
  learningProfile?: string;
  needsAndAdaptations: string;
  objectives: string;
  strategies: string;
  evaluationCriteria: string;
  reviewDate: string; // YYYY-MM-DD
  attachmentName?: string;
  attachmentUrl?: string;
  status: PedagogicalDocStatus;
  coordinatorFeedback?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PedagogicalLessonPlan {
  id: string;
  classId: string;
  className: string;
  courseName?: string;
  moduleName?: string;
  teacherId?: string;
  teacherName: string;
  lessonDate: string; // YYYY-MM-DD
  topic: string;
  objectives: string;
  methodology: string;
  resources: string;
  assessmentMethod: string;
  homework?: string;
  attachmentName?: string;
  attachmentUrl?: string;
  status: PedagogicalDocStatus;
  coordinatorFeedback?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PedagogicalAlertAck {
  id: string;
  alertKey: string;
  action: 'resolvido' | 'whatsapp_enviado' | 'ciencia';
  note?: string;
  actorName: string;
  createdAt: string;
}

export type PedagogicalAlertCategory =
  | 'chamada'
  | 'diario'
  | 'notas'
  | 'correcao'
  | 'exercicio_aluno'
  | 'frequencia_aluno'
  | 'nota_aluno'
  | 'ppi'
  | 'plano_aula'
  | 'exercicio_doc';

export type PedagogicalAlertAudience = 'professor' | 'aluno' | 'conformidade';
export type PedagogicalAlertSeverity = 'critico' | 'atencao' | 'info';

export interface PedagogicalAlertItem {
  key: string;
  audience: PedagogicalAlertAudience;
  category: PedagogicalAlertCategory;
  severity: PedagogicalAlertSeverity;
  title: string;
  description: string;
  classId?: string;
  className?: string;
  teacherName?: string;
  studentId?: string;
  studentName?: string;
  phone?: string;
  parentPhone?: string;
  parentName?: string;
  dueDate?: string;
  daysOverdue?: number;
  targetTab: number; // tab index inside /professores
  actionLabel: string;
  whatsappMessage?: string;
  metaLabel?: string;
  sourceDocId?: string;
}
