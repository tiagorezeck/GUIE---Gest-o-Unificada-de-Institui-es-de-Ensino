"use client";

import React, { useMemo, useState, useCallback } from 'react';
import { useSchoolStore } from '../../services/store';
import { 
  Layers, Calendar, ChevronDown, ChevronRight, Download, 
  TrendingUp, TrendingDown, Minus, Filter,
  Info
} from 'lucide-react';
import { toast } from 'sonner';

export interface Category {
  id: string;
  label: string;
  type: 'receita' | 'deducao' | 'custo' | 'despesa' | 'financeiro' | 'nao_operacional';
}

export interface Transaction {
  id: string;
  description: string;
  amount: number;
  date: string; // YYYY-MM-DD
  categoryId: string;
  type: 'entrada' | 'saida' | 'transferencia';
  status: 'confirmado' | 'planejado';
}

interface YearDataStructure {
  totals: Record<number, Record<string, number>>;
  categories: Record<number, Record<string, number>>;
  descriptions: Record<number, Record<string, Record<string, number>>>;
}

const ALL_MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const CURRENT_YEAR = new Date().getFullYear();
const AVAILABLE_YEARS = [CURRENT_YEAR - 3, CURRENT_YEAR - 2, CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1].filter(y => y >= 2023);

export const ManagementDRE: React.FC = () => {
  const store = useSchoolStore();

  const [viewLevel, setViewLevel] = useState<1 | 2 | 3>(2);
  const [selectedYear, setSelectedYear] = useState<number>(CURRENT_YEAR);
  const [compareWithYear, setCompareWithYear] = useState<number | null>(null); // Comparativo opcional
  const [selectedMonths, setSelectedMonths] = useState<number[]>([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  // Categorias padrão baseadas na estrutura gerencial
  const categories: Category[] = useMemo(() => [
    { id: '3.1', label: '3.1 Vendas de Serviços / Mensalidades', type: 'receita' },
    { id: '3.2', label: '3.2 Vendas de Peças, Insumos e Material', type: 'receita' },
    { id: '3.3', label: '3.3 Outras Receitas Operacionais', type: 'receita' },
    { id: '3.9', label: '3.9 Deduções e Descontos Concedidos', type: 'deducao' },
    { id: '6.1', label: '6.1 Custos de Serviços Prestados (CSP)', type: 'custo' },
    { id: '6.2', label: '6.2 Custo de Mercadorias / Material (CMV)', type: 'custo' },
    { id: '6.3', label: '6.3 Custos Variáveis / Insumos Diretos', type: 'custo' },
    { id: '4.1', label: '4.1 Despesas com Pessoal / Corpo Docente', type: 'despesa' },
    { id: '4.2', label: '4.2 Despesas Administrativas e Aluguel', type: 'despesa' },
    { id: '4.3', label: '4.3 Utilidades (Energia, Água, Internet)', type: 'despesa' },
    { id: '4.4', label: '4.4 Depreciação de Equipamentos & Ativos', type: 'despesa' },
    { id: '8.1', label: '8.1 Despesas Financeiras / Tarifas Cartão / Boletos', type: 'financeiro' },
    { id: '8.2', label: '8.2 Receitas Financeiras / Juros Recebidos', type: 'financeiro' },
    { id: '2.6', label: '2.6 Imposto sobre Lucro / Simples Nacional', type: 'despesa' },
  ], []);

  // Mapeamento das vendas, boletos e despesas do store para o formato DRE Gerencial
  const mappedTransactions: Transaction[] = useMemo(() => {
    const list: Transaction[] = [];

    // 1. Boletos pagos
    (store.billets || []).forEach(b => {
      if (b.status === 'Pago') {
        const payDate = b.paymentDate || b.dueDate;
        if (payDate) {
          list.push({
            id: `billet-${b.id}`,
            description: `Boleto #${b.billetNumber} - ${b.studentName}`,
            amount: b.paidAmount || b.amount,
            date: payDate,
            categoryId: '3.1',
            type: 'entrada',
            status: 'confirmado'
          });
        }
      }
    });

    // 2. Transações do financeiro
    (store.transactions || []).forEach(t => {
      if (!t.date) return;
      let catId = '4.2';

      if (t.type === 'receita') {
        catId = t.category === 'Mensalidades' ? '3.1' : t.category === 'Receitas Financeiras' ? '8.2' : '3.3';
      } else {
        if (t.category === 'Material Didático') catId = '6.2';
        else if (t.category === 'Folha de Pagamento' || t.description?.toLowerCase().includes('professor')) catId = '4.1';
        else if (t.category === 'Instalações') catId = '4.3';
        else if (t.category === 'Serviços' || t.category === 'Marketing') catId = '4.2';
        else if (t.category === 'Tarifas Bancárias' || t.category === 'Taxas') catId = '8.1';
        else if (t.category === 'Impostos' || t.category === 'Tributos') catId = '2.6';
        else if (t.category === 'Bolsas / Descontos' || t.category === 'Descontos') catId = '3.9';
        else if (t.category === 'Depreciação') catId = '4.4';
      }

      list.push({
        id: `tx-${t.id}`,
        description: t.description || 'Lançamento Financeiro',
        amount: t.amount || 0,
        date: t.date,
        categoryId: catId,
        type: t.type === 'receita' ? 'entrada' : 'saida',
        status: 'confirmado'
      });
    });

    return list;
  }, [store.billets, store.transactions]);

  // Seção do DRE Gerencial
  const getCategorySection = (cat: Category) => {
    if (cat.type === 'receita') return 'receitaBruta';
    if (cat.type === 'deducao') return 'deducoes';
    
    if (cat.id.startsWith('6.1')) return 'csp';
    if (cat.id.startsWith('6.2')) return 'cmv';
    if (cat.id.startsWith('6.3')) return 'custosVariaveis';
    if (cat.type === 'custo') return 'custosVariaveis';

    if (cat.type === 'financeiro') return 'financeiro';
    if (cat.type === 'despesa') {
      if (cat.id === '4.4' || cat.label.toLowerCase().includes('depreciação')) return 'depreciacao';
      if (cat.id === '2.6' || cat.label.toLowerCase().includes('imposto')) return 'impostosLucro';
      return 'despesasOperacionais';
    }
    return null;
  };

  // Processa dados mensais para um determinado ano
  const calculateYearData = useCallback((year: number): YearDataStructure => {
    const dataObj: YearDataStructure = { totals: {}, categories: {}, descriptions: {} };

    ALL_MONTHS.forEach((_, mIdx) => {
      dataObj.totals[mIdx] = {};
      dataObj.categories[mIdx] = {};
      dataObj.descriptions[mIdx] = {};

      const monthTs = mappedTransactions.filter(t => {
        if (!t.date) return false;
        const parts = t.date.split('-');
        if (parts.length < 3) return false;
        const tYear = parseInt(parts[0], 10);
        const tMonth = parseInt(parts[1], 10) - 1;
        return tMonth === mIdx && tYear === year && t.status === 'confirmado';
      });

      const sections = ['receitaBruta', 'deducoes', 'csp', 'cmv', 'custosVariaveis', 'despesasOperacionais', 'depreciacao', 'financeiro', 'impostosLucro'];
      sections.forEach(s => dataObj.totals[mIdx][s] = 0);

      monthTs.forEach(t => {
        const cat = categories.find(c => c.id === t.categoryId);
        if (!cat) return;

        const section = getCategorySection(cat);
        if (section) {
          if (section === 'financeiro') {
            dataObj.totals[mIdx][section] += (cat.id === '8.2' ? t.amount : -t.amount);
          } else {
            dataObj.totals[mIdx][section] += t.amount;
          }
        }

        dataObj.categories[mIdx][cat.id] = (dataObj.categories[mIdx][cat.id] || 0) + t.amount;
        
        if (!dataObj.descriptions[mIdx][cat.id]) dataObj.descriptions[mIdx][cat.id] = {};
        const desc = t.description || 'Sem descrição';
        dataObj.descriptions[mIdx][cat.id][desc] = (dataObj.descriptions[mIdx][cat.id][desc] || 0) + t.amount;
      });

      // Cálculos encadeados DRE
      const t = dataObj.totals[mIdx];
      t.receitaLiquida = (t.receitaBruta || 0) - (t.deducoes || 0);
      t.lucroBruto = t.receitaLiquida - (t.csp || 0) - (t.cmv || 0) - (t.custosVariaveis || 0);
      t.ebitda = t.lucroBruto - (t.despesasOperacionais || 0);
      t.ebit = t.ebitda - (t.depreciacao || 0);
      t.ebt = t.ebit + (t.financeiro || 0);
      t.lucroLiquido = t.ebt - (t.impostosLucro || 0);
    });

    return dataObj;
  }, [mappedTransactions, categories]);

  const currentYearData = useMemo(() => calculateYearData(selectedYear), [calculateYearData, selectedYear]);
  const comparisonYearData = useMemo(() => compareWithYear ? calculateYearData(compareWithYear) : null, [calculateYearData, compareWithYear]);

  const toggleMonth = (mIdx: number) => {
    setSelectedMonths(prev => {
      if (prev.includes(mIdx)) {
        if (prev.length === 1) return prev;
        return prev.filter(m => m !== mIdx);
      } else {
        return [...prev, mIdx].sort((a, b) => a - b);
      }
    });
  };

  const cycleLevel = () => {
    setViewLevel(prev => (prev % 3 + 1) as 1 | 2 | 3);
  };

  // Função para obter valor anterior de comparação (mês anterior na sequência ou mês equivalente do ano comparativo)
  const getPreviousVal = (mIdx: number, rowKey: string, isCategory = false, catId = '') => {
    if (compareWithYear && comparisonYearData) {
      if (isCategory) {
        return comparisonYearData.categories[mIdx]?.[catId] || 0;
      }
      return comparisonYearData.totals[mIdx]?.[rowKey] || 0;
    }

    // Mês anterior na lista de meses selecionados
    const prevMIdx = mIdx - 1;
    if (prevMIdx < 0) return null; // Sem mês anterior

    if (isCategory) {
      return currentYearData.categories[prevMIdx]?.[catId] || 0;
    }
    return currentYearData.totals[prevMIdx]?.[rowKey] || 0;
  };

  // Renderiza Célula com Análise Vertical e Seta de Tendência Comparativa
  const renderCell = (value: number, mIdx: number, rowKey: string, isMain = false, isDesc = false, isCategory = false, catId = '', isCostSection = false) => {
    const safeValue = value || 0;
    const receitaBruta = currentYearData.totals[mIdx].receitaBruta || 0;
    const av = receitaBruta > 0 ? (safeValue / receitaBruta) * 100 : 0;

    const prevValue = getPreviousVal(mIdx, rowKey, isCategory, catId);

    // Cálculo da Seta
    let trend: 'up' | 'down' | 'flat' = 'flat';
    let pctChange = 0;

    if (prevValue !== null && prevValue !== undefined) {
      if (prevValue === 0 && safeValue > 0) {
        trend = 'up';
        pctChange = 100;
      } else if (prevValue > 0) {
        pctChange = ((safeValue - prevValue) / prevValue) * 100;
        if (Math.abs(pctChange) < 0.5) {
          trend = 'flat';
        } else if (pctChange > 0) {
          trend = 'up';
        } else {
          trend = 'down';
        }
      } else if (prevValue < 0 && safeValue > prevValue) {
        trend = 'up';
      } else if (prevValue < 0 && safeValue < prevValue) {
        trend = 'down';
      }
    }

    // Cores da Seta com base se aumento é bom ou ruim para a linha
    let arrowColorClass = 'text-slate-400';
    let ArrowIcon = Minus;

    if (trend === 'up') {
      ArrowIcon = TrendingUp;
      arrowColorClass = isCostSection ? 'text-rose-500' : 'text-emerald-500';
    } else if (trend === 'down') {
      ArrowIcon = TrendingDown;
      arrowColorClass = isCostSection ? 'text-emerald-500' : 'text-rose-500';
    } else {
      ArrowIcon = Minus;
      arrowColorClass = 'text-slate-300';
    }

    return (
      <td key={mIdx} className={`p-2.5 border-r border-slate-100 min-w-[130px] text-right ${isDesc ? 'bg-slate-50/60' : ''}`}>
        <div className="flex items-center justify-end gap-1.5">
          {!isDesc && prevValue !== null && (
            <span title={`Anterior: R$ ${prevValue.toLocaleString('pt-BR')} (${pctChange >= 0 ? '+' : ''}${pctChange.toFixed(1)}%)`}>
              <ArrowIcon className={`w-3 h-3 ${arrowColorClass}`} />
            </span>
          )}
          <span className={`font-mono text-xs block ${isMain ? 'font-black text-slate-900' : isDesc ? 'text-slate-500 text-[10px]' : 'font-bold text-slate-800'}`}>
            R$ {safeValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </span>
        </div>
        {!isDesc && (
          <div className="flex items-center justify-end gap-1.5 mt-0.5">
            <span className="text-[8px] font-black text-indigo-600 bg-indigo-50 px-1 py-0.2 rounded" title="Análise Vertical (% sobre Receita Bruta)">
              AV: {av.toFixed(1)}%
            </span>
          </div>
        )}
      </td>
    );
  };

  const standardRows = [
    { key: 'receitaBruta', label: 'Receita Bruta', type: 'plus', expandable: true, isCost: false },
    { key: 'deducoes', label: 'Deduções', type: 'minus', expandable: true, isCost: true },
    { key: 'receitaLiquida', label: 'Receita Líquida', type: 'equal', isBold: true, isCost: false },
    { key: 'csp', label: 'Custo de Serviço Prestado (CSP)', type: 'minus', expandable: true, isCost: true },
    { key: 'cmv', label: 'Custo de Mercadoria Vendida (CMV)', type: 'minus', expandable: true, isCost: true },
    { key: 'custosVariaveis', label: 'Custos Variáveis / Insumos', type: 'minus', expandable: true, isCost: true },
    { key: 'lucroBruto', label: 'Lucro Bruto (Margem de Contribuição)', type: 'equal', isBold: true, isCost: false },
    { key: 'despesasOperacionais', label: 'Despesas Operacionais Fixas', type: 'minus', expandable: true, isCost: true },
    { key: 'ebitda', label: 'EBITDA (Resultado Operacional)', type: 'equal', isBold: true, isCost: false },
    { key: 'depreciacao', label: 'Depreciação / Amortização', type: 'minus', expandable: true, isCost: true },
    { key: 'ebit', label: 'EBIT (Resultado Antes Finan.)', type: 'equal', isBold: true, isCost: false },
    { key: 'financeiro', label: 'Resultado Financeiro Líquido', type: 'plus', expandable: true, isCost: false },
    { key: 'ebt', label: 'EBT (Res. Antes Impostos)', type: 'equal', isBold: true, isCost: false },
    { key: 'impostosLucro', label: 'Impostos sobre Lucro / Simples', type: 'minus', expandable: true, isCost: true },
    { key: 'lucroLiquido', label: 'Lucro Líquido do Exercício', type: 'result', isBold: true, isCost: false },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Cabeçalho e Filtros da DRE Gerencial */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-600 text-[10px] font-black uppercase rounded-full">
                Relatório Gerencial Comparativo
              </span>
              <span className="text-[10px] text-slate-500 font-bold">Regime de Competência</span>
            </div>
            <h2 className="text-lg font-black text-slate-900 mt-1">DRE Gerencial Completa</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Seletor de Nível */}
            <button 
              onClick={cycleLevel}
              className="flex items-center gap-2 px-3.5 py-2 bg-indigo-600 text-white rounded-xl text-xs font-black hover:bg-indigo-700 transition-all shadow-xs active:scale-95 cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              Nível: {viewLevel} ({viewLevel === 1 ? 'Sintética' : viewLevel === 2 ? 'Categorias' : 'Detalhada'})
            </button>

            {/* Seletor do Ano Principal */}
            <div className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
              <Calendar className="w-4 h-4 text-indigo-600" />
              <span className="text-[10px] font-black text-slate-500 uppercase">Ano:</span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="bg-transparent font-black text-xs text-slate-900 outline-none cursor-pointer"
              >
                {AVAILABLE_YEARS.map(y => (
                  <option key={y} value={y} className="bg-white text-slate-900">{y}</option>
                ))}
              </select>
            </div>

            {/* Seletor de Comparativo Anual */}
            <div className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
              <span className="text-[10px] font-black text-slate-500 uppercase">Comparar c/:</span>
              <select
                value={compareWithYear || ''}
                onChange={(e) => setCompareWithYear(e.target.value ? Number(e.target.value) : null)}
                className="bg-transparent font-black text-xs text-indigo-600 outline-none cursor-pointer"
              >
                <option value="" className="bg-white text-slate-900">Mês Anterior Sequencial</option>
                {AVAILABLE_YEARS.filter(y => y !== selectedYear).map(y => (
                  <option key={y} value={y} className="bg-white text-slate-900">Mesmo Mês de {y}</option>
                ))}
              </select>
            </div>

            {/* Exportar */}
            <button 
              onClick={() => toast.success("DRE Gerencial Exportada com Sucesso!")}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold hover:bg-indigo-600 hover:text-white transition-all border border-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar</span>
            </button>
          </div>
        </div>

        {/* Filtro de Meses Selecionados */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Meses Visíveis:</span>
          </div>

          <div className="flex flex-wrap gap-1">
            <button
              onClick={() => setSelectedMonths([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer ${
                selectedMonths.length === 12 ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              Todos (12M)
            </button>

            {ALL_MONTHS.map((m, idx) => (
              <button
                key={m}
                onClick={() => toggleMonth(idx)}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer ${
                  selectedMonths.includes(idx) ? 'bg-indigo-100 text-indigo-700 border border-indigo-200' : 'bg-slate-50 text-slate-400 hover:text-slate-900'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Legenda das Setas */}
        <div className="flex flex-wrap items-center gap-4 text-[10px] text-slate-500 pt-2 border-t border-slate-100">
          <span className="font-bold uppercase tracking-wider text-slate-700">Legenda de Tendências:</span>
          <span className="flex items-center gap-1"><TrendingUp className="w-3 h-3 text-emerald-500" /> Aumento Positivo (Receita/Lucro)</span>
          <span className="flex items-center gap-1"><TrendingDown className="w-3 h-3 text-rose-500" /> Queda / Prejuízo / Aumento de Custo</span>
          <span className="flex items-center gap-1"><Minus className="w-3 h-3 text-slate-400" /> Sem Variação / Estável</span>
          <span className="flex items-center gap-1 font-bold text-indigo-600">AV% = Análise Vertical sobre Receita Bruta</span>
        </div>
      </div>

      {/* Tabela Principal DRE Gerencial */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="p-3.5 font-black text-[10px] text-slate-500 uppercase tracking-widest sticky left-0 bg-slate-50 z-10 min-w-[260px]">
                  Estrutura DRE Gerencial ({selectedYear} {compareWithYear ? `vs ${compareWithYear}` : 'vs Mês Anterior'})
                </th>
                {ALL_MONTHS.map((m, mIdx) => {
                  if (!selectedMonths.includes(mIdx)) return null;
                  return (
                    <th key={m} className="p-3 font-black text-[10px] text-slate-900 text-right border-r border-slate-200 min-w-[130px]">
                      {m}/{selectedYear}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {standardRows.map((standard) => {
                const id = standard.key;
                const isSectionExpanded = viewLevel >= 2 || expandedSections[id];

                return (
                  <React.Fragment key={id}>
                    {/* NÍVEL 1: Linhas Macro */}
                    <tr 
                      onClick={() => standard.expandable && setExpandedSections(prev => ({ ...prev, [id]: !prev[id] }))}
                      className={`border-b border-slate-100 hover:bg-slate-50/80 transition-colors cursor-pointer ${
                        standard.isBold ? 'bg-slate-50/50' : ''
                      }`}
                    >
                      <td className={`p-2.5 px-4 text-xs sticky left-0 z-10 flex items-center gap-2 ${
                        standard.isBold ? 'font-black text-slate-900 bg-slate-100' : 'font-bold text-slate-800 bg-white'
                      }`}>
                        {standard.expandable && (
                          isSectionExpanded ? <ChevronDown className="w-3.5 h-3.5 text-indigo-600 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span>
                          {standard.type === 'plus' ? '(+) ' : standard.type === 'minus' ? '(-) ' : standard.type === 'equal' ? '(=) ' : ''}
                          {standard.label}
                        </span>
                      </td>
                      {ALL_MONTHS.map((_, mIdx) => {
                        if (!selectedMonths.includes(mIdx)) return null;
                        return renderCell(
                          currentYearData.totals[mIdx][id], 
                          mIdx, 
                          id, 
                          standard.isBold, 
                          false, 
                          false, 
                          '', 
                          standard.isCost
                        );
                      })}
                    </tr>

                    {/* NÍVEL 2: Categorias */}
                    {standard.expandable && isSectionExpanded && (
                      categories
                        .filter(c => getCategorySection(c) === id)
                        .filter(c => selectedMonths.some(mIdx => (currentYearData.categories[mIdx][c.id] || 0) !== 0))
                        .map(cat => {
                          const isCatExpanded = viewLevel >= 3 || expandedCategories[cat.id];
                          const hasDescriptions = selectedMonths.some(mIdx => Object.keys(currentYearData.descriptions[mIdx][cat.id] || {}).length > 0);

                          return (
                            <React.Fragment key={cat.id}>
                              <tr 
                                onClick={() => hasDescriptions && setExpandedCategories(prev => ({ ...prev, [cat.id]: !prev[cat.id] }))}
                                className="border-b border-slate-100 bg-slate-50/30 cursor-pointer hover:bg-slate-100/50"
                              >
                                <td className="p-2 pl-10 text-[11px] font-bold text-slate-600 sticky left-0 bg-white z-10 flex items-center gap-2">
                                  {hasDescriptions && (
                                    isCatExpanded ? <ChevronDown className="w-3 h-3 text-indigo-600 shrink-0" /> : <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                                  )}
                                  {cat.label}
                                </td>
                                {ALL_MONTHS.map((_, mIdx) => {
                                  if (!selectedMonths.includes(mIdx)) return null;
                                  return renderCell(
                                    currentYearData.categories[mIdx][cat.id], 
                                    mIdx, 
                                    id, 
                                    false, 
                                    false, 
                                    true, 
                                    cat.id, 
                                    standard.isCost
                                  );
                                })}
                              </tr>

                              {/* NÍVEL 3: Descrições dos Lançamentos Reais */}
                              {isCatExpanded && (
                                Array.from(new Set(selectedMonths.flatMap(mIdx => Object.keys(currentYearData.descriptions[mIdx][cat.id] || {}))))
                                  .map(desc => (
                                    <tr key={`${cat.id}-${desc}`} className="border-b border-slate-100 bg-white">
                                      <td className="p-2 pl-16 text-[10px] font-medium text-slate-500 sticky left-0 bg-white z-10 italic">
                                        • {desc}
                                      </td>
                                      {ALL_MONTHS.map((_, mIdx) => {
                                        if (!selectedMonths.includes(mIdx)) return null;
                                        return renderCell(
                                          currentYearData.descriptions[mIdx][cat.id]?.[desc] || 0, 
                                          mIdx, 
                                          id, 
                                          false, 
                                          true, 
                                          false, 
                                          '', 
                                          standard.isCost
                                        );
                                      })}
                                    </tr>
                                  ))
                              )}
                            </React.Fragment>
                          );
                        })
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-start gap-3">
        <Info className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 space-y-1">
          <p className="font-bold text-slate-900">Aviso sobre o DRE Gerencial Completo:</p>
          <p>
            O DRE Gerencial agrupa receitas e mensalidades por momento de realização (Regime de Competência) e calcula automaticamente os indicadores de Lucro Bruto, Margem de Contribuição, EBITDA e Resultado Líquido. As setas indicam tendências comparativas com lógica ajustada para custos e despesas.
          </p>
        </div>
      </div>
    </div>
  );
};

export default ManagementDRE;
