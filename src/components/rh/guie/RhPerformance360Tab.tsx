import React, { useMemo, useState } from 'react';
import {
  Award,
  Plus,
  ClipboardCheck,
  SlidersHorizontal,
  Trash2,
  Eye,
  Shield,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  Colaborador,
  CompetencyCategory,
  EvaluationRelation,
  RhColaboradorProductivity,
  RhCompetencyItem,
  RhEvaluationCycle,
  RhEvaluationRecord,
  RhPdiItem,
  SurveyAggregateReport,
} from '../../../types';
import { canManageRh, computeEvaluationDossier, mapRhDepartment } from '../../../utils/rhEngine';
import { RhAvatar } from './RhAvatar';

interface RhPerformance360TabProps {
  departmentFilter: string;
  colaboradores: Colaborador[];
  productivityMap: Map<string, RhColaboradorProductivity>;
  competencies: RhCompetencyItem[];
  cycles: RhEvaluationCycle[];
  evaluations: RhEvaluationRecord[];
  pdis: RhPdiItem[];
  surveyAggregate: SurveyAggregateReport;
  currentUserId: string;
  currentUserName: string;
  currentUserRole: string;
  onSaveCompetency: (item: Omit<RhCompetencyItem, 'id'> & { id?: string }) => void;
  onDeleteCompetency: (id: string) => void;
  onAddCycle: (data: Omit<RhEvaluationCycle, 'id' | 'createdAt'>) => void;
  onUpdateCycle: (id: string, updates: Partial<RhEvaluationCycle>) => void;
  onSubmitEvaluation: (data: Omit<RhEvaluationRecord, 'id' | 'submittedAt'>) => void;
  onOpenDossier: (colab: Colaborador) => void;
}

const SCALE_LABELS: Record<number, string> = {
  1: 'Muito abaixo do esperado',
  2: 'Abaixo do esperado',
  3: 'Atende ao esperado',
  4: 'Acima do esperado',
  5: 'Referência',
};

const RELATION_LABELS: Record<EvaluationRelation, string> = {
  autoavaliacao: 'Autoavaliação',
  par: 'Avaliação por Colega',
  liderado: 'Avaliação de Liderado',
  gestor: 'Avaliação do Gestor Imediato',
  superior: 'Avaliação Superior Hierárquico',
};

