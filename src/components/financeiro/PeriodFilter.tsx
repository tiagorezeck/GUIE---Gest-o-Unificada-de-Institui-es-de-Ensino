import React from 'react';
import { Calendar, ChevronDown } from 'lucide-react';
import { format, startOfMonth, endOfMonth, subMonths, subDays, startOfYear, endOfYear } from 'date-fns';

export type PeriodoPreset = 'mes_atual' | 'mes_anterior' | 'ultimos_30_dias' | 'ano_atual' | 'customizado';

export function getDateRange(
  periodo: PeriodoPreset,
  customInicio?: string,
  customFim?: string
): { inicio: string; fim: string } {
  const now = new Date();

  switch (periodo) {
    case 'mes_anterior': {
      const prev = subMonths(now, 1);
      return {
        inicio: format(startOfMonth(prev), 'yyyy-MM-dd'),
        fim: format(endOfMonth(prev), 'yyyy-MM-dd'),
      };
    }
    case 'ultimos_30_dias': {
      return {
        inicio: format(subDays(now, 30), 'yyyy-MM-dd'),
        fim: format(now, 'yyyy-MM-dd'),
      };
    }
    case 'ano_atual': {
      return {
        inicio: format(startOfYear(now), 'yyyy-MM-dd'),
        fim: format(endOfYear(now), 'yyyy-MM-dd'),
      };
    }
    case 'customizado': {
      return {
        inicio: customInicio || format(startOfMonth(now), 'yyyy-MM-dd'),
        fim: customFim || format(endOfMonth(now), 'yyyy-MM-dd'),
      };
    }
    case 'mes_atual':
    default: {
      return {
        inicio: format(startOfMonth(now), 'yyyy-MM-dd'),
        fim: format(endOfMonth(now), 'yyyy-MM-dd'),
      };
    }
  }
}

interface PeriodFilterProps {
  periodo: PeriodoPreset;
  setPeriodo: (p: PeriodoPreset) => void;
  dataInicio: string;
  dataFim: string;
  setDataInicio: (d: string) => void;
  setDataFim: (d: string) => void;
}

export function PeriodFilter({
  periodo,
  setPeriodo,
  dataInicio,
  dataFim,
  setDataInicio,
  setDataFim,
}: PeriodFilterProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 bg-white rounded-2xl p-2 border border-slate-200 shadow-xs text-xs">
      <div className="flex items-center gap-1.5 px-2 text-slate-500 font-semibold">
        <Calendar className="w-4 h-4 text-indigo-600" />
        <span className="hidden sm:inline">Período:</span>
      </div>

      <select
        value={periodo}
        onChange={(e) => setPeriodo(e.target.value as PeriodoPreset)}
        className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer text-xs"
      >
        <option value="mes_atual">Mês Atual</option>
        <option value="mes_anterior">Mês Anterior</option>
        <option value="ultimos_30_dias">Últimos 30 Dias</option>
        <option value="ano_atual">Ano Atual</option>
        <option value="customizado">Personalizado</option>
      </select>

      {periodo === 'customizado' && (
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={dataInicio}
            onChange={(e) => setDataInicio(e.target.value)}
            className="border border-slate-200 rounded-xl px-2 py-1 text-xs bg-slate-50 font-mono"
          />
          <span className="text-slate-400">até</span>
          <input
            type="date"
            value={dataFim}
            onChange={(e) => setDataFim(e.target.value)}
            className="border border-slate-200 rounded-xl px-2 py-1 text-xs bg-slate-50 font-mono"
          />
        </div>
      )}

      {periodo !== 'customizado' && (
        <span className="text-[11px] text-slate-400 font-mono px-1">
          {dataInicio} a {dataFim}
        </span>
      )}
    </div>
  );
}
