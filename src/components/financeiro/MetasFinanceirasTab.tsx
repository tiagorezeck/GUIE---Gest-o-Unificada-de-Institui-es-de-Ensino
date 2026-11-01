import React, { useState } from 'react';
import { MetaFinanceira, Transaction } from '../../types';
import { Target, TrendingUp, TrendingDown, Plus, Edit2, CheckCircle2, DollarSign, Percent } from 'lucide-react';

interface Props {
  metas: MetaFinanceira[];
  transactions: Transaction[];
  onSaveMeta: (meta: MetaFinanceira) => void;
}

export const MetasFinanceirasTab: React.FC<Props> = ({ metas, transactions, onSaveMeta }) => {
  const [selectedPeriod, setSelectedPeriod] = useState<string>('2026-10');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMeta, setEditingMeta] = useState<MetaFinanceira | null>(null);

  // Form states
  const [periodo, setPeriodo] = useState('2026-10');
  const [receitaAlvo, setReceitaAlvo] = useState(85000);
  const [despesaTeto, setDespesaTeto] = useState(52000);
  const [lucroAlvo, setLucroAlvo] = useState(33000);
  const [margemEbitdaAlvo, setMargemEbitdaAlvo] = useState(38.8);
  const [notas, setNotas] = useState('');

  // Calculate actuals for selected period
  const txInPeriod = transactions.filter((t) => t.date.startsWith(selectedPeriod));
  const receitaRealizada = txInPeriod
    .filter((t) => t.type === 'receita')
    .reduce((sum, t) => sum + t.amount, 0);
  const despesaRealizada = txInPeriod
    .filter((t) => t.type === 'despesa')
    .reduce((sum, t) => sum + t.amount, 0);
  const lucroRealizado = receitaRealizada - despesaRealizada;
  const margemEbitdaRealizada = receitaRealizada > 0 ? (lucroRealizado / receitaRealizada) * 100 : 0;

  const currentMeta = metas.find((m) => m.periodo === selectedPeriod) || {
    id: `meta-${selectedPeriod}`,
    periodo: selectedPeriod,
    receitaAlvo: 85000,
    despesaTeto: 52000,
    lucroAlvo: 33000,
    margemEbitdaAlvo: 38.8,
  };

  const pctReceita = currentMeta.receitaAlvo > 0 ? Math.min(150, (receitaRealizada / currentMeta.receitaAlvo) * 100) : 0;
  const pctDespesa = currentMeta.despesaTeto > 0 ? Math.min(150, (despesaRealizada / currentMeta.despesaTeto) * 100) : 0;
  const pctLucro = currentMeta.lucroAlvo > 0 ? Math.min(150, (lucroRealizado / currentMeta.lucroAlvo) * 100) : 0;

  const handleOpenEdit = (meta: MetaFinanceira) => {
    setEditingMeta(meta);
    setPeriodo(meta.periodo);
    setReceitaAlvo(meta.receitaAlvo);
    setDespesaTeto(meta.despesaTeto);
    setLucroAlvo(meta.lucroAlvo);
    setMargemEbitdaAlvo(meta.margemEbitdaAlvo);
    setNotas(meta.notas || '');
    setIsModalOpen(true);
  };

  const handleOpenNew = () => {
    setEditingMeta(null);
    setPeriodo(new Date().toISOString().slice(0, 7));
    setReceitaAlvo(90000);
    setDespesaTeto(54000);
    setLucroAlvo(36000);
    setMargemEbitdaAlvo(40.0);
    setNotas('');
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveMeta({
      id: editingMeta ? editingMeta.id : `meta-${periodo}`,
      periodo,
      receitaAlvo: Number(receitaAlvo),
      despesaTeto: Number(despesaTeto),
      lucroAlvo: Number(lucroAlvo),
      margemEbitdaAlvo: Number(margemEbitdaAlvo),
      notas: notas.trim() || undefined,
    });
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Controls */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Target className="text-indigo-600" size={20} />
            <h3 className="text-base font-bold text-slate-900">Metas Financeiras & EBITDA Orçado</h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Planejamento orçamentário mensal, teto de gastos operacionais e margem de contribuição
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-700">Mês Referência:</label>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="text-xs rounded-xl border border-slate-300 px-3 py-2 bg-white font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {metas.map((m) => (
                <option key={m.id} value={m.periodo}>
                  {m.periodo}
                </option>
              ))}
              {!metas.some((m) => m.periodo === '2026-10') && <option value="2026-10">2026-10</option>}
              {!metas.some((m) => m.periodo === '2026-11') && <option value="2026-11">2026-11</option>}
            </select>
          </div>

          <button
            onClick={() => handleOpenEdit(currentMeta)}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition flex items-center gap-1.5"
          >
            <Edit2 size={13} />
            Editar Meta
          </button>

          <button
            onClick={handleOpenNew}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition flex items-center gap-1.5 shadow-xs"
          >
            <Plus size={14} />
            Nova Meta
          </button>
        </div>
      </div>

      {/* Target Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Receita Alvo */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold uppercase tracking-wider">Receita Operacional</span>
            <span className="font-mono text-emerald-600 font-bold">{pctReceita.toFixed(1)}%</span>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums">
              R$ {receitaRealizada.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
            <span className="text-xs text-slate-500">
              Meta: R$ {currentMeta.receitaAlvo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
            <div
              className={`h-2 rounded-full ${pctReceita >= 100 ? 'bg-emerald-500' : 'bg-indigo-600'}`}
              style={{ width: `${Math.min(100, pctReceita)}%` }}
            />
          </div>
        </div>

        {/* Despesa Teto */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold uppercase tracking-wider">Teto de Gastos</span>
            <span className={`font-mono font-bold ${pctDespesa > 100 ? 'text-rose-600' : 'text-slate-700'}`}>
              {pctDespesa.toFixed(1)}%
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums">
              R$ {despesaRealizada.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
            <span className="text-xs text-slate-500">
              Teto Máx: R$ {currentMeta.despesaTeto.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
            <div
              className={`h-2 rounded-full ${pctDespesa > 100 ? 'bg-rose-500' : 'bg-emerald-500'}`}
              style={{ width: `${Math.min(100, pctDespesa)}%` }}
            />
          </div>
        </div>

        {/* Lucro Alvo */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold uppercase tracking-wider">Superávit / Lucro</span>
            <span className="font-mono text-indigo-600 font-bold">{pctLucro.toFixed(1)}%</span>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums">
              R$ {lucroRealizado.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
            <span className="text-xs text-slate-500">
              Meta: R$ {currentMeta.lucroAlvo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
            <div
              className={`h-2 rounded-full ${lucroRealizado >= currentMeta.lucroAlvo ? 'bg-emerald-500' : 'bg-indigo-600'}`}
              style={{ width: `${Math.min(100, Math.max(0, pctLucro))}%` }}
            />
          </div>
        </div>

        {/* Margem EBITDA */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold uppercase tracking-wider">Margem EBITDA</span>
            <Percent size={14} className="text-indigo-600" />
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums">
              {margemEbitdaRealizada.toFixed(1)}%
            </div>
            <span className="text-xs text-slate-500">
              Alvo: {currentMeta.margemEbitdaAlvo.toFixed(1)}%
            </span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
            <div
              className={`h-2 rounded-full ${
                margemEbitdaRealizada >= currentMeta.margemEbitdaAlvo ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, (margemEbitdaRealizada / currentMeta.margemEbitdaAlvo) * 100))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Modal for target definition */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
              <h3 className="font-bold text-slate-900 text-sm">
                {editingMeta ? `Editar Meta Financeira (${periodo})` : 'Nova Meta Financeira'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mês de Referência (YYYY-MM)</label>
                <input
                  type="month"
                  value={periodo}
                  onChange={(e) => setPeriodo(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-300 px-3 py-2"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Receita Alvo (R$)</label>
                  <input
                    type="number"
                    value={receitaAlvo}
                    onChange={(e) => setReceitaAlvo(Number(e.target.value))}
                    className="w-full text-xs rounded-xl border border-slate-300 px-3 py-2 tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Teto Despesa (R$)</label>
                  <input
                    type="number"
                    value={despesaTeto}
                    onChange={(e) => setDespesaTeto(Number(e.target.value))}
                    className="w-full text-xs rounded-xl border border-slate-300 px-3 py-2 tabular-nums"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Lucro Alvo (R$)</label>
                  <input
                    type="number"
                    value={lucroAlvo}
                    onChange={(e) => setLucroAlvo(Number(e.target.value))}
                    className="w-full text-xs rounded-xl border border-slate-300 px-3 py-2 tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Margem EBITDA Alvo (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={margemEbitdaAlvo}
                    onChange={(e) => setMargemEbitdaAlvo(Number(e.target.value))}
                    className="w-full text-xs rounded-xl border border-slate-300 px-3 py-2 tabular-nums"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Observações Estratégicas</label>
                <textarea
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                  placeholder="Ex: Campanha de rematrículas com bonificação especial..."
                  rows={2}
                  className="w-full text-xs rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs"
                >
                  Salvar Metas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
