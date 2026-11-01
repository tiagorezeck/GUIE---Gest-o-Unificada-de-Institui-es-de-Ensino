import React, { useMemo } from 'react';
import { useSchoolStore } from '../../services/store';
import { CashFlowChart } from './CashFlowChart';
import { DailyChartPoint } from '../../types/cashflow';
import { formatCurrency } from '../../utils/cashFlowEngine';
import { ArrowUpRight, ArrowDownRight, DollarSign, Calendar, TrendingUp } from 'lucide-react';
import { eachDayOfInterval, format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface Props {
  periodoInicio: string;
  periodoFim: string;
}

export function CashFlowTab({ periodoInicio, periodoFim }: Props) {
  const store = useSchoolStore();

  const { chartData, totalEntradas, totalSaidas, saldoLiquido, maiorDia } = useMemo(() => {
    let days: Date[] = [];
    try {
      days = eachDayOfInterval({
        start: parseISO(periodoInicio),
        end: parseISO(periodoFim),
      });
    } catch {
      days = [];
    }

    let runningBalance = (store.financialAccounts || [])
      .filter((a) => a.type !== 'cartao_credito')
      .reduce((sum, a) => sum + (a.saldo || 0), 0);

    let totIn = 0;
    let totOut = 0;
    let maxDay = { date: '', amount: 0 };

    const points: DailyChartPoint[] = days.map((dayDate) => {
      const dateStr = format(dayDate, 'yyyy-MM-dd');
      const dayLabel = format(dayDate, 'dd/MM');

      // Transactions on this day
      const dayTxs = store.transactions.filter((t) => t.date === dateStr);
      const incTxs = dayTxs.filter((t) => t.type === 'receita').reduce((s, t) => s + t.amount, 0);
      const expTxs = dayTxs.filter((t) => t.type === 'despesa').reduce((s, t) => s + t.amount, 0);

      // Paid billets on this day
      const incBillets = store.billets
        .filter((b) => b.status === 'Pago' && (b.paymentDate === dateStr || (!b.paymentDate && b.dueDate === dateStr)))
        .reduce((s, b) => s + (b.paidAmount || b.amount), 0);

      const dayIncome = incTxs + incBillets;
      const dayExpense = expTxs;

      totIn += dayIncome;
      totOut += dayExpense;

      if (dayIncome > maxDay.amount) {
        maxDay = { date: dateStr, amount: dayIncome };
      }

      runningBalance += dayIncome - dayExpense;

      return {
        day: dayLabel,
        fullDate: format(dayDate, "dd 'de' MMMM", { locale: ptBR }),
        income: dayIncome,
        expense: dayExpense,
        balance: runningBalance,
      };
    });

    return {
      chartData: points,
      totalEntradas: totIn,
      totalSaidas: totOut,
      saldoLiquido: totIn - totOut,
      maiorDia: maxDay,
    };
  }, [store.transactions, store.billets, store.financialAccounts, periodoInicio, periodoFim]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 4 Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold uppercase tracking-wider">Entradas no Período</span>
            <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold font-mono text-emerald-600 tabular-nums">
            {formatCurrency(totalEntradas)}
          </p>
          <span className="text-[11px] text-slate-400">Mensalidades, matrículas e taxas</span>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold uppercase tracking-wider">Saídas no Período</span>
            <div className="p-1.5 rounded-lg bg-rose-50 text-rose-600">
              <ArrowDownRight className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold font-mono text-rose-600 tabular-nums">
            {formatCurrency(totalSaidas)}
          </p>
          <span className="text-[11px] text-slate-400">Custos, folha e despesas fixas</span>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold uppercase tracking-wider">Resultado Líquido</span>
            <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p
            className={`text-2xl font-bold font-mono tabular-nums ${
              saldoLiquido >= 0 ? 'text-indigo-600' : 'text-rose-600'
            }`}
          >
            {formatCurrency(saldoLiquido)}
          </p>
          <span className="text-[11px] text-slate-400">
            Geração de caixa líquida do período
          </span>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold uppercase tracking-wider">Pico de Recebimento</span>
            <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-bold font-mono text-slate-900 tabular-nums">
            {formatCurrency(maiorDia.amount)}
          </p>
          <span className="text-[11px] text-slate-400">
            {maiorDia.date ? `Dia ${maiorDia.date}` : 'Sem movimentação no período'}
          </span>
        </div>
      </div>

      {/* Cash Flow Chart Component */}
      <CashFlowChart data={chartData} title="FDC - Fluxo de Caixa Diário Composto" />
    </div>
  );
}
