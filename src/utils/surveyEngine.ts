import {
  Student,
  SurveyAggregateReport,
  SurveyAnswerValue,
  SurveyAudience,
  SurveyDefinition,
  SurveyEntityAverage,
  SurveyKind,
  SurveyParticipation,
  SurveyPrivacyMode,
  SurveyQuestion,
  SurveyQuestionImpact,
  SurveyQuestionType,
  SurveyResponse,
  SurveyScope,
  SurveyScoreTarget,
} from '../types';

export const SURVEY_AUDIENCE_LABELS: Record<SurveyAudience, string> = {
  clientes: 'Clientes / Responsáveis',
  alunos: 'Alunos',
  professores: 'Professores',
  colaboradores: 'Colaboradores',
  geral_leads: 'Público Geral & Novos Leads',
};

export const SURVEY_PRIVACY_LABELS: Record<
  SurveyPrivacyMode,
  { short: string; label: string; description: string }
> = {
  nominal: {
    short: 'Nominal',
    label: 'Nominal (identificada)',
    description: 'Você vê quem respondeu e exatamente o que cada pessoa respondeu.',
  },
  anonima_com_controle: {
    short: 'Anônima c/ controle',
    label: 'Anônima com controle de quem respondeu',
    description:
      'O participante informa nome/WhatsApp para constar que respondeu, mas as respostas são gravadas separadas e sem identificação.',
  },
  geral_aberto: {
    short: 'Aberta / Leads',
    label: 'Geral / Aberta (público e novos leads)',
    description:
      'Qualquer pessoa pode responder. Novos visitantes entram como Lead no Comercial ao preencher nome e WhatsApp.',
  },
};

export const SURVEY_SCORE_TARGET_LABELS: Record<SurveyScoreTarget, string> = {
  escola_geral: 'Média Geral da Escola',
  desempenho_professor: 'Avaliação de Desempenho · Professor',
  desempenho_colaborador: 'Avaliação de Desempenho · Colaborador',
  satisfacao_curso: 'Satisfação por Curso',
  pesquisa_mercado: 'Pesquisa Externa / Marketing',
};

export const SURVEY_QUESTION_TYPE_LABELS: Record<SurveyQuestionType, string> = {
  multipla_escolha: 'Única Escolha',
  selecao_multipla: 'Múltipla Escolha',
  nps: 'NPS (0-10)',
  estrelas: 'Estrelas (1-5)',
  sim_nao: 'Sim / Não',
  resposta_curta: 'Texto Curto',
  resposta_longa: 'Texto Longo',
  menu_suspenso: 'Menu Suspenso',
  escala_satisfacao: 'Escala de Satisfação',
  escala_likert: 'Escala Likert (1-5)',
};

export const SURVEY_QUESTION_TYPE_CATALOG: Array<{
  type: SurveyQuestionType;
  label: string;
  subtitle: string;
}> = [
  { type: 'multipla_escolha', label: 'Única Escolha', subtitle: 'Escolhe apenas 1 alternativa' },
  { type: 'selecao_multipla', label: 'Múltipla Escolha', subtitle: 'Pode selecionar várias opções' },
  { type: 'nps', label: 'NPS (0-10)', subtitle: 'Escala padrão Net Promoter Score' },
  { type: 'estrelas', label: 'Estrelas (1-5)', subtitle: 'Avaliação de 1 a 5 estrelas' },
  { type: 'sim_nao', label: 'Sim / Não', subtitle: 'Resposta binária rápida' },
  { type: 'resposta_curta', label: 'Texto Curto', subtitle: 'Campo de linha única' },
  { type: 'resposta_longa', label: 'Texto Longo', subtitle: 'Área de texto para comentários' },
  { type: 'menu_suspenso', label: 'Menu Suspenso', subtitle: 'Seleção em lista suspensa' },
  { type: 'escala_satisfacao', label: 'Escala de Satisfação', subtitle: 'Péssimo a Excelente' },
];

export const SURVEY_IMPACT_LABELS: Record<SurveyQuestionImpact, string> = {
  nenhum: 'Nenhum',
  matriz_min: 'Matriz MIN (Score)',
  avaliacao_docente: 'Avaliação Docente',
  satisfacao_nps: 'Satisfação / NPS',
  infraestrutura: 'Infraestrutura',
  qualificacao_lead: 'Qualificação Lead',
};

export const SATISFACTION_SCALE_OPTIONS = [
  { value: 1, label: 'Péssimo' },
  { value: 2, label: 'Ruim' },
  { value: 3, label: 'Regular' },
  { value: 4, label: 'Bom' },
  { value: 5, label: 'Excelente' },
];

