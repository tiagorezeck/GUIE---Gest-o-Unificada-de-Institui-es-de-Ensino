import React, { useMemo } from 'react';
import { useSchoolStore } from '../../services/store';
import { BarChart3, Printer, TrendingUp, TrendingDown, Layers, FileSpreadsheet } from 'lucide-react';
import { formatCurrency } from '../../utils/cashFlowEngine';

export function DRETab() {
  const store = useSchoolStore();

  const dre = useMemo(() => {
    // 1. Receita Bruta: Mensalidades pagas em boletos + outras receitas de transações
    const mensalidadesPagas = store.billets
      .filter((b) => b.status === 'Pago')
      .reduce((s, b) => s + (b.paidAmount || b.amount), 0);

    const outrasReceitas = store.transactions
      .filter((t) => t.type === 'receita' && t.category !== 'Mensalidades')
      .reduce((s, t) => s + t.amount, 0);

    const receitaBruta = mensalidadesPagas + outrasReceitas;

    // 2. Deduções (Bolsas e Descontos) & Impostos das transações reais
    const deducoes = store.transactions
      .filter((t) => t.type === 'despesa' && (t.category === 'Bolsas / Descontos' || t.category === 'Descontos'))
      .reduce((s, t) => s + t.amount, 0);

    const impostos = store.transactions
      .filter((t) => t.type === 'despesa' && (t.category === 'Impostos' || t.category === 'Tributos'))
      .reduce((s, t) => s + t.amount, 0);

    const totalDeducoes = deducoes + impostos;

    // 3. Receita Líquida
    const receitaLiquida = Math.max(0, receitaBruta - totalDeducoes);

    // 4. Custos dos Serviços Prestados (Corpo Docente & Material)
    const folhaProfessores = store.transactions
      .filter((t) => t.type === 'despesa' && (t.category === 'Folha de Pagamento' || t.description.toLowerCase().includes('professor')))
      .reduce((s, t) => s + t.amount, 0);

    const materialDidatico = store.transactions
      .filter((t) => t.type === 'despesa' && t.category === 'Material Didático')
      .reduce((s, t) => s + t.amount, 0);

    const totalCustos = folhaProfessores + materialDidatico;

    // 5. Lucro Bruto
    const lucroBruto = receitaLiquida - totalCustos;
    const margemBruta = receitaLiquida > 0 ? (lucroBruto / receitaLiquida) * 100 : 0;

    // 6. Despesas Operacionais (SG&A)
    const despesasInstalacoes = store.transactions
      .filter((t) => t.type === 'despesa' && t.category === 'Instalações')
      .reduce((s, t) => s + t.amount, 0);

    const despesasMarketing = store.transactions
      .filter((t) => t.type === 'despesa' && (t.category === 'Marketing' || t.category === 'Comercial'))
      .reduce((s, t) => s + t.amount, 0);

    const despesasServicos = store.transactions
      .filter((t) => t.type === 'despesa' && t.category === 'Serviços')
      .reduce((s, t) => s + t.amount, 0);

    const despesasOutras = store.transactions
      .filter(
        (t) =>
          t.type === 'despesa' &&
          !['Folha de Pagamento', 'Material Didático', 'Instalações', 'Marketing', 'Comercial', 'Serviços', 'Impostos', 'Tributos', 'Bolsas / Descontos', 'Tarifas Bancárias', 'Taxas'].includes(t.category)
      )
      .reduce((s, t) => s + t.amount, 0);

    const despesasAdm = despesasServicos + despesasOutras;

    const totalDespesasOperacionais = despesasInstalacoes + despesasMarketing + despesasAdm;

    // 7. EBITDA
    const ebitda = lucroBruto - totalDespesasOperacionais;
    const margemEbitda = receitaLiquida > 0 ? (ebitda / receitaLiquida) * 100 : 0;

    // 8. Resultado Financeiro
    const receitasFinanceiras = store.transactions
      .filter((t) => t.type === 'receita' && t.category === 'Receitas Financeiras')
      .reduce((s, t) => s + t.amount, 0);

    const tarifasBancarias = store.transactions
      .filter((t) => t.type === 'despesa' && (t.category === 'Tarifas Bancárias' || t.category === 'Taxas'))
      .reduce((s, t) => s + t.amount, 0);

    const resultadoFinanceiro = receitasFinanceiras - tarifasBancarias;

    // 9. Resultado Líquido
    const resultadoLiquido = ebitda + resultadoFinanceiro;
    const margemLiquida = receitaBruta > 0 ? (resultadoLiquido / receitaBruta) * 100 : 0;

    return {
      receitaBruta,
      mensalidadesPagas,
      outrasReceitas,
      deducoes,
      impostos,
      totalDeducoes,
      receitaLiquida,
      folhaProfessores,
      materialDidatico,
      totalCustos,
      lucroBruto,
      margemBruta,
      despesasInstalacoes,
      despesasMarketing,
      despesasAdm,
      totalDespesasOperacionais,
      ebitda,
      margemEbitda,
      receitasFinanceiras,
      tarifasBancarias,
      resultadoFinanceiro,
      resultadoLiquido,
      margemLiquida,
    };
  }, [store.billets, store.transactions]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header and Print action */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-indigo-600" />
            <h2 className="text-xl font-black text-slate-900 tracking-tight">
              DRE Contábil - Demonstração do Resultado do Exercício
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Estrutura contábil oficial conforme normas CPC/CFC para instituições de ensino
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="px-3.5 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold font-mono">
            Margem Líquida: {dre.margemLiquida.toFixed(1)}%
          </span>
          <button
            onClick={() => window.print()}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir DRE</span>
          </button>
        </div>
      </div>

      {/* DRE Structured Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="divide-y divide-slate-100 text-xs">
          {/* 1. Receita Bruta */}
          <div className="p-4 bg-slate-50/70 flex justify-between items-center font-bold text-slate-900">
            <span className="text-sm">1. RECEITA OPERACIONAL BRUTA</span>
            <span className="text-sm font-mono text-emerald-700">
              {formatCurrency(dre.receitaBruta)}
            </span>
          </div>
          <div className="px-8 py-2.5 flex justify-between text-slate-600">
            <span>(+) Mensalidades e Matrículas de Cursos</span>
            <span className="font-mono">{formatCurrency(dre.mensalidadesPagas)}</span>
          </div>
          <div className="px-8 py-2.5 flex justify-between text-slate-600">
            <span>(+) Venda de Material Didático, Apostilas & Outras Receitas</span>
            <span className="font-mono">{formatCurrency(dre.outrasReceitas)}</span>
          </div>

          {/* 2. Deduções */}
          <div className="p-4 bg-slate-50/70 flex justify-between items-center font-bold text-rose-700">
            <span>2. (-) DEDUÇÕES DA RECEITA BRUTA</span>
            <span className="font-mono">-{formatCurrency(dre.totalDeducoes)}</span>
          </div>
          <div className="px-8 py-2.5 flex justify-between text-slate-600">
            <span>(-) Bolsas de Estudo e Descontos Pontualidade</span>
            <span className="font-mono text-rose-600">-{formatCurrency(dre.deducoes)}</span>
          </div>
          <div className="px-8 py-2.5 flex justify-between text-slate-600">
            <span>(-) Tributos Incidentes sobre Educação (ISS / Simples Nacional)</span>
            <span className="font-mono text-rose-600">-{formatCurrency(dre.impostos)}</span>
          </div>

          {/* 3. Receita Líquida */}
          <div className="p-4 bg-blue-50/40 flex justify-between items-center font-extrabold text-blue-900">
            <span className="text-sm">3. (=) RECEITA OPERACIONAL LÍQUIDA</span>
            <span className="text-sm font-mono">{formatCurrency(dre.receitaLiquida)}</span>
          </div>

          {/* 4. Custos */}
          <div className="p-4 bg-slate-50/70 flex justify-between items-center font-bold text-orange-700">
            <span>4. (-) CUSTOS DOS SERVIÇOS PRESTADOS (CSP)</span>
            <span className="font-mono">-{formatCurrency(dre.totalCustos)}</span>
          </div>
          <div className="px-8 py-2.5 flex justify-between text-slate-600">
            <span>(-) Salários e Encargos do Corpo Docente (Professores)</span>
            <span className="font-mono text-rose-600">-{formatCurrency(dre.folhaProfessores)}</span>
          </div>
          <div className="px-8 py-2.5 flex justify-between text-slate-600">
            <span>(-) Produção de Material e Licenças Pedagógicas</span>
            <span className="font-mono text-rose-600">-{formatCurrency(dre.materialDidatico)}</span>
          </div>

          {/* 5. Lucro Bruto */}
          <div className="p-4 bg-emerald-50/40 flex justify-between items-center font-extrabold text-emerald-950">
            <span>5. (=) LUCRO BRUTO OPERACIONAL (Margem: {dre.margemBruta.toFixed(1)}%)</span>
            <span className="font-mono text-emerald-700">{formatCurrency(dre.lucroBruto)}</span>
          </div>

          {/* 6. Despesas Operacionais */}
          <div className="p-4 bg-slate-50/70 flex justify-between items-center font-bold text-slate-800">
            <span>6. (-) DESPESAS OPERACIONAIS & ADMINISTRATIVAS (SG&A)</span>
            <span className="font-mono text-rose-700">-{formatCurrency(dre.totalDespesasOperacionais)}</span>
          </div>
          <div className="px-8 py-2.5 flex justify-between text-slate-600">
            <span>(-) Aluguel da Sede, Energia Elétrica, Água & Condomínio</span>
            <span className="font-mono text-rose-600">-{formatCurrency(dre.despesasInstalacoes)}</span>
          </div>
          <div className="px-8 py-2.5 flex justify-between text-slate-600">
            <span>(-) Marketing, Tráfego Pago & Captação Comercial de Alunos</span>
            <span className="font-mono text-rose-600">-{formatCurrency(dre.despesasMarketing)}</span>
          </div>
          <div className="px-8 py-2.5 flex justify-between text-slate-600">
            <span>(-) Secretaria, Equipe de Apoio e Sistemas de Gestão</span>
            <span className="font-mono text-rose-600">-{formatCurrency(dre.despesasAdm)}</span>
          </div>

          {/* 7. EBITDA */}
          <div className="p-4 bg-indigo-50/60 flex justify-between items-center font-extrabold text-indigo-950">
            <span className="text-sm">7. (=) EBITDA / LAJIDA (Margem: {dre.margemEbitda.toFixed(1)}%)</span>
            <span className="text-sm font-mono text-indigo-700">{formatCurrency(dre.ebitda)}</span>
          </div>

          {/* 8. Resultado Financeiro */}
          <div className="p-4 bg-slate-50/70 flex justify-between items-center font-bold text-slate-800">
            <span>8. (+/-) RESULTADO FINANCEIRO LÍQUIDO</span>
            <span className={`font-mono ${dre.resultadoFinanceiro >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
              {formatCurrency(dre.resultadoFinanceiro)}
            </span>
          </div>
          <div className="px-8 py-2.5 flex justify-between text-slate-600">
            <span>(+) Receitas Financeiras (Juros e Multas Recebidos de Atrasos)</span>
            <span className="font-mono text-emerald-600">+{formatCurrency(dre.receitasFinanceiras)}</span>
          </div>
          <div className="px-8 py-2.5 flex justify-between text-slate-600">
            <span>(-) Despesas Financeiras (Tarifas de Boletos, PIX e Bancárias)</span>
            <span className="font-mono text-rose-600">-{formatCurrency(dre.tarifasBancarias)}</span>
          </div>

          {/* 9. Resultado Líquido Final */}
          <div className="p-5 bg-slate-900 text-white flex justify-between items-center font-black rounded-b-3xl">
            <div>
              <span className="text-base tracking-wide block">
                9. (=) RESULTADO LÍQUIDO DO EXERCÍCIO (SUPERÁVIT)
              </span>
              <span className="text-xs text-emerald-400 font-normal">
                Margem Líquida da Escola: {dre.margemLiquida.toFixed(1)}% sobre o faturamento bruto
              </span>
            </div>
            <span className="text-xl font-mono text-emerald-400 tabular-nums">
              {formatCurrency(dre.resultadoLiquido)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
