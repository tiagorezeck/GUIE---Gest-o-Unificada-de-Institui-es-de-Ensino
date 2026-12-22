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
  CheckCheck,
  Info,
  Landmark,
  Activity,
  ShieldCheck,
  Users,
  Clock,
  ArrowRight,
  Wallet,
  AlertTriangle,
  Award,
  CheckCircle2,
  History,
  MessageCircle,
} from 'lucide-react';
import { toast } from 'sonner';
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
import {
  buildWhatsappCollectionUrl,
  computeClientsAbcCurve,
} from '../../utils/paymentAbcEngine';
import { formatDateBRL } from '../../utils/contractEngine';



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
  const [billetFilter, setBilletFilter] = useState<
    'Todos' | 'Aberto' | 'Pago' | 'Vencido' | 'Recorrente' | 'MatriculaPendente'
  >('Todos');
  const [billetSearch, setBilletSearch] = useState('');
  const [billetViewMode, setBilletViewMode] = useState<'clientes' | 'boletos'>('clientes');

  // Quick write-off modal
  const todayIso = new Date().toISOString().split('T')[0];
  const [writeOffBilletTarget, setWriteOffBilletTarget] = useState<Billet | null>(null);
  const [writeOffMethod, setWriteOffMethod] = useState<'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro'>('Boleto');
  const [writeOffAmount, setWriteOffAmount] = useState<number>(0);

  // Batch check state (seleção múltipla de boletos anteriores pagos)
  const [selectedBilletIds, setSelectedBilletIds] = useState<string[]>([]);
  const [batchMethod, setBatchMethod] = useState<
    'Boleto' | 'Pix' | 'Débito' | 'Crédito' | 'Dinheiro'
  >('Boleto');
  const [batchDateMode, setBatchDateMode] = useState<'due_date' | 'today' | 'custom'>('due_date');
  const [batchCustomDate, setBatchCustomDate] = useState<string>(todayIso);

  // Enrollment payment modal state (Pix, Débito, Crédito, Dinheiro)
  const [enrollmentPayTarget, setEnrollmentPayTarget] = useState<{
    studentId: string;
    studentName: string;
    amount: number;
  } | null>(null);
  const [enrollmentMethod, setEnrollmentMethod] = useState<
    'Pix' | 'Débito' | 'Crédito' | 'Dinheiro'
  >('Pix');
  const [enrollmentAmount, setEnrollmentAmount] = useState<number>(0);
  const [enrollmentPaidDate, setEnrollmentPaidDate] = useState<string>(todayIso);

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

  // Payment Behavior & ABC Profile per client
  const clientsAbc = React.useMemo(
    () =>
      computeClientsAbcCurve({
        students,
        billets,
        contracts,
      }),
    [students, billets, contracts]
  );

  const clientProfileMap = React.useMemo(() => {
    const map = new Map<string, (typeof clientsAbc.items)[number]>();
    clientsAbc.items.forEach((item) => map.set(item.studentId, item));
    return map;
  }, [clientsAbc.items]);

  const recurringLateClients = React.useMemo(
    () =>
      clientsAbc.items.filter(
        (c) => c.hasRecurringLateHabit || c.overdueCount >= 2 || c.enrollmentIsOverdue
      ),
    [clientsAbc.items]
  );

  // Filtered Billets
  const filteredBillets = billets.filter((b) => {
    const prof = clientProfileMap.get(b.studentId);
    const matchesFilter =
      billetFilter === 'Todos'
        ? true
        : billetFilter === 'Recorrente'
        ? Boolean(prof?.hasRecurringLateHabit)
        : billetFilter === 'MatriculaPendente'
        ? Boolean(prof && prof.enrollmentStatus !== 'Pago')
        : b.status === billetFilter;
    const q = billetSearch.toLowerCase();
    const matchesSearch =
      !q ||
      b.studentName.toLowerCase().includes(q) ||
      b.billetNumber.includes(billetSearch) ||
      b.referenceMonth.includes(billetSearch);
    return matchesFilter && matchesSearch;
  });

  // Filtered Clients (Visão atual + histórico por cliente)
  const filteredClientProfiles = clientsAbc.items.filter((c) => {
    const matchesFilter =
      billetFilter === 'Todos'
        ? true
        : billetFilter === 'Aberto'
        ? c.openFutureCount > 0
        : billetFilter === 'Vencido'
        ? c.overdueCount > 0
        : billetFilter === 'Pago'
        ? c.overdueCount === 0 && c.paidCount > 0
        : billetFilter === 'Recorrente'
        ? c.hasRecurringLateHabit
        : billetFilter === 'MatriculaPendente'
        ? c.enrollmentStatus !== 'Pago'
        : true;
    const q = billetSearch.toLowerCase();
    const matchesSearch =
      !q ||
      c.studentName.toLowerCase().includes(q) ||
      (c.studentCpf || '').includes(billetSearch) ||
      (c.courseName || '').toLowerCase().includes(q) ||
      (c.className || '').toLowerCase().includes(q);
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

  // Helpers para seleção múltipla e baixa em lote
  const unpaidFilteredBillets = filteredBillets.filter(
    (b) => b.status !== 'Pago' && b.status !== 'Cancelado'
  );
  const unpaidPastFilteredBillets = unpaidFilteredBillets.filter((b) => {
    const due = (b.dueDate || '').split('T')[0];
    return Boolean(due && due <= todayIso);
  });
  const selectedBilletsAmount = unpaidFilteredBillets
    .filter((b) => selectedBilletIds.includes(b.id))
    .reduce((sum, b) => sum + (b.amount || 0), 0);
  const selectedActiveCount = unpaidFilteredBillets.filter((b) =>
    selectedBilletIds.includes(b.id)
  ).length;
  const allUnpaidFilteredSelected =
    unpaidFilteredBillets.length > 0 &&
    unpaidFilteredBillets.every((b) => selectedBilletIds.includes(b.id));

  const toggleBilletSelection = (id: string) => {
    setSelectedBilletIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleAllUnpaidFiltered = () => {
    if (allUnpaidFilteredSelected) {
      setSelectedBilletIds([]);
    } else {
      setSelectedBilletIds(unpaidFilteredBillets.map((b) => b.id));
    }
  };

  const handleSelectPastPendingFiltered = () => {
    if (unpaidPastFilteredBillets.length === 0) {
      toast.info('Não há boletos anteriores pendentes neste filtro.');
      return;
    }
    setSelectedBilletIds(unpaidPastFilteredBillets.map((b) => b.id));
  };

  const handleConfirmBatchWriteOff = () => {
    const ids = unpaidFilteredBillets
      .filter((b) => selectedBilletIds.includes(b.id))
      .map((b) => b.id);
    if (ids.length === 0) return;
    if (batchDateMode === 'custom' && !batchCustomDate) {
      toast.error('Informe a data específica do pagamento.');
      return;
    }
    const res = store.writeOffBilletsBatch(ids, batchMethod, {
      paidDateMode: batchDateMode,
      customDate: batchDateMode === 'custom' ? batchCustomDate : undefined,
    });
    if (res.count > 0) {
      toast.success(
        `${res.count} boleto(s) marcados como pagos (R$ ${res.totalAmount.toFixed(2)}) via ${batchMethod}.`
      );
      setSelectedBilletIds([]);
    }
  };

  const handleOpenEnrollmentPay = (studentId: string, studentName: string, amount?: number) => {
    setEnrollmentPayTarget({ studentId, studentName, amount: amount ?? 0 });
    setEnrollmentAmount(amount ?? 0);
    setEnrollmentMethod('Pix');
    setEnrollmentPaidDate(todayIso);
  };

  const handleConfirmEnrollmentPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollmentPayTarget) return;
    store.registerEnrollmentPayment(
      enrollmentPayTarget.studentId,
      enrollmentMethod,
      enrollmentAmount,
      enrollmentPaidDate
    );
    toast.success(
      `Matrícula de ${enrollmentPayTarget.studentName} paga via ${enrollmentMethod}.`
    );
    setEnrollmentPayTarget(null);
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

      {/* TAB 4: BAIXA DE BOLETOS, HISTÓRICO, INADIMPLÊNCIA & HÁBITOS */}
      {activeTab === 4 && (
        <div className="space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-rose-200 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 block">
                Boletos em Atraso
              </span>
              <p className="text-2xl font-bold text-rose-700 font-mono tabular-nums">
                {clientsAbc.summary.totalOverdueBillets}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                R$ {clientsAbc.summary.totalOverdueAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} em aberto
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-amber-200 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block">
                Atraso Recorrente (Alerta)
              </span>
              <p className="text-2xl font-bold text-amber-700 font-mono tabular-nums">
                {clientsAbc.summary.recurringLateClientsCount}
              </p>
              <p className="text-[11px] text-slate-500">
                Clientes para cobrar antecipado
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Matrículas Fora do Prazo
              </span>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {clientsAbc.summary.enrollmentOverdueCount}
              </p>
              <p className="text-[11px] text-slate-500">
                Aguardando regularização
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-emerald-200 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                Pontualidade Média (ABC)
              </span>
              <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                {clientsAbc.summary.avgPunctualityScore}
                <span className="text-xs font-medium text-slate-400"> /100</span>
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                Classe A: {clientsAbc.summary.classA.count} clientes
              </p>
            </div>
          </div>

          {/* Alerta Preventivo de Clientes com Atraso Recorrente */}
          {recurringLateClients.length > 0 && (
            <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <h4 className="text-xs font-bold uppercase tracking-wider">
                    Alertas de Cobrança Preventiva &amp; Inadimplência ({recurringLateClients.length})
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setBilletFilter('Recorrente')}
                  className="text-[11px] font-bold text-amber-900 hover:underline"
                >
                  Filtrar apenas recorrentes
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {recurringLateClients.slice(0, 6).map((c) => {
                  const waUrl = buildWhatsappCollectionUrl({
                    phone: c.studentPhone,
                    studentName: c.studentName,
                    message:
                      c.overdueCount > 0
                        ? `Olá, ${c.studentName}! Identificamos ${c.overdueCount} boleto(s) vencido(s) (R$ ${c.overdueAmount.toFixed(
                            2
                          )}). Podemos ajudar com o PIX para regularização?`
                        : `Olá, ${c.studentName}! Lembrete antecipado do seu próximo vencimento para evitar atrasos.`,
                  });
                  return (
                    <div
                      key={c.studentId}
                      className="bg-white border border-amber-200/80 rounded-xl p-3 flex items-start justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-bold text-slate-900 truncate">{c.studentName}</p>
                        <p className="text-[11px] text-rose-700 font-semibold">
                          {c.overdueCount > 0
                            ? `${c.overdueCount} atraso(s) em aberto (R$ ${c.overdueAmount.toFixed(2)})`
                            : c.enrollmentIsOverdue
                            ? 'Matrícula passou do prazo'
                            : `Pagou ${c.paidLateCount}x atrasado (média +${c.avgDelayDaysPaidLate}d)`}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Cobrar {c.recommendedAdvanceDays}d antes do vencimento
                        </p>
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                            title="Cobrar no WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {c.currentBillet && (
                          <button
                            type="button"
                            onClick={() => onOpenBillet(c.currentBillet!)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-700"
                            title="Ver boleto e histórico"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Top Filter Bar */}
          <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-indigo-600" />
                  Boletos (Leitura &amp; Acompanhamento)
                </h3>
                <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                  <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  Os boletos não são emitidos no sistema. Use esta tela para acompanhar histórico, dar check nos meses já pagos e registrar matrícula.
                </p>
              </div>

              <div className="inline-flex bg-slate-100 p-1 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => setBilletViewMode('clientes')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition ${
                    billetViewMode === 'clientes'
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Por Cliente (Atual + Histórico)
                </button>
                <button
                  type="button"
                  onClick={() => setBilletViewMode('boletos')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition ${
                    billetViewMode === 'boletos'
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Todos os Boletos ({billets.length})
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(
                  [
                    { id: 'Todos', label: 'Todos' },
                    { id: 'Vencido', label: 'Atrasados' },
                    { id: 'Recorrente', label: 'Atraso Recorrente' },
                    { id: 'MatriculaPendente', label: 'Matrícula Pendente' },
                    { id: 'Aberto', label: 'A Vencer' },
                    { id: 'Pago', label: 'Em Dia / Pagos' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setBilletFilter(item.id)}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                      billetFilter === item.id
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72 text-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                <input
                  type="text"
                  placeholder="Buscar aluno, CPF, turma ou mês..."
                  value={billetSearch}
                  onChange={(e) => setBilletSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* VIEW A: POR CLIENTE (ATUAL + RESUMO DE HISTÓRICO) */}
          {billetViewMode === 'clientes' ? (
            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden text-xs">
              <div className="overflow-x-auto subtle-scrollbar">
                <table className="w-full min-w-[900px] text-left">
                  <thead className="bg-slate-100 text-slate-700 text-[10px] uppercase font-bold tracking-wider">
                    <tr>
                      <th className="p-3.5">Cliente / Aluno</th>
                      <th className="p-3.5">Matrícula</th>
                      <th className="p-3.5">Boleto Atual</th>
                      <th className="p-3.5 text-center">Atrasos</th>
                      <th className="p-3.5">Hábito de Pagamento</th>
                      <th className="p-3.5 text-center">Curva ABC</th>
                      <th className="p-3.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredClientProfiles.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-400">
                          Nenhum cliente encontrado com este filtro.
                        </td>
                      </tr>
                    ) : (
                      filteredClientProfiles.map((c) => {
                        const waUrl = buildWhatsappCollectionUrl({
                          phone: c.studentPhone,
                          studentName: c.studentName,
                          message:
                            c.overdueCount > 0
                              ? `Olá, ${c.studentName}! Identificamos ${c.overdueCount} boleto(s) em aberto totalizando R$ ${c.overdueAmount.toFixed(
                                  2
                                )}. Podemos regularizar via PIX?`
                              : `Olá, ${c.studentName}! Lembrete antecipado da sua mensalidade.`,
                        });
                        return (
                          <tr
                            key={c.studentId}
                            className={`transition ${
                              c.overdueCount > 0
                                ? 'bg-rose-50/25 hover:bg-rose-50/50'
                                : c.hasRecurringLateHabit
                                ? 'bg-amber-50/25 hover:bg-amber-50/50'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="p-3.5">
                              <p className="font-bold text-slate-900">{c.studentName}</p>
                              <p className="text-[11px] text-slate-500">
                                {c.courseName || '—'} · {c.className || 'Sem turma'}
                              </p>
                            </td>

                            <td className="p-3.5">
                              {c.enrollmentStatus === 'Pago' ? (
                                <div>
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Paga{c.enrollmentPaymentMethod ? ` · ${c.enrollmentPaymentMethod}` : ''}
                                  </span>
                                  {c.enrollmentPaidDate && (
                                    <p className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                                      {formatDateBRL(c.enrollmentPaidDate)}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  {c.enrollmentIsOverdue ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                                      <AlertTriangle className="w-3 h-3" />
                                      Passou do prazo
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                                      <Clock className="w-3 h-3" />
                                      Agendada
                                    </span>
                                  )}
                                  {c.enrollmentDueDate && (
                                    <p
                                      className={`text-[10px] tabular-nums ${
                                        c.enrollmentIsOverdue ? 'text-rose-600' : 'text-slate-500'
                                      }`}
                                    >
                                      {formatDateBRL(c.enrollmentDueDate)}
                                    </p>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenEnrollmentPay(
                                        c.studentId,
                                        c.studentName,
                                        c.enrollmentAmount
                                      )
                                    }
                                    className="px-2 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold transition inline-flex items-center gap-1"
                                  >
                                    <Check className="w-2.5 h-2.5" />
                                    <span>Pagar Matr.</span>
                                  </button>
                                </div>
                              )}
                            </td>

                            <td className="p-3.5">
                              {c.currentBillet ? (
                                <div>
                                  <p className="font-bold text-slate-900">
                                    {c.currentBillet.referenceMonth} · R${' '}
                                    <span className="font-mono tabular-nums">
                                      {c.currentBillet.amount.toFixed(2)}
                                    </span>
                                  </p>
                                  <p className="text-[10px] text-slate-500 tabular-nums">
                                    Venc.: {formatDateBRL(c.currentBillet.dueDate)} ·{' '}
                                    {c.currentBillet.status}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-slate-400">Sem boletos</span>
                              )}
                            </td>

                            <td className="p-3.5 text-center">
                              {c.overdueCount > 0 ? (
                                <div>
                                  <span className="inline-block px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px] tabular-nums">
                                    {c.overdueCount} em aberto
                                  </span>
                                  <p className="text-[10px] text-rose-700 font-mono mt-0.5 tabular-nums">
                                    R$ {c.overdueAmount.toFixed(2)}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-emerald-700 font-semibold text-[11px]">
                                  0 atrasos
                                </span>
                              )}
                            </td>

                            <td className="p-3.5">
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

                            <td className="p-3.5 text-center">
                              <div className="inline-flex flex-col items-center">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    c.abcClass === 'A'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : c.abcClass === 'B'
                                      ? 'bg-indigo-100 text-indigo-800'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  Classe {c.abcClass}
                                </span>
                                <span className="text-[10px] font-mono text-slate-500 mt-0.5 tabular-nums">
                                  {c.punctualityScore} pts
                                </span>
                              </div>
                            </td>

                            <td className="p-3.5 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5">
                                {waUrl && (c.overdueCount > 0 || c.hasRecurringLateHabit) && (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition"
                                    title="Cobrar antecipadamente no WhatsApp"
                                  >
                                    <MessageCircle className="w-4 h-4" />
                                  </a>
                                )}
                                {c.currentBillet && c.currentBillet.status !== 'Pago' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setWriteOffBilletTarget(c.currentBillet!);
                                      setWriteOffAmount(c.currentBillet!.amount);
                                    }}
                                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs inline-flex items-center gap-1 transition"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Baixar</span>
                                  </button>
                                )}
                                {c.currentBillet && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenBillet(c.currentBillet!)}
                                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-medium text-xs inline-flex items-center gap-1 transition"
                                  >
                                    <History className="w-3.5 h-3.5" />
                                    <span>Boleto &amp; Hist.</span>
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
            </div>
          ) : (
            /* VIEW B: LISTA INDIVIDUAL DE BOLETOS */
            <div className="space-y-3">
              {/* Batch selection toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <p className="text-[11px] text-slate-500">
                  Selecione vários boletos anteriores já pagos e dê um único check de confirmação.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {unpaidPastFilteredBillets.length > 0 && (
                    <button
                      type="button"
                      onClick={handleSelectPastPendingFiltered}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-indigo-50 hover:border-indigo-300 text-slate-700 hover:text-indigo-800 font-semibold text-[11px] inline-flex items-center gap-1.5 transition"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Selecionar anteriores pendentes ({unpaidPastFilteredBillets.length})</span>
                    </button>
                  )}
                  {selectedActiveCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedBilletIds([])}
                      className="px-2.5 py-1.5 rounded-lg text-slate-500 hover:bg-slate-200 font-medium text-[11px] transition"
                    >
                      Limpar seleção
                    </button>
                  )}
                </div>
              </div>

              {selectedActiveCount > 0 && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 text-emerald-950 font-bold tabular-nums">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {selectedActiveCount} boleto(s) selecionado(s) · R${' '}
                      {selectedBilletsAmount.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={batchMethod}
                      onChange={(e) => setBatchMethod(e.target.value as any)}
                      className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="Boleto">Forma: Boleto</option>
                      <option value="Pix">Forma: Pix</option>
                      <option value="Débito">Forma: Débito</option>
                      <option value="Crédito">Forma: Crédito</option>
                      <option value="Dinheiro">Forma: Dinheiro</option>
                    </select>

                    <select
                      value={batchDateMode}
                      onChange={(e) => setBatchDateMode(e.target.value as any)}
                      className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="due_date">Na data do vencimento (mantém ABC)</option>
                      <option value="today">Data de hoje</option>
                      <option value="custom">Data específica</option>
                    </select>

                    {batchDateMode === 'custom' && (
                      <input
                        type="date"
                        value={batchCustomDate}
                        onChange={(e) => setBatchCustomDate(e.target.value)}
                        className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    )}

                    <button
                      type="button"
                      onClick={handleConfirmBatchWriteOff}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1.5 shadow-2xs transition"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Marcar {selectedActiveCount} como Pagos</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden text-xs">
                <div className="overflow-x-auto subtle-scrollbar">
                  <table className="w-full min-w-[880px] text-left">
                    <thead className="bg-slate-100 text-slate-700 text-[10px] uppercase font-bold tracking-wider">
                      <tr>
                        <th className="p-3 w-10 text-center">
                          {unpaidFilteredBillets.length > 0 && (
                            <input
                              type="checkbox"
                              checked={allUnpaidFilteredSelected}
                              onChange={handleToggleAllUnpaidFiltered}
                              aria-label="Selecionar todos os boletos pendentes"
                              className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            />
                          )}
                        </th>
                        <th className="p-3.5">Aluno Pagador</th>
                        <th className="p-3.5">Mês Ref.</th>
                        <th className="p-3.5">Vencimento</th>
                        <th className="p-3.5">Valor</th>
                        <th className="p-3.5">Status / Atrasos Cliente</th>
                        <th className="p-3.5">Pagamento / Hábito</th>
                        <th className="p-3.5 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredBillets.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="p-8 text-center text-slate-400">
                            Nenhum boleto encontrado com este filtro.
                          </td>
                        </tr>
                      ) : (
                        filteredBillets.map((b) => {
                          const prof = clientProfileMap.get(b.studentId);
                          const canCheck = b.status !== 'Pago' && b.status !== 'Cancelado';
                          const isChecked = selectedBilletIds.includes(b.id);
                          return (
                            <tr
                              key={b.id}
                              className={`transition ${
                                isChecked ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="p-3 text-center">
                                {canCheck ? (
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleBilletSelection(b.id)}
                                    aria-label={`Selecionar boleto ${b.studentName} ${b.referenceMonth}`}
                                    className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                  />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 inline-block" />
                                )}
                              </td>
                              <td className="p-3.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="font-bold text-slate-900">{b.studentName}</p>
                                  {prof && (
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                        prof.abcClass === 'A'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : prof.abcClass === 'B'
                                          ? 'bg-indigo-100 text-indigo-800'
                                          : 'bg-slate-200 text-slate-700'
                                      }`}
                                    >
                                      ABC: {prof.abcClass}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  CPF: {b.studentCpf} • {b.className}
                                  {prof && (
                                    <>
                                      {' • '}
                                      <span
                                        className={
                                          prof.enrollmentStatus === 'Pago'
                                            ? 'text-emerald-700 font-semibold'
                                            : prof.enrollmentIsOverdue
                                            ? 'text-rose-700 font-semibold'
                                            : 'text-indigo-700 font-semibold'
                                        }
                                      >
                                        Matr. {prof.enrollmentIsOverdue ? 'Vencida' : prof.enrollmentStatus}
                                        {prof.enrollmentStatus === 'Pago' && prof.enrollmentPaymentMethod
                                          ? ` (${prof.enrollmentPaymentMethod})`
                                          : ''}
                                      </span>
                                    </>
                                  )}
                                </p>
                              </td>

                              <td className="p-3.5 font-semibold text-slate-800">
                                {b.referenceMonth}
                              </td>

                              <td className="p-3.5 font-mono tabular-nums">
                                {formatDateBRL(b.dueDate)}
                              </td>

                              <td className="p-3.5 font-bold text-slate-900 text-sm font-mono tabular-nums">
                                R$ {b.amount.toFixed(2)}
                              </td>

                              <td className="p-3.5 space-y-1">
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
                                {prof && prof.overdueCount > 0 && (
                                  <p className="text-[10px] font-bold text-rose-700 tabular-nums">
                                    {prof.overdueCount} boleto(s) em atraso
                                  </p>
                                )}
                              </td>

                              <td className="p-3.5 text-slate-600">
                                {b.paidDate ? (
                                  <span className="text-emerald-700 font-medium font-mono tabular-nums block">
                                    {formatDateBRL(b.paidDate)} via {b.paymentMethod}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 block">Em aberto</span>
                                )}
                                {prof?.hasRecurringLateHabit && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 mt-0.5">
                                    <AlertTriangle className="w-3 h-3" />
                                    Costuma atrasar
                                  </span>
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
                                      <span>Baixar</span>
                                    </button>
                                  )}
                                  <button
                                    onClick={() => onOpenBillet(b)}
                                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-medium text-xs flex items-center space-x-1 transition"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>{b.status === 'Pago' ? 'Espelho & Hist.' : 'Boleto & Hist.'}</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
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
              <h3 className="font-bold text-sm">Confirmar Pagamento (Acompanhamento)</h3>
              <button onClick={() => setWriteOffBilletTarget(null)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-indigo-50 rounded-xl border border-indigo-100">
                <p className="font-bold text-slate-900">{writeOffBilletTarget.studentName}</p>
                <p className="text-slate-600">Ref: {writeOffBilletTarget.referenceMonth} • Vencimento: {writeOffBilletTarget.dueDate}</p>
                <p className="font-bold text-indigo-700 font-mono text-sm mt-1">Valor: R$ {writeOffBilletTarget.amount.toFixed(2)}</p>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Método de Recebimento (mensalidades geralmente são Boleto)</label>
                <select
                  value={writeOffMethod}
                  onChange={(e) => setWriteOffMethod(e.target.value as any)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none font-semibold"
                >
                  <option value="Boleto">Boleto Bancário (Mensalidade)</option>
                  <option value="Pix">Pix / QR Code Instantâneo</option>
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
                  Confirmar Pagamento
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Enrollment Payment Modal (Pix, Débito, Crédito, Dinheiro) */}
      {enrollmentPayTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-indigo-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm">Registrar Pagamento da Matrícula</h3>
              <button
                type="button"
                onClick={() => setEnrollmentPayTarget(null)}
                className="text-indigo-200 hover:text-white"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleConfirmEnrollmentPay} className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-indigo-50 rounded-xl border border-indigo-100">
                <p className="font-bold text-slate-900">{enrollmentPayTarget.studentName}</p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Matrículas geralmente são pagas via Pix, Débito, Crédito ou Dinheiro (enquanto mensalidades são boletos).
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Forma de Pagamento
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['Pix', 'Débito', 'Crédito', 'Dinheiro'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setEnrollmentMethod(opt)}
                      className={`py-2 px-1 rounded-xl border text-xs font-bold transition ${
                        enrollmentMethod === opt
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Valor Pago (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={enrollmentAmount}
                    onChange={(e) => setEnrollmentAmount(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none font-bold text-slate-900 font-mono focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Data do Pagamento
                  </label>
                  <input
                    type="date"
                    value={enrollmentPaidDate}
                    onChange={(e) => setEnrollmentPaidDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none text-slate-900 focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEnrollmentPayTarget(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-xs"
                >
                  Confirmar Matrícula
                </button>
              </div>
            </form>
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

