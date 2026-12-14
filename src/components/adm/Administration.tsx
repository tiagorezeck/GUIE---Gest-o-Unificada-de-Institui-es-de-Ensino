import React, { useEffect, useState } from 'react';
import {
  Home,
  FileText,
  DollarSign,
  CreditCard,
  TrendingUp,
  TrendingDown,
  Eye,
  Search,
  Check,
  Landmark,
  Activity,
  ShieldCheck,
  Users,
  Clock,
  ArrowRight,
  Wallet,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Billet,
  Transaction,
  Contract,
  Student,
  SchoolInfo,
} from '../../types';
import { useSchoolStore } from '../../services/store';
import { ContasBancarias } from '../financeiro/ContasBancarias';
import { FinanceiroPage } from '../financeiro/FinanceiroPage';
import { ContractManagementView } from '../contratos/ContractManagementView';
import { CaixaVendasView } from '../financeiro/CaixaVendasView';



interface Props {
  billets: Billet[];
  transactions: Transaction[];
  contracts: Contract[];
  students: Student[];
  schoolInfo: SchoolInfo;
  onOpenBillet: (billet: Billet) => void;
  onOpenContract: (contract: Contract) => void;
  onWriteOffBillet: (billetId: string, method: 'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro', amount: number) => void;
  onAddTransaction: (tx: Omit<Transaction, 'id'>) => void;
  initialTab?: number;
  tabSyncNonce?: number;
}