export function computeLeadTemperatureFromScore(
  scorePercent?: number
): 'Quente' | 'Morno' | 'Frio' {
  if (typeof scorePercent !== 'number' || !Number.isFinite(scorePercent)) return 'Morno';
  if (scorePercent >= 70) return 'Quente';
  if (scorePercent >= 40) return 'Morno';
  return 'Frio';
}

export function slugifySurveyTitle(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || `pesquisa-${Date.now().toString(36)}`;
}

export function buildSurveyPublicUrl(slug: string): string {
  if (typeof window === 'undefined') return `/pesquisa/${encodeURIComponent(slug)}`;
  return `${window.location.origin}/pesquisa/${encodeURIComponent(slug)}`;
}

export function parsePublicSurveyPath(pathname?: string): {
  isPublic: boolean;
  slug: string;
} {
  const raw =
    typeof pathname === 'string'
      ? pathname
      : typeof window !== 'undefined'
      ? window.location.pathname
      : '/';
  const cleaned = raw.replace(/\/+$/, '');
  const match = cleaned.match(/^\/pesquisa\/([^/]+)$/i);
  if (match && match[1]) {
    try {
      return { isPublic: true, slug: decodeURIComponent(match[1]) };
    } catch {
      return { isPublic: true, slug: match[1] };
    }
  }
  if (typeof window !== 'undefined') {
    const qp = new URLSearchParams(window.location.search).get('pesquisa');
    if (qp && qp.trim()) {
      return { isPublic: true, slug: qp.trim() };
    }
  }
  return { isPublic: false, slug: '' };
}

export function computeResponseScore(
  survey: Pick<SurveyDefinition, 'questions'>,
  answers: Record<string, SurveyAnswerValue>
): { computedScorePercent?: number; npsScore?: number } {
  let weightedSum = 0;
  let totalWeight = 0;
  let npsScore: number | undefined = undefined;

  for (const q of survey.questions || []) {
    const raw = answers[q.id];
    if (raw === undefined || raw === null || raw === '') continue;
    const weight = Number(q.weight) > 0 ? Number(q.weight) : 1;

    if (q.type === 'nps') {
      const val = Number(raw);
      if (Number.isFinite(val) && val >= 0 && val <= 10) {
        npsScore = val;
        weightedSum += (val / 10) * 100 * weight;
        totalWeight += weight;
      }
      continue;
    }

    if (q.type === 'escala_likert' || q.type === 'estrelas' || q.type === 'escala_satisfacao') {
      let val = Number(raw);
      if (!Number.isFinite(val) && q.type === 'escala_satisfacao') {
        const found = SATISFACTION_SCALE_OPTIONS.find(
          (o) => o.label.toLowerCase() === String(raw).trim().toLowerCase()
        );
        val = found ? found.value : NaN;
      }
      if (Number.isFinite(val) && val >= 1 && val <= 5) {
        weightedSum += ((val - 1) / 4) * 100 * weight;
        totalWeight += weight;
      }
      continue;
    }

    if (q.type === 'sim_nao') {
      const normalized = String(raw).trim().toLowerCase();
      if (normalized === 'sim' || normalized === 'yes') {
        weightedSum += 100 * weight;
        totalWeight += weight;
      } else if (normalized === 'não' || normalized === 'nao' || normalized === 'no') {
        weightedSum += 0 * weight;
        totalWeight += weight;
      }
      continue;
    }

    if (
      (q.type === 'multipla_escolha' || q.type === 'menu_suspenso') &&
      Array.isArray(q.options) &&
      q.options.length > 0
    ) {
      const hasAnyScore = q.options.some((o) => typeof o.score === 'number');
      if (hasAnyScore) {
        const picked = q.options.find((o) => o.id === String(raw) || o.label === String(raw));
        if (picked && typeof picked.score === 'number') {
          const maxScore = Math.max(
            ...q.options.map((o) => (typeof o.score === 'number' ? o.score : 0)),
            1
          );
          const pct = maxScore <= 10 ? (picked.score / maxScore) * 100 : picked.score;
          weightedSum += Math.max(0, Math.min(100, pct)) * weight;
          totalWeight += weight;
        }
      }
    }
  }

  return {
    computedScorePercent:
      totalWeight > 0 ? Math.round((weightedSum / totalWeight) * 10) / 10 : undefined,
    npsScore,
  };
}

export function computeNpsFromScores(scores: number[]): number | null {
  if (scores.length === 0) return null;
  let promoters = 0;
  let detractors = 0;
  for (const s of scores) {
    if (s >= 9) promoters += 1;
    else if (s <= 6) detractors += 1;
  }
  return Math.round(((promoters - detractors) / scores.length) * 100);
}

