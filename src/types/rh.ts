export type GuieRhMaturityLevel = 'essencial' | 'estruturado' | 'estrategico';

export type GuieRhSection =
  | 'dashboard'
  | 'colaboradores'
  | 'frequencia'
  | 'produtividade'
  | 'desempenho'
  | 'pdi'
  | 'cargos'
  | 'recrutamento';

export interface ProductivityWeights {
  tarefas: number; // Default 35
  metas: number; // Default 25
  pontualidade: number; // Default 15
  proatividade: number; // Default 10
  qualidadePrazos: number; // Default 15
}

export interface RhSettings {
  maturityLevel: GuieRhMaturityLevel;
  defaultWeights: ProductivityWeights;
  weightsByRole: Record<string, ProductivityWeights>;
  taskPriorityPoints: {
    urgente: number;
    alta: number;
    media: number;
    baixa: number;
  };
  toleranceLateMinutes: number;
  overloadTasksThreshold: number;
  recurringLateThreshold: number;
  recurringAbsenceThreshold: number;
  updatedAt?: string;
  updatedBy?: string;
}

export type DiscFactor = 'D' | 'I' | 'S' | 'C';

/**
 * Perfil DISC externo (cadastrado manualmente a partir de sistema externo —
 * o GUIE não aplica nem executa teste DISC).
 */
export interface RhDiscProfile {
  primary?: DiscFactor;
  secondary?: DiscFactor;
  label?: string; // Ex.: "DI — Influente Dominante"
  scores?: Partial<Record<DiscFactor, number>>; // 0–100 opcional
  externalSystem?: string;
  externalReportUrl?: string;
  assessedAt?: string; // YYYY-MM-DD
  notes?: string;
  updatedAt?: string;
}

