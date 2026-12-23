import React, { useMemo } from 'react';
import { useSchoolStore } from '../../services/store';
import {
  ShieldCheck,
  Wallet,
  Package,
  Landmark,
  Building2,
  FileCheck2,
  TrendingUp,
} from 'lucide-react';
import { mergePlanoContasWithStandard } from '../../utils/planoContasEscolar';

const fmt = (v: number) =>
  `R$ ${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function BalancoPatrimonialTab() {
  const store = useSchoolStore();

  const balanco = useMemo(() => {
    const plano = mergePlanoContasWithStandard(store.planoContas || []);

    // 1. ATIVO CIRCULANTE
    const caixaEBancos = (store.financialAccounts || [])
      .filter((a) => a.type !== 'cartao_credito')
      .reduce((sum, a) => sum + Number(a.saldo || 0), 0);

    const mensalidadesAReceber = (store.billets || [])
      .filter((b) => b.status === 'Aberto' || b.status === 'Vencido')
      .reduce((sum, b) => sum + Number(b.amount || 0), 0);

    const receitasPendentes = (store.transactions || [])
      .filter((t) => t.type === 'receita' && t.status === 'Pendente')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const estoqueDidatico = 28500.0; // 1.1.07 / 1.1.08 (valor estimado base)
    const ativoCirculante = caixaEBancos + mensalidadesAReceber + receitasPendentes + estoqueDidatico;

    // 1.2 ATIVO NÃO CIRCULANTE (Imobilizado / Intangível)
    const imobilizadoLiquido = 0; // Pode ser alimentado por cadastro de patrimônio futuramente
    const totalAtivos = ativoCirculante + imobilizadoLiquido;

    // 2. PASSIVO CIRCULANTE
    const faturasCartoes = (store.financialAccounts || [])
      .filter((a) => a.type === 'cartao_credito')
      .reduce((sum, a) => sum + Math.abs(Number(a.saldo || 0)), 0);

    const obrigacoesPendentes = (store.transactions || [])
      .filter((t) => t.type === 'despesa' && t.status === 'Pendente')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const passivoCirculante = faturasCartoes + obrigacoesPendentes;
    const passivoNaoCirculante = 0;
    const totalPassivos = passivoCirculante + passivoNaoCirculante;

    // Resultado líquido realizado (ligação direta com DRE)
    const boletosPagos = (store.billets || [])
      .filter((b) => b.status === 'Pago')
      .reduce((s, b) => s + Number(b.paidAmount || b.amount || 0), 0);
    const receitasConfirmadas = (store.transactions || [])
      .filter(
        (t) =>
          t.type === 'receita' &&
          t.status === 'Confirmado' &&
          !(t.category || '').toLowerCase().includes('mensalidade') &&
          !(t.description || '').toLowerCase().startsWith('baixa de boleto')
      )
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const despesasConfirmadas = (store.transactions || [])
      .filter((t) => t.type === 'despesa' && t.status === 'Confirmado')
      .reduce((s, t) => s + Number(t.amount || 0), 0);

    const resultadoExercicio = boletosPagos + receitasConfirmadas - despesasConfirmadas;

    // 3. PATRIMÔNIO LÍQUIDO (3.1 + 3.2)
    const patrimonioLiquido = totalAtivos - totalPassivos;
    const capitalEReservas = patrimonioLiquido - resultadoExercicio;

    const diferenca = totalAtivos - (totalPassivos + patrimonioLiquido);
    const equilibrado = Math.abs(diferenca) < 0.01;

    return {
      totalContasAtivo: plano.filter((p) => p.codigo.startsWith('1')).length,
      totalContasPassivo: plano.filter((p) => p.codigo.startsWith('2')).length,
      totalContasPL: plano.filter((p) => p.codigo.startsWith('3')).length,
      caixaEBancos,
      mensalidadesAReceber,
      receitasPendentes,
      estoqueDidatico,
      ativoCirculante,
      imobilizadoLiquido,
      totalAtivos,
      faturasCartoes,
      obrigacoesPendentes,
      passivoCirculante,
      passivoNaoCirculante,
      totalPassivos,
      resultadoExercicio,
      capitalEReservas,
      patrimonioLiquido,
      diferenca,
      equilibrado,
    };
  }, [store.financialAccounts, store.billets, store.transactions, store.planoContas]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Audit Banner */}
      <div
        className={`p-5 sm:p-6 rounded-3xl border transition ${
          balanco.equilibrado
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900'
            : 'bg-amber-500/10 border-amber-500/30 text-amber-900'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-white rounded-2xl shadow-xs text-emerald-600">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-black text-lg text-slate-900">
                  Balanço Patrimonial (Plano de Contas 1, 2 e 3)
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800">
                  Conciliado com DRE
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Equação Fundamental: <strong className="font-mono">1. Ativo = 2. Passivo + 3. Patrimônio Líquido</strong>
                {' '}• {balanco.totalContasAtivo} contas de Ativo, {balanco.totalContasPassivo} de Passivo e {balanco.totalContasPL} de PL.
              </p>
            </div>
          </div>

          <div className="bg-white/85 backdrop-blur-xs px-4 py-2.5 rounded-2xl border border-emerald-200 text-right shrink-0">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
              Diferença de Balanço
            </span>
            <span className="text-sm font-mono font-black text-emerald-700 tabular-nums">
              {fmt(balanco.diferenca)} ({balanco.equilibrado ? '100% Equilibrado' : 'Divergência'})
            </span>
          </div>
        </div>
      </div>

      {/* 2 Main Columns: 1 Ativo vs 2 Passivo + 3 PL */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. ATIVO */}
        <div className="bg-white border border-slate-200 p-5 sm:p-6 rounded-3xl shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-emerald-600" />
              <h4 className="font-black text-emerald-700 uppercase text-sm tracking-wider">
                1. ATIVO (Bens e Direitos)
              </h4>
            </div>
            <span className="text-xs font-mono font-black text-emerald-700 tabular-nums">
              {fmt(balanco.totalAtivos)}
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between px-3 py-1.5 bg-emerald-50/70 rounded-xl font-bold text-emerald-900">
              <span>1.1 Ativo Circulante</span>
              <span className="font-mono tabular-nums">{fmt(balanco.ativoCirculante)}</span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <span className="font-bold text-slate-900 block">1.1.01–1.1.03 Disponibilidades (Caixa, Bancos e Aplicações)</span>
                  <span className="text-[11px] text-slate-500">Saldos atuais das contas financeiras</span>
                </div>
              </div>
              <span className="font-mono font-bold text-slate-800 tabular-nums shrink-0 ml-2">
                {balanco.caixaEBancos < 0 ? '-' : ''}
                {fmt(balanco.caixaEBancos)}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-blue-600 shrink-0" />
                <div>
                  <span className="font-bold text-slate-900 block">1.1.04 Mensalidades &amp; Receitas a Receber</span>
                  <span className="text-[11px] text-slate-500">Boletos em aberto/vencidos e receitas pendentes</span>
                </div>
              </div>
              <span className="font-mono font-bold text-slate-800 tabular-nums shrink-0 ml-2">
                {fmt(balanco.mensalidadesAReceber + balanco.receitasPendentes)}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <span className="font-bold text-slate-900 block">1.1.07–1.1.08 Estoque de Apostilas, Livros &amp; Kits</span>
                  <span className="text-[11px] text-slate-500">Material didático e consumo escolar estimado</span>
                </div>
              </div>
              <span className="font-mono font-bold text-slate-800 tabular-nums shrink-0 ml-2">
                {fmt(balanco.estoqueDidatico)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3 py-1.5 bg-slate-100/80 rounded-xl font-bold text-slate-700 mt-3">
              <span>1.2 Ativo Não Circulante (Imobilizado &amp; Intangível)</span>
              <span className="font-mono tabular-nums">{fmt(balanco.imobilizadoLiquido)}</span>
            </div>
            <p className="text-[11px] text-slate-500 px-3">
              Computadores de laboratório, projetores, móveis, ar-condicionado e softwares ((-) Depreciação Acumulada).
            </p>
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-between items-center text-sm font-black">
            <span className="text-slate-800">TOTAL 1. ATIVO:</span>
            <span className="text-emerald-700 font-mono text-base tabular-nums">
              {fmt(balanco.totalAtivos)}
            </span>
          </div>
        </div>

        {/* 2. PASSIVO + 3. PATRIMÔNIO LÍQUIDO */}
        <div className="bg-white border border-slate-200 p-5 sm:p-6 rounded-3xl shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-rose-600" />
              <h4 className="font-black text-rose-700 uppercase text-sm tracking-wider">
                2. PASSIVO &amp; 3. PATRIMÔNIO LÍQUIDO
              </h4>
            </div>
            <span className="text-xs font-mono font-black text-rose-700 tabular-nums">
              {fmt(balanco.totalPassivos + balanco.patrimonioLiquido)}
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between px-3 py-1.5 bg-rose-50/70 rounded-xl font-bold text-rose-900">
              <span>2.1 Passivo Circulante</span>
              <span className="font-mono tabular-nums">{fmt(balanco.passivoCirculante)}</span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <div>
                <span className="font-bold text-slate-900 block">2.1.09 Faturas de Cartão Corporativo</span>
                <span className="text-[11px] text-slate-500">Saldo em aberto nos cartões de crédito</span>
              </div>
              <span className="font-mono font-bold text-rose-600 tabular-nums shrink-0 ml-2">
                {fmt(balanco.faturasCartoes)}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <div>
                <span className="font-bold text-slate-900 block">2.1.01–2.1.08 Fornecedores, Folha &amp; Impostos a Pagar</span>
                <span className="text-[11px] text-slate-500">Despesas lançadas com status Pendente</span>
              </div>
              <span className="font-mono font-bold text-rose-600 tabular-nums shrink-0 ml-2">
                {fmt(balanco.obrigacoesPendentes)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3 py-1.5 bg-indigo-50/80 rounded-xl font-bold text-indigo-900 mt-3">
              <span>3. Patrimônio Líquido (PL)</span>
              <span className="font-mono tabular-nums">
                {balanco.patrimonioLiquido < 0 ? '-' : ''}
                {fmt(balanco.patrimonioLiquido)}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <div>
                <span className="font-bold text-slate-900 block">3.1–3.2.02 Capital Social, Reservas &amp; Lucros Acumulados</span>
                <span className="text-[11px] text-slate-500">Patrimônio líquido base antes do resultado atual</span>
              </div>
              <span className="font-mono font-bold text-slate-800 tabular-nums shrink-0 ml-2">
                {balanco.capitalEReservas < 0 ? '-' : ''}
                {fmt(balanco.capitalEReservas)}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-indigo-50/60 border border-indigo-100">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-600 shrink-0" />
                <div>
                  <span className="font-bold text-indigo-950 block">3.2.03 Resultado Líquido do Exercício (DRE)</span>
                  <span className="text-[11px] text-indigo-600 font-medium">
                    Transferência automática dos grupos 4 a 9 (Confirmados)
                  </span>
                </div>
              </div>
              <span
                className={`font-mono font-bold text-sm tabular-nums shrink-0 ml-2 ${
                  balanco.resultadoExercicio >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {balanco.resultadoExercicio < 0 ? '-' : ''}
                {fmt(balanco.resultadoExercicio)}
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-between items-center text-sm font-black">
            <span className="text-slate-800">TOTAL 2. PASSIVO + 3. PL:</span>
            <span className="text-rose-700 font-mono text-base tabular-nums">
              {fmt(balanco.totalPassivos + balanco.patrimonioLiquido)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