export function computeSurveySummaryStats(
  survey: SurveyDefinition,
  responses: SurveyResponse[]
) {
  const list = responses.filter((r) => r.surveyId === survey.id);
  const scored = list
    .map((r) =>
      typeof r.computedScorePercent === 'number'
        ? r.computedScorePercent
        : computeResponseScore(survey, r.answers).computedScorePercent
    )
    .filter((v): v is number => typeof v === 'number');

  const npsScores = list
    .map((r) =>
      typeof r.npsScore === 'number'
        ? r.npsScore
        : computeResponseScore(survey, r.answers).npsScore
    )
    .filter((v): v is number => typeof v === 'number');

  const avgPercent =
    scored.length > 0
      ? Math.round((scored.reduce((a, b) => a + b, 0) / scored.length) * 10) / 10
      : null;

  const avgScore10 = avgPercent !== null ? Math.round((avgPercent / 10) * 10) / 10 : null;

  return {
    totalResponses: list.length,
    averagePercent: avgPercent,
    averageScore10: avgScore10,
    nps: computeNpsFromScores(npsScores),
    npsDistribution: {
      promoters: npsScores.filter((v) => v >= 9).length,
      passives: npsScores.filter((v) => v === 7 || v === 8).length,
      detractors: npsScores.filter((v) => v <= 6).length,
    },
  };
}

export function computeSurveyScoreAggregates(
  surveys: SurveyDefinition[],
  responses: SurveyResponse[]
): SurveyAggregateReport {
  const byEntityMap = new Map<
    string,
    {
      entityId: string;
      entityName: string;
      target: SurveyScoreTarget;
      surveyIds: Set<string>;
      weightedPctSum: number;
      totalWeight: number;
      responseCount: number;
    }
  >();

  let schoolWeightedSum = 0;
  let schoolTotalWeight = 0;
  let marketWeightedSum = 0;
  let marketTotalWeight = 0;
  const allNpsScores: number[] = [];

  const comparativeBySurvey = surveys.map((survey) => {
    const stats = computeSurveySummaryStats(survey, responses);
    const surveyResponses = responses.filter((r) => r.surveyId === survey.id);
    surveyResponses.forEach((r) => {
      const nps =
        typeof r.npsScore === 'number'
          ? r.npsScore
          : computeResponseScore(survey, r.answers).npsScore;
      if (typeof nps === 'number') allNpsScores.push(nps);
    });

    const w = Number(survey.weightForAggregate) > 0 ? Number(survey.weightForAggregate) : 1;

    if (stats.averagePercent !== null && stats.totalResponses > 0) {
      if (survey.scoreTarget === 'pesquisa_mercado') {
        marketWeightedSum += stats.averagePercent * stats.totalResponses * w;
        marketTotalWeight += stats.totalResponses * w;
      } else {
        schoolWeightedSum += stats.averagePercent * stats.totalResponses * w;
        schoolTotalWeight += stats.totalResponses * w;
      }

      if (
        survey.scoreTarget === 'desempenho_professor' ||
        survey.scoreTarget === 'desempenho_colaborador' ||
        survey.scoreTarget === 'satisfacao_curso'
      ) {
        const entityId = survey.targetEntityId || `geral-${survey.scoreTarget}`;
        const entityName = survey.targetEntityName || 'Geral (não vinculado)';
        const key = `${survey.scoreTarget}:${entityId}`;
        const cur = byEntityMap.get(key) || {
          entityId,
          entityName,
          target: survey.scoreTarget,
          surveyIds: new Set<string>(),
          weightedPctSum: 0,
          totalWeight: 0,
          responseCount: 0,
        };
        cur.surveyIds.add(survey.id);
        cur.weightedPctSum += stats.averagePercent * stats.totalResponses * w;
        cur.totalWeight += stats.totalResponses * w;
        cur.responseCount += stats.totalResponses;
        byEntityMap.set(key, cur);
      }
    }

    return {
      surveyId: survey.id,
      title: survey.title,
      scoreTarget: survey.scoreTarget,
      targetEntityName: survey.targetEntityName,
      responseCount: stats.totalResponses,
      averageScore10: stats.averageScore10,
      averagePercent: stats.averagePercent,
      nps: stats.nps,
    };
  });

  const toList = (target: SurveyScoreTarget): SurveyEntityAverage[] =>
    Array.from(byEntityMap.values())
      .filter((e) => e.target === target && e.totalWeight > 0)
      .map((e) => {
        const avgPct = Math.round((e.weightedPctSum / e.totalWeight) * 10) / 10;
        return {
          entityId: e.entityId,
          entityName: e.entityName,
          target: e.target,
          surveyCount: e.surveyIds.size,
          responseCount: e.responseCount,
          averagePercent: avgPct,
          averageScore10: Math.round((avgPct / 10) * 10) / 10,
        };
      })
      .sort((a, b) => b.averageScore10 - a.averageScore10);

  const schoolAvgPct =
    schoolTotalWeight > 0
      ? Math.round((schoolWeightedSum / schoolTotalWeight) * 10) / 10
      : null;

  const marketAvgPct =
    marketTotalWeight > 0
      ? Math.round((marketWeightedSum / marketTotalWeight) * 10) / 10
      : null;

  return {
    totalSurveys: surveys.length,
    totalResponses: responses.length,
    schoolAveragePercent: schoolAvgPct,
    schoolAverageScore10: schoolAvgPct !== null ? Math.round((schoolAvgPct / 10) * 10) / 10 : null,
    overallNps: computeNpsFromScores(allNpsScores),
    teacherAverages: toList('desempenho_professor'),
    colaboradorAverages: toList('desempenho_colaborador'),
    courseAverages: toList('satisfacao_curso'),
    marketAverageScore10: marketAvgPct !== null ? Math.round((marketAvgPct / 10) * 10) / 10 : null,
    comparativeBySurvey,
  };
}

