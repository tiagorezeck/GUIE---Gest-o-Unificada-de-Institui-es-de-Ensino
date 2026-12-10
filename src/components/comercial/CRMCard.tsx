import React from 'react';
import { User, MessageSquare, DollarSign, UserCheck, TrendingUp, Clock } from 'lucide-react';
import { Lead } from '../../types';
import { buildWhatsAppUrl, openExternalUrl } from '../../utils/externalLink';

export interface CRMCardProps {
  item: Lead;
  type: 'lead' | 'oportunidade';
  isDragging?: boolean;
  onDragStart: () => void;
  onClick: () => void;
  onOpenWhatsApp?: (recipient: string, phone: string, email: string, message: string) => void;
}

export function calculateLeadSLA(lead: Lead) {
  if (lead.stage === 'matriculado') {
    return { status: 'ok' as const, percentualConsumido: 100, label: 'CONVERTIDO' };
  }
  if (lead.stage === 'perdido') {
    return { status: 'vencido' as const, percentualConsumido: 100, label: 'PERDIDO' };
  }

  const now = Date.now();
  if (lead.nextFollowUpDate) {
    const dueTime = new Date(lead.nextFollowUpDate).getTime();
    if (!isNaN(dueTime)) {
      if (now > dueTime) {
        return { status: 'vencido' as const, percentualConsumido: 100, label: 'ATRASADO' };
      }
      const createdTime = lead.createdAt ? new Date(lead.createdAt).getTime() : dueTime - 24 * 3600 * 1000;
      const total = Math.max(1, dueTime - createdTime);
      const elapsed = Math.max(0, now - createdTime);
      const pct = Math.min(100, Math.round((elapsed / total) * 100));
      return {
        status: pct >= 80 ? ('atencao' as const) : ('ok' as const),
        percentualConsumido: pct,
        label: pct >= 80 ? 'ATENÇÃO' : `PRAZO: ${pct}%`,
      };
    }
  }

  // Base SLA: 4 hours for new leads, 48 hours for others
  const lastActionTime =
    lead.interactions && lead.interactions.length > 0
      ? new Date(lead.interactions[0].date).getTime()
      : lead.createdAt
      ? new Date(lead.createdAt).getTime()
      : now - 3600 * 1000;

  const hoursElapsed = Math.max(0, (now - (isNaN(lastActionTime) ? now : lastActionTime)) / (1000 * 3600));
  const maxHours = lead.stage === 'novo' ? 4 : 48;
  const pct = Math.min(100, Math.round((hoursElapsed / maxHours) * 100));

  if (hoursElapsed > maxHours) {
    return { status: 'vencido' as const, percentualConsumido: 100, label: 'ATRASADO' };
  }
  if (pct >= 70) {
    return { status: 'atencao' as const, percentualConsumido: pct, label: `ATENÇÃO (${pct}%)` };
  }
  return { status: 'ok' as const, percentualConsumido: pct, label: `PRAZO: ${pct}%` };
}