export const RhPerformance360Tab: React.FC<RhPerformance360TabProps> = ({
  departmentFilter,
  colaboradores,
  productivityMap,
  competencies,
  cycles,
  evaluations,
  pdis,
  surveyAggregate,
  currentUserId,
  currentUserName,
  currentUserRole,
  onSaveCompetency,
  onDeleteCompetency,
  onAddCycle,
  onUpdateCycle,
  onSubmitEvaluation,
  onOpenDossier,
}) => {
  const isManager = canManageRh(currentUserRole);
  const [subTab, setSubTab] = useState<'time' | 'ciclos' | 'matriz'>('time');
  const [cargoFilter, setCargoFilter] = useState('todos');

  // Cycle form
  const [showCycleForm, setShowCycleForm] = useState(false);
  const [cycTitle, setCycTitle] = useState('');
  const [cycPeriod, setCycPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [cycStart, setCycStart] = useState(new Date().toISOString().slice(0, 10));
  const [cycEnd, setCycEnd] = useState(new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10));
  const [cycAnon, setCycAnon] = useState(true);

  // Evaluation form
  const [activeEvalCycleId, setActiveEvalCycleId] = useState('');
  const [evalTargetId, setEvalTargetId] = useState('');
  const [evalRelation, setEvalRelation] = useState<EvaluationRelation>('gestor');
  const [evalScores, setEvalScores] = useState<Record<string, number>>({});
  const [evalStrengths, setEvalStrengths] = useState('');
  const [evalImprovements, setEvalImprovements] = useState('');

  // Competency form
  const [compName, setCompName] = useState('');
  const [compCategory, setCompCategory] = useState<CompetencyCategory>('comportamental');
  const [compDept, setCompDept] = useState('');
  const [compDesc, setCompDesc] = useState('');

  const activeColabs = useMemo(
    () => colaboradores.filter((c) => c.status !== 'Desligado'),
    [colaboradores]
  );

  const uniqueCargos = useMemo(
    () => Array.from(new Set(activeColabs.map((c) => c.jobTitle).filter(Boolean))).sort(),
    [activeColabs]
  );

  const surveyScoreByEntity = useMemo(() => {
    const map = new Map<string, number>();
    surveyAggregate.colaboradorAverages.forEach((a) => map.set(a.entityId, a.averageScore10));
    surveyAggregate.teacherAverages.forEach((a) => map.set(a.entityId, a.averageScore10));
    return map;
  }, [surveyAggregate]);

  const teamCards = useMemo(() => {
    return activeColabs
      .filter((c) => departmentFilter === 'todos' || mapRhDepartment(c.department) === departmentFilter)
      .filter((c) => cargoFilter === 'todos' || c.jobTitle === cargoFilter)
      .map((c) => {
        const prod = productivityMap.get(c.id);
        const dossier = computeEvaluationDossier({ colaboradorId: c.id, evaluations, competencies });
        const surveyScore =
          surveyScoreByEntity.get(c.id) ?? (c.teacherId ? surveyScoreByEntity.get(c.teacherId) : undefined) ?? null;
        const pdiCount = pdis.filter((p) => p.colaboradorId === c.id && p.status !== 'cancelado').length;
        const pdiAvg =
          pdiCount > 0
            ? Math.round(
                pdis
                  .filter((p) => p.colaboradorId === c.id && p.status !== 'cancelado')
                  .reduce((s, p) => s + p.progressPercent, 0) / pdiCount
              )
            : null;
        const parts: number[] = [];
        if (prod && prod.overallScore10 > 0) parts.push(prod.overallScore10);
        if (dossier.overall10 !== null) parts.push(dossier.overall10);
        if (surveyScore !== null) parts.push(surveyScore);
        const general10 = parts.length ? Number((parts.reduce((a, b) => a + b, 0) / parts.length).toFixed(1)) : 0;

        return { colab: c, prodScore: prod?.overallScore10 ?? 0, dossier, surveyScore, pdiCount, pdiAvg, general10 };
      })
      .sort((a, b) => b.general10 - a.general10);
  }, [activeColabs, departmentFilter, cargoFilter, productivityMap, evaluations, competencies, surveyScoreByEntity, pdis]);

  const selectedCycle = cycles.find((c) => c.id === activeEvalCycleId) || cycles.find((c) => c.status === 'ativo') || null;
  const evalTarget = activeColabs.find((c) => c.id === evalTargetId) || null;

  const evalCompetencies = useMemo(() => {
    if (!evalTarget) return [];
    const targetDept = mapRhDepartment(evalTarget.department);
    return competencies.filter((c) => {
      if (!c.active) return false;
      if (c.category === 'comportamental') return true;
      if (c.category === 'lideranca') return ['diretor', 'socio', 'master', 'coordenador'].includes(evalTarget.role);
      return !c.department || mapRhDepartment(c.department) === targetDept;
    });
  }, [competencies, evalTarget]);

  const handleCreateCycle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cycTitle.trim()) {
      toast.error('Informe o título do ciclo.');
      return;
    }
    onAddCycle({
      title: cycTitle.trim(),
      periodLabel: cycPeriod,
      startDate: cycStart,
      endDate: cycEnd,
      status: 'ativo',
      anonymousPeers: cycAnon,
      includeSelf: true,
      includePeers: true,
      includeSubordinates: true,
      includeManager: true,
      includeSuperior: true,
      competencyIds: competencies.filter((c) => c.active).map((c) => c.id),
      createdBy: currentUserName,
    });
    setShowCycleForm(false);
    setCycTitle('');
    toast.success('Ciclo de Avaliação 360° aberto!');
  };

  const handleSaveEvaluation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCycle || !evalTarget) {
      toast.error('Selecione um ciclo ativo e o colaborador avaliado.');
      return;
    }
    const answeredEntries = evalCompetencies
      .map((c) => ({ comp: c, score: evalScores[c.id] }))
      .filter((x) => typeof x.score === 'number');
    if (answeredEntries.length === 0) {
      toast.error('Avalie ao menos uma competência na escala 1 a 5.');
      return;
    }
    const avgAll = Number((answeredEntries.reduce((s, x) => s + x.score, 0) / answeredEntries.length).toFixed(2));
    const tech = answeredEntries.filter((x) => x.comp.category === 'tecnica');
    const beh = answeredEntries.filter((x) => x.comp.category === 'comportamental' || x.comp.category === 'lideranca');
    const isAnon = selectedCycle.anonymousPeers && (evalRelation === 'par' || evalRelation === 'liderado');

    const scoresClean: Record<string, number> = {};
    answeredEntries.forEach((x) => {
      scoresClean[x.comp.id] = x.score;
    });

    onSubmitEvaluation({
      cycleId: selectedCycle.id,
      evaluatedId: evalTarget.id,
      evaluatedName: evalTarget.name,
      evaluatorId: isAnon ? undefined : currentUserId,
      evaluatorName: isAnon ? undefined : currentUserName,
      relation: evalRelation,
      anonymous: isAnon,
      scores: scoresClean,
      strengthsComment: evalStrengths.trim() || undefined,
      improvementsComment: evalImprovements.trim() || undefined,
      averageScore5: avgAll,
      technicalAverage5: tech.length ? Number((tech.reduce((s, x) => s + x.score, 0) / tech.length).toFixed(2)) : null,
      behavioralAverage5: beh.length ? Number((beh.reduce((s, x) => s + x.score, 0) / beh.length).toFixed(2)) : null,
    });
    setEvalScores({});
    setEvalStrengths('');
    setEvalImprovements('');
    setEvalTargetId('');
    toast.success('Avaliação 360° registrada com sucesso!');
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'time', label: 'Desempenho do Time', icon: Users },
            { id: 'ciclos', label: 'Ciclos & Avaliar 360°', icon: ClipboardCheck },
            { id: 'matriz', label: 'Matrizes de Competências', icon: SlidersHorizontal },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition ${
                  subTab === t.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        {subTab === 'time' && (
          <select
            value={cargoFilter}
            onChange={(e) => setCargoFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="todos">Todos os cargos (ranking geral)</option>
            {uniqueCargos.map((c) => (
              <option key={c} value={c}>Comparar cargo: {c}</option>
            ))}
          </select>
        )}
      </div>

      {/* SUBTAB 1: Desempenho do Time */}
      {subTab === 'time' && (
        <div className="space-y-4">
          {surveyAggregate.schoolAverageScore10 !== null && (
            <div className="bg-indigo-50 border border-indigo-100 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-indigo-900">
                Integração Pesquisas & Avaliações ativa — Média geral da escola: {surveyAggregate.schoolAverageScore10.toFixed(1)}/10
                {surveyAggregate.overallNps !== null ? ` · NPS ${surveyAggregate.overallNps}` : ''}
              </span>
              <span className="text-indigo-700">{surveyAggregate.totalResponses} resposta(s) consolidada(s)</span>
            </div>
          )}

          {teamCards.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-xs text-slate-500">
              Nenhum colaborador encontrado para este filtro.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {teamCards.map((item, idx) => (
                <button
                  key={item.colab.id}
                  type="button"
                  onClick={() => onOpenDossier(item.colab)}
                  className="text-left bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-4 transition space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <RhAvatar name={item.colab.name} avatar={item.colab.avatar} size="lg" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold text-slate-400 uppercase">#{idx + 1} no filtro</p>
                        <h4 className="text-sm font-extrabold text-slate-900 truncate">{item.colab.name}</h4>
                        <p className="text-[11px] text-slate-500 truncate">
                          {item.colab.jobTitle} · {mapRhDepartment(item.colab.department)}
                        </p>
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-100 text-center shrink-0">
                      <span className="block text-[9px] font-bold text-indigo-500 uppercase">Geral</span>
                      <span className="text-base font-black text-indigo-700 tabular-nums">{item.general10}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
                    <div className="bg-slate-50 rounded-xl py-2 px-1 border border-slate-100">
                      <span className="block text-[9px] font-bold text-slate-400 uppercase">Produt.</span>
                      <strong className="text-slate-900">{item.prodScore}/10</strong>
                    </div>
                    <div className="bg-slate-50 rounded-xl py-2 px-1 border border-slate-100">
                      <span className="block text-[9px] font-bold text-slate-400 uppercase">360°</span>
                      <strong className="text-teal-700">{item.dossier.overall10 !== null ? `${item.dossier.overall10}/10` : '—'}</strong>
                    </div>
                    <div className="bg-slate-50 rounded-xl py-2 px-1 border border-slate-100">
                      <span className="block text-[9px] font-bold text-slate-400 uppercase">PDI</span>
                      <strong className="text-slate-800">{item.pdiAvg !== null ? `${item.pdiAvg}%` : '—'}</strong>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                    <span>
                      {item.surveyScore !== null ? `Pesquisas: ${item.surveyScore.toFixed(1)}/10` : `${item.dossier.count} aval. 360°`}
                    </span>
                    <span className="font-bold text-indigo-600 flex items-center gap-1">
                      <Eye className="w-3 h-3" /> Abrir Dossiê
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: Ciclos & Avaliar 360° */}
      {subTab === 'ciclos' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold text-slate-900">Ciclos de Avaliação 360° ({cycles.length})</h4>
            {isManager && (
              <button
                onClick={() => setShowCycleForm((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Novo Ciclo
              </button>
            )}
          </div>

          {showCycleForm && (
            <form onSubmit={handleCreateCycle} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input value={cycTitle} onChange={(e) => setCycTitle(e.target.value)} placeholder="Ex.: Ciclo Semestral 2026.2" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input value={cycPeriod} onChange={(e) => setCycPeriod(e.target.value)} placeholder="Período (ex.: 2026-12)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input type="date" value={cycStart} onChange={(e) => setCycStart(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input type="date" value={cycEnd} onChange={(e) => setCycEnd(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 font-semibold">
                <input type="checkbox" checked={cycAnon} onChange={(e) => setCycAnon(e.target.checked)} className="rounded" />
                <Shield className="w-3.5 h-3.5 text-indigo-600" />
                Preservar anonimato em avaliações de colegas e liderados (identidade não é gravada)
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCycleForm(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">Criar e Ativar Ciclo</button>
              </div>
            </form>
          )}

          {cycles.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {cycles.map((cyc) => {
                const count = evaluations.filter((e) => e.cycleId === cyc.id).length;
                return (
                  <div key={cyc.id} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <p className="text-sm font-extrabold text-slate-900">{cyc.title}</p>
                        <p className="text-[11px] text-slate-500">{cyc.startDate} → {cyc.endDate} · {count} resposta(s)</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${cyc.status === 'ativo' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                        {cyc.status}
                      </span>
                    </div>
                    {isManager && cyc.status === 'ativo' && (
                      <button
                        onClick={() => onUpdateCycle(cyc.id, { status: 'encerrado', closedAt: new Date().toISOString() })}
                        className="text-[11px] font-bold text-slate-600 hover:text-rose-600"
                      >
                        Encerrar ciclo
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Evaluation Form */}
          {selectedCycle && (
            <form onSubmit={handleSaveEvaluation} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-indigo-600" />
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">Registrar Avaliação 360°</h4>
                  <p className="text-xs text-slate-500">Escala de 1 (Muito abaixo) a 5 (Referência). Competências técnicas filtradas automaticamente pelo setor do avaliado.</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select value={activeEvalCycleId || selectedCycle.id} onChange={(e) => setActiveEvalCycleId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                  {cycles.filter((c) => c.status === 'ativo').map((c) => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
                <select value={evalTargetId} onChange={(e) => { setEvalTargetId(e.target.value); setEvalScores({}); }} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                  <option value="">Selecione quem será avaliado...</option>
                  {activeColabs.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} — {mapRhDepartment(c.department)}</option>
                  ))}
                </select>
                <select value={evalRelation} onChange={(e) => setEvalRelation(e.target.value as EvaluationRelation)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                  {(Object.keys(RELATION_LABELS) as EvaluationRelation[]).map((r) => (
                    <option key={r} value={r}>{RELATION_LABELS[r]}</option>
                  ))}
                </select>
              </div>

              {selectedCycle.anonymousPeers && (evalRelation === 'par' || evalRelation === 'liderado') && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800 flex items-center gap-2">
                  <Shield className="w-4 h-4" /> Modo anônimo ativo: seu nome e ID não serão salvos junto a esta avaliação.
                </div>
              )}

              {evalTarget && (
                <>
                  <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                    {evalCompetencies.map((comp) => (
                      <div key={comp.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-slate-900">
                            {comp.name}{' '}
                            <span className="text-[10px] font-semibold uppercase text-slate-400 ml-1">({comp.category})</span>
                          </p>
                          {comp.description && <p className="text-[11px] text-slate-500">{comp.description}</p>}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              type="button"
                              key={n}
                              title={SCALE_LABELS[n]}
                              onClick={() => setEvalScores((prev) => ({ ...prev, [comp.id]: n }))}
                              className={`w-8 h-8 rounded-lg text-xs font-black transition tabular-nums ${
                                evalScores[comp.id] === n
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <textarea value={evalStrengths} onChange={(e) => setEvalStrengths(e.target.value)} rows={2} placeholder="Pontos fortes observados..." className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                    <textarea value={evalImprovements} onChange={(e) => setEvalImprovements(e.target.value)} rows={2} placeholder="Pontos a desenvolver..." className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                  </div>
                  <div className="flex justify-end">
                    <button type="submit" className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">
                      Enviar Avaliação 360°
                    </button>
                  </div>
                </>
              )}
            </form>
          )}
        </div>
      )}

      {/* SUBTAB 3: Matrizes de Competências */}
      {subTab === 'matriz' && (
        <div className="space-y-4">
          {isManager && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input value={compName} onChange={(e) => setCompName(e.target.value)} placeholder="Nome da competência" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <select value={compCategory} onChange={(e) => setCompCategory(e.target.value as CompetencyCategory)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="comportamental">Comportamental</option>
                <option value="tecnica">Técnica</option>
                <option value="lideranca">Liderança</option>
              </select>
              <input value={compDept} onChange={(e) => setCompDept(e.target.value)} placeholder="Depto (opcional, ex.: Comercial)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input value={compDesc} onChange={(e) => setCompDesc(e.target.value)} placeholder="Descrição breve" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <button
                onClick={() => {
                  if (!compName.trim()) return;
                  onSaveCompetency({
                    name: compName.trim(),
                    category: compCategory,
                    department: compDept.trim() || undefined,
                    description: compDesc.trim() || undefined,
                    active: true,
                  });
                  setCompName('');
                  setCompDept('');
                  setCompDesc('');
                  toast.success('Competência adicionada!');
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
              >
                Adicionar
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(['comportamental', 'tecnica', 'lideranca'] as CompetencyCategory[]).map((cat) => {
              const items = competencies.filter((c) => c.category === cat);
              return (
                <div key={cat} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    {cat === 'comportamental' ? 'Comportamentais' : cat === 'tecnica' ? 'Técnicas por Setor' : 'Liderança / Gestores'} ({items.length})
                  </h4>
                  <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
                    {items.map((c) => (
                      <div key={c.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-start justify-between gap-2 text-xs">
                        <div>
                          <p className="font-bold text-slate-800">{c.name}</p>
                          {c.department && <p className="text-[10px] text-indigo-600 font-semibold">{c.department}</p>}
                          {c.description && <p className="text-[10px] text-slate-500">{c.description}</p>}
                        </div>
                        {isManager && (
                          <button onClick={() => onDeleteCompetency(c.id)} className="text-slate-400 hover:text-rose-600 p-1">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
