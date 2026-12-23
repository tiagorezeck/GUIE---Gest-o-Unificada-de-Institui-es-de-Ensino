import React, { useState, useMemo, type ComponentType } from 'react';
import { useSchoolStore } from '../../services/store';
import {
  BarChart3,
  PieChart,
  FileText,
  ArrowLeftRight,
  LayoutDashboard,
  Layers,
  Scale,
  Target,
  DollarSign,
  Activity,
  Landmark,
  ShieldCheck,
  AlertTriangle,
  TrendingUp,
  Award,
  FolderTree,
} from 'lucide-react';
import { CashFlowTab } from './CashFlowTab';
import { BalancoPatrimonialTab } from './BalancoPatrimonialTab';
import { DRETab } from './DRETab';
import { ManagementDRE } from './ManagementDRE';
import { PlanoContasTab } from './PlanoContasTab';
import { DailySalesGoalsView } from './DailySalesGoalsView';
import { ComercialMarketingBIView } from './ComercialMarketingBIView';
import { AbcCurveView } from './AbcCurveView';
import { PeriodFilter, getDateRange, type PeriodoPreset } from './PeriodFilter';
import {
  PieChart as RechartsPie,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';

import { CaixaVendasView } from './CaixaVendasView';

interface Props {
  externalDates?: { inicio: string; fim: string };
  onBackToDashboard?: () => void;
  embeddedInAdmin?: boolean;
}

type Tab = 'caixa_vendas' | 'resumo' | 'fluxo_caixa' | 'metas' | 'comercial_marketing' | 'curva_abc' | 'dre' | 'balanco';

export function FinanceiroPage({ externalDates, onBackToDashboard, embeddedInAdmin }: Props) {
  const store = useSchoolStore();
  const [tab, setTab] = useState<Tab>('caixa_vendas');
  const [dreSubTab, setDreSubTab] = useState<'contabil' | 'gerencial' | 'plano_contas'>('contabil');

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
      const d = b.paymentDate || b.paidDate || b.dueDate || '';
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

    // 3. Material Didático & Apostilas (somente RECEITAS de venda de material)
    const totalPecas = (store.transactions || [])
      .filter(
        (t) =>
          t.type === 'receita' &&
          t.date >= inicio &&
          t.date <= fim &&
          (t.category === 'Material Didático' || t.category === 'Venda de Material')
      )
      .reduce((s, t) => s + t.amount, 0);

    // 4. Cursos & Serviços de Ensino (Mão de Obra)
    const totalMaoDeObra = Math.max(0, totalFaturado - totalPecas);

    const qtdVendas = boletosNoPeriodo.length + receitasTransacoesNoPeriodo.length;
    const ticketMedioOS = qtdVendas > 0 ? totalFaturado / qtdVendas : 0;
    const valorMedioMaoDeObraOS = qtdVendas > 0 ? totalMaoDeObra / qtdVendas : 0;

    const datasComMovimento = new Set([
      ...boletosNoPeriodo.map((b) => b.paymentDate || b.paidDate || b.dueDate),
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

  const resumoExtra = useMemo(() => {
    const accounts = store.financialAccounts || [];
    const liquidezTotal = accounts
      .filter((a) => a.type !== 'cartao_credito')
      .reduce((s, a) => s + (a.saldo ?? a.initialBalance ?? 0), 0);

    const catMap: Record<string, { categoria: string; valor: number }> = {};
    (store.transactions || [])
      .filter((t) => t.type === 'despesa' && (t.date || '') >= inicio && (t.date || '') <= fim)
      .forEach((t) => {
        const key = t.category || 'Outros';
        if (!catMap[key]) catMap[key] = { categoria: key, valor: 0 };
        catMap[key].valor += t.amount || 0;
      });

    const overdueBillets = (store.billets || []).filter((b) => b.status === 'Vencido');
    const openBillets = (store.billets || []).filter((b) => b.status === 'Aberto');
    const signedContracts = (store.contracts || []).filter((c) => c.status === 'Assinado');
    const pendingContracts = (store.contracts || []).filter((c) => c.status === 'Pendente');

    return {
      accounts,
      liquidezTotal,
      despesasPorCategoria: Object.values(catMap).sort((a, b) => b.valor - a.valor),
      overdueAmount: overdueBillets.reduce((s, b) => s + b.amount, 0),
      overdueCount: overdueBillets.length,
      openAmount: openBillets.reduce((s, b) => s + b.amount, 0),
      openCount: openBillets.length,
      signedContractsCount: signedContracts.length,
      pendingContractsCount: pendingContracts.length,
      receitaVsDespesaChart: [
        { nome: 'Faturamento', valor: produtividadeMetrics.totalFaturado },
        { nome: 'Despesas', valor: produtividadeMetrics.totalDespesas },
        { nome: 'Resultado', valor: Math.max(0, produtividadeMetrics.resultadoOperacional) },
      ],
    };
  }, [store.financialAccounts, store.transactions, store.billets, store.contracts, inicio, fim, produtividadeMetrics]);

  const tabs: { key: Tab; label: string; icon: ComponentType<{ className?: string }> }[] = [
    { key: 'caixa_vendas', label: 'Caixa & Vendas (PDV)', icon: DollarSign },
    { key: 'resumo', label: 'Produtividade', icon: PieChart },
    { key: 'fluxo_caixa', label: 'FDC - Fluxo de Caixa', icon: ArrowLeftRight },
    { key: 'metas', label: 'Metas', icon: Target },
    { key: 'comercial_marketing', label: 'Comercial & Marketing', icon: TrendingUp },
    { key: 'curva_abc', label: 'Curva ABC', icon: Award },
    { key: 'dre', label: 'DRE', icon: FileText },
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
      <div
        className={`${
          embeddedInAdmin ? 'md:sticky md:top-[116px] md:z-10' : 'sticky top-[65px] z-20'
        } flex gap-1.5 bg-slate-100/95 backdrop-blur-sm rounded-2xl p-1.5 shadow-sm overflow-x-auto subtle-scrollbar md:overflow-visible md:flex-wrap border border-slate-200`}
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 ${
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

          {/* Liquidez, Despesas, Inadimplência & Contratos */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-indigo-600" />
                  Liquidez &amp; Contas
                </h3>
                <span className="font-mono font-bold text-sm text-emerald-700 tabular-nums">
                  R$ {resumoExtra.liquidezTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
                {resumoExtra.accounts.map((acc) => (
                  <div key={acc.id} className="px-3.5 py-2.5 flex items-center justify-between bg-white">
                    <span className="font-semibold text-slate-700 truncate">{acc.name || acc.label || acc.nome}</span>
                    <span className={`font-mono font-bold tabular-nums ${(acc.saldo ?? 0) >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
                      R$ {(acc.saldo ?? acc.initialBalance ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-slate-900">Receita vs Despesa no Período</h3>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  Desp: R$ {produtividadeMetrics.totalDespesas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={resumoExtra.receitaVsDespesaChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="nome" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip
                      formatter={(val: any) =>
                        `R$ ${Number(val).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                      }
                    />
                    <Bar dataKey="valor" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4 text-xs">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Inadimplência &amp; Carteira Contratual
              </h3>
              <div className="space-y-2.5">
                <div className="p-3 bg-rose-50/70 border border-rose-200 rounded-xl flex items-center justify-between">
                  <span className="font-semibold text-rose-900">Boletos Vencidos ({resumoExtra.overdueCount})</span>
                  <span className="font-mono font-bold text-rose-700 tabular-nums">
                    R$ {resumoExtra.overdueAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl flex items-center justify-between">
                  <span className="font-semibold text-amber-900">A Vencer ({resumoExtra.openCount})</span>
                  <span className="font-mono font-bold text-amber-700 tabular-nums">
                    R$ {resumoExtra.openAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                  <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Contratos Assinados / Pendentes
                  </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {resumoExtra.signedContractsCount} / {resumoExtra.pendingContractsCount}
                  </span>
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
      {tab === 'comercial_marketing' && (
        <ComercialMarketingBIView periodoInicio={inicio} periodoFim={fim} />
      )}
      {tab === 'curva_abc' && <AbcCurveView />}
      {tab === 'dre' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-2 inline-flex items-center gap-1.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setDreSubTab('contabil')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                dreSubTab === 'contabil'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>DRE Contábil</span>
            </button>
            <button
              type="button"
              onClick={() => setDreSubTab('gerencial')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                dreSubTab === 'gerencial'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>DRE Gerencial</span>
            </button>
            <button
              type="button"
              onClick={() => setDreSubTab('plano_contas')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                dreSubTab === 'plano_contas'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <FolderTree className="w-4 h-4" />
              <span>Plano de Contas</span>
            </button>
          </div>
          {dreSubTab === 'contabil' ? (
            <DRETab />
          ) : dreSubTab === 'gerencial' ? (
            <ManagementDRE />
          ) : (
            <PlanoContasTab
              planoContas={store.planoContas || []}
              onSaveConta={(item) => store.savePlanoConta(item)}
              onDeleteConta={(codigo) => store.deletePlanoConta(codigo)}
            />
          )}
        </div>
      )}
      {tab === 'balanco' && <BalancoPatrimonialTab />}
    </div>
  );
}

export default FinanceiroPage;