export const Administration: React.FC<Props> = ({
  billets,
  transactions,
  contracts,
  students,
  onOpenBillet,
  onOpenContract,
  onWriteOffBillet,
  onAddTransaction,
  initialTab = 0,
  tabSyncNonce = 0,
}) => {
  const store = useSchoolStore();
  const [activeTab, setActiveTab] = useState<number>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, tabSyncNonce]);
  const [billetFilter, setBilletFilter] = useState<'Todos' | 'Aberto' | 'Pago' | 'Vencido'>('Todos');
  const [billetSearch, setBilletSearch] = useState('');

  // Quick write-off modal
  const [writeOffBilletTarget, setWriteOffBilletTarget] = useState<Billet | null>(null);
  const [writeOffMethod, setWriteOffMethod] = useState<'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro'>('Pix');
  const [writeOffAmount, setWriteOffAmount] = useState<number>(0);

  // Transaction form state
  const [showAddTxModal, setShowAddTxModal] = useState(false);
  const [txType, setTxType] = useState<'receita' | 'despesa'>('despesa');
  const [txDesc, setTxDesc] = useState('');
  const [txCat, setTxCat] = useState('Instalações');
  const [txAmount, setTxAmount] = useState<number>(150);
  const [txDate, setTxDate] = useState(new Date().toISOString().split('T')[0]);
  const [txMethod, setTxMethod] = useState('PIX');

  // Financial calculations
  const totalReceitas = transactions
    .filter((t) => t.type === 'receita')
    .reduce((acc, t) => acc + t.amount, 0);

  const totalDespesas = transactions
    .filter((t) => t.type === 'despesa')
    .reduce((acc, t) => acc + t.amount, 0);

  const saldoLiquido = totalReceitas - totalDespesas;

  const totalEmAberto = billets
    .filter((b) => b.status === 'Aberto')
    .reduce((acc, b) => acc + b.amount, 0);

  const totalVencido = billets
    .filter((b) => b.status === 'Vencido')
    .reduce((acc, b) => acc + b.amount, 0);

  const totalPago = billets
    .filter((b) => b.status === 'Pago')
    .reduce((acc, b) => acc + (b.paidAmount || b.amount), 0);

  // DRE Categorization Breakdown
  const receitaMensalidades = totalPago;
  const receitaOutras = transactions
    .filter((t) => t.type === 'receita' && t.category !== 'Mensalidades')
    .reduce((acc, t) => acc + t.amount, 0);
  const receitaBrutaTotal = receitaMensalidades + receitaOutras;

  const custoFolha = transactions
    .filter((t) => t.type === 'despesa' && t.category === 'Folha de Pagamento')
    .reduce((acc, t) => acc + t.amount, 0);
  const custoMaterial = transactions
    .filter((t) => t.type === 'despesa' && t.category === 'Material Didático')
    .reduce((acc, t) => acc + t.amount, 0);
  const custoOperacionalTotal = custoFolha + custoMaterial;

  const lucroBruto = receitaBrutaTotal - custoOperacionalTotal;

  const despesaInstalacoes = transactions
    .filter((t) => t.type === 'despesa' && t.category === 'Instalações')
    .reduce((acc, t) => acc + t.amount, 0);
  const despesaServicos = transactions
    .filter((t) => t.type === 'despesa' && t.category === 'Serviços')
    .reduce((acc, t) => acc + t.amount, 0);
  const despesaOutras = transactions
    .filter(
      (t) =>
        t.type === 'despesa' &&
        !['Folha de Pagamento', 'Material Didático', 'Instalações', 'Serviços'].includes(t.category)
    )
    .reduce((acc, t) => acc + t.amount, 0);

  const despesasAdministrativasTotal = despesaInstalacoes + despesaServicos + despesaOutras;
  const resultadoEbitda = lucroBruto - despesasAdministrativasTotal;
  const margemLucroPercent =
    receitaBrutaTotal > 0 ? Math.round((resultadoEbitda / receitaBrutaTotal) * 100) : 0;

  // Filtered Billets
  const filteredBillets = billets.filter((b) => {
    const matchesFilter = billetFilter === 'Todos' || b.status === billetFilter;
    const matchesSearch =
      b.studentName.toLowerCase().includes(billetSearch.toLowerCase()) ||
      b.billetNumber.includes(billetSearch) ||
      b.referenceMonth.includes(billetSearch);
    return matchesFilter && matchesSearch;
  });

  const handleCreateTx = (e: React.FormEvent) => {
    e.preventDefault();
    onAddTransaction({
      type: txType,
      description: txDesc,
      category: txCat,
      amount: txAmount,
      date: txDate,
      status: 'Confirmado',
      paymentMethod: txMethod,
    });
    setTxDesc('');
    setShowAddTxModal(false);
  };

  const handleConfirmWriteOff = () => {
    if (!writeOffBilletTarget) return;
    onWriteOffBillet(writeOffBilletTarget.id, writeOffMethod, writeOffAmount || writeOffBilletTarget.amount);
    setWriteOffBilletTarget(null);
  };

  return (
    <div className="space-y-6">
      {/* Tab Navigation: Dashboard, DRE, Contratos, Financeiro, Boletos, Checkpoints */}
      <div className="sticky top-[65px] z-20 bg-white/95 backdrop-blur-sm rounded-2xl shadow-sm border border-slate-200 overflow-x-auto subtle-scrollbar md:overflow-visible">
        <div className="flex border-b border-slate-200 min-w-max md:min-w-0 md:flex-wrap">
          {[
            { label: 'Dashboard', icon: Home, idx: 0 },
            {
              label: 'Gestão Financeira',
              icon: Activity,
              idx: 7,
            },
            { label: 'Contratos', icon: FileText, idx: 2, badge: contracts.length },
            { label: 'Fluxo Financeiro', icon: DollarSign, idx: 3 },
            {
              label: 'Boletos',
              icon: CreditCard,
              idx: 4,
              badge: billets.filter((b) => b.status === 'Aberto' || b.status === 'Vencido').length,
              badgeColor: 'bg-rose-500 text-white',
            },
            {
              label: 'Contas',
              icon: Landmark,
              idx: 6,
            },
          ].map((tab) => {


            const Icon = tab.icon;
            const isActive = activeTab === tab.idx;
            return (
              <button
                key={tab.label}
                onClick={() => setActiveTab(tab.idx)}
                className={`py-3.5 px-5 flex items-center space-x-2 text-xs font-semibold border-b-2 transition whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-indigo-600 text-indigo-600 bg-indigo-50/40'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && Boolean(tab.badge) && (
                  <span

                    className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      tab.badgeColor || 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 0: DASHBOARD EXECUTIVO */}
      {activeTab === 0 && (() => {
        const accounts = store.financialAccounts || [];
        const liquidezTotal = accounts
          .filter((a) => a.type !== 'cartao_credito')
          .reduce((acc, a) => acc + (a.saldo ?? a.initialBalance ?? 0), 0);
        const signedContractsCount = contracts.filter((c) => c.status === 'Assinado').length;
        const guieSignCount = contracts.filter((c) => !!c.guieSign).length;
        const pendingContractsCount = contracts.filter((c) => c.status === 'Pendente').length;
        const totalContractedAmount = contracts
          .filter((c) => c.status !== 'Cancelado')
          .reduce((acc, c) => acc + (c.totalAmount || 0), 0);
        const activeStudentsCount = students.filter((s) => s.status === 'Ativo').length;
        const openBilletsCount = billets.filter((b) => b.status === 'Aberto').length;
        const overdueBilletsCount = billets.filter((b) => b.status === 'Vencido').length;
        const paidBilletsCount = billets.filter((b) => b.status === 'Pago').length;

        const categoryMap: Record<string, { categoria: string; receitas: number; despesas: number }> = {};
        transactions.forEach((t) => {
          const cat = t.category || 'Outros';
          if (!categoryMap[cat]) {
            categoryMap[cat] = { categoria: cat, receitas: 0, despesas: 0 };
          }
          if (t.type === 'receita') categoryMap[cat].receitas += t.amount || 0;
          else categoryMap[cat].despesas += t.amount || 0;
        });
        const chartData = Object.values(categoryMap).slice(0, 6);
        const recentTx = [...transactions]
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
          .slice(0, 5);
        const pendingContracts = contracts.filter((c) => c.status === 'Pendente').slice(0, 4);

        return (
          <div className="space-y-6">
            {/* Linha 1: 4 KPIs Executivos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Liquidez em Contas</span>
                  <Wallet className="w-4 h-4 text-indigo-600" />
                </div>
                <p className="text-2xl font-extrabold text-slate-900 mt-2 font-mono tabular-nums">
                  R$ {liquidezTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {accounts.filter((a) => a.type !== 'cartao_credito').length} contas bancárias &amp; caixas
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Receitas vs Despesas</span>
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                </div>
                <p className="text-2xl font-extrabold text-emerald-600 mt-2 font-mono tabular-nums">
                  R$ {receitaBrutaTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </p>
                <p className="text-xs text-rose-600 font-mono tabular-nums mt-1">
                  Despesas: R$ {totalDespesas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Resultado Líquido</span>
                  <TrendingDown className="w-4 h-4 text-slate-500" />
                </div>
                <p
                  className={`text-2xl font-extrabold mt-2 font-mono tabular-nums ${
                    resultadoEbitda >= 0 ? 'text-indigo-600' : 'text-rose-600'
                  }`}
                >
                  R$ {resultadoEbitda.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </p>
                <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                  Margem operacional: {margemLucroPercent}% • {activeStudentsCount} alunos ativos
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">A Receber &amp; Atraso</span>
                  <CreditCard className="w-4 h-4 text-amber-600" />
                </div>
                <p className="text-2xl font-extrabold text-amber-600 mt-2 font-mono tabular-nums">
                  R$ {(totalEmAberto + totalVencido).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </p>
                <p className="text-xs text-rose-600 font-semibold mt-1 font-mono tabular-nums">
                  {overdueBilletsCount} vencido(s): R$ {totalVencido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </p>
              </div>
            </div>

            {/* Linha 2: Gráfico de Receitas vs Despesas + Contratos & GUIE SIGN */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">Receitas e Despesas por Categoria</h3>
                    <p className="text-xs text-slate-500">Distribuição financeira consolidada dos lançamentos da unidade</p>
                  </div>
                  <button
                    onClick={() => setActiveTab(7)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition"
                  >
                    <span>Abrir Gestão Financeira</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="categoria" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip
                        formatter={(val: any) =>
                          `R$ ${Number(val).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                        }
                      />
                      <Bar dataKey="receitas" name="Receitas" fill="#16a34a" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="despesas" name="Despesas" fill="#dc2626" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-slate-200 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-indigo-600" />
                      Contratos &amp; GUIE SIGN
                    </h3>
                    <span className="text-xs font-mono font-bold text-slate-500 tabular-nums">
                      {contracts.length} total
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Status contratual e carteira assinada</p>

                  <div className="mt-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-slate-600 font-medium">Valor Contratado Ativo</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        R$ {totalContractedAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 bg-emerald-50/70 rounded-xl border border-emerald-200">
                      <span className="text-emerald-900 font-medium">Assinados (GUIE SIGN)</span>
                      <span className="font-mono font-bold text-emerald-700 tabular-nums">
                        {signedContractsCount} ({guieSignCount} c/ biometria)
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 bg-amber-50/70 rounded-xl border border-amber-200">
                      <span className="text-amber-900 font-medium">Aguardando Assinatura</span>
                      <span className="font-mono font-bold text-amber-700 tabular-nums">{pendingContractsCount}</span>
                    </div>
                  </div>
                </div>

                {pendingContracts.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <span className="text-[11px] font-bold text-slate-500 uppercase">Pendentes prioritários</span>
                    {pendingContracts.map((ct) => (
                      <button
                        key={ct.id}
                        onClick={() => onOpenContract(ct)}
                        className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-between text-xs transition"
                      >
                        <span className="font-semibold text-slate-800 truncate">{ct.studentName}</span>
                        <span className="font-mono text-[11px] text-indigo-600 shrink-0 ml-2">{ct.contractNumber}</span>
                      </button>
                    ))}
                  </div>
                )}

                <button
                  onClick={() => setActiveTab(2)}
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition whitespace-nowrap shrink-0"
                >
                  Ir para Central de Contratos
                </button>
              </div>
            </div>

            {/* Linha 3: Saldos por Conta Bancária + Boletos & Últimas Movimentações */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-indigo-600" />
                      Saldos em Contas &amp; Caixas
                    </h3>
                    <p className="text-xs text-slate-500">Posição atual das contas bancárias e tesouraria</p>
                  </div>
                  <button
                    onClick={() => setActiveTab(6)}
                    className="text-xs font-semibold text-indigo-600 hover:underline whitespace-nowrap shrink-0"
                  >
                    Gerenciar Contas →
                  </button>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {accounts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">Nenhuma conta bancária cadastrada.</div>
                  ) : (
                    accounts.map((acc) => {
                      const bal = acc.saldo ?? acc.initialBalance ?? 0;
                      return (
                        <div key={acc.id} className="px-4 py-3 flex items-center justify-between text-xs bg-white hover:bg-slate-50">
                          <div>
                            <p className="font-bold text-slate-900">{acc.name || acc.label || acc.nome}</p>
                            <p className="text-[11px] text-slate-500">
                              {acc.institution || acc.banco} • {acc.type.replace('_', ' ')}
                            </p>
                          </div>
                          <span
                            className={`font-mono font-bold text-sm tabular-nums ${
                              bal >= 0 ? 'text-slate-900' : 'text-rose-600'
                            }`}
                          >
                            R$ {bal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-5">
                    <div>
                      <span className="text-slate-500 block">Quitados</span>
                      <span className="font-mono font-bold text-emerald-700 tabular-nums">{paidBilletsCount} boletos</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Em Aberto</span>
                      <span className="font-mono font-bold text-amber-700 tabular-nums">{openBilletsCount} boletos</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Inadimplência</span>
                      <span className="font-mono font-bold text-rose-600 tabular-nums">
                        {billets.length > 0 ? Math.round((overdueBilletsCount / billets.length) * 100) : 0}%
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTab(4)}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold transition whitespace-nowrap shrink-0"
                  >
                    Baixa nos Boletos →
                  </button>
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-slate-500" />
                      Últimos Lançamentos Financeiros
                    </h3>
                    <p className="text-xs text-slate-500">Entradas e saídas recentes registradas no sistema</p>
                  </div>
                  <button
                    onClick={() => setShowAddTxModal(true)}
                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition"
                  >
                    + Lançamento
                  </button>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {recentTx.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">Sem lançamentos financeiros registrados.</div>
                  ) : (
                    recentTx.map((tx) => (
                      <div key={tx.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs bg-white hover:bg-slate-50">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{tx.description}</p>
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {new Date(tx.date + 'T12:00:00').toLocaleDateString('pt-BR')} • {tx.category} • {tx.paymentMethod}
                          </p>
                        </div>
                        <span
                          className={`font-mono font-bold tabular-nums shrink-0 ${
                            tx.type === 'receita' ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {tx.type === 'receita' ? '+' : '-'} R$ {tx.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <button
                    onClick={() => setActiveTab(3)}
                    className="py-2.5 px-3 border border-slate-200 hover:bg-slate-50 rounded-xl font-semibold text-slate-700 flex items-center justify-center gap-1.5 transition"
                  >
                    <DollarSign className="w-4 h-4 text-indigo-600" />
                    <span>Abrir Fluxo / PDV</span>
                  </button>
                  <button
                    onClick={() => setActiveTab(7)}
                    className="py-2.5 px-3 border border-slate-200 hover:bg-slate-50 rounded-xl font-semibold text-slate-700 flex items-center justify-center gap-1.5 transition"
                  >
                    <Users className="w-4 h-4 text-emerald-600" />
                    <span>DRE &amp; Indicadores</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB 2: CENTRAL DE GESTÃO DE CONTRATOS */}
      {activeTab === 2 && <ContractManagementView />}




      {/* TAB 3: FINANCEIRO / FLUXO DE CAIXA UNIFICADO */}
      {activeTab === 3 && <CaixaVendasView />}

      {/* TAB 4: BAIXA DE BOLETOS (WriteOffBillets) */}
      {activeTab === 4 && (
        <div className="space-y-6">
          {/* Top Filter Bar */}
          <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-indigo-600" />
                Baixa de Boletos & Conciliação de Mensalidades
              </h3>
              <p className="text-xs text-slate-500">
                Gerencie cobranças, emita segundas vias e dê baixa em pagamentos recebidos via Pix ou dinheiro.
              </p>
            </div>

            <div className="flex items-center space-x-2 text-xs">
              {(['Todos', 'Aberto', 'Vencido', 'Pago'] as const).map((status) => (
                <button
                  key={status}
                  onClick={() => setBilletFilter(status)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                    billetFilter === status
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {/* Search Row */}
          <div className="bg-white p-4 rounded-xl shadow-xs border border-slate-200 text-xs">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Buscar por nome do aluno, número do boleto ou mês de referência (ex: 10/2026)..."
                value={billetSearch}
                onChange={(e) => setBilletSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Billets Table */}
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden text-xs">
            <div className="overflow-x-auto subtle-scrollbar">
              <table className="w-full min-w-[680px] text-left">
                <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                  <tr>
                    <th className="p-3.5">Aluno Pagador</th>
                    <th className="p-3.5">Mês Ref.</th>
                    <th className="p-3.5">Vencimento</th>
                    <th className="p-3.5">Valor</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Pagamento</th>
                    <th className="p-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredBillets.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        Nenhum boleto encontrado com este filtro.
                      </td>
                    </tr>
                  ) : (
                    filteredBillets.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50 transition">
                        <td className="p-3.5">
                          <p className="font-bold text-slate-900">{b.studentName}</p>
                          <p className="text-[11px] text-slate-500">
                            CPF: {b.studentCpf} • {b.className}
                          </p>
                        </td>

                        <td className="p-3.5 font-semibold text-slate-800">
                          {b.referenceMonth}
                        </td>

                        <td className="p-3.5 font-mono tabular-nums">
                          {new Date(b.dueDate).toLocaleDateString('pt-BR')}
                        </td>

                        <td className="p-3.5 font-bold text-slate-900 text-sm font-mono tabular-nums">
                          R$ {b.amount.toFixed(2)}
                        </td>

                        <td className="p-3.5">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              b.status === 'Pago'
                                ? 'bg-emerald-100 text-emerald-800'
                                : b.status === 'Vencido'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>

                        <td className="p-3.5 text-slate-600">
                          {b.paidDate ? (
                            <span className="text-emerald-700 font-medium font-mono tabular-nums">
                              {new Date(b.paidDate).toLocaleDateString('pt-BR')} via {b.paymentMethod}
                            </span>
                          ) : (
                            <span className="text-slate-400">Em aberto</span>
                          )}
                        </td>

                        <td className="p-3.5 text-right">
                          <div className="flex items-center justify-end space-x-2">
                            {b.status !== 'Pago' && (
                              <button
                                onClick={() => {
                                  setWriteOffBilletTarget(b);
                                  setWriteOffAmount(b.amount);
                                }}
                                className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs flex items-center space-x-1 shadow-xs transition"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Dar Baixa PIX</span>
                              </button>
                            )}
                            <button
                              onClick={() => onOpenBillet(b)}
                              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-medium text-xs flex items-center space-x-1 transition"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{b.status === 'Pago' ? 'Ver Recibo' : 'Ver Boleto'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 6: Contas Bancárias & Plano de Contas */}
      {activeTab === 6 && (
        <ContasBancarias />
      )}

      {/* Tab 7: Gestão Financeira Completa & Produtividade */}
      {activeTab === 7 && (
        <FinanceiroPage embeddedInAdmin onBackToDashboard={() => setActiveTab(0)} />
      )}

      {/* Quick Write-off Modal */}
      {writeOffBilletTarget && (


        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm">Dar Baixa Manual em Mensalidade</h3>
              <button onClick={() => setWriteOffBilletTarget(null)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-indigo-50 rounded-xl border border-indigo-100">
                <p className="font-bold text-slate-900">{writeOffBilletTarget.studentName}</p>
                <p className="text-slate-600">Ref: {writeOffBilletTarget.referenceMonth} • Vencimento: {writeOffBilletTarget.dueDate}</p>
                <p className="font-bold text-indigo-700 font-mono text-sm mt-1">Valor: R$ {writeOffBilletTarget.amount.toFixed(2)}</p>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Método de Recebimento</label>
                <select
                  value={writeOffMethod}
                  onChange={(e) => setWriteOffMethod(e.target.value as any)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none font-semibold"
                >
                  <option value="Pix">Pix / QR Code Instantâneo</option>
                  <option value="Boleto">Boleto Bancário</option>
                  <option value="Cartão">Cartão de Crédito/Débito</option>
                  <option value="Dinheiro">Dinheiro Espécie no Balcão</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Valor Efetivamente Recebido (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={writeOffAmount}
                  onChange={(e) => setWriteOffAmount(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none font-bold text-slate-900 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setWriteOffBilletTarget(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleConfirmWriteOff}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Confirmar Quitação
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Transaction Modal */}
      {showAddTxModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm">Novo Lançamento Financeiro</h3>
              <button onClick={() => setShowAddTxModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleCreateTx} className="p-6 space-y-4 text-xs">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTxType('receita')}
                  className={`flex-1 py-2 rounded-lg font-bold border transition ${
                    txType === 'receita'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  + Receita
                </button>
                <button
                  type="button"
                  onClick={() => setTxType('despesa')}
                  className={`flex-1 py-2 rounded-lg font-bold border transition ${
                    txType === 'despesa'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  - Despesa
                </button>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Descrição</label>
                <input
                  type="text"
                  placeholder="Ex: Compra de materiais de limpeza"
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Categoria</label>
                  <select
                    value={txCat}
                    onChange={(e) => setTxCat(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                  >
                    <option value="Instalações">Instalações</option>
                    <option value="Serviços">Serviços / Utilidades</option>
                    <option value="Folha de Pagamento">Folha de Pagamento</option>
                    <option value="Material Didático">Material Didático</option>
                    <option value="Mensalidades">Mensalidades</option>
                    <option value="Outros">Outros</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Valor (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={txAmount}
                    onChange={(e) => setTxAmount(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-bold font-mono"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Data</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Método</label>
                  <select
                    value={txMethod}
                    onChange={(e) => setTxMethod(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                  >
                    <option value="PIX">PIX</option>
                    <option value="Boleto">Boleto</option>
                    <option value="Cartão">Cartão</option>
                    <option value="Transferência">Transferência</option>
                    <option value="Dinheiro">Dinheiro</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddTxModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Registrar Lançamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

