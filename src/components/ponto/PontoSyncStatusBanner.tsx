import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  RefreshCw,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {
  OFFLINE_QUEUE_LABELS,
  PontoOfflineQueueItem,
} from '../../services/pontoOfflineSync';

interface PontoSyncStatusBannerProps {
  isOnline: boolean;
  queue: PontoOfflineQueueItem[];
  syncing: boolean;
  onSyncNow: () => void;
  onClearSynced: () => void;
}

export const PontoSyncStatusBanner: React.FC<PontoSyncStatusBannerProps> = ({
  isOnline,
  queue,
  syncing,
  onSyncNow,
  onClearSynced,
}) => {
  const [expanded, setExpanded] = useState(false);

  const pendingItems = queue.filter((i) => i.status === 'pendente' || i.status === 'sincronizando');
  const errorItems = queue.filter((i) => i.status === 'erro');
  const syncedItems = queue.filter((i) => i.status === 'sincronizado');
  const activeCount = pendingItems.length + errorItems.length;

  // Não ocupa espaço quando está online e sem nada na fila pendente
  if (isOnline && activeCount === 0) {
    return null;
  }

  return (
    <div
      className={`rounded-2xl border px-4 py-3 text-xs transition shadow-xs ${
        !isOnline
          ? 'border-amber-300 bg-amber-50 text-amber-950'
          : errorItems.length > 0
            ? 'border-rose-300 bg-rose-50 text-rose-950'
            : 'border-indigo-200 bg-indigo-50 text-indigo-950'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
              !isOnline
                ? 'bg-amber-500 text-slate-950'
                : errorItems.length > 0
                  ? 'bg-rose-600 text-white'
                  : 'bg-indigo-600 text-white'
            }`}
          >
            {!isOnline ? (
              <WifiOff className="h-4 w-4" />
            ) : errorItems.length > 0 ? (
              <AlertTriangle className="h-4 w-4" />
            ) : (
              <CloudUpload className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <p className="font-black leading-snug">
              {!isOnline
                ? 'Modo Offline Ativo — Sem Internet ou Rede Indisponível'
                : errorItems.length > 0
                  ? `${errorItems.length} registro(s) com falha ao sincronizar`
                  : `${activeCount} registro(s) salvo(s) offline aguardando sincronização`}
            </p>
            <p className="text-[11px] opacity-85">
              {!isOnline
                ? 'Você pode continuar registrando o ponto normalmente (inclusive em contingência manual). Tudo fica salvo com segurança neste aparelho e sobe automaticamente quando a conexão voltar.'
                : 'A sincronização preserva o horário exato em que o ponto foi registrado e evita duplicidade.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {queue.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-current/20 bg-white/80 px-2.5 py-1.5 text-[11px] font-bold hover:bg-white transition"
            >
              <span>Fila ({activeCount})</span>
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          )}
          {isOnline && activeCount > 0 && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:opacity-60 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Sincronizando...' : 'Sincronizar Agora'}
            </button>
          )}
        </div>
      </div>

      {expanded && queue.length > 0 && (
        <div className="mt-3 border-t border-current/15 pt-3 space-y-2">
          <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 subtle-scrollbar">
            {queue.slice(0, 20).map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/85 px-3 py-2 text-[11px] border border-slate-200/80 text-slate-800"
              >
                <div className="min-w-0">
                  <p className="font-bold truncate">
                    {OFFLINE_QUEUE_LABELS[item.kind]} — {item.colaboradorNome}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {item.date} às <strong className="font-mono">{item.timeHHMM}</strong> •{' '}
                    {item.origin === 'offline_manual' || item.origin === 'contingencia_manual'
                      ? 'Contingência Manual'
                      : 'QR Code'}
                    {item.reason ? ` • "${item.reason}"` : ''}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                    item.status === 'sincronizado'
                      ? 'bg-emerald-100 text-emerald-800'
                      : item.status === 'erro'
                        ? 'bg-rose-100 text-rose-800'
                        : item.status === 'sincronizando'
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {item.status === 'sincronizado' && <CheckCircle2 className="h-3 w-3" />}
                  {item.status === 'sincronizado'
                    ? 'Sincronizado'
                    : item.status === 'erro'
                      ? 'Erro'
                      : item.status === 'sincronizando'
                        ? 'Enviando...'
                        : 'Pendente'}
                </span>
              </div>
            ))}
          </div>
          {syncedItems.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClearSynced}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-white/70"
              >
                <Trash2 className="h-3 w-3" />
                Limpar itens já sincronizados ({syncedItems.length})
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
