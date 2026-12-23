import React, { useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlignLeft,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ClipboardList,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Gift,
  Hash,
  ListChecks,
  Lock,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Star,
  ToggleLeft,
  Trash2,
  TrendingUp,
  Type,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useSchoolStore } from '../../services/store';
import {
  SurveyAudience,
  SurveyDefinition,
  SurveyKind,
  SurveyPrivacyMode,
  SurveyQuestion,
  SurveyQuestionImpact,
  SurveyQuestionType,
  SurveyRewardConfig,
  SurveyRewardType,
  SurveyScope,
  SurveyScoreTarget,
  SurveyStatus,
} from '../../types';
import {
  buildSurveyPublicUrl,
  computeSurveyScoreAggregates,
  computeSurveySummaryStats,
  estimateSurveyMinutes,
  getStudentEvaluationHistory,
  instantiateSurveyFromTemplate,
  SATISFACTION_SCALE_OPTIONS,
  slugifySurveyTitle,
  SURVEY_AUDIENCE_LABELS,
  SURVEY_IMPACT_LABELS,
  SURVEY_PRIVACY_LABELS,
  SURVEY_QUESTION_TYPE_CATALOG,
  SURVEY_QUESTION_TYPE_LABELS,
  SURVEY_SCORE_TARGET_LABELS,
  SURVEY_TEMPLATES,
  SurveyTemplatePreset,
} from '../../utils/surveyEngine';
import { PublicSurveyPage } from './PublicSurveyPage';

type ModuleTab = 'lista' | 'construtor' | 'resultados' | 'comparativos';
type ListFilter = 'todas' | 'pesquisas' | 'avaliacoes' | 'internas' | 'externas';
type ResultsSubView = 'resumo' | 'respostas' | 'participantes' | 'historico_alunos';

export type SurveysModuleMode = 'todos' | 'pesquisa' | 'avaliacao';

interface SurveysModuleProps {
  contextLabel?: string;
  mode?: SurveysModuleMode;
}

const DEFAULT_REWARD: SurveyRewardConfig = {
  enabled: false,
  type: 'voucher',
  title: '',
  description: '',
  voucherCode: '',
  ctaLabel: 'Resgatar brinde',
};

const REWARD_TYPE_LABELS: Record<SurveyRewardType, string> = {
  voucher: 'Voucher / Cupom',
  pdf: 'PDF / E-book / Material',
  link: 'Link / Aula bônus',
  brinde: 'Brinde presencial',
};

const QUESTION_ICON_MAP: Record<SurveyQuestionType, React.FC<{ className?: string }>> = {
  multipla_escolha: CheckSquare,
  selecao_multipla: ListChecks,
  nps: Hash,
  estrelas: Star,
  sim_nao: ToggleLeft,
  resposta_curta: Type,
  resposta_longa: AlignLeft,
  menu_suspenso: ChevronDown,
  escala_satisfacao: Sparkles,
  escala_likert: MessageSquare,
};

function createBlankDraft(
  mode: SurveysModuleMode = 'todos'
): Omit<SurveyDefinition, 'id' | 'createdAt' | 'updatedAt'> {
  const stamp = Date.now().toString(36);
  const currentYear = new Date().getFullYear();
  const isAvaliacaoMode = mode === 'avaliacao';
  const isPesquisaMode = mode === 'pesquisa';

  if (isPesquisaMode) {
    return {
      slug: `pesquisa-${stamp.slice(-5)}`,
      title: '',
      subtitle: '',
      description:
        'Responda em poucos minutos para entendermos seu objetivo e indicarmos o melhor curso para você.',
      thankYouMessage: 'Obrigado por responder! Em breve nossa equipe entrará em contato.',
      status: 'rascunho',
      kind: 'pesquisa',
      scope: 'externa',
      evaluationYear: currentYear,
      tagLabel: 'CAPTAÇÃO',
      estimatedMinutes: 2,
      audience: 'geral_leads',
      privacyMode: 'geral_aberto',
      allowNewLeads: true,
      scoreTarget: 'pesquisa_mercado',
      weightForAggregate: 1,
      reward: { ...DEFAULT_REWARD },
      questions: [
        {
          id: `q-${stamp}-1`,
          title: 'Qual área ou curso mais desperta seu interesse hoje?',
          categoryTag: 'INTERESSE',
          impact: 'matriz_min',
          type: 'multipla_escolha',
          required: true,
          weight: 1.5,
          options: [
            { id: `opt-${stamp}-1a`, label: 'Informática & Tecnologia', score: 8 },
            { id: `opt-${stamp}-1b`, label: 'Idiomas', score: 8 },
            { id: `opt-${stamp}-1c`, label: 'Administração & Negócios', score: 8 },
            { id: `opt-${stamp}-1d`, label: 'Ainda estou avaliando opções', score: 4 },
          ],
        },
        {
          id: `q-${stamp}-2`,
          title: 'Quando você pretende iniciar?',
          categoryTag: 'MOMENTO',
          impact: 'matriz_min',
          type: 'multipla_escolha',
          required: true,
          weight: 2,
          options: [
            { id: `opt-${stamp}-2a`, label: 'Quero começar imediatamente', score: 10 },
            { id: `opt-${stamp}-2b`, label: 'Nos próximos 30 dias', score: 7 },
            { id: `opt-${stamp}-2c`, label: 'Só estou pesquisando por enquanto', score: 2 },
          ],
        },
        {
          id: `q-${stamp}-3`,
          title: 'Qual seu principal objetivo com o curso?',
          categoryTag: 'NECESSIDADE',
          impact: 'nenhum',
          type: 'resposta_longa',
          required: false,
        },
      ],
    };
  }

  return {
    slug: `${isAvaliacaoMode ? 'avaliacao' : 'pesquisa'}-${stamp.slice(-5)}`,
    title: '',
    subtitle: '',
    description:
      'Responda em poucos minutos. Sua opinião é fundamental para melhorarmos nossa escola.',
    thankYouMessage: 'Obrigado por participar! Sua resposta foi registrada com sucesso.',
    status: 'rascunho',
    kind: isAvaliacaoMode ? 'avaliacao' : 'pesquisa',
    scope: isAvaliacaoMode ? 'interna' : 'externa',
    evaluationYear: currentYear,
    tagLabel: isAvaliacaoMode ? 'AVALIAÇÃO' : 'PESQUISA',
    estimatedMinutes: 2,
    audience: isAvaliacaoMode ? 'alunos' : 'geral_leads',
    privacyMode: isAvaliacaoMode ? 'anonima_com_controle' : 'geral_aberto',
    allowNewLeads: !isAvaliacaoMode,
    scoreTarget: 'escola_geral',
    weightForAggregate: 1,
    reward: { ...DEFAULT_REWARD },
    questions: [
      {
        id: `q-${stamp}-1`,
        title: 'Em uma escala de 0 a 10, o quanto você recomendaria nossa escola?',
        categoryTag: 'LEALDADE NPS',
        impact: 'satisfacao_nps',
        type: 'nps',
        required: true,
        weight: 2,
      },
      {
        id: `q-${stamp}-2`,
        title: 'Como você avalia sua experiência geral?',
        categoryTag: 'EXPERIÊNCIA',
        impact: 'satisfacao_nps',
        type: 'escala_satisfacao',
        required: true,
        weight: 1.5,
      },
      {
        id: `q-${stamp}-3`,
        title: 'O que podemos melhorar?',
        categoryTag: 'FEEDBACK',
        impact: 'nenhum',
        type: 'resposta_longa',
        required: false,
      },
    ],
  };
}

function makeNewQuestion(type: SurveyQuestionType): SurveyQuestion {
  const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const needsOptions =
    type === 'multipla_escolha' || type === 'selecao_multipla' || type === 'menu_suspenso';
  return {
    id: `q-${stamp}`,
    title: '',
    categoryTag: '',
    impact:
      type === 'nps' || type === 'escala_satisfacao' || type === 'estrelas'
        ? 'satisfacao_nps'
        : 'nenhum',
    type,
    required: type !== 'resposta_longa',
    weight: 1,
    options: needsOptions
      ? [
          { id: `opt-${stamp}-1`, label: 'Opção 1', score: type === 'selecao_multipla' ? undefined : 10 },
          { id: `opt-${stamp}-2`, label: 'Opção 2', score: type === 'selecao_multipla' ? undefined : 6 },
          { id: `opt-${stamp}-3`, label: 'Opção 3', score: type === 'selecao_multipla' ? undefined : 2 },
        ]
      : undefined,
  };
}

function formatAnswerCsvValue(val: unknown): string {
  if (val === undefined || val === null) return '';
  if (Array.isArray(val)) return val.join('; ');
  return String(val);
}

