import React, { useState, useEffect } from 'react';
import {
  AssessmentDefinition,
  ClassItem,
  GradingConfig,
  SchoolInfo,
} from '../../types';
import {
  DEFAULT_GRADING_CONFIG,
  getAssessmentWeightSharePct,
  resolveEffectiveGradingConfig,
  sanitizeGradingConfig,
} from '../../utils/gradingConfig';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Building2,
  Check,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

interface GradingConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  schoolInfo?: SchoolInfo;
  classItem?: ClassItem;
  onSaveSchoolConfig?: (config: GradingConfig) => void;
  onSaveClassConfig?: (classId: string, config: GradingConfig | undefined) => void;
}

const QUICK_PRESETS: Array<{ label: string; config: GradingConfig }> = [
  {
    label: 'Padrão (P1 40% + P2 40% + Ativ 20%)',
    config: DEFAULT_GRADING_CONFIG,
  },
  {
    label: 'AV1 + AV2 + PPI + Trabalho (4 notas)',
    config: {
      passingAverage: 7.0,
      recoveryAverage: 5.0,
      calculationMode: 'ponderada',
      assessments: [
        { id: 'av-1', name: 'AV1', shortName: 'AV1', weight: 30, maxScore: 10 },
        { id: 'av-2', name: 'AV2', shortName: 'AV2', weight: 30, maxScore: 10 },
        { id: 'av-ppi', name: 'PPI', shortName: 'PPI', weight: 20, maxScore: 10 },
        { id: 'av-trab', name: 'Trabalho', shortName: 'Trab', weight: 20, maxScore: 10 },
      ],
    },
  },
  {
    label: '2 Avaliações (Prova + Trabalho)',
    config: {
      passingAverage: 6.0,
      recoveryAverage: 4.0,
      calculationMode: 'simples',
      assessments: [
        { id: 'av-prova', name: 'Prova', shortName: 'Prova', weight: 50, maxScore: 10 },
        { id: 'av-trab', name: 'Trabalho', shortName: 'Trab', weight: 50, maxScore: 10 },
      ],
    },
  },
];

