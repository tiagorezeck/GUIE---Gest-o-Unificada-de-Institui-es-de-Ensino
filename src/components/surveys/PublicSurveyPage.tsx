import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Gift,
  Lock,
  ShieldCheck,
  Star,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Course,
  SchoolInfo,
  SurveyAnswerValue,
  SurveyDefinition,
  SurveyParticipantType,
  SurveyQuestion,
} from '../../types';
import { useSchoolStore } from '../../services/store';
import { maskPhone } from '../../utils/masks';
import {
  computeLeadTemperatureFromScore,
  computeResponseScore,
  estimateSurveyMinutes,
  SATISFACTION_SCALE_OPTIONS,
  SURVEY_AUDIENCE_LABELS,
  SURVEY_PRIVACY_LABELS,
} from '../../utils/surveyEngine';

interface PublicSurveyPageProps {
  slug: string;
  previewSurvey?: SurveyDefinition | null;
  onExitPreview?: () => void;
}

type Step = 'landing' | 'identify' | 'questions' | 'done';

const STAR_LABELS = [
  'Muito insatisfeito',
  'Insatisfeito',
  'Regular',
  'Satisfeito',
  'Excelente',
];

function defaultParticipantTypeForAudience(
  audience: SurveyDefinition['audience']
): SurveyParticipantType {
  if (audience === 'alunos') return 'aluno';
  if (audience === 'professores') return 'professor';
  if (audience === 'colaboradores') return 'colaborador';
  if (audience === 'geral_leads') return 'novo_lead';
  return 'cliente';
}