export interface RhColaboradorProfile {
  id: string;
  colaboradorId: string;
  managerColaboradorId?: string;
  managerName?: string;
  gender?: 'Masculino' | 'Feminino' | 'Outro' | 'Não informado';
  education?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  probationEndDate?: string; // Fim do período de experiência (YYYY-MM-DD)
  contractExpiryDate?: string; // Vencimento contratual / estágio / PJ
  asoLastDate?: string; // Último exame ocupacional / ASO
  asoExpiryDate?: string; // Vencimento do ASO
  asoResult?: 'Apto' | 'Apto com restrições' | 'Pendente';
  mandatoryTrainingsNote?: string;
  mandatoryTrainingsDueDate?: string;
  benefitsSummary?: string;
  careerLevel?: string;
  discProfile?: RhDiscProfile;
  strengths?: string[];
  improvementAreas?: string[];
  professionalGoals?: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface RhProactivityBonus {
  id: string;
  colaboradorId: string;
  colaboradorNome: string;
  taskId?: string;
  title: string;
  description: string;
  period: string; // YYYY-MM
  points: number; // 0 to 10
  status: 'pendente' | 'aprovado' | 'recusado';
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
}

export interface RhScoreOverride {
  id: string;
  colaboradorId: string;
  period: string; // YYYY-MM
  dimension: keyof ProductivityWeights | 'geral';
  previousValue: number;
  adjustedValue: number;
  reason: string;
  actorId: string;
  actorName: string;
  createdAt: string;
}

export type CompetencyCategory = 'comportamental' | 'tecnica' | 'lideranca';

export interface RhCompetencyItem {
  id: string;
  name: string;
  category: CompetencyCategory;
  description?: string;
  department?: string; // Empty or 'Geral' = applies to all
  roleFilter?: string; // Optional specific role/cargo
  weight?: number; // Default 1
  active: boolean;
}

export type EvaluationRelation =
  | 'autoavaliacao'
  | 'par'
  | 'liderado'
  | 'gestor'
  | 'superior';

export interface RhEvaluationCycle {
  id: string;
  title: string;
  periodLabel: string; // Ex.: "2026-S2" ou "2026-12"
  startDate: string;
  endDate: string;
  status: 'rascunho' | 'ativo' | 'encerrado';
  anonymousPeers: boolean;
  includeSelf: boolean;
  includePeers: boolean;
  includeSubordinates: boolean;
  includeManager: boolean;
  includeSuperior: boolean;
  targetDepartments?: string[];
  competencyIds: string[];
  createdBy: string;
  createdAt: string;
  closedAt?: string;
}

export interface RhEvaluationRecord {
  id: string;
  cycleId: string;
  evaluatedId: string; // colaboradorId
  evaluatedName: string;
  evaluatorId?: string; // Hidden in anonymous peer exports
  evaluatorName?: string;
  relation: EvaluationRelation;
  anonymous: boolean;
  /** competencyId -> score 1..5 */
  scores: Record<string, number>;
  /** competencyId -> optional comment */
  competencyComments?: Record<string, string>;
  strengthsComment?: string;
  improvementsComment?: string;
  generalComment?: string;
  averageScore5: number;
  technicalAverage5: number | null;
  behavioralAverage5: number | null;
  submittedAt: string;
}

export type PdiStatus = 'proposta' | 'em_andamento' | 'pausado' | 'concluido' | 'cancelado';

export type PdiOrigin =
  | 'manual'
  | 'avaliacao_360'
  | 'produtividade'
  | 'disc'
  | 'carreira'
  | 'pesquisa';

export interface RhPdiEvidence {
  id: string;
  title: string;
  type: 'treinamento' | 'evidencia' | 'feedback' | 'certificado';
  url?: string;
  date: string;
  addedBy: string;
}

export interface RhPdiItem {
  id: string;
  colaboradorId: string;
  colaboradorNome: string;
  title: string;
  competencyName: string;
  origin: PdiOrigin;
  currentDiagnosis: string;
  objective: string;
  targetMetric: string;
  developmentAction: string;
  responsibleName: string;
  dueDate: string; // YYYY-MM-DD
  progressPercent: number; // 0–100
  status: PdiStatus;
  achievedResult?: string;
  evidences: RhPdiEvidence[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  approvedBy?: string;
  approvedAt?: string;
}

export interface RhCareerLevel {
  id: string;
  name: string; // Ex.: "Júnior", "Pleno", "Sênior", "Líder"
  order: number;
  minSalary: number;
  maxSalary: number;
  minMonthsExperience: number;
  minPerformanceScore10?: number;
  minProductivityScore10?: number;
  educationRequirement?: string;
  technicalRequirements: string[];
  behavioralRequirements: string[];
  pdiRequired?: boolean;
  responsibilitiesSummary?: string;
}

export interface RhCargoDescriptor {
  id: string;
  cargoId?: string; // Link to existing CargoRH.id
  title: string;
  department: string;
  mission: string;
  objective: string;
  responsibilities: string[];
  activities: string[];
  technicalRequirements: string[];
  education: string;
  experience: string;
  behavioralCompetencies: string[];
  leadershipCompetencies: string[];
  performanceIndicators: string[];
  desiredDiscProfile?: string; // Referência de compatibilidade, nunca eliminatório
  benefits?: string[];
  variablePayRules?: string;
  bonusAmount?: number;
  commissionNote?: string;
  levels: RhCareerLevel[];
  updatedAt: string;
}

export interface RhSalaryHistoryEntry {
  id: string;
  colaboradorId: string;
  colaboradorNome: string;
  effectiveDate: string; // YYYY-MM-DD
  previousSalary: number;
  newSalary: number;
  previousTitle?: string;
  newTitle?: string;
  previousLevel?: string;
  newLevel?: string;
  reason: 'admissao' | 'reajuste' | 'promocao' | 'merito' | 'enquadramento' | 'outro';
  approvedBy: string;
  notes?: string;
  createdAt: string;
}

export type VacationStatus = 'programada' | 'aprovada' | 'em_gozo' | 'concluida' | 'cancelada';

export interface RhVacationRecord {
  id: string;
  colaboradorId: string;
  colaboradorNome: string;
  acquisitionStart: string; // Período aquisitivo início YYYY-MM-DD
  acquisitionEnd: string; // Período aquisitivo fim YYYY-MM-DD
  concessionLimit: string; // Limite período concessivo YYYY-MM-DD
  daysEntitled: number; // Default 30
  daysUsed: number;
  scheduledStart?: string;
  scheduledEnd?: string;
  status: VacationStatus;
  approvedBy?: string;
  approvedAt?: string;
  notes?: string;
  createdAt: string;
}

export type RecruitmentStage =
  | 'solicitacao'
  | 'divulgacao'
  | 'triagem'
  | 'entrevista'
  | 'avaliacao'
  | 'aprovado'
  | 'admitido'
  | 'arquivado';

export interface RhJobOpening {
  id: string;
  title: string;
  department: string;
  contractType: 'CLT' | 'PJ' | 'Horista' | 'Freelancer' | 'Estágio';
  cargoId?: string;
  vacanciesCount: number;
  salaryRangeMin?: number;
  salaryRangeMax?: number;
  description: string;
  requirements: string[];
  desiredDisc?: string;
  status: 'aberta' | 'pausada' | 'fechada' | 'cancelada';
  requestedBy: string;
  openedAt: string;
  closedAt?: string;
}

export interface RhCandidateInterview {
  id: string;
  date: string;
  interviewerName: string;
  notes: string;
  score5: number;
}

export interface RhCandidate {
  id: string;
  jobId: string;
  jobTitle: string;
  name: string;
  email: string;
  phone: string;
  resumeUrl?: string;
  source?: string;
  stage: RecruitmentStage;
  competencyScores: Record<string, number>; // 1..5
  discProfileNote?: string;
  interviews: RhCandidateInterview[];
  overallScore5: number | null;
  notes?: string;
  convertedColaboradorId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RhAlertActionRecord {
  id: string;
  alertId: string;
  alertTitle: string;
  colaboradorId?: string;
  actionTaken: string;
  status: 'acompanhando' | 'resolvido' | 'dispensado';
  actorName: string;
  createdAt: string;
}

export interface RhAccessAuditEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: 'visualizacao_salario' | 'visualizacao_saude' | 'visualizacao_avaliacao' | 'alteracao_perfil' | 'alteracao_cargo_salario' | 'aprovacao_ferias' | 'conversao_candidato' | 'exportacao_relatorio';
  targetId?: string;
  targetName?: string;
  details?: string;
}

export interface RhDimensionBreakdown {
  key: keyof ProductivityWeights;
  label: string;
  weight: number;
  effectiveWeight: number;
  score10: number | null;
  applicable: boolean;
  details: string;
}

export interface RhColaboradorProductivity {
  colaboradorId: string;
  period: string;
  overallScore10: number;
  dimensions: RhDimensionBreakdown[];
  tasksCompleted: number;
  tasksOverdue: number;
  tasksUrgent: number;
  tasksInProgress: number;
  tasksPointsEarned: number;
  tasksPlannedMinutes: number;
  tasksRealMinutes: number;
  proactivityBonusPoints: number;
  proactivityItemsCount: number;
  lateCount: number;
  unjustifiedAbsences: number;
  justifiedAbsences: number;
  earlyExits: number;
  salesCount: number;
  salesValue: number;
  salesGoalValue: number;
  salesGoalPercent: number | null;
  hasOverride: boolean;
  overrideReason?: string;
}

export interface RhSmartAlert {
  id: string;
  category:
    | 'atraso_recorrente'
    | 'falta_recorrente'
    | 'sobrecarga_tarefas'
    | 'avaliacao_pendente'
    | 'pdi_sem_evolucao'
    | 'ferias_vencendo'
    | 'experiencia_vencendo'
    | 'documento_pendente'
    | 'aso_vencendo'
    | 'meta_abaixo';
  severity: 'critico' | 'atencao' | 'info';
  title: string;
  evidence: string;
  recommendation: string;
  colaboradorId?: string;
  colaboradorName?: string;
  targetSection: GuieRhSection;
  count?: number;
}
