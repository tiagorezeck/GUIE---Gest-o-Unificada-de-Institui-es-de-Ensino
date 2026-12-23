"use client";

import React, { useMemo, useState, useCallback } from 'react';
import * as XLSX from 'xlsx';
import { useSchoolStore } from '../../services/store';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  TrendingUp,
  TrendingDown,
  Minus,
  Filter,
  Info,
  Search,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  classifyBilletToAccountCode,
  classifyTransactionToAccountCode,
  DreMacroSectionKey,
  getDreSectionFromAccountCode,
  getParentAccountCodes,
  mergePlanoContasWithStandard,
  normalizeAccText,
} from '../../utils/planoContasEscolar';

type BlockLevel = 0 | 1 | 2 | 3;

interface MappedEntry {
  id: string;
  description: string;
  categoryLabel: string;
  amount: number;
  date: string; // YYYY-MM-DD
  monthIdx: number;
  year: number;
  accountCode: string; // e.g. 7.4.01
  primaryCode: string; // e.g. 7.4
  section: DreMacroSectionKey;
  direction: 'entrada' | 'saida';
  status: 'Confirmado' | 'Pendente';
  paymentMethod?: string;
}

interface MacroRowDef {
  key: string;
  codeHint: string;
  label: string;
  kind: 'plus' | 'minus' | 'equal' | 'signed' | 'result';
  expandable?: boolean;
  isBold?: boolean;
  isCost?: boolean;
}

const ALL_MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const CURRENT_YEAR = new Date().getFullYear();

const MACRO_ROWS: MacroRowDef[] = [
  { key: 'receitaBruta', codeHint: '4', label: 'Receita Operacional Bruta', kind: 'plus', expandable: true, isCost: false },
  { key: 'deducoes', codeHint: '5', label: 'Deduções da Receita Bruta', kind: 'minus', expandable: true, isCost: true },
  { key: 'receitaLiquida', codeHint: '=', label: 'Receita Operacional Líquida', kind: 'equal', isBold: true, isCost: false },
  { key: 'csp', codeHint: '6.1', label: 'Custo de Serviço Prestado (CSP / Docentes)', kind: 'minus', expandable: true, isCost: true },
  { key: 'cmv', codeHint: '6.2', label: 'Custo de Material Didático / Mercadorias (CMV)', kind: 'minus', expandable: true, isCost: true },
  { key: 'custosVariaveis', codeHint: '6.3', label: 'Custos Variáveis & Laboratórios', kind: 'minus', expandable: true, isCost: true },
  { key: 'lucroBruto', codeHint: '=', label: 'Lucro Bruto (Margem de Contribuição)', kind: 'equal', isBold: true, isCost: false },
  { key: 'despesasOperacionais', codeHint: '7.1–7.4', label: 'Despesas Operacionais & Administrativas', kind: 'minus', expandable: true, isCost: true },
  { key: 'ebitda', codeHint: '=', label: 'EBITDA / LAJIDA', kind: 'equal', isBold: true, isCost: false },
  { key: 'depreciacao', codeHint: '7.5', label: 'Depreciação & Amortização (D&A)', kind: 'minus', expandable: true, isCost: true },
  { key: 'ebit', codeHint: '=', label: 'EBIT / LAJIR', kind: 'equal', isBold: true, isCost: false },
  { key: 'financeiro', codeHint: '8', label: 'Resultado Financeiro Líquido', kind: 'signed', expandable: true, isCost: false },
  { key: 'naoOperacional', codeHint: '9.1–9.2', label: 'Resultado Não Operacional', kind: 'signed', expandable: true, isCost: false },
  { key: 'ebt', codeHint: '=', label: 'EBT / LAIR (Antes de Impostos s/ Lucro)', kind: 'equal', isBold: true, isCost: false },
  { key: 'impostosLucro', codeHint: '9.3', label: 'Provisão IRPJ / CSLL', kind: 'minus', expandable: true, isCost: true },
  { key: 'lucroLiquido', codeHint: '=', label: 'Resultado Líquido do Exercício', kind: 'result', isBold: true, isCost: false },
];

