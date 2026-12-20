import {
  SurveyAggregateReport,
  SurveyAnswerValue,
  SurveyAudience,
  SurveyDefinition,
  SurveyEntityAverage,
  SurveyPrivacyMode,
  SurveyQuestion,
  SurveyQuestionType,
  SurveyResponse,
  SurveyScoreTarget,
} from '../types/surveys';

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
  multipla_escolha: 'Múltipla escolha',
  selecao_multipla: 'Seleção múltipla',
  escala_likert: 'Escala Likert (1 a 5)',
  nps: 'NPS (0 a 10)',
  estrelas: 'Estrelas (1 a 5)',
  sim_nao: 'Sim / Não',
  resposta_curta: 'Resposta curta',
  resposta_longa: 'Resposta longa',
};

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

/**
 * Computes a normalized 0..100 score for a single response based on weighted scorable questions.
 */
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

    if (q.type === 'escala_likert' || q.type === 'estrelas') {
      const val = Number(raw);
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

    if (q.type === 'multipla_escolha' && Array.isArray(q.options) && q.options.length > 0) {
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

/**
 * Aggregates survey scores across the institution.
 * Designed to be reused directly by the future School Performance Evaluation module.
 */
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
        // escola_geral, professor, colaborador e curso contribuem para a média geral da escola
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
  let seconds = 20;
  for (const q of questions || []) {
    if (q.type === 'resposta_longa') seconds += 45;
    else if (q.type === 'resposta_curta') seconds += 25;
    else seconds += 15;
  }
  return Math.max(1, Math.round(seconds / 60));
}

export interface SurveyTemplatePreset {
  id: string;
  name: string;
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
    id: 'tpl-satisfacao-alunos',
    name: 'Satisfação dos Alunos (NPS)',
    audience: 'alunos',
    privacyMode: 'nominal',
    scoreTarget: 'escola_geral',
    allowNewLeads: false,
    subtitle: 'Sua opinião constrói uma escola cada vez melhor.',
    description:
      'Responda rapidamente como tem sido sua experiência nas aulas, no atendimento e na estrutura da escola.',
    thankYouMessage:
      'Obrigado por compartilhar sua opinião! Sua avaliação nos ajuda a melhorar continuamente.',
    questions: [
      {
        title: 'Em uma escala de 0 a 10, o quanto você recomendaria nossa escola para um amigo ou familiar?',
        type: 'nps',
        required: true,
        weight: 2,
      },
      {
        title: 'Como você avalia a qualidade geral das aulas e dos materiais?',
        type: 'estrelas',
        required: true,
        weight: 1.5,
      },
      {
        title: 'O atendimento da secretaria e do suporte resolve suas solicitações com agilidade?',
        type: 'escala_likert',
        required: true,
        weight: 1,
        likertMinLabel: 'Discordo totalmente',
        likertMaxLabel: 'Concordo totalmente',
      },
      {
        title: 'O que você acha que podemos melhorar nos próximos meses?',
        type: 'resposta_longa',
        required: false,
      },
    ],
  },
  {
    id: 'tpl-avaliacao-professor',
    name: 'Avaliação de Professor (Anônima)',
    audience: 'alunos',
    privacyMode: 'anonima_com_controle',
    scoreTarget: 'desempenho_professor',
    allowNewLeads: false,
    subtitle: 'Avaliação anônima de didática e acompanhamento em sala.',
    description:
      'Seu nome confirma apenas que você respondeu — nenhuma resposta individual é vinculada à sua identidade.',
    thankYouMessage:
      'Participação registrada com sucesso! Suas respostas foram computadas de forma 100% anônima.',
    questions: [
      {
        title: 'O professor explica o conteúdo de forma clara e objetiva?',
        type: 'escala_likert',
        required: true,
        weight: 2,
        likertMinLabel: 'Discordo totalmente',
        likertMaxLabel: 'Concordo totalmente',
      },
      {
        title: 'As aulas começam e terminam no horário combinado?',
        type: 'escala_likert',
        required: true,
        weight: 1,
        likertMinLabel: 'Nunca',
        likertMaxLabel: 'Sempre',
      },
      {
        title: 'Qual nota geral você dá para a condução das aulas?',
        type: 'estrelas',
        required: true,
        weight: 2,
      },
      {
        title: 'Você se sente à vontade para tirar dúvidas durante as aulas?',
        type: 'sim_nao',
        required: true,
        weight: 1,
      },
      {
        title: 'Deixe um elogio ou sugestão construtiva para o professor:',
        type: 'resposta_longa',
        required: false,
      },
    ],
  },
  {
    id: 'tpl-avaliacao-colaborador',
    name: 'Avaliação de Colaborador / Equipe',
    audience: 'colaboradores',
    privacyMode: 'anonima_com_controle',
    scoreTarget: 'desempenho_colaborador',
    allowNewLeads: false,
    subtitle: 'Feedback construtivo e anônimo para crescimento da equipe.',
    description:
      'Registramos sua participação apenas para controle interno. Todas as notas e comentários permanecem anônimos.',
    thankYouMessage:
      'Obrigado pelo feedback! Sua participação anônima foi somada à avaliação de desempenho.',
    questions: [
      {
        title: 'A comunicação e o trabalho em equipe no dia a dia são claros e respeitosos?',
        type: 'escala_likert',
        required: true,
        weight: 1.5,
        likertMinLabel: 'Discordo totalmente',
        likertMaxLabel: 'Concordo totalmente',
      },
      {
        title: 'As entregas e prazos combinados são cumpridos com qualidade?',
        type: 'escala_likert',
        required: true,
        weight: 1.5,
        likertMinLabel: 'Nunca',
        likertMaxLabel: 'Sempre',
      },
      {
        title: 'Avaliação geral de postura e atendimento:',
        type: 'estrelas',
        required: true,
        weight: 2,
      },
      {
        title: 'Pontos fortes e oportunidades de melhoria:',
        type: 'resposta_longa',
        required: false,
      },
    ],
  },
  {
    id: 'tpl-pesquisa-mercado',
    name: 'Expectativas do Público (Novos Leads)',
    audience: 'geral_leads',
    privacyMode: 'geral_aberto',
    scoreTarget: 'pesquisa_mercado',
    allowNewLeads: true,
    subtitle: 'Conte o que você espera de uma escola ideal para o seu futuro.',
    description:
      'Queremos ouvir você! Responda em menos de 2 minutos e ajude a moldar nossos cursos, horários e diferenciais.',
    thankYouMessage:
      'Obrigado por participar! Nossa equipe pode entrar em contato pelo WhatsApp com novidades alinhadas ao que você busca.',
    questions: [
      {
        title: 'Qual área mais desperta seu interesse hoje?',
        type: 'multipla_escolha',
        required: true,
        options: [
          { id: 'opt-info', label: 'Informática e Tecnologia' },
          { id: 'opt-adm', label: 'Administração e Negócios' },
          { id: 'opt-idiomas', label: 'Idiomas' },
          { id: 'opt-prof', label: 'Profissionalizante / Mercado de Trabalho' },
        ],
      },
      {
        title: 'Quais diferenciais mais pesam na hora de escolher uma escola?',
        type: 'selecao_multipla',
        required: true,
        options: [
          { id: 'dif-preco', label: 'Mensalidade acessível' },
          { id: 'dif-horario', label: 'Horários flexíveis' },
          { id: 'dif-cert', label: 'Certificado reconhecido' },
          { id: 'dif-pratica', label: 'Aulas 100% práticas' },
          { id: 'dif-loc', label: 'Localização e estrutura' },
        ],
      },
      {
        title: 'Qual turno você prefere para estudar?',
        type: 'multipla_escolha',
        required: true,
        options: [
          { id: 't-man', label: 'Manhã' },
          { id: 't-tar', label: 'Tarde' },
          { id: 't-noi', label: 'Noite' },
          { id: 't-sab', label: 'Sábado' },
        ],
      },
      {
        title: 'O que você mais gostaria de ver em nossa escola?',
        type: 'resposta_longa',
        required: false,
      },
    ],
  },
  {
    id: 'tpl-pos-venda',
    name: 'Pós-Venda / Experiência de Matrícula',
    audience: 'clientes',
    privacyMode: 'nominal',
    scoreTarget: 'escola_geral',
    allowNewLeads: false,
    subtitle: 'Como foi seu atendimento no momento da matrícula?',
    description:
      'Queremos garantir que seu início com a gente seja impecável. Conta pra gente como foi sua experiência.',
    thankYouMessage:
      'Muito obrigado! Seja bem-vindo(a) — nossa equipe de pós-vendas está sempre à disposição.',
    questions: [
      {
        title: 'Como você avalia o atendimento recebido na matrícula?',
        type: 'estrelas',
        required: true,
        weight: 2,
      },
      {
        title: 'Todas as informações sobre valores, horários e contrato ficaram claras?',
        type: 'sim_nao',
        required: true,
        weight: 1,
      },
      {
        title: 'De 0 a 10, qual a chance de indicar nossa escola para conhecidos?',
        type: 'nps',
        required: true,
        weight: 2,
      },
      {
        title: 'Ficou alguma dúvida ou sugestão para nossa equipe?',
        type: 'resposta_curta',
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
  return {
    slug: `${slugifySurveyTitle(tpl.name)}-${stamp.slice(-4)}`,
    title: tpl.name,
    subtitle: tpl.subtitle,
    description: tpl.description,
    welcomeMessage: 'Suas respostas são muito importantes para nós.',
    thankYouMessage: tpl.thankYouMessage,
    status: 'rascunho',
    audience: tpl.audience,
    privacyMode: tpl.privacyMode,
    allowNewLeads: tpl.allowNewLeads,
    scoreTarget: tpl.scoreTarget,
    weightForAggregate: 1,
    questions: tpl.questions.map((q, idx) => ({
      ...q,
      id: `q-${stamp}-${idx + 1}`,
      options: q.options?.map((o, oIdx) => ({ ...o, id: `opt-${stamp}-${idx + 1}-${oIdx + 1}` })),
    })),
    createdById: meta?.createdById,
    createdByName: meta?.createdByName,
  };
}
