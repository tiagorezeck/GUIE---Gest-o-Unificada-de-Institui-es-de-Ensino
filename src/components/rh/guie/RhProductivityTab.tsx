import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  SlidersHorizontal,
  Sparkles,
  CheckCircle2,
  XCircle,
  Edit3,
  Eye,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  Colaborador,
  ProductivityWeights,
  RhColaboradorProductivity,
  RhProactivityBonus,
  RhScoreOverride,
  RhSettings,
} from '../../../types';
import { canManageRh, mapRhDepartment } from '../../../utils/rhEngine';
import { RhAvatar } from './RhAvatar';

interface RhProductivityTabProps {
  period: string;
  departmentFilter: string;
  colaboradores: Colaborador[];
  productivityMap: Map<string, RhColaboradorProductivity>;
  settings: RhSettings;
  proactivityBonuses: RhProactivityBonus[];
  overrides: RhScoreOverride[];
  currentUserName: string;
  currentUserRole: string;
  onUpdateSettings: (updates: Partial<RhSettings>) => void;
  onAddProactivity: (data: Omit<RhProactivityBonus, 'id' | 'createdAt'>) => void;
  onReviewProactivity: (id: string, status: 'aprovado' | 'recusado', notes?: string) => void;
  onAddOverride: (data: Omit<RhScoreOverride, 'id' | 'createdAt' | 'actorId' | 'actorName'>) => void;
  onOpenDossier: (colab: Colaborador) => void;
}

