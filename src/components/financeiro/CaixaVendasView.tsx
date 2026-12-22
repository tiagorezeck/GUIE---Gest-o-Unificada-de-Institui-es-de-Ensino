import React, { useState, useMemo } from 'react';
import { useSchoolStore } from '../../services/store';
import {
  DollarSign,
  ShoppingCart,
  TrendingDown,
  FileText,
  Receipt,
  Search,
  Plus,
  Minus,
  Trash2,
  UserPlus,
  QrCode,
  CreditCard,
  Banknote,
  CheckCircle,
  AlertTriangle,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  ArrowDownLeft,
  ArrowRightLeft,
  Mic,
  Sparkles,
  RefreshCw,
  Send,
  Eye,
  Check,
  X,
  Building,
  TrendingUp,
  Folder,
  Calendar,
  Layers,
  Phone,
  MessageSquare,
  Edit2,
  MoreVertical,
  Package,
  Wrench,
  GraduationCap,
  History,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Billet, Transaction, Student } from '../../types';
import { CarlosLaunchModal } from './CarlosLaunchModal';
import { BilletModal } from '../shared/BilletModal';
import { computeClientsAbcCurve } from '../../utils/paymentAbcEngine';

export interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
  code?: string;
}

export function CaixaVendasView() {
  const store = useSchoolStore();

  // Top Tabs: 'pdv' (Vendas), 'despesas' (Lançar Conta), 'boletos' (Boletos), 'fluxo' (Lançamentos)
  const [tab, setTab] = useState<'pdv' | 'despesas' | 'boletos' | 'fluxo'>('fluxo');

  // Carlos Launch Modal
  const [carlosModalOpen, setCarlosModalOpen] = useState(false);
  const [carlosModalStep, setCarlosModalStep] = useState<'input' | 'review'>('review');
  const [carlosModalType, setCarlosModalType] = useState<'saida' | 'entrada' | 'transferencia'>('saida');

  // PDV / Cart State
  const [carrinho, setCarrinho] = useState<
    Array<{ id: string; name: string; qty: number; price: number; type: string }>
  >([]);
  const [buscaProduto, setBuscaProduto] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [formaPagamento, setFormaPagamento] = useState<'dinheiro' | 'pix' | 'debito' | 'credito' | 'boleto'>('pix');
  const [valorRecebido, setValorRecebido] = useState<number>(0);
  const [desconto, setDesconto] = useState<number>(0);
  const [tipoDesconto, setTipoDesconto] = useState<'valor' | 'porcentagem'>('valor');
  const [parcelas, setParcelas] = useState(1);
  const [taxaCartao, setTaxaCartao] = useState<number>(0);

  // Modals State
  const [showPixModal, setShowPixModal] = useState(false);
  const [writeOffTarget, setWriteOffTarget] = useState<Billet | null>(null);
  const [writeOffMethod, setWriteOffMethod] = useState<'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro'>('Pix');
  const [writeOffAmount, setWriteOffAmount] = useState<number>(0);

  // Setor de Cobranças Modal
  const [collectionTarget, setCollectionTarget] = useState<Billet | null>(null);
  const [collectionNote, setCollectionNote] = useState('');

  // Lançamentos (Fluxo Contínuo) Sub-Filters
  const [buscaFluxo, setBuscaFluxo] = useState('');
  const [filtroTipoFluxo, setFiltroTipoFluxo] = useState<'tudo' | 'receitas' | 'despesas' | 'transferencias'>('tudo');
  const [filtroPeriodoFluxo, setFiltroPeriodoFluxo] = useState<'tudo' | 'hoje' | '7dias' | 'mes_atual' | 'periodo'>('tudo');
  const [filtroStatusFluxo, setFiltroStatusFluxo] = useState<'todos' | 'realizado' | 'previsto'>('todos');

  // Lançar Conta Sub-Filters
  const [buscaContas, setBuscaContas] = useState('');
  const [filtroTipoContas, setFiltroTipoContas] = useState<'pagar' | 'avulsas' | 'transferencias'>('pagar');
  const [filtroStatusContas, setFiltroStatusContas] = useState<'todos' | 'realizado' | 'previsto'>('todos');

  // Boletos Sub-Filters
  const [buscaBoletos, setBuscaBoletos] = useState('');
  const [filtroStatusBoletos, setFiltroStatusBoletos] = useState<
    'abertos' | 'todos' | 'atrasados' | 'pagos' | 'recorrente'
  >('abertos');
  const [historyModalBillet, setHistoryModalBillet] = useState<Billet | null>(null);

  const todayStr = new Date().toISOString().split('T')[0];

  const clientsAbcBoletos = useMemo(
    () =>
      computeClientsAbcCurve({
        students: store.students || [],
        billets: store.billets || [],
        contracts: store.contracts || [],
        referenceDate: todayStr,
      }),
    [store.students, store.billets, store.contracts, todayStr]
  );

  const boletosProfileMap = useMemo(() => {
    const m = new Map<string, (typeof clientsAbcBoletos.items)[number]>();
    clientsAbcBoletos.items.forEach((c) => m.set(c.studentId, c));
    return m;
  }, [clientsAbcBoletos.items]);

  // Products catalog
  const catalogProducts: Product[] = useMemo(() => {
    return [
      { id: 'p1', name: 'Apostila Informática Básica v2', price: 45.0, stock: 30, code: '7891001' },
      { id: 'p2', name: 'Livro Programação Python para Iniciantes', price: 89.9, stock: 15, code: '7891002' },
      { id: 'p3', name: 'Caderno de Exercícios Excel Avançado', price: 35.0, stock: 50, code: '7891003' },
      { id: 'p4', name: 'Camiseta Oficial Escola (Tamanho M)', price: 49.9, stock: 20, code: '7891004' },
      { id: 'p5', name: 'Fone de Ouvido c/ Microfone USB', price: 79.9, stock: 12, code: '7891005' },
      { id: 'p6', name: 'Kit Canetas & Material Escolar', price: 25.0, stock: 40, code: '7891006' },
    ];
  }, []);

  const filteredProducts = catalogProducts.filter((p) =>
    p.name.toLowerCase().includes(buscaProduto.toLowerCase()) || p.code?.includes(buscaProduto)
  );

  // Cart Subtotals
  const subtotal = useMemo(() => carrinho.reduce((s, i) => s + i.qty * i.price, 0), [carrinho]);
  const valorDesconto = useMemo(() => {
    if (tipoDesconto === 'valor') return desconto;
    return (subtotal * desconto) / 100;
  }, [subtotal, desconto, tipoDesconto]);

  const totalBase = Math.max(0, subtotal - valorDesconto);
  const totalFinal = useMemo(() => {
    if (formaPagamento === 'credito' && taxaCartao > 0) {
      return totalBase * (1 + taxaCartao / 100);
    }
    return totalBase;
  }, [totalBase, formaPagamento, taxaCartao]);

  const troco = useMemo(() => {
    if (formaPagamento === 'dinheiro' && valorRecebido > totalFinal) {
      return valorRecebido - totalFinal;
    }
    return 0;
  }, [formaPagamento, valorRecebido, totalFinal]);

  // Pix QR Code Payload
  const pixPayload = useMemo(() => {
    const chave = store.schoolInfo.phone || '00000000000';
    const nome = (store.schoolInfo.name || 'ESCOLA').substring(0, 25).toUpperCase();
    const cidade = (store.schoolInfo.city || 'CIDADE').substring(0, 15).toUpperCase();
    const valor = totalFinal.toFixed(2);
    return `00020126360014BR.GOV.BCB.PIX0114${chave}520400005303986540${valor}5802BR59${String(nome.length).padStart(2, '0')}${nome}60${String(cidade.length).padStart(2, '0')}${cidade}62070503***6304`;
  }, [store.schoolInfo, totalFinal]);

  // Unified Transactions Aggregator (Continuo Unificado)
  const unifiedTransactions = useMemo(() => {
    const list: Array<{
      id: string;
      date: string;
      time?: string;
      description: string;
      category: string;
      account: string;
      amount: number;
      type: 'receita' | 'despesa' | 'transferencia';
      status: 'Realizado' | 'Previsto';
      method: string;
      isBillet?: boolean;
    }> = [];

    // Store Transactions
    (store.transactions || []).forEach((t) => {
      list.push({
        id: t.id,
        date: t.date,
        time: '10:00',
        description: t.description,
        category: t.category,
        account: 'CAIXA GERAL',
        amount: t.amount,
        type: t.type === 'receita' ? 'receita' : 'despesa',
        status: t.status === 'Confirmado' ? 'Realizado' : 'Previsto',
        method: t.paymentMethod,
      });
    });

    // Paid Billets automatically in Cash Flow
    (store.billets || [])
      .filter((b) => b.status === 'Pago')
      .forEach((b) => {
        list.push({
          id: `billet-paid-${b.id}`,
          date: b.paidDate || b.dueDate,
          time: '14:30',
          description: `Mensalidade (${b.referenceMonth}) - ${b.studentName}`,
          category: 'RECEITAS COM MENSALIDADES',
          account: 'BANCO ITAÚ / PIX',
          amount: b.paidAmount || b.amount,
          type: 'receita',
          status: 'Realizado',
          method: b.paymentMethod || 'Pix',
          isBillet: true,
        });
      });

    // Sort descending by date
    list.sort((a, b) => b.date.localeCompare(a.date));
    return list;
  }, [store.transactions, store.billets]);

  // Filtered Continuous Cash Flow List
  const filteredCashFlow = useMemo(() => {
    return unifiedTransactions.filter((item) => {
      // Type filter
      if (filtroTipoFluxo === 'receitas' && item.type !== 'receita') return false;
      if (filtroTipoFluxo === 'despesas' && item.type !== 'despesa') return false;
      if (filtroTipoFluxo === 'transferencias' && item.type !== 'transferencia') return false;

      // Status filter
      if (filtroStatusFluxo === 'realizado' && item.status !== 'Realizado') return false;
      if (filtroStatusFluxo === 'previsto' && item.status !== 'Previsto') return false;

      // Period filter
      if (filtroPeriodoFluxo === 'hoje' && item.date !== todayStr) return false;
      if (filtroPeriodoFluxo === 'mes_atual') {
        const curMonth = todayStr.substring(0, 7);
        if (!item.date.startsWith(curMonth)) return false;
      }

      // Search term
      if (buscaFluxo.trim()) {
        const query = buscaFluxo.toLowerCase();
        const matchesDesc = item.description.toLowerCase().includes(query);
        const matchesCat = item.category.toLowerCase().includes(query);
        const matchesAccount = item.account.toLowerCase().includes(query);
        if (!matchesDesc && !matchesCat && !matchesAccount) return false;
      }

      return true;
    });
  }, [unifiedTransactions, filtroTipoFluxo, filtroStatusFluxo, filtroPeriodoFluxo, buscaFluxo, todayStr]);

  // Financial KPIs - Fluxo de Caixa
  const entradasRealizadas = useMemo(() => {
    return unifiedTransactions
      .filter((t) => t.type === 'receita' && t.status === 'Realizado')
      .reduce((sum, t) => sum + t.amount, 0);
  }, [unifiedTransactions]);

  const saidasRealizadas = useMemo(() => {
    return unifiedTransactions
      .filter((t) => t.type === 'despesa' && t.status === 'Realizado')
      .reduce((sum, t) => sum + t.amount, 0);
  }, [unifiedTransactions]);

  const saldoLiquido = entradasRealizadas - saidasRealizadas;

  const previstosPendentes = useMemo(() => {
    const openBilletsSum = (store.billets || [])
      .filter((b) => b.status === 'Aberto' || b.status === 'Vencido')
      .reduce((sum, b) => sum + b.amount, 0);

    const prevTxsSum = unifiedTransactions
      .filter((t) => t.status === 'Previsto')
      .reduce((sum, t) => sum + t.amount, 0);

    return openBilletsSum + prevTxsSum;
  }, [store.billets, unifiedTransactions]);

  // Financial KPIs - Lançar Conta
  const despesasPagar = useMemo(() => {
    return (store.transactions || []).filter((t) => t.type === 'despesa');
  }, [store.transactions]);

  const totalAPagar = useMemo(() => {
    return despesasPagar
      .filter((t) => t.status === 'Pendente')
      .reduce((s, t) => s + t.amount, 0);
  }, [despesasPagar]);

  const totalEmAtraso = useMemo(() => {
    return despesasPagar
      .filter((t) => t.status === 'Pendente' && t.date < todayStr)
      .reduce((s, t) => s + t.amount, 0);
  }, [despesasPagar, todayStr]);

  const totalReceberAvulsos = useMemo(() => {
    return (store.transactions || [])
      .filter((t) => t.type === 'receita' && t.category !== 'Mensalidades')
      .reduce((s, t) => s + t.amount, 0);
  }, [store.transactions]);

  // Filtered Contas List
  const filteredContas = useMemo(() => {
    return despesasPagar.filter((d) => {
      if (filtroStatusContas === 'realizado' && d.status !== 'Confirmado') return false;
      if (filtroStatusContas === 'previsto' && d.status !== 'Pendente') return false;
      if (buscaContas.trim()) {
        const q = buscaContas.toLowerCase();
        if (!d.description.toLowerCase().includes(q) && !d.category.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [despesasPagar, filtroStatusContas, buscaContas]);

  // Filtered Boletos List
  const openBilletsList = useMemo(() => {
    return (store.billets || []).filter((b) => {
      const isOverdue = b.dueDate < todayStr;
      const prof = boletosProfileMap.get(b.studentId);
      if (filtroStatusBoletos === 'abertos' && b.status !== 'Aberto' && b.status !== 'Vencido') return false;
      if (filtroStatusBoletos === 'atrasados' && (!isOverdue || b.status === 'Pago')) return false;
      if (filtroStatusBoletos === 'pagos' && b.status !== 'Pago') return false;
      if (filtroStatusBoletos === 'recorrente' && !prof?.hasRecurringLateHabit) return false;

      if (buscaBoletos.trim()) {
        const q = buscaBoletos.trim().toLowerCase();
        const qDigits = buscaBoletos.replace(/\D/g, '');
        const matchesName = (b.studentName || '').toLowerCase().includes(q);
        const matchesCpf =
          (b.studentCpf || '').toLowerCase().includes(q) ||
          (qDigits.length > 0 && (b.studentCpf || '').replace(/\D/g, '').includes(qDigits));
        const matchesRef = (b.referenceMonth || '').toLowerCase().includes(q);
        if (!matchesName && !matchesCpf && !matchesRef) return false;
      }
      return true;
    });
  }, [store.billets, filtroStatusBoletos, buscaBoletos, todayStr]);

  // Boletos KPIs
  const totalBoletosReceber = useMemo(() => {
    return (store.billets || [])
      .filter((b) => b.status === 'Aberto' || b.status === 'Vencido')
      .reduce((s, b) => s + b.amount, 0);
  }, [store.billets]);

  // Handlers
  const handleAddToCart = (p: Product) => {
    setCarrinho((prev) => {
      const exists = prev.find((i) => i.id === p.id);
      if (exists) {
        return prev.map((i) => (i.id === p.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { id: p.id, name: p.name, qty: 1, price: p.price, type: 'Material' }];
    });
  };

  const handleUpdateCartQty = (id: string, delta: number) => {
    setCarrinho((prev) =>
      prev
        .map((i) => {
          if (i.id === id) {
            const newQty = i.qty + delta;
            return newQty > 0 ? { ...i, qty: newQty } : null;
          }
          return i;
        })
        .filter(Boolean) as any
    );
  };

  const handleFinishSale = () => {
    if (carrinho.length === 0) return;

    const student = store.students.find((s) => s.id === selectedStudentId);
    const saleDesc = `Venda Balcão (${carrinho.length} itens) - ${student ? student.name : 'Consumidor Final'}`;

    store.addTransaction({
      type: 'receita',
      description: saleDesc,
      category: 'Venda de Material',
      amount: totalFinal,
      date: todayStr,
      status: 'Confirmado',
      paymentMethod: formaPagamento.toUpperCase(),
    });

    if (formaPagamento === 'pix') {
      setShowPixModal(true);
    } else {
      toast.success(`Venda concluída com sucesso! Valor total: R$ ${totalFinal.toFixed(2)}`);
    }

    setCarrinho([]);
    setDesconto(0);
    setValorRecebido(0);
    setSelectedStudentId('');
  };

  const handleConfirmBilletWriteOff = () => {
    if (!writeOffTarget) return;
    store.writeOffBillet(writeOffTarget.id, writeOffMethod, writeOffAmount || writeOffTarget.amount);
    setWriteOffTarget(null);
  };

  const openCarlosVoiceModal = () => {
    setCarlosModalStep('input');
    setCarlosModalType('saida');
    setCarlosModalOpen(true);
  };

  const openCarlosFormModal = (type: 'saida' | 'entrada' | 'transferencia' = 'saida') => {
    setCarlosModalStep('review');
    setCarlosModalType(type);
    setCarlosModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* TOP AREA BAR - EXACTLY LIKE SCREENSHOT */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 bg-orange-100 rounded-xl flex items-center justify-center text-orange-600 font-bold shadow-2xs">
            <DollarSign className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-black text-slate-900 tracking-tight">Caixa e Vendas</h1>
            <p className="text-[11px] text-slate-500">Venda, faturamento e controle</p>
          </div>
        </div>

        {/* 4 Action Sub-Tabs: Vendas, Lançar Conta, Boletos, Lançamentos */}
        <div className="flex items-center bg-slate-100/80 p-1 rounded-2xl border border-slate-200 space-x-1 overflow-x-auto subtle-scrollbar max-w-full">
          <button
            onClick={() => setTab('pdv')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 whitespace-nowrap ${
              tab === 'pdv'
                ? 'bg-white text-slate-900 shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5 text-slate-500" />
            <span>Vendas</span>
          </button>

          <button
            onClick={() => setTab('despesas')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 whitespace-nowrap ${
              tab === 'despesas'
                ? 'bg-white text-slate-900 shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5 text-rose-500" />
            <span>Lançar Conta</span>
          </button>

          <button
            onClick={() => setTab('boletos')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 whitespace-nowrap ${
              tab === 'boletos'
                ? 'bg-white text-slate-900 shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span>Boletos</span>
          </button>

          <button
            onClick={() => setTab('fluxo')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 whitespace-nowrap ${
              tab === 'fluxo'
                ? 'bg-white text-slate-900 shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Receipt className="w-3.5 h-3.5 text-slate-500" />
            <span>Lançamentos</span>
          </button>
        </div>
      </div>

      {/* VIEW 1: LANÇAR CONTA (TAB === 'despesas') */}
      {tab === 'despesas' && (
        <div className="space-y-4">
          {/* Header Banner */}
          <div className="p-4 bg-orange-50/60 border border-orange-200/80 rounded-2xl flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-orange-100 text-orange-600 rounded-xl flex items-center justify-center font-bold">
                <DollarSign className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-extrabold text-sm text-slate-900 uppercase tracking-tight">
                  LANÇAR CONTA & MOVIMENTAÇÕES FORA DO CAIXA
                </h2>
                <p className="text-xs text-slate-500">
                  Utilize o Card FIN para classificar despesas (Água SAAE, Luz, etc), entradas avulsas e transferências.
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={openCarlosVoiceModal}
                className="px-3.5 py-2 bg-white hover:bg-orange-50/80 text-orange-700 border border-orange-200 rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-2xs transition"
              >
                <Mic className="w-3.5 h-3.5 text-orange-500" />
                <span>Ditar / IA</span>
              </button>

              <button
                onClick={() => openCarlosFormModal('saida')}
                className="px-4 py-2 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white font-extrabold rounded-xl text-xs flex items-center space-x-1.5 shadow-sm transition uppercase tracking-wider"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>LANÇAR CONTA</span>
              </button>
            </div>
          </div>

          {/* 4 KPI Cards - Exact screenshot match */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <span>TOTAL A PAGAR</span>
                <ArrowDownRight className="w-3.5 h-3.5 text-rose-500" />
              </div>
              <p className="text-xl font-black text-slate-900 font-mono tabular-nums">
                R$ {totalAPagar.toFixed(2)}
              </p>
              <p className="text-[11px] text-slate-400">
                {despesasPagar.filter((t) => t.status === 'Pendente').length} contas pendentes
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <span>EM ATRASO</span>
                <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
              </div>
              <p className="text-xl font-black text-rose-600 font-mono tabular-nums">
                R$ {totalEmAtraso.toFixed(2)}
              </p>
              <p className="text-[11px] text-rose-600 font-medium">Atenção ao vencimento</p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <span>RECEBER (AVULSOS / APORTES)</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500" />
              </div>
              <p className="text-xl font-black text-emerald-600 font-mono tabular-nums">
                R$ {totalReceberAvulsos.toFixed(2)}
              </p>
              <p className="text-[11px] text-slate-400">Entradas fora de vendas</p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <span>TRANSFERÊNCIAS / SALDO</span>
                <ArrowRightLeft className="w-3.5 h-3.5 text-orange-500" />
              </div>
              <p className="text-xl font-black text-orange-600 font-mono tabular-nums">
                R$ 0.00
              </p>
              <p className="text-[11px] text-slate-400">Movimentações entre contas</p>
            </div>
          </div>

          {/* Sub-Filters Toolbar */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl max-w-full">
              <button
                onClick={() => setFiltroTipoContas('pagar')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 ${
                  filtroTipoContas === 'pagar'
                    ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <TrendingDown className="w-3 h-3" />
                <span>Contas a Pagar</span>
              </button>

              <button
                onClick={() => setFiltroTipoContas('avulsas')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 ${
                  filtroTipoContas === 'avulsas'
                    ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowUpRight className="w-3 h-3" />
                <span>Receitas Avulsas</span>
              </button>

              <button
                onClick={() => setFiltroTipoContas('transferencias')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 ${
                  filtroTipoContas === 'transferencias'
                    ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowRightLeft className="w-3 h-3" />
                <span>Transferências</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 min-w-[180px] sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Pesquisar contas..."
                  value={buscaContas}
                  onChange={(e) => setBuscaContas(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none"
                />
              </div>

              <select
                value={filtroStatusContas}
                onChange={(e) => setFiltroStatusContas(e.target.value as any)}
                className="p-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none"
              >
                <option value="todos">Status: Todos</option>
                <option value="realizado">Confirmado / Pago</option>
                <option value="previsto">Pendente</option>
              </select>

              <button
                onClick={() => openCarlosFormModal('saida')}
                className="px-3 py-1.5 bg-gradient-to-r from-orange-500 to-orange-600 text-white font-extrabold rounded-xl text-xs flex items-center gap-1 shadow-2xs uppercase tracking-wider"
              >
                <Plus className="w-3 h-3" />
                <span>LANÇAR CONTA</span>
              </button>
            </div>
          </div>

          {/* Table Contas */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs text-xs">
            <div className="overflow-x-auto subtle-scrollbar">
              <table className="w-full min-w-[680px] text-left">
              <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3">VENCIMENTO</th>
                  <th className="p-3">DESCRIÇÃO / FAVORECIDO</th>
                  <th className="p-3">PAGAMENTO / CONTA</th>
                  <th className="p-3 text-right">VALOR</th>
                  <th className="p-3">STATUS</th>
                  <th className="p-3 text-right">AÇÕES</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredContas.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400 font-medium">
                      Nenhuma conta encontrada com estes filtros.
                    </td>
                  </tr>
                ) : (
                  filteredContas.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition">
                      <td className="p-3 font-mono text-slate-600 font-medium flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>{new Date(c.date).toLocaleDateString('pt-BR')}</span>
                      </td>

                      <td className="p-3">
                        <p className="font-bold text-slate-900">{c.description}</p>
                        <span className="inline-block px-1.5 py-0.2 mt-0.5 rounded bg-orange-50 text-orange-700 text-[9px] font-black uppercase tracking-wider border border-orange-100">
                          {c.category}
                        </span>
                      </td>

                      <td className="p-3 text-slate-600">
                        <div className="flex items-center gap-1 text-[11px] font-bold text-slate-700">
                          <CreditCard className="w-3 h-3 text-slate-400" />
                          <span>{c.paymentMethod}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium">CAIXA INTERNO</span>
                      </td>

                      <td className="p-3 text-right font-black font-mono text-xs tabular-nums text-emerald-600">
                        R$ {c.amount.toFixed(2)}
                      </td>

                      <td className="p-3">
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-md font-bold text-[9px] uppercase">
                          {c.status === 'Confirmado' ? 'PAGO' : 'PREVISTO'}
                        </span>
                      </td>

                      <td className="p-3 text-right space-x-1.5 text-slate-400">
                        <button className="hover:text-slate-600 p-1">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button className="hover:text-rose-600 p-1">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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

      {/* VIEW 2: LANÇAMENTOS - FLUXO DE CAIXA CONTÍNUO UNIFICADO (TAB === 'fluxo') */}
      {tab === 'fluxo' && (
        <div className="space-y-4">
          {/* Header Banner - Exact match from Screenshot 4 */}
          <div className="p-4 bg-orange-50/60 border border-orange-200/80 rounded-2xl flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-orange-100 text-orange-600 rounded-xl flex items-center justify-center font-bold">
                <DollarSign className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h2 className="font-extrabold text-sm text-slate-900">
                    Fluxo de Caixa Contínuo
                  </h2>
                  <span className="px-1.5 py-0.2 bg-orange-200/80 text-orange-900 text-[9px] font-black rounded uppercase">
                    UNIFICADO
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Todas as entradas, vendas, despesas, OSs e transferências em ordem decrescente.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={openCarlosVoiceModal}
                className="px-3 py-1.5 bg-white hover:bg-orange-50 text-orange-700 border border-orange-200 rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-2xs transition"
              >
                <Mic className="w-3.5 h-3.5 text-orange-500" />
                <span>Ditar / IA</span>
              </button>

              <button
                onClick={() => openCarlosFormModal('saida')}
                className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center space-x-1 transition"
              >
                <Plus className="w-3 h-3" />
                <span>Lançar Conta</span>
              </button>

              <button
                onClick={() => openCarlosFormModal('entrada')}
                className="px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 rounded-xl text-xs font-bold flex items-center space-x-1 transition"
              >
                <Plus className="w-3 h-3" />
                <span>Receita Avulsa</span>
              </button>

              <button
                onClick={() => openCarlosFormModal('transferencia')}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center space-x-1 transition"
              >
                <ArrowRightLeft className="w-3 h-3" />
                <span>Transferência</span>
              </button>
            </div>
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <span>ENTRADAS REALIZADAS</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500" />
              </div>
              <p className="text-xl font-black text-emerald-600 font-mono tabular-nums">
                + R$ {entradasRealizadas.toFixed(2)}
              </p>
              <p className="text-[11px] text-slate-400">Vendas + OSs + Receitas</p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <span>SAÍDAS REALIZADAS</span>
                <ArrowDownRight className="w-3.5 h-3.5 text-rose-500" />
              </div>
              <p className="text-xl font-black text-rose-600 font-mono tabular-nums">
                - R$ {saidasRealizadas.toFixed(2)}
              </p>
              <p className="text-[11px] text-slate-400">Contas e Despesas Pagas</p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <span>SALDO LÍQUIDO</span>
                <Folder className="w-3.5 h-3.5 text-orange-500" />
              </div>
              <p
                className={`text-xl font-black font-mono tabular-nums ${
                  saldoLiquido >= 0 ? 'text-slate-900' : 'text-rose-600'
                }`}
              >
                R$ {saldoLiquido.toFixed(2)}
              </p>
              <p className="text-[11px] text-slate-400">Resultado Realizado</p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <span>PREVISTOS / PENDENTES</span>
                <Clock className="w-3.5 h-3.5 text-amber-500" />
              </div>
              <p className="text-xl font-black text-amber-600 font-mono tabular-nums">
                R$ {previstosPendentes.toFixed(2)}
              </p>
              <p className="text-[11px] text-slate-400">Contas e OSs a liquidar</p>
            </div>
          </div>

          {/* Sub-Filters Toolbar */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl max-w-full">
                <button
                  onClick={() => setFiltroTipoFluxo('tudo')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    filtroTipoFluxo === 'tudo'
                      ? 'bg-white text-slate-900 shadow-2xs font-extrabold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  $ Todos os Lançamentos
                </button>
                <button
                  onClick={() => setFiltroTipoFluxo('receitas')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                    filtroTipoFluxo === 'receitas'
                      ? 'bg-white text-slate-900 shadow-2xs font-extrabold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowUpRight className="w-3 h-3 text-emerald-500" />
                  <span>Vendas & Receitas</span>
                </button>
                <button
                  onClick={() => setFiltroTipoFluxo('despesas')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                    filtroTipoFluxo === 'despesas'
                      ? 'bg-white text-slate-900 shadow-2xs font-extrabold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowDownRight className="w-3 h-3 text-rose-500" />
                  <span>Contas & Despesas</span>
                </button>
                <button
                  onClick={() => setFiltroTipoFluxo('transferencias')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                    filtroTipoFluxo === 'transferencias'
                      ? 'bg-white text-slate-900 shadow-2xs font-extrabold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowRightLeft className="w-3 h-3 text-slate-500" />
                  <span>Transferências & Avulsos</span>
                </button>
              </div>

              {/* Time Period Pills */}
              <div className="flex flex-wrap items-center gap-1 max-w-full">
                {[
                  { id: 'tudo', label: 'Fluxo Contínuo (Tudo)' },
                  { id: 'hoje', label: 'Hoje' },
                  { id: '7dias', label: '7 Dias' },
                  { id: 'mes_atual', label: 'Mês Atual' },
                  { id: 'periodo', label: 'Período' },
                ].map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setFiltroPeriodoFluxo(p.id as any)}
                    className={`px-3 py-1.5 rounded-xl font-bold text-[11px] transition ${
                      filtroPeriodoFluxo === p.id
                        ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search Input & Status Filter */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Pesquisar lançamentos, clientes, categorias, contas..."
                  value={buscaFluxo}
                  onChange={(e) => setBuscaFluxo(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none"
                />
              </div>

              <select
                value={filtroStatusFluxo}
                onChange={(e) => setFiltroStatusFluxo(e.target.value as any)}
                className="p-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none"
              >
                <option value="todos">Status: Todos</option>
                <option value="realizado">Realizado</option>
                <option value="previsto">Previsto</option>
              </select>
            </div>
          </div>

          {/* Table Lançamentos */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs text-xs">
            <div className="overflow-x-auto subtle-scrollbar">
              <table className="w-full min-w-[700px] text-left">
              <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3">DATA & HORA</th>
                  <th className="p-3">DESCRIÇÃO / ORIGEM</th>
                  <th className="p-3">CONTA & PAGAMENTO</th>
                  <th className="p-3 text-right">VALOR</th>
                  <th className="p-3">STATUS</th>
                  <th className="p-3 text-right">AÇÕES</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCashFlow.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400 font-medium">
                      Nenhum lançamento encontrado.
                    </td>
                  </tr>
                ) : (
                  filteredCashFlow.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition">
                      <td className="p-3 font-mono text-slate-600 font-medium">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>{new Date(item.date).toLocaleDateString('pt-BR')}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 pl-5">{item.time || '10:00'}</span>
                      </td>

                      <td className="p-3">
                        <div className="flex items-center gap-1.5">
                          {item.type === 'receita' ? (
                            <ArrowUpRight className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          )}
                          <span className="font-bold text-slate-900">{item.description}</span>
                        </div>
                        <span className="inline-block px-1.5 py-0.2 mt-0.5 ml-5 rounded bg-orange-50 text-orange-700 text-[9px] font-black uppercase tracking-wider border border-orange-100">
                          {item.category}
                        </span>
                      </td>

                      <td className="p-3 text-slate-600">
                        <div className="flex items-center gap-1 text-[11px] font-bold text-slate-700">
                          <Building className="w-3 h-3 text-slate-400" />
                          <span>{item.account}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium">{item.method}</span>
                      </td>

                      <td
                        className={`p-3 text-right font-black font-mono text-xs tabular-nums ${
                          item.type === 'receita' ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {item.type === 'receita' ? '+ ' : '- '} R$ {item.amount.toFixed(2)}
                      </td>

                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-md font-bold text-[9px] uppercase ${
                            item.status === 'Realizado'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>

                      <td className="p-3 text-right space-x-1 text-slate-400">
                        <button className="hover:text-slate-600 p-1">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button className="hover:text-slate-600 p-1">
                          <MoreVertical className="w-3.5 h-3.5" />
                        </button>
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

      {/* VIEW 3: BOLETOS (TAB === 'boletos') */}
      {tab === 'boletos' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            <span>
              <strong>Somente leitura e acompanhamento:</strong> os boletos não são emitidos no sistema. Clique em <strong>Hist.</strong> para selecionar meses anteriores pagos em um único check ou registrar o pagamento da matrícula.
            </span>
          </div>
          {/* 4 KPI Cards - Exact match from Screenshot 5 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <span>AGUARDANDO PAGAMENTO</span>
                <Clock className="w-3.5 h-3.5 text-amber-500" />
              </div>
              <p className="text-xl font-black text-slate-900 font-mono tabular-nums">
                {openBilletsList.length} Boletos
              </p>
              <p className="text-[11px] text-slate-400">Em acompanhamento</p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <span>TOTAL A RECEBER</span>
                <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
              </div>
              <p className="text-xl font-black text-emerald-600 font-mono tabular-nums">
                R$ {totalBoletosReceber.toFixed(2)}
              </p>
              <p className="text-[11px] text-slate-400">Mensalidades a liquidar</p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-rose-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-rose-700 uppercase tracking-wider">
                <span>BOLETOS EM ATRASO</span>
                <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
              </div>
              <p className="text-xl font-black text-rose-700 font-mono tabular-nums">
                {clientsAbcBoletos.summary.totalOverdueBillets} Boletos
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                R$ {clientsAbcBoletos.summary.totalOverdueAmount.toFixed(2)} vencidos
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-amber-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-800 uppercase tracking-wider">
                <span>ATRASO RECORRENTE</span>
                <History className="w-3.5 h-3.5 text-amber-600" />
              </div>
              <p className="text-xl font-black text-amber-700 font-mono tabular-nums">
                {clientsAbcBoletos.summary.recurringLateClientsCount} Clientes
              </p>
              <p className="text-[11px] text-slate-500">
                Cobrar com antecedência
              </p>
            </div>
          </div>

          {/* Sub-Filters Toolbar */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl max-w-full">
              <button
                onClick={() => setFiltroStatusBoletos('abertos')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 ${
                  filtroStatusBoletos === 'abertos'
                    ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Prontas p/ Cobrar</span>
                <span className="px-1.5 py-0.2 bg-white/20 rounded-full text-[10px]">
                  {openBilletsList.length}
                </span>
              </button>

              <button
                onClick={() => setFiltroStatusBoletos('todos')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  filtroStatusBoletos === 'todos'
                    ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos os Boletos
              </button>

              <button
                onClick={() => setFiltroStatusBoletos('atrasados')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 ${
                  filtroStatusBoletos === 'atrasados'
                    ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Em Atraso</span>
              </button>

              <button
                onClick={() => setFiltroStatusBoletos('recorrente')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  filtroStatusBoletos === 'recorrente'
                    ? 'bg-amber-600 text-white shadow-2xs'
                    : 'text-amber-800 hover:bg-amber-50'
                }`}
              >
                Atraso Recorrente ({clientsAbcBoletos.summary.recurringLateClientsCount})
              </button>

              <button
                onClick={() => setFiltroStatusBoletos('pagos')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  filtroStatusBoletos === 'pagos'
                    ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Já Pagos
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar por aluno, CPF, turma..."
                value={buscaBoletos}
                onChange={(e) => setBuscaBoletos(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none"
              />
            </div>
          </div>

          {/* Table Boletos */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs text-xs">
            <div className="overflow-x-auto subtle-scrollbar">
              <table className="w-full min-w-[720px] text-left">
              <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3">BOLETO / SACADO</th>
                  <th className="p-3">ALUNO & CONTATO</th>
                  <th className="p-3">CURSO / TURMA</th>
                  <th className="p-3">VENCIMENTO</th>
                  <th className="p-3 text-right">VALOR TOTAL</th>
                  <th className="p-3">STATUS</th>
                  <th className="p-3 text-right">AÇÃO</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {openBilletsList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 font-medium">
                      Nenhum boleto encontrado com estes filtros.
                    </td>
                  </tr>
                ) : (
                  openBilletsList.map((b) => {
                    const isOverdue = b.dueDate < todayStr && b.status !== 'Pago';
                    const prof = boletosProfileMap.get(b.studentId);
                    return (
                      <tr
                        key={b.id}
                        className={`hover:bg-slate-50/80 transition ${isOverdue ? 'bg-rose-50/30' : ''}`}
                      >
                        <td className="p-3">
                          <span className="font-bold font-mono text-slate-900">
                            #{b.id.slice(0, 8)}
                          </span>
                          <p className="text-[10px] text-slate-400">Ref: {b.referenceMonth}</p>
                        </td>

                        <td className="p-3">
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
                                ABC {prof.abcClass}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400">
                            CPF: {b.studentCpf}
                            {prof && (
                              <>
                                {' · '}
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
                                </span>
                              </>
                            )}
                          </p>
                        </td>

                        <td className="p-3">
                          <span className="font-semibold text-slate-800">{b.courseName}</span>
                          <p className="text-[10px] text-slate-400">{b.className}</p>
                        </td>

                        <td className="p-3 font-mono font-medium text-slate-600">
                          {new Date(b.dueDate).toLocaleDateString('pt-BR')}
                        </td>

                        <td className="p-3 text-right font-black font-mono text-xs tabular-nums text-slate-900">
                          R$ {b.amount.toFixed(2)}
                        </td>

                        <td className="p-3 space-y-1">
                          {b.status === 'Pago' ? (
                            <span className="px-2 py-0.5 rounded-md font-bold text-[9px] bg-emerald-100 text-emerald-800 uppercase inline-flex items-center gap-1">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              PAGO
                            </span>
                          ) : isOverdue ? (
                            <span className="px-2 py-0.5 rounded-md font-bold text-[9px] bg-rose-100 text-rose-800 border border-rose-200 uppercase inline-flex items-center gap-1">
                              <AlertTriangle className="w-2.5 h-2.5 text-rose-600" />
                              <span>ATRASADO</span>
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md font-bold text-[9px] bg-amber-100 text-amber-800 uppercase">
                              PRONTA P/ COBRAR
                            </span>
                          )}
                          {prof && prof.overdueCount > 0 && (
                            <p className="text-[10px] font-bold text-rose-700 tabular-nums">
                              {prof.overdueCount} atraso(s) em aberto
                            </p>
                          )}
                          {prof?.hasRecurringLateHabit && (
                            <p className="text-[10px] font-semibold text-amber-700">
                              Costuma atrasar
                            </p>
                          )}
                        </td>

                        <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setHistoryModalBillet(b)}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 rounded-lg font-semibold text-xs inline-flex items-center gap-1 transition"
                            title="Ver boleto atual e todo o histórico de pagamento"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>Hist.</span>
                          </button>

                          {isOverdue && (
                            <button
                              onClick={() => {
                                setCollectionTarget(b);
                                setCollectionNote(
                                  `Olá ${b.studentName}, identificamos ${prof?.overdueCount || 1} pendência(s), incluindo o boleto do mês ${b.referenceMonth} vencido em ${new Date(b.dueDate).toLocaleDateString('pt-BR')} no valor de R$ ${b.amount.toFixed(2)}. Por favor, entre em contato para regularizar via PIX.`
                                );
                              }}
                              className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs shadow-2xs"
                            >
                              Cobranças
                            </button>
                          )}

                          {b.status !== 'Pago' && (
                            <button
                              onClick={() => {
                                setWriteOffTarget(b);
                                setWriteOffAmount(b.amount);
                              }}
                              className="px-3 py-1.5 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white font-extrabold rounded-lg text-xs shadow-2xs uppercase tracking-wider inline-flex items-center gap-1"
                            >
                              <span>FATURAR</span>
                              <span>→</span>
                            </button>
                          )}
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

      {/* VIEW 4: VENDAS (TAB === 'pdv') */}
      {tab === 'pdv' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          {/* Catalog Column */}
          <div className="lg:col-span-8 space-y-3">
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar produto por nome ou código..."
                  value={buscaProduto}
                  onChange={(e) => setBuscaProduto(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs hover:border-orange-300 transition space-y-2 flex flex-col justify-between"
                >
                  <div className="space-y-1">
                    <span className="text-[9px] text-orange-600 font-bold font-mono">CÓD: {p.code}</span>
                    <h4 className="font-bold text-slate-900 text-xs leading-snug">{p.name}</h4>
                    <p className="text-[10px] text-slate-400">Estoque: {p.stock} un</p>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-xs font-mono">R$ {p.price.toFixed(2)}</span>
                    <button
                      onClick={() => handleAddToCart(p)}
                      className="px-3 py-1 bg-gradient-to-r from-orange-500 to-orange-600 text-white font-bold rounded-lg shadow-2xs"
                    >
                      Adicionar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Cart Column */}
          <div className="lg:col-span-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <h3 className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                  <ShoppingCart className="w-3.5 h-3.5 text-orange-500" />
                  Carrinho de Vendas
                </h3>
                <span className="px-2 py-0.5 bg-orange-100 text-orange-800 rounded font-bold text-[10px]">
                  {carrinho.length} itens
                </span>
              </div>

              {/* Student Selector */}
              <div>
                <label className="block text-slate-500 font-semibold mb-1 text-[10px]">Cliente / Aluno</label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold outline-none text-xs"
                >
                  <option value="">Consumidor Final</option>
                  {store.students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.className})
                    </option>
                  ))}
                </select>
              </div>

              {/* Items List */}
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {carrinho.length === 0 ? (
                  <p className="text-slate-400 text-center py-6">Carrinho vazio</p>
                ) : (
                  carrinho.map((item) => (
                    <div
                      key={item.id}
                      className="p-2 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                    >
                      <div className="flex-1">
                        <p className="font-bold text-slate-800">{item.name}</p>
                        <p className="text-[10px] text-slate-400">R$ {item.price.toFixed(2)}</p>
                      </div>

                      <div className="flex items-center space-x-1.5">
                        <button
                          onClick={() => handleUpdateCartQty(item.id, -1)}
                          className="p-1 hover:bg-slate-200 rounded"
                        >
                          <Minus className="w-2.5 h-2.5" />
                        </button>
                        <span className="font-bold font-mono">{item.qty}</span>
                        <button
                          onClick={() => handleUpdateCartQty(item.id, 1)}
                          className="p-1 hover:bg-slate-200 rounded"
                        >
                          <Plus className="w-2.5 h-2.5" />
                        </button>
                        <span className="font-bold font-mono text-slate-900 w-14 text-right">
                          R$ {(item.qty * item.price).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Total and Checkout */}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="grid grid-cols-4 gap-1">
                {[
                  { id: 'pix', label: 'PIX', icon: QrCode },
                  { id: 'dinheiro', label: 'Dinheiro', icon: Banknote },
                  { id: 'debito', label: 'Débito', icon: CreditCard },
                  { id: 'credito', label: 'Crédito', icon: CreditCard },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFormaPagamento(f.id as any)}
                    className={`p-1.5 rounded-lg border text-[9px] font-bold flex flex-col items-center justify-center ${
                      formaPagamento === f.id
                        ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <f.icon className="w-3 h-3 mb-0.5" />
                    <span>{f.label}</span>
                  </button>
                ))}
              </div>

              <div className="p-2.5 bg-slate-900 text-white rounded-xl flex justify-between items-center">
                <span className="font-bold text-xs uppercase">TOTAL:</span>
                <span className="font-mono font-black text-sm text-emerald-400">
                  R$ {totalFinal.toFixed(2)}
                </span>
              </div>

              <button
                onClick={handleFinishSale}
                disabled={carrinho.length === 0}
                className="w-full py-2.5 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white font-extrabold rounded-xl text-xs uppercase tracking-wider disabled:opacity-40 shadow-sm"
              >
                Concluir Venda & Gerar Caixa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: CARLOS LAUNCH MODAL (FIN / DITAR / IA) */}
      <CarlosLaunchModal
        isOpen={carlosModalOpen}
        initialStep={carlosModalStep}
        defaultType={carlosModalType}
        onClose={() => setCarlosModalOpen(false)}
        onSaved={() => {
          setCarlosModalOpen(false);
        }}
      />

      {/* MODAL 2: BAIXA RÁPIDA DE BOLETO */}
      {writeOffTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-base text-slate-900">Dar Baixa no Boleto</h3>
              <button onClick={() => setWriteOffTarget(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 font-medium">
                <p className="font-bold">{writeOffTarget.studentName}</p>
                <p className="text-[11px]">
                  Ref: {writeOffTarget.referenceMonth} • Vencimento: {new Date(writeOffTarget.dueDate).toLocaleDateString('pt-BR')}
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Valor Recebido (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={writeOffAmount}
                  onChange={(e) => setWriteOffAmount(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-bold font-mono text-base outline-none focus:ring-2 focus:ring-orange-400"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Meio de Recebimento</label>
                <select
                  value={writeOffMethod}
                  onChange={(e) => setWriteOffMethod(e.target.value as any)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-bold"
                >
                  <option value="Pix">Pix / QR Code</option>
                  <option value="Dinheiro">Dinheiro em Espécie</option>
                  <option value="Cartão">Cartão de Débito/Crédito</option>
                  <option value="Boleto">Boleto Bancário</option>
                </select>
              </div>

              <div className="p-2.5 bg-orange-50 text-orange-950 rounded-xl border border-orange-200 text-[11px]">
                ⚡ <strong>Aviso:</strong> Ao confirmar, este boleto será marcado como <strong>Pago</strong> e entrará automaticamente no <strong>Fluxo de Caixa Unificado</strong>!
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button onClick={() => setWriteOffTarget(null)} className="px-4 py-2 border border-slate-300 rounded-xl">
                  Cancelar
                </button>
                <button
                  onClick={handleConfirmBilletWriteOff}
                  className="px-5 py-2 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white font-extrabold rounded-xl shadow-xs"
                >
                  Confirmar Recebimento
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: COBRANÇAS WHATSAPP */}
      {collectionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-rose-100 text-rose-600 rounded-xl">
                  <Phone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Setor de Cobranças</h3>
                  <p className="text-xs text-slate-500">Notificação de mensalidade em atraso</p>
                </div>
              </div>
              <button onClick={() => setCollectionTarget(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-900">
                <p className="font-bold">{collectionTarget.studentName}</p>
                <p className="text-[11px]">
                  Boleto Ref: {collectionTarget.referenceMonth} • Valor: R$ {collectionTarget.amount.toFixed(2)} • Vencido em {new Date(collectionTarget.dueDate).toLocaleDateString('pt-BR')}
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mensagem de Cobrança:</label>
                <textarea
                  rows={4}
                  value={collectionNote}
                  onChange={(e) => setCollectionNote(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-orange-400 font-medium text-xs"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button
                  onClick={() => setCollectionTarget(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl"
                >
                  Cancelar
                </button>
                <a
                  href={`https://wa.me/55${(collectionTarget as any).phone?.replace(/\D/g, '') || ''}?text=${encodeURIComponent(collectionNote)}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setCollectionTarget(null)}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs flex items-center space-x-1.5"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Enviar via WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: PIX QR CODE */}
      {showPixModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-xs w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4 animate-in fade-in zoom-in-95">
            <h3 className="font-bold text-base text-slate-900">Pagamento em PIX</h3>
            <p className="text-xs text-slate-500">Escaneie o QR Code abaixo para efetuar o pagamento</p>

            <div className="p-3 bg-white border border-slate-200 rounded-2xl inline-block shadow-inner">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(pixPayload)}`}
                alt="QR Code Pix"
                className="w-44 h-44 mx-auto"
              />
            </div>

            <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-100 text-emerald-900 font-bold font-mono text-sm">
              R$ {totalFinal.toFixed(2)}
            </div>

            <button
              onClick={() => setShowPixModal(false)}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs uppercase tracking-wider"
            >
              Concluído
            </button>
          </div>
        </div>
      )}

      {historyModalBillet && (
        <BilletModal
          billet={historyModalBillet}
          schoolInfo={store.schoolInfo}
          financialAccounts={store.financialAccounts}
          initialView="historico"
          onClose={() => setHistoryModalBillet(null)}
          onWriteOff={(bId, method, amt, contaId) =>
            store.writeOffBillet(bId, method, amt, contaId)
          }
        />
      )}
    </div>
  );
}
