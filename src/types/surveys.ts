export type SurveyQuestionType =
  | 'multipla_escolha'
  | 'selecao_multipla'
  | 'nps'
  | 'estrelas'
  | 'sim_nao'
  | 'resposta_curta'
  | 'resposta_longa'
  | 'menu_suspenso'
  | 'escala_satisfacao'
  | 'escala_likert';

export type SurveyPrivacyMode =
  | 'nominal'
  | 'anonima_com_controle'
  | 'geral_aberto';

export type SurveyAudience =
  | 'clientes'
  | 'alunos'
  | 'professores'
  | 'colaboradores'
  | 'geral_leads';

export type SurveyScoreTarget =
  | 'escola_geral'
  | 'desempenho_professor'
  | 'desempenho_colaborador'
  | 'satisfacao_curso'
  | 'pesquisa_mercado';

export type SurveyStatus = 'rascunho' | 'ativa' | 'encerrada';

export type SurveyKind = 'pesquisa' | 'avaliacao';
export type SurveyScope = 'interna' | 'externa';

export type SurveyQuestionImpact =
  | 'nenhum'
  | 'matriz_min'
  | 'avaliacao_docente'
  | 'satisfacao_nps'
  | 'infraestrutura'
  | 'qualificacao_lead';

export type SurveyRewardType = 'voucher' | 'pdf' | 'link' | 'brinde';

export interface SurveyRewardConfig {
  enabled: boolean;
  type: SurveyRewardType;
  title: string;
  description?: string;
  voucherCode?: string;
  fileName?: string;
  fileDataUrl?: string;
  externalUrl?: string;
  ctaLabel?: string;
}

export type SurveyParticipantType =
  | 'aluno'
  | 'cliente'
  | 'professor'
  | 'colaborador'
  | 'novo_lead'
  | 'anonimo';

export interface SurveyQuestionOption {
  id: string;
  label: string;
  score?: number; // Optional numeric score (0-100 scale or relative 0-10)
}

export interface SurveyQuestion {
  id: string;
  title: string;
  description?: string;
  categoryTag?: string;
  impact?: SurveyQuestionImpact;
  type: SurveyQuestionType;
  required: boolean;
  weight?: number; // Default 1
  options?: SurveyQuestionOption[];
  likertMinLabel?: string;
  likertMaxLabel?: string;
}

export interface SurveyDefinition {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  description: string;
  welcomeMessage?: string;
  thankYouMessage?: string;
  status: SurveyStatus;
  kind?: SurveyKind;
  scope?: SurveyScope;
  evaluationYear?: number;
  tagLabel?: string;
  estimatedMinutes?: number;
  templateOriginId?: string;
  audience: SurveyAudience;
  privacyMode: SurveyPrivacyMode;
  allowNewLeads: boolean;
  scoreTarget: SurveyScoreTarget;
  targetEntityId?: string;
  targetEntityName?: string;
  weightForAggregate?: number; // Default 1
  reward?: SurveyRewardConfig;
  questions: SurveyQuestion[];
  createdById?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  closedAt?: string;
}

export interface SurveyParticipation {
  id: string;
  surveyId: string;
  participantType: SurveyParticipantType;
  participantName: string;
  participantPhone?: string;
  participantEmail?: string;
  linkedEntityId?: string;
  leadId?: string;
  evaluationYear?: number;
  rewardDelivered?: boolean;
  respondedAt: string;
}

export type SurveyAnswerValue = string | string[] | number;

export interface SurveyResponse {
  id: string;
  surveyId: string;
  anonymous: boolean;
  /** Only populated when anonymous === false */
  participationId?: string;
  respondentType: SurveyParticipantType;
  /** Only populated when anonymous === false */
  respondentName?: string;
  /** Only populated when anonymous === false */
  respondentPhone?: string;
  /** Only populated when anonymous === false */
  respondentEmail?: string;
  /** Only populated when anonymous === false */
  linkedEntityId?: string;
  /** Only populated when anonymous === false */
  leadId?: string;
  evaluationYear?: number;
  leadTemperature?: 'Quente' | 'Morno' | 'Frio';
  rewardDelivered?: boolean;
  answers: Record<string, SurveyAnswerValue>;
  computedScorePercent?: number; // 0 to 100
  npsScore?: number; // 0 to 10 if NPS question answered
  submittedAt: string;
}

export interface SurveyEntityAverage {
  entityId: string;
  entityName: string;
  target: SurveyScoreTarget;
  surveyCount: number;
  responseCount: number;
  averageScore10: number; // 0 to 10
  averagePercent: number; // 0 to 100
}

export interface SurveyAggregateReport {
  totalSurveys: number;
  totalResponses: number;
  schoolAverageScore10: number | null;
  schoolAveragePercent: number | null;
  overallNps: number | null;
  teacherAverages: SurveyEntityAverage[];
  colaboradorAverages: SurveyEntityAverage[];
  courseAverages: SurveyEntityAverage[];
  marketAverageScore10: number | null;
  comparativeBySurvey: Array<{
    surveyId: string;
    title: string;
    scoreTarget: SurveyScoreTarget;
    targetEntityName?: string;
    responseCount: number;
    averageScore10: number | null;
    averagePercent: number | null;
    nps: number | null;
  }>;
}
