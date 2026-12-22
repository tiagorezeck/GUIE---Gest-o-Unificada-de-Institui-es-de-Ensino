import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  History,
  MessageCircle,
  Package,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Cell,
} from 'recharts';
import { toast } from 'sonner';
import { useSchoolStore } from '../../services/store';
import { Billet } from '../../types';
import {
  AbcClass,
  buildWhatsappCollectionUrl,
  computeClientsAbcCurve,
  computeProductsAbcCurve,
} from '../../utils/paymentAbcEngine';
import { BilletModal } from '../shared/BilletModal';

function classColor(cls: AbcClass): string {
  if (cls === 'A') return '#10b981';
  if (cls === 'B') return '#4f46e5';
  return '#94a3b8';
}

function classBadgeStyles(cls: AbcClass): string {
  if (cls === 'A') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (cls === 'B') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

function escapeCsv(raw: string): string {
  const s = String(raw ?? '').replace(/\r?\n/g, ' ');
  return /[",;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const AbcCurveView: React.FC = () => {
  const store = useSchoolStore();
  const [mode, setMode] = useState<'clientes' | 'produtos'>('clientes');
  const [classFilter, setClassFilter] = useState<'Todas' | AbcClass>('Todas');
  const [onlyRecurringLate, setOnlyRecurringLate] = useState(false);
  const [productCategoryFilter, setProductCategoryFilter] = useState<
    'Todos' | 'Curso' | 'Material / Produto'
  >('Todos');
  const [search, setSearch] = useState('');
  const [activeBillet, setActiveBillet] = useState<Billet | null>(null);

  const clientsAbc = useMemo(
    () =>
      computeClientsAbcCurve({
        students: store.students || [],
        billets: store.billets || [],
        contracts: store.contracts || [],
      }),
    [store.students, store.billets, store.contracts]
  );

  const productsAbc = useMemo(
    () =>
      computeProductsAbcCurve({
        billets: store.billets || [],
        transactions: store.transactions || [],
      }),
    [store.billets, store.transactions]
  );

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clientsAbc.items.filter((c) => {
      if (classFilter !== 'Todas' && c.abcClass !== classFilter) return false;
      if (onlyRecurringLate && !c.hasRecurringLateHabit && c.overdueCount === 0) return false;
      if (!q) return true;
      return (
        c.studentName.toLowerCase().includes(q) ||
        (c.courseName || '').toLowerCase().includes(q) ||
        (c.className || '').toLowerCase().includes(q)
      );
    });
  }, [clientsAbc.items, classFilter, onlyRecurringLate, search]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return productsAbc.items.filter((p) => {
      if (classFilter !== 'Todas' && p.abcClass !== classFilter) return false;
      if (productCategoryFilter !== 'Todos' && p.category !== productCategoryFilter) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q);
    });
  }, [productsAbc.items, classFilter, productCategoryFilter, search]);

  const chartData = useMemo(() => {
    if (mode === 'clientes') {
      return clientsAbc.items.slice(0, 12).map((c) => ({
        name: c.studentName.split(' ').slice(0, 2).join(' '),
        fullName: c.studentName,
        valor: Math.round(c.abcWeightedValue),
        acumulado: c.cumulativePercent,
        abcClass: c.abcClass,
      }));
    }
    return productsAbc.items.slice(0, 12).map((p) => ({
      name: p.name.length > 18 ? `${p.name.slice(0, 16)}…` : p.name,
      fullName: p.name,
      valor: Math.round(p.totalRevenue),
      acumulado: p.cumulativePercent,
      abcClass: p.abcClass,
    }));
  }, [mode, clientsAbc.items, productsAbc.items]);

  const handleExportCsv = () => {
    if (mode === 'clientes') {
      const headers = [
        'Rank',
        'Classe',
        'Cliente',
        'Curso',
        'Matrícula',
        'Atrasos em aberto',
        'Valor Atrasado',
        'Pagos Adiantado',
        'Pagos em Dia',
        'Pagos Atrasado',
        'Hábito',
        'Pontualidade (0-100)',
        'Multiplicador',
        'Receita Paga',
        'Score ABC Ponderado',
        '% Participação',
        '% Acumulado',
      ];
      const rows = filteredClients.map((c) => [
        String(c.rank),
        c.abcClass,
        c.studentName,
        c.courseName,
        c.enrollmentIsOverdue ? 'Passou do prazo' : c.enrollmentStatus,
        String(c.overdueCount),
        c.overdueAmount.toFixed(2),
        String(c.paidEarlyCount),
        String(c.paidOnTimeCount),
        String(c.paidLateCount),
        c.habitBadgeLabel,
        String(c.punctualityScore),
        c.punctualityMultiplier.toFixed(2),
        c.totalPaidAmount.toFixed(2),
        c.abcWeightedValue.toFixed(2),
        c.sharePercent.toFixed(1),
        c.cumulativePercent.toFixed(1),
      ]);
      const csv = [headers, ...rows].map((r) => r.map(escapeCsv).join(';')).join('\n');
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `curva-abc-clientes.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Curva ABC de Clientes exportada!');
      return;
    }

    const headers = [
      'Rank',
      'Classe',
      'Produto / Curso',
      'Categoria',
      'Unidades / Alunos',
      'Receita Paga',
      'A Vencer',
      'Em Atraso',
      'Receita Total',
      'Ticket Médio',
      '% Participação',
      '% Acumulado',
    ];
    const rows = filteredProducts.map((p) => [
      String(p.rank),
      p.abcClass,
      p.name,
      p.category,
      String(p.unitsSold),
      p.paidRevenue.toFixed(2),
      p.pendingRevenue.toFixed(2),
      p.overdueRevenue.toFixed(2),
      p.totalRevenue.toFixed(2),
      p.avgTicket.toFixed(2),
      p.sharePercent.toFixed(1),
      p.cumulativePercent.toFixed(1),
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escapeCsv).join(';')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `curva-abc-produtos.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Curva ABC de Produtos exportada!');
  };

  const activeSummary = mode === 'clientes' ? clientsAbc.summary : productsAbc.summary;

  return (
    <div className="space-y-5">
      {/* Header + Mode Switch */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-indigo-600">
            <Award className="w-3.5 h-3.5" />
            <span>Inteligência Financeira · Pareto 80/15/5</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Curva ABC de Clientes &amp; Produtos
          </h2>
          <p className="text-xs text-slate-500 max-w-2xl">
            {mode === 'clientes'
              ? 'Clientes que pagam corretamente ou adiantado ganham pontos extras (multiplicador até 1,35x); atrasos recorrentes reduzem a pontuação e geram alerta preventivo.'
              : 'Classificação de cursos e materiais/produtos por faturamento total, participação percentual e curva acumulada de receita.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('clientes');
                setClassFilter('Todas');
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                mode === 'clientes'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Clientes ({clientsAbc.summary.totalClients})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('produtos');
                setClassFilter('Todas');
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                mode === 'produtos'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Produtos &amp; Cursos ({productsAbc.summary.totalProducts})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Strip: Classes A, B, C + Insight */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-emerald-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
              Classe A (até 80%)
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold tabular-nums">
              {activeSummary.classA.sharePct.toFixed(1)}%
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">
            {activeSummary.classA.count}{' '}
            <span className="text-xs font-medium text-slate-500">
              {mode === 'clientes' ? 'clientes' : 'itens'}
            </span>
          </p>
          <p className="text-[11px] font-mono text-emerald-700 tabular-nums">
            R$ {activeSummary.classA.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </p>
        </div>

        <div className="bg-white border border-indigo-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
              Classe B (80% – 95%)
            </span>
            <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold tabular-nums">
              {activeSummary.classB.sharePct.toFixed(1)}%
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">
            {activeSummary.classB.count}{' '}
            <span className="text-xs font-medium text-slate-500">
              {mode === 'clientes' ? 'clientes' : 'itens'}
            </span>
          </p>
          <p className="text-[11px] font-mono text-indigo-700 tabular-nums">
            R$ {activeSummary.classB.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Classe C (95% – 100%)
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold tabular-nums">
              {activeSummary.classC.sharePct.toFixed(1)}%
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">
            {activeSummary.classC.count}{' '}
            <span className="text-xs font-medium text-slate-500">
              {mode === 'clientes' ? 'clientes' : 'itens'}
            </span>
          </p>
          <p className="text-[11px] font-mono text-slate-600 tabular-nums">
            R$ {activeSummary.classC.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </p>
        </div>

        {mode === 'clientes' ? (
          <div className="bg-white border border-amber-200 rounded-2xl p-4 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block">
              Pontualidade &amp; Alertas
            </span>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {clientsAbc.summary.avgPunctualityScore}
              <span className="text-xs font-medium text-slate-400"> /100</span>
            </p>
            <p className="text-[11px] text-amber-800 font-semibold tabular-nums">
              {clientsAbc.summary.recurringLateClientsCount} atraso recorrente ·{' '}
              {clientsAbc.summary.totalOverdueBillets} vencidos
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Receita Total Mapeada
            </span>
            <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
              R${' '}
              {productsAbc.summary.totalRevenue.toLocaleString('pt-BR', {
                maximumFractionDigits: 0,
              })}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {productsAbc.summary.coursesCount} cursos · {productsAbc.summary.materialsCount}{' '}
              materiais/outros
            </p>
          </div>
        )}
      </div>

      {/* Pareto Chart */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-indigo-600" />
              <span>
                Gráfico de Pareto —{' '}
                {mode === 'clientes'
                  ? 'Top 12 Clientes (Receita × Pontualidade)'
                  : 'Top 12 Produtos e Cursos'}
              </span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Barras em verde (A), índigo (B) e cinza (C); linha mostra o percentual acumulado com metas em 80% e 95%.
            </p>
          </div>
        </div>

        {chartData.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-400">
            Sem dados financeiros suficientes para gerar a Curva ABC.
          </p>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: '#475569' }}
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={48}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 10, fill: '#475569' }}
                  tickFormatter={(v) => `R$ ${Number(v).toLocaleString('pt-BR')}`}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  tick={{ fontSize: 10, fill: '#475569' }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  formatter={(value: any, name?: string | number) =>
                    name === 'acumulado'
                      ? [`${Number(value).toFixed(1)}%`, 'Acumulado']
                      : [`R$ ${Number(value).toLocaleString('pt-BR')}`, mode === 'clientes' ? 'Score ABC' : 'Receita']
                  }
                  labelFormatter={(label, payload) =>
                    payload?.[0]?.payload?.fullName || String(label)
                  }
                />
                <ReferenceLine yAxisId="right" y={80} stroke="#10b981" strokeDasharray="4 4" />
                <ReferenceLine yAxisId="right" y={95} stroke="#4f46e5" strokeDasharray="4 4" />
                <Bar yAxisId="left" dataKey="valor" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry, idx) => (
                    <Cell key={idx} fill={classColor(entry.abcClass)} />
                  ))}
                </Bar>
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="acumulado"
                  stroke="#0f172a"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#0f172a' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Filters + Detailed Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  mode === 'clientes' ? 'Buscar cliente ou curso...' : 'Buscar curso ou produto...'
                }
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>

            <div className="inline-flex bg-slate-100 p-0.5 rounded-xl text-xs">
              {(['Todas', 'A', 'B', 'C'] as const).map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setClassFilter(cls)}
                  className={`px-2.5 py-1 rounded-lg font-bold transition ${
                    classFilter === cls
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cls === 'Todas' ? 'Todas' : `Classe ${cls}`}
                </button>
              ))}
            </div>

            {mode === 'clientes' ? (
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyRecurringLate}
                  onChange={(e) => setOnlyRecurringLate(e.target.checked)}
                  className="rounded border-amber-300 text-amber-600"
                />
                <span>Apenas atrasos / recorrentes</span>
              </label>
            ) : (
              <select
                value={productCategoryFilter}
                onChange={(e) => setProductCategoryFilter(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <option value="Todos">Todos os itens</option>
                <option value="Curso">Somente Cursos</option>
                <option value="Material / Produto">Somente Materiais / Produtos</option>
              </select>
            )}
          </div>

          <span className="text-xs text-slate-500 tabular-nums">
            {mode === 'clientes' ? filteredClients.length : filteredProducts.length} registro(s)
          </span>
        </div>

        {mode === 'clientes' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-center">#</th>
                  <th className="px-4 py-3">Cliente / Aluno</th>
                  <th className="px-4 py-3">Matrícula</th>
                  <th className="px-4 py-3 text-center">Atrasos</th>
                  <th className="px-4 py-3">Hábito de Pagamento</th>
                  <th className="px-4 py-3 text-center">Pontualidade</th>
                  <th className="px-4 py-3 text-right">Receita Paga</th>
                  <th className="px-4 py-3 text-right">Score ABC</th>
                  <th className="px-4 py-3 text-right">% / Acum.</th>
                  <th className="px-4 py-3 text-center">Classe</th>
                  <th className="px-4 py-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClients.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-8 text-center text-slate-400">
                      Nenhum cliente encontrado.
                    </td>
                  </tr>
                ) : (
                  filteredClients.map((c) => {
                    const waUrl = buildWhatsappCollectionUrl({
                      phone: c.studentPhone,
                      studentName: c.studentName,
                      message:
                        c.overdueCount > 0
                          ? `Olá, ${c.studentName}! Identificamos ${c.overdueCount} boleto(s) em aberto (R$ ${c.overdueAmount.toFixed(
                              2
                            )}). Podemos regularizar via PIX?`
                          : `Olá, ${c.studentName}! Lembrete antecipado da próxima mensalidade.`,
                    });
                    return (
                      <tr key={c.studentId} className="hover:bg-slate-50/80 transition">
                        <td className="px-4 py-3 text-center font-mono text-slate-500 tabular-nums">
                          {c.rank}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">{c.studentName}</p>
                          <p className="text-[11px] text-slate-500">{c.courseName || '—'}</p>
                        </td>
                        <td className="px-4 py-3">
                          {c.enrollmentStatus === 'Pago' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold text-[11px]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Paga
                            </span>
                          ) : c.enrollmentIsOverdue ? (
                            <span className="inline-flex items-center gap-1 text-rose-700 font-bold text-[11px]">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Vencida
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-indigo-700 font-semibold text-[11px]">
                              <Clock className="w-3.5 h-3.5" />
                              Agendada
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center tabular-nums">
                          {c.overdueCount > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                              {c.overdueCount}
                            </span>
                          ) : (
                            <span className="text-slate-400">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              c.habitSeverity === 'critico'
                                ? 'bg-rose-100 text-rose-800'
                                : c.habitSeverity === 'alerta'
                                ? 'bg-amber-100 text-amber-800'
                                : c.habitSeverity === 'atencao'
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {c.habitBadgeLabel}
                          </span>
                          <p className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                            {c.paidEarlyCount} adiant. · {c.paidOnTimeCount} em dia ·{' '}
                            {c.paidLateCount} atras.
                          </p>
                        </td>
                        <td className="px-4 py-3 text-center font-mono tabular-nums">
                          <span className="font-bold text-slate-900">{c.punctualityScore}</span>
                          <span className="text-[10px] text-slate-400 block">
                            {c.punctualityMultiplier.toFixed(2)}x
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                          R$ {c.totalPaidAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-slate-900">
                          R${' '}
                          {c.abcWeightedValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[11px] tabular-nums text-slate-600">
                          {c.sharePercent.toFixed(1)}%
                          <span className="block text-[10px] text-slate-400">
                            {c.cumulativePercent.toFixed(1)}%
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${classBadgeStyles(
                              c.abcClass
                            )}`}
                          >
                            {c.abcClass}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {waUrl && (c.overdueCount > 0 || c.hasRecurringLateHabit) && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                                title="Cobrar antecipadamente no WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            )}
                            {c.currentBillet && (
                              <button
                                type="button"
                                onClick={() => setActiveBillet(c.currentBillet)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-700"
                                title="Ver boleto e histórico completo"
                              >
                                <History className="w-3.5 h-3.5" />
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
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-center">#</th>
                  <th className="px-4 py-3">Produto / Curso</th>
                  <th className="px-4 py-3">Categoria</th>
                  <th className="px-4 py-3 text-center">Qtd / Alunos</th>
                  <th className="px-4 py-3 text-right">Receita Paga</th>
                  <th className="px-4 py-3 text-right">Em Atraso</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Ticket Médio</th>
                  <th className="px-4 py-3 text-right">% / Acum.</th>
                  <th className="px-4 py-3 text-center">Classe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-8 text-center text-slate-400">
                      Nenhum curso ou produto encontrado.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => (
                    <tr key={p.key} className="hover:bg-slate-50/80 transition">
                      <td className="px-4 py-3 text-center font-mono text-slate-500 tabular-nums">
                        {p.rank}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">{p.name}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            p.category === 'Curso'
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {p.category === 'Curso' ? (
                            <BookOpen className="w-3 h-3" />
                          ) : (
                            <Package className="w-3 h-3" />
                          )}
                          {p.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center font-semibold text-slate-700 tabular-nums">
                        {p.unitsSold}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-emerald-700 tabular-nums">
                        R$ {p.paidRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-rose-700 tabular-nums">
                        {p.overdueRevenue > 0
                          ? `R$ ${p.overdueRevenue.toLocaleString('pt-BR', {
                              minimumFractionDigits: 2,
                            })}`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                        R$ {p.totalRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
                        R$ {p.avgTicket.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] tabular-nums text-slate-600">
                        {p.sharePercent.toFixed(1)}%
                        <span className="block text-[10px] text-slate-400">
                          {p.cumulativePercent.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${classBadgeStyles(
                            p.abcClass
                          )}`}
                        >
                          {p.abcClass}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Criteria Legend */}
      {mode === 'clientes' && (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-[11px] text-slate-600 leading-relaxed">
          <strong className="text-slate-900">Como os pontos de pontualidade impactam a Curva ABC de Clientes:</strong>{' '}
          base neutra de 65 pts · <span className="text-emerald-700 font-semibold">+6 pts</span> por pagamento adiantado ·{' '}
          <span className="text-indigo-700 font-semibold">+3 pts</span> por pagamento em dia ·{' '}
          <span className="text-emerald-700 font-semibold">+10 pts</span> bônus sem atrasos ·{' '}
          <span className="text-amber-700 font-semibold">-6 pts</span> por boleto pago atrasado ·{' '}
          <span className="text-rose-700 font-semibold">-16 pts</span> por boleto em aberto/atrasado ·{' '}
          <span className="text-rose-700 font-semibold">-10 pts</span> se a taxa de matrícula passou do prazo.
          Esse score aplica um multiplicador de <strong>0,65x a 1,35x</strong> sobre a receita paga para definir o ranking ABC.
        </div>
      )}

      {activeBillet && (
        <BilletModal
          billet={activeBillet}
          schoolInfo={store.schoolInfo}
          financialAccounts={store.financialAccounts}
          initialView="historico"
          onClose={() => setActiveBillet(null)}
          onWriteOff={(bId, method, amt, contaId) =>
            store.writeOffBillet(bId, method, amt, contaId)
          }
        />
      )}
    </div>
  );
};