function escapeCsvCell(raw: string): string {
  const cleaned = raw.replace(/\r?\n/g, ' ');
  if (/[",;]/.test(cleaned)) {
    return `"${cleaned.replace(/"/g, '""')}"`;
  }
  return cleaned;
}

export const SurveysModule: React.FC<SurveysModuleProps> = ({
  contextLabel,
  mode = 'todos',
}) => {
  const store = useSchoolStore();
  const isPesquisaOnly = mode === 'pesquisa';
  const isAvaliacaoOnly = mode === 'avaliacao';
  const allSurveys = store.surveys || [];
  const surveys = useMemo(() => {
    if (mode === 'todos') return allSurveys;
    return allSurveys.filter((s) => {
      const kind: SurveyKind =
        s.kind || (s.scoreTarget === 'pesquisa_mercado' ? 'pesquisa' : 'avaliacao');
      return kind === mode;
    });
  }, [allSurveys, mode]);
  const surveyIdSet = useMemo(() => new Set(surveys.map((s) => s.id)), [surveys]);
  const participations = useMemo(
    () =>
      mode === 'todos'
        ? store.surveyParticipations || []
        : (store.surveyParticipations || []).filter((p) => surveyIdSet.has(p.surveyId)),
    [store.surveyParticipations, mode, surveyIdSet]
  );
  const responses = useMemo(
    () =>
      mode === 'todos'
        ? store.surveyResponses || []
        : (store.surveyResponses || []).filter((r) => surveyIdSet.has(r.surveyId)),
    [store.surveyResponses, mode, surveyIdSet]
  );
  const students = store.students || [];
  const currentYear = new Date().getFullYear();

  const [activeTab, setActiveTab] = useState<ModuleTab>('lista');
  const [showAllTemplates, setShowAllTemplates] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [listFilter, setListFilter] = useState<ListFilter>('todas');

  const [editingSurveyId, setEditingSurveyId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<SurveyDefinition, 'id' | 'createdAt' | 'updatedAt'>>(
    () => createBlankDraft(mode)
  );
  const [slugTouched, setSlugTouched] = useState(false);
  const [showConfigPanel, setShowConfigPanel] = useState(true);
  const [showRewardPanel, setShowRewardPanel] = useState(false);

  const [selectedResultSurveyId, setSelectedResultSurveyId] = useState<string>('');
  const [resultsSubView, setResultsSubView] = useState<ResultsSubView>('resumo');
  const [historyYearFilter, setHistoryYearFilter] = useState<string>(String(currentYear));
  const [historySearch, setHistorySearch] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewSurvey, setPreviewSurvey] = useState<SurveyDefinition | null>(null);
  const [qrModal, setQrModal] = useState<{
    survey: SurveyDefinition;
    dataUrl: string;
    url: string;
  } | null>(null);

  const rewardFileInputRef = useRef<HTMLInputElement | null>(null);

  const teachersList = useMemo(() => {
    const map = new Map<string, string>();
    (store.teachers || []).forEach((t) => {
      if (t.id && t.name) map.set(t.id, t.name);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [store.teachers]);

  const colaboradoresList = useMemo(
    () =>
      (store.colaboradores || [])
        .filter((c) => c.status !== 'Desligado')
        .map((c) => ({ id: c.id, name: c.name, role: c.role })),
    [store.colaboradores]
  );

  const coursesList = useMemo(
    () => (store.courses || []).map((c) => ({ id: c.id, name: c.name })),
    [store.courses]
  );

  const aggregate = useMemo(
    () => computeSurveyScoreAggregates(surveys, responses),
    [surveys, responses]
  );

  // Average completion rate across all submitted responses
  const avgCompletionRate = useMemo(() => {
    if (responses.length === 0 || surveys.length === 0) return 0;
    const surveyMap = new Map(surveys.map((s) => [s.id, s]));
    let sumPct = 0;
    let count = 0;
    for (const r of responses) {
      const s = surveyMap.get(r.surveyId);
      if (!s || !s.questions || s.questions.length === 0) continue;
      const answered = s.questions.filter((q) => {
        const v = r.answers[q.id];
        if (v === undefined || v === null) return false;
        if (Array.isArray(v)) return v.length > 0;
        if (typeof v === 'number') return true;
        return String(v).trim().length > 0;
      }).length;
      sumPct += (answered / s.questions.length) * 100;
      count += 1;
    }
    return count > 0 ? Math.round((sumPct / count) * 10) / 10 : 0;
  }, [responses, surveys]);

  const activeSurveysCount = useMemo(
    () => surveys.filter((s) => s.status === 'ativa').length,
    [surveys]
  );

  const filteredSurveys = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return surveys.filter((s) => {
      const kind: SurveyKind =
        s.kind || (s.scoreTarget === 'pesquisa_mercado' ? 'pesquisa' : 'avaliacao');
      const scope: SurveyScope =
        s.scope || (s.privacyMode === 'geral_aberto' ? 'externa' : 'interna');

      if (listFilter === 'pesquisas' && kind !== 'pesquisa') return false;
      if (listFilter === 'avaliacoes' && kind !== 'avaliacao') return false;
      if (listFilter === 'internas' && scope !== 'interna') return false;
      if (listFilter === 'externas' && scope !== 'externa') return false;

      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q) ||
        (s.tagLabel || '').toLowerCase().includes(q) ||
        (s.targetEntityName || '').toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q)
      );
    });
  }, [surveys, searchQuery, listFilter]);

  const modeTemplates = useMemo(() => {
    if (mode === 'todos') return SURVEY_TEMPLATES;
    return SURVEY_TEMPLATES.filter((tpl) => tpl.kind === mode);
  }, [mode]);

  const visibleTemplates = showAllTemplates ? modeTemplates : modeTemplates.slice(0, 4);

  const activeResultSurvey =
    surveys.find((s) => s.id === selectedResultSurveyId) || surveys[0] || null;

  const activeResultStats = useMemo(
    () =>
      activeResultSurvey
        ? computeSurveySummaryStats(activeResultSurvey, responses)
        : null,
    [activeResultSurvey, responses]
  );

  const activeResultResponses = useMemo(
    () =>
      activeResultSurvey
        ? responses.filter((r) => r.surveyId === activeResultSurvey.id)
        : [],
    [activeResultSurvey, responses]
  );

  const activeResultParticipations = useMemo(
    () =>
      activeResultSurvey
        ? participations.filter((p) => p.surveyId === activeResultSurvey.id)
        : [],
    [activeResultSurvey, participations]
  );

  // Student evaluation history by year
  const availableEvalYears = useMemo(() => {
    const years = new Set<number>([currentYear]);
    surveys.forEach((s) => {
      if (s.evaluationYear) years.add(s.evaluationYear);
    });
    participations.forEach((p) => {
      if (p.evaluationYear) years.add(p.evaluationYear);
      else if (p.respondedAt) years.add(new Date(p.respondedAt).getFullYear());
    });
    responses.forEach((r) => {
      if (r.evaluationYear) years.add(r.evaluationYear);
      else if (r.submittedAt) years.add(new Date(r.submittedAt).getFullYear());
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [surveys, participations, responses, currentYear]);

  const studentHistoryRows = useMemo(() => {
    const activeStudents = students.filter((s) => s.status !== 'Cancelado');
    const q = historySearch.trim().toLowerCase();
    const yearNum = historyYearFilter === 'todos' ? null : Number(historyYearFilter);

    return activeStudents
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          (s.className || '').toLowerCase().includes(q) ||
          (s.enrollmentNumber || '').toLowerCase().includes(q)
        );
      })
      .map((student) => {
        const hist = getStudentEvaluationHistory(student, surveys, participations, responses);
        const filteredItems = yearNum
          ? hist.items.filter((i) => i.year === yearNum)
          : hist.items;
        return {
          student,
          history: hist,
          filteredItems,
          evaluated: filteredItems.length > 0,
        };
      })
      .sort((a, b) => Number(b.evaluated) - Number(a.evaluated) || a.student.name.localeCompare(b.student.name));
  }, [students, surveys, participations, responses, historyYearFilter, historySearch]);

  const evaluatedCount = studentHistoryRows.filter((r) => r.evaluated).length;

  const openNewBuilder = () => {
    setEditingSurveyId(null);
    setDraft(createBlankDraft(mode));
    setSlugTouched(false);
    setShowConfigPanel(true);
    setShowRewardPanel(false);
    setActiveTab('construtor');
  };

  const openFromTemplate = (tpl: SurveyTemplatePreset) => {
    const instantiated = instantiateSurveyFromTemplate(tpl, {
      createdById: store.currentUser?.id,
      createdByName: store.currentUser?.name,
    });
    setEditingSurveyId(null);
    setDraft(instantiated);
    setSlugTouched(false);
    setShowConfigPanel(false);
    setShowRewardPanel(false);
    setActiveTab('construtor');
    toast.success(`Modelo "${tpl.name}" carregado no construtor!`);
  };

  const handleTestTemplate = (tpl: SurveyTemplatePreset) => {
    const instantiated = instantiateSurveyFromTemplate(tpl);
    setPreviewSurvey({
      ...instantiated,
      id: `preview-${tpl.id}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  };

  const openEditBuilder = (survey: SurveyDefinition) => {
    setEditingSurveyId(survey.id);
    setDraft({
      slug: survey.slug,
      title: survey.title,
      subtitle: survey.subtitle || '',
      description: survey.description,
      welcomeMessage: survey.welcomeMessage || '',
      thankYouMessage: survey.thankYouMessage || '',
      status: survey.status,
      kind: survey.kind || (survey.scoreTarget === 'pesquisa_mercado' ? 'pesquisa' : 'avaliacao'),
      scope: survey.scope || (survey.privacyMode === 'geral_aberto' ? 'externa' : 'interna'),
      evaluationYear: survey.evaluationYear || currentYear,
      tagLabel: survey.tagLabel || '',
      estimatedMinutes: survey.estimatedMinutes || estimateSurveyMinutes(survey.questions),
      templateOriginId: survey.templateOriginId,
      audience: survey.audience,
      privacyMode: survey.privacyMode,
      allowNewLeads: survey.allowNewLeads,
      scoreTarget: survey.scoreTarget,
      targetEntityId: survey.targetEntityId,
      targetEntityName: survey.targetEntityName,
      weightForAggregate: survey.weightForAggregate || 1,
      reward: survey.reward ? { ...DEFAULT_REWARD, ...survey.reward } : { ...DEFAULT_REWARD },
      questions: survey.questions.map((q) => ({
        ...q,
        options: q.options?.map((o) => ({ ...o })),
      })),
    });
    setSlugTouched(true);
    setShowConfigPanel(true);
    setShowRewardPanel(Boolean(survey.reward?.enabled));
    setActiveTab('construtor');
  };

  const handleDuplicateSurvey = (survey: SurveyDefinition) => {
    const stamp = Date.now().toString(36).slice(-4);
    const cloned = store.addSurvey({
      ...survey,
      title: `${survey.title} (Cópia)`,
      slug: `${slugifySurveyTitle(survey.title)}-${stamp}`,
      status: 'rascunho',
      questions: survey.questions.map((q, idx) => ({
        ...q,
        id: `q-${stamp}-${idx + 1}`,
        options: q.options?.map((o, oIdx) => ({ ...o, id: `opt-${stamp}-${idx + 1}-${oIdx + 1}` })),
      })),
      createdById: store.currentUser?.id,
      createdByName: store.currentUser?.name,
    });
    toast.success(`"${cloned.title}" criada como rascunho.`);
  };

  const handleSaveSurvey = (publishStatus?: SurveyStatus) => {
    const cleanTitle = draft.title.trim();
    if (!cleanTitle) {
      setShowConfigPanel(true);
      toast.warning('Informe o título da pesquisa ou avaliação.');
      return;
    }
    if (draft.questions.length === 0) {
      toast.warning('Adicione pelo menos uma pergunta.');
      return;
    }
    const cleanSlug = slugifySurveyTitle(draft.slug || cleanTitle);
    const estMin = estimateSurveyMinutes(draft.questions);
    const nextPayload = {
      ...draft,
      title: cleanTitle,
      slug: cleanSlug,
      estimatedMinutes: estMin,
      status: publishStatus || draft.status,
      allowNewLeads: draft.privacyMode === 'geral_aberto' ? true : draft.allowNewLeads,
      createdById: store.currentUser?.id,
      createdByName: store.currentUser?.name,
    };

    if (editingSurveyId) {
      store.updateSurvey(editingSurveyId, nextPayload);
      toast.success('Pesquisa atualizada!');
    } else {
      const created = store.addSurvey(nextPayload);
      setEditingSurveyId(created.id);
      setSelectedResultSurveyId(created.id);
      toast.success(
        nextPayload.status === 'ativa'
          ? 'Pesquisa publicada! Link pronto para compartilhar.'
          : 'Rascunho salvo com sucesso.'
      );
    }
    setActiveTab('lista');
  };

  const handleCopyLink = async (survey: SurveyDefinition) => {
    const url = buildSurveyPublicUrl(survey.slug);
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copiado para a área de transferência!');
    } catch {
      toast.info(url);
    }
  };

  const handleOpenQr = async (survey: SurveyDefinition) => {
    const url = buildSurveyPublicUrl(survey.slug);
    try {
      const dataUrl = await QRCode.toDataURL(url, { width: 420, margin: 2 });
      setQrModal({ survey, dataUrl, url });
    } catch {
      toast.error('Não foi possível gerar o QR Code.');
    }
  };

  const handleDownloadQr = () => {
    if (!qrModal) return;
    const link = document.createElement('a');
    link.href = qrModal.dataUrl;
    link.download = `qrcode-${qrModal.survey.slug}.png`;
    link.click();
  };

  const handleExportCsv = (survey: SurveyDefinition) => {
    const sResponses = responses.filter((r) => r.surveyId === survey.id);
    if (sResponses.length === 0) {
      toast.info('Não há respostas ainda para exportar.');
      return;
    }
    const headers = [
      'Data',
      'Ano',
      'Tipo',
      'Nome',
      'WhatsApp',
      'Temperatura Lead',
      'Brinde Liberado',
      'Nota (%)',
      'NPS',
      ...survey.questions.map((q, i) => `P${i + 1}: ${q.title}`),
    ];
    const rows = sResponses.map((r) => [
      new Date(r.submittedAt).toLocaleString('pt-BR'),
      String(r.evaluationYear || survey.evaluationYear || ''),
      r.anonymous ? 'Anônima' : r.respondentType,
      r.anonymous ? '(Anônima)' : r.respondentName || '',
      r.anonymous ? '' : r.respondentPhone || '',
      r.leadTemperature || '',
      r.rewardDelivered ? 'Sim' : 'Não',
      typeof r.computedScorePercent === 'number' ? String(r.computedScorePercent) : '',
      typeof r.npsScore === 'number' ? String(r.npsScore) : '',
      ...survey.questions.map((q) => formatAnswerCsvValue(r.answers[q.id])),
    ]);
    const csv = [headers, ...rows]
      .map((line) => line.map((c) => escapeCsvCell(c)).join(';'))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resultados-${survey.slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Planilha CSV exportada!');
  };

  // Builder question handlers
  const addQuestion = (type: SurveyQuestionType) => {
    const created = makeNewQuestion(type);
    setDraft((prev) => ({
      ...prev,
      questions: [...prev.questions, created],
    }));
  };

  const updateQuestion = (qId: string, patch: Partial<SurveyQuestion>) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === qId ? { ...q, ...patch } : q)),
    }));
  };

  const duplicateQuestion = (qId: string) => {
    const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    setDraft((prev) => {
      const idx = prev.questions.findIndex((q) => q.id === qId);
      if (idx === -1) return prev;
      const orig = prev.questions[idx];
      const copy: SurveyQuestion = {
        ...orig,
        id: `q-${stamp}`,
        options: orig.options?.map((o, oIdx) => ({ ...o, id: `opt-${stamp}-${oIdx + 1}` })),
      };
      const next = [...prev.questions];
      next.splice(idx + 1, 0, copy);
      return { ...prev, questions: next };
    });
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    setDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.questions.length) return prev;
      const next = [...prev.questions];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, questions: next };
    });
  };

  const removeQuestion = (qId: string) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== qId),
    }));
  };

  const addOption = (qId: string) => {
    const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`;
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => {
        if (q.id !== qId) return q;
        const opts = q.options || [];
        return {
          ...q,
          options: [...opts, { id: `opt-${stamp}`, label: `Opção ${opts.length + 1}` }],
        };
      }),
    }));
  };

  const updateOption = (
    qId: string,
    optId: string,
    patch: { label?: string; score?: number | undefined }
  ) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => {
        if (q.id !== qId) return q;
        return {
          ...q,
          options: (q.options || []).map((o) => (o.id === optId ? { ...o, ...patch } : o)),
        };
      }),
    }));
  };

  const removeOption = (qId: string, optId: string) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => {
        if (q.id !== qId) return q;
        return { ...q, options: (q.options || []).filter((o) => o.id !== optId) };
      }),
    }));
  };

  const handleRewardFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('O arquivo deve ter no máximo 2 MB. Para arquivos maiores, use um link externo.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      setDraft((prev) => ({
        ...prev,
        reward: {
          ...DEFAULT_REWARD,
          ...prev.reward,
          enabled: true,
          type: 'pdf',
          fileName: file.name,
          fileDataUrl: dataUrl,
        },
      }));
      toast.success(`Arquivo "${file.name}" anexado como recompensa!`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const updateReward = (patch: Partial<SurveyRewardConfig>) => {
    setDraft((prev) => ({
      ...prev,
      reward: { ...DEFAULT_REWARD, ...prev.reward, ...patch },
    }));
  };

  if (previewSurvey) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-50 overflow-y-auto">
        <PublicSurveyPage
          slug={previewSurvey.slug}
          previewSurvey={previewSurvey}
          onExitPreview={() => setPreviewSurvey(null)}
        />
      </div>
    );
  }

  const rewardCfg = draft.reward || DEFAULT_REWARD;

  return (
    <div className="space-y-6">
      {/* Top Header (Matches Image 1 cleanly with GUIE Indigo Palette) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-indigo-600">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {contextLabel ? `${contextLabel} · ` : ''}
              {isPesquisaOnly
                ? 'Captação & Qualificação de Leads'
                : isAvaliacaoOnly
                ? 'Notas, Satisfação & Melhorias'
                : 'Pesquisas & Avaliações Interativas'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {activeTab === 'construtor'
              ? editingSurveyId
                ? isPesquisaOnly
                  ? 'Editar Pesquisa de Lead'
                  : isAvaliacaoOnly
                  ? 'Editar Avaliação'
                  : 'Editar Pesquisa / Avaliação'
                : isPesquisaOnly
                ? 'Nova Pesquisa de Lead'
                : isAvaliacaoOnly
                ? 'Nova Avaliação'
                : 'Nova Pesquisa / Avaliação'
              : activeTab === 'resultados'
              ? isPesquisaOnly
                ? 'Respostas & Leads Captados'
                : 'Resultados & Histórico'
              : activeTab === 'comparativos'
              ? 'Comparativos & Desempenho'
              : isPesquisaOnly
              ? 'Pesquisas (Geração de Leads)'
              : isAvaliacaoOnly
              ? 'Avaliações (Clientes & Não Compradores)'
              : 'Pesquisas & Questionários'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
            {activeTab === 'construtor'
              ? isPesquisaOnly
                ? 'Monte perguntas para qualificar leads, gerar pontuação MIN e oferecer um brinde, voucher ou PDF de recompensa.'
                : 'Monte avaliações para coletar notas, NPS/CSAT e sugestões de melhoria de alunos ou leads que não compraram.'
              : isPesquisaOnly
              ? 'Questionários interativos voltados para captação, qualificação de interesse e pesquisa de mercado.'
              : isAvaliacaoOnly
              ? 'Coleta de notas, NPS/CSAT e feedback de melhoria de alunos matriculados, equipe e leads que não fecharam.'
              : 'Questionários e avaliações interativas para qualificar leads, medir satisfação e acompanhar o histórico anual dos alunos.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeTab === 'lista' ? (
            <>
              {!isPesquisaOnly && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab('comparativos')}
                    className="px-4 py-2.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Comparativos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResultsSubView('historico_alunos');
                      setActiveTab('resultados');
                    }}
                    className="px-4 py-2.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition"
                  >
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Histórico Alunos</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={openNewBuilder}
                className="px-5 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold uppercase tracking-wide inline-flex items-center gap-1.5 shadow-sm transition"
              >
                <Plus className="w-4 h-4" />
                <span>{isAvaliacaoOnly ? 'Criar Avaliação' : 'Criar Pesquisa'}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('lista')}
              className="px-4 py-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar ao painel</span>
            </button>
          )}
        </div>
      </div>

      {/* ========================================================= */}
      {/* VIEW 1: LISTA (Matches Image 1)                            */}
      {/* ========================================================= */}
      {activeTab === 'lista' && (
        <div className="space-y-6">
          {/* MODELOS PRONTOS RECOMENDADOS */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>Modelos Prontos Recomendados</span>
              </div>
              {modeTemplates.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllTemplates((v) => !v)}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                >
                  {showAllTemplates
                    ? 'Mostrar menos'
                    : `Ver todos os ${modeTemplates.length} modelos`}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {visibleTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="bg-white border border-slate-200/90 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-indigo-300 transition"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold uppercase tracking-wide truncate">
                        {tpl.badge}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-medium shrink-0 tabular-nums">
                        <Clock className="w-3 h-3" />
                        ~{tpl.estimatedMinutes} min
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                        {tpl.name}
                      </h3>
                      <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                        {tpl.description}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleTestTemplate(tpl)}
                      className="h-9 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Testar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openFromTemplate(tpl)}
                      className="h-9 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold inline-flex items-center justify-center gap-1 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Usar</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 3 KPI SUMMARY CARDS (Watermark icons matching Image 1) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="relative overflow-hidden bg-white border border-slate-200/90 rounded-2xl p-6">
              <ClipboardList className="w-4 h-4 text-slate-400 mb-3" />
              <div className="text-3xl font-bold text-slate-900 tabular-nums leading-none">
                {responses.length}
              </div>
              <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total de Respostas
              </p>
              <ClipboardList className="absolute -right-2 -bottom-3 w-20 h-20 text-slate-100 pointer-events-none" />
            </div>

            <div className="relative overflow-hidden bg-white border border-slate-200/90 rounded-2xl p-6">
              <Play className="w-4 h-4 text-indigo-500 mb-3" />
              <div className="text-3xl font-bold text-slate-900 tabular-nums leading-none">
                {activeSurveysCount}
              </div>
              <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {isAvaliacaoOnly ? 'Avaliações Ativas' : 'Pesquisas Ativas'}
              </p>
              <Play className="absolute -right-2 -bottom-3 w-20 h-20 text-slate-100 pointer-events-none" />
            </div>

            <div className="relative overflow-hidden bg-white border border-slate-200/90 rounded-2xl p-6">
              <TrendingUp className="w-4 h-4 text-emerald-500 mb-3" />
              <div className="text-3xl font-bold text-slate-900 tabular-nums leading-none">
                {avgCompletionRate.toFixed(1)}%
              </div>
              <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Taxa de Conclusão Média
              </p>
              <TrendingUp className="absolute -right-2 -bottom-3 w-20 h-20 text-slate-100 pointer-events-none" />
            </div>
          </div>

          {/* SEARCHABLE TABLE PANEL (Matches Image 1) */}
          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isAvaliacaoOnly ? 'Buscar avaliação...' : 'Buscar pesquisa...'}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100/90 p-1 rounded-xl">
                  {(
                    (mode === 'todos'
                      ? [
                          { id: 'todas', label: 'Todas' },
                          { id: 'pesquisas', label: 'Pesquisas' },
                          { id: 'avaliacoes', label: 'Avaliações' },
                          { id: 'internas', label: 'Internas' },
                          { id: 'externas', label: 'Externas' },
                        ]
                      : [
                          { id: 'todas', label: 'Todas' },
                          { id: 'internas', label: 'Internas' },
                          { id: 'externas', label: 'Externas' },
                        ]) as ReadonlyArray<{ id: ListFilter; label: string }>
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setListFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                        listFilter === f.id
                          ? 'bg-white text-indigo-700 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
                {filteredSurveys.length}{' '}
                {isAvaliacaoOnly
                  ? filteredSurveys.length === 1
                    ? 'avaliação listada'
                    : 'avaliações listadas'
                  : filteredSurveys.length === 1
                  ? 'pesquisa listada'
                  : 'pesquisas listadas'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">
                      {isAvaliacaoOnly ? 'Avaliação / Feedback' : 'Pesquisa / Questionário'}
                    </th>
                    <th className="px-4 py-3 text-center">Perguntas</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-center">Respostas</th>
                    <th className="px-5 py-3 text-right">Ações & Visualização</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSurveys.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-12 text-center text-xs text-slate-500">
                        {surveys.length === 0
                          ? isAvaliacaoOnly
                            ? 'Nenhuma avaliação criada ainda. Escolha um modelo acima ou clique em "+ Criar Avaliação".'
                            : 'Nenhuma pesquisa criada ainda. Escolha um modelo acima ou clique em "+ Criar Pesquisa".'
                          : isAvaliacaoOnly
                          ? 'Nenhuma avaliação corresponde ao filtro atual.'
                          : 'Nenhuma pesquisa corresponde ao filtro atual.'}
                      </td>
                    </tr>
                  ) : (
                    filteredSurveys.map((survey) => {
                      const stats = computeSurveySummaryStats(survey, responses);
                      const isAvaliacao =
                        survey.kind === 'avaliacao' ||
                        (!survey.kind && survey.scoreTarget !== 'pesquisa_mercado');
                      const isInterna =
                        survey.scope === 'interna' ||
                        (!survey.scope && survey.privacyMode !== 'geral_aberto');

                      return (
                        <tr key={survey.id} className="hover:bg-slate-50/70 transition">
                          <td className="px-5 py-4 min-w-[260px]">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-slate-900 text-sm">
                                  {survey.title}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                    isAvaliacao
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-indigo-50 text-indigo-700'
                                  }`}
                                >
                                  {isAvaliacao ? 'Avaliação' : 'Pesquisa'}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                  {isInterna ? 'Interna' : 'Externa'}
                                  {survey.evaluationYear ? ` · ${survey.evaluationYear}` : ''}
                                </span>
                                {survey.reward?.enabled && (
                                  <span
                                    title={`Recompensa: ${survey.reward.title || 'Brinde'}`}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-semibold"
                                  >
                                    <Gift className="w-3 h-3" />
                                    Brinde
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 line-clamp-1">
                                {SURVEY_AUDIENCE_LABELS[survey.audience]} ·{' '}
                                {SURVEY_PRIVACY_LABELS[survey.privacyMode].short}
                                {survey.targetEntityName ? ` · ${survey.targetEntityName}` : ''}
                              </p>
                            </div>
                          </td>

                          <td className="px-4 py-4 text-center font-semibold text-slate-700 tabular-nums">
                            {survey.questions.length}
                          </td>

                          <td className="px-4 py-4 text-center">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                                survey.status === 'ativa'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : survey.status === 'encerrada'
                                  ? 'bg-slate-200 text-slate-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {survey.status === 'ativa'
                                ? 'Ativa'
                                : survey.status === 'encerrada'
                                ? 'Encerrada'
                                : 'Rascunho'}
                            </span>
                          </td>

                          <td className="px-4 py-4 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedResultSurveyId(survey.id);
                                setResultsSubView('resumo');
                                setActiveTab('resultados');
                              }}
                              className="inline-flex flex-col items-center group"
                            >
                              <span className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 tabular-nums">
                                {stats.totalResponses}
                              </span>
                              {stats.averageScore10 !== null && (
                                <span className="text-[10px] text-slate-500 font-mono tabular-nums">
                                  {stats.averageScore10.toFixed(1)}/10
                                </span>
                              )}
                            </button>
                          </td>

                          <td className="px-5 py-4">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setPreviewSurvey(survey)}
                                title="Testar / Prévia"
                                className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyLink(survey)}
                                title="Copiar link público"
                                className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition"
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenQr(survey)}
                                title="QR Code"
                                className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition"
                              >
                                <QrCode className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedResultSurveyId(survey.id);
                                  setResultsSubView('resumo');
                                  setActiveTab('resultados');
                                }}
                                title="Ver resultados"
                                className="p-2 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 transition"
                              >
                                <BarChart3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditBuilder(survey)}
                                title="Editar"
                                className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateSurvey(survey)}
                                title="Duplicar"
                                className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
                              >
                                <FileText className="w-4 h-4" />
                              </button>
                              {confirmDeleteId === survey.id ? (
                                <div className="inline-flex items-center gap-1 ml-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      store.deleteSurvey(survey.id);
                                      setConfirmDeleteId(null);
                                      toast.success('Pesquisa removida.');
                                    }}
                                    className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold"
                                  >
                                    Excluir
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-[10px] font-semibold"
                                  >
                                    Não
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(survey.id)}
                                  title="Excluir"
                                  className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 2: CONSTRUTOR (Matches Image 2)                       */}
      {/* ========================================================= */}
      {activeTab === 'construtor' && (
        <div className="space-y-5">
          {/* Action bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowConfigPanel((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  showConfigPanel
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {showConfigPanel ? 'Ocultar configurações' : 'Configurações gerais'}
              </button>
              <button
                type="button"
                onClick={() => setShowRewardPanel((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition ${
                  showRewardPanel || rewardCfg.enabled
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Gift className="w-3.5 h-3.5" />
                <span>{rewardCfg.enabled ? 'Brinde ativo' : 'Anexar Brinde / PDF / Voucher'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setPreviewSurvey({
                    ...draft,
                    id: 'preview',
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Testar</span>
              </button>
              <button
                type="button"
                onClick={() => handleSaveSurvey('rascunho')}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                Salvar rascunho
              </button>
              <button
                type="button"
                onClick={() => handleSaveSurvey('ativa')}
                className="px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Publicar e gerar link</span>
              </button>
            </div>
          </div>

          {/* Pre-loaded template banner (Matches Image 2 top strip) */}
          {draft.templateOriginId && (
            <div className="bg-indigo-50/80 border border-indigo-200 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    Questionário Pré-carregado Pronto para Usar
                  </p>
                  <p className="text-xs text-slate-600">
                    Você pode usar as perguntas como estão, editar os textos, diminuir (remover) ou aumentar (adicionar novas).
                  </p>
                </div>
              </div>
              <span className="px-3.5 py-1 rounded-full bg-indigo-600 text-white text-xs font-bold tabular-nums shrink-0">
                {draft.questions.length} {draft.questions.length === 1 ? 'Pergunta' : 'Perguntas'}
              </span>
            </div>
          )}

          {/* Collapsible General Config Card */}
          {showConfigPanel && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                <div className="md:col-span-6 space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Título da pesquisa / avaliação *
                  </label>
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) => ({
                        ...prev,
                        title: val,
                        slug: slugTouched ? prev.slug : slugifySurveyTitle(val),
                      }));
                    }}
                    placeholder="Ex: Avaliação Anual dos Alunos 2026"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                <div className="md:col-span-3 space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Slug do link
                  </label>
                  <input
                    type="text"
                    value={draft.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setDraft((prev) => ({ ...prev, slug: e.target.value }));
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-mono text-slate-700 focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                <div className="md:col-span-3 space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Ano Letivo
                  </label>
                  <input
                    type="number"
                    min={2020}
                    max={2099}
                    value={draft.evaluationYear ?? currentYear}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        evaluationYear: Number(e.target.value) || currentYear,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-semibold tabular-nums text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                <div className="md:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Tipo
                  </label>
                  <select
                    value={draft.kind || 'pesquisa'}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, kind: e.target.value as SurveyKind }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
                  >
                    <option value="pesquisa">Pesquisa</option>
                    <option value="avaliacao">Avaliação</option>
                  </select>
                </div>

                <div className="md:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Escopo
                  </label>
                  <select
                    value={draft.scope || 'externa'}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, scope: e.target.value as SurveyScope }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
                  >
                    <option value="interna">Interna (Alunos/Equipe)</option>
                    <option value="externa">Externa (Público/Leads)</option>
                  </select>
                </div>

                <div className="md:col-span-3 space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Público-alvo
                  </label>
                  <select
                    value={draft.audience}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, audience: e.target.value as SurveyAudience }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
                  >
                    {Object.entries(SURVEY_AUDIENCE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3 space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Privacidade
                  </label>
                  <select
                    value={draft.privacyMode}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        privacyMode: e.target.value as SurveyPrivacyMode,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
                  >
                    {Object.entries(SURVEY_PRIVACY_LABELS).map(([k, meta]) => (
                      <option key={k} value={k}>
                        {meta.short}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Destino Média
                  </label>
                  <select
                    value={draft.scoreTarget}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        scoreTarget: e.target.value as SurveyScoreTarget,
                        targetEntityId: undefined,
                        targetEntityName: undefined,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
                  >
                    {Object.entries(SURVEY_SCORE_TARGET_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                {(draft.scoreTarget === 'desempenho_professor' ||
                  draft.scoreTarget === 'desempenho_colaborador' ||
                  draft.scoreTarget === 'satisfacao_curso') && (
                  <div className="md:col-span-4 space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Vincular a
                    </label>
                    <select
                      value={draft.targetEntityId || ''}
                      onChange={(e) => {
                        const id = e.target.value;
                        const list =
                          draft.scoreTarget === 'desempenho_professor'
                            ? teachersList
                            : draft.scoreTarget === 'desempenho_colaborador'
                            ? colaboradoresList
                            : coursesList;
                        const found = list.find((x) => x.id === id);
                        setDraft((prev) => ({
                          ...prev,
                          targetEntityId: id || undefined,
                          targetEntityName: found?.name || undefined,
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
                    >
                      <option value="">Geral (sem vínculo específico)</option>
                      {(draft.scoreTarget === 'desempenho_professor'
                        ? teachersList
                        : draft.scoreTarget === 'desempenho_colaborador'
                        ? colaboradoresList
                        : coursesList
                      ).map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="md:col-span-6 space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Subtítulo / Explicação da landing page
                  </label>
                  <input
                    type="text"
                    value={draft.description}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, description: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                <div className="md:col-span-6 space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Mensagem de agradecimento (ao concluir)
                  </label>
                  <input
                    type="text"
                    value={draft.thankYouMessage || ''}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, thankYouMessage: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.allowNewLeads}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, allowNewLeads: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  Permitir que visitantes não cadastrados entrem como novos Leads no Comercial (com temperatura Quente/Morno/Frio)
                </span>
              </label>
            </div>
          )}

          {/* Reward / Gift / PDF / Voucher Panel */}
          {showRewardPanel && (
            <div className="bg-white border border-amber-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                    <Gift className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Recompensa ao Concluir (Brinde, PDF ou Voucher)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Liberado automaticamente na tela de agradecimento após o envio das respostas.
                    </p>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rewardCfg.enabled}
                    onChange={(e) => updateReward({ enabled: e.target.checked })}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Ativar recompensa</span>
                </label>
              </div>

              {rewardCfg.enabled && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 pt-2 border-t border-slate-100">
                  <div className="md:col-span-3 space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Tipo de recompensa
                    </label>
                    <select
                      value={rewardCfg.type}
                      onChange={(e) =>
                        updateReward({ type: e.target.value as SurveyRewardType })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
                    >
                      {Object.entries(REWARD_TYPE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-5 space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Título da recompensa
                    </label>
                    <input
                      type="text"
                      value={rewardCfg.title}
                      onChange={(e) => updateReward({ title: e.target.value })}
                      placeholder="Ex: Cupom R$ 50 de desconto ou E-book Carreira"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500"
                    />
                  </div>

                  <div className="md:col-span-4 space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Código do voucher (opcional)
                    </label>
                    <input
                      type="text"
                      value={rewardCfg.voucherCode || ''}
                      onChange={(e) =>
                        updateReward({ voucherCode: e.target.value.toUpperCase() })
                      }
                      placeholder="EX: ALUNO2026"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500"
                    />
                  </div>

                  <div className="md:col-span-6 space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Descrição / instruções de uso
                    </label>
                    <input
                      type="text"
                      value={rewardCfg.description || ''}
                      onChange={(e) => updateReward({ description: e.target.value })}
                      placeholder="Ex: Apresente este código na secretaria até 30 dias."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:bg-white focus:border-indigo-500"
                    />
                  </div>

                  <div className="md:col-span-4 space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Link externo (opcional)
                    </label>
                    <input
                      type="url"
                      value={rewardCfg.externalUrl || ''}
                      onChange={(e) => updateReward({ externalUrl: e.target.value })}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:bg-white focus:border-indigo-500"
                    />
                  </div>

                  <div className="md:col-span-2 space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Rótulo botão
                    </label>
                    <input
                      type="text"
                      value={rewardCfg.ctaLabel || ''}
                      onChange={(e) => updateReward({ ctaLabel: e.target.value })}
                      placeholder="Baixar PDF"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:bg-white focus:border-indigo-500"
                    />
                  </div>

                  <div className="md:col-span-12 flex flex-wrap items-center gap-3">
                    <input
                      ref={rewardFileInputRef}
                      type="file"
                      accept=".pdf,image/*"
                      onChange={handleRewardFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => rewardFileInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Anexar PDF ou imagem (máx. 2 MB)</span>
                    </button>
                    {rewardCfg.fileName && (
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
                        <FileText className="w-3.5 h-3.5" />
                        <span className="max-w-[240px] truncate">{rewardCfg.fileName}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateReward({ fileName: undefined, fileDataUrl: undefined })
                          }
                          className="text-emerald-700 hover:text-rose-600"
                          title="Remover anexo"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TWO-COLUMN QUESTION BUILDER (Matches Image 2) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Question Cards */}
            <div className="lg:col-span-8 xl:col-span-9 space-y-4">
              {draft.questions.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-2">
                  <p className="text-sm font-bold text-slate-700">Nenhuma pergunta adicionada</p>
                  <p className="text-xs text-slate-500">
                    Escolha um dos 9 tipos no painel à direita para começar.
                  </p>
                </div>
              ) : (
                draft.questions.map((q, qIdx) => {
                  const QIcon = QUESTION_ICON_MAP[q.type] || CheckSquare;
                  const hasOptions =
                    q.type === 'multipla_escolha' ||
                    q.type === 'selecao_multipla' ||
                    q.type === 'menu_suspenso';
                  const supportsOptionScore =
                    q.type === 'multipla_escolha' || q.type === 'menu_suspenso';

                  return (
                    <div
                      key={q.id}
                      className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-4"
                    >
                      {/* Top row: # badge, category tag pill, type badge, controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {qIdx + 1}
                          </span>

                          <input
                            type="text"
                            value={q.categoryTag || ''}
                            onChange={(e) =>
                              updateQuestion(q.id, { categoryTag: e.target.value.toUpperCase() })
                            }
                            placeholder="ETIQUETA (EX: DIDÁTICA)"
                            className="px-3 py-1 rounded-full bg-indigo-50/70 border border-dashed border-indigo-300 text-[10px] font-bold uppercase tracking-wider text-indigo-700 placeholder:text-indigo-400/80 focus:outline-none focus:bg-white focus:border-indigo-500 w-44"
                          />

                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
                            <QIcon className="w-3 h-3" />
                            <span>{SURVEY_QUESTION_TYPE_LABELS[q.type]}</span>
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={qIdx === 0}
                            onClick={() => moveQuestion(qIdx, -1)}
                            title="Subir"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 transition"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={qIdx === draft.questions.length - 1}
                            onClick={() => moveQuestion(qIdx, 1)}
                            title="Descer"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 transition"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateQuestion(q.id)}
                            title="Duplicar pergunta"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeQuestion(q.id)}
                            title="Excluir pergunta"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Title input */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Título da Pergunta
                        </label>
                        <input
                          type="text"
                          value={q.title}
                          onChange={(e) => updateQuestion(q.id, { title: e.target.value })}
                          placeholder="Digite a pergunta..."
                          className="w-full rounded-full border border-slate-200 bg-slate-50/60 px-5 py-3 text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10"
                        />
                      </div>

                      {/* Options grid (Matches Image 2 two-column pill inputs) */}
                      {hasOptions && (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              Alternativas de Resposta ({(q.options || []).length})
                            </span>
                            <button
                              type="button"
                              onClick={() => addOption(q.id)}
                              className="text-[11px] font-bold uppercase tracking-wide text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Adicionar alternativa</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {(q.options || []).map((opt, oIdx) => (
                              <div
                                key={opt.id}
                                className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 focus-within:border-indigo-400"
                              >
                                <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-500 text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                                  {oIdx + 1}
                                </span>
                                <input
                                  type="text"
                                  value={opt.label}
                                  onChange={(e) =>
                                    updateOption(q.id, opt.id, { label: e.target.value })
                                  }
                                  placeholder={`Opção ${oIdx + 1}`}
                                  className="flex-1 min-w-0 bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
                                />
                                {supportsOptionScore && (
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={opt.score ?? ''}
                                    onChange={(e) =>
                                      updateOption(q.id, opt.id, {
                                        score:
                                          e.target.value === ''
                                            ? undefined
                                            : Number(e.target.value),
                                      })
                                    }
                                    title="Pontuação (0-10 ou 0-100) para nota e temperatura do lead"
                                    placeholder="Pts"
                                    className="w-12 rounded-full bg-slate-50 border border-slate-200 px-1.5 py-0.5 text-[10px] text-center font-mono tabular-nums text-slate-600 focus:outline-none focus:border-indigo-400"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => removeOption(q.id, opt.id)}
                                  className="p-1 text-slate-300 hover:text-rose-500 transition shrink-0"
                                  title="Remover alternativa"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {q.type === 'escala_satisfacao' && (
                        <div className="flex flex-wrap gap-1.5">
                          {SATISFACTION_SCALE_OPTIONS.map((opt) => (
                            <span
                              key={opt.value}
                              className="px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 text-[11px] font-medium text-slate-600"
                            >
                              {opt.value} · {opt.label}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Footer: Impact pills + Required + Weight (Matches Image 2) */}
                      <div className="pt-3 border-t border-slate-100 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                            Impacto:
                          </span>
                          {(Object.entries(SURVEY_IMPACT_LABELS) as Array<[SurveyQuestionImpact, string]>).map(
                            ([impKey, impLabel]) => {
                              const active = (q.impact || 'nenhum') === impKey;
                              return (
                                <button
                                  key={impKey}
                                  type="button"
                                  onClick={() => updateQuestion(q.id, { impact: impKey })}
                                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide border transition ${
                                    active
                                      ? impKey === 'nenhum'
                                        ? 'bg-slate-800 border-slate-800 text-white'
                                        : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                      : 'bg-white border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                                  }`}
                                >
                                  {impLabel}
                                </button>
                              );
                            }
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={q.required}
                              onChange={(e) =>
                                updateQuestion(q.id, { required: e.target.checked })
                              }
                              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span>Resposta Obrigatória</span>
                          </label>

                          {q.type !== 'resposta_curta' && q.type !== 'resposta_longa' && (
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                              <span>Peso na nota:</span>
                              <input
                                type="number"
                                min={0.5}
                                max={10}
                                step={0.5}
                                value={q.weight ?? 1}
                                onChange={(e) =>
                                  updateQuestion(q.id, {
                                    weight: Math.max(0.5, Number(e.target.value) || 1),
                                  })
                                }
                                className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-mono tabular-nums text-slate-800"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Right Sticky Sidebar: + ADICIONAR PERGUNTA (9 types matching Image 2) */}
            <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-6 bg-white border border-slate-200/90 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar Pergunta</span>
              </div>

              <div className="space-y-1">
                {SURVEY_QUESTION_TYPE_CATALOG.map((item) => {
                  const Icon = QUESTION_ICON_MAP[item.type] || CheckSquare;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => addQuestion(item.type)}
                      className="w-full flex items-start gap-3 px-2.5 py-2.5 rounded-xl hover:bg-indigo-50/70 text-left transition group"
                    >
                      <div className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-indigo-100 text-slate-500 group-hover:text-indigo-700 flex items-center justify-center shrink-0 transition">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 group-hover:text-indigo-900 leading-tight">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
                          {item.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 3: RESULTADOS + HISTÓRICO POR ALUNO / ANO             */}
      {/* ========================================================= */}
      {activeTab === 'resultados' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            {resultsSubView !== 'historico_alunos' ? (
              <select
                value={activeResultSurvey?.id || ''}
                onChange={(e) => setSelectedResultSurveyId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 min-w-[240px]"
              >
                {surveys.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={historyYearFilter}
                  onChange={(e) => setHistoryYearFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  <option value="todos">Todos os anos</option>
                  {availableEvalYears.map((y) => (
                    <option key={y} value={String(y)}>
                      Ano {y}
                    </option>
                  ))}
                </select>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Buscar aluno ou turma..."
                    className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 w-52 focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1">
                {(
                  [
                    { id: 'resumo', label: 'Gráficos' },
                    { id: 'respostas', label: `Respostas (${activeResultResponses.length})` },
                    {
                      id: 'participantes',
                      label: `Quem respondeu (${activeResultParticipations.length})`,
                    },
                    { id: 'historico_alunos', label: 'Histórico por Aluno / Ano' },
                  ] as const
                ).map((sv) => (
                  <button
                    key={sv.id}
                    type="button"
                    onClick={() => setResultsSubView(sv.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
                      resultsSubView === sv.id
                        ? 'bg-white text-indigo-700 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sv.label}
                  </button>
                ))}
              </div>

              {resultsSubView !== 'historico_alunos' && activeResultSurvey && (
                <button
                  type="button"
                  onClick={() => handleExportCsv(activeResultSurvey)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Exportar CSV</span>
                </button>
              )}
            </div>
          </div>

          {resultsSubView === 'historico_alunos' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white border border-slate-200 rounded-2xl p-4">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Alunos Ativos
                  </span>
                  <span className="text-2xl font-bold text-slate-900 tabular-nums">
                    {studentHistoryRows.length}
                  </span>
                </div>
                <div className="bg-white border border-emerald-200 rounded-2xl p-4">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
                    Avaliaram {historyYearFilter === 'todos' ? '(no histórico)' : `em ${historyYearFilter}`}
                  </span>
                  <span className="text-2xl font-bold text-emerald-700 tabular-nums">
                    {evaluatedCount}
                  </span>
                </div>
                <div className="bg-white border border-amber-200 rounded-2xl p-4">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 block">
                    Pendentes
                  </span>
                  <span className="text-2xl font-bold text-amber-700 tabular-nums">
                    {Math.max(0, studentHistoryRows.length - evaluatedCount)}
                  </span>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                {studentHistoryRows.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-500">
                    Nenhum aluno encontrado.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Aluno</th>
                          <th className="px-4 py-3">Turma</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Anos Avaliados</th>
                          <th className="px-4 py-3">Avaliações Registradas</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {studentHistoryRows.map(({ student, history, filteredItems, evaluated }) => (
                          <tr key={student.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-bold text-slate-900">
                              {student.name}
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              {student.className || '—'}
                            </td>
                            <td className="px-4 py-3">
                              {evaluated ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Avaliou
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold">
                                  <Clock className="w-3 h-3" />
                                  Pendente
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {history.evaluatedYears.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {history.evaluatedYears.map((y) => (
                                    <span
                                      key={y}
                                      className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono text-[10px] font-bold tabular-nums"
                                    >
                                      {y}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              {filteredItems.length === 0 ? (
                                <span className="text-slate-400">Nenhuma no período</span>
                              ) : (
                                <div className="space-y-1">
                                  {filteredItems.map((item) => (
                                    <div key={item.key} className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-semibold text-slate-800">
                                        {item.surveyTitle}
                                      </span>
                                      <span className="text-[10px] text-slate-500 tabular-nums">
                                        ({new Date(item.respondedAt).toLocaleDateString('pt-BR')})
                                      </span>
                                      {item.rewardTitle && (
                                        <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-700 font-semibold">
                                          <Gift className="w-3 h-3" />
                                          {item.rewardTitle}
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : surveys.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
              Crie uma pesquisa primeiro para visualizar resultados e relatórios.
            </div>
          ) : (
            activeResultSurvey &&
            activeResultStats && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-white border border-slate-200 rounded-2xl p-4">
                    <span className="text-[11px] text-slate-500 block">Respostas</span>
                    <span className="text-2xl font-bold text-slate-900 tabular-nums">
                      {activeResultStats.totalResponses}
                    </span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl p-4">
                    <span className="text-[11px] text-slate-500 block">Nota média (0–10)</span>
                    <span className="text-2xl font-bold text-indigo-700 tabular-nums">
                      {activeResultStats.averageScore10 !== null
                        ? activeResultStats.averageScore10.toFixed(1)
                        : '—'}
                    </span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl p-4">
                    <span className="text-[11px] text-slate-500 block">Aproveitamento</span>
                    <span className="text-2xl font-bold text-slate-900 tabular-nums">
                      {activeResultStats.averagePercent !== null
                        ? `${activeResultStats.averagePercent.toFixed(0)}%`
                        : '—'}
                    </span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl p-4">
                    <span className="text-[11px] text-slate-500 block">NPS</span>
                    <span className="text-2xl font-bold text-slate-900 tabular-nums">
                      {activeResultStats.nps !== null ? activeResultStats.nps : '—'}
                    </span>
                  </div>
                </div>

                {activeResultSurvey.privacyMode === 'anonima_com_controle' && (
                  <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-100 border border-slate-200 rounded-xl px-4 py-2.5">
                    <Lock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>
                      Modo anônimo ativo: a aba <strong>Quem respondeu</strong> mostra apenas os nomes para controle de participação, sem vínculo com as respostas individuais.
                    </span>
                  </div>
                )}

                {resultsSubView === 'resumo' && (
                  <div className="space-y-3">
                    {activeResultSurvey.questions.map((q, qIdx) => {
                      const qVals = activeResultResponses
                        .map((r) => r.answers[q.id])
                        .filter((v) => v !== undefined && v !== null && v !== '');

                      if (q.type === 'resposta_curta' || q.type === 'resposta_longa') {
                        return (
                          <div
                            key={q.id}
                            className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
                          >
                            <h4 className="text-xs font-bold text-slate-900">
                              {qIdx + 1}. {q.title}
                            </h4>
                            {qVals.length === 0 ? (
                              <p className="text-xs text-slate-400">Nenhuma resposta textual.</p>
                            ) : (
                              <div className="space-y-2 max-h-60 overflow-y-auto">
                                {qVals.map((val, i) => (
                                  <div
                                    key={i}
                                    className="text-xs text-slate-700 bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-100"
                                  >
                                    {String(val)}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      }

                      let buckets: Array<{ label: string; count: number }> = [];
                      if (
                        q.type === 'multipla_escolha' ||
                        q.type === 'selecao_multipla' ||
                        q.type === 'menu_suspenso'
                      ) {
                        const flat = qVals.flatMap((v) =>
                          Array.isArray(v) ? v.map(String) : [String(v)]
                        );
                        buckets = (q.options || []).map((opt) => ({
                          label: opt.label,
                          count: flat.filter((x) => x === opt.label).length,
                        }));
                      } else if (q.type === 'sim_nao') {
                        buckets = ['Sim', 'Não'].map((lbl) => ({
                          label: lbl,
                          count: qVals.filter((x) => String(x) === lbl).length,
                        }));
                      } else if (q.type === 'escala_satisfacao') {
                        buckets = SATISFACTION_SCALE_OPTIONS.map((item) => ({
                          label: `${item.value} · ${item.label}`,
                          count: qVals.filter(
                            (x) =>
                              Number(x) === item.value ||
                              String(x).toLowerCase() === item.label.toLowerCase()
                          ).length,
                        }));
                      } else if (q.type === 'escala_likert' || q.type === 'estrelas') {
                        buckets = [1, 2, 3, 4, 5].map((n) => ({
                          label: q.type === 'estrelas' ? `${n} estrela(s)` : `${n}`,
                          count: qVals.filter((x) => Number(x) === n).length,
                        }));
                      } else if (q.type === 'nps') {
                        buckets = [
                          {
                            label: 'Promotores (9–10)',
                            count: qVals.filter((x) => Number(x) >= 9).length,
                          },
                          {
                            label: 'Neutros (7–8)',
                            count: qVals.filter((x) => Number(x) === 7 || Number(x) === 8).length,
                          },
                          {
                            label: 'Detratores (0–6)',
                            count: qVals.filter((x) => Number(x) <= 6).length,
                          },
                        ];
                      }

                      const totalCount =
                        q.type === 'selecao_multipla'
                          ? Math.max(1, qVals.length)
                          : Math.max(
                              1,
                              buckets.reduce((a, b) => a + b.count, 0)
                            );

                      return (
                        <div
                          key={q.id}
                          className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <h4 className="text-xs font-bold text-slate-900">
                              {qIdx + 1}. {q.title}
                            </h4>
                            <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                              {qVals.length} resposta(s)
                            </span>
                          </div>

                          <div className="space-y-2">
                            {buckets.map((b) => {
                              const pct = Math.round((b.count / totalCount) * 100);
                              return (
                                <div key={b.label} className="space-y-1">
                                  <div className="flex items-center justify-between text-xs text-slate-700">
                                    <span>{b.label}</span>
                                    <span className="font-mono tabular-nums text-[11px] text-slate-500">
                                      {b.count} ({pct}%)
                                    </span>
                                  </div>
                                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-indigo-600 rounded-full"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {resultsSubView === 'respostas' && (
                  <div className="space-y-3">
                    {activeResultResponses.length === 0 ? (
                      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                        Nenhuma resposta recebida ainda.
                      </div>
                    ) : (
                      activeResultResponses.map((r, idx) => (
                        <div
                          key={r.id}
                          className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-bold text-slate-900">
                                {r.anonymous
                                  ? `Resposta anônima #${activeResultResponses.length - idx}`
                                  : r.respondentName || 'Visitante'}
                              </span>
                              {!r.anonymous && r.respondentPhone && (
                                <span className="text-slate-500 tabular-nums">
                                  · {r.respondentPhone}
                                </span>
                              )}
                              {r.leadId && (
                                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                                  Novo Lead
                                </span>
                              )}
                              {r.leadTemperature && (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    r.leadTemperature === 'Quente'
                                      ? 'bg-rose-50 text-rose-700'
                                      : r.leadTemperature === 'Morno'
                                      ? 'bg-amber-50 text-amber-800'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  Lead {r.leadTemperature}
                                </span>
                              )}
                              {r.rewardDelivered && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-semibold">
                                  <Gift className="w-3 h-3" />
                                  Brinde liberado
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                              {typeof r.computedScorePercent === 'number' && (
                                <span className="font-semibold text-slate-800">
                                  Nota: {(r.computedScorePercent / 10).toFixed(1)}/10
                                </span>
                              )}
                              <span>
                                {new Date(r.submittedAt).toLocaleString('pt-BR', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  year: '2-digit',
                                  hour: r.anonymous ? undefined : '2-digit',
                                  minute: r.anonymous ? undefined : '2-digit',
                                })}
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                            {activeResultSurvey.questions.map((q) => {
                              const val = r.answers[q.id];
                              if (val === undefined || val === null || val === '') return null;
                              const displayVal =
                                q.type === 'escala_satisfacao' && Number.isFinite(Number(val))
                                  ? `${val} · ${
                                      SATISFACTION_SCALE_OPTIONS.find(
                                        (o) => o.value === Number(val)
                                      )?.label || ''
                                    }`
                                  : Array.isArray(val)
                                  ? val.join(', ')
                                  : String(val);
                              return (
                                <div key={q.id} className="space-y-0.5">
                                  <p className="text-[11px] text-slate-500">{q.title}</p>
                                  <p className="font-medium text-slate-800">{displayVal}</p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {resultsSubView === 'participantes' && (
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    {activeResultParticipations.length === 0 ? (
                      <p className="p-8 text-center text-xs text-slate-500">
                        Nenhum participante identificado ainda.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                            <tr>
                              <th className="px-4 py-2.5 font-semibold">Nome</th>
                              <th className="px-4 py-2.5 font-semibold">WhatsApp</th>
                              <th className="px-4 py-2.5 font-semibold">Perfil</th>
                              <th className="px-4 py-2.5 font-semibold">Brinde</th>
                              <th className="px-4 py-2.5 font-semibold text-right">
                                Respondido em
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {activeResultParticipations.map((p) => (
                              <tr key={p.id} className="hover:bg-slate-50">
                                <td className="px-4 py-2.5 font-semibold text-slate-900">
                                  {p.participantName}
                                  {p.leadId && (
                                    <span className="text-indigo-700 font-normal ml-1.5">
                                      · Lead criado
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-slate-600 tabular-nums">
                                  {p.participantPhone || '—'}
                                </td>
                                <td className="px-4 py-2.5 text-slate-600 capitalize">
                                  {p.participantType.replace('_', ' ')}
                                </td>
                                <td className="px-4 py-2.5 text-slate-600">
                                  {p.rewardDelivered ? (
                                    <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                                      <Gift className="w-3.5 h-3.5" />
                                      Liberado
                                    </span>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-right text-slate-500 tabular-nums">
                                  {new Date(p.respondedAt).toLocaleString('pt-BR')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </>
            )
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 4: COMPARATIVOS & DESEMPENHO                          */}
      {/* ========================================================= */}
      {activeTab === 'comparativos' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <span className="text-xs text-slate-500 block">Média Geral da Escola</span>
              <span className="text-3xl font-bold text-indigo-700 tabular-nums">
                {aggregate.schoolAverageScore10 !== null
                  ? `${aggregate.schoolAverageScore10.toFixed(1)}`
                  : '—'}
                <span className="text-sm font-medium text-slate-400"> /10</span>
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <span className="text-xs text-slate-500 block">NPS Consolidado</span>
              <span className="text-3xl font-bold text-slate-900 tabular-nums">
                {aggregate.overallNps !== null ? aggregate.overallNps : '—'}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <span className="text-xs text-slate-500 block">Pesquisa Externa / Mercado</span>
              <span className="text-3xl font-bold text-slate-900 tabular-nums">
                {aggregate.marketAverageScore10 !== null
                  ? `${aggregate.marketAverageScore10.toFixed(1)}`
                  : '—'}
                <span className="text-sm font-medium text-slate-400"> /10</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Desempenho · Professores</h3>
              </div>
              {aggregate.teacherAverages.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">
                  Nenhuma avaliação vinculada a professores ainda.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {aggregate.teacherAverages.map((item) => (
                    <div key={item.entityId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">{item.entityName}</span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {item.averageScore10.toFixed(1)}/10 · {item.responseCount} resp.
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 rounded-full"
                          style={{ width: `${item.averagePercent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Desempenho · Colaboradores</h3>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              {aggregate.colaboradorAverages.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">
                  Nenhuma avaliação vinculada a colaboradores ainda.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {aggregate.colaboradorAverages.map((item) => (
                    <div key={item.entityId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">{item.entityName}</span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {item.averageScore10.toFixed(1)}/10 · {item.responseCount} resp.
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 rounded-full"
                          style={{ width: `${item.averagePercent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Comparativo entre Pesquisas e Cursos
            </h3>
            {aggregate.comparativeBySurvey.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                Ainda não há pesquisas cadastradas para comparar.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Pesquisa / Avaliação</th>
                      <th className="px-3 py-2 font-semibold">Destino</th>
                      <th className="px-3 py-2 font-semibold text-right">Respostas</th>
                      <th className="px-3 py-2 font-semibold text-right">Nota</th>
                      <th className="px-3 py-2 font-semibold text-right">NPS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {aggregate.comparativeBySurvey.map((row) => (
                      <tr key={row.surveyId} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{row.title}</td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {SURVEY_SCORE_TARGET_LABELS[row.scoreTarget]}
                          {row.targetEntityName ? ` · ${row.targetEntityName}` : ''}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                          {row.responseCount}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-indigo-700">
                          {row.averageScore10 !== null ? `${row.averageScore10.toFixed(1)}/10` : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {row.nps !== null ? row.nps : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 space-y-4 text-center shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 truncate">{qrModal.survey.title}</h3>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={qrModal.dataUrl}
              alt={`QR Code ${qrModal.survey.title}`}
              className="w-56 h-56 mx-auto rounded-xl border border-slate-200"
            />
            <p className="text-[11px] font-mono text-slate-500 break-all">{qrModal.url}</p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleDownloadQr}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar QR Code (PNG)</span>
              </button>
              <a
                href={qrModal.url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir link público</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