export const CRMCard: React.FC<CRMCardProps> = ({
  item,
  type,
  isDragging,
  onDragStart,
  onClick,
  onOpenWhatsApp,
}) => {
  const clienteNome = item.name;
  const telefone = item.phone;
  const titulo = item.courseOfInterest;
  const valor = item.estimatedValue;
  const vendedor = item.assignedTo;
  const turno = item.preferredShift;

  const sla = calculateLeadSLA(item);

  const handleWhatsApp = (e: React.MouseEvent) => {
    e.stopPropagation();
    const defaultMsg = `Olá ${item.name}! Tudo bem? Sou da equipe comercial e gostaria de tirar suas dúvidas sobre o curso de ${item.courseOfInterest}.`;
    if (onOpenWhatsApp) {
      onOpenWhatsApp(item.name, item.phone, item.email, defaultMsg);
    } else {
      const url = buildWhatsAppUrl(item.phone, defaultMsg);
      if (url) openExternalUrl(url);
    }
  };

  const getBorderColor = () => {
    if (type === 'lead' || !item.noFunil) return 'bg-slate-400';
    switch (item.stage) {
      case 'novo':
        return 'bg-blue-500';
      case 'contato':
        return 'bg-amber-500';
      case 'visita':
        return 'bg-purple-500';
      case 'proposta':
        return 'bg-indigo-600';
      case 'matriculado':
        return 'bg-emerald-500';
      case 'perdido':
        return 'bg-rose-500';
      default:
        return 'bg-indigo-600';
    }
  };

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onClick={onClick}
      className={`relative overflow-hidden flex flex-col bg-white border border-slate-200/90 rounded-xl p-2.5 transition-all cursor-grab active:cursor-grabbing hover:border-indigo-500/50 hover:shadow-xs ${
        isDragging ? 'opacity-50 grayscale scale-95' : ''
      }`}
    >
      {/* Borda Lateral Indicadora */}
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${getBorderColor()}`} />

      {/* Top Header Row */}
      <div className="flex items-center justify-between mb-1.5 pl-1">
        <div className="flex items-center gap-1">
          {type === 'oportunidade' ? (
            <TrendingUp className="w-3 h-3 text-indigo-600" />
          ) : (
            <User className="w-3 h-3 text-slate-400" />
          )}
          <span className="font-mono text-[8.5px] font-black text-slate-500 uppercase tracking-tight truncate">
            {type === 'oportunidade' ? `LEAD #${item.id.replace('lead-', '').slice(-4).toUpperCase()}` : 'PROSPECT'}
          </span>
          {item.classificacao && (
            <span
              className={`px-1.5 py-0.2 rounded text-[8px] font-black uppercase border shrink-0 ${
                item.classificacao === 'Quente'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : item.classificacao === 'Morno'
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-cyan-50 text-cyan-700 border-cyan-200'
              }`}
            >
              {item.classificacao === 'Quente' ? '🔥 Quente' : item.classificacao === 'Morno' ? '⚡ Morno' : '❄️ Frio'}
            </span>
          )}
        </div>

        <button
          onClick={handleWhatsApp}
          className="p-1 bg-emerald-50 text-emerald-600 rounded-md hover:bg-emerald-600 hover:text-white transition-all shadow-2xs"
          title="Abrir WhatsApp"
        >
          <MessageSquare className="w-3 h-3" />
        </button>
      </div>

      {/* Macro Action Banner */}
      {item.isMacro && (
        <div className="mb-1.5 pl-1">
          <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200 text-[8px] font-black uppercase tracking-tight inline-flex items-center gap-1 shadow-2xs">
            <span>🏷️ MACRO</span>
            <span className="text-purple-600 font-semibold">• Repick Pós-Vendas</span>
          </span>
        </div>
      )}

      {/* Course & Student Name */}
      <div className="flex flex-col gap-0.5 mb-2 pl-1">
        <div className="flex items-start justify-between gap-1.5">
          <h4 className="font-bold text-[11px] text-slate-900 leading-snug truncate flex-1" title={titulo}>
            {titulo || 'Interesse Comercial'}
          </h4>
          {turno && (
            <span className="px-1.5 py-0.2 bg-slate-100 border border-slate-200 rounded text-[9px] font-bold font-mono text-slate-700 shrink-0">
              {turno}
            </span>
          )}
        </div>

        {item.isMacro && item.childName ? (
          <div className="bg-purple-50 border border-purple-200/80 rounded-md p-1.5 my-0.5 text-[9px]">
            <div className="font-bold text-purple-950 truncate flex items-center gap-1">
              <span>👶</span>
              <span className="truncate">{item.childName}</span>
              {item.childAge && <span className="text-purple-700 text-[8px]">({item.childAge} anos)</span>}
            </div>
            <div className="text-purple-700 text-[8.5px] truncate mt-0.5">
              Resp: <span className="font-semibold text-purple-900">{item.parentName || clienteNome}</span>
            </div>
          </div>
        ) : (
          <p className="text-[9.5px] text-slate-500 font-semibold truncate uppercase tracking-wider" title={clienteNome}>
            {clienteNome}
          </p>
        )}
      </div>

      {/* Barra de Progresso SLA */}
      <div className="mb-2 space-y-0.5 pl-1">
        <div className="flex justify-between items-center text-[7.5px] font-black uppercase tracking-wider">
          <span
            className={
              sla.status === 'vencido'
                ? 'text-rose-600 font-bold'
                : sla.status === 'atencao'
                ? 'text-amber-600 font-bold'
                : 'text-slate-400'
            }
          >
            {sla.label}
          </span>
          {item.nextFollowUpDate && (
            <span className="text-slate-400 font-mono text-[7.5px] flex items-center gap-0.5">
              <Clock className="w-2 h-2" />
              {item.nextFollowUpDate.slice(5, 16)}
            </span>
          )}
        </div>
        <div className="h-0.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-500 ${
              sla.status === 'vencido'
                ? 'bg-rose-500'
                : sla.status === 'atencao'
                ? 'bg-amber-500 animate-pulse'
                : 'bg-emerald-500'
            }`}
            style={{ width: `${Math.min(sla.percentualConsumido, 100)}%` }}
          />
        </div>
      </div>

      {/* Footer com Vendedor(es) e Valor */}
      <div className="flex flex-wrap items-center gap-1.5 mt-auto pl-1 pt-1 border-t border-slate-100">
        {item.closingSplits && item.closingSplits.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1">
            {item.closingSplits.map((sp, idx) => (
              <span
                key={`${sp.name}-${idx}`}
                className="inline-flex items-center gap-0.5 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 text-[8px] font-bold text-emerald-800 uppercase"
                title={`${sp.name}: ${(sp.computedPercent ?? 0).toFixed(1)}% (R$ ${(sp.computedAmount ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })})`}
              >
                <UserCheck className="w-2.5 h-2.5 text-emerald-600" />
                {sp.name.split(' ')[0]} {Math.round(sp.computedPercent ?? 0)}%
              </span>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-1 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200">
            <UserCheck className="w-2.5 h-2.5 text-indigo-600" />
            <span className="text-[8.5px] font-bold text-slate-700 uppercase">
              {vendedor ? vendedor.split(' ')[0] : 'LIVRE'}
            </span>
          </div>
        )}

        <div className="flex items-center gap-0.5 ml-auto">
          <DollarSign className="w-2.5 h-2.5 text-emerald-600" />
          <span className="text-[10px] font-bold font-mono tabular-nums text-emerald-700">
            {(item.closedValue || valor)
              ? (item.closedValue || valor).toLocaleString('pt-BR', { minimumFractionDigits: 0 })
              : '0'}
          </span>
        </div>
      </div>
    </div>
  );
};
