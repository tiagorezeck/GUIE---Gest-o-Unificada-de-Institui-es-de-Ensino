import React, { useMemo, useState } from 'react';
import { useSchoolStore } from '../../services/store';
import { MetaVendedor, MetasGerais } from '../../types';
import {
  Target,
  Calendar as CalendarIcon,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  CalendarDays,
  Flame,
  Award,
  Zap,
  Users,
  User,
  GraduationCap,
  AlertTriangle,
  FileCheck,
  DollarSign,
  Plus,
  Trash2,
  Sliders,
  Divide,
  Percent,
  Check,
  ShieldAlert,
  ShieldCheck,
  HelpCircle,
  X,
  PhoneCall,
} from 'lucide-react';
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  getDay,
  addMonths,
  subMonths,
  isBefore,
  isSameDay,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';

const DEFAULT_VENDEDORES: MetaVendedor[] = [
  {
    id: 'mv-1',
    vendedorId: 'user-comercial',
    vendedorNome: 'Fabiana Mendes',
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100&h=100&fit=crop&crop=faces',
    metaValor: 35000,
    metaContratos: 15,
    metaProspects: 60,
    realizadoValor: 21800,
    realizadoContratos: 10,
    realizadoProspects: 48,
  },
  {
    id: 'mv-2',
    vendedorId: 'user-marketing',
    vendedorNome: 'Gabriel Pires',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces',
    metaValor: 30000,
    metaContratos: 12,
    metaProspects: 50,
    realizadoValor: 19400,
    realizadoContratos: 8,
    realizadoProspects: 42,
  },
  {
    id: 'mv-3',
    vendedorId: 'user-juliana',
    vendedorNome: 'Juliana Santos',
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100&h=100&fit=crop&crop=faces',
    metaValor: 20000,
    metaContratos: 8,
    metaProspects: 35,
    realizadoValor: 14200,
    realizadoContratos: 6,
    realizadoProspects: 29,
  },
];

const DEFAULT_METAS_GERAIS: MetasGerais = {
  taxaRetencaoAlvo: 95.0,
  taxaCancelamentoMax: 3.0,
  taxaInadimplenciaMax: 5.0,
  metaNovosContratos: 35,
  metaNovosProspects: 145,
  tetoDespesas: 52000,
};