export const RhProductivityTab: React.FC<RhProductivityTabProps> = ({
  period,
  departmentFilter,
  colaboradores,
  productivityMap,
  settings,
  proactivityBonuses,
  overrides,
  currentUserName,
  currentUserRole,
  onUpdateSettings,
  onAddProactivity,
  onReviewProactivity,
  onAddOverride,
  onOpenDossier,
}) => {
  const isManager = canManageRh(currentUserRole);
  const [showWeights, setShowWeights] = useState(false);
  const [weightsDraft, setWeightsDraft] = useState<ProductivityWeights>({ ...settings.defaultWeights });
  const [expandedColabId, setExpandedColabId] = useState<string | null>(null);

  // Proactivity form
  const [showProactForm, setShowProactForm] = useState(false);
  const [proColabId, setProColabId] = useState('');
  const [proTitle, setProTitle] = useState('');
  const [proDesc, setProDesc] = useState('');
  const [proPts, setProPts] = useState('8');

  // Override form
  const [overrideTarget, setOverrideTarget] = useState<{ colab: Colaborador; current: number } | null>(null);
  const [overrideVal, setOverrideVal] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const rows = useMemo(() => {
    return colaboradores
      .filter((c) => c.status !== 'Desligado')
      .filter((c) => departmentFilter === 'todos' || mapRhDepartment(c.department) === departmentFilter)
      .map((c) => ({ colab: c, prod: productivityMap.get(c.id)! }))
      .filter((r) => Boolean(r.prod))
      .sort((a, b) => b.prod.overallScore10 - a.prod.overallScore10);
  }, [colaboradores, departmentFilter, productivityMap]);

  const periodBonuses = useMemo(
    () => proactivityBonuses.filter((b) => b.period === period),
    [proactivityBonuses, period]
  );

  const weightsSum =
    weightsDraft.tarefas +
    weightsDraft.metas +
    weightsDraft.pontualidade +
    weightsDraft.proatividade +
    weightsDraft.qualidadePrazos;

  const handleSaveWeights = () => {
    if (weightsSum !== 100) {
      toast.error(`Os pesos precisam somar 100% (atual: ${weightsSum}%).`);
      return;
    }
    onUpdateSettings({ defaultWeights: { ...weightsDraft } });
    setShowWeights(false);
    toast.success('Pesos do Índice de Produtividade GUIE atualizados!');
  };

  const handleCreateProactivity = (e: React.FormEvent) => {
    e.preventDefault();
    const colab = colaboradores.find((c) => c.id === proColabId);
    if (!colab || !proTitle.trim()) {
      toast.error('Selecione o colaborador e descreva a entrega.');
      return;
    }
    onAddProactivity({
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      title: proTitle.trim(),
      description: proDesc.trim(),
      period,
      points: Math.min(10, Math.max(0, Number(proPts || 5))),
      status: isManager ? 'aprovado' : 'pendente',
      ...(isManager ? { reviewedBy: currentUserName, reviewedAt: new Date().toISOString() } : {}),
    });
    setShowProactForm(false);
    setProColabId('');
    setProTitle('');
    setProDesc('');
    toast.success(isManager ? 'Iniciativa aprovada e computada!' : 'Enviada para aprovação do gestor.');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">Índice de Produtividade GUIE (0 a 10)</h3>
          <p className="text-xs text-slate-500">
            Cálculo transparente com dados reais de Tasks, Metas Comerciais e Ponto. Dimensões sem dados aplicáveis redistribuem peso automaticamente (ninguém é penalizado).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowProactForm((v) => !v)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4 text-indigo-600" /> Registrar Proatividade
          </button>
          {isManager && (
            <button
              onClick={() => {
                setWeightsDraft({ ...settings.defaultWeights });
                setShowWeights((v) => !v);
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <SlidersHorizontal className="w-4 h-4" /> Configurar Pesos
            </button>
          )}
        </div>
      </div>

      {/* Configurable Weights */}
      {showWeights && isManager && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold text-slate-900">Pesos das 5 Dimensões (soma = 100%)</h4>
            <span className={`text-xs font-black tabular-nums ${weightsSum === 100 ? 'text-emerald-700' : 'text-rose-700'}`}>
              Total: {weightsSum}%
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {([
              ['tarefas', 'Execução de Tarefas'],
              ['metas', 'Metas e Resultados'],
              ['pontualidade', 'Pontualidade'],
              ['proatividade', 'Proatividade'],
              ['qualidadePrazos', 'Qualidade e Prazos'],
            ] as Array<[keyof ProductivityWeights, string]>).map(([k, lbl]) => (
              <div key={k}>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">{lbl} (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={weightsDraft[k]}
                  onChange={(e) => setWeightsDraft((prev) => ({ ...prev, [k]: Number(e.target.value || 0) }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs tabular-nums"
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowWeights(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
            <button onClick={handleSaveWeights} className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">Salvar Pesos</button>
          </div>
        </div>
      )}

      {/* Proactivity Submission */}
      {showProactForm && (
        <form onSubmit={handleCreateProactivity} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <h4 className="text-xs font-extrabold text-slate-900">Bonificação por Iniciativa Própria (Proatividade)</h4>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={proColabId} onChange={(e) => setProColabId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="">Selecione o colaborador...</option>
              {colaboradores.filter((c) => c.status !== 'Desligado').map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input value={proTitle} onChange={(e) => setProTitle(e.target.value)} placeholder="Entrega / melhoria realizada" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="number" min={0} max={10} step="0.5" value={proPts} onChange={(e) => setProPts(e.target.value)} placeholder="Nota (0–10)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
          </div>
          <textarea value={proDesc} onChange={(e) => setProDesc(e.target.value)} rows={2} placeholder="Descreva o impacto real gerado e por que não foi tarefa delegada..." className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowProactForm(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">Registrar</button>
          </div>
        </form>
      )}

      {/* Pending / Recent Proactivity Approvals */}
      {periodBonuses.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
          <h4 className="text-xs font-extrabold text-slate-900">Entregas de Proatividade ({period})</h4>
          {periodBonuses.map((b) => (
            <div key={b.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
              <div>
                <strong className="text-slate-900">{b.colaboradorNome}</strong> — {b.title}{' '}
                <span className="font-bold text-indigo-700 tabular-nums">({b.points}/10)</span>
                {b.description && <p className="text-[11px] text-slate-500 mt-0.5">{b.description}</p>}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {b.status === 'pendente' && isManager ? (
                  <>
                    <button onClick={() => onReviewProactivity(b.id, 'aprovado')} className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Aprovar</button>
                    <button onClick={() => onReviewProactivity(b.id, 'recusado')} className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold flex items-center gap-1"><XCircle className="w-3 h-3" /> Recusar</button>
                  </>
                ) : (
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${b.status === 'aprovado' ? 'bg-emerald-50 text-emerald-700' : b.status === 'recusado' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>
                    {b.status}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Main Ranking Table with Expandable Transparency Breakdown */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-indigo-600" />
          <h4 className="text-xs font-extrabold text-slate-900">Ranking & Memória de Cálculo ({period})</h4>
        </div>
        {rows.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-400">Nenhum colaborador encontrado neste filtro.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {rows.map(({ colab, prod }, idx) => {
              const expanded = expandedColabId === colab.id;
              return (
                <div key={colab.id} className="p-4 hover:bg-slate-50/50 transition">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 text-center text-xs font-black text-slate-400 tabular-nums">#{idx + 1}</span>
                      <RhAvatar name={colab.name} avatar={colab.avatar} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-slate-900 truncate">{colab.name}</p>
                        <p className="text-[11px] text-slate-500 truncate">{colab.jobTitle} · {mapRhDepartment(colab.department)}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                      <div><span className="text-slate-400 block text-[10px]">Tarefas</span><strong>{prod.tasksCompleted} concl. / {prod.tasksOverdue} atr.</strong></div>
                      <div><span className="text-slate-400 block text-[10px]">Ponto</span><strong>{prod.lateCount} atr. / {prod.unjustifiedAbsences} faltas</strong></div>
                      <div><span className="text-slate-400 block text-[10px]">Metas</span><strong>{prod.salesGoalPercent !== null ? `${prod.salesGoalPercent}%` : '—'}</strong></div>
                      <div className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-100 text-center min-w-[74px]">
                        <span className="block text-[9px] font-bold text-indigo-500 uppercase">Índice</span>
                        <span className="text-base font-black text-indigo-700">{prod.overallScore10}/10</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setExpandedColabId(expanded ? null : colab.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700"
                        >
                          {expanded ? 'Ocultar' : 'Detalhar'}
                        </button>
                        {isManager && (
                          <button
                            onClick={() => {
                              setOverrideTarget({ colab, current: prod.overallScore10 });
                              setOverrideVal(String(prod.overallScore10));
                              setOverrideReason('');
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                            title="Revisar nota com justificativa"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => onOpenDossier(colab)}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                          title="Abrir Ficha Individual"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {expanded && (
                    <div className="mt-4 pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      {prod.dimensions.map((d) => (
                        <div key={d.key} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="font-bold text-slate-700">{d.label}</span>
                            <span className="font-black tabular-nums text-indigo-700">{d.score10 !== null ? d.score10 : 'N/A'}</span>
                          </div>
                          <p className="text-[10px] text-slate-500">Peso base {d.weight}% · efetivo {d.effectiveWeight}%</p>
                          <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${d.score10 !== null ? d.score10 * 10 : 0}%` }} />
                          </div>
                          <p className="text-[10px] text-slate-500">{d.details}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Revision History */}
      {overrides.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
          <h4 className="text-xs font-extrabold text-slate-900">Histórico de Revisões e Justificativas</h4>
          {overrides.slice(0, 10).map((ov) => (
            <div key={ov.id} className="text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-1.5 border-b border-slate-100 last:border-0">
              <span>
                <strong>{colaboradores.find((c) => c.id === ov.colaboradorId)?.name || ov.colaboradorId}</strong> ({ov.period}): {ov.previousValue} → <strong>{ov.adjustedValue}</strong> — {ov.reason}
              </span>
              <span className="text-[11px] text-slate-400">por {ov.actorName}</span>
            </div>
          ))}
        </div>
      )}

      {/* Override Modal */}
      {overrideTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 space-y-3">
            <h4 className="text-sm font-extrabold text-slate-900">Revisão Justificada — {overrideTarget.colab.name}</h4>
            <p className="text-xs text-slate-500">Nota calculada atual: <strong>{overrideTarget.current}/10</strong>. Toda alteração fica registrada no histórico.</p>
            <input type="number" min={0} max={10} step="0.1" value={overrideVal} onChange={(e) => setOverrideVal(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs tabular-nums" />
            <textarea value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} rows={3} placeholder="Motivo técnico da revisão..." className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setOverrideTarget(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
              <button
                onClick={() => {
                  if (!overrideReason.trim()) {
                    toast.error('Informe a justificativa da revisão.');
                    return;
                  }
                  onAddOverride({
                    colaboradorId: overrideTarget.colab.id,
                    period,
                    dimension: 'geral',
                    previousValue: overrideTarget.current,
                    adjustedValue: Math.min(10, Math.max(0, Number(overrideVal || 0))),
                    reason: overrideReason.trim(),
                  });
                  setOverrideTarget(null);
                  toast.success('Revisão salva no histórico!');
                }}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold"
              >
                Salvar Revisão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
