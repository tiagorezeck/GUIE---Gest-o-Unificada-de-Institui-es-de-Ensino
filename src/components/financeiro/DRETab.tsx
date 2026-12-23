import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { useSchoolStore } from '../../services/store';
import {
  BarChart3,
  Printer,
  Calendar,
  FileSpreadsheet,
  ChevronDown,
  ChevronRight,
  Info,
  Filter,
} from 'lucide-react';
import { formatCurrency } from '../../utils/cashFlowEngine';

const MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const CURRENT_YEAR = new Date().getFullYear();

const normalizeText = (val?: string) =>
  String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export function DRETab() {
  const store = useSchoolStore();

  const [selectedYear, setSelectedYear] = useState<string>('todos');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('ano'); // 'ano' | 's1' | 's2' | 'q1' | 'q2' | 'q3' | 'q4' | 'm:0'..'m:11'
  const [statusFilter, setStatusFilter] = useState<'todos' | 'confirmado'>('todos');
  // Cada área começa recolhida como padrão
  const [expandedAreas, setExpandedAreas] = useState<Record<string, boolean>>({});
  const areaKeys = ['receitaBruta', 'deducoes', 'custos', 'despesasOp', 'financeiro', 'naoOp'] as const;
  const allExpanded = areaKeys.every((k) => Boolean(expandedAreas[k]));
  const toggleArea = (key: string) =>
    setExpandedAreas((prev) => ({ ...prev, [key]: !prev[key] }));
  const setAllAreas = (open: boolean) => {
    const next: Record<string, boolean> = {};
    areaKeys.forEach((k) => {
      next[k] = open;
    });
    setExpandedAreas(next);
  };

  const availableYears = useMemo(() => {
    const years = new Set<number>([CURRENT_YEAR]);
    (store.billets || []).forEach((b) => {
      const d = b.paymentDate || b.paidDate || b.dueDate;
      const y = d ? parseInt(d.slice(0, 4), 10) : NaN;
      if (!isNaN(y) && y >= 2020) years.add(y);
    });
    (store.transactions || []).forEach((t) => {
      const y = t.date ? parseInt(t.date.slice(0, 4), 10) : NaN;
      if (!isNaN(y) && y >= 2020) years.add(y);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [store.billets, store.transactions]);

  const matchesDateFilter = useMemo(() => {
    return (dateStr?: string) => {
      if (!dateStr) return selectedYear === 'todos' && selectedPeriod === 'ano';
      const parts = dateStr.split('-');
      if (parts.length < 2) return true;
      const y = parts[0];
      const m = parseInt(parts[1], 10) - 1; // 0..11

      if (selectedYear !== 'todos' && y !== selectedYear) return false;
      if (selectedPeriod === 'ano') return true;
      if (selectedPeriod === 's1') return m >= 0 && m <= 5;
      if (selectedPeriod === 's2') return m >= 6 && m <= 11;
      if (selectedPeriod === 'q1') return m >= 0 && m <= 2;
      if (selectedPeriod === 'q2') return m >= 3 && m <= 5;
      if (selectedPeriod === 'q3') return m >= 6 && m <= 8;
      if (selectedPeriod === 'q4') return m >= 9 && m <= 11;
      if (selectedPeriod.startsWith('m:')) {
        const targetM = parseInt(selectedPeriod.slice(2), 10);
        return m === targetM;
      }
      return true;
    };
  }, [selectedYear, selectedPeriod]);

  const planoContasMap = useMemo(() => {
    const map = new Map<string, { tipo: string; codigo: string; grupo?: string }>();
    (store.planoContas || []).forEach((pc) => {
      map.set(normalizeText(pc.nome), {
        tipo: pc.tipo,
        codigo: pc.codigo,
        grupo: pc.grupo,
      });
    });
    return map;
  }, [store.planoContas]);

  const dre = useMemo(() => {
    const billets = (store.billets || []).filter(
      (b) => b.status === 'Pago' && matchesDateFilter(b.paymentDate || b.paidDate || b.dueDate)
    );

    const transactions = (store.transactions || []).filter((t) => {
      if (!matchesDateFilter(t.date)) return false;
      if (statusFilter === 'confirmado' && t.status !== 'Confirmado') return false;
      return true;
    });

    // 1. RECEITA OPERACIONAL BRUTA
    const mensalidadesBillets = billets.reduce(
      (s, b) => s + Number(b.paidAmount || b.amount || 0),
      0
    );

    let mensalidadesExtras = 0;
    let vendaMaterial = 0;
    let outrasReceitasOp = 0;
    let receitasFinanceiras = 0;
    let receitasNaoOperacionais = 0;

    // 2. DEDUÇÕES & IMPOSTOS S/ RECEITA
    let deducoesDescontos = 0;
    let impostosSobreReceita = 0;

    // 4. CUSTOS DOS SERVIÇOS PRESTADOS & MERCADORIAS (CSP / CMV)
    let custosDocentes = 0;
    let custosMaterialDidatico = 0;
    let outrosCustosDiretos = 0;

    // 6. DESPESAS OPERACIONAIS (SG&A)
    let despesasPessoalAdm = 0;
    let despesasComerciaisMarketing = 0;
    let despesasInstalacoesUtilidades = 0;
    let despesasGeraisServicos = 0;

    // 8. DEPRECIAÇÃO & AMORTIZAÇÃO
    let depreciacaoAmortizacao = 0;

    // 10. DESPESAS FINANCEIRAS
    let despesasFinanceiras = 0;

    // 11. DESPESAS NÃO OPERACIONAIS
    let despesasNaoOperacionais = 0;

    // 13. PROVISÃO IRPJ / CSLL (Impostos sobre o Lucro)
    let impostosSobreLucro = 0;

    transactions.forEach((t) => {
      const amount = Number(t.amount || 0);
      if (amount <= 0) return;

      const catNorm = normalizeText(t.category);
      const descNorm = normalizeText(t.description);
      const pcMatch = planoContasMap.get(catNorm);

      if (t.type === 'receita') {
        // Avoid double counting paid billets (writeOffBillet creates category: 'Mensalidades' with 'Baixa de Boleto')
        if (catNorm === 'mensalidades' || descNorm.startsWith('baixa de boleto')) {
          return;
        }

        if (
          pcMatch?.tipo === 'financeiro' ||
          catNorm.includes('receita financeira') ||
          catNorm.includes('receitas financeiras') ||
          catNorm.includes('juros recebidos') ||
          catNorm.includes('rendimento')
        ) {
          receitasFinanceiras += amount;
        } else if (
          pcMatch?.tipo === 'nao_operacional' ||
          catNorm.includes('nao operacional') ||
          catNorm.includes('alienacao') ||
          catNorm.includes('ganho de capital')
        ) {
          receitasNaoOperacionais += amount;
        } else if (
          catNorm.includes('material') ||
          catNorm.includes('apostila') ||
          catNorm.includes('livro') ||
          catNorm.includes('uniforme')
        ) {
          vendaMaterial += amount;
        } else if (
          catNorm.includes('mensalidade') ||
          catNorm.includes('matricula') ||
          catNorm.includes('curso')
        ) {
          mensalidadesExtras += amount;
        } else {
          outrasReceitasOp += amount;
        }
        return;
      }

      // DESPESAS / CUSTOS / DEDUÇÕES
      // 13. Impostos sobre o Lucro (IRPJ / CSLL)
      if (
        catNorm.includes('irpj') ||
        catNorm.includes('csll') ||
        catNorm.includes('imposto sobre lucro') ||
        catNorm.includes('impostos sobre o lucro') ||
        catNorm.includes('imposto de renda') ||
        descNorm.includes('irpj') ||
        descNorm.includes('csll')
      ) {
        impostosSobreLucro += amount;
        return;
      }

      // 8. Depreciação & Amortização
      if (
        catNorm.includes('depreciacao') ||
        catNorm.includes('amortizacao') ||
        descNorm.includes('depreciacao') ||
        descNorm.includes('amortizacao')
      ) {
        depreciacaoAmortizacao += amount;
        return;
      }

      // 11. Não Operacional
      if (
        pcMatch?.tipo === 'nao_operacional' ||
        catNorm.includes('nao operacional') ||
        catNorm.includes('perda de capital') ||
        catNorm.includes('extraordinar')
      ) {
        despesasNaoOperacionais += amount;
        return;
      }

      // 10. Despesas Financeiras
      if (
        pcMatch?.tipo === 'financeiro' ||
        catNorm.includes('tarifas bancarias') ||
        catNorm.includes('despesas financeiras') ||
        catNorm === 'taxas' ||
        catNorm.includes('juros pagos') ||
        catNorm.includes('iof') ||
        catNorm.includes('fatura de cartao')
      ) {
        despesasFinanceiras += amount;
        return;
      }

      // 2. Deduções & Impostos sobre Faturamento
      if (
        pcMatch?.tipo === 'deducao' ||
        catNorm.includes('bolsa') ||
        catNorm.includes('desconto') ||
        catNorm.includes('estorno') ||
        catNorm.includes('cancelamento')
      ) {
        deducoesDescontos += amount;
        return;
      }

      if (
        catNorm.includes('imposto') ||
        catNorm.includes('tributo') ||
        catNorm.includes('simples') ||
        catNorm.includes('iss') ||
        catNorm.includes('das') ||
        catNorm.includes('pis') ||
        catNorm.includes('cofins')
      ) {
        impostosSobreReceita += amount;
        return;
      }

      // 4. Custos Diretos (CSP / CMV)
      if (
        catNorm.includes('material didatico') ||
        catNorm.includes('livros didaticos') ||
        catNorm.includes('cmv') ||
        (pcMatch?.tipo === 'custo' && (catNorm.includes('livro') || catNorm.includes('material')))
      ) {
        custosMaterialDidatico += amount;
        return;
      }

      if (
        catNorm.includes('professor') ||
        catNorm.includes('instrutor') ||
        catNorm.includes('corpo docente') ||
        descNorm.includes('professor') ||
        descNorm.includes('docente') ||
        catNorm === 'folha de pagamento'
      ) {
        // Note: if description explicitly points to admin/secretaria, treat as SG&A Pessoal
        if (
          descNorm.includes('secretaria') ||
          descNorm.includes('administrativ') ||
          descNorm.includes('limpeza') ||
          descNorm.includes('comercial')
        ) {
          despesasPessoalAdm += amount;
        } else {
          custosDocentes += amount;
        }
        return;
      }

      if (
        pcMatch?.tipo === 'custo' ||
        catNorm.includes('licenca') ||
        catNorm.includes('software educacional') ||
        catNorm.includes('insumo')
      ) {
        outrosCustosDiretos += amount;
        return;
      }

      // 6. Despesas Operacionais (SG&A)
      if (
        catNorm.includes('pro-labore') ||
        catNorm.includes('pro labore') ||
        catNorm.includes('salarios da equipe administrativa') ||
        catNorm.includes('administracao') ||
        catNorm.includes('folha')
      ) {
        despesasPessoalAdm += amount;
        return;
      }

      if (
        catNorm.includes('marketing') ||
        catNorm.includes('comercial') ||
        catNorm.includes('anuncio') ||
        catNorm.includes('trafego') ||
        catNorm.includes('comissao')
      ) {
        despesasComerciaisMarketing += amount;
        return;
      }

      if (
        catNorm.includes('instalac') ||
        catNorm.includes('aluguel') ||
        catNorm.includes('energia') ||
        catNorm.includes('agua') ||
        catNorm.includes('internet') ||
        catNorm.includes('utilidades') ||
        catNorm.includes('infraestrutura')
      ) {
        despesasInstalacoesUtilidades += amount;
        return;
      }

      despesasGeraisServicos += amount;
    });

    const mensalidadesPagas = mensalidadesBillets + mensalidadesExtras;
    const receitaBruta = mensalidadesPagas + vendaMaterial + outrasReceitasOp;

    const totalDeducoes = deducoesDescontos + impostosSobreReceita;
    const receitaLiquida = receitaBruta - totalDeducoes;

    const totalCustos = custosDocentes + custosMaterialDidatico + outrosCustosDiretos;
    const lucroBruto = receitaLiquida - totalCustos;
    const margemBruta = receitaLiquida > 0 ? (lucroBruto / receitaLiquida) * 100 : 0;

    const totalDespesasOperacionais =
      despesasPessoalAdm +
      despesasComerciaisMarketing +
      despesasInstalacoesUtilidades +
      despesasGeraisServicos;

    // 7. EBITDA / LAJIDA
    const ebitda = lucroBruto - totalDespesasOperacionais;
    const margemEbitda = receitaLiquida > 0 ? (ebitda / receitaLiquida) * 100 : 0;

    // 9. EBIT / LAJIR (EBITDA - Depreciação & Amortização)
    const ebit = ebitda - depreciacaoAmortizacao;
    const margemEbit = receitaLiquida > 0 ? (ebit / receitaLiquida) * 100 : 0;

    // 10. Resultado Financeiro Líquido
    const resultadoFinanceiro = receitasFinanceiras - despesasFinanceiras;

    // 11. Resultado Não Operacional
    const resultadoNaoOperacional = receitasNaoOperacionais - despesasNaoOperacionais;

    // 12. EBT / LAIR (Lucro Antes dos Impostos sobre o Lucro)
    const ebt = ebit + resultadoFinanceiro + resultadoNaoOperacional;
    const margemEbt = receitaLiquida > 0 ? (ebt / receitaLiquida) * 100 : 0;

    // 14. Resultado Líquido do Exercício
    const resultadoLiquido = ebt - impostosSobreLucro;
    const margemLiquidaSobreLiquida =
      receitaLiquida > 0 ? (resultadoLiquido / receitaLiquida) * 100 : 0;
    const margemLiquidaSobreBruta =
      receitaBruta > 0 ? (resultadoLiquido / receitaBruta) * 100 : 0;

    return {
      mensalidadesPagas,
      vendaMaterial,
      outrasReceitasOp,
      receitaBruta,
      deducoesDescontos,
      impostosSobreReceita,
      totalDeducoes,
      receitaLiquida,
      custosDocentes,
      custosMaterialDidatico,
      outrosCustosDiretos,
      totalCustos,
      lucroBruto,
      margemBruta,
      despesasPessoalAdm,
      despesasComerciaisMarketing,
      despesasInstalacoesUtilidades,
      despesasGeraisServicos,
      totalDespesasOperacionais,
      ebitda,
      margemEbitda,
      depreciacaoAmortizacao,
      ebit,
      margemEbit,
      receitasFinanceiras,
      despesasFinanceiras,
      resultadoFinanceiro,
      receitasNaoOperacionais,
      despesasNaoOperacionais,
      resultadoNaoOperacional,
      ebt,
      margemEbt,
      impostosSobreLucro,
      resultadoLiquido,
      margemLiquidaSobreLiquida,
      margemLiquidaSobreBruta,
      pendingCount: (store.transactions || []).filter(
        (t) => matchesDateFilter(t.date) && t.status === 'Pendente'
      ).length,
    };
  }, [store.billets, store.transactions, matchesDateFilter, statusFilter, planoContasMap]);

  const avBruta = (val: number) =>
    dre.receitaBruta > 0 ? `${((val / dre.receitaBruta) * 100).toFixed(1)}%` : '0,0%';
  const avLiquida = (val: number) =>
    dre.receitaLiquida > 0 ? `${((val / dre.receitaLiquida) * 100).toFixed(1)}%` : '0,0%';

  const formatSigned = (val: number, sign: '+' | '-' | 'signed' | 'neutral') => {
    const abs = Math.abs(val);
    if (sign === '-') return val === 0 ? formatCurrency(0) : `-${formatCurrency(abs)}`;
    if (sign === '+') return val === 0 ? formatCurrency(0) : `+${formatCurrency(abs)}`;
    if (sign === 'signed') {
      if (val > 0) return `+${formatCurrency(abs)}`;
      if (val < 0) return `-${formatCurrency(abs)}`;
      return formatCurrency(0);
    }
    return val < 0 ? `-${formatCurrency(abs)}` : formatCurrency(abs);
  };

  const handleExportExcel = () => {
    const rows = [
      ['DRE CONTÁBIL - DEMONSTRAÇÃO DO RESULTADO DO EXERCÍCIO (CPC 26 / CFC)', '', '', ''],
      [
        `Período: ${selectedYear === 'todos' ? 'Todos os Anos' : selectedYear} • ${
          selectedPeriod === 'ano'
            ? 'Ano Completo'
            : selectedPeriod.startsWith('m:')
            ? MONTHS[parseInt(selectedPeriod.slice(2), 10)]
            : selectedPeriod.toUpperCase()
        }`,
        '',
        '',
        '',
      ],
      ['Estrutura Contábil', 'Valor (R$)', 'AV % (Rec. Bruta)', 'AV % (Rec. Líquida)'],
      ['1. RECEITA OPERACIONAL BRUTA', dre.receitaBruta, avBruta(dre.receitaBruta), avLiquida(dre.receitaBruta)],
      ['   (+) Mensalidades e Matrículas de Cursos', dre.mensalidadesPagas, avBruta(dre.mensalidadesPagas), avLiquida(dre.mensalidadesPagas)],
      ['   (+) Venda de Material Didático, Apostilas e Livros', dre.vendaMaterial, avBruta(dre.vendaMaterial), avLiquida(dre.vendaMaterial)],
      ['   (+) Outras Receitas Operacionais', dre.outrasReceitasOp, avBruta(dre.outrasReceitasOp), avLiquida(dre.outrasReceitasOp)],
      ['2. (-) DEDUÇÕES DA RECEITA BRUTA', -dre.totalDeducoes, avBruta(-dre.totalDeducoes), avLiquida(-dre.totalDeducoes)],
      ['   (-) Bolsas de Estudo, Descontos e Estornos', -dre.deducoesDescontos, avBruta(-dre.deducoesDescontos), avLiquida(-dre.deducoesDescontos)],
      ['   (-) Tributos s/ Receita (ISS / PIS / COFINS / Simples)', -dre.impostosSobreReceita, avBruta(-dre.impostosSobreReceita), avLiquida(-dre.impostosSobreReceita)],
      ['3. (=) RECEITA OPERACIONAL LÍQUIDA', dre.receitaLiquida, avBruta(dre.receitaLiquida), avLiquida(dre.receitaLiquida)],
      ['4. (-) CUSTOS DOS SERVIÇOS PRESTADOS (CSP / CMV)', -dre.totalCustos, avBruta(-dre.totalCustos), avLiquida(-dre.totalCustos)],
      ['   (-) Folha e Encargos do Corpo Docente', -dre.custosDocentes, avBruta(-dre.custosDocentes), avLiquida(-dre.custosDocentes)],
      ['   (-) Material Didático e Mercadorias (CMV)', -dre.custosMaterialDidatico, avBruta(-dre.custosMaterialDidatico), avLiquida(-dre.custosMaterialDidatico)],
      ['   (-) Outros Custos Diretos & Softwares Educacionais', -dre.outrosCustosDiretos, avBruta(-dre.outrosCustosDiretos), avLiquida(-dre.outrosCustosDiretos)],
      ['5. (=) LUCRO BRUTO OPERACIONAL', dre.lucroBruto, avBruta(dre.lucroBruto), avLiquida(dre.lucroBruto)],
      ['6. (-) DESPESAS OPERACIONAIS & ADMINISTRATIVAS (SG&A)', -dre.totalDespesasOperacionais, avBruta(-dre.totalDespesasOperacionais), avLiquida(-dre.totalDespesasOperacionais)],
      ['   (-) Pessoal Administrativo, Encargos & Pró-Labore', -dre.despesasPessoalAdm, avBruta(-dre.despesasPessoalAdm), avLiquida(-dre.despesasPessoalAdm)],
      ['   (-) Marketing, Tráfego Pago & Captação Comercial', -dre.despesasComerciaisMarketing, avBruta(-dre.despesasComerciaisMarketing), avLiquida(-dre.despesasComerciaisMarketing)],
      ['   (-) Instalações & Utilidades (Aluguel, Energia, Água, Internet)', -dre.despesasInstalacoesUtilidades, avBruta(-dre.despesasInstalacoesUtilidades), avLiquida(-dre.despesasInstalacoesUtilidades)],
      ['   (-) Serviços Terceirizados, Suprimentos & Despesas Gerais', -dre.despesasGeraisServicos, avBruta(-dre.despesasGeraisServicos), avLiquida(-dre.despesasGeraisServicos)],
      ['7. (=) EBITDA / LAJIDA', dre.ebitda, avBruta(dre.ebitda), avLiquida(dre.ebitda)],
      ['8. (-) DEPRECIAÇÃO E AMORTIZAÇÃO (D&A)', -dre.depreciacaoAmortizacao, avBruta(-dre.depreciacaoAmortizacao), avLiquida(-dre.depreciacaoAmortizacao)],
      ['9. (=) EBIT / LAJIR (Resultado Operacional)', dre.ebit, avBruta(dre.ebit), avLiquida(dre.ebit)],
      ['10. (+/-) RESULTADO FINANCEIRO LÍQUIDO', dre.resultadoFinanceiro, avBruta(dre.resultadoFinanceiro), avLiquida(dre.resultadoFinanceiro)],
      ['   (+) Receitas Financeiras (Juros e Multas Recebidos)', dre.receitasFinanceiras, avBruta(dre.receitasFinanceiras), avLiquida(dre.receitasFinanceiras)],
      ['   (-) Despesas Financeiras (Juros Pagos e Tarifas Bancárias)', -dre.despesasFinanceiras, avBruta(-dre.despesasFinanceiras), avLiquida(-dre.despesasFinanceiras)],
      ['11. (+/-) RESULTADO NÃO OPERACIONAL', dre.resultadoNaoOperacional, avBruta(dre.resultadoNaoOperacional), avLiquida(dre.resultadoNaoOperacional)],
      ['   (+) Receitas Não Operacionais / Ganhos de Capital', dre.receitasNaoOperacionais, avBruta(dre.receitasNaoOperacionais), avLiquida(dre.receitasNaoOperacionais)],
      ['   (-) Despesas Não Operacionais / Perdas Extraordinárias', -dre.despesasNaoOperacionais, avBruta(-dre.despesasNaoOperacionais), avLiquida(-dre.despesasNaoOperacionais)],
      ['12. (=) EBT / LAIR (Lucro Antes dos Impostos sobre o Lucro)', dre.ebt, avBruta(dre.ebt), avLiquida(dre.ebt)],
      ['13. (-) PROVISÃO PARA IMPOSTOS SOBRE O LUCRO (IRPJ / CSLL)', -dre.impostosSobreLucro, avBruta(-dre.impostosSobreLucro), avLiquida(-dre.impostosSobreLucro)],
      ['14. (=) RESULTADO LÍQUIDO DO EXERCÍCIO', dre.resultadoLiquido, avBruta(dre.resultadoLiquido), avLiquida(dre.resultadoLiquido)],
    ];

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 58 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'DRE Contábil');
    XLSX.writeFile(
      wb,
      `DRE_Contabil_${selectedYear === 'todos' ? 'Geral' : selectedYear}_${selectedPeriod}.xlsx`
    );
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header & Period Filters */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <BarChart3 className="w-6 h-6 text-indigo-600" />
              <h2 className="text-xl font-black text-slate-900 tracking-tight">
                DRE Contábil - Demonstração do Resultado do Exercício
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Estrutura contábil completa (CPC 26 / CFC) com Receita Líquida, Lucro Bruto, EBITDA, D&A, EBIT, Resultado Financeiro, EBT (LAIR), IRPJ/CSLL e Lucro Líquido.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAllAreas(!allExpanded)}
              className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              {allExpanded ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
              <span>{allExpanded ? 'Recolher Todas' : 'Expandir Todas'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-2xs"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Exportar Excel</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir</span>
            </button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
              <span className="text-[10.5px] font-bold uppercase text-slate-500">Ano:</span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="bg-transparent font-bold text-slate-900 outline-none cursor-pointer"
              >
                <option value="todos">Todos os Anos</option>
                {availableYears.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
              <Filter className="w-3.5 h-3.5 text-indigo-600" />
              <span className="text-[10.5px] font-bold uppercase text-slate-500">Período:</span>
              <select
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="bg-transparent font-bold text-slate-900 outline-none cursor-pointer"
              >
                <option value="ano">Ano Completo</option>
                <option value="s1">1º Semestre (Jan-Jun)</option>
                <option value="s2">2º Semestre (Jul-Dez)</option>
                <option value="q1">1º Trimestre (Jan-Mar)</option>
                <option value="q2">2º Trimestre (Abr-Jun)</option>
                <option value="q3">3º Trimestre (Jul-Set)</option>
                <option value="q4">4º Trimestre (Out-Dez)</option>
                {MONTHS.map((mName, idx) => (
                  <option key={mName} value={`m:${idx}`}>
                    {mName}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setStatusFilter('todos')}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition ${
                  statusFilter === 'todos'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos ({dre.pendingCount > 0 ? `+${dre.pendingCount} pend.` : 'Realizado'})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('confirmado')}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition ${
                  statusFilter === 'confirmado'
                    ? 'bg-white text-emerald-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Somente Confirmados
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-xl text-[11px] font-bold font-mono border ${
                dre.resultadoLiquido >= 0
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              Margem Líquida (s/ Rec. Líq.): {dre.margemLiquidaSobreLiquida.toFixed(1)}%
            </span>
          </div>
        </div>
      </div>

      {/* Top KPI Cards (Completeness with EBITDA, EBIT, EBT, Net Result) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          {
            label: 'Receita Líquida',
            value: dre.receitaLiquida,
            sub: `Bruta: ${formatCurrency(dre.receitaBruta)}`,
            tone: 'border-blue-200 bg-blue-50/40 text-blue-900',
          },
          {
            label: 'Lucro Bruto',
            value: dre.lucroBruto,
            sub: `Margem: ${dre.margemBruta.toFixed(1)}%`,
            tone: 'border-emerald-200 bg-emerald-50/40 text-emerald-900',
          },
          {
            label: 'EBITDA / LAJIDA',
            value: dre.ebitda,
            sub: `Margem: ${dre.margemEbitda.toFixed(1)}%`,
            tone: 'border-indigo-200 bg-indigo-50/40 text-indigo-900',
          },
          {
            label: 'EBIT / LAJIR',
            value: dre.ebit,
            sub: `Margem: ${dre.margemEbit.toFixed(1)}%`,
            tone: 'border-violet-200 bg-violet-50/40 text-violet-900',
          },
          {
            label: 'EBT / LAIR',
            value: dre.ebt,
            sub: `Margem: ${dre.margemEbt.toFixed(1)}%`,
            tone: 'border-amber-200 bg-amber-50/40 text-amber-900',
          },
          {
            label: 'Resultado Líquido',
            value: dre.resultadoLiquido,
            sub: `Margem: ${dre.margemLiquidaSobreLiquida.toFixed(1)}%`,
            tone:
              dre.resultadoLiquido >= 0
                ? 'border-emerald-400 bg-slate-900 text-white'
                : 'border-rose-400 bg-rose-950 text-white',
            isDark: true,
          },
        ].map((card) => (
          <div key={card.label} className={`p-3.5 rounded-2xl border shadow-2xs ${card.tone}`}>
            <span
              className={`text-[10px] font-black uppercase tracking-wider block ${
                card.isDark ? 'text-slate-300' : 'opacity-75'
              }`}
            >
              {card.label}
            </span>
            <span
              className={`text-sm sm:text-base font-black font-mono tabular-nums block mt-1 ${
                card.isDark
                  ? dre.resultadoLiquido >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                  : card.value < 0
                  ? 'text-rose-700'
                  : ''
              }`}
            >
              {formatSigned(card.value, 'neutral')}
            </span>
            <span
              className={`text-[10px] font-medium block mt-0.5 ${
                card.isDark ? 'text-slate-400' : 'opacity-75'
              }`}
            >
              {card.sub}
            </span>
          </div>
        ))}
      </div>

      {/* DRE Structured Contábil Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[680px]">
            <thead>
              <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
                <th className="p-3.5 pl-5 font-black">Conta / Estrutura Contábil (CPC 26)</th>
                <th className="p-3.5 text-right font-black w-40">Valor (R$)</th>
                <th className="p-3.5 text-right font-black w-32">AV % (Rec. Bruta)</th>
                <th className="p-3.5 pr-5 text-right font-black w-32">AV % (Rec. Líq.)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {/* 1. RECEITA OPERACIONAL BRUTA */}
              <tr
                onClick={() => toggleArea('receitaBruta')}
                className="bg-slate-50/80 hover:bg-slate-100/80 font-bold text-slate-900 cursor-pointer select-none transition"
              >
                <td className="p-3.5 pl-5 text-sm">
                  <div className="flex items-center gap-2">
                    {expandedAreas.receitaBruta ? (
                      <ChevronDown className="w-4 h-4 text-indigo-600 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span>1. RECEITA OPERACIONAL BRUTA</span>
                  </div>
                </td>
                <td className="p-3.5 text-right font-mono text-sm text-emerald-700">
                  {formatCurrency(dre.receitaBruta)}
                </td>
                <td className="p-3.5 text-right font-mono text-slate-600">{avBruta(dre.receitaBruta)}</td>
                <td className="p-3.5 pr-5 text-right font-mono text-slate-500">{avLiquida(dre.receitaBruta)}</td>
              </tr>
              {expandedAreas.receitaBruta && (
                <>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(+) Mensalidades e Matrículas de Cursos</td>
                    <td className="py-2.5 px-3.5 text-right font-mono">{formatCurrency(dre.mensalidadesPagas)}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.mensalidadesPagas)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.mensalidadesPagas)}</td>
                  </tr>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(+) Venda de Material Didático, Apostilas & Livros</td>
                    <td className="py-2.5 px-3.5 text-right font-mono">{formatCurrency(dre.vendaMaterial)}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.vendaMaterial)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.vendaMaterial)}</td>
                  </tr>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(+) Outras Receitas Operacionais (Certificados, Taxas & Serviços)</td>
                    <td className="py-2.5 px-3.5 text-right font-mono">{formatCurrency(dre.outrasReceitasOp)}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.outrasReceitasOp)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.outrasReceitasOp)}</td>
                  </tr>
                </>
              )}

              {/* 2. DEDUÇÕES */}
              <tr
                onClick={() => toggleArea('deducoes')}
                className="bg-slate-50/80 hover:bg-slate-100/80 font-bold text-rose-700 cursor-pointer select-none transition"
              >
                <td className="p-3.5 pl-5">
                  <div className="flex items-center gap-2">
                    {expandedAreas.deducoes ? (
                      <ChevronDown className="w-4 h-4 text-rose-600 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span>2. (-) DEDUÇÕES DA RECEITA BRUTA</span>
                  </div>
                </td>
                <td className="p-3.5 text-right font-mono">{formatSigned(dre.totalDeducoes, '-')}</td>
                <td className="p-3.5 text-right font-mono text-rose-600">{avBruta(dre.totalDeducoes)}</td>
                <td className="p-3.5 pr-5 text-right font-mono text-rose-500">{avLiquida(dre.totalDeducoes)}</td>
              </tr>
              {expandedAreas.deducoes && (
                <>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(-) Bolsas de Estudo, Descontos Pontualidade & Cancelamentos</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-rose-600">{formatSigned(dre.deducoesDescontos, '-')}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.deducoesDescontos)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.deducoesDescontos)}</td>
                  </tr>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(-) Tributos sobre Faturamento (ISS / PIS / COFINS / Simples Nacional)</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-rose-600">{formatSigned(dre.impostosSobreReceita, '-')}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.impostosSobreReceita)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.impostosSobreReceita)}</td>
                  </tr>
                </>
              )}

              {/* 3. RECEITA LÍQUIDA */}
              <tr className="bg-blue-50/60 font-extrabold text-blue-950">
                <td className="p-3.5 pl-5 text-sm">3. (=) RECEITA OPERACIONAL LÍQUIDA</td>
                <td className="p-3.5 text-right font-mono text-sm text-blue-800">{formatSigned(dre.receitaLiquida, 'neutral')}</td>
                <td className="p-3.5 text-right font-mono text-blue-700">{avBruta(dre.receitaLiquida)}</td>
                <td className="p-3.5 pr-5 text-right font-mono text-blue-900">100,0%</td>
              </tr>

              {/* 4. CUSTOS DOS SERVIÇOS PRESTADOS (CSP / CMV) */}
              <tr
                onClick={() => toggleArea('custos')}
                className="bg-slate-50/80 hover:bg-slate-100/80 font-bold text-orange-700 cursor-pointer select-none transition"
              >
                <td className="p-3.5 pl-5">
                  <div className="flex items-center gap-2">
                    {expandedAreas.custos ? (
                      <ChevronDown className="w-4 h-4 text-orange-600 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span>4. (-) CUSTOS DOS SERVIÇOS PRESTADOS & MERCADORIAS (CSP / CMV)</span>
                  </div>
                </td>
                <td className="p-3.5 text-right font-mono">{formatSigned(dre.totalCustos, '-')}</td>
                <td className="p-3.5 text-right font-mono text-orange-700">{avBruta(dre.totalCustos)}</td>
                <td className="p-3.5 pr-5 text-right font-mono text-orange-600">{avLiquida(dre.totalCustos)}</td>
              </tr>
              {expandedAreas.custos && (
                <>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(-) Salários, Honorários e Encargos do Corpo Docente (Professores)</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-rose-600">{formatSigned(dre.custosDocentes, '-')}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.custosDocentes)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.custosDocentes)}</td>
                  </tr>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(-) Custo de Material Didático, Apostilas & Livros (CMV)</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-rose-600">{formatSigned(dre.custosMaterialDidatico, '-')}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.custosMaterialDidatico)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.custosMaterialDidatico)}</td>
                  </tr>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(-) Outros Custos Diretos, Softwares Educacionais & Insumos de Lab</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-rose-600">{formatSigned(dre.outrosCustosDiretos, '-')}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.outrosCustosDiretos)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.outrosCustosDiretos)}</td>
                  </tr>
                </>
              )}

              {/* 5. LUCRO BRUTO */}
              <tr className="bg-emerald-50/50 font-extrabold text-emerald-950">
                <td className="p-3.5 pl-5 text-sm">
                  5. (=) LUCRO BRUTO OPERACIONAL{' '}
                  <span className="text-xs font-semibold text-emerald-700 ml-1">
                    (Margem Bruta: {dre.margemBruta.toFixed(1)}%)
                  </span>
                </td>
                <td className={`p-3.5 text-right font-mono text-sm ${dre.lucroBruto >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {formatSigned(dre.lucroBruto, 'neutral')}
                </td>
                <td className="p-3.5 text-right font-mono text-emerald-700">{avBruta(dre.lucroBruto)}</td>
                <td className="p-3.5 pr-5 text-right font-mono text-emerald-800">{avLiquida(dre.lucroBruto)}</td>
              </tr>

              {/* 6. DESPESAS OPERACIONAIS */}
              <tr
                onClick={() => toggleArea('despesasOp')}
                className="bg-slate-50/80 hover:bg-slate-100/80 font-bold text-slate-800 cursor-pointer select-none transition"
              >
                <td className="p-3.5 pl-5">
                  <div className="flex items-center gap-2">
                    {expandedAreas.despesasOp ? (
                      <ChevronDown className="w-4 h-4 text-indigo-600 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span>6. (-) DESPESAS OPERACIONAIS & ADMINISTRATIVAS (SG&A)</span>
                  </div>
                </td>
                <td className="p-3.5 text-right font-mono text-rose-700">
                  {formatSigned(dre.totalDespesasOperacionais, '-')}
                </td>
                <td className="p-3.5 text-right font-mono text-slate-600">{avBruta(dre.totalDespesasOperacionais)}</td>
                <td className="p-3.5 pr-5 text-right font-mono text-slate-600">{avLiquida(dre.totalDespesasOperacionais)}</td>
              </tr>
              {expandedAreas.despesasOp && (
                <>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(-) Pessoal Administrativo, Encargos & Pró-Labore</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-rose-600">{formatSigned(dre.despesasPessoalAdm, '-')}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.despesasPessoalAdm)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.despesasPessoalAdm)}</td>
                  </tr>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(-) Despesas Comerciais, Marketing & Captação de Alunos</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-rose-600">{formatSigned(dre.despesasComerciaisMarketing, '-')}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.despesasComerciaisMarketing)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.despesasComerciaisMarketing)}</td>
                  </tr>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(-) Ocupação, Instalações & Utilidades (Aluguel, Energia, Água, Internet)</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-rose-600">{formatSigned(dre.despesasInstalacoesUtilidades, '-')}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.despesasInstalacoesUtilidades)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.despesasInstalacoesUtilidades)}</td>
                  </tr>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(-) Serviços Terceirizados, Sistemas, Suprimentos & Gerais</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-rose-600">{formatSigned(dre.despesasGeraisServicos, '-')}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.despesasGeraisServicos)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.despesasGeraisServicos)}</td>
                  </tr>
                </>
              )}

              {/* 7. EBITDA */}
              <tr className="bg-indigo-50/60 font-extrabold text-indigo-950">
                <td className="p-3.5 pl-5 text-sm">
                  7. (=) EBITDA / LAJIDA{' '}
                  <span className="text-xs font-semibold text-indigo-700 ml-1">
                    (Margem EBITDA: {dre.margemEbitda.toFixed(1)}%)
                  </span>
                </td>
                <td className={`p-3.5 text-right font-mono text-sm ${dre.ebitda >= 0 ? 'text-indigo-700' : 'text-rose-700'}`}>
                  {formatSigned(dre.ebitda, 'neutral')}
                </td>
                <td className="p-3.5 text-right font-mono text-indigo-700">{avBruta(dre.ebitda)}</td>
                <td className="p-3.5 pr-5 text-right font-mono text-indigo-800">{avLiquida(dre.ebitda)}</td>
              </tr>

              {/* 8. DEPRECIAÇÃO E AMORTIZAÇÃO */}
              <tr className="bg-slate-50/70 font-bold text-slate-700">
                <td className="p-3.5 pl-5">8. (-) DEPRECIAÇÃO E AMORTIZAÇÃO (D&A)</td>
                <td className="p-3.5 text-right font-mono text-rose-600">
                  {formatSigned(dre.depreciacaoAmortizacao, '-')}
                </td>
                <td className="p-3.5 text-right font-mono text-slate-500">{avBruta(dre.depreciacaoAmortizacao)}</td>
                <td className="p-3.5 pr-5 text-right font-mono text-slate-500">{avLiquida(dre.depreciacaoAmortizacao)}</td>
              </tr>

              {/* 9. EBIT / LAJIR */}
              <tr className="bg-violet-50/60 font-extrabold text-violet-950">
                <td className="p-3.5 pl-5 text-sm">
                  9. (=) EBIT / LAJIR (Resultado Operacional Antes do Financeiro){' '}
                  <span className="text-xs font-semibold text-violet-700 ml-1">
                    (Margem EBIT: {dre.margemEbit.toFixed(1)}%)
                  </span>
                </td>
                <td className={`p-3.5 text-right font-mono text-sm ${dre.ebit >= 0 ? 'text-violet-800' : 'text-rose-700'}`}>
                  {formatSigned(dre.ebit, 'neutral')}
                </td>
                <td className="p-3.5 text-right font-mono text-violet-700">{avBruta(dre.ebit)}</td>
                <td className="p-3.5 pr-5 text-right font-mono text-violet-800">{avLiquida(dre.ebit)}</td>
              </tr>

              {/* 10. RESULTADO FINANCEIRO */}
              <tr
                onClick={() => toggleArea('financeiro')}
                className="bg-slate-50/80 hover:bg-slate-100/80 font-bold text-slate-800 cursor-pointer select-none transition"
              >
                <td className="p-3.5 pl-5">
                  <div className="flex items-center gap-2">
                    {expandedAreas.financeiro ? (
                      <ChevronDown className="w-4 h-4 text-teal-600 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span>10. (+/-) RESULTADO FINANCEIRO LÍQUIDO</span>
                  </div>
                </td>
                <td className={`p-3.5 text-right font-mono ${dre.resultadoFinanceiro >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {formatSigned(dre.resultadoFinanceiro, 'signed')}
                </td>
                <td className="p-3.5 text-right font-mono text-slate-500">{avBruta(dre.resultadoFinanceiro)}</td>
                <td className="p-3.5 pr-5 text-right font-mono text-slate-500">{avLiquida(dre.resultadoFinanceiro)}</td>
              </tr>
              {expandedAreas.financeiro && (
                <>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(+) Receitas Financeiras (Juros, Multas Recebidos & Rendimentos)</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-emerald-600">{formatSigned(dre.receitasFinanceiras, '+')}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.receitasFinanceiras)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.receitasFinanceiras)}</td>
                  </tr>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(-) Despesas Financeiras (Juros Pagos, IOF, Tarifas Bancárias & Boletos/Cartão)</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-rose-600">{formatSigned(dre.despesasFinanceiras, '-')}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.despesasFinanceiras)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.despesasFinanceiras)}</td>
                  </tr>
                </>
              )}

              {/* 11. RESULTADO NÃO OPERACIONAL */}
              <tr
                onClick={() => toggleArea('naoOp')}
                className="bg-slate-50/80 hover:bg-slate-100/80 font-bold text-slate-800 cursor-pointer select-none transition"
              >
                <td className="p-3.5 pl-5">
                  <div className="flex items-center gap-2">
                    {expandedAreas.naoOp ? (
                      <ChevronDown className="w-4 h-4 text-slate-700 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span>11. (+/-) RESULTADO NÃO OPERACIONAL (Extraordinário)</span>
                  </div>
                </td>
                <td className={`p-3.5 text-right font-mono ${dre.resultadoNaoOperacional >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {formatSigned(dre.resultadoNaoOperacional, 'signed')}
                </td>
                <td className="p-3.5 text-right font-mono text-slate-500">{avBruta(dre.resultadoNaoOperacional)}</td>
                <td className="p-3.5 pr-5 text-right font-mono text-slate-500">{avLiquida(dre.resultadoNaoOperacional)}</td>
              </tr>
              {expandedAreas.naoOp && (
                <>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(+) Receitas Não Operacionais / Ganhos de Capital na Alienação de Bens</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-emerald-600">{formatSigned(dre.receitasNaoOperacionais, '+')}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.receitasNaoOperacionais)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.receitasNaoOperacionais)}</td>
                  </tr>
                  <tr className="text-slate-600 hover:bg-slate-50/50">
                    <td className="py-2.5 pl-11 pr-3">(-) Despesas Não Operacionais / Perdas Extraordinárias</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-rose-600">{formatSigned(dre.despesasNaoOperacionais, '-')}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">{avBruta(dre.despesasNaoOperacionais)}</td>
                    <td className="py-2.5 pr-5 text-right font-mono text-slate-400">{avLiquida(dre.despesasNaoOperacionais)}</td>
                  </tr>
                </>
              )}

              {/* 12. EBT / LAIR */}
              <tr className="bg-amber-50/70 font-extrabold text-amber-950">
                <td className="p-3.5 pl-5 text-sm">
                  12. (=) EBT / LAIR (Lucro Antes dos Impostos sobre o Lucro){' '}
                  <span className="text-xs font-semibold text-amber-800 ml-1">
                    (Margem EBT: {dre.margemEbt.toFixed(1)}%)
                  </span>
                </td>
                <td className={`p-3.5 text-right font-mono text-sm ${dre.ebt >= 0 ? 'text-amber-900' : 'text-rose-700'}`}>
                  {formatSigned(dre.ebt, 'neutral')}
                </td>
                <td className="p-3.5 text-right font-mono text-amber-800">{avBruta(dre.ebt)}</td>
                <td className="p-3.5 pr-5 text-right font-mono text-amber-900">{avLiquida(dre.ebt)}</td>
              </tr>

              {/* 13. PROVISÃO IRPJ / CSLL */}
              <tr className="bg-slate-50/70 font-bold text-rose-700">
                <td className="p-3.5 pl-5">13. (-) PROVISÃO PARA IMPOSTOS SOBRE O LUCRO (IRPJ / CSLL)</td>
                <td className="p-3.5 text-right font-mono text-rose-600">
                  {formatSigned(dre.impostosSobreLucro, '-')}
                </td>
                <td className="p-3.5 text-right font-mono text-slate-500">{avBruta(dre.impostosSobreLucro)}</td>
                <td className="p-3.5 pr-5 text-right font-mono text-slate-500">{avLiquida(dre.impostosSobreLucro)}</td>
              </tr>

              {/* 14. RESULTADO LÍQUIDO FINAL */}
              <tr
                className={`font-black text-white ${
                  dre.resultadoLiquido >= 0 ? 'bg-slate-900' : 'bg-rose-950'
                }`}
              >
                <td className="p-5 pl-5">
                  <span className="text-sm sm:text-base tracking-wide block">
                    14. (=) RESULTADO LÍQUIDO DO EXERCÍCIO (
                    {dre.resultadoLiquido >= 0 ? 'SUPERÁVIT / LUCRO' : 'DÉFICIT / PREJUÍZO'})
                  </span>
                  <span
                    className={`text-xs font-normal ${
                      dre.resultadoLiquido >= 0 ? 'text-emerald-400' : 'text-rose-300'
                    }`}
                  >
                    Margem Líquida s/ Receita Líquida: {dre.margemLiquidaSobreLiquida.toFixed(1)}% • s/ Faturamento Bruto: {dre.margemLiquidaSobreBruta.toFixed(1)}%
                  </span>
                </td>
                <td
                  className={`p-5 text-right font-mono text-lg sm:text-xl tabular-nums ${
                    dre.resultadoLiquido >= 0 ? 'text-emerald-400' : 'text-rose-300'
                  }`}
                >
                  {formatSigned(dre.resultadoLiquido, 'neutral')}
                </td>
                <td className="p-5 text-right font-mono text-sm text-slate-200">
                  {avBruta(dre.resultadoLiquido)}
                </td>
                <td className="p-5 pr-5 text-right font-mono text-sm text-slate-200">
                  {avLiquida(dre.resultadoLiquido)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Explanatory Note */}
      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-start gap-3">
        <Info className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 space-y-1">
          <p className="font-bold text-slate-900">Estrutura Contábil Completa (CPC 26 / Lei 6.404):</p>
          <p>
            A DRE Contábil separa os tributos sobre faturamento (grupo 2 — ISS/Simples) da provisão de impostos sobre o lucro (grupo 13 — IRPJ/CSLL), apura o EBITDA antes de Depreciação e Amortização (D&A), calcula o EBIT (LAJIR) antes do resultado financeiro e não operacional, e consolida o EBT (LAIR) até o Resultado Líquido do Exercício.
          </p>
        </div>
      </div>
    </div>
  );
}