export const GradingConfigModal: React.FC<GradingConfigModalProps> = ({
  isOpen,
  onClose,
  schoolInfo,
  classItem,
  onSaveSchoolConfig,
  onSaveClassConfig,
}) => {
  const effective = resolveEffectiveGradingConfig(schoolInfo, classItem);
  const [draft, setDraft] = useState<GradingConfig>(effective.config);
  const [targetScope, setTargetScope] = useState<'turma' | 'escola'>(
    classItem ? (effective.source === 'turma' ? 'turma' : 'escola') : 'escola'
  );

  useEffect(() => {
    if (!isOpen) return;
    const resolved = resolveEffectiveGradingConfig(schoolInfo, classItem);
    setDraft(resolved.config);
    setTargetScope(classItem ? (resolved.source === 'turma' ? 'turma' : 'escola') : 'escola');
  }, [isOpen, schoolInfo, classItem]);

  if (!isOpen) return null;

  const totalWeight = draft.assessments.reduce(
    (acc, a) => acc + (Number(a.weight) > 0 ? Number(a.weight) : 0),
    0
  );

  const handleUpdateAssessment = (
    id: string,
    updates: Partial<AssessmentDefinition>
  ) => {
    setDraft((prev) => ({
      ...prev,
      assessments: prev.assessments.map((a) =>
        a.id === id ? { ...a, ...updates } : a
      ),
    }));
  };

  const handleAddAssessment = () => {
    const nextIdx = draft.assessments.length + 1;
    const newId = `av-${Date.now()}-${nextIdx}`;
    setDraft((prev) => ({
      ...prev,
      assessments: [
        ...prev.assessments,
        {
          id: newId,
          name: `Avaliação ${nextIdx}`,
          shortName: `AV${nextIdx}`,
          weight: prev.calculationMode === 'simples' ? 1 : 20,
          maxScore: 10,
        },
      ],
    }));
  };

  const handleRemoveAssessment = (id: string) => {
    if (draft.assessments.length <= 1) {
      toast.error('É necessário manter pelo menos 1 avaliação configurada.');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      assessments: prev.assessments.filter((a) => a.id !== id),
    }));
  };

  const handleMoveAssessment = (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= draft.assessments.length) return;
    setDraft((prev) => {
      const next = [...prev.assessments];
      const [removed] = next.splice(index, 1);
      next.splice(nextIdx, 0, removed);
      return { ...prev, assessments: next };
    });
  };

  const handleApplyPreset = (preset: GradingConfig) => {
    setDraft(
      sanitizeGradingConfig({
        ...preset,
        assessments: preset.assessments.map((a) => ({ ...a })),
      })
    );
  };

  const handleResetClassToSchool = () => {
    if (!classItem || !onSaveClassConfig) return;
    onSaveClassConfig(classItem.id, undefined);
    toast.success(`Turma "${classItem.name}" voltou a seguir o Padrão Geral da Escola.`);
    onClose();
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeGradingConfig(draft);

    if (cleaned.assessments.some((a) => !a.name.trim())) {
      toast.error('Preencha o nome de todas as avaliações.');
      return;
    }

    if (classItem && targetScope === 'turma' && onSaveClassConfig) {
      onSaveClassConfig(classItem.id, cleaned);
      toast.success(
        `Critérios salvos exclusivamente para a turma "${classItem.name}" (${cleaned.assessments.length} avaliações • Média ${cleaned.passingAverage.toFixed(1)}).`
      );
      onClose();
      return;
    }

    if (onSaveSchoolConfig) {
      onSaveSchoolConfig(cleaned);
      // If editing from a class that previously had a custom rule, also clear custom override when user explicitly chooses "Padrão Geral da Escola"
      if (classItem && classItem.gradingConfig && onSaveClassConfig) {
        onSaveClassConfig(classItem.id, undefined);
      }
      toast.success(
        `Padrão Geral da Escola atualizado (${cleaned.assessments.length} avaliações • Média Aprovação ${cleaned.passingAverage.toFixed(1)}).`
      );
      onClose();
      return;
    }

    if (classItem && onSaveClassConfig) {
      onSaveClassConfig(classItem.id, cleaned);
      toast.success('Critérios de avaliação da turma atualizados!');
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/20 border border-indigo-400/30">
              <Sliders className="w-5 h-5 text-indigo-300" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base">
                Configurar Médias, Pesos e Avaliações
              </h3>
              <p className="text-[11px] text-slate-300">
                Defina a média de aprovação, renomeie avaliações (AV, PPI, Trabalho...) e adicione ou remova quantas avaliações precisar.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
            title="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSave} className="p-4 sm:p-6 space-y-5 overflow-y-auto subtle-scrollbar text-xs flex-1">
          {/* Scope Selector when opened from a Class */}
          {classItem && (
            <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-indigo-950 text-xs">
                  Onde deseja aplicar esta configuração?
                </span>
                {effective.source === 'turma' && onSaveClassConfig && (
                  <button
                    type="button"
                    onClick={handleResetClassToSchool}
                    className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 font-semibold flex items-center gap-1 text-[11px]"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Voltar ao Padrão da Escola</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTargetScope('turma')}
                  className={`p-2.5 rounded-xl border text-left flex items-start gap-2 transition ${
                    targetScope === 'turma'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Apenas Turma {classItem.name}</p>
                    <p className={`text-[10px] ${targetScope === 'turma' ? 'text-indigo-100' : 'text-slate-500'}`}>
                      Regra personalizada somente para esta turma
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setTargetScope('escola')}
                  className={`p-2.5 rounded-xl border text-left flex items-start gap-2 transition ${
                    targetScope === 'escola'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <Building2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Padrão Geral da Escola</p>
                    <p className={`text-[10px] ${targetScope === 'escola' ? 'text-indigo-100' : 'text-slate-500'}`}>
                      Aplica a todas as turmas sem regra própria
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Thresholds & Calculation Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Média para Aprovação (0–10)
              </label>
              <input
                type="number"
                step="0.1"
                min="1"
                max="10"
                value={draft.passingAverage}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    passingAverage: Number(e.target.value),
                  }))
                }
                className="w-full p-2.5 bg-white border border-slate-300 rounded-xl font-mono font-bold text-emerald-700 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Notas &ge; {Number(draft.passingAverage || 0).toFixed(1)} = Aprovado
              </p>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Mínimo p/ Recuperação (0–10)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max={draft.passingAverage || 10}
                value={draft.recoveryAverage}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    recoveryAverage: Number(e.target.value),
                  }))
                }
                className="w-full p-2.5 bg-white border border-slate-300 rounded-xl font-mono font-bold text-amber-700 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Abaixo de {Number(draft.recoveryAverage || 0).toFixed(1)} = Reprovado
              </p>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Forma de Cálculo da Média
              </label>
              <select
                value={draft.calculationMode}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    calculationMode: e.target.value as 'ponderada' | 'simples',
                  }))
                }
                className="w-full p-2.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="ponderada">Média Ponderada (por Pesos)</option>
                <option value="simples">Média Simples (Pesos Iguais)</option>
              </select>
              <p className="text-[10px] text-slate-500 mt-1">
                {draft.calculationMode === 'simples'
                  ? 'Soma todas e divide pela quantidade'
                  : 'Multiplica cada nota pelo seu peso'}
              </p>
            </div>
          </div>

          {/* Quick Templates */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase">
              Modelos Rápidos:
            </span>
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleApplyPreset(preset.config)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 border border-slate-200 font-semibold text-[11px] transition"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Dynamic Assessments List */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-indigo-600" />
                  Avaliações Configuradas ({draft.assessments.length})
                </h4>
                <p className="text-[11px] text-slate-500">
                  Renomeie como preferir (ex: AV1, AV2, PPI, Trabalho, Seminário) e adicione ou remova avaliações livremente.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddAssessment}
                className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-xs transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar Avaliação</span>
              </button>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto subtle-scrollbar">
                <table className="w-full text-left min-w-[600px]">
                  <thead className="bg-slate-100 text-slate-700 text-[10px] uppercase font-bold">
                    <tr>
                      <th className="p-2.5 w-10 text-center">#</th>
                      <th className="p-2.5">Nome da Avaliação *</th>
                      <th className="p-2.5 w-28">Sigla Curta</th>
                      {draft.calculationMode === 'ponderada' && (
                        <th className="p-2.5 w-32">Peso (% no cálculo)</th>
                      )}
                      <th className="p-2.5 w-24">Nota Máx.</th>
                      <th className="p-2.5 w-28 text-right">Ordem / Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {draft.assessments.map((av, idx) => {
                      const pct = getAssessmentWeightSharePct(av, draft);
                      return (
                        <tr key={av.id} className="hover:bg-slate-50/70">
                          <td className="p-2.5 text-center font-mono font-bold text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="p-2.5">
                            <input
                              type="text"
                              required
                              value={av.name}
                              onChange={(e) =>
                                handleUpdateAssessment(av.id, { name: e.target.value })
                              }
                              placeholder="Ex: AV1, PPI, Trabalho..."
                              className="w-full p-2 border border-slate-300 rounded-lg font-semibold text-slate-900 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              type="text"
                              value={av.shortName || ''}
                              onChange={(e) =>
                                handleUpdateAssessment(av.id, { shortName: e.target.value })
                              }
                              placeholder={av.name.slice(0, 6)}
                              className="w-full p-2 border border-slate-300 rounded-lg font-mono text-slate-700 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                            />
                          </td>
                          {draft.calculationMode === 'ponderada' && (
                            <td className="p-2.5">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  step="1"
                                  min="1"
                                  max="1000"
                                  value={av.weight}
                                  onChange={(e) =>
                                    handleUpdateAssessment(av.id, {
                                      weight: Number(e.target.value) || 1,
                                    })
                                  }
                                  className="w-16 p-2 border border-slate-300 rounded-lg font-mono font-bold text-indigo-700 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                                />
                                <span className="text-[11px] font-mono text-slate-500">
                                  ({pct}%)
                                </span>
                              </div>
                            </td>
                          )}
                          <td className="p-2.5">
                            <input
                              type="number"
                              step="0.5"
                              min="1"
                              max="100"
                              value={av.maxScore}
                              onChange={(e) =>
                                handleUpdateAssessment(av.id, {
                                  maxScore: Number(e.target.value) || 10,
                                })
                              }
                              className="w-20 p-2 border border-slate-300 rounded-lg font-mono font-bold text-slate-800 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                            />
                          </td>
                          <td className="p-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveAssessment(idx, -1)}
                              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded disabled:opacity-30"
                              title="Mover para cima"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === draft.assessments.length - 1}
                              onClick={() => handleMoveAssessment(idx, 1)}
                              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded disabled:opacity-30"
                              title="Mover para baixo"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveAssessment(av.id)}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded ml-0.5"
                              title="Remover avaliação"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Live Summary Banner */}
            <div className="p-3 rounded-xl bg-slate-900 text-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="space-y-0.5">
                <p className="font-bold text-indigo-300">
                  Resumo da Fórmula Ativa:
                </p>
                <p className="font-mono">
                  {draft.assessments
                    .map((a) =>
                      draft.calculationMode === 'simples'
                        ? a.name
                        : `${a.name} (${getAssessmentWeightSharePct(a, draft)}%)`
                    )
                    .join(' + ')}{' '}
                  {draft.calculationMode === 'simples'
                    ? `÷ ${draft.assessments.length}`
                    : `| Soma pesos: ${totalWeight}`}
                </p>
              </div>
              <div className="flex items-center gap-2 font-mono">
                <span className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                  Aprovação &ge; {Number(draft.passingAverage || 0).toFixed(1)}
                </span>
                <span className="px-2 py-1 rounded bg-amber-500/20 text-amber-300 font-bold">
                  Recup. &ge; {Number(draft.recoveryAverage || 0).toFixed(1)}
                </span>
              </div>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition"
            >
              <Check className="w-4 h-4" />
              <span>
                {classItem && targetScope === 'turma'
                  ? `Salvar para Turma ${classItem.name}`
                  : 'Salvar Padrão de Avaliação'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
