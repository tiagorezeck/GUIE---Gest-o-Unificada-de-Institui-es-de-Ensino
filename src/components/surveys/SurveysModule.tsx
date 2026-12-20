import React, { useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Lock,
  Pencil,
  Plus,
  QrCode,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useSchoolStore } from '../../services/store';
import {
  SurveyAudience,
  SurveyDefinition,
  SurveyPrivacyMode,
  SurveyQuestion,
  SurveyQuestionType,
  SurveyScoreTarget,
  SurveyStatus,
} from '../../types';
import {
  buildSurveyPublicUrl,
  computeSurveyScoreAggregates,
  computeSurveySummaryStats,
  instantiateSurveyFromTemplate,
  slugifySurveyTitle,
  SURVEY_AUDIENCE_LABELS,
  SURVEY_PRIVACY_LABELS,
  SURVEY_QUESTION_TYPE_LABELS,
  SURVEY_SCORE_TARGET_LABELS,
  SURVEY_TEMPLATES,
} from '../../utils/surveyEngine';
import { PublicSurveyPage } from './PublicSurveyPage';

type ModuleTab = 'lista' | 'construtor' | 'resultados' | 'comparativos';

interface SurveysModuleProps {
  contextLabel?: string;
}

function createBlankDraft(): Omit<SurveyDefinition, 'id' | 'createdAt' | 'updatedAt'> {
  const stamp = Date.now().toString(36);
  return {
    slug: `pesquisa-${stamp.slice(-5)}`,
    title: '',
    subtitle: '',
    description: 'Responda em poucos minutos. Sua opinião é fundamental para melhorarmos nossa escola.',
    thankYouMessage: 'Obrigado por participar! Sua resposta foi registrada com sucesso.',
    status: 'rascunho',
    audience: 'alunos',
    privacyMode: 'nominal',
    allowNewLeads: false,
    scoreTarget: 'escola_geral',
    weightForAggregate: 1,
    questions: [
      {
        id: `q-${stamp}-1`,
        title: 'Em uma escala de 0 a 10, o quanto você recomendaria nossa escola?',
        type: 'nps',
        required: true,
        weight: 2,
      },
      {
        id: `q-${stamp}-2`,
        title: 'Como você avalia sua experiência geral?',
        type: 'estrelas',
        required: true,
        weight: 1.5,
      },
      {
        id: `q-${stamp}-3`,
        title: 'O que podemos melhorar?',
        type: 'resposta_longa',
        required: false,
      },
    ],
  };
}