export function estimateSurveyMinutes(questions: SurveyQuestion[]): number {
  let seconds = 15;
  for (const q of questions || []) {
    if (q.type === 'resposta_longa') seconds += 40;
    else if (q.type === 'resposta_curta') seconds += 20;
    else seconds += 12;
  }
  return Math.max(1, Math.round(seconds / 60));
}

export interface StudentEvaluationHistoryItem {
  key: string;
  surveyId: string;
  surveyTitle: string;
  year: number;
  respondedAt: string;
  kind: SurveyKind;
  anonymous: boolean;
  score10?: number;
  rewardTitle?: string;
}

function normStr(val?: string): string {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function normDigits(val?: string): string {
  return String(val || '').replace(/\D/g, '');
}

export function doesParticipationMatchStudent(
  p: { linkedEntityId?: string; participantName?: string; participantPhone?: string; participantEmail?: string },
  student: Pick<Student, 'id' | 'name' | 'phone' | 'email' | 'parent'>
): boolean {
  if (p.linkedEntityId && p.linkedEntityId === student.id) return true;
  const sPhone = normDigits(student.phone);
  const pPhone = normDigits(student.parent?.phone);
  const partPhone = normDigits(p.participantPhone);
  if (partPhone.length >= 10) {
    if (sPhone && (partPhone === sPhone || sPhone.endsWith(partPhone.slice(-8)))) return true;
    if (pPhone && (partPhone === pPhone || pPhone.endsWith(partPhone.slice(-8)))) return true;
  }
  if (p.participantEmail && student.email && normStr(p.participantEmail) === normStr(student.email)) {
    return true;
  }
  if (p.participantName && student.name && normStr(p.participantName) === normStr(student.name)) {
    return true;
  }
  return false;
}

export function getStudentEvaluationHistory(
  student: Pick<Student, 'id' | 'name' | 'phone' | 'email' | 'parent'>,
  surveys: SurveyDefinition[],
  participations: SurveyParticipation[],
  responses: SurveyResponse[]
): {
  items: StudentEvaluationHistoryItem[];
  evaluatedYears: number[];
  hasEvaluatedInYear: (year: number) => boolean;
} {
  const surveyMap = new Map(surveys.map((s) => [s.id, s]));
  const seenSurveyIds = new Set<string>();
  const items: StudentEvaluationHistoryItem[] = [];

  for (const part of participations || []) {
    const survey = surveyMap.get(part.surveyId);
    if (!survey) continue;
    const isInternalEval =
      survey.scope === 'interna' ||
      survey.kind === 'avaliacao' ||
      survey.audience === 'alunos';
    if (!isInternalEval) continue;
    if (!doesParticipationMatchStudent(part, student)) continue;

    const year =
      part.evaluationYear ||
      survey.evaluationYear ||
      new Date(part.respondedAt).getFullYear();
    const matchedResp = (responses || []).find(
      (r) => !r.anonymous && r.participationId === part.id
    );
    seenSurveyIds.add(part.surveyId);
    items.push({
      key: `part-${part.id}`,
      surveyId: survey.id,
      surveyTitle: survey.title,
      year,
      respondedAt: part.respondedAt,
      kind: survey.kind || (survey.scoreTarget === 'pesquisa_mercado' ? 'pesquisa' : 'avaliacao'),
      anonymous: survey.privacyMode === 'anonima_com_controle',
      score10:
        matchedResp && typeof matchedResp.computedScorePercent === 'number'
          ? Math.round((matchedResp.computedScorePercent / 10) * 10) / 10
          : undefined,
      rewardTitle: survey.reward?.enabled ? survey.reward.title : undefined,
    });
  }

  for (const resp of responses || []) {
    if (resp.anonymous) continue;
    if (seenSurveyIds.has(resp.surveyId)) continue;
    const survey = surveyMap.get(resp.surveyId);
    if (!survey) continue;
    const isInternalEval =
      survey.scope === 'interna' ||
      survey.kind === 'avaliacao' ||
      survey.audience === 'alunos';
    if (!isInternalEval) continue;
    const matches = doesParticipationMatchStudent(
      {
        linkedEntityId: resp.linkedEntityId,
        participantName: resp.respondentName,
        participantPhone: resp.respondentPhone,
        participantEmail: resp.respondentEmail,
      },
      student
    );
    if (!matches) continue;
    const year =
      resp.evaluationYear ||
      survey.evaluationYear ||
      new Date(resp.submittedAt).getFullYear();
    items.push({
      key: `resp-${resp.id}`,
      surveyId: survey.id,
      surveyTitle: survey.title,
      year,
      respondedAt: resp.submittedAt,
      kind: survey.kind || 'avaliacao',
      anonymous: false,
      score10:
        typeof resp.computedScorePercent === 'number'
          ? Math.round((resp.computedScorePercent / 10) * 10) / 10
          : undefined,
      rewardTitle: survey.reward?.enabled ? survey.reward.title : undefined,
    });
  }

  items.sort((a, b) => b.year - a.year || b.respondedAt.localeCompare(a.respondedAt));
  const yearSet = new Set(items.map((i) => i.year));
  return {
    items,
    evaluatedYears: Array.from(yearSet).sort((a, b) => b - a),
    hasEvaluatedInYear: (y: number) => yearSet.has(y),
  };
}

export interface SurveyTemplatePreset {
  id: string;
  badge: string;
  estimatedMinutes: number;
  name: string;
  kind: SurveyKind;
  scope: SurveyScope;
  audience: SurveyAudience;
  privacyMode: SurveyPrivacyMode;
  scoreTarget: SurveyScoreTarget;
  allowNewLeads: boolean;
  subtitle: string;
  description: string;
  thankYouMessage: string;
  questions: Omit<SurveyQuestion, 'id'>[];
}

export const SURVEY_TEMPLATES: SurveyTemplatePreset[] = [
  {
    id: 'tpl-qualificacao-min',
    badge: '1 MINUTO · ALTA CONVERSÃO',
    estimatedMinutes: 1,
    name: 'Qualificação MIN (Momento, Interesse, Necessidade)',
    kind: 'pesquisa',
    scope: 'externa',
    audience: 'geral_leads',
    privacyMode: 'geral_aberto',
    scoreTarget: 'pesquisa_mercado',
    allowNewLeads: true,
    subtitle: '6 perguntas rápidas para entender o momento e o interesse ideal.',
    description:
      '6 perguntas ultra-objetivas para qualificar o lead em menos de 1 minuto e identificar Momento, Interesse e Necessidade.',
    thankYouMessage:
      'Obrigado por responder! Nossa equipe preparou uma recomendação especial para o seu perfil.',
    questions: [
      {
        title: 'Você sente que perde oportunidades ou tempo por falta de qualificação prática?',
        categoryTag: 'NECESSIDADE DO PROJETO',
        impact: 'matriz_min',
        type: 'multipla_escolha',
        required: true,
        weight: 2,
        options: [
          { id: 'min-1a', label: 'Não enfrento esse problema', score: 2 },
          { id: 'min-1b', label: 'Às vezes acontecem perdas', score: 6 },
          { id: 'min-1c', label: 'Sim, frequentemente', score: 10 },
        ],
      },
      {
        title: 'Se esse objetivo não for alcançado nos próximos 3 meses, qual o impacto para você?',
        categoryTag: 'NECESSIDADE DO PROJETO',
        impact: 'matriz_min',
        type: 'multipla_escolha',
        required: true,
        weight: 2,
        options: [
          { id: 'min-2a', label: 'Baixo impacto, posso esperar', score: 2 },
          { id: 'min-2b', label: 'Atraso importante nos meus planos', score: 6 },
          { id: 'min-2c', label: 'Impacto alto na minha carreira / renda', score: 10 },
        ],
      },
      {
        title: 'Qual seu nível de interesse em iniciar um curso ainda este mês?',
        categoryTag: 'INTERESSE',
        impact: 'qualificacao_lead',
        type: 'multipla_escolha',
        required: true,
        weight: 2,
        options: [
          { id: 'min-3a', label: 'Apenas pesquisando opções', score: 2 },
          { id: 'min-3b', label: 'Tenho interesse, mas comparo valores', score: 6 },
          { id: 'min-3c', label: 'Quero começar o quanto antes', score: 10 },
        ],
      },
      {
        title: 'Qual turno funciona melhor na sua rotina?',
        categoryTag: 'MOMENTO',
        impact: 'qualificacao_lead',
        type: 'menu_suspenso',
        required: true,
        options: [
          { id: 'min-4a', label: 'Manhã' },
          { id: 'min-4b', label: 'Tarde' },
          { id: 'min-4c', label: 'Noite' },
          { id: 'min-4d', label: 'Sábado' },
        ],
      },
      {
        title: 'Você já pode decidir pela matrícula ou precisa consultar alguém?',
        categoryTag: 'PAPEL NA DECISÃO',
        impact: 'matriz_min',
        type: 'multipla_escolha',
        required: true,
        weight: 1.5,
        options: [
          { id: 'min-5a', label: 'Sou o próprio responsável e decido agora', score: 10 },
          { id: 'min-5b', label: 'Decido em conjunto com família', score: 6 },
          { id: 'min-5c', label: 'Outra pessoa decide por mim', score: 3 },
        ],
      },
      {
        title: 'De 0 a 10, quão pronto você se sente para dar esse passo?',
        categoryTag: 'MOMENTO',
        impact: 'qualificacao_lead',
        type: 'nps',
        required: true,
        weight: 2,
      },
    ],
  },
  {
    id: 'tpl-qualificacao-leads',
    badge: 'TERMÔMETRO COMERCIAL',
    estimatedMinutes: 2,
    name: 'Qualificação de Leads (Quente, Morno, Frio)',
    kind: 'pesquisa',
    scope: 'externa',
    audience: 'geral_leads',
    privacyMode: 'geral_aberto',
    scoreTarget: 'pesquisa_mercado',
    allowNewLeads: true,
    subtitle: 'Priorize o atendimento com base na prontidão do contato.',
    description:
      'Identifique o nível de prontidão do lead para matrícula (Quente, Morno ou Frio) e priorize o atendimento.',
    thankYouMessage:
      'Recebemos suas respostas! Um consultor falará com você em breve com as melhores condições.',
    questions: [
      {
        title: 'Qual área de curso mais desperta seu interesse hoje?',
        categoryTag: 'INTERESSE',
        impact: 'qualificacao_lead',
        type: 'multipla_escolha',
        required: true,
        options: [
          { id: 'ql-1a', label: 'Informática e Tecnologia', score: 8 },
          { id: 'ql-1b', label: 'Administração e Negócios', score: 8 },
          { id: 'ql-1c', label: 'Idiomas', score: 8 },
          { id: 'ql-1d', label: 'Ainda estou em dúvida', score: 4 },
        ],
      },
      {
        title: 'Quando pretende começar as aulas?',
        categoryTag: 'URGÊNCIA',
        impact: 'matriz_min',
        type: 'multipla_escolha',
        required: true,
        weight: 2.5,
        options: [
          { id: 'ql-2a', label: 'Imediatamente (próximos dias)', score: 10 },
          { id: 'ql-2b', label: 'Nos próximos 30 a 60 dias', score: 6 },
          { id: 'ql-2c', label: 'Só para o próximo semestre', score: 2 },
        ],
      },
      {
        title: 'Você já possui orçamento previsto para investir na sua formação?',
        categoryTag: 'INVESTIMENTO',
        impact: 'matriz_min',
        type: 'sim_nao',
        required: true,
        weight: 2,
      },
      {
        title: 'Conte rapidamente qual objetivo deseja alcançar:',
        categoryTag: 'OBJETIVO',
        impact: 'nenhum',
        type: 'resposta_longa',
        required: false,
      },
    ],
  },
  {
    id: 'tpl-satisfacao-csat-nps',
    badge: 'EXPERIÊNCIA DO CLIENTE',
    estimatedMinutes: 2,
    name: 'Pesquisa de Satisfação (CSAT & NPS)',
    kind: 'avaliacao',
    scope: 'interna',
    audience: 'alunos',
    privacyMode: 'nominal',
    scoreTarget: 'escola_geral',
    allowNewLeads: false,
    subtitle: 'Avalie sua experiência com aulas, atendimento e estrutura.',
    description:
      'Avalie a experiência do aluno e da família com perguntas de atendimento, entrega e lealdade no padrão CSAT e NPS.',
    thankYouMessage:
      'Obrigado por participar! Sua avaliação anual foi registrada e ajuda nossa escola a evoluir sempre.',
    questions: [
      {
        title: 'Em uma escala de 0 a 10, o quanto você recomendaria nossa escola para um amigo ou familiar?',
        categoryTag: 'LEALDADE NPS',
        impact: 'satisfacao_nps',
        type: 'nps',
        required: true,
        weight: 2,
      },
      {
        title: 'Como você avalia a qualidade geral das aulas e materiais didáticos?',
        categoryTag: 'EXPERIÊNCIA CSAT',
        impact: 'satisfacao_nps',
        type: 'escala_satisfacao',
        required: true,
        weight: 1.5,
      },
      {
        title: 'Como você avalia a estrutura física, limpeza e conforto das salas?',
        categoryTag: 'INFRAESTRUTURA',
        impact: 'infraestrutura',
        type: 'estrelas',
        required: true,
        weight: 1.5,
      },
      {
        title: 'O atendimento da secretaria resolve suas dúvidas com agilidade?',
        categoryTag: 'ATENDIMENTO',
        impact: 'satisfacao_nps',
        type: 'sim_nao',
        required: true,
        weight: 1,
      },
      {
        title: 'O que podemos melhorar para tornar sua experiência ainda melhor?',
        categoryTag: 'FEEDBACK ABERTO',
        impact: 'nenhum',
        type: 'resposta_longa',
        required: false,
      },
    ],
  },
  {
    id: 'tpl-avaliacao-professor',
    badge: 'AVALIAÇÃO INTERNA',
    estimatedMinutes: 2,
    name: 'Avaliação de Professor & Curso (Anônima)',
    kind: 'avaliacao',
    scope: 'interna',
    audience: 'alunos',
    privacyMode: 'anonima_com_controle',
    scoreTarget: 'desempenho_professor',
    allowNewLeads: false,
    subtitle: 'Avaliação anônima com registro anual de participação do aluno.',
    description:
      'Coleta feedback anônimo de didática, pontualidade e clareza. Mantém registro de quem avaliou sem vincular a resposta.',
    thankYouMessage:
      'Avaliação enviada! Sua participação foi confirmada de forma 100% anônima.',
    questions: [
      {
        title: 'O professor explica o conteúdo de forma clara e objetiva?',
        categoryTag: 'DIDÁTICA',
        impact: 'avaliacao_docente',
        type: 'escala_satisfacao',
        required: true,
        weight: 2,
      },
      {
        title: 'Qual nota geral você dá para a condução e dinamismo das aulas?',
        categoryTag: 'CONDUÇÃO',
        impact: 'avaliacao_docente',
        type: 'estrelas',
        required: true,
        weight: 2,
      },
      {
        title: 'Você se sente à vontade para tirar dúvidas durante as aulas?',
        categoryTag: 'ACOMPANHAMENTO',
        impact: 'avaliacao_docente',
        type: 'sim_nao',
        required: true,
        weight: 1,
      },
      {
        title: 'Deixe um elogio ou sugestão construtiva para o professor:',
        categoryTag: 'COMENTÁRIO',
        impact: 'nenhum',
        type: 'resposta_longa',
        required: false,
      },
    ],
  },
  {
    id: 'tpl-pesquisa-mercado',
    badge: 'TENDÊNCIAS DE MERCADO',
    estimatedMinutes: 2,
    name: 'Pesquisa de Mercado (Tendências e Desafios)',
    kind: 'pesquisa',
    scope: 'externa',
    audience: 'geral_leads',
    privacyMode: 'geral_aberto',
    scoreTarget: 'pesquisa_mercado',
    allowNewLeads: true,
    subtitle: 'Descubra demandas, cursos desejados e diferenciais competitivos.',
    description:
      'Descubra os principais desafios, projeção de investimentos, cursos mais procurados e metas do público.',
    thankYouMessage:
      'Obrigado por contribuir com nossa pesquisa de mercado!',
    questions: [
      {
        title: 'Quais cursos ou temas você mais sente falta na nossa região?',
        categoryTag: 'DEMANDA',
        impact: 'nenhum',
        type: 'selecao_multipla',
        required: true,
        options: [
          { id: 'pm-1a', label: 'Inteligência Artificial aplicada' },
          { id: 'pm-1b', label: 'Design e Marketing Digital' },
          { id: 'pm-1c', label: 'Excel e Power BI' },
          { id: 'pm-1d', label: 'Idiomas com conversação' },
          { id: 'pm-1e', label: 'Gestão e Finanças' },
        ],
      },
      {
        title: 'Quais diferenciais mais pesam na escolha de uma escola?',
        categoryTag: 'DIFERENCIAIS',
        impact: 'nenhum',
        type: 'selecao_multipla',
        required: true,
        options: [
          { id: 'pm-2a', label: 'Aulas 100% práticas' },
          { id: 'pm-2b', label: 'Certificado reconhecido' },
          { id: 'pm-2c', label: 'Horários flexíveis' },
          { id: 'pm-2d', label: 'Mensalidade acessível' },
        ],
      },
      {
        title: 'Sugestões de novos cursos ou horários:',
        categoryTag: 'IDEIAS',
        impact: 'nenhum',
        type: 'resposta_longa',
        required: false,
      },
    ],
  },
  {
    id: 'tpl-avaliacao-colaborador',
    badge: 'EQUIPE INTERNA',
    estimatedMinutes: 2,
    name: 'Avaliação de Colaborador / Clima',
    kind: 'avaliacao',
    scope: 'interna',
    audience: 'colaboradores',
    privacyMode: 'anonima_com_controle',
    scoreTarget: 'desempenho_colaborador',
    allowNewLeads: false,
    subtitle: 'Feedback construtivo e anônimo para crescimento da equipe.',
    description:
      'Avalia comunicação, colaboração e ambiente interno com controle anônimo de participação.',
    thankYouMessage:
      'Obrigado pelo feedback! Sua resposta anônima foi registrada com sucesso.',
    questions: [
      {
        title: 'Como você avalia a comunicação e o trabalho em equipe no dia a dia?',
        categoryTag: 'COLABORAÇÃO',
        impact: 'satisfacao_nps',
        type: 'escala_satisfacao',
        required: true,
        weight: 1.5,
      },
      {
        title: 'Avaliação geral de clima e ambiente de trabalho:',
        categoryTag: 'CLIMA',
        impact: 'satisfacao_nps',
        type: 'estrelas',
        required: true,
        weight: 2,
      },
      {
        title: 'Pontos fortes e oportunidades de melhoria:',
        categoryTag: 'FEEDBACK',
        impact: 'nenhum',
        type: 'resposta_longa',
        required: false,
      },
    ],
  },
  {
    id: 'tpl-feedback-nao-fechamento',
    badge: 'NÃO FECHAMENTO',
    estimatedMinutes: 1,
    name: 'Feedback de Leads que Não Compraram',
    kind: 'avaliacao',
    scope: 'externa',
    audience: 'geral_leads',
    privacyMode: 'geral_aberto',
    scoreTarget: 'escola_geral',
    allowNewLeads: false,
    subtitle: 'Entenda por que o atendimento não converteu em matrícula.',
    description:
      'Avalia a qualidade do atendimento comercial e identifica objeções de preço, horário ou proposta para melhorar a conversão.',
    thankYouMessage:
      'Muito obrigado pelo seu feedback sincero! Vamos usar sua opinião para evoluir nosso atendimento.',
    questions: [
      {
        title: 'Qual foi o principal motivo para não fechar a matrícula neste momento?',
        categoryTag: 'OBJEÇÃO',
        impact: 'nenhum',
        type: 'multipla_escolha',
        required: true,
        options: [
          { id: 'nf-1a', label: 'Investimento / valor acima do orçamento' },
          { id: 'nf-1b', label: 'Horário ou dias de aula incompatíveis' },
          { id: 'nf-1c', label: 'Ainda estou comparando outras escolas' },
          { id: 'nf-1d', label: 'Vou deixar para o próximo semestre' },
          { id: 'nf-1e', label: 'Não era exatamente o curso que eu procurava' },
        ],
      },
      {
        title: 'Como você avalia o atendimento que recebeu da nossa equipe?',
        categoryTag: 'ATENDIMENTO',
        impact: 'satisfacao_nps',
        type: 'estrelas',
        required: true,
        weight: 2,
      },
      {
        title: 'O que poderíamos melhorar para atender melhor você no futuro?',
        categoryTag: 'MELHORIAS',
        impact: 'nenhum',
        type: 'resposta_longa',
        required: false,
      },
    ],
  },
];

export function instantiateSurveyFromTemplate(
  tpl: SurveyTemplatePreset,
  meta?: { createdById?: string; createdByName?: string }
): Omit<SurveyDefinition, 'id' | 'createdAt' | 'updatedAt'> {
  const stamp = Date.now().toString(36);
  const currentYear = new Date().getFullYear();
  return {
    slug: `${slugifySurveyTitle(tpl.name)}-${stamp.slice(-4)}`,
    title: tpl.name,
    subtitle: tpl.subtitle,
    description: tpl.description,
    welcomeMessage: 'Suas respostas são muito importantes para nós.',
    thankYouMessage: tpl.thankYouMessage,
    status: 'rascunho',
    kind: tpl.kind,
    scope: tpl.scope,
    evaluationYear: currentYear,
    tagLabel: tpl.badge,
    estimatedMinutes: tpl.estimatedMinutes,
    templateOriginId: tpl.id,
    audience: tpl.audience,
    privacyMode: tpl.privacyMode,
    allowNewLeads: tpl.allowNewLeads,
    scoreTarget: tpl.scoreTarget,
    weightForAggregate: 1,
    reward: {
      enabled: false,
      type: 'voucher',
      title: '',
      description: '',
      voucherCode: '',
      ctaLabel: 'Resgatar brinde',
    },
    questions: tpl.questions.map((q, idx) => ({
      ...q,
      id: `q-${stamp}-${idx + 1}`,
      options: q.options?.map((o, oIdx) => ({ ...o, id: `opt-${stamp}-${idx + 1}-${oIdx + 1}` })),
    })),
    createdById: meta?.createdById,
    createdByName: meta?.createdByName,
  };
}
