import React, { useState, useMemo, type ComponentType } from 'react';
import { useSchoolStore } from '../../services/store';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Wallet,
  PieChart,
  FileText,
  ArrowLeftRight,
  LayoutDashboard,
  Layers,
  Scale,
  Target,
  DollarSign,
  Activity,
  Clock,
  Sparkles,
} from 'lucide-react';
import { CashFlowTab } from './CashFlowTab';
import { BalancoPatrimonialTab } from './BalancoPatrimonialTab';
import { DRETab } from './DRETab';
import { ManagementDRE } from './ManagementDRE';
import { DailySalesGoalsView } from './DailySalesGoalsView';
import { PeriodFilter, getDateRange, type PeriodoPreset } from './PeriodFilter';
import { PieChart as RechartsPie, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';

import { CaixaVendasView } from './CaixaVendasView';

interface Props {
  externalDates?: { inicio: string; fim: string };
  onBackToDashboard?: () => void;
}

type Tab = 'caixa_vendas' | 'resumo' | 'fluxo_caixa' | 'metas' | 'dre' | 'dre_gerencial' | 'balanco';

export function FinanceiroPage({ externalDates, onBackToDashboard }: Props) {
  const store = useSchoolStore();
  const [tab, setTab] = useState<Tab>('caixa_vendas');

  const [periodo, setPeriodo] = useState<PeriodoPreset>('mes_atual');
  const [customInicio, setCustomInicio] = useState('');
  const [customFim, setCustomFim] = useState('');

  const dateRange = useMemo(() => {
    if (externalDates) return externalDates;
    return getDateRange(periodo, customInicio, customFim);
  }, [externalDates, periodo, customInicio, customFim]);

  const { inicio, fim } = dateRange;

  // Indicadores Financeiros de Produtividade Operacional
  const produtividadeMetrics = useMemo(() => {
    // 1. Boletos quitados no período
    const boletosNoPeriodo = (store.billets || []).filter((b) => {
      const d = b.paymentDate || b.dueDate || '';
      return b.status === 'Pago' && d >= inicio && d <= fim;
    });

    const totalFaturadoBoletos = boletosNoPeriodo.reduce(
      (s, b) => s + (b.paidAmount || b.amount),
      0
    );

    // 2. Outras receitas registradas nas transações no período
    const receitasTransacoesNoPeriodo = (store.transactions || []).filter((t) => {
      const d = t.date || '';
      return t.type === 'receita' && t.category !== 'Mensalidades' && d >= inicio && d <= fim;
    });

    const totalOutrasReceitas = receitasTransacoesNoPeriodo.reduce(
      (s, t) => s + (t.amount || 0),
      0
    );

    const totalFaturado = totalFaturadoBoletos + totalOutrasReceitas;

    // 3. Material Didático & Apostilas (Peças/Insumos)
    const totalPecas = (store.transactions || [])
      .filter((t) => t.date >= inicio && t.date <= fim && t.category === 'Material Didático')
      .reduce((s, t) => s + t.amount, 0);

    // 4. Cursos & Serviços de Ensino (Mão de Obra)
    const totalMaoDeObra = Math.max(0, totalFaturado - totalPecas);

    const qtdVendas = boletosNoPeriodo.length + receitasTransacoesNoPeriodo.length;
    const ticketMedioOS = qtdVendas > 0 ? totalFaturado / qtdVendas : 0;
    const valorMedioMaoDeObraOS = qtdVendas > 0 ? totalMaoDeObra / qtdVendas : 0;

    const datasComMovimento = new Set([
      ...boletosNoPeriodo.map((b) => b.paymentDate || b.dueDate),
      ...receitasTransacoesNoPeriodo.map((t) => t.date),
    ]);
    const diasComVenda = datasComMovimento.size;

    const mediaDiariaFaturamento = diasComVenda > 0 ? totalFaturado / diasComVenda : 0;

    // 5. Despesas no período
    const despesasNoPeriodo = (store.transactions || []).filter((d) => {
      const dt = d.date || '';
      return d.type === 'despesa' && dt >= inicio && dt <= fim;
    });

    const totalDespesas = despesasNoPeriodo.reduce((s, d) => s + (d.amount || 0), 0);
    const resultadoOperacional = totalFaturado - totalDespesas;
    const margemOperacional = totalFaturado > 0 ? (resultadoOperacional / totalFaturado) * 100 : 0;

    return {
      totalFaturado,
      totalMaoDeObra,
      totalPecas,
      qtdVendas,
      ticketMedioOS,
      valorMedioMaoDeObraOS,
      diasComVenda,
      mediaDiariaFaturamento,
      totalDespesas,
      resultadoOperacional,
      margemOperacional,
      pctMaoDeObra: totalFaturado > 0 ? (totalMaoDeObra / totalFaturado) * 100 : 0,
      pctPecas: totalFaturado > 0 ? (totalPecas / totalFaturado) * 100 : 0,
    };
  }, [store.billets, store.transactions, inicio, fim]);

  const mixProdutividade = [
    { name: 'Cursos & Serviços de Ensino', value: produtividadeMetrics.totalMaoDeObra, color: '#f97316' },
    { name: 'Material Didático & Apostilas', value: produtividadeMetrics.totalPecas, color: '#3b82f6' },
  ].filter((item) => item.value > 0);

  const tabs: { key: Tab; label: string; icon: ComponentType<{ className?: string }> }[] = [
    { key: 'caixa_vendas', label: 'Caixa & Vendas (PDV)', icon: DollarSign },
    { key: 'resumo', label: 'Resumo de Produtividade', icon: PieChart },
    { key: 'fluxo_caixa', label: 'FDC - Fluxo de Caixa', icon: ArrowLeftRight },
    { key: 'metas', label: 'Metas', icon: Target },
    { key: 'dre', label: 'DRE Contábil', icon: FileText },
    { key: 'dre_gerencial', label: 'DRE Gerencial', icon: Layers },
    { key: 'balanco', label: 'Balanço Patrimonial', icon: Scale },
  ];

  return (
    <div className="space-y-6">
      {/* Header e Filtro */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-2xl text-indigo-600 shadow-xs">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              Gestão Financeira & Operacional
            </h1>
            {onBackToDashboard && (
              <button
                onClick={onBackToDashboard}
                className="text-[10px] font-black text-indigo-600 hover:underline uppercase flex items-center gap-1 mt-0.5"
              >
                <LayoutDashboard className="w-3 h-3" /> Voltar ao Dashboard Geral
              </button>
            )}
          </div>
        </div>

        {!externalDates && (
          <PeriodFilter
            periodo={periodo}
            setPeriodo={setPeriodo}
            dataInicio={inicio}
            dataFim={fim}
            setDataInicio={setCustomInicio}
            setDataFim={setCustomFim}
          />
        )}
      </div>

      {/* Navegação por Abas */}
      <div className="flex gap-1.5 bg-slate-100 rounded-2xl p-1.5 overflow-x-auto border border-slate-200">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
              tab === t.key
                ? 'bg-white text-indigo-600 shadow-xs font-black'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <t.icon className="w-4 h-4" />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* ABA: RESUMO DE PRODUTIVIDADE */}
      {tab === 'resumo' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="bg-gradient-to-r from-indigo-50 via-white to-white border border-indigo-100 rounded-3xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-indigo-100 text-indigo-600 rounded-2xl shrink-0">
                <Activity className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Indicadores de Produtividade Financeira
                </h2>
                <p className="text-xs text-slate-500">
                  Métricas de desempenho de cursos, turmas e captação da instituição
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 bg-slate-50 px-4 py-2 rounded-2xl border border-slate-200 text-xs font-mono font-bold">
              <span className="text-slate-500">Margem Operacional:</span>
              <span
                className={
                  produtividadeMetrics.margemOperacional >= 0
                    ? 'text-emerald-600 font-extrabold text-sm'
                    : 'text-rose-600 font-extrabold text-sm'
                }
              >
                {produtividadeMetrics.margemOperacional.toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                Receita Bruta Total
              </span>
              <p className="text-2xl font-black font-mono text-emerald-600 tabular-nums">
                R$ {produtividadeMetrics.totalFaturado.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <span className="text-[11px] text-slate-400">
                {produtividadeMetrics.qtdVendas} liquidações de mensalidades
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                Ticket Médio por Matrícula
              </span>
              <p className="text-2xl font-black font-mono text-blue-600 tabular-nums">
                R$ {produtividadeMetrics.ticketMedioOS.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <span className="text-[11px] text-slate-400">
                Valor médio por mensalidade quitada
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                Serviços de Ensino
              </span>
              <p className="text-2xl font-black font-mono text-orange-600 tabular-nums">
                R$ {produtividadeMetrics.valorMedioMaoDeObraOS.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <span className="text-[11px] text-slate-400">
                {produtividadeMetrics.pctMaoDeObra.toFixed(1)}% do faturamento
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                Produtividade Diária
              </span>
              <p className="text-2xl font-black font-mono text-purple-600 tabular-nums">
                R$ {produtividadeMetrics.mediaDiariaFaturamento.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <span className="text-[11px] text-slate-400">
                Média em {produtividadeMetrics.diasComVenda} dias com recebimento
              </span>
            </div>
          </div>

          {/* Productivity Mix Section */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
              <h3 className="font-bold text-sm text-slate-900">
                Composição do Faturamento Escolar (Mix Operacional)
              </h3>
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-700">Cursos Regulares, Idiomas & Mensalidades</span>
                    <span className="text-orange-600 font-mono">
                      R$ {produtividadeMetrics.totalMaoDeObra.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}{' '}
                      ({produtividadeMetrics.pctMaoDeObra.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                    <div
                      className="bg-orange-500 h-2.5 rounded-full"
                      style={{ width: `${produtividadeMetrics.pctMaoDeObra}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-700">Material Didático, Livros & Apostilas</span>
                    <span className="text-blue-600 font-mono">
                      R$ {produtividadeMetrics.totalPecas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}{' '}
                      ({produtividadeMetrics.pctPecas.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                    <div
                      className="bg-blue-600 h-2.5 rounded-full"
                      style={{ width: `${produtividadeMetrics.pctPecas}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                  Distribuição Gráfica
                </span>
                <h4 className="text-sm font-bold text-slate-900">Mix de Receita</h4>
              </div>

              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsPie>
                    <Pie
                      data={mixProdutividade}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={65}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {mixProdutividade.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any) =>
                        `R$ ${Number(val).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                      }
                    />
                  </RechartsPie>
                </ResponsiveContainer>
              </div>

              <div className="flex justify-center gap-4 text-[11px] text-slate-600 font-medium">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                  <span>Ensino</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                  <span>Material</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-ABAS MANTIDAS */}
      {tab === 'caixa_vendas' && <CaixaVendasView />}
      {tab === 'fluxo_caixa' && <CashFlowTab periodoInicio={inicio} periodoFim={fim} />}
      {tab === 'metas' && <DailySalesGoalsView />}
      {tab === 'dre' && <DRETab />}
      {tab === 'dre_gerencial' && <ManagementDRE />}
      {tab === 'balanco' && <BalancoPatrimonialTab />}
    </div>
  );
}

export default FinanceiroPage;