export const SurveysModule: React.FC<SurveysModuleProps> = ({ contextLabel }) => {
  const store = useSchoolStore();
  const surveys = store.surveys || [];
  const participations = store.surveyParticipations || [];
  const responses = store.surveyResponses || [];

  const [activeTab, setActiveTab] = useState<ModuleTab>('lista');
  const [editingSurveyId, setEditingSurveyId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<SurveyDefinition, 'id' | 'createdAt' | 'updatedAt'>>(
    () => createBlankDraft()
  );
  const [slugTouched, setSlugTouched] = useState(false);

  const [selectedResultSurveyId, setSelectedResultSurveyId] = useState<string>('');
  const [resultsSubView, setResultsSubView] = useState<'resumo' | 'respostas' | 'participantes'>(
    'resumo'
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewSurvey, setPreviewSurvey] = useState<SurveyDefinition | null>(null);
  const [qrModal, setQrModal] = useState<{ survey: SurveyDefinition; dataUrl: string; url: string } | null>(
    null
  );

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

  const openNewBuilder = () => {
    setEditingSurveyId(null);
    setDraft(createBlankDraft());
    setSlugTouched(false);
    setActiveTab('construtor');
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
      audience: survey.audience,
      privacyMode: survey.privacyMode,
      allowNewLeads: survey.allowNewLeads,
      scoreTarget: survey.scoreTarget,
      targetEntityId: survey.targetEntityId,
      targetEntityName: survey.targetEntityName,
      weightForAggregate: survey.weightForAggregate || 1,
      questions: survey.questions.map((q) => ({
        ...q,
        options: q.options?.map((o) => ({ ...o })),
      })),
    });
    setSlugTouched(true);
    setActiveTab('construtor');
  };

  const handleSaveSurvey = (publishStatus?: SurveyStatus) => {
    const cleanTitle = draft.title.trim();
    if (!cleanTitle) {
      toast.warning('Informe o título da pesquisa ou avaliação.');
      return;
    }
    if (draft.questions.length === 0) {
      toast.warning('Adicione pelo menos uma pergunta.');
      return;
    }
    const cleanSlug = slugifySurveyTitle(draft.slug || cleanTitle);
    const nextPayload = {
      ...draft,
      title: cleanTitle,
      slug: cleanSlug,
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
    const a = document.createElement('a');
    a.href = qrModal.dataUrl;
    a.download = `qrcode-pesquisa-${qrModal.survey.slug}.png`;
    a.click();
  };

  const handleExportCsv = (survey: SurveyDefinition) => {
    const list = responses.filter((r) => r.surveyId === survey.id);
    if (list.length === 0) {
      toast.warning('Não há respostas para exportar.');
      return;
    }
    const headers = [
      'Data',
      'Identificação',
      'WhatsApp',
      'Tipo',
      'Nota (%)',
      'NPS',
      ...survey.questions.map((q) => q.title),
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = list.map((r) => [
      new Date(r.submittedAt).toLocaleString('pt-BR'),
      r.anonymous ? 'Anônimo' : r.respondentName || 'Visitante',
      r.anonymous ? '—' : r.respondentPhone || '',
      r.respondentType,
      r.computedScorePercent ?? '',
      r.npsScore ?? '',
      ...survey.questions.map((q) => {
        const val = r.answers[q.id];
        return Array.isArray(val) ? val.join(' | ') : val ?? '';
      }),
    ]);
    const csv =
      '\uFEFF' + [headers.map(esc).join(';'), ...rows.map((r) => r.map(esc).join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `respostas-${survey.slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV exportado!');
  };

  // Question builder helpers
  const addQuestion = (type: SurveyQuestionType) => {
    const qId = `q-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const needsOptions = type === 'multipla_escolha' || type === 'selecao_multipla';
    const nextQ: SurveyQuestion = {
      id: qId,
      title: 'Nova pergunta',
      type,
      required: true,
      weight: type === 'resposta_curta' || type === 'resposta_longa' ? undefined : 1,
      likertMinLabel: type === 'escala_likert' ? 'Discordo totalmente' : undefined,
      likertMaxLabel: type === 'escala_likert' ? 'Concordo totalmente' : undefined,
      options: needsOptions
        ? [
            { id: `opt-${Date.now()}-1`, label: 'Opção 1' },
            { id: `opt-${Date.now()}-2`, label: 'Opção 2' },
          ]
        : undefined,
    };
    setDraft((d) => ({ ...d, questions: [...d.questions, nextQ] }));
  };

  const updateQuestion = (qId: string, patch: Partial<SurveyQuestion>) => {
    setDraft((d) => ({
      ...d,
      questions: d.questions.map((q) => (q.id === qId ? { ...q, ...patch } : q)),
    }));
  };

  const moveQuestion = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= draft.questions.length) return;
    setDraft((d) => {
      const next = [...d.questions];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...d, questions: next };
    });
  };

  const removeQuestion = (qId: string) => {
    setDraft((d) => ({ ...d, questions: d.questions.filter((q) => q.id !== qId) }));
  };

  if (previewSurvey) {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-50">
        <PublicSurveyPage
          slug={previewSurvey.slug}
          previewSurvey={previewSurvey}
          onExitPreview={() => setPreviewSurvey(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Unified Header + Segmented Navigation */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            Pesquisas & Avaliações
          </h2>
          <p className="text-xs text-slate-500">
            {contextLabel ? `${contextLabel} · ` : ''}
            {surveys.length} pesquisa(s) · {responses.length} resposta(s)
            {aggregate.schoolAverageScore10 !== null &&
              ` · Média escola: ${aggregate.schoolAverageScore10.toFixed(1)}/10`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 overflow-x-auto">
            {(
              [
                { id: 'lista', label: 'Pesquisas & Links' },
                { id: 'construtor', label: editingSurveyId ? 'Editar' : 'Criar Nova' },
                { id: 'resultados', label: 'Resultados' },
                { id: 'comparativos', label: 'Comparativos & Desempenho' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={openNewBuilder}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Pesquisa</span>
          </button>
        </div>
      </div>

      {/* TAB 1: LISTA & LINKS */}
      {activeTab === 'lista' && (
        <div className="space-y-3">
          {surveys.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-5">
              <div className="text-center max-w-lg mx-auto space-y-2">
                <h3 className="text-base font-bold text-slate-900">
                  Crie sua primeira pesquisa ou avaliação
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Gere links públicos e QR Codes para alunos, responsáveis, equipe ou visitantes externos. Você escolhe se a resposta é identificada, anônima com controle de participação ou aberta para captar novos leads.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {SURVEY_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setEditingSurveyId(null);
                      setDraft(
                        instantiateSurveyFromTemplate(tpl, {
                          createdById: store.currentUser?.id,
                          createdByName: store.currentUser?.name,
                        })
                      );
                      setSlugTouched(false);
                      setActiveTab('construtor');
                    }}
                    className="text-left p-4 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30 transition space-y-1.5"
                  >
                    <p className="text-xs font-bold text-slate-900">{tpl.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {SURVEY_PRIVACY_LABELS[tpl.privacyMode].short} ·{' '}
                      {SURVEY_SCORE_TARGET_LABELS[tpl.scoreTarget]}
                    </p>
                    <p className="text-[11px] text-indigo-600 font-semibold pt-1">
                      Usar modelo →
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
              {surveys.map((survey) => {
                const stats = computeSurveySummaryStats(survey, responses);
                const partCount = participations.filter((p) => p.surveyId === survey.id).length;
                const statusColor =
                  survey.status === 'ativa'
                    ? 'text-emerald-700'
                    : survey.status === 'encerrada'
                    ? 'text-slate-500'
                    : 'text-amber-700';

                return (
                  <div
                    key={survey.id}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <span className={`font-semibold ${statusColor}`}>
                          {survey.status === 'ativa'
                            ? 'Ativa'
                            : survey.status === 'encerrada'
                            ? 'Encerrada'
                            : 'Rascunho'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{SURVEY_PRIVACY_LABELS[survey.privacyMode].short}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {SURVEY_SCORE_TARGET_LABELS[survey.scoreTarget]}
                          {survey.targetEntityName ? `: ${survey.targetEntityName}` : ''}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 truncate">
                        {survey.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                        <span>{survey.questions.length} perguntas</span>
                        <span>{stats.totalResponses} resposta(s)</span>
                        {survey.privacyMode === 'anonima_com_controle' && (
                          <span>{partCount} participante(s) confirmado(s)</span>
                        )}
                        {stats.averageScore10 !== null && (
                          <span className="font-semibold text-slate-800">
                            Nota: {stats.averageScore10.toFixed(1)}/10
                          </span>
                        )}
                        {stats.nps !== null && (
                          <span className="font-semibold text-indigo-700">
                            NPS: {stats.nps}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <select
                        value={survey.status}
                        onChange={(e) =>
                          store.updateSurvey(survey.id, {
                            status: e.target.value as SurveyStatus,
                          })
                        }
                        aria-label={`Status de ${survey.title}`}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-700"
                      >
                        <option value="rascunho">Rascunho</option>
                        <option value="ativa">Ativa</option>
                        <option value="encerrada">Encerrada</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleCopyLink(survey)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                        title="Copiar link público"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar link</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenQr(survey)}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
                        title="Gerar QR Code"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setPreviewSurvey(survey)}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
                        title="Abrir prévia da landing page"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedResultSurveyId(survey.id);
                          setActiveTab('resultados');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        <span>Resultados</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditBuilder(survey)}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
                        title="Editar pesquisa"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      {confirmDeleteId === survey.id ? (
                        <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              store.deleteSurvey(survey.id);
                              setConfirmDeleteId(null);
                              toast.success('Pesquisa excluída.');
                            }}
                            className="font-bold text-rose-700"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-slate-600 ml-1"
                          >
                            Não
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(survey.id)}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:border-rose-200 hover:text-rose-600 text-slate-500"
                          title="Excluir pesquisa"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CONSTRUTOR */}
      {activeTab === 'construtor' && (
        <div className="space-y-4">
          {!editingSurveyId && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <p className="text-xs font-bold text-slate-800">Modelos prontos</p>
              <div className="flex flex-wrap gap-2">
                {SURVEY_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setDraft(
                        instantiateSurveyFromTemplate(tpl, {
                          createdById: store.currentUser?.id,
                          createdByName: store.currentUser?.name,
                        })
                      );
                      setSlugTouched(false);
                      toast.success(`Modelo "${tpl.name}" carregado.`);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50 text-xs font-medium text-slate-700 transition"
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
            {/* General info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Título da pesquisa ou avaliação
                </label>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setDraft((d) => ({
                      ...d,
                      title: nextTitle,
                      slug: slugTouched ? d.slug : slugifySurveyTitle(nextTitle),
                    }));
                  }}
                  placeholder="Ex: Avaliação de Satisfação do Semestre"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Link personalizado (slug)
                </label>
                <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
                  <span className="px-2.5 text-[11px] text-slate-500 border-r border-slate-200 py-2">
                    /pesquisa/
                  </span>
                  <input
                    type="text"
                    value={draft.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setDraft((d) => ({ ...d, slug: slugifySurveyTitle(e.target.value) }));
                    }}
                    className="flex-1 bg-white px-2.5 py-2 text-xs font-mono text-slate-800 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subtítulo da landing page
                </label>
                <input
                  type="text"
                  value={draft.subtitle || ''}
                  onChange={(e) => setDraft((d) => ({ ...d, subtitle: e.target.value }))}
                  placeholder="Uma frase curta e acolhedora"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mensagem de agradecimento
                </label>
                <input
                  type="text"
                  value={draft.thankYouMessage || ''}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, thankYouMessage: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Explicação exibida na landing page da escola
                </label>
                <textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Privacy, Audience & Score Routing */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Público-alvo
                </label>
                <select
                  value={draft.audience}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, audience: e.target.value as SurveyAudience }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  {(Object.keys(SURVEY_AUDIENCE_LABELS) as SurveyAudience[]).map((k) => (
                    <option key={k} value={k}>
                      {SURVEY_AUDIENCE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Privacidade das respostas
                </label>
                <select
                  value={draft.privacyMode}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      privacyMode: e.target.value as SurveyPrivacyMode,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  {(Object.keys(SURVEY_PRIVACY_LABELS) as SurveyPrivacyMode[]).map((k) => (
                    <option key={k} value={k}>
                      {SURVEY_PRIVACY_LABELS[k].label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  {SURVEY_PRIVACY_LABELS[draft.privacyMode].description}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Para onde vai a média / nota?
                </label>
                <select
                  value={draft.scoreTarget}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      scoreTarget: e.target.value as SurveyScoreTarget,
                      targetEntityId: undefined,
                      targetEntityName: undefined,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  {(Object.keys(SURVEY_SCORE_TARGET_LABELS) as SurveyScoreTarget[]).map((k) => (
                    <option key={k} value={k}>
                      {SURVEY_SCORE_TARGET_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Linked Entity Selector (Professor / Colaborador / Curso) */}
            {(draft.scoreTarget === 'desempenho_professor' ||
              draft.scoreTarget === 'desempenho_colaborador' ||
              draft.scoreTarget === 'satisfacao_curso') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {draft.scoreTarget === 'desempenho_professor'
                      ? 'Professor avaliado'
                      : draft.scoreTarget === 'desempenho_colaborador'
                      ? 'Colaborador avaliado'
                      : 'Curso avaliado'}
                  </label>
                  <select
                    value={draft.targetEntityId || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      let name: string | undefined;
                      if (draft.scoreTarget === 'desempenho_professor') {
                        name = teachersList.find((t) => t.id === val)?.name;
                      } else if (draft.scoreTarget === 'desempenho_colaborador') {
                        name = colaboradoresList.find((c) => c.id === val)?.name;
                      } else {
                        name = coursesList.find((c) => c.id === val)?.name;
                      }
                      setDraft((d) => ({
                        ...d,
                        targetEntityId: val || undefined,
                        targetEntityName: name,
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">Geral (selecionar depois)</option>
                    {draft.scoreTarget === 'desempenho_professor' &&
                      teachersList.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    {draft.scoreTarget === 'desempenho_colaborador' &&
                      colaboradoresList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.role})
                        </option>
                      ))}
                    {draft.scoreTarget === 'satisfacao_curso' &&
                      coursesList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Peso na média geral (ex: 1, 2, 3)
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    max={10}
                    step={0.5}
                    value={draft.weightForAggregate || 1}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        weightForAggregate: Math.max(0.5, Number(e.target.value) || 1),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.allowNewLeads || draft.privacyMode === 'geral_aberto'}
                onChange={(e) => setDraft((d) => ({ ...d, allowNewLeads: e.target.checked }))}
                className="rounded border-slate-300 text-indigo-600"
              />
              <span>
                Permitir cadastro de novos visitantes (cria automaticamente um <strong>Lead novo</strong> no Comercial com nome e WhatsApp)
              </span>
            </label>

            {/* Question Builder */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Perguntas ({draft.questions.length})
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(SURVEY_QUESTION_TYPE_LABELS) as SurveyQuestionType[]).map(
                    (type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => addQuestion(type)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50 text-[11px] font-semibold text-slate-700 transition"
                      >
                        + {SURVEY_QUESTION_TYPE_LABELS[type]}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="space-y-3">
                {draft.questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                        Pergunta {idx + 1} · {SURVEY_QUESTION_TYPE_LABELS[q.type]}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveQuestion(idx, -1)}
                          className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-25"
                          title="Subir"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draft.questions.length - 1}
                          onClick={() => moveQuestion(idx, 1)}
                          className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-25"
                          title="Descer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeQuestion(q.id)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                          title="Remover pergunta"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        value={q.title}
                        onChange={(e) => updateQuestion(q.id, { title: e.target.value })}
                        placeholder="Texto da pergunta"
                        className="sm:col-span-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                      />
                      <select
                        value={q.type}
                        onChange={(e) => {
                          const nextType = e.target.value as SurveyQuestionType;
                          const needsOpts =
                            nextType === 'multipla_escolha' ||
                            nextType === 'selecao_multipla';
                          updateQuestion(q.id, {
                            type: nextType,
                            options:
                              needsOpts && (!q.options || q.options.length === 0)
                                ? [
                                    { id: `opt-${Date.now()}-1`, label: 'Opção 1' },
                                    { id: `opt-${Date.now()}-2`, label: 'Opção 2' },
                                  ]
                                : q.options,
                          });
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                      >
                        {(Object.keys(SURVEY_QUESTION_TYPE_LABELS) as SurveyQuestionType[]).map(
                          (t) => (
                            <option key={t} value={t}>
                              {SURVEY_QUESTION_TYPE_LABELS[t]}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    {q.type === 'escala_likert' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={q.likertMinLabel || ''}
                          onChange={(e) =>
                            updateQuestion(q.id, { likertMinLabel: e.target.value })
                          }
                          placeholder="Rótulo do valor 1 (ex: Discordo totalmente)"
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={q.likertMaxLabel || ''}
                          onChange={(e) =>
                            updateQuestion(q.id, { likertMaxLabel: e.target.value })
                          }
                          placeholder="Rótulo do valor 5 (ex: Concordo totalmente)"
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    )}

                    {(q.type === 'multipla_escolha' || q.type === 'selecao_multipla') && (
                      <div className="space-y-1.5">
                        {(q.options || []).map((opt, oIdx) => (
                          <div key={opt.id} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={opt.label}
                              onChange={(e) =>
                                updateQuestion(q.id, {
                                  options: (q.options || []).map((o) =>
                                    o.id === opt.id ? { ...o, label: e.target.value } : o
                                  ),
                                })
                              }
                              placeholder={`Opção ${oIdx + 1}`}
                              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                            />
                            {q.type === 'multipla_escolha' && (
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={opt.score ?? ''}
                                onChange={(e) =>
                                  updateQuestion(q.id, {
                                    options: (q.options || []).map((o) =>
                                      o.id === opt.id
                                        ? {
                                            ...o,
                                            score:
                                              e.target.value === ''
                                                ? undefined
                                                : Number(e.target.value),
                                          }
                                        : o
                                    ),
                                  })
                                }
                                placeholder="Pts"
                                title="Pontuação opcional (0–100) para cálculo de média"
                                className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs tabular-nums"
                              />
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestion(q.id, {
                                  options: (q.options || []).filter((o) => o.id !== opt.id),
                                })
                              }
                              className="p-1 text-slate-400 hover:text-rose-600"
                              title="Remover opção"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(q.id, {
                              options: [
                                ...(q.options || []),
                                {
                                  id: `opt-${Date.now()}-${(q.options || []).length + 1}`,
                                  label: `Opção ${(q.options || []).length + 1}`,
                                },
                              ],
                            })
                          }
                          className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                        >
                          + Adicionar opção
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={q.required}
                          onChange={(e) =>
                            updateQuestion(q.id, { required: e.target.checked })
                          }
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        <span>Obrigatória</span>
                      </label>
                      {q.type !== 'resposta_curta' && q.type !== 'resposta_longa' && (
                        <label className="inline-flex items-center gap-1.5">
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
                            className="w-16 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs tabular-nums"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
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
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Prévia da landing page</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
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
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Publicar e gerar link</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: RESULTADOS */}
      {activeTab === 'resultados' && (
        <div className="space-y-4">
          {surveys.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
              Crie uma pesquisa primeiro para visualizar resultados e relatórios.
            </div>
          ) : (
            <>
              <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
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

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                    {(
                      [
                        { id: 'resumo', label: 'Gráficos' },
                        { id: 'respostas', label: `Respostas (${activeResultResponses.length})` },
                        {
                          id: 'participantes',
                          label: `Quem respondeu (${activeResultParticipations.length})`,
                        },
                      ] as const
                    ).map((sv) => (
                      <button
                        key={sv.id}
                        type="button"
                        onClick={() => setResultsSubView(sv.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                          resultsSubView === sv.id
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {sv.label}
                      </button>
                    ))}
                  </div>

                  {activeResultSurvey && (
                    <button
                      type="button"
                      onClick={() => handleExportCsv(activeResultSurvey)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Exportar CSV</span>
                    </button>
                  )}
                </div>
              </div>

              {activeResultSurvey && activeResultStats && (
                <>
                  {/* KPI summary */}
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

                        // Distribution bars for choices / likert / stars / nps / sim_nao
                        let buckets: Array<{ label: string; count: number }> = [];
                        if (q.type === 'multipla_escolha' || q.type === 'selecao_multipla') {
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
                              <div className="text-xs">
                                <span className="font-bold text-slate-900">
                                  {r.anonymous
                                    ? `Resposta anônima #${activeResultResponses.length - idx}`
                                    : r.respondentName || 'Visitante'}
                                </span>
                                {!r.anonymous && r.respondentPhone && (
                                  <span className="text-slate-500 ml-2 tabular-nums">
                                    · {r.respondentPhone}
                                  </span>
                                )}
                                {r.leadId && (
                                  <span className="text-indigo-700 font-semibold ml-2">
                                    · Novo Lead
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
                                return (
                                  <div key={q.id} className="space-y-0.5">
                                    <p className="text-[11px] text-slate-500">{q.title}</p>
                                    <p className="font-medium text-slate-800">
                                      {Array.isArray(val) ? val.join(', ') : String(val)}
                                    </p>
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
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 4: COMPARATIVOS & DESEMPENHO */}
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
            {/* Teacher Performance */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Desempenho · Professores</h3>
                <span className="text-[11px] text-slate-500">
                  Integrado à futura Avaliação de Desempenho
                </span>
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

            {/* Staff Performance */}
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

          {/* Comparative across all surveys */}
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
                        <td className="px-3 py-2.5 font-semibold text-slate-900">
                          {row.title}
                        </td>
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
              <h3 className="text-sm font-bold text-slate-900 truncate">
                {qrModal.survey.title}
              </h3>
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
                rel="noreferrer"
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