const formatBrDate = (iso?: string) => {
  if (!iso) return '-';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

const formatBrl = (val: number) =>
  `R$ ${Math.abs(val || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const ManagementDRE: React.FC = () => {
  const store = useSchoolStore();

  // Nível em blocos: 0 fechado, 1 abas primárias, 2 abas secundárias, 3 todos os itens/lançamentos
  const [blockLevel, setBlockLevel] = useState<BlockLevel>(0);
  const [manualMacros, setManualMacros] = useState<Record<string, boolean>>({});
  const [manualPrimaries, setManualPrimaries] = useState<Record<string, boolean>>({});
  const [manualSecondaries, setManualSecondaries] = useState<Record<string, boolean>>({});

  const [selectedYear, setSelectedYear] = useState<number>(CURRENT_YEAR);
  const [compareWithYear, setCompareWithYear] = useState<number | null>(null);
  const [selectedMonths, setSelectedMonths] = useState<number[]>([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  const [statusFilter, setStatusFilter] = useState<'todos' | 'confirmado'>('todos');
  const [searchTerm, setSearchTerm] = useState('');

  // Mescla contas do store com o padrão escolar completo para garantir hierarquia completa
  const planoContas = useMemo(
    () => mergePlanoContasWithStandard(store.planoContas || []),
    [store.planoContas]
  );

  const accountNameByCode = useMemo(() => {
    const map = new Map<string, string>();
    planoContas.forEach((p) => map.set(p.codigo, p.nome));
    return map;
  }, [planoContas]);

  const availableYears = useMemo(() => {
    const set = new Set<number>([CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1]);
    (store.billets || []).forEach((b) => {
      const d = b.paymentDate || b.paidDate || b.dueDate;
      const y = d ? parseInt(d.slice(0, 4), 10) : NaN;
      if (!isNaN(y) && y >= 2020) set.add(y);
    });
    (store.transactions || []).forEach((t) => {
      const y = t.date ? parseInt(t.date.slice(0, 4), 10) : NaN;
      if (!isNaN(y) && y >= 2020) set.add(y);
    });
    return Array.from(set).filter((y) => y >= 2020).sort((a, b) => b - a);
  }, [store.billets, store.transactions]);

  // Todas as entradas e saídas classificadas no Plano de Contas Escolar
  const allEntries: MappedEntry[] = useMemo(() => {
    const list: MappedEntry[] = [];

    // 1. Boletos pagos (evita duplicar com transactions "Baixa de Boleto" / "Mensalidades")
    (store.billets || []).forEach((b) => {
      if (b.status !== 'Pago') return;
      const payDate = b.paymentDate || b.paidDate || b.dueDate;
      if (!payDate || payDate.length < 7) return;
      const parts = payDate.split('-');
      const year = parseInt(parts[0], 10);
      const monthIdx = parseInt(parts[1], 10) - 1;
      if (isNaN(year) || isNaN(monthIdx)) return;

      const accountCode = classifyBilletToAccountCode(b);
      const { primary } = getParentAccountCodes(accountCode);
      const section = getDreSectionFromAccountCode(accountCode);
      list.push({
        id: `billet-${b.id}`,
        description: `Boleto #${b.billetNumber || b.id} - ${b.studentName || 'Aluno'}${b.courseName ? ` · ${b.courseName}` : ''}${b.referenceMonth ? ` (${b.referenceMonth})` : ''}`,
        categoryLabel: accountNameByCode.get(accountCode) || 'Mensalidades',
        amount: Number(b.paidAmount || b.amount || 0),
        date: payDate,
        monthIdx,
        year,
        accountCode,
        primaryCode: primary,
        section,
        direction: 'entrada',
        status: 'Confirmado',
        paymentMethod: b.paymentMethod || 'Boleto',
      });
    });

    // 2. Todas as transações do financeiro (entradas e saídas)
    (store.transactions || []).forEach((t) => {
      if (!t.date || t.date.length < 7) return;
      const amount = Number(t.amount || 0);
      if (amount <= 0) return;

      const catNorm = normalizeAccText(t.category);
      const descNorm = normalizeAccText(t.description);
      if (t.type === 'receita' && (catNorm === 'mensalidades' || descNorm.startsWith('baixa de boleto'))) {
        return; // já contabilizado pelo boleto pago
      }

      if (statusFilter === 'confirmado' && t.status !== 'Confirmado') return;

      const parts = t.date.split('-');
      const year = parseInt(parts[0], 10);
      const monthIdx = parseInt(parts[1], 10) - 1;
      if (isNaN(year) || isNaN(monthIdx)) return;

      const accountCode = classifyTransactionToAccountCode(t, planoContas);
      const { primary } = getParentAccountCodes(accountCode);
      const section = getDreSectionFromAccountCode(accountCode);

      list.push({
        id: `tx-${t.id}`,
        description: t.description || t.category || 'Lançamento Financeiro',
        categoryLabel: t.category || accountNameByCode.get(accountCode) || 'Geral',
        amount,
        date: t.date,
        monthIdx,
        year,
        accountCode,
        primaryCode: primary,
        section,
        direction: t.type === 'receita' ? 'entrada' : 'saida',
        status: t.status === 'Pendente' ? 'Pendente' : 'Confirmado',
        paymentMethod: t.paymentMethod,
      });
    });

    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [store.billets, store.transactions, statusFilter, planoContas, accountNameByCode]);

  // Filtro por texto (ex: "toner", "aluguel", "meta")
  const filteredEntries = useMemo(() => {
    const q = normalizeAccText(searchTerm);
    if (!q) return allEntries;
    return allEntries.filter(
      (e) =>
        normalizeAccText(e.description).includes(q) ||
        normalizeAccText(e.categoryLabel).includes(q) ||
        normalizeAccText(e.accountCode).includes(q) ||
        normalizeAccText(accountNameByCode.get(e.accountCode)).includes(q) ||
        normalizeAccText(accountNameByCode.get(e.primaryCode)).includes(q)
    );
  }, [allEntries, searchTerm, accountNameByCode]);

  // Agregação mensal de um exercício
  const computeYearAgg = useCallback(
    (year: number) => {
      const yearEntries = filteredEntries.filter((e) => e.year === year);
      const totals: Record<number, Record<string, number>> = {};
      const byPrimary: Record<string, { label: string; section: DreMacroSectionKey; months: Record<number, number>; total: number; secondaries: Set<string> }> = {};
      const bySecondary: Record<string, { label: string; primaryCode: string; section: DreMacroSectionKey; months: Record<number, number>; total: number; entries: MappedEntry[] }> = {};

      for (let m = 0; m < 12; m++) {
        totals[m] = {
          receitaBruta: 0,
          deducoes: 0,
          csp: 0,
          cmv: 0,
          custosVariaveis: 0,
          despesasOperacionais: 0,
          depreciacao: 0,
          financeiro: 0,
          naoOperacional: 0,
          impostosLucro: 0,
        };
      }

      yearEntries.forEach((entry) => {
        const m = entry.monthIdx;
        if (m < 0 || m > 11) return;

        // Valor assinalado para grupos mistos (financeiro & não operacional)
        const signedForMacro =
          entry.section === 'financeiro' || entry.section === 'naoOperacional'
            ? entry.direction === 'entrada'
              ? entry.amount
              : -entry.amount
            : entry.amount;

        totals[m][entry.section] = (totals[m][entry.section] || 0) + signedForMacro;

        if (!byPrimary[entry.primaryCode]) {
          byPrimary[entry.primaryCode] = {
            label: accountNameByCode.get(entry.primaryCode) || entry.primaryCode,
            section: entry.section,
            months: {},
            total: 0,
            secondaries: new Set(),
          };
        }
        byPrimary[entry.primaryCode].months[m] =
          (byPrimary[entry.primaryCode].months[m] || 0) + signedForMacro;
        byPrimary[entry.primaryCode].total += signedForMacro;
        byPrimary[entry.primaryCode].secondaries.add(entry.accountCode);

        if (!bySecondary[entry.accountCode]) {
          bySecondary[entry.accountCode] = {
            label: accountNameByCode.get(entry.accountCode) || entry.categoryLabel || entry.accountCode,
            primaryCode: entry.primaryCode,
            section: entry.section,
            months: {},
            total: 0,
            entries: [],
          };
        }
        bySecondary[entry.accountCode].months[m] =
          (bySecondary[entry.accountCode].months[m] || 0) + signedForMacro;
        bySecondary[entry.accountCode].total += signedForMacro;
        bySecondary[entry.accountCode].entries.push(entry);
      });

      for (let m = 0; m < 12; m++) {
        const t = totals[m];
        t.receitaLiquida = (t.receitaBruta || 0) - (t.deducoes || 0);
        t.lucroBruto = t.receitaLiquida - (t.csp || 0) - (t.cmv || 0) - (t.custosVariaveis || 0);
        t.ebitda = t.lucroBruto - (t.despesasOperacionais || 0);
        t.ebit = t.ebitda - (t.depreciacao || 0);
        t.ebt = t.ebit + (t.financeiro || 0) + (t.naoOperacional || 0);
        t.lucroLiquido = t.ebt - (t.impostosLucro || 0);
      }

      return { yearEntries, totals, byPrimary, bySecondary };
    },
    [filteredEntries, accountNameByCode]
  );

  const currentData = useMemo(() => computeYearAgg(selectedYear), [computeYearAgg, selectedYear]);
  const compareData = useMemo(
    () => (compareWithYear ? computeYearAgg(compareWithYear) : null),
    [computeYearAgg, compareWithYear]
  );

  // Resumo geral de entradas, saídas e resultado no período filtrado
  const periodSummary = useMemo(() => {
    const activeEntries = currentData.yearEntries.filter((e) => selectedMonths.includes(e.monthIdx));
    const totalEntradas = activeEntries
      .filter((e) => e.direction === 'entrada')
      .reduce((s, e) => s + e.amount, 0);
    const totalSaidas = activeEntries
      .filter((e) => e.direction === 'saida')
      .reduce((s, e) => s + e.amount, 0);
    const resultado = selectedMonths.reduce(
      (s, mIdx) => s + (currentData.totals[mIdx]?.lucroLiquido || 0),
      0
    );
    return {
      totalEntradas,
      totalSaidas,
      resultado,
      count: activeEntries.length,
    };
  }, [currentData, selectedMonths]);

  // Controle de blocos 0, 1, 2, 3
  const applyBlockLevel = (lvl: BlockLevel) => {
    setBlockLevel(lvl);
    setManualMacros({});
    setManualPrimaries({});
    setManualSecondaries({});
  };

  const isMacroOpen = (key: string) =>
    manualMacros[key] !== undefined ? manualMacros[key] : blockLevel >= 1;
  const isPrimaryOpen = (code: string) =>
    manualPrimaries[code] !== undefined ? manualPrimaries[code] : blockLevel >= 2;
  const isSecondaryOpen = (code: string) =>
    manualSecondaries[code] !== undefined ? manualSecondaries[code] : blockLevel >= 3;

  const toggleMacro = (key: string) => {
    const next = !isMacroOpen(key);
    setManualMacros((prev) => ({ ...prev, [key]: next }));
  };
  const togglePrimary = (code: string) => {
    const next = !isPrimaryOpen(code);
    setManualPrimaries((prev) => ({ ...prev, [code]: next }));
  };
  const toggleSecondary = (code: string) => {
    const next = !isSecondaryOpen(code);
    setManualSecondaries((prev) => ({ ...prev, [code]: next }));
  };

  const toggleMonth = (mIdx: number) => {
    setSelectedMonths((prev) => {
      if (prev.includes(mIdx)) {
        if (prev.length === 1) return prev;
        return prev.filter((m) => m !== mIdx);
      }
      return [...prev, mIdx].sort((a, b) => a - b);
    });
  };

  const sumSelectedMonths = (monthMap: Record<number, number>) =>
    selectedMonths.reduce((s, m) => s + (monthMap[m] || 0), 0);

  const totalReceitaBrutaPeriodo = selectedMonths.reduce(
    (s, m) => s + (currentData.totals[m]?.receitaBruta || 0),
    0
  );

  const getPreviousVal = (mIdx: number, rowKey: string, level: 'macro' | 'primary' | 'secondary', code = '') => {
    const source = compareWithYear && compareData ? compareData : currentData;
    const targetM = compareWithYear && compareData ? mIdx : mIdx - 1;
    if (targetM < 0) return null;
    if (level === 'macro') return source.totals[targetM]?.[rowKey] ?? 0;
    if (level === 'primary') return source.byPrimary[code]?.months[targetM] ?? 0;
    return source.bySecondary[code]?.months[targetM] ?? 0;
  };

  const handleExportExcel = () => {
    const header = [
      'Nível',
      'Código',
      'Conta / Item / Lançamento',
      'Data',
      'Tipo',
      'Status',
      ...selectedMonths.map((m) => `${ALL_MONTHS[m]}/${selectedYear}`),
      'Total Período (R$)',
    ];
    const rows: (string | number)[][] = [header];

    MACRO_ROWS.forEach((macro) => {
      const mVals = selectedMonths.map((m) => currentData.totals[m]?.[macro.key] || 0);
      const mTotal = mVals.reduce((a, b) => a + b, 0);
      rows.push(['Macro', macro.codeHint, macro.label, '', '', '', ...mVals, mTotal]);

      if (!macro.expandable) return;
      const primaries = Object.entries(currentData.byPrimary)
        .filter(([, p]) => p.section === macro.key)
        .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));

      primaries.forEach(([pCode, pObj]) => {
        const pVals = selectedMonths.map((m) => pObj.months[m] || 0);
        rows.push(['Primária', pCode, `  ${pObj.label}`, '', '', '', ...pVals, pVals.reduce((a, b) => a + b, 0)]);

        const secs = Array.from(pObj.secondaries).sort((a, b) =>
          a.localeCompare(b, undefined, { numeric: true })
        );
        secs.forEach((sCode) => {
          const sObj = currentData.bySecondary[sCode];
          if (!sObj) return;
          const sVals = selectedMonths.map((m) => sObj.months[m] || 0);
          rows.push(['Secundária', sCode, `    ${sObj.label}`, '', '', '', ...sVals, sVals.reduce((a, b) => a + b, 0)]);

          sObj.entries
            .filter((e) => selectedMonths.includes(e.monthIdx))
            .forEach((entry) => {
              const eVals = selectedMonths.map((m) =>
                m === entry.monthIdx ? (entry.direction === 'saida' && (entry.section === 'financeiro' || entry.section === 'naoOperacional') ? -entry.amount : entry.amount) : 0
              );
              rows.push([
                'Item',
                entry.accountCode,
                `      ${entry.description}`,
                formatBrDate(entry.date),
                entry.direction === 'entrada' ? 'Entrada' : 'Saída',
                entry.status,
                ...eVals,
                eVals.reduce((a, b) => a + b, 0),
              ]);
            });
        });
      });
    });

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 11 }, { wch: 10 }, { wch: 48 }, { wch: 12 }, { wch: 10 }, { wch: 12 }, ...selectedMonths.map(() => ({ wch: 14 })), { wch: 18 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `DRE Gerencial ${selectedYear}`);
    XLSX.writeFile(wb, `DRE_Gerencial_Completa_${selectedYear}.xlsx`);
    toast.success(`DRE Gerencial ${selectedYear} exportada em Excel!`);
  };

  const renderMonthCell = (
    value: number,
    mIdx: number,
    rowKey: string,
    level: 'macro' | 'primary' | 'secondary',
    code: string,
    isBold: boolean,
    isCost: boolean,
    isSigned = false,
    isResult = false
  ) => {
    const safeVal = value || 0;
    const rb = currentData.totals[mIdx]?.receitaBruta || 0;
    const av = rb > 0 ? (safeVal / rb) * 100 : 0;
    const prev = getPreviousVal(mIdx, rowKey, level, code);

    let ArrowIcon = Minus;
    let arrowClass = 'text-slate-300';
    let pct = 0;
    if (prev !== null) {
      if (prev === 0 && safeVal !== 0) {
        ArrowIcon = safeVal > 0 ? TrendingUp : TrendingDown;
        arrowClass = safeVal > 0 ? (isCost ? 'text-rose-500' : 'text-emerald-500') : (isCost ? 'text-emerald-500' : 'text-rose-500');
        pct = 100;
      } else if (prev !== 0) {
        pct = ((safeVal - prev) / Math.abs(prev)) * 100;
        if (Math.abs(pct) >= 0.5) {
          const up = safeVal > prev;
          ArrowIcon = up ? TrendingUp : TrendingDown;
          arrowClass = up ? (isCost ? 'text-rose-500' : 'text-emerald-500') : (isCost ? 'text-emerald-500' : 'text-rose-500');
        }
      }
    }

    const valueColor = isResult
      ? safeVal >= 0
        ? 'text-emerald-400'
        : 'text-rose-300'
      : isSigned
      ? safeVal > 0
        ? 'text-emerald-700'
        : safeVal < 0
        ? 'text-rose-700'
        : 'text-slate-500'
      : isCost && safeVal > 0
      ? 'text-rose-700'
      : isBold
      ? 'text-slate-900'
      : 'text-slate-800';

    return (
      <td
        key={mIdx}
        className={`p-2.5 border-r text-right min-w-[126px] ${
          isResult ? 'border-slate-800' : 'border-slate-100'
        }`}
      >
        <div className="flex items-center justify-end gap-1">
          {!isResult && prev !== null && level === 'macro' && (
            <span title={`Anterior: R$ ${prev.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} (${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%)`}>
              <ArrowIcon className={`w-3 h-3 ${arrowClass}`} />
            </span>
          )}
          <span className={`font-mono text-xs tabular-nums ${isBold || isResult ? 'font-black' : 'font-semibold'} ${valueColor}`}>
            {safeVal < 0 ? '-' : ''}
            {formatBrl(safeVal)}
          </span>
        </div>
        {level === 'macro' && !isResult && (
          <div className="flex justify-end mt-0.5">
            <span className="text-[9px] font-bold text-indigo-600 bg-indigo-50 px-1 rounded tabular-nums">
              AV {av.toFixed(1)}%
            </span>
          </div>
        )}
      </td>
    );
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* Cabeçalho & Controles em Bloco (0, 1, 2, 3) */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 text-[10px] font-black uppercase rounded-full">
                DRE Gerencial por Plano de Contas
              </span>
              <span className="text-[11px] text-slate-500 font-semibold">
                Entradas, Saídas &amp; Lançamentos Detalhados
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 mt-1">
              DRE Gerencial Completa (Níveis 0 a 3)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Seletor de blocos: 0 fechado | 1 primárias | 2 secundárias | 3 todos os itens */}
            <div className="inline-flex items-center bg-slate-100 border border-slate-200 p-1 rounded-xl gap-1">
              <span className="text-[10px] font-bold uppercase text-slate-500 px-2 hidden sm:inline">
                Blocos:
              </span>
              {(
                [
                  { lvl: 0 as BlockLevel, label: '0 · Fechado', title: 'Tudo recolhido (somente resumo)' },
                  { lvl: 1 as BlockLevel, label: '1 · Primárias', title: 'Abre apenas as abas primárias (ex: 7.4 Despesas Adm)' },
                  { lvl: 2 as BlockLevel, label: '2 · Secundárias', title: 'Abre as subcontas (ex: 7.4.01 Material de Escritório)' },
                  { lvl: 3 as BlockLevel, label: '3 · Itens', title: 'Abre tudo com cada lançamento (ex: Toner, Boleto...)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.lvl}
                  type="button"
                  title={opt.title}
                  onClick={() => applyBlockLevel(opt.lvl)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                    blockLevel === opt.lvl &&
                    Object.keys(manualMacros).length === 0 &&
                    Object.keys(manualPrimaries).length === 0 &&
                    Object.keys(manualSecondaries).length === 0
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="bg-transparent font-bold text-xs text-slate-900 outline-none cursor-pointer"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-500 uppercase">vs:</span>
              <select
                value={compareWithYear || ''}
                onChange={(e) => setCompareWithYear(e.target.value ? Number(e.target.value) : null)}
                className="bg-transparent font-bold text-xs text-indigo-700 outline-none cursor-pointer"
              >
                <option value="">Mês anterior</option>
                {availableYears
                  .filter((y) => y !== selectedYear)
                  .map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-2xs cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>
          </div>
        </div>

        {/* Barra de Filtros: Busca, Status e Meses */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filtrar conta ou item (ex: toner, aluguel)..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>

            <div className="inline-flex bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setStatusFilter('todos')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  statusFilter === 'todos' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('confirmado')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  statusFilter === 'confirmado' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Confirmados
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-slate-400 mr-1" />
            <button
              type="button"
              onClick={() => setSelectedMonths([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase cursor-pointer ${
                selectedMonths.length === 12 ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              12M
            </button>
            {ALL_MONTHS.map((m, idx) => (
              <button
                key={m}
                type="button"
                onClick={() => toggleMonth(idx)}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase cursor-pointer ${
                  selectedMonths.includes(idx)
                    ? 'bg-indigo-100 text-indigo-700 border border-indigo-200'
                    : 'bg-slate-50 text-slate-400 hover:text-slate-700'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Resumo: Tudo que entrou, saiu e resultado */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase text-slate-500">Total Entradas (Período)</span>
          <p className="text-xl font-black text-emerald-700 font-mono tabular-nums mt-1">
            {formatBrl(periodSummary.totalEntradas)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase text-slate-500">Total Saídas (Período)</span>
          <p className="text-xl font-black text-rose-700 font-mono tabular-nums mt-1">
            {formatBrl(periodSummary.totalSaidas)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase text-slate-500">Resultado Líquido</span>
          <p
            className={`text-xl font-black font-mono tabular-nums mt-1 ${
              periodSummary.resultado >= 0 ? 'text-indigo-700' : 'text-rose-700'
            }`}
          >
            {periodSummary.resultado < 0 ? '-' : ''}
            {formatBrl(periodSummary.resultado)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase text-slate-500">Lançamentos Mapeados</span>
          <p className="text-xl font-black text-slate-900 font-mono tabular-nums mt-1">
            {periodSummary.count}
          </p>
        </div>
      </div>

      {/* Tabela Principal DRE Gerencial */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
                <th className="p-3.5 pl-4 font-black sticky left-0 bg-slate-900 z-20 min-w-[320px] sm:min-w-[380px]">
                  Plano de Contas / Item ({selectedYear})
                </th>
                <th className="p-3 font-black text-right border-r border-slate-700 bg-slate-800 min-w-[138px]">
                  Total Período
                </th>
                {ALL_MONTHS.map((m, mIdx) => {
                  if (!selectedMonths.includes(mIdx)) return null;
                  return (
                    <th key={m} className="p-3 font-black text-right border-r border-slate-700 min-w-[126px]">
                      {m}/{selectedYear}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {MACRO_ROWS.map((macro) => {
                const isResult = macro.kind === 'result';
                const macroOpen = macro.expandable ? isMacroOpen(macro.key) : false;

                const primaryEntries = macro.expandable
                  ? Object.entries(currentData.byPrimary)
                      .filter(([, p]) => p.section === macro.key)
                      .filter(([, p]) => selectedMonths.some((m) => (p.months[m] || 0) !== 0))
                      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
                  : [];

                const macroTotal = selectedMonths.reduce(
                  (s, m) => s + (currentData.totals[m]?.[macro.key] || 0),
                  0
                );
                const macroAv =
                  totalReceitaBrutaPeriodo > 0 ? (macroTotal / totalReceitaBrutaPeriodo) * 100 : 0;

                return (
                  <React.Fragment key={macro.key}>
                    {/* NÍVEL 0: LINHA MACRO */}
                    <tr
                      onClick={() => macro.expandable && toggleMacro(macro.key)}
                      className={`border-b transition-colors ${
                        isResult
                          ? macroTotal >= 0
                            ? 'bg-slate-900 text-white border-slate-800'
                            : 'bg-rose-950 text-white border-rose-900'
                          : macro.isBold
                          ? 'bg-indigo-50/50 border-slate-200'
                          : 'bg-white hover:bg-slate-50 border-slate-100'
                      } ${macro.expandable ? 'cursor-pointer select-none' : ''}`}
                    >
                      <td
                        className={`p-3 pl-4 text-xs sticky left-0 z-10 ${
                          isResult
                            ? macroTotal >= 0
                              ? 'bg-slate-900 text-white font-black'
                              : 'bg-rose-950 text-white font-black'
                            : macro.isBold
                            ? 'bg-indigo-50 text-slate-900 font-black'
                            : 'bg-white text-slate-900 font-bold'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {macro.expandable ? (
                            macroOpen ? (
                              <ChevronDown className="w-4 h-4 text-indigo-600 shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                            )
                          ) : (
                            <span className="w-4 shrink-0" />
                          )}
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                              isResult
                                ? 'bg-white/15 text-white'
                                : macro.isBold
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {macro.codeHint}
                          </span>
                          <span className="truncate">
                            {macro.kind === 'plus'
                              ? '(+) '
                              : macro.kind === 'minus'
                              ? '(-) '
                              : macro.kind === 'signed'
                              ? '(+/-) '
                              : macro.kind === 'equal'
                              ? '(=) '
                              : '(=) '}
                            {macro.label}
                          </span>
                          {macro.expandable && primaryEntries.length > 0 && (
                            <span className="ml-auto text-[10px] font-semibold text-slate-400 tabular-nums shrink-0">
                              {primaryEntries.length}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Total Período */}
                      <td
                        className={`p-3 text-right font-mono text-xs tabular-nums border-r ${
                          isResult
                            ? 'border-slate-700 bg-slate-800/80 font-black'
                            : 'border-slate-200 bg-slate-50/80 font-black'
                        }`}
                      >
                        <span
                          className={
                            isResult
                              ? macroTotal >= 0
                                ? 'text-emerald-400'
                                : 'text-rose-300'
                              : macro.kind === 'signed'
                              ? macroTotal >= 0
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                              : macro.isCost && macroTotal > 0
                              ? 'text-rose-700'
                              : 'text-slate-900'
                          }
                        >
                          {macroTotal < 0 ? '-' : ''}
                          {formatBrl(macroTotal)}
                        </span>
                        {!isResult && (
                          <div className="text-[9px] text-indigo-600 font-bold tabular-nums">
                            AV {macroAv.toFixed(1)}%
                          </div>
                        )}
                      </td>

                      {ALL_MONTHS.map((_, mIdx) => {
                        if (!selectedMonths.includes(mIdx)) return null;
                        return renderMonthCell(
                          currentData.totals[mIdx]?.[macro.key] || 0,
                          mIdx,
                          macro.key,
                          'macro',
                          '',
                          Boolean(macro.isBold),
                          Boolean(macro.isCost),
                          macro.kind === 'signed',
                          isResult
                        );
                      })}
                    </tr>

                    {/* NÍVEL 1: ABAS PRIMÁRIAS (ex: 7.4 Despesas Administrativas e Gerais) */}
                    {macro.expandable && macroOpen && primaryEntries.length === 0 && (
                      <tr className="bg-slate-50/50 border-b border-slate-100">
                        <td
                          colSpan={selectedMonths.length + 2}
                          className="py-2 pl-12 text-[11px] text-slate-400 italic"
                        >
                          Nenhum lançamento nesta seção no período selecionado.
                        </td>
                      </tr>
                    )}

                    {macro.expandable &&
                      macroOpen &&
                      primaryEntries.map(([pCode, pObj]) => {
                        const pOpen = isPrimaryOpen(pCode);
                        const pTotal = sumSelectedMonths(pObj.months);
                        const secCodes = Array.from(pObj.secondaries)
                          .filter((sc) =>
                            selectedMonths.some((m) => (currentData.bySecondary[sc]?.months[m] || 0) !== 0)
                          )
                          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

                        return (
                          <React.Fragment key={pCode}>
                            <tr
                              onClick={() => togglePrimary(pCode)}
                              className="bg-slate-50/70 hover:bg-slate-100/80 border-b border-slate-100 cursor-pointer select-none"
                            >
                              <td className="py-2.5 pl-9 pr-3 text-[11px] font-bold text-slate-800 sticky left-0 bg-slate-50 z-10">
                                <div className="flex items-center gap-2">
                                  {pOpen ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  )}
                                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 shrink-0">
                                    {pCode}
                                  </span>
                                  <span className="truncate">{pObj.label}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-[11px] font-bold border-r border-slate-200 bg-slate-50 tabular-nums">
                                <span
                                  className={
                                    macro.kind === 'signed'
                                      ? pTotal >= 0
                                        ? 'text-emerald-700'
                                        : 'text-rose-700'
                                      : macro.isCost && pTotal > 0
                                      ? 'text-rose-700'
                                      : 'text-slate-800'
                                  }
                                >
                                  {pTotal < 0 ? '-' : ''}
                                  {formatBrl(pTotal)}
                                </span>
                              </td>
                              {ALL_MONTHS.map((_, mIdx) => {
                                if (!selectedMonths.includes(mIdx)) return null;
                                return renderMonthCell(
                                  pObj.months[mIdx] || 0,
                                  mIdx,
                                  macro.key,
                                  'primary',
                                  pCode,
                                  false,
                                  Boolean(macro.isCost),
                                  macro.kind === 'signed'
                                );
                              })}
                            </tr>

                            {/* NÍVEL 2: ABAS SECUNDÁRIAS (ex: 7.4.01 Material de Escritório) */}
                            {pOpen &&
                              secCodes.map((sCode) => {
                                const sObj = currentData.bySecondary[sCode];
                                if (!sObj) return null;
                                const sOpen = isSecondaryOpen(sCode);
                                const sTotal = sumSelectedMonths(sObj.months);
                                const visibleItems = sObj.entries.filter((e) =>
                                  selectedMonths.includes(e.monthIdx)
                                );

                                return (
                                  <React.Fragment key={sCode}>
                                    <tr
                                      onClick={() => toggleSecondary(sCode)}
                                      className="bg-white hover:bg-indigo-50/40 border-b border-slate-100 cursor-pointer select-none"
                                    >
                                      <td className="py-2 pl-16 pr-3 text-[11px] font-semibold text-slate-700 sticky left-0 bg-white z-10">
                                        <div className="flex items-center gap-2">
                                          {sOpen ? (
                                            <ChevronDown className="w-3 h-3 text-indigo-600 shrink-0" />
                                          ) : (
                                            <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                                          )}
                                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                                            {sCode}
                                          </span>
                                          <span className="truncate">{sObj.label}</span>
                                          <span className="ml-auto text-[10px] text-slate-400 font-normal shrink-0 tabular-nums">
                                            ({visibleItems.length})
                                          </span>
                                        </div>
                                      </td>
                                      <td className="py-2 px-3 text-right font-mono text-[11px] font-semibold border-r border-slate-200 bg-slate-50/40 tabular-nums">
                                        <span
                                          className={
                                            macro.kind === 'signed'
                                              ? sTotal >= 0
                                                ? 'text-emerald-700'
                                                : 'text-rose-700'
                                              : macro.isCost && sTotal > 0
                                              ? 'text-rose-600'
                                              : 'text-slate-700'
                                          }
                                        >
                                          {sTotal < 0 ? '-' : ''}
                                          {formatBrl(sTotal)}
                                        </span>
                                      </td>
                                      {ALL_MONTHS.map((_, mIdx) => {
                                        if (!selectedMonths.includes(mIdx)) return null;
                                        return renderMonthCell(
                                          sObj.months[mIdx] || 0,
                                          mIdx,
                                          macro.key,
                                          'secondary',
                                          sCode,
                                          false,
                                          Boolean(macro.isCost),
                                          macro.kind === 'signed'
                                        );
                                      })}
                                    </tr>

                                    {/* NÍVEL 3: TODOS OS ITENS / LANÇAMENTOS REAIS (ex: Toner, Papel A4, Boleto #...) */}
                                    {sOpen &&
                                      visibleItems.map((entry) => {
                                        const isIn = entry.direction === 'entrada';
                                        const signedItemVal =
                                          (entry.section === 'financeiro' || entry.section === 'naoOperacional') && !isIn
                                            ? -entry.amount
                                            : entry.amount;
                                        return (
                                          <tr
                                            key={entry.id}
                                            className="bg-slate-50/40 hover:bg-slate-100/60 border-b border-slate-100/80"
                                          >
                                            <td className="py-1.5 pl-24 pr-3 text-[11px] text-slate-600 sticky left-0 bg-slate-50 z-10">
                                              <div className="flex items-center gap-2 min-w-0">
                                                {isIn ? (
                                                  <ArrowDownLeft className="w-3 h-3 text-emerald-600 shrink-0" />
                                                ) : (
                                                  <ArrowUpRight className="w-3 h-3 text-rose-500 shrink-0" />
                                                )}
                                                <span className="font-mono text-[10px] text-slate-400 shrink-0 tabular-nums">
                                                  {formatBrDate(entry.date)}
                                                </span>
                                                <span className="truncate font-medium text-slate-700" title={entry.description}>
                                                  {entry.description}
                                                </span>
                                                {entry.paymentMethod && (
                                                  <span className="hidden sm:inline text-[9px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-500 shrink-0">
                                                    {entry.paymentMethod}
                                                  </span>
                                                )}
                                                {entry.status === 'Pendente' && (
                                                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold shrink-0">
                                                    Pendente
                                                  </span>
                                                )}
                                              </div>
                                            </td>
                                            <td
                                              className={`py-1.5 px-3 text-right font-mono text-[10px] font-bold border-r border-slate-200 tabular-nums ${
                                                isIn ? 'text-emerald-700' : 'text-rose-600'
                                              }`}
                                            >
                                              {isIn ? '+' : '-'}
                                              {formatBrl(entry.amount)}
                                            </td>
                                            {ALL_MONTHS.map((_, mIdx) => {
                                              if (!selectedMonths.includes(mIdx)) return null;
                                              const hit = mIdx === entry.monthIdx;
                                              return (
                                                <td
                                                  key={mIdx}
                                                  className="py-1.5 px-2.5 text-right font-mono text-[10px] border-r border-slate-100 tabular-nums"
                                                >
                                                  {hit ? (
                                                    <span className={isIn ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-semibold'}>
                                                      {signedItemVal < 0 ? '-' : ''}
                                                      {formatBrl(signedItemVal)}
                                                    </span>
                                                  ) : (
                                                    <span className="text-slate-200">—</span>
                                                  )}
                                                </td>
                                              );
                                            })}
                                          </tr>
                                        );
                                      })}
                                  </React.Fragment>
                                );
                              })}
                          </React.Fragment>
                        );
                      })}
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
          <p className="font-bold text-slate-900">Como navegar pelos níveis da DRE Gerencial:</p>
          <p>
            Use os botões de bloco no topo: <strong>0 · Fechado</strong> (resumo executivo),{' '}
            <strong>1 · Primárias</strong> (grupos do Plano de Contas, ex.: 7.4 Despesas Administrativas),{' '}
            <strong>2 · Secundárias</strong> (subcontas, ex.: 7.4.01 Material de Escritório) e{' '}
            <strong>3 · Itens</strong> (todos os lançamentos reais de entrada e saída com data, forma de pagamento e valor, ex.: toner, papel, boletos e mensalidades).
          </p>
        </div>
      </div>
    </div>
  );
};

export default ManagementDRE;