export function DailySalesGoalsView() {
  const store = useSchoolStore();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [isEditingModalOpen, setIsEditingModalOpen] = useState(false);
  const [activeModalTab, setActiveModalTab] = useState<'vendedores' | 'gerais'>('vendedores');

  // Working days (Mon to Sat for schools)
  const diasTrabalhadosSemana = [1, 2, 3, 4, 5, 6];

  const diasDoMes = useMemo(
    () =>
      eachDayOfInterval({
        start: startOfMonth(currentMonth),
        end: endOfMonth(currentMonth),
      }),
    [currentMonth]
  );

  const diasUteisNoMes = useMemo(
    () =>
      diasDoMes.filter((dia) => {
        return diasTrabalhadosSemana.includes(getDay(dia));
      }),
    [diasDoMes]
  );

  const totalDiasUteis = Math.max(1, diasUteisNoMes.length);
  const periodoStr = format(currentMonth, 'yyyy-MM');

  // Load from store or default
  const metaFound = store.metasFinanceiras.find((m) => m.periodo === periodoStr);

  const metasVendedores: MetaVendedor[] = useMemo(() => {
    if (metaFound && metaFound.metasVendedores && metaFound.metasVendedores.length > 0) {
      return metaFound.metasVendedores;
    }
    return DEFAULT_VENDEDORES;
  }, [metaFound]);

  const metasGerais: MetasGerais = useMemo(() => {
    if (metaFound && metaFound.metasGerais) {
      return metaFound.metasGerais;
    }
    return DEFAULT_METAS_GERAIS;
  }, [metaFound]);

  // Total planned goal is composed by the sum of sellers
  const metaMensal = useMemo(() => {
    const somaVendedores = metasVendedores.reduce((sum, v) => sum + (v.metaValor || 0), 0);
    return somaVendedores > 0 ? somaVendedores : (metaFound ? metaFound.receitaAlvo : 85000);
  }, [metasVendedores, metaFound]);

  const metaDiariaOriginal = metaMensal / totalDiasUteis;

  const inicioMes = format(startOfMonth(currentMonth), 'yyyy-MM-dd');
  const fimMes = format(endOfMonth(currentMonth), 'yyyy-MM-dd');

  // Realized from billets and transactions in month
  const totalRealizado = useMemo(() => {
    const pagosBoletos = (store.billets || [])
      .filter((b) => b.status === 'Pago' && b.paymentDate && b.paymentDate >= inicioMes && b.paymentDate <= fimMes)
      .reduce((sum, b) => sum + (b.paidAmount || b.amount), 0);

    const txReceitas = (store.transactions || [])
      .filter((t) => t.type === 'receita' && t.date >= inicioMes && t.date <= fimMes)
      .reduce((sum, t) => sum + t.amount, 0);

    return Math.max(pagosBoletos, txReceitas);
  }, [store.billets, store.transactions, inicioMes, fimMes]);

  const pctAtingido = metaMensal > 0 ? (totalRealizado / metaMensal) * 100 : 0;

  // Passed working days
  const today = new Date();
  const diasPassados = diasUteisNoMes.filter((d) => isBefore(d, today) || isSameDay(d, today)).length;
  const diasRestantes = Math.max(0, totalDiasUteis - diasPassados);
  const saldoFaltante = Math.max(0, metaMensal - totalRealizado);
  const metaDiariaRestante = diasRestantes > 0 ? saldoFaltante / diasRestantes : 0;

  // Projected month-end result
  const projecaoFechamento = diasPassados > 0 ? (totalRealizado / diasPassados) * totalDiasUteis : totalRealizado;

  // Dynamic General Metas Actuals Calculation
  const generalActuals = useMemo(() => {
    const totalStudents = store.students.length || 1;
    const activeStudents = store.students.filter((s) => s.status === 'Ativo').length;
    const canceledStudents = store.students.filter((s) => s.status === 'Cancelado').length;

    const taxaRetencaoReal = Math.min(100, (activeStudents / totalStudents) * 100);
    const taxaCancelamentoReal = (canceledStudents / totalStudents) * 100;

    const totalBillets = store.billets.length || 1;
    const overdueBillets = store.billets.filter((b) => b.status === 'Vencido').length;
    const taxaInadimplenciaReal = (overdueBillets / totalBillets) * 100;

    const totalContratosReal = store.contracts.length;
    const totalProspectsReal = store.leads.length;

    return {
      taxaRetencaoReal,
      taxaCancelamentoReal,
      taxaInadimplenciaReal,
      totalContratosReal,
      totalProspectsReal,
    };
  }, [store.students, store.billets, store.contracts, store.leads]);

  // Modal Editing State
  const [modalMetaTotal, setModalMetaTotal] = useState<number>(metaMensal);
  const [modalVendedores, setModalVendedores] = useState<MetaVendedor[]>([]);
  const [modalMetasGerais, setModalMetasGerais] = useState<MetasGerais>(metasGerais);

  const handleOpenEditModal = () => {
    setModalMetaTotal(metaMensal);
    setModalVendedores(JSON.parse(JSON.stringify(metasVendedores)));
    setModalMetasGerais(JSON.parse(JSON.stringify(metasGerais)));
    setActiveModalTab('vendedores');
    setIsEditingModalOpen(true);
  };

  const handleDivideEqually = () => {
    if (modalVendedores.length === 0) return;
    const equalShare = Math.round(modalMetaTotal / modalVendedores.length);
    const updated = modalVendedores.map((v) => ({
      ...v,
      metaValor: equalShare,
    }));
    setModalVendedores(updated);
    toast.success(`Meta de R$ ${modalMetaTotal.toLocaleString('pt-BR')} dividida igualmente entre ${modalVendedores.length} vendedores!`);
  };

  const handleAddVendedor = () => {
    const newId = 'mv-' + Date.now();
    const newV: MetaVendedor = {
      id: newId,
      vendedorNome: `Novo Consultor ${modalVendedores.length + 1}`,
      metaValor: 15000,
      metaContratos: 6,
      metaProspects: 30,
      realizadoValor: 0,
      realizadoContratos: 0,
      realizadoProspects: 0,
    };
    setModalVendedores([...modalVendedores, newV]);
  };

  const handleRemoveVendedor = (id: string) => {
    setModalVendedores(modalVendedores.filter((v) => v.id !== id));
  };

  const handleSaveAllMetas = () => {
    const somaVendedores = modalVendedores.reduce((sum, v) => sum + (v.metaValor || 0), 0);
    const finalMetaTotal = somaVendedores > 0 ? somaVendedores : modalMetaTotal;

    store.saveMetaFinanceira({
      id: metaFound ? metaFound.id : `meta-${periodoStr}`,
      periodo: periodoStr,
      receitaAlvo: finalMetaTotal,
      despesaTeto: modalMetasGerais.tetoDespesas || finalMetaTotal * 0.6,
      lucroAlvo: finalMetaTotal * 0.4,
      margemEbitdaAlvo: 40,
      metasVendedores: modalVendedores,
      metasGerais: modalMetasGerais,
    });

    toast.success('Metas individuais por vendedor e metas gerais salvas com sucesso!');
    setIsEditingModalOpen(false);
  };

  const modalSomaVendedores = modalVendedores.reduce((sum, v) => sum + (v.metaValor || 0), 0);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Month Navigation & Action Banner */}
      <div className="flex flex-col sm:flex-row items-center justify-between bg-white border border-slate-200 p-6 rounded-3xl shadow-xs gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Target className="w-6 h-6 text-indigo-600" />
            <h2 className="text-xl font-black text-slate-900 tracking-tight">
              Metas, Fechamento e Produtividade da Equipe
            </h2>
          </div>
          <p className="text-xs text-slate-500 capitalize mt-0.5">
            {format(currentMonth, "MMMM 'de' yyyy", { locale: ptBR })} • Planejamento Comercial, Pedagógico e Financeiro
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center bg-slate-100 rounded-xl p-1 border border-slate-200">
            <button
              onClick={() => setCurrentMonth((prev) => subMonths(prev, 1))}
              className="p-2 hover:bg-white rounded-lg text-slate-700 transition"
              title="Mês Anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-xs font-bold font-mono text-slate-900 capitalize">
              {format(currentMonth, 'MMM/yyyy', { locale: ptBR })}
            </span>
            <button
              onClick={() => setCurrentMonth((prev) => addMonths(prev, 1))}
              className="p-2 hover:bg-white rounded-lg text-slate-700 transition"
              title="Próximo Mês"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={handleOpenEditModal}
            className="px-4 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition shadow-xs flex items-center gap-1.5 active:scale-95 cursor-pointer"
          >
            <Sliders className="w-4 h-4" />
            <span>Ajustar Metas (Gestor)</span>
          </button>
        </div>
      </div>

      {/* Main KPI Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Realizado */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-black uppercase tracking-wider">Faturado no Mês</span>
            <Award className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-black font-mono text-emerald-600 tabular-nums">
            R$ {totalRealizado.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </p>
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-bold text-indigo-600">{pctAtingido.toFixed(1)}% da meta</span>
            <span className="text-[11px] text-slate-400">
              Faltam R$ {saldoFaltante.toLocaleString('pt-BR', { minimumFractionDigits: 0 })}
            </span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden mt-2">
            <div
              className={`h-2 rounded-full ${pctAtingido >= 100 ? 'bg-emerald-500' : 'bg-indigo-600'}`}
              style={{ width: `${Math.min(100, pctAtingido)}%` }}
            />
          </div>
        </div>

        {/* Meta da Equipe Comercial */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-black uppercase tracking-wider">Meta Total da Equipe</span>
            <Target className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-black font-mono text-slate-900 tabular-nums">
            R$ {metaMensal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </p>
          <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
            <span>Composição:</span>
            <span className="font-semibold text-indigo-600">
              {metasVendedores.length} vendedores cadastrados
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Ritmo diário restante:</span>
            <span className="font-semibold text-amber-600 font-mono">
              R$ {metaDiariaRestante.toFixed(0)} / dia útil
            </span>
          </div>
        </div>

        {/* Dias Úteis e Ritmo */}
        <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 text-white rounded-3xl p-6 shadow-lg shadow-indigo-600/20 space-y-2">
          <div className="flex items-center justify-between text-indigo-200">
            <span className="text-[10px] font-black uppercase tracking-wider">Dias Úteis no Mês</span>
            <CalendarDays className="w-4 h-4 text-indigo-300" />
          </div>
          <p className="text-3xl font-black font-mono">{totalDiasUteis} Dias</p>
          <div className="flex items-center justify-between text-xs text-indigo-100 pt-2 border-t border-indigo-500/50">
            <span>Decorridos: {diasPassados} dias</span>
            <span className="font-bold">Restantes: {diasRestantes} dias</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-indigo-200 pt-1">
            <Flame className="w-3.5 h-3.5 text-amber-300" />
            <span>
              Projeção Fechamento: R$ {projecaoFechamento.toLocaleString('pt-BR', { minimumFractionDigits: 0 })}
            </span>
          </div>
        </div>
      </div>

      {/* METAS GERAIS & SETORIAIS DA INSTITUIÇÃO */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-indigo-600" />
              <h3 className="font-black text-slate-900 text-base">Metas Gerais por Setor & Função</h3>
            </div>
            <p className="text-xs text-slate-500">
              Acompanhamento de retenção pedagógica (Professores), taxa de cancelamento (Secretaria) e inadimplência (Financeiro).
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-400 bg-slate-50 px-3 py-1 rounded-full border border-slate-200">
            Alinhamento Institucional
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 1. Retenção de Alunos (Professores) */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-gradient-to-br from-emerald-50/50 to-white flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-500 uppercase text-[10px]">Professores / Coordenação</span>
                <span className="p-1 bg-emerald-100 text-emerald-700 rounded-lg">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
              </div>
              <h4 className="font-black text-slate-900 text-sm mt-1">Taxa de Retenção de Alunos</h4>
              <p className="text-[11px] text-slate-500">Permanência e assiduidade em sala</p>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Meta:</span>
                <span className="font-bold text-slate-900">≥ {metasGerais.taxaRetencaoAlvo}%</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Realizado:</span>
                <span className={`font-mono font-black text-sm ${generalActuals.taxaRetencaoReal >= metasGerais.taxaRetencaoAlvo ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {generalActuals.taxaRetencaoReal.toFixed(1)}%
                </span>
              </div>
              <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${generalActuals.taxaRetencaoReal >= metasGerais.taxaRetencaoAlvo ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                {generalActuals.taxaRetencaoReal >= metasGerais.taxaRetencaoAlvo ? '✓ Meta Atingida' : 'Abaixo da Meta'}
              </span>
            </div>
          </div>

          {/* 2. Taxa de Cancelamento (Secretaria / Atendimento) */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-gradient-to-br from-blue-50/50 to-white flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-500 uppercase text-[10px]">Secretaria / Atendimento</span>
                <span className="p-1 bg-blue-100 text-blue-700 rounded-lg">
                  <FileCheck className="w-3.5 h-3.5" />
                </span>
              </div>
              <h4 className="font-black text-slate-900 text-sm mt-1">Taxa de Cancelamentos</h4>
              <p className="text-[11px] text-slate-500">Evasão e rescisões de contrato</p>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Teto Máximo:</span>
                <span className="font-bold text-slate-900">≤ {metasGerais.taxaCancelamentoMax}%</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Realizado:</span>
                <span className={`font-mono font-black text-sm ${generalActuals.taxaCancelamentoReal <= metasGerais.taxaCancelamentoMax ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {generalActuals.taxaCancelamentoReal.toFixed(1)}%
                </span>
              </div>
              <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${generalActuals.taxaCancelamentoReal <= metasGerais.taxaCancelamentoMax ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                {generalActuals.taxaCancelamentoReal <= metasGerais.taxaCancelamentoMax ? '✓ Sob Controle' : '⚠ Excedeu Teto'}
              </span>
            </div>
          </div>

          {/* 3. Inadimplência (Financeiro) */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-gradient-to-br from-amber-50/50 to-white flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-500 uppercase text-[10px]">Financeiro / Cobrança</span>
                <span className="p-1 bg-amber-100 text-amber-700 rounded-lg">
                  <AlertTriangle className="w-3.5 h-3.5" />
                </span>
              </div>
              <h4 className="font-black text-slate-900 text-sm mt-1">Taxa de Inadimplência</h4>
              <p className="text-[11px] text-slate-500">Atrasos de boletos e mensalidades</p>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Teto Máximo:</span>
                <span className="font-bold text-slate-900">≤ {metasGerais.taxaInadimplenciaMax}%</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Realizado:</span>
                <span className={`font-mono font-black text-sm ${generalActuals.taxaInadimplenciaReal <= metasGerais.taxaInadimplenciaMax ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {generalActuals.taxaInadimplenciaReal.toFixed(1)}%
                </span>
              </div>
              <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${generalActuals.taxaInadimplenciaReal <= metasGerais.taxaInadimplenciaMax ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                {generalActuals.taxaInadimplenciaReal <= metasGerais.taxaInadimplenciaMax ? '✓ Inadimplência Saudável' : '⚠ Cobrança Prioritária'}
              </span>
            </div>
          </div>

          {/* 4. Novos Contratos & Alunos (Comercial) */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-gradient-to-br from-indigo-50/50 to-white flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-500 uppercase text-[10px]">Comercial & Vendas</span>
                <span className="p-1 bg-indigo-100 text-indigo-700 rounded-lg">
                  <Users className="w-3.5 h-3.5" />
                </span>
              </div>
              <h4 className="font-black text-slate-900 text-sm mt-1">Novas Matrículas do Mês</h4>
              <p className="text-[11px] text-slate-500">Soma de contratos da equipe</p>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Meta:</span>
                <span className="font-bold text-slate-900">{metasGerais.metaNovosContratos || 35} contratos</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Realizado:</span>
                <span className="font-mono font-black text-sm text-indigo-600">
                  {generalActuals.totalContratosReal} contratos
                </span>
              </div>
              <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">
                {Math.round((generalActuals.totalContratosReal / (metasGerais.metaNovosContratos || 35)) * 100)}% da meta
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* METAS INDIVIDUAIS POR VENDEDOR */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-600" />
              <h3 className="font-black text-slate-900 text-base">Metas Individuais por Vendedor / Consultor</h3>
            </div>
            <p className="text-xs text-slate-500">
              Distribuição e ritmo individual de cada consultor (Faturamento, Contratos e Prospects). A soma compõe a meta total da instituição.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold font-mono text-indigo-900 bg-indigo-50 px-3 py-1.5 rounded-xl border border-indigo-100">
              Soma: R$ {metaMensal.toLocaleString('pt-BR', { minimumFractionDigits: 0 })}
            </span>
          </div>
        </div>

        {/* Tabela de Vendedores */}
        <div className="border border-slate-200 rounded-2xl overflow-hidden text-xs">
          <div className="overflow-x-auto subtle-scrollbar">
            <table className="w-full min-w-[720px] text-left">
            <thead className="bg-slate-50 text-slate-600 text-[11px] uppercase font-bold tracking-wider border-b border-slate-200">
              <tr>
                <th className="p-3.5">Consultor / Vendedor</th>
                <th className="p-3.5 text-right">Meta Faturamento (R$)</th>
                <th className="p-3.5 text-right">Realizado (R$)</th>
                <th className="p-3.5 text-center">% Atingido</th>
                <th className="p-3.5 text-center">Meta Contratos</th>
                <th className="p-3.5 text-center">Meta Prospects</th>
                <th className="p-3.5 text-center">Taxa Conversão</th>
                <th className="p-3.5 text-center">Ritmo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {metasVendedores.map((v) => {
                const realizadoVal = v.realizadoValor || 0;
                const pctVal = v.metaValor > 0 ? (realizadoVal / v.metaValor) * 100 : 0;
                const contratosReal = v.realizadoContratos || 0;
                const prospectsReal = v.realizadoProspects || 0;
                const taxaConv = prospectsReal > 0 ? ((contratosReal / prospectsReal) * 100).toFixed(1) : '0.0';

                const pesoNaMeta = metaMensal > 0 ? ((v.metaValor / metaMensal) * 100).toFixed(0) : '0';

                return (
                  <tr key={v.id} className="hover:bg-slate-50/80 transition">
                    {/* Consultor */}
                    <td className="p-3.5">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={
                            v.avatar ||
                            `https://ui-avatars.com/api/?name=${encodeURIComponent(v.vendedorNome)}&background=4f46e5&color=fff`
                          }
                          alt={v.vendedorNome}
                          className="w-8 h-8 rounded-full object-cover border border-slate-200"
                        />
                        <div>
                          <p className="font-bold text-slate-900">{v.vendedorNome}</p>
                          <span className="text-[10px] text-slate-400 font-mono">
                            Representa {pesoNaMeta}% da meta total
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Meta Valor */}
                    <td className="p-3.5 text-right font-mono font-bold text-slate-900 text-sm">
                      R$ {v.metaValor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </td>

                    {/* Realizado Valor */}
                    <td className="p-3.5 text-right font-mono font-bold text-emerald-600 text-sm">
                      R$ {realizadoVal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </td>

                    {/* % Atingido + Barra */}
                    <td className="p-3.5 text-center">
                      <div className="inline-flex flex-col items-center w-24">
                        <span className={`text-[11px] font-bold ${pctVal >= 100 ? 'text-emerald-700' : 'text-indigo-700'}`}>
                          {pctVal.toFixed(1)}%
                        </span>
                        <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden mt-1">
                          <div
                            className={`h-1.5 rounded-full ${pctVal >= 100 ? 'bg-emerald-500' : 'bg-indigo-600'}`}
                            style={{ width: `${Math.min(100, pctVal)}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    {/* Meta Contratos */}
                    <td className="p-3.5 text-center font-mono">
                      <span className="font-bold text-slate-900">{contratosReal}</span>
                      <span className="text-slate-400 text-[11px]"> / {v.metaContratos}</span>
                    </td>

                    {/* Meta Prospects */}
                    <td className="p-3.5 text-center font-mono">
                      <span className="font-bold text-slate-900">{prospectsReal}</span>
                      <span className="text-slate-400 text-[11px]"> / {v.metaProspects}</span>
                    </td>

                    {/* Taxa Conversão */}
                    <td className="p-3.5 text-center font-mono font-bold text-slate-700">
                      {taxaConv}%
                    </td>

                    {/* Ritmo / Badge */}
                    <td className="p-3.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          pctVal >= 100
                            ? 'bg-emerald-100 text-emerald-800'
                            : pctVal >= 60
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {pctVal >= 100 ? 'Superou' : pctVal >= 60 ? 'No Ritmo' : 'Acelerar'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* MODAL DO GESTOR: AJUSTAR METAS (INDIVIDUAIS POR VENDEDOR & GERAIS) */}
      {isEditingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-8 animate-in fade-in zoom-in-95 flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="p-5 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-600 rounded-xl">
                  <Sliders className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-black text-base">Ajustar Metas & Distribuição da Equipe</h3>
                  <p className="text-xs text-indigo-200">
                    Defina metas individuais por vendedor e metas gerais da escola para {format(currentMonth, "MMMM 'de' yyyy", { locale: ptBR })}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsEditingModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="grid grid-cols-2 bg-slate-100 border-b border-slate-200 text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveModalTab('vendedores')}
                className={`py-3 flex items-center justify-center gap-2 border-b-2 transition ${
                  activeModalTab === 'vendedores'
                    ? 'border-indigo-600 text-indigo-600 bg-white'
                    : 'border-transparent text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Metas por Vendedor (Individuais)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModalTab('gerais')}
                className={`py-3 flex items-center justify-center gap-2 border-b-2 transition ${
                  activeModalTab === 'gerais'
                    ? 'border-indigo-600 text-indigo-600 bg-white'
                    : 'border-transparent text-slate-600 hover:bg-slate-200'
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                <span>Metas Gerais (Retenção, Cancelamento, Inadimplência)</span>
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1 text-xs">
              {activeModalTab === 'vendedores' && (
                <div className="space-y-5">
                  {/* Total distribution helper */}
                  <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div>
                      <span className="font-bold text-slate-900 block text-xs">Meta Total da Instituição</span>
                      <p className="text-[11px] text-slate-600">
                        A soma das metas individuais de cada vendedor deve compor este valor total.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <span className="absolute left-3 top-2 text-slate-400 font-mono text-xs">R$</span>
                        <input
                          type="number"
                          value={modalMetaTotal}
                          onChange={(e) => setModalMetaTotal(Number(e.target.value))}
                          className="pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 text-xs w-36 outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleDivideEqually}
                        className="px-3 py-1.5 bg-white hover:bg-indigo-600 hover:text-white border border-indigo-200 text-indigo-700 rounded-xl font-bold transition flex items-center gap-1 shadow-2xs"
                        title="Dividir Meta Total Igualmente entre Vendedores"
                      >
                        <Divide className="w-3.5 h-3.5" />
                        <span>Dividir Igualmente</span>
                      </button>
                    </div>
                  </div>

                  {/* Sellers List */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-slate-900 text-xs">Vendedores Cadastrados & Metas Individuais</h4>
                      <button
                        type="button"
                        onClick={handleAddVendedor}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold flex items-center gap-1 transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Adicionar Vendedor</span>
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {modalVendedores.map((v, idx) => (
                        <div
                          key={v.id}
                          className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3"
                        >
                          {/* Nome */}
                          <div className="flex-1">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                              Nome do Vendedor / Consultor
                            </label>
                            <input
                              type="text"
                              value={v.vendedorNome}
                              onChange={(e) => {
                                const updated = [...modalVendedores];
                                updated[idx].vendedorNome = e.target.value;
                                setModalVendedores(updated);
                              }}
                              className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-semibold outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>

                          {/* Meta Valor */}
                          <div className="w-full md:w-36">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                              Meta Valor (R$)
                            </label>
                            <input
                              type="number"
                              value={v.metaValor}
                              onChange={(e) => {
                                const updated = [...modalVendedores];
                                updated[idx].metaValor = Number(e.target.value);
                                setModalVendedores(updated);
                              }}
                              className="w-full bg-white border border-slate-300 rounded-xl p-2 font-mono font-bold text-slate-900 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>

                          {/* Meta Contratos */}
                          <div className="w-full md:w-28">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                              Contratos (Qtd)
                            </label>
                            <input
                              type="number"
                              value={v.metaContratos}
                              onChange={(e) => {
                                const updated = [...modalVendedores];
                                updated[idx].metaContratos = Number(e.target.value);
                                setModalVendedores(updated);
                              }}
                              className="w-full bg-white border border-slate-300 rounded-xl p-2 font-mono font-semibold text-slate-900 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>

                          {/* Meta Prospects */}
                          <div className="w-full md:w-28">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                              Prospects (Qtd)
                            </label>
                            <input
                              type="number"
                              value={v.metaProspects}
                              onChange={(e) => {
                                const updated = [...modalVendedores];
                                updated[idx].metaProspects = Number(e.target.value);
                                setModalVendedores(updated);
                              }}
                              className="w-full bg-white border border-slate-300 rounded-xl p-2 font-mono font-semibold text-slate-900 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>

                          {/* Delete Action */}
                          <div className="pt-4 md:pt-0 self-end md:self-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveVendedor(v.id)}
                              className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition"
                              title="Remover Vendedor"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Feedback on total sum */}
                    <div className="p-3 bg-slate-100 rounded-xl flex items-center justify-between text-xs font-mono">
                      <span className="text-slate-600">Soma atual das metas dos vendedores:</span>
                      <span className={`font-bold ${modalSomaVendedores === modalMetaTotal ? 'text-emerald-700' : 'text-indigo-700'}`}>
                        R$ {modalSomaVendedores.toLocaleString('pt-BR')} de R$ {modalMetaTotal.toLocaleString('pt-BR')} (
                        {modalMetaTotal > 0 ? ((modalSomaVendedores / modalMetaTotal) * 100).toFixed(0) : 0}%)
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {activeModalTab === 'gerais' && (
                <div className="space-y-5">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Configure os parâmetros e limites aceitáveis para cada departamento da instituição.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Retenção Alvo (Professores) */}
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                      <div className="flex items-center gap-1.5 text-slate-900 font-bold">
                        <GraduationCap className="w-4 h-4 text-emerald-600" />
                        <span>Taxa de Retenção Alvo (%)</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Meta pedagógica mínima de permanência de alunos em sala para os professores.
                      </p>
                      <input
                        type="number"
                        step="0.1"
                        value={modalMetasGerais.taxaRetencaoAlvo}
                        onChange={(e) =>
                          setModalMetasGerais({ ...modalMetasGerais, taxaRetencaoAlvo: Number(e.target.value) })
                        }
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 font-mono font-bold text-slate-900 text-xs"
                      />
                    </div>

                    {/* Taxa Cancelamento Máxima (Secretaria) */}
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                      <div className="flex items-center gap-1.5 text-slate-900 font-bold">
                        <FileCheck className="w-4 h-4 text-blue-600" />
                        <span>Taxa Máxima de Cancelamentos (%)</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Teto máximo tolerável de rescisões e evasão administradas pela secretaria.
                      </p>
                      <input
                        type="number"
                        step="0.1"
                        value={modalMetasGerais.taxaCancelamentoMax}
                        onChange={(e) =>
                          setModalMetasGerais({ ...modalMetasGerais, taxaCancelamentoMax: Number(e.target.value) })
                        }
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 font-mono font-bold text-slate-900 text-xs"
                      />
                    </div>

                    {/* Taxa Inadimplência Máxima (Financeiro) */}
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                      <div className="flex items-center gap-1.5 text-slate-900 font-bold">
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        <span>Taxa Máxima de Inadimplência (%)</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Teto de boletos vencidos sem quitação para a equipe financeira e cobrança.
                      </p>
                      <input
                        type="number"
                        step="0.1"
                        value={modalMetasGerais.taxaInadimplenciaMax}
                        onChange={(e) =>
                          setModalMetasGerais({ ...modalMetasGerais, taxaInadimplenciaMax: Number(e.target.value) })
                        }
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 font-mono font-bold text-slate-900 text-xs"
                      />
                    </div>

                    {/* Teto de Despesas Operacionais */}
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                      <div className="flex items-center gap-1.5 text-slate-900 font-bold">
                        <DollarSign className="w-4 h-4 text-rose-600" />
                        <span>Teto de Despesas Operacionais (R$)</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Limite orçamentário mensal para custos e despesas administrativas.
                      </p>
                      <input
                        type="number"
                        value={modalMetasGerais.tetoDespesas || 52000}
                        onChange={(e) =>
                          setModalMetasGerais({ ...modalMetasGerais, tetoDespesas: Number(e.target.value) })
                        }
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 font-mono font-bold text-slate-900 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsEditingModalOpen(false)}
                className="px-4 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveAllMetas}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm transition flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Salvar e Atualizar Metas</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
