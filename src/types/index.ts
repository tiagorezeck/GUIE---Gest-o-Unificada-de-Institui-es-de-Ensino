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
  rg?: string;
  profession?: string;
  birthDate?: string;
  relationship: string;
  phone: string;
  email: string;
  isFinancialResponsible: boolean;
  isSelfResponsible?: boolean;
}

export type CourseStudyMode = 'simultaneo' | 'sequencial';
export type StudentCourseEnrollmentStatus = 'Em andamento' | 'Aguardando' | 'Concluído';

export interface StudentCourseEnrollment {
  id: string;
  courseId?: string;
  courseName: string;
  classId?: string;
  className?: string;
  initialModule?: string;
  currentModule?: string;
  mode: CourseStudyMode;
  sequenceOrder: number;
  status: StudentCourseEnrollmentStatus;
  scheduleDays?: string[];
  scheduleTime?: string;
  room?: string;
  durationMonths?: number;
  baseMonthlyFee?: number;
  discountPercent?: number;
  monthlyFee?: number;
  totalCourseAmount?: number;
  startDate?: string;
  endDate?: string;
  isPrimary?: boolean;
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

export interface ClassTransferRecord {
  id: string;
  date: string;
  fromClassId?: string;
  fromClassName: string;
  fromCourseName?: string;
  toClassId: string;
  toClassName: string;
  toCourseName?: string;
  reason?: string;
  transferredBy?: string;
}

export interface StudentLifecycleEvent {
  id: string;
  type: 'transferencia' | 'suspensao' | 'reativacao' | 'cancelamento' | 'trancamento';
  date: string;
  title: string;
  details?: string;
  reason?: string;
  performedBy?: string;
}

export interface StudentSuspensionInfo {
  suspendedAt: string;
  reason: string;
  overdueAmount?: number;
  overdueCount?: number;
  suspendedBy?: string;
  reactivatedAt?: string;
  reactivatedBy?: string;
}

export interface StudentCancellationInfo {
  canceledAt: string;
  reason: string;
  notes?: string;
  billetAction?: 'cancel_all_open' | 'cancel_future_only' | 'keep_all';
  canceledBilletsCount?: number;
  canceledContractsCount?: number;
  canceledBy?: string;
}

export interface Student {
  id: string;
  enrollmentNumber?: string;
  name: string;
  cpf: string;
  rg: string;
  birthDate: string;
  gender: 'Masculino' | 'Feminino' | 'Outro';
  profession?: string;
  email: string;
  phone: string;
  address: Address;
  parent: ParentInfo;
  classId: string;
  className: string;
  courseId: string;
  courseName: string;
  enrollmentDate: string;
  enrollmentFee?: number;
  enrollmentDueDate?: string;
  enrollmentPaymentStatus?: 'Pago' | 'Agendado';
  enrollmentPaidDate?: string;
  enrollmentPaymentMethod?: 'Pix' | 'Débito' | 'Crédito' | 'Dinheiro' | 'Boleto';
  materialFee?: number;
  workbooksCount?: number;
  materialPaymentMethod?: string;
  fingerprintCard?: FingerprintBiometryCard;
  materialInstallments?: number;
  baseMonthlyFee?: number;
  discountPercent?: number;
  discountReason?: string;
  monthlyFee: number;
  packageId?: string;
  packageName?: string;
  packageDurationMonths?: number;
  dueDay: number;
  status: 'Ativo' | 'Suspenso' | 'Inativo' | 'Trancado' | 'Concluído' | 'Cancelado';
  photoUrl?: string;
  notes?: string;
  currentModule?: string;
  individualCourseName?: string;
  customScheduleDays?: string[];
  customScheduleTime?: string;
  customRoom?: string;
  enrolledCourses?: StudentCourseEnrollment[];
  enrolledModules?: {
    id: string;
    moduleName: string;
    courseName: string;
    gradeExam1?: number;
    gradeExam2?: number;
    gradeActivities?: number;
    finalGrade?: number;
    status?: 'Aprovado' | 'Recuperação' | 'Reprovado' | 'Cursando' | 'Pendente';
    attendancePct?: number;
    missedClasses?: number;
    totalClassesPlanned?: number;
  }[];
  documents: StudentDocument[];
  academicHistory: AcademicRecord[];
  classTransferHistory?: ClassTransferRecord[];
  lifecycleHistory?: StudentLifecycleEvent[];
  suspensionInfo?: StudentSuspensionInfo;
  cancellationInfo?: StudentCancellationInfo;
}

export interface ClassItem {
  id: string;
  name: string;
  courseId: string;
  courseName: string;
  teacherId: string;
  teacherName: string;
  room: string;
  rooms?: string[];
  scheduleDays: string[];
  scheduleTime: string;
  maxCapacity: number;
  status: 'Aberta' | 'Em andamento' | 'Lotada' | 'Encerrada';
  startDate: string;
  endDate: string;
  enrolledStudentIds: string[];
  gradingConfig?: GradingConfig;
}

export interface Course {
  id: string;
  name: string;
  level: string;
  workloadHours: number;
  monthlyFee: number;
  durationMonths: number;
  description: string;
  modules?: string[];
  rooms?: string[];
}

export type PackageDurationMode = 'sum' | 'custom';

export interface CoursePackageItem {
  courseId: string;
  courseName: string;
  durationMonths: number;
  monthlyFee: number;
}

export interface CoursePackage {
  id: string;
  name: string;
  description?: string;
  items: CoursePackageItem[];
  deliveryMode: CourseStudyMode;
  durationMode: PackageDurationMode;
  customDurationMonths?: number;
  monthlyFee: number;
  active?: boolean;
  createdAt?: string;
  updatedAt?: string;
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
  unitName?: string;
  floor?: string;
  qrToken?: string;
  qrVersion?: number;
  qrEnabled?: boolean;
  qrUpdatedAt?: string;
  active?: boolean;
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
  paymentDate?: string;
  paidAmount?: number;
  paymentMethod?: 'Pix' | 'Boleto' | 'Cartão' | 'Débito' | 'Crédito' | 'Dinheiro';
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
  contaId?: string;
}

export type TipoGrupoContabil =
  | 'ativo'
  | 'passivo'
  | 'patrimonio'
  | 'receita'
  | 'deducao'
  | 'custo'
  | 'despesa'
  | 'financeiro'
  | 'nao_operacional';

export interface PlanoContaItem {
  codigo: string;
  nome: string;
  tipo: TipoGrupoContabil;
  grupo?: string;
  descricao?: string;
}

export interface FinancialAccount {
  id: string;
  label?: string;
  name?: string;
  nome?: string;
  type: 'corrente' | 'poupanca' | 'investimento' | 'cartao_credito' | 'caixa_fisico' | 'carteira' | 'cofre' | 'outro';
  institution?: string;
  banco?: string;
  agency?: string;
  accountNumber?: string;
  saldo?: number;
  initialBalance?: number;
  creditLimit?: number;
  closingDay?: number;
  dueDay?: number;
  color?: string;
  pixKey?: string;
}

export interface MovimentacaoCaixa {
  id: string;
  tipo: 'entrada' | 'saida' | 'transferencia';
  descricao: string;
  valor: number;
  data: string;
  categoria: string;
  formaPagamento?: 'pix' | 'boleto' | 'cartao_credito' | 'cartao_debito' | 'debito' | 'dinheiro' | 'transferencia' | string;
  contaId?: string;
  toAccountId?: string;
  status?: 'confirmado' | 'pendente' | string;
  documento?: string;
}

export interface Despesa {
  id: string;
  descricao: string;
  valor: number;
  categoria: string;
  dataVencimento: string;
  dataPagamento?: string;
  pago?: boolean;
  status?: 'pendente' | 'pago' | 'atrasado';
  formaPagamento?: string;
  contaId?: string;
  fornecedor?: string;
}

export interface MetaVendedor {
  id: string;
  vendedorId?: string;
  vendedorNome: string;
  avatar?: string;
  metaValor: number; // Meta de faturamento em R$
  metaContratos: number; // Meta de contratos / matrículas fechadas
  metaProspects: number; // Meta de prospects / leads trabalhados
  realizadoValor?: number;
  realizadoContratos?: number;
  realizadoProspects?: number;
}

export interface MetasGerais {
  taxaRetencaoAlvo: number; // Meta de Retenção de Alunos (Professores), ex: 95 (%)
  taxaCancelamentoMax: number; // Taxa Máxima de Cancelamento (Secretaria), ex: 3.0 (%)
  taxaInadimplenciaMax: number; // Taxa Máxima de Inadimplência (Financeiro), ex: 5.0 (%)
  metaNovosContratos?: number;
  metaNovosProspects?: number;
  tetoDespesas?: number;
}

export interface MetaFinanceira {
  id: string;
  periodo: string;
  receitaAlvo: number;
  despesaTeto: number;
  lucroAlvo: number;
  margemEbitdaAlvo: number;
  notas?: string;
  metasVendedores?: MetaVendedor[];
  metasGerais?: MetasGerais;
}

export interface ReconciliationItem {
  id: string;
  data: string;
  descricao: string;
  valor: number;
  tipo: 'credito' | 'debito';
  documento?: string;
  status: 'pendente' | 'conciliado' | 'divergente';
  matchedTxId?: string;
}


export interface ContractClause {
  id: string;
  title: string;
  body: string;
}

export interface ContractTemplate {
  id: string;
  title: string;
  description: string;
  presentationText: string;
  clauses: ContractClause[];
  includeFichaMatricula?: boolean;
  headerSubtitle?: string;
  fichaStudentSectionTitle?: string;
  fichaCourseSectionTitle?: string;
  fichaPaymentSectionTitle?: string;
  paymentNotesText?: string;
  closingNoteText?: string;
  isDefault: boolean;
  version: number;
  updatedAt: string;
  updatedBy: string;
}

export interface ContractTemplateVersion {
  id: string;
  templateId: string;
  version: number;
  title: string;
  presentationText: string;
  clauses: ContractClause[];
  includeFichaMatricula?: boolean;
  headerSubtitle?: string;
  fichaStudentSectionTitle?: string;
  fichaCourseSectionTitle?: string;
  fichaPaymentSectionTitle?: string;
  paymentNotesText?: string;
  closingNoteText?: string;
  savedAt: string;
  savedBy: string;
  changeSummary?: string;
}

export interface SchoolRepresentative {
  id: string;
  name: string;
  cpf: string;
  title: string;
  email: string;
  phone: string;
  isDefault: boolean;
  signatureDataUrl?: string;
}

export interface DefaultWitness {
  id: string;
  name: string;
  cpf: string;
  rg?: string;
  signatureDataUrl?: string;
  isDefault: boolean;
  createdAt?: string;
}

export type GuieSignEmailStatus =
  | 'Aguardando envio'
  | 'Enviando'
  | 'Aceito pelo servidor'
  | 'Entregue'
  | 'Falha no envio'
  | 'Rejeitado';

export interface GuieSignEmailLog {
  id: string;
  recipientType: 'contratante' | 'escola';
  recipientName: string;
  recipientEmail: string;
  subject: string;
  status: GuieSignEmailStatus;
  attempts: number;
  lastAttemptAt?: string;
  serverMessageId?: string;
  serverResponse?: string;
  errorMessage?: string;
  deliveryConfirmedAt?: string;
}

export interface GuieSignOtpLog {
  channel: 'email' | 'whatsapp' | 'admin_presencial';
  destinationMasked?: string;
  sentAt?: string;
  validatedAt?: string;
  valid: boolean;
  methodNote?: string;
}

export interface GuieSignContractRecord {
  operationId: string;
  verificationCode: string;
  certificateNumber: string;
  method: 'tablet' | 'qrcode';
  version: number;
  consentText: string;
  consentAccepted: boolean;
  consentAt: string;
  photoDataUrl?: string;
  photoCapturedAt?: string;
  photoAuthorizationText?: string;
  photoFailureReason?: string;
  biometryMode?: ContractBiometryMode;
  fingerprintCard?: FingerprintBiometryCard;
  signatureCapturedAt: string;
  signerName: string;
  signerCpf: string;
  signerPhone?: string;
  signerEmail?: string;
  signerIp: string;
  signerDevice: string;
  otpValidation?: GuieSignOtpLog;
  finalPdfHash: string;
  finalPdfBase64?: string;
  finalPdfUrl?: string;
  finalPdfDriveFileId?: string;
  certificatePdfBase64?: string;
  certificatePdfUrl?: string;
  certificatePdfDriveFileId?: string;
  emailLogs: GuieSignEmailLog[];
  completedAt: string;
}

export interface GuieSignAuditEntry {
  id: string;
  operationId: string;
  contractId: string;
  contractNumber: string;
  documentVersion: number;
  signerName: string;
  signerCpf: string;
  method: 'tablet' | 'qrcode';
  status: 'iniciado' | 'cancelado' | 'falha' | 'concluido';
  stepReached: string;
  failureOrCancelReason?: string;
  consentAt?: string;
  otpValidatedAt?: string;
  photoCapturedAt?: string;
  photoDataUrl?: string;
  signatureCapturedAt?: string;
  signatureDataUrl?: string;
  signerIp: string;
  signerDevice: string;
  finalPdfHash?: string;
  verificationCode?: string;
  certificateNumber?: string;
  emailLogs?: GuieSignEmailLog[];
  createdAt: string;
  updatedAt: string;
}

export type ContractAddendumReason =
  | 'Prorrogação de Prazo'
  | 'Ajuste de Valores e Parcelas'
  | 'Inclusão de Cursos ou Serviços'
  | 'Alteração de Forma de Pagamento'
  | 'Novas Regras / Acordo Específico';

export interface ContractAddendum {
  id: string;
  contractId: string;
  addendumNumber: string;
  sequence: number;
  title: string;
  reason: ContractAddendumReason;
  effectiveDate: string;
  previousEndDate?: string;
  newEndDate?: string;
  additionalMonths?: number;
  previousTotalAmount?: number;
  newTotalAmount?: number;
  additionalInstallments?: number;
  newInstallmentValue?: number;
  previousPaymentMethod?: string;
  newPaymentMethod?: string;
  previousDueDay?: number;
  newDueDay?: number;
  addedOrAdjustedServices?: string;
  newCourses?: StudentCourseEnrollment[];
  newRulesAndClauses: string;
  notes?: string;
  renderedHtml: string;
  status: 'Pendente' | 'Assinado' | 'Cancelado';
  clientSignatureDataUrl?: string;
  clientSignedAt?: string;
  clientSignedByName?: string;
  schoolSignatureDataUrl?: string;
  schoolSignedAt?: string;
  schoolSignedByName?: string;
  createdAt: string;
  createdBy: string;
}

export interface Contract {
  id: string;
  contractNumber: string;
  studentId: string;
  studentName: string;
  studentCpf: string;
  responsibleName?: string;
  responsibleCpf?: string;
  courseName: string;
  className: string;
  packageId?: string;
  packageName?: string;
  contractedCourses?: StudentCourseEnrollment[];
  courseDeliveryMode?: 'simultaneo' | 'sequencial' | 'misto';
  sellerName?: string;
  saleSplits?: SaleParticipantSplit[];
  leadId?: string;
  sellerSignatureDataUrl?: string;
  schoolRepresentativeName?: string;
  totalAmount: number;
  originalInstallmentValue?: number;
  discountPercent?: number;
  discountAmount?: number;
  discountReason?: string;
  enrollmentFee?: number;
  enrollmentDueDate?: string;
  enrollmentPaymentStatus?: 'Pago' | 'Agendado';
  enrollmentPaymentMethod?: 'Pix' | 'Débito' | 'Crédito' | 'Dinheiro' | 'Boleto';
  installments: number;
  installmentValue: number;
  dueDay?: number;
  studentProfession?: string;
  paymentMethod?: string;
  entryPaymentDate?: string;
  administrativeFee?: number;
  punctualityDiscountPercent?: number;
  materialFee?: number;
  workbooksCount?: number;
  materialPaymentMethod?: string;
  materialInstallments?: number;
  startDate: string;
  endDate: string;
  status: 'Assinado' | 'Pendente' | 'Cancelado' | 'Rascunho';
  manualSigned?: boolean;
  templateId?: string;
  templateVersion?: number;
  documentVersion?: number;
  isLockedSigned?: boolean;
  renderedText?: string;
  hasCustomClauses?: boolean;
  signatureDataUrl?: string; // Client signature
  signedAt?: string;
  signedByName?: string;
  schoolSignatureDataUrl?: string; // School representative signature
  schoolSignedAt?: string;
  schoolSignedByName?: string;
  selectedWitnessIds?: string[];
  witnessSnapshots?: Array<{
    id: string;
    name: string;
    cpf: string;
    rg?: string;
    signatureDataUrl?: string;
  }>;
  guieSign?: GuieSignContractRecord;
  fingerprintCard?: FingerprintBiometryCard;
  hashValidation?: string;
  classScheduleOverride?: string;
  notes?: string;
  addendums?: ContractAddendum[];
  canceledAt?: string;
  cancellationReason?: string;
  canceledBy?: string;
  createdAt?: string;
  createdBy?: string;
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
  moduleName?: string;
  lessonJustification?: string;
  updatedAt?: string;
  entries: AttendanceEntry[];
}

export interface AssessmentDefinition {
  id: string;
  name: string;
  shortName?: string;
  weight: number;
  maxScore: number;
}

export interface GradingConfig {
  passingAverage: number;
  recoveryAverage: number;
  calculationMode: 'ponderada' | 'simples';
  assessments: AssessmentDefinition[];
}

export interface GradeAssessmentScore {
  assessmentId: string;
  name: string;
  weight: number;
  score: number;
  maxScore?: number;
}

export interface GradeRecord {
  id: string;
  classId: string;
  studentId: string;
  studentName: string;
  courseName?: string;
  moduleName?: string;
  periodLabel?: string;
  evaluationDate?: string;
  updatedAt?: string;
  exam1: number;
  exam2: number;
  activities: number;
  assessments?: GradeAssessmentScore[];
  passingAverageApplied?: number;
  finalAverage: number;
  status: 'Aprovado' | 'Recuperação' | 'Reprovado' | 'Cursando';
  teacherObservations?: string;
}

export interface LessonLog {
  id: string;
  classId: string;
  date: string;
  moduleName?: string;
  topic: string;
  summary: string;
  homework: string;
  justification?: string;
  teacherName?: string;
  updatedAt?: string;
}

export type DiaryPeriodType =
  | 'mensal'
  | 'bimestral'
  | 'trimestral'
  | 'semestral'
  | 'anual'
  | 'personalizado';

export interface TeacherDiaryClosingDocument {
  id: string;
  classId: string;
  className: string;
  courseName: string;
  teacherId?: string;
  teacherName: string;
  year: number;
  periodType: DiaryPeriodType;
  periodLabel: string;
  startDate: string;
  endDate: string;
  totalLessons: number;
  summaryObservations?: string;
  signatureDataUrl: string;
  signatureSource: 'cadastro' | 'manuscrita';
  signedAt: string;
  signedBy: string;
  verificationHash: string;
  statsSnapshot: {
    studentsCount: number;
    avgAttendancePct: number;
    modulesCount: number;
    gradesCount: number;
    occurrencesCount: number;
    absencesCount: number;
    justifiedAbsencesCount: number;
  };
}

export interface StudyMaterial {
  id: string;
  classId: string;
  className: string;
  title: string;
  description: string;
  fileType: 'PDF' | 'Link' | 'Audio' | 'Video';
  fileUrl: string;
  downloadUrl?: string;
  driveFileId?: string;
  uploadDate: string;
  uploadedBy: string;
}

export type AnnouncementDisplayType = 'slide' | 'popup';

export type AnnouncementTargetGroup =
  | 'alunos'
  | 'pais'
  | 'professores'
  | 'colaboradores';

export type AnnouncementSlideTemplate =
  | 'classico'
  | 'destaques'
  | 'alerta'
  | 'informativo'
  | 'cta';

export interface SchoolAnnouncement {
  id: string;
  title: string;
  content: string;
  date: string;
  author: string;
  target: 'todos' | 'alunos' | 'pais' | 'professores' | 'colaboradores' | 'equipe' | string;
  targets?: AnnouncementTargetGroup[];
  priority: 'normal' | 'importante';
  category?: 'aviso' | 'propaganda' | 'evento';
  displayType?: AnnouncementDisplayType;
  slideTemplate?: AnnouncementSlideTemplate;
  imageUrl?: string;
  showAsPopup?: boolean;
  popupMode?: 'auto' | 'arte' | 'mensagem';
  reShowInSession?: boolean;
  startsAt?: string;
  eventDate?: string;
  expiresAt?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  active?: boolean;
}

export interface DocumentRequest {
  id: string;
  studentId: string;
  studentName: string;
  docType: string;
  requestDate: string;
  status: 'Pendente' | 'Processando' | 'Disponível' | 'Entregue';
  pickupNotes?: string;
}

export interface NotificationLog {
  id: string;
  recipientName: string;
  recipientContact?: string;
  channel: 'WhatsApp' | 'Email';
  message: string;
  sentAt: string;
  status: 'Enviado' | 'Entregue' | 'Na fila' | 'Falha' | 'Registrado (Manual)';
  errorMessage?: string;
  serverMessageId?: string;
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

export type AccountStatus = 'pendente' | 'ativo' | 'bloqueado' | 'rejeitado';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role:
    | 'master'
    | 'socio'
    | 'diretor'
    | 'secretaria'
    | 'comercial'
    | 'marketing'
    | 'professor'
    | 'instrutor'
    | 'limpeza'
    | 'freelancer'
    | 'aluno'
    | 'familia';
  secondaryRoles?: UserProfile['role'][];
  avatar: string;
  teacherId?: string;
  studentId?: string;
  linkedStudentIds?: string[];
  colaboradorId?: string;
  needsSetup?: boolean;
}

export interface PendingColaboradorData {
  cpf?: string;
  rg?: string;
  birthDate?: string;
  jobTitle?: string;
  department?:
    | 'Pedagógico'
    | 'Comercial'
    | 'Secretaria'
    | 'Financeiro'
    | 'Direção'
    | 'Marketing'
    | 'Operacional & Manutenção'
    | 'Geral';
  contractType?: 'CLT' | 'PJ' | 'Horista' | 'Freelancer' | 'Estágio';
  pixKey?: string;
  bankInfo?: string;
  signatureDataUrl?: string;
  notes?: string;
  secondaryRoles?: UserProfile['role'][];
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserProfile['role'];
  secondaryRoles?: UserProfile['role'][];
  requestedRole?: UserProfile['role'];
  status: AccountStatus;
  avatar?: string;
  teacherId?: string;
  studentId?: string;
  linkedStudentIds?: string[];
  colaboradorId?: string;
  inviteCodeUsed?: string;
  accessNotes?: string;
  createdAt: string;
  approvedAt?: string;
  approvedBy?: string;
  needsSetup?: boolean;
  hasPassword?: boolean;
  allowFirstAccessPassword?: boolean;
  passwordPendingApproval?: boolean;
  passwordRequestedAt?: string;
  pendingColaboradorData?: PendingColaboradorData;
}

export interface InviteLinkRecord {
  id: string;
  code: string;
  label: string;
  inviteType?: 'acesso_simples' | 'colaborador_completo';
  defaultRole: UserProfile['role'];
  defaultJobTitle?: string;
  defaultDepartment?:
    | 'Pedagógico'
    | 'Comercial'
    | 'Secretaria'
    | 'Financeiro'
    | 'Direção'
    | 'Marketing'
    | 'Operacional & Manutenção'
    | 'Geral';
  targetColaboradorId?: string;
  allowRoleSelection: boolean;
  requiresApproval: boolean;
  createdBy: string;
  createdAt: string;
  expiresAt?: string;
  active: boolean;
  usageCount: number;
}

export interface PontoGeofenceConfig {
  enabled: boolean;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  addressLabel?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface PedagogicalRequiredFieldsConfig {
  requireLessonSummary: boolean;
  requireStudentAttendance: boolean;
  requireActivities: boolean;
  requireOccurrences: boolean;
  requireObservations: boolean;
}

export interface GeneralUnitQrConfig {
  token: string;
  version: number;
  enabled: boolean;
  updatedAt: string;
}

export type PontoVerificationMode = 'qr' | 'biometria' | 'hibrido';
export type ContractBiometryMode = 'facial' | 'digital_aparelho' | 'ambos';

export interface BiometryReaderConfig {
  enabled?: boolean;
  bridgeUrl?: string;
  model?: string;
  vendor?: string;
}

export interface FingerprintBiometryCard {
  id: string;
  fingerLabel:
    | 'Polegar Direito'
    | 'Indicador Direito'
    | 'Polegar Esquerdo'
    | 'Indicador Esquerdo'
    | 'Outro';
  imageDataUrl?: string;
  imageDriveUrl?: string;
  templateHashSha256: string;
  captureSource: 'leitor_usb' | 'upload_manual' | 'passkey_dispositivo';
  readerModel?: string;
  capturedAt: string;
  lgpdConsentAccepted: boolean;
  lgpdConsentText: string;
  lgpdConsentAt: string;
  capturedBy?: string;
}

export interface PontoModuleSettings {
  requireAuthorizedDevice: boolean;
  requireGeoForGeneral: boolean;
  requireGeoForPedagogical: boolean;
  requireQrForGeneral?: boolean;
  pontoVerificationMode?: PontoVerificationMode;
  contractBiometryMode?: ContractBiometryMode;
  biometryReader?: BiometryReaderConfig;
  generalQrToken?: string;
  generalQrVersion?: number;
  generalQrEnabled?: boolean;
  generalUnitQrs?: Record<string, GeneralUnitQrConfig>;
  allowDynamicQrChallenge: boolean;
  defaultEntryToleranceMinutes: number;
  defaultExitToleranceMinutes: number;
  classQrEarlyMinutes: number;
  classQrLateMinutes: number;
  unclosedLessonGraceMinutes: number;
  pedagogicalRequiredFields: PedagogicalRequiredFieldsConfig;
  units?: string[];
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
  logoUrl?: string;
  pontoGeofence?: PontoGeofenceConfig;
  pontoSettings?: PontoModuleSettings;
  enrollmentSeqPrefix?: string;
  enrollmentSeqNext?: number;
  enrollmentSeqPadding?: number;
  contractSeqPrefix?: string;
  contractSeqNext?: number;
  contractSeqPadding?: number;
  gradingConfig?: GradingConfig;
}

export type LeadStage =
  | 'novo'
  | 'contato'
  | 'visita'
  | 'proposta'
  | 'matriculado'
  | 'perdido';

export interface LeadInteraction {
  id: string;
  date: string;
  type: 'Ligação' | 'WhatsApp' | 'E-mail' | 'Visita Presencial' | 'Reunião Online';
  notes: string;
  user: string;
}

export interface SaleParticipantSplit {
  colaboradorId?: string;
  name: string;
  shareType: 'percent' | 'amount';
  value: number;
  computedPercent?: number;
  computedAmount?: number;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  email: string;
  courseOfInterest: string;
  preferredShift: 'Manhã' | 'Tarde' | 'Noite' | 'Sábado';
  stage: LeadStage;
  source: string;
  estimatedValue: number;
  assignedTo: string;
  nextFollowUpDate?: string;
  notes?: string;
  createdAt: string;
  convertedStudentId?: string;
  noFunil?: boolean;
  statusLead?: 'ativo' | 'excluido';
  classificacao?: 'Frio' | 'Morno' | 'Quente';
  isMacro?: boolean;
  parentName?: string;
  childName?: string;
  childAge?: number | string;
  closingSplits?: SaleParticipantSplit[];
  closedValue?: number;
  closedAt?: string;
  closedBy?: string;
  interactions: LeadInteraction[];
}

export interface MarketingCampaign {
  id: string;
  name: string;
  channel: 'Meta (Instagram/FB)' | 'Google Ads' | 'Indicação' | 'Outdoor & Panfleto' | 'Parcerias' | 'WhatsApp';
  budget: number;
  spent: number;
  leadsGenerated: number;
  conversions: number;
  targetCourse: string;
  startDate: string;
  endDate: string;
  status: 'Ativa' | 'Pausada' | 'Encerrada' | 'Planejada';
  utmSource: string;
  description: string;
}

export interface PedagogicalOccurrence {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  date: string;
  type: 'Elogio' | 'Advertência' | 'Atraso' | 'Dificuldade de Aprendizagem' | 'Atendimento aos Pais' | 'Outro';
  category?: 'Pedagógica' | 'Comportamental' | 'Disciplinar';
  severity: 'baixa' | 'média' | 'alta';
  title: string;
  description: string;
  registeredBy: string;
  notifiedParents: boolean;
  showInParentsPortalAndHistory?: boolean;
}

export interface CourseSubject {
  id: string;
  courseId: string;
  courseName: string;
  name: string;
  code?: string;
  workloadHours: number;
  description: string;
  order: number;
}

export interface CourseAssignment {
  id: string;
  classId: string;
  className: string;
  subjectId?: string;
  subjectName?: string;
  teacherId: string;
  teacherName: string;
  title: string;
  description: string;
  dueDate: string;
  maxScore: number;
  attachmentName?: string;
  attachmentUrl?: string;
  downloadUrl?: string;
  driveFileId?: string;
  allowFileUpload: boolean;
  createdAt: string;
}

export interface StudentSubmission {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  classId: string;
  studentId: string;
  studentName: string;
  submittedAt: string;
  submissionType: 'file' | 'text' | 'mixed';
  textContent?: string;
  fileName?: string;
  fileUrl?: string;
  downloadUrl?: string;
  driveFileId?: string;
  externalLink?: string;
  status: 'Pendente' | 'Corrigido';
  score?: number;
  teacherFeedback?: string;
  evaluatedAt?: string;
  evaluatedBy?: string;
}

export interface ContractDocument {
  id: string;
  contractNumber: string;
  studentId: string;
  studentName: string;
  studentCpf: string;
  courseId: string;
  courseName: string;
  className: string;
  totalAmount: number;
  installments: number;
  installmentValue: number;
  startDate: string;
  endDate: string;
  signatureDataUrl?: string;
  signedAt?: string;
  signedByName?: string;
  status: 'Assinado' | 'Pendente' | 'Cancelado';
  hashValidation: string;
  notes?: string;
}

export interface SchoolCalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD (optional multi-day range)
  startTime: string; // HH:MM
  endTime?: string; // HH:MM
  type: 'evento' | 'reuniao' | 'avaliacao' | 'reposicao' | 'feriado' | 'fechamento' | 'workshop' | 'cancelado';
  classId?: string; // Optional: specific class, or empty for all/general
  className?: string;
  room?: string;
  teacherName?: string;
  color?: 'amber' | 'blue' | 'purple' | 'emerald' | 'rose' | 'indigo' | 'slate';
  description?: string;
  isRecurring?: boolean;
  suspendClasses?: boolean; // When true on feriado/fechamento, marks school closed
  audience?: 'todos' | 'turma' | 'professores' | 'responsaveis';
  createdAt?: string;
}

export interface CargoRH {
  id: string;
  title: string;
  department: 'Pedagógico' | 'Comercial' | 'Secretaria' | 'Financeiro' | 'Direção' | 'Marketing' | 'Operacional & Manutenção' | 'Geral';
  contractModels: ('CLT' | 'PJ' | 'Horista' | 'Freelancer' | 'Estágio')[];
  suggestedSalaryOrRate?: number;
  rateType?: 'mensal' | 'hora' | 'diaria' | 'comissao' | 'fixo_comissao' | 'fixo_fechamento';
  commissionPercent?: number;
  closingBonusPerEnrollment?: number;
  defaultRole?: Colaborador['role'];
  pontoExemptByDefault?: boolean;
  description?: string;
  active: boolean;
}

export interface PontoPausa {
  id: string;
  tipo: 'Almoço' | 'Lanche' | 'Médico' | 'Serviço Externo' | 'Outros';
  startTime: string; // HH:mm
  endTime?: string; // HH:mm
  durationMinutes?: number;
  motivo?: string;
}

export type RemuneracaoTipo =
  | 'mensal'
  | 'pro_labore'
  | 'hora'
  | 'diaria'
  | 'comissao'
  | 'fixo_comissao'
  | 'fixo_fechamento';

export interface ColaboradorFuncao {
  id: string;
  role: Colaborador['role'];
  title: string;
  department: 'Pedagógico' | 'Comercial' | 'Secretaria' | 'Financeiro' | 'Direção' | 'Marketing' | 'Operacional & Manutenção' | 'Geral';
  contractType: 'CLT' | 'PJ' | 'Horista' | 'Freelancer' | 'Estágio';
  remunerationType: RemuneracaoTipo;
  amount: number;
  commissionPercent?: number;
  closingBonusPerEnrollment?: number;
  expectedUnits?: number;
  scheduleId?: string;
  dailyWorkloadHours?: number;
  weeklyHours?: number;
  unitName?: string;
  notes?: string;
}

export interface Colaborador {
  id: string;
  name: string;
  email: string;
  phone: string;
  cpf: string;
  rg?: string;
  birthDate?: string;
  gender?: 'Masculino' | 'Feminino' | 'Outro' | 'Não informado';
  address?: Address;
  role:
    | 'master'
    | 'socio'
    | 'diretor'
    | 'secretaria'
    | 'comercial'
    | 'marketing'
    | 'professor'
    | 'instrutor'
    | 'limpeza'
    | 'freelancer'
    | 'coordenador'
    | 'financeiro'
    | 'operacional';
  secondaryRoles?: Colaborador['role'][];
  funcoes?: ColaboradorFuncao[];
  pontoEnabled?: boolean;
  jobTitle: string;
  department: 'Pedagógico' | 'Comercial' | 'Secretaria' | 'Financeiro' | 'Direção' | 'Marketing' | 'Operacional & Manutenção' | 'Geral';
  contractType: 'CLT' | 'PJ' | 'Horista' | 'Freelancer' | 'Estágio';
  baseSalary?: number;
  hourlyRate?: number;
  weeklyHours?: number;
  dailyWorkloadHours?: number;
  defaultScheduleId?: string;
  unitName?: string;
  hourBankMinutes?: number;
  hourBankUpdatedAt?: string;
  hourBankNotes?: string;
  hireDate: string;
  status: 'Ativo' | 'Férias' | 'Afastado' | 'Desligado';
  avatar?: string;
  teacherId?: string;
  userProfileId?: string;
  paymentDay?: '5º dia útil' | '01' | '05' | '10' | '15' | '30';
  pixKey?: string;
  bankInfo?: string;
  signatureDataUrl?: string;
  signatureEnabled?: boolean;
  notes?: string;
}

export type PontoModality = 'geral' | 'pedagogico';

export type PontoRegimeIsolation =
  | 'clt_mensalista'
  | 'clt_horista'
  | 'freelancer'
  | 'pj_mensal'
  | 'estagio'
  | 'multi_funcao';

export interface PontoRuleSnapshot {
  version: number;
  capturedAt: string;
  colaboradorId: string;
  funcaoId?: string;
  funcaoTitle: string;
  role: Colaborador['role'];
  contractType: Colaborador['contractType'];
  remunerationType: RemuneracaoTipo;
  regime: PontoRegimeIsolation;
  unitAmount: number;
  scheduleId?: string;
  scheduleName?: string;
  scheduleType?: WorkSchedule['type'];
  plannedStartTime?: string;
  plannedEndTime?: string;
  expectedWorkloadMinutes: number;
  expectedBreakMinutes: number;
  toleranceEntryMinutes: number;
  toleranceExitMinutes: number;
  allowAutoCompensation: boolean;
  overtimePolicy: WorkSchedule['overtimePolicy'];
}

export interface PontoImmutableOriginal {
  recordedAt: string;
  date: string;
  startTime: string;
  realEndTime?: string;
  lunchStart?: string;
  lunchEnd?: string;
  pausas?: PontoPausa[];
  durationMinutes: number;
  funcaoId?: string;
  funcaoTitle?: string;
  classId?: string;
  className?: string;
  roomId?: string;
  roomName?: string;
  deviceId?: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface PontoRecord {
  id: string;
  colaboradorId: string;
  colaboradorNome: string;
  userId?: string;
  date: string;
  modality?: PontoModality;
  tipo: 'aula_turma' | 'manual' | 'escola_presencial';
  classId?: string;
  className?: string;
  roomId?: string;
  roomName?: string;
  unitName?: string;
  startTime: string; // HH:mm
  lunchStart?: string; // HH:mm
  lunchEnd?: string; // HH:mm
  expectedEndTime?: string; // HH:mm
  realEndTime?: string; // HH:mm
  durationMinutes: number;
  registeredMinutes?: number;
  workedMinutes?: number;
  computableMinutes?: number;
  remunerableMinutes?: number;
  pauseDeductedMinutes?: number;
  expectedWorkloadMinutes?: number;
  overtimeMinutes?: number;
  deficitMinutes?: number;
  surplusMinutes?: number;
  status: 'em_andamento' | 'finalizado' | 'ajustado_gestor' | 'pendente_fechamento';
  discountMinutes: number;
  discountReason?: string;
  adjustedBy?: string;
  adjustedAt?: string;
  adjustmentReason?: string;
  correctionOfPontoId?: string;
  latitude?: number;
  longitude?: number;
  locationName?: string;
  locationStatus?: 'Escola Confirmada' | 'GPS Registrado' | 'Local Externo' | 'Sem Localização';
  pausas?: PontoPausa[];
  funcaoId?: string;
  funcaoTitle?: string;
  scheduleId?: string;
  deviceId?: string;
  deviceLabel?: string;
  ipAddress?: string;
  userAgent?: string;
  qrNonce?: string;
  qrValidatedAt?: string;
  pedagogicalExecutionId?: string;
  substitutionId?: string;
  overlapDetected?: boolean;
  overlapMinutes?: number;
  overlapWithPontoIds?: string[];
  ruleSnapshot?: PontoRuleSnapshot;
  originalData?: PontoImmutableOriginal;
  receiptCode?: string;
  recordHash?: string;
  previousRecordHash?: string;
  notes?: string;
  registrationOrigin?: 'qr_code' | 'contingencia_manual' | 'offline_qr' | 'offline_manual' | 'ajuste_gestor';
  verificationMethod?: 'qr' | 'biometria_aparelho' | 'passkey' | 'contingencia_manual';
  biometryHash?: string;
  contingencyReason?: string;
  pendingApproval?: boolean;
  syncStatus?: 'sincronizado' | 'pendente_sync' | 'erro_sync';
  offlineClientId?: string;
  syncedAt?: string;
  capturedOfflineAt?: string;
}

export type EmployeeDocumentCategory =
  | 'Holerite'
  | 'Folha de Ponto'
  | 'Recibo'
  | 'Contrato'
  | 'Admissional'
  | 'Atestado'
  | 'ASO'
  | 'Certificado'
  | 'Avaliação'
  | 'Termo'
  | 'Advertência'
  | 'Outros';

export interface EmployeeDocumentRecord {
  id: string;
  colaboradorId: string;
  colaboradorNome: string;
  title: string;
  category: EmployeeDocumentCategory;
  referenceMonth?: string; // YYYY-MM
  fileName: string;
  mimeType: string;
  fileUrl: string;
  downloadUrl?: string;
  driveFileId?: string;
  status: 'Pendente' | 'Visualizado' | 'Assinado';
  requiresSignature: boolean;
  sentAt: string;
  sentBy: string;
  viewedAt?: string;
  signedAt?: string;
  signedByName?: string;
  signedFileName?: string;
  signedFileUrl?: string;
  signedDownloadUrl?: string;
  signedDriveFileId?: string;
  signatureDataUrl?: string;
  signatureHash?: string;
  notes?: string;
}

export interface OcorrenciaRH {
  id: string;
  colaboradorId: string;
  colaboradorNome: string;
  date: string;
  type: 'Falta' | 'Atraso' | 'Atestado Médico' | 'Advertência' | 'Hora Extra' | 'Elogio';
  description: string;
  hoursOrMinutes?: string;
  isAbonado: boolean;
  deductFromPayroll: boolean;
  documentUrl?: string;
  status: 'Pendente' | 'Aprovado' | 'Recusado';
  registeredBy: string;
}

export interface PontoAdjustmentRequest {
  id: string;
  pontoId?: string;
  colaboradorId: string;
  colaboradorNome: string;
  userId?: string;
  date: string;
  requestType: 'abertura' | 'fechamento' | 'correcao';
  requestedStartTime?: string;
  requestedEndTime?: string;
  reason: string;
  locationNote?: string;
  latitude?: number;
  longitude?: number;
  distanceMeters?: number;
  status: 'Pendente' | 'Aprovado' | 'Recusado';
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
}

export interface RbacRolePermission {
  dashboard: boolean;
  secretaria: boolean;
  adm: boolean;
  financeiro: boolean;
  comercial: boolean;
  marketing: boolean;
  professores: boolean;
  rh: boolean;
  ponto: boolean;
  calendario: boolean;
  tasks?: boolean;
  agenda_ativa?: boolean;
  aluno: boolean;
  familia: boolean;
  configuracoes: boolean;
}

export interface RbacConfig {
  permissions: Record<string, Partial<RbacRolePermission>>;
  enabledModules: Record<string, boolean>;
  updatedAt?: string;
  updatedBy?: string;
}

// =========================================================================
// MÓDULO CONTROLE DE JORNADA E EXECUÇÃO PROFISSIONAL — TIPOS COMPLEMENTARES
// =========================================================================

export type WorkScheduleType =
  | '5x2'
  | '6x1'
  | 'personalizada'
  | 'fixa'
  | 'variavel'
  | 'por_aula'
  | 'por_contrato';

export type OvertimePolicy = 'banco_horas' | 'hora_extra_autorizada' | 'somente_registro' | 'nao_aplicavel';

export interface WorkSchedule {
  id: string;
  name: string;
  type: WorkScheduleType;
  description?: string;
  unitName?: string;
  role?: Colaborador['role'];
  contractType?: Colaborador['contractType'];
  weekDays: number[]; // 0 = Dom .. 6 = Sáb
  entryTime: string; // HH:mm
  exitTime: string; // HH:mm
  breakStartTime?: string;
  breakEndTime?: string;
  expectedBreakMinutes: number;
  dailyWorkloadMinutes: number;
  weeklyWorkloadMinutes?: number;
  toleranceEntryMinutes: number;
  toleranceExitMinutes: number;
  allowAutoCompensation: boolean;
  overtimePolicy: OvertimePolicy;
  holidayBehavior: 'folga_remunerada' | 'extra_se_trabalhado' | 'aula_suspensa';
  active: boolean;
  version: number;
  createdAt: string;
  updatedAt?: string;
}

export type DevicePlatform = 'android' | 'ios' | 'windows' | 'macos' | 'linux' | 'web';

export interface AuthorizedDevice {
  id: string;
  colaboradorId: string;
  colaboradorNome: string;
  userId?: string;
  deviceFingerprint: string;
  deviceLabel: string;
  platform: DevicePlatform;
  browser?: string;
  userAgent?: string;
  lastIp?: string;
  status: 'ativo' | 'revogado' | 'bloqueado' | 'pendente_aprovacao';
  authorizedAt: string;
  authorizedBy: string;
  lastUsedAt?: string;
  revokedAt?: string;
  revokedBy?: string;
  revokeReason?: string;
  bindingHash?: string;
}

export interface DeviceChangeRequest {
  id: string;
  colaboradorId: string;
  colaboradorNome: string;
  userId?: string;
  oldDeviceId?: string;
  oldDeviceLabel?: string;
  newDeviceFingerprint: string;
  newDeviceLabel: string;
  platform: DevicePlatform;
  userAgent?: string;
  ipAddress?: string;
  reason: string;
  status: 'Pendente' | 'Aprovado' | 'Recusado';
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
}

export type TeacherSubstitutionScope = 'aula_unica' | 'diaria' | 'temporaria' | 'permanente';

export interface TeacherSubstitution {
  id: string;
  scope: TeacherSubstitutionScope;
  classId: string;
  className: string;
  roomId?: string;
  roomName?: string;
  originalTeacherId?: string;
  originalColaboradorId?: string;
  originalTeacherName: string;
  substituteTeacherId?: string;
  substituteColaboradorId: string;
  substituteTeacherName: string;
  substituteFuncaoId?: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  reason: string;
  status: 'Pendente' | 'Aprovada' | 'Recusada' | 'Concluida' | 'Cancelada';
  createdBy: string;
  createdAt: string;
  approvedBy?: string;
  approvedAt?: string;
  notes?: string;
}

export type PedagogicalExecutionStatus =
  | 'aberta'
  | 'encerrada'
  | 'pendente_fechamento'
  | 'ajustada';

export interface PedagogicalExecution {
  id: string;
  pontoId: string;
  colaboradorId: string;
  colaboradorNome: string;
  funcaoId?: string;
  funcaoTitle?: string;
  isSubstitute: boolean;
  substitutionId?: string;
  expectedTeacherName?: string;
  unitName?: string;
  roomId: string;
  roomName: string;
  classId: string;
  className: string;
  courseName?: string;
  date: string; // YYYY-MM-DD
  scheduledStartTime?: string;
  scheduledEndTime?: string;
  openedAt: string; // HH:mm
  closedAt?: string; // HH:mm
  durationMinutes: number;
  qrTokenUsed: string;
  qrNonce?: string;
  qrValidatedAt: string;
  deviceId?: string;
  presentStudentsCount?: number;
  absentStudentsCount?: number;
  lessonTopic?: string;
  activitiesPerformed?: string;
  pedagogicalOccurrences?: string;
  observations?: string;
  linkedLessonLogId?: string;
  status: PedagogicalExecutionStatus;
  createdAt: string;
  updatedAt?: string;
  registrationOrigin?: 'qr_code' | 'contingencia_manual' | 'offline_qr' | 'offline_manual' | 'ajuste_gestor';
  contingencyReason?: string;
  pendingApproval?: boolean;
  syncStatus?: 'sincronizado' | 'pendente_sync' | 'erro_sync';
  offlineClientId?: string;
  syncedAt?: string;
  capturedOfflineAt?: string;
}

export type PontoOccurrenceType =
  | 'atraso'
  | 'saida_antecipada'
  | 'falta_injustificada'
  | 'falta_justificada'
  | 'intervalo_incompleto'
  | 'excedente_nao_autorizado'
  | 'hora_extra'
  | 'esquecimento_fechamento'
  | 'sobreposicao_atividades'
  | 'dispositivo_nao_autorizado'
  | 'troca_funcao'
  | 'aula_sem_abertura'
  | 'qr_invalido';

export interface PontoOccurrenceRecord {
  id: string;
  colaboradorId: string;
  colaboradorNome: string;
  pontoId?: string;
  pedagogicalExecutionId?: string;
  funcaoId?: string;
  funcaoTitle?: string;
  date: string;
  type: PontoOccurrenceType;
  severity: 'info' | 'alerta' | 'critica';
  minutesImpact: number;
  description: string;
  justification?: string;
  attachmentName?: string;
  attachmentUrl?: string;
  status: 'Aberta' | 'Justificada' | 'Aprovada' | 'Recusada' | 'Resolvida';
  isAbonada: boolean;
  createdAt: string;
  createdBy: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
}

export interface PontoAuditEntry {
  id: string;
  sequence: number;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action:
    | 'ponto_entrada'
    | 'ponto_pausa_inicio'
    | 'ponto_pausa_fim'
    | 'ponto_saida'
    | 'ponto_pedagogico_abertura'
    | 'ponto_pedagogico_fechamento'
    | 'ponto_ajuste_manual'
    | 'ponto_troca_funcao'
    | 'dispositivo_autorizado'
    | 'dispositivo_bloqueado_tentativa'
    | 'dispositivo_troca_solicitada'
    | 'dispositivo_troca_aprovada'
    | 'dispositivo_revogado'
    | 'substituicao_criada'
    | 'substituicao_aprovada'
    | 'ocorrencia_gerada'
    | 'ocorrencia_revisada'
    | 'escala_alterada'
    | 'fechamento_mensal'
    | 'qr_sala_gerado'
    | 'qr_geral_gerado'
    | 'qr_tentativa_invalida'
    | 'contingencia_manual'
    | 'sincronizacao_offline';
  entityType:
    | 'ponto'
    | 'pedagogico'
    | 'dispositivo'
    | 'substituicao'
    | 'ocorrencia'
    | 'escala'
    | 'fechamento'
    | 'sala';
  entityId: string;
  colaboradorId?: string;
  colaboradorNome?: string;
  summary: string;
  beforeData?: unknown;
  afterData?: unknown;
  deviceId?: string;
  ipAddress?: string;
  previousHash: string;
  entryHash: string;
}

export interface MonthlyPontoClosing {
  id: string;
  referenceMonth: string; // YYYY-MM
  colaboradorId: string;
  colaboradorNome: string;
  regime: PontoRegimeIsolation;
  registeredMinutes: number;
  workedMinutes: number;
  computableMinutes: number;
  remunerableMinutes: number;
  deficitMinutes: number;
  surplusMinutes: number;
  authorizedOvertimeMinutes: number;
  pedagogicalClassesCount: number;
  estimatedAmount: number;
  occurrencesCount: number;
  pendingCount: number;
  status: 'aberto' | 'fechado';
  closedAt?: string;
  closedBy?: string;
  closingHash?: string;
  notes?: string;
}

export interface DayConsolidationResult {
  date: string;
  colaboradorId: string;
  recordsCount: number;
  overlapDetected: boolean;
  overlapMinutes: number;
  overlapPairs: Array<{ pontoAId: string; pontoBId: string; minutes: number; startHHMM: string; endHHMM: string }>;
  totalRegisteredMinutes: number;
  totalPauseMinutes: number;
  totalWorkedMinutes: number; // Deduplicated real elapsed time worked on day
  totalComputableMinutes: number;
  totalRemunerableMinutes: number;
  totalDeficitMinutes: number;
  totalSurplusMinutes: number;
  perFunction: Array<{
    funcaoId: string;
    funcaoTitle: string;
    role: Colaborador['role'];
    contractType: Colaborador['contractType'];
    remunerationType: RemuneracaoTipo;
    regime: PontoRegimeIsolation;
    registeredMinutes: number;
    workedMinutes: number;
    computableMinutes: number;
    remunerableMinutes: number;
    deficitMinutes: number;
    surplusMinutes: number;
    estimatedValue: number;
  }>;
}

export * from './tasks';
export * from './surveys';
export * from './rh';
export * from './pedagogical';

