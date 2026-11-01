import React, { useMemo } from 'react';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { CalendarDays } from 'lucide-react';
import { DailyChartPoint } from '../../types/cashflow';
import { formatCurrency } from '../../utils/cashFlowEngine';

interface Props {
  data: DailyChartPoint[];
  title?: string;
}

export function CashFlowChart({ data, title = 'Fluxo de Caixa Diário' }: Props) {
  const chartData = useMemo(() => {
    return data.map((item) => ({
      ...item,
      expense: -Math.abs(item.expense),
    }));
  }, [data]);

  const formatYAxis = (val: number) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(val);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const p = payload[0].payload as DailyChartPoint;
      return (
        <div className="p-3.5 rounded-2xl shadow-xl border border-slate-200 bg-white/95 backdrop-blur-xs text-xs space-y-1.5 min-w-[200px]">
          <p className="font-bold text-sm text-slate-900">{p.fullDate || label}</p>
          <div className="h-px bg-slate-200 my-1" />
          <div className="flex justify-between text-emerald-600 font-medium">
            <span>Entradas:</span>
            <span className="font-mono font-bold">{formatCurrency(p.income)}</span>
          </div>
          <div className="flex justify-between text-rose-600 font-medium">
            <span>Saídas:</span>
            <span className="font-mono font-bold">{formatCurrency(Math.abs(p.expense))}</span>
          </div>
          <div className="flex justify-between text-blue-600 font-bold border-t border-slate-100 pt-1">
            <span>Saldo Acumulado:</span>
            <span className="font-mono font-bold">{formatCurrency(p.balance)}</span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-4">
      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <CalendarDays className="w-4 h-4 text-blue-600" />
        <span>
          {title} ({data.length} dias apurados)
        </span>
      </div>

      <div className="h-[380px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 15, right: 20, left: 10, bottom: 5 }} stackOffset="sign">
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.6} vertical={false} />
            <XAxis
              dataKey="day"
              tick={{ fill: '#64748b', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              yAxisId="left"
              tick={{ fill: '#64748b', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatYAxis}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={{ fill: '#3b82f6', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatYAxis}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend wrapperStyle={{ paddingTop: '15px' }} />
            <Bar
              yAxisId="left"
              dataKey="income"
              name="Entradas"
              fill="#10b981"
              radius={[4, 4, 0, 0]}
              maxBarSize={36}
              stackId="flow"
            />
            <Bar
              yAxisId="left"
              dataKey="expense"
              name="Saídas"
              fill="#f43f5e"
              radius={[4, 4, 0, 0]}
              maxBarSize={36}
              stackId="flow"
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="balance"
              name="Saldo Acumulado"
              stroke="#3b82f6"
              strokeWidth={2.5}
              dot={{ fill: '#3b82f6', r: 3 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
