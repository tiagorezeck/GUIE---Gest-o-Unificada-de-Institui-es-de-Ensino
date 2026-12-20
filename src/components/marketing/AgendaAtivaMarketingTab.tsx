import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  RefreshCw,
  Share2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { storage as agendaAtivaStorage } from '../../modules/agenda-ativa/services/storageService';
import { buildPublicEventPath } from '../../modules/agenda-ativa/services/driveSyncService';
import { EventoEntity } from '../../modules/agenda-ativa/types/database';
import { formatarMoedaBRL } from '../../modules/agenda-ativa/utils/formatters';

interface Props {
  onOpenAgendaAtiva?: (tab?: 'eventos' | 'qrcode' | 'dashboard') => void;
}

export const AgendaAtivaMarketingTab: React.FC<Props> = ({ onOpenAgendaAtiva }) => {
  const [aaVersion, setAaVersion] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrThumbs, setQrThumbs] = useState<Record<string, string>>({});
  const [qrModalEvento, setQrModalEvento] = useState<EventoEntity | null>(null);
  const [qrModalDataUrl, setQrModalDataUrl] = useState('');

  useEffect(() => {
    const unsub = agendaAtivaStorage.subscribe(() => setAaVersion((v) => v + 1));
    const cs = agendaAtivaStorage.getCloudState();
    if (!cs.loadedFromCloud && !cs.bootstrapping) {
      void agendaAtivaStorage.bootstrapFromCloud();
    }
    return () => unsub();
  }, []);

  const db = useMemo(() => agendaAtivaStorage.getDatabase(), [aaVersion]);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const eventCards = useMemo(() => {
    const eventos = db.eventos || [];
    const agendamentos = db.agendamentos || [];
    const crm = db.crm || [];
    const leads = db.leads || [];
    const leadMap = new Map(leads.map((l) => [l.id_lead, l]));
    const agdMap = new Map(agendamentos.map((a) => [a.id_agendamento, a]));

    return eventos.map((ev) => {
      const evAgds = agendamentos.filter((a) => a.id_evento === ev.id_evento);
      const activeAgds = evAgds.filter((a) => a.status !== 'CANCELADO');
      const realizedAgds = evAgds.filter((a) => a.status === 'REALIZADO');

      const evCrm = crm.filter((c) => {
        if (c.id_evento === ev.id_evento) return true;
        const agd = c.id_agendamento_origem ? agdMap.get(c.id_agendamento_origem) : undefined;
        if (agd?.id_evento === ev.id_evento) return true;
        const lead = leadMap.get(c.id_lead);
        return lead?.origem_primeiro_evento === ev.id_evento;
      });
      const wonCrm = evCrm.filter((c) => c.estagio === 'GANHO');
      const wonValue = wonCrm.reduce(
        (acc, c) => acc + (Number(c.valor_fechado) || Number(c.valor_estimado) || 0),
        0
      );

      const publicPath = buildPublicEventPath(ev.slug, undefined, ev.fase_atual);
      const publicUrl = `${origin}${publicPath}`;
      const conversionRate =
        activeAgds.length > 0 ? Math.round((wonCrm.length / activeAgds.length) * 100) : 0;

      return {
        evento: ev,
        publicPath,
        publicUrl,
        totalAgendamentos: activeAgds.length,
        realizados: realizedAgds.length,
        ganhos: wonCrm.length,
        wonValue,
        visitas: Number(ev.visitas) || 0,
        conversionRate,
      };
    });
  }, [db, origin]);

  useEffect(() => {
    let active = true;
    eventCards.forEach(({ evento, publicUrl }) => {
      if (!publicUrl) return;
      QRCode.toDataURL(
        publicUrl,
        { width: 160, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } },
        (err, url) => {
          if (active && !err && url) {
            setQrThumbs((prev) =>
              prev[evento.id_evento] === url ? prev : { ...prev, [evento.id_evento]: url }
            );
          }
        }
      );
    });
    return () => {
      active = false;
    };
  }, [eventCards]);

  useEffect(() => {
    if (!qrModalEvento) {
      setQrModalDataUrl('');
      return;
    }
    const url = `${origin}${buildPublicEventPath(qrModalEvento.slug, undefined, qrModalEvento.fase_atual)}`;
    QRCode.toDataURL(
      url,
      { width: 512, margin: 2, color: { dark: '#0f172a', light: '#ffffff' } },
      (err, dataUrl) => {
        if (!err && dataUrl) setQrModalDataUrl(dataUrl);
      }
    );
  }, [qrModalEvento, origin]);

  const totals = useMemo(() => {
    const published = eventCards.filter((e) => e.evento.status === 'PUBLICADO').length;
    const totalAgds = eventCards.reduce((s, e) => s + e.totalAgendamentos, 0);
    const totalRealizados = eventCards.reduce((s, e) => s + e.realizados, 0);
    const totalGanhos = eventCards.reduce((s, e) => s + e.ganhos, 0);
    const totalWonValue = eventCards.reduce((s, e) => s + e.wonValue, 0);
    const conv = totalAgds > 0 ? Math.round((totalGanhos / totalAgds) * 100) : 0;
    return { published, totalEventos: eventCards.length, totalAgds, totalRealizados, totalGanhos, totalWonValue, conv };
  }, [eventCards]);

  const handleCopy = (id: string, url: string) => {
    navigator.clipboard?.writeText(url);
    setCopiedId(id);
    toast.success('Link público de agendamento copiado!');
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleDownloadQr = (slug: string, dataUrl?: string) => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `qrcode-evento-${slug}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      await agendaAtivaStorage.pullFromCloud(true);
      toast.success('Métricas do Agenda Ativa atualizadas.');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao sincronizar métricas do Agenda Ativa.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center shrink-0">
            <CalendarClock className="w-5 h-5" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Agenda Ativa — Eventos, QR Codes &amp; Conversão
            </h3>
            <p className="text-xs text-slate-500">
              Acompanhe os eventos públicos de captação, copie links de agendamento e baixe QR Codes para divulgação.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin text-indigo-600' : ''}`} />
            <span>Atualizar Dados</span>
          </button>
          {onOpenAgendaAtiva && (
            <button
              type="button"
              onClick={() => onOpenAgendaAtiva('eventos')}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Gerenciar no Agenda Ativa</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Eventos Ativos
          </span>
          <p className="text-2xl font-black text-slate-900 font-mono tabular-nums">
            {totals.published}
            <span className="text-xs font-normal text-slate-400 ml-1">
              / {totals.totalEventos}
            </span>
          </p>
          <span className="text-[11px] text-indigo-600 font-medium block">Publicados para agenda</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Agendamentos
          </span>
          <p className="text-2xl font-black text-blue-600 font-mono tabular-nums">
            {totals.totalAgds}
          </p>
          <span className="text-[11px] text-slate-500 block">Inscrições ativas nos eventos</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Comparecimentos
          </span>
          <p className="text-2xl font-black text-slate-900 font-mono tabular-nums">
            {totals.totalRealizados}
          </p>
          <span className="text-[11px] text-slate-500 block">
            {totals.totalAgds > 0
              ? `${Math.round((totals.totalRealizados / totals.totalAgds) * 100)}% de comparecimento`
              : 'Atendimentos realizados'}
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Conversões (Ganho)
          </span>
          <p className="text-2xl font-black text-emerald-600 font-mono tabular-nums">
            {totals.totalGanhos}
            <span className="text-xs font-semibold text-emerald-700 ml-1.5">({totals.conv}%)</span>
          </p>
          <span className="text-[11px] text-emerald-700 font-semibold font-mono tabular-nums block">
            {formatarMoedaBRL(totals.totalWonValue)}
          </span>
        </div>
      </div>

      {/* Event Cards Grid */}
      {eventCards.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <QrCode className="w-10 h-10 text-slate-300 mx-auto" />
          <div>
            <p className="text-sm font-bold text-slate-900">Nenhum evento cadastrado no Agenda Ativa</p>
            <p className="text-xs text-slate-500 mt-1">
              Crie um evento no módulo Agenda Ativa para gerar links exclusivos, QR Codes e acompanhar métricas de captação aqui.
            </p>
          </div>
          {onOpenAgendaAtiva && (
            <button
              type="button"
              onClick={() => onOpenAgendaAtiva('eventos')}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
            >
              <CalendarClock className="w-4 h-4" />
              <span>Criar Evento no Agenda Ativa</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {eventCards.map(
            ({
              evento,
              publicPath,
              publicUrl,
              totalAgendamentos,
              realizados,
              ganhos,
              visitas,
              conversionRate,
            }) => {
              const qrUrl = qrThumbs[evento.id_evento];
              const isPublished = evento.status === 'PUBLICADO' && evento.agenda_publica_ativa !== false;

              return (
                <div
                  key={evento.id_evento}
                  className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            isPublished
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : evento.status === 'PAUSADO'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {isPublished ? 'Publicado' : evento.status}
                        </span>
                        {evento.produto_nome && (
                          <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
                            {evento.produto_nome}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 truncate">{evento.nome}</h4>
                      {evento.descricao && (
                        <p className="text-xs text-slate-500 line-clamp-2">{evento.descricao}</p>
                      )}
                    </div>

                    {/* QR Thumbnail */}
                    <button
                      type="button"
                      onClick={() => setQrModalEvento(evento)}
                      title="Ampliar e baixar QR Code"
                      className="w-20 h-20 rounded-xl border border-slate-200 bg-white p-1.5 flex items-center justify-center shrink-0 hover:border-indigo-400 transition"
                    >
                      {qrUrl ? (
                        <img
                          src={qrUrl}
                          alt={`QR ${evento.nome}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <QrCode className="w-6 h-6 text-slate-300" />
                      )}
                    </button>
                  </div>

                  {/* Per-Event Metrics */}
                  <div className="grid grid-cols-4 gap-2 p-3 bg-slate-50 rounded-xl border border-slate-100 text-center text-xs">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Visitas</span>
                      <strong className="font-mono tabular-nums text-slate-900">{visitas}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Agendados</span>
                      <strong className="font-mono tabular-nums text-blue-700">
                        {totalAgendamentos}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Realizados</span>
                      <strong className="font-mono tabular-nums text-slate-900">{realizados}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Ganhos</span>
                      <strong className="font-mono tabular-nums text-emerald-700">
                        {ganhos} ({conversionRate}%)
                      </strong>
                    </div>
                  </div>

                  {/* Booking Link + Actions */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={publicUrl}
                        className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-mono text-slate-700 select-all"
                      />
                      <button
                        type="button"
                        onClick={() => handleCopy(evento.id_evento, publicUrl)}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0"
                      >
                        {copiedId === evento.id_evento ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar Link</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadQr(evento.slug, qrUrl)}
                          disabled={!qrUrl}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold flex items-center gap-1.5 transition"
                        >
                          <Download className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Baixar QR</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrModalEvento(evento)}
                          className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg font-semibold flex items-center gap-1.5 transition"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Ampliar QR</span>
                        </button>
                      </div>

                      <a
                        href={publicPath}
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1"
                      >
                        <span>Abrir Página</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            }
          )}
        </div>
      )}

      {/* High-Res QR Modal */}
      {qrModalEvento && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-sm text-slate-900">QR Code — {qrModalEvento.nome}</h3>
              </div>
              <button type="button" onClick={() => setQrModalEvento(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="flex flex-col items-center p-4 bg-slate-50 rounded-2xl border border-slate-200">
              {qrModalDataUrl ? (
                <img
                  src={qrModalDataUrl}
                  alt={`QR Code ${qrModalEvento.nome}`}
                  className="w-56 h-56 object-contain"
                />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-xs text-slate-400">
                  Gerando QR Code...
                </div>
              )}
              <span className="text-[11px] font-mono text-slate-500 mt-2">
                {buildPublicEventPath(qrModalEvento.slug, undefined, qrModalEvento.fase_atual)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => handleDownloadQr(qrModalEvento.slug, qrModalDataUrl)}
                className="px-3 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Baixar PNG (Alta)</span>
              </button>
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                  `Participe do evento *${qrModalEvento.nome}*! Garanta seu horário aqui:\n${origin}${buildPublicEventPath(
                    qrModalEvento.slug,
                    undefined,
                    qrModalEvento.fase_atual
                  )}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-4 h-4" />
                <span>Enviar WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