export const PublicSurveyPage: React.FC<PublicSurveyPageProps> = ({
  slug,
  previewSurvey = null,
  onExitPreview,
}) => {
  const store = useSchoolStore();
  const [loading, setLoading] = useState(!previewSurvey);
  const [remoteSurvey, setRemoteSurvey] = useState<SurveyDefinition | null>(previewSurvey);
  const [remoteSchool, setRemoteSchool] = useState<Partial<SchoolInfo> | null>(null);
  const [remoteCourses, setRemoteCourses] = useState<Array<{ id: string; name: string }>>([]);
  const [notFoundError, setNotFoundError] = useState<string | null>(null);

  const [step, setStep] = useState<Step>('landing');
  const [accessMode, setAccessMode] = useState<'cadastrado' | 'novo_lead' | 'anonimo'>('cadastrado');
  const [respondentName, setRespondentName] = useState('');
  const [respondentPhone, setRespondentPhone] = useState('');
  const [respondentEmail, setRespondentEmail] = useState('');
  const [courseOfInterest, setCourseOfInterest] = useState('');
  const [identifyError, setIdentifyError] = useState('');

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, SurveyAnswerValue>>({});
  const [questionError, setQuestionError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdLeadFlag, setCreatedLeadFlag] = useState(false);
  const [leadTempResult, setLeadTempResult] = useState<'Quente' | 'Morno' | 'Frio' | null>(null);
  const [copiedVoucher, setCopiedVoucher] = useState(false);

  // Hydrate survey from cloud endpoint (or local store fallback)
  useEffect(() => {
    if (previewSurvey) {
      setRemoteSurvey(previewSurvey);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setNotFoundError(null);

    const localMatch = (store.surveys || []).find(
      (s) =>
        s.slug.toLowerCase() === slug.toLowerCase() ||
        s.id.toLowerCase() === slug.toLowerCase()
    );

    (async () => {
      try {
        const res = await fetch(`/api/public-survey?slug=${encodeURIComponent(slug)}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const json = await res.json();
          if (!active) return;
          if (json.schoolInfo) setRemoteSchool(json.schoolInfo);
          if (Array.isArray(json.courses)) setRemoteCourses(json.courses);
          if (json.survey) {
            setRemoteSurvey(json.survey as SurveyDefinition);
            setLoading(false);
            return;
          }
        }
      } catch {
        // Fallback to local store below
      }
      if (!active) return;
      if (localMatch) {
        setRemoteSurvey(localMatch);
      } else {
        setNotFoundError(
          'Não encontramos esta pesquisa ou o link pode estar incorreto.'
        );
      }
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [slug, previewSurvey, store.surveys]);

  const school: Partial<SchoolInfo> = remoteSchool || store.schoolInfo || {};
  const schoolName = school.name || school.razaoSocial || 'Nossa Escola';
  const courses: Array<{ id: string; name: string }> =
    remoteCourses.length > 0
      ? remoteCourses
      : (store.courses || []).map((c: Course) => ({ id: c.id, name: c.name }));

  const survey = previewSurvey || remoteSurvey;
  const questions = survey?.questions || [];
  const currentQuestion: SurveyQuestion | undefined = questions[currentIdx];
  const estimatedMinutes = useMemo(() => estimateSurveyMinutes(questions), [questions]);

  useEffect(() => {
    if (!survey) return;
    if (survey.privacyMode === 'geral_aberto') {
      setAccessMode(survey.allowNewLeads ? 'novo_lead' : 'anonimo');
    } else {
      setAccessMode('cadastrado');
    }
  }, [survey?.id, survey?.privacyMode, survey?.allowNewLeads]);

  const schoolInitials = schoolName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const handleStart = () => {
    if (!survey) return;
    setStep('identify');
  };

  const handleConfirmIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    setIdentifyError('');
    if (!survey) return;

    if (accessMode === 'anonimo' && survey.privacyMode === 'geral_aberto') {
      setStep('questions');
      setCurrentIdx(0);
      return;
    }

    const cleanName = respondentName.trim();
    const digits = respondentPhone.replace(/\D/g, '');
    if (cleanName.length < 2) {
      setIdentifyError('Informe seu nome para continuar.');
      return;
    }
    if (digits.length < 10) {
      setIdentifyError('Informe um número de WhatsApp válido com DDD.');
      return;
    }

    setStep('questions');
    setCurrentIdx(0);
  };

  const setAnswerValue = (qId: string, value: SurveyAnswerValue) => {
    setAnswers((prev) => ({ ...prev, [qId]: value }));
    setQuestionError('');
  };

  const toggleMultiOption = (qId: string, optionLabel: string) => {
    setAnswers((prev) => {
      const cur = Array.isArray(prev[qId]) ? (prev[qId] as string[]) : [];
      const exists = cur.includes(optionLabel);
      return {
        ...prev,
        [qId]: exists ? cur.filter((x) => x !== optionLabel) : [...cur, optionLabel],
      };
    });
    setQuestionError('');
  };

  const isQuestionAnswered = (q: SurveyQuestion): boolean => {
    const val = answers[q.id];
    if (val === undefined || val === null) return false;
    if (Array.isArray(val)) return val.length > 0;
    if (typeof val === 'number') return true;
    return String(val).trim().length > 0;
  };

  const handleNext = () => {
    if (!currentQuestion) return;
    if (currentQuestion.required && !isQuestionAnswered(currentQuestion)) {
      setQuestionError('Por favor, responda esta pergunta para continuar.');
      return;
    }
    setQuestionError('');
    if (currentIdx < questions.length - 1) {
      setCurrentIdx((i) => i + 1);
    } else {
      handleSubmitSurvey();
    }
  };

  const handleSubmitSurvey = async () => {
    if (!survey) return;
    const { computedScorePercent, npsScore } = computeResponseScore(survey, answers);
    const computedTemp = computeLeadTemperatureFromScore(computedScorePercent);
    if (previewSurvey) {
      setCreatedLeadFlag(accessMode === 'novo_lead');
      setLeadTempResult(accessMode === 'novo_lead' ? computedTemp : null);
      setStep('done');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    const isNewLead = accessMode === 'novo_lead';
    const isAnonOpen = accessMode === 'anonimo';
    const respondentType: SurveyParticipantType = isAnonOpen
      ? 'anonimo'
      : isNewLead
      ? 'novo_lead'
      : defaultParticipantTypeForAudience(survey.audience);

    const payload = {
      surveyId: survey.id,
      respondentType,
      respondentName: isAnonOpen ? undefined : respondentName.trim(),
      respondentPhone: isAnonOpen ? undefined : respondentPhone.trim(),
      respondentEmail: isAnonOpen ? undefined : respondentEmail.trim() || undefined,
      courseOfInterest: isNewLead ? courseOfInterest || undefined : undefined,
      isNewLead,
      answers,
      computedScorePercent,
      npsScore,
    };

    try {
      const res = await fetch('/api/public-survey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.status === 'success') {
        setCreatedLeadFlag(Boolean(json.leadId || isNewLead));
        setLeadTempResult(isNewLead ? computedTemp : null);
        setStep('done');
        setSubmitting(false);
        return;
      }
      if (res.status === 409 || res.status === 400 || res.status === 429) {
        setSubmitError(json?.message || 'Não foi possível enviar suas respostas.');
        setSubmitting(false);
        return;
      }
    } catch {
      // Fall back to local store if offline or GAS unconfigured
    }

    const localRes = store.submitLocalSurveyResponse(payload);
    if (!localRes.ok) {
      setSubmitError(localRes.error || 'Erro ao registrar suas respostas.');
      setSubmitting(false);
      return;
    }
    setCreatedLeadFlag(Boolean(localRes.leadId));
    setLeadTempResult(isNewLead ? computedTemp : null);
    setStep('done');
    setSubmitting(false);
  };

  const handleCopyVoucher = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedVoucher(true);
      setTimeout(() => setCopiedVoucher(false), 2500);
    } catch {
      setCopiedVoucher(false);
    }
  };

  const renderBrandHeader = () => (
    <header className="w-full max-w-3xl mx-auto px-5 pt-6 pb-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        {school.logoUrl ? (
          <img
            src={school.logoUrl}
            alt={schoolName}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
          />
        ) : (
          <div className="w-9 h-9 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
            {schoolInitials || 'ES'}
          </div>
        )}
        <span className="text-sm font-bold text-slate-900 truncate whitespace-nowrap">
          {schoolName}
        </span>
      </div>

      {onExitPreview && (
        <button
          type="button"
          onClick={onExitPreview}
          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0"
        >
          Fechar prévia
        </button>
      )}
    </header>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        {renderBrandHeader()}
        <main className="flex-1 flex items-center justify-center px-5 pb-16">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-8 space-y-4">
            <div className="h-4 w-32 bg-slate-200 rounded animate-pulse" />
            <div className="h-8 w-3/4 bg-slate-200 rounded animate-pulse" />
            <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
            <div className="h-11 w-44 bg-slate-200 rounded-xl animate-pulse" />
          </div>
        </main>
      </div>
    );
  }

  if (notFoundError || !survey) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        {renderBrandHeader()}
        <main className="flex-1 flex items-center justify-center px-5 pb-16">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
            <h1 className="text-xl font-bold text-slate-900">Pesquisa não encontrada</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {notFoundError || 'Verifique o link recebido ou solicite um novo à equipe da escola.'}
            </p>
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="mt-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold"
              >
                Voltar ao sistema
              </button>
            )}
          </div>
        </main>
      </div>
    );
  }

  if (survey.status === 'encerrada' && !previewSurvey) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        {renderBrandHeader()}
        <main className="flex-1 flex items-center justify-center px-5 pb-16">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
            <h1 className="text-xl font-bold text-slate-900">{survey.title}</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Esta pesquisa já foi encerrada pela escola. Obrigado pelo interesse em participar!
            </p>
          </div>
        </main>
      </div>
    );
  }

  const privacyMeta = SURVEY_PRIVACY_LABELS[survey.privacyMode];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {previewSurvey && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-950 text-xs font-medium py-2 px-4 text-center">
          Modo de prévia — respostas enviadas aqui não serão salvas nos resultados reais.
        </div>
      )}

      {renderBrandHeader()}

      <main className="flex-1 w-full max-w-3xl mx-auto px-5 py-6 sm:py-10">
        {/* STEP 1: SCHOOL LANDING PAGE */}
        {step === 'landing' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-7 sm:p-12 space-y-8">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
                <span>{SURVEY_AUDIENCE_LABELS[survey.audience]}</span>
                <span aria-hidden="true">·</span>
                <span>{questions.length} perguntas</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  ~{estimatedMinutes} min
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-bold text-slate-900 tracking-tight leading-tight text-balance">
                {survey.title}
              </h1>

              {survey.subtitle && (
                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                  {survey.subtitle}
                </p>
              )}

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl border-t border-slate-100 pt-5">
                {survey.description}
              </p>
            </div>

            <div className="flex items-start gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-700">
              {survey.privacyMode === 'anonima_com_controle' ? (
                <Lock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <p className="font-semibold text-slate-900 text-xs">{privacyMeta.label}</p>
                <p className="text-xs text-slate-600 leading-relaxed">{privacyMeta.description}</p>
              </div>
            </div>

            {survey.reward?.enabled && survey.reward.title && (
              <div className="flex items-start gap-3 bg-indigo-50/70 border border-indigo-200 rounded-xl p-4">
                <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Gift className="w-4 h-4" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                    Recompensa ao concluir
                  </p>
                  <p className="text-sm font-bold text-slate-900">{survey.reward.title}</p>
                  {survey.reward.description && (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {survey.reward.description}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <button
                type="button"
                onClick={handleStart}
                className="px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                <span>Responder agora</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {school.phone && (
                <span className="text-xs text-slate-500">
                  Dúvidas? {school.phone}
                </span>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: IDENTIFICATION / LOGIN OR NEW LEAD CARD */}
        {step === 'identify' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-9 space-y-6 max-w-xl mx-auto">
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setStep('landing')}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 mb-2"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar</span>
              </button>
              <h2 className="text-xl font-bold text-slate-900">
                Antes de começar
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {survey.privacyMode === 'anonima_com_controle'
                  ? 'Informe seus dados apenas para registrar sua participação. Suas respostas continuarão 100% anônimas.'
                  : survey.privacyMode === 'geral_aberto'
                  ? 'Identifique-se para receber novidades da escola ou escolha responder anonimamente.'
                  : 'Informe seu nome e WhatsApp para vincular sua resposta ao seu atendimento.'}
              </p>
            </div>

            {/* Segmented mode selector */}
            {(survey.allowNewLeads || survey.privacyMode === 'geral_aberto') && (
              <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAccessMode('cadastrado');
                    setIdentifyError('');
                  }}
                  className={`flex-1 min-w-[130px] px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                    accessMode === 'cadastrado'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Já sou aluno / cliente</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccessMode('novo_lead');
                    setIdentifyError('');
                  }}
                  className={`flex-1 min-w-[130px] px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                    accessMode === 'novo_lead'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Sou novo aqui</span>
                </button>
                {survey.privacyMode === 'geral_aberto' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAccessMode('anonimo');
                      setIdentifyError('');
                    }}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                      accessMode === 'anonimo'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Sem cadastro
                  </button>
                )}
              </div>
            )}

            <form onSubmit={handleConfirmIdentity} className="space-y-4">
              {accessMode !== 'anonimo' ? (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Nome completo
                    </label>
                    <input
                      type="text"
                      value={respondentName}
                      onChange={(e) => setRespondentName(e.target.value)}
                      placeholder="Digite seu nome completo"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      WhatsApp com DDD
                    </label>
                    <input
                      type="tel"
                      value={respondentPhone}
                      onChange={(e) => setRespondentPhone(maskPhone(e.target.value))}
                      placeholder="(11) 99999-9999"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 tabular-nums focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
                    />
                  </div>

                  {accessMode === 'novo_lead' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          E-mail (opcional)
                        </label>
                        <input
                          type="email"
                          value={respondentEmail}
                          onChange={(e) => setRespondentEmail(e.target.value)}
                          placeholder="voce@email.com"
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-indigo-600"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Curso de interesse (opcional)
                        </label>
                        <select
                          value={courseOfInterest}
                          onChange={(e) => setCourseOfInterest(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-indigo-600"
                        >
                          <option value="">Selecionar...</option>
                          {courses.map((c) => (
                            <option key={c.id} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  Você optou por responder sem se identificar. Clique em continuar para iniciar.
                </p>
              )}

              {identifyError && (
                <p className="text-xs font-semibold text-rose-700">{identifyError}</p>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
              >
                <span>Ir para as perguntas</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        {/* STEP 3: INTERACTIVE QUESTIONNAIRE */}
        {step === 'questions' && currentQuestion && (
          <div className="space-y-4">
            {/* Progress */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 tabular-nums">
                <span>
                  Pergunta {currentIdx + 1} de {questions.length}
                </span>
                <span>
                  {Math.round(((currentIdx + 1) / Math.max(1, questions.length)) * 100)}%
                </span>
              </div>
              <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all duration-200"
                  style={{
                    width: `${((currentIdx + 1) / Math.max(1, questions.length)) * 100}%`,
                  }}
                />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-9 space-y-6">
              <div className="space-y-2">
                {currentQuestion.categoryTag && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200/80 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                    {currentQuestion.categoryTag}
                  </span>
                )}
                <h2 className="text-lg sm:text-2xl font-bold text-slate-900 leading-snug">
                  {currentQuestion.title}
                  {currentQuestion.required && (
                    <span className="text-rose-600 ml-1" aria-label="Obrigatória">
                      *
                    </span>
                  )}
                </h2>
                {currentQuestion.description && (
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {currentQuestion.description}
                  </p>
                )}
              </div>

              {/* Múltipla escolha */}
              {currentQuestion.type === 'multipla_escolha' && (
                <div className="space-y-2.5">
                  {(currentQuestion.options || []).map((opt) => {
                    const selected = answers[currentQuestion.id] === opt.label;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAnswerValue(currentQuestion.id, opt.label)}
                        className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-left text-sm font-medium flex items-center justify-between gap-3 transition ${
                          selected
                            ? 'bg-indigo-50 border-indigo-600 text-indigo-950 font-semibold'
                            : 'bg-white border-slate-200 text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            selected ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3 text-white" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Seleção múltipla */}
              {currentQuestion.type === 'selecao_multipla' && (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-500">Você pode marcar mais de uma opção.</p>
                  {(currentQuestion.options || []).map((opt) => {
                    const selectedArr = Array.isArray(answers[currentQuestion.id])
                      ? (answers[currentQuestion.id] as string[])
                      : [];
                    const selected = selectedArr.includes(opt.label);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleMultiOption(currentQuestion.id, opt.label)}
                        className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-left text-sm font-medium flex items-center justify-between gap-3 transition ${
                          selected
                            ? 'bg-indigo-50 border-indigo-600 text-indigo-950 font-semibold'
                            : 'bg-white border-slate-200 text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span
                          className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 ${
                            selected ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3 text-white" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Escala Likert (1 a 5) */}
              {currentQuestion.type === 'escala_likert' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-5 gap-2 sm:gap-3">
                    {[1, 2, 3, 4, 5].map((num) => {
                      const selected = Number(answers[currentQuestion.id]) === num;
                      return (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setAnswerValue(currentQuestion.id, num)}
                          className={`h-14 sm:h-16 rounded-xl border text-base sm:text-lg font-bold tabular-nums transition ${
                            selected
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'bg-white border-slate-200 text-slate-800 hover:border-indigo-400 hover:bg-indigo-50/40'
                          }`}
                        >
                          {num}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 gap-2">
                    <span>{currentQuestion.likertMinLabel || 'Discordo totalmente'}</span>
                    <span className="text-right">
                      {currentQuestion.likertMaxLabel || 'Concordo totalmente'}
                    </span>
                  </div>
                </div>
              )}

              {/* NPS (0 a 10) */}
              {currentQuestion.type === 'nps' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-6 sm:grid-cols-11 gap-1.5">
                    {Array.from({ length: 11 }, (_, n) => {
                      const selected = answers[currentQuestion.id] === n;
                      const activeStyle =
                        n <= 6
                          ? 'bg-rose-600 border-rose-600 text-white'
                          : n <= 8
                          ? 'bg-amber-500 border-amber-500 text-white'
                          : 'bg-emerald-600 border-emerald-600 text-white';
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setAnswerValue(currentQuestion.id, n)}
                          className={`h-12 rounded-xl border text-sm font-bold tabular-nums transition ${
                            selected
                              ? activeStyle
                              : 'bg-white border-slate-200 text-slate-800 hover:border-slate-400'
                          }`}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>0 · Não recomendaria</span>
                    <span>10 · Recomendaria muito</span>
                  </div>
                </div>
              )}

              {/* Estrelas (1 a 5) */}
              {currentQuestion.type === 'estrelas' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-center sm:justify-start gap-2 sm:gap-3">
                    {[1, 2, 3, 4, 5].map((num) => {
                      const cur = Number(answers[currentQuestion.id] || 0);
                      const active = cur >= num;
                      return (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setAnswerValue(currentQuestion.id, num)}
                          aria-label={`${num} estrelas`}
                          className="p-2 rounded-xl hover:bg-amber-50 transition"
                        >
                          <Star
                            className={`w-10 h-10 sm:w-11 sm:h-11 transition ${
                              active
                                ? 'fill-amber-400 text-amber-500'
                                : 'text-slate-300 hover:text-amber-300'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs font-medium text-slate-600 min-h-[18px]">
                    {Number(answers[currentQuestion.id] || 0) > 0
                      ? STAR_LABELS[Number(answers[currentQuestion.id]) - 1]
                      : 'Toque em uma estrela para avaliar'}
                  </p>
                </div>
              )}

              {/* Sim / Não */}
              {currentQuestion.type === 'sim_nao' && (
                <div className="grid grid-cols-2 gap-3">
                  {(['Sim', 'Não'] as const).map((opt) => {
                    const selected = answers[currentQuestion.id] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswerValue(currentQuestion.id, opt)}
                        className={`h-14 rounded-xl border text-sm font-bold transition ${
                          selected
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-white border-slate-200 text-slate-800 hover:border-indigo-400'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Menu suspenso */}
              {currentQuestion.type === 'menu_suspenso' && (
                <div className="space-y-2">
                  <select
                    value={String(answers[currentQuestion.id] || '')}
                    onChange={(e) => setAnswerValue(currentQuestion.id, e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-900 focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
                  >
                    <option value="">Selecione uma opção...</option>
                    {(currentQuestion.options || []).map((opt) => (
                      <option key={opt.id} value={opt.label}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Escala de Satisfação (Péssimo a Excelente) */}
              {currentQuestion.type === 'escala_satisfacao' && (
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  {SATISFACTION_SCALE_OPTIONS.map((item) => {
                    const selected = Number(answers[currentQuestion.id]) === item.value;
                    const colorActive =
                      item.value <= 2
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : item.value === 3
                        ? 'bg-amber-500 border-amber-500 text-white'
                        : 'bg-emerald-600 border-emerald-600 text-white';
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setAnswerValue(currentQuestion.id, item.value)}
                        className={`min-h-[56px] px-3 py-2.5 rounded-xl border text-center transition flex flex-col items-center justify-center gap-0.5 ${
                          selected
                            ? colorActive
                            : 'bg-white border-slate-200 text-slate-800 hover:border-indigo-400 hover:bg-slate-50'
                        }`}
                      >
                        <span className="text-base font-bold tabular-nums leading-none">
                          {item.value}
                        </span>
                        <span className="text-[11px] font-semibold">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Resposta curta */}
              {currentQuestion.type === 'resposta_curta' && (
                <input
                  type="text"
                  value={String(answers[currentQuestion.id] || '')}
                  onChange={(e) => setAnswerValue(currentQuestion.id, e.target.value)}
                  placeholder="Escreva sua resposta aqui..."
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
                />
              )}

              {/* Resposta longa */}
              {currentQuestion.type === 'resposta_longa' && (
                <textarea
                  rows={4}
                  value={String(answers[currentQuestion.id] || '')}
                  onChange={(e) => setAnswerValue(currentQuestion.id, e.target.value)}
                  placeholder="Compartilhe seus comentários, elogios ou sugestões..."
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 resize-y"
                />
              )}

              {questionError && (
                <p className="text-xs font-semibold text-rose-700">{questionError}</p>
              )}
              {submitError && (
                <p className="text-xs font-semibold text-rose-700">{submitError}</p>
              )}

              <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setQuestionError('');
                    if (currentIdx > 0) setCurrentIdx((i) => i - 1);
                    else setStep('identify');
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Anterior</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleNext}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition"
                >
                  <span>
                    {currentIdx < questions.length - 1
                      ? 'Próxima'
                      : submitting
                      ? 'Enviando...'
                      : 'Enviar respostas'}
                  </span>
                  {currentIdx < questions.length - 1 ? (
                    <ArrowRight className="w-4 h-4" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: THANK YOU */}
        {step === 'done' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center space-y-5 max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-slate-900">
                Obrigado pela sua resposta!
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {survey.thankYouMessage ||
                  'Suas respostas foram registradas com sucesso e ajudam a melhorar nossa escola.'}
              </p>
            </div>

            {survey.reward?.enabled && (
              <div className="text-left bg-indigo-50/70 border border-indigo-200 rounded-2xl p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Gift className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                      Recompensa Liberada
                    </span>
                    <h3 className="text-base font-bold text-slate-900">
                      {survey.reward.title || 'Seu brinde exclusivo'}
                    </h3>
                    {survey.reward.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {survey.reward.description}
                      </p>
                    )}
                  </div>
                </div>

                {survey.reward.voucherCode && (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-indigo-200 border-dashed rounded-xl px-4 py-3">
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                        Código do voucher
                      </span>
                      <span className="font-mono text-base font-bold text-indigo-900 tracking-wide">
                        {survey.reward.voucherCode}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyVoucher(survey.reward!.voucherCode!)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      {copiedVoucher ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar código</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {survey.reward.fileDataUrl && (
                    <a
                      href={survey.reward.fileDataUrl}
                      download={survey.reward.fileName || 'brinde-escola.pdf'}
                      className="flex-1 min-w-[160px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        {survey.reward.ctaLabel || 'Baixar arquivo / PDF'}
                      </span>
                    </a>
                  )}
                  {survey.reward.externalUrl && (
                    <a
                      href={survey.reward.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-w-[160px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>
                        {survey.reward.fileDataUrl
                          ? 'Abrir link do brinde'
                          : survey.reward.ctaLabel || 'Resgatar brinde'}
                      </span>
                    </a>
                  )}
                </div>
              </div>
            )}

            {survey.privacyMode === 'anonima_com_controle' && (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
                Sua participação foi confirmada separadamente — suas respostas foram salvas de forma anônima.
              </p>
            )}

            {createdLeadFlag && (
              <p className="text-xs text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-xl p-3">
                Recebemos seu contato! Nossa equipe comercial poderá falar com você pelo WhatsApp em breve.
                {leadTempResult && (
                  <span className="block mt-1 font-semibold">
                    Perfil identificado: {leadTempResult === 'Quente' ? 'Prioridade imediata' : leadTempResult === 'Morno' ? 'Interesse em evolução' : 'Fase de pesquisa'}.
                  </span>
                )}
              </p>
            )}

            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold"
              >
                Voltar ao módulo
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
