import React, { useEffect, useState } from 'react';
import {
  Megaphone,
  TrendingUp,
  DollarSign,
  Users,
  Target,
  Plus,
  Link,
  Copy,
  ExternalLink,
  Send,
  MessageSquare,
  Mail,
  CheckCircle,
  Clock,
  Sparkles,
  BarChart3,
  X,
  Share2,
  CalendarClock,
  ClipboardCheck,
  Bell,
  Star,
} from 'lucide-react';
import { MarketingCampaign, Course, Lead, SchoolAnnouncement } from '../../types';
import { AgendaAtivaMarketingTab } from './AgendaAtivaMarketingTab';
import { SurveysModule } from '../surveys/SurveysModule';
import { AnnouncementsManagerTab } from './AnnouncementsManagerTab';
import { getNotificationsChannelStatus, type ServerSendResponse } from '../../services/notificationsClient';

interface Props {
  schoolName?: string;
  campaigns: MarketingCampaign[];
  courses: Course[];
  leads: Lead[];
  onAddCampaign: (campaign: Omit<MarketingCampaign, 'id'>) => void;
  onUpdateCampaign: (id: string, updates: Partial<MarketingCampaign>) => void;
  onSendBulkBroadcast: (
    channel: 'WhatsApp' | 'Email',
    recipientGroupName: string,
    message: string,
    audienceKeys: string[]
  ) => Promise<ServerSendResponse | void> | void;
  onNavigateToExternalPortal: () => void;
  agendaAtivaEnabled?: boolean;
  onOpenAgendaAtiva?: (tab?: 'eventos' | 'qrcode' | 'dashboard') => void;
  announcements?: SchoolAnnouncement[];
  currentAuthorName?: string;
  onAddAnnouncement?: (ann: Omit<SchoolAnnouncement, 'id' | 'date'>) => void;
  onUpdateAnnouncement?: (id: string, patch: Partial<Omit<SchoolAnnouncement, 'id'>>) => void;
  onDeleteAnnouncement?: (id: string) => void;
}

export const Marketing: React.FC<Props> = ({
  schoolName = 'GUIE',
  campaigns,
  courses,
  leads,
  onAddCampaign,
  onUpdateCampaign,
  onSendBulkBroadcast,
  onNavigateToExternalPortal,
  agendaAtivaEnabled = true,
  onOpenAgendaAtiva,
  announcements = [],
  currentAuthorName = 'Marketing & Comunicação',
  onAddAnnouncement,
  onUpdateAnnouncement,
  onDeleteAnnouncement,
}) => {
  const [activeTab, setActiveTab] = useState<
    'campanhas' | 'avisos_slides' | 'agenda_ativa' | 'pesquisa' | 'avaliacoes' | 'links' | 'disparador'
  >('campanhas');
  const [copiedLink, setCopiedLink] = useState(false);

  // Modal new campaign
  const [isNewCampOpen, setIsNewCampOpen] = useState(false);
  const [campName, setCampName] = useState('');
  const [campChannel, setCampChannel] = useState<MarketingCampaign['channel']>('Meta (Instagram/FB)');
  const [campBudget, setCampBudget] = useState(3000);
  const [campTargetCourse, setCampTargetCourse] = useState(courses[0]?.name || 'Todos os Cursos');
  const [campStartDate, setCampStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [campEndDate, setCampEndDate] = useState('2026-12-31');
  const [campUtm, setCampUtm] = useState('meta_campanha');
  const [campDesc, setCampDesc] = useState('');

  // Link generator state
  const [genChannel, setGenChannel] = useState('instagram_bio');
  const [genCourse, setGenCourse] = useState('todos');

  // Broadcast state
  const openLeadsCount = leads.length;
  const [broadcastChannel, setBroadcastChannel] = useState<'WhatsApp' | 'Email'>('WhatsApp');
  const [broadcastAll, setBroadcastAll] = useState(false);
  const [broadcastGroups, setBroadcastGroups] = useState<string[]>(['pais']);
  const [broadcastMessage, setBroadcastMessage] = useState(
    `🚀 Oferta Especial ${schoolName}: Faça sua matrícula esta semana e ganhe 100% de isenção na taxa de inscrição + material didático do 1º semestre!`
  );
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastResult, setBroadcastResult] = useState<{
    tone: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [channelStatus, setChannelStatus] = useState<{
    loading: boolean;
    smtpConfigured: boolean;
    whatsappConfigured: boolean;
  }>({ loading: true, smtpConfigured: false, whatsappConfigured: false });

  useEffect(() => {
    let active = true;
    getNotificationsChannelStatus().then((st) => {
      if (active) {
        setChannelStatus({
          loading: false,
          smtpConfigured: st.smtpConfigured,
          whatsappConfigured: st.whatsappConfigured,
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const isBroadcastChannelReady =
    broadcastChannel === 'Email' ? channelStatus.smtpConfigured : channelStatus.whatsappConfigured;

  const BROADCAST_AUDIENCE_OPTIONS = [
    { key: 'pais', label: 'Responsáveis / Pais' },
    { key: 'alunos', label: 'Alunos' },
    { key: 'professores', label: 'Professores' },
    { key: 'colaboradores', label: 'Colaboradores' },
    { key: 'leads', label: `Leads cadastrados (${openLeadsCount})` },
  ];

  const toggleBroadcastAll = () => {
    if (broadcastAll) {
      setBroadcastAll(false);
      setBroadcastGroups(['pais']);
    } else {
      setBroadcastAll(true);
      setBroadcastGroups(BROADCAST_AUDIENCE_OPTIONS.map((o) => o.key));
    }
  };

  const toggleBroadcastGroup = (key: string) => {
    const base = broadcastAll ? BROADCAST_AUDIENCE_OPTIONS.map((o) => o.key) : broadcastGroups;
    const next = base.includes(key) ? base.filter((k) => k !== key) : [...base, key];
    setBroadcastAll(next.length === BROADCAST_AUDIENCE_OPTIONS.length);
    setBroadcastGroups(next);
  };

  const broadcastTargetLabel = broadcastAll
    ? 'Todos (Responsáveis, Alunos, Professores, Colaboradores e Leads)'
    : BROADCAST_AUDIENCE_OPTIONS.filter((o) => broadcastGroups.includes(o.key))
        .map((o) => o.label)
        .join(' + ');

  const broadcastIncludesStudents = broadcastAll || broadcastGroups.includes('alunos');
  const broadcastIsBilling =
    /\b(cobran[çc]a|boleto|mensalidade|pagamento|fatura|vencimento|atraso|inadimpl[êe]ncia|parcela|pix)\b/i.test(
      broadcastMessage
    );

  // Financial aggregates
  const totalBudgetSpent = campaigns.reduce((acc, c) => acc + c.spent, 0);
  const totalLeadsGenerated = campaigns.reduce((acc, c) => acc + c.leadsGenerated, 0);
  const totalConversions = campaigns.reduce((acc, c) => acc + c.conversions, 0);
  const averageCAC = totalConversions > 0 ? Math.round(totalBudgetSpent / totalConversions) : 0;
  const averageCPL = totalLeadsGenerated > 0 ? Math.round(totalBudgetSpent / totalLeadsGenerated) : 0;

  const handleCreateCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!campName) return;

    onAddCampaign({
      name: campName,
      channel: campChannel,
      budget: Number(campBudget),
      spent: 0,
      leadsGenerated: 0,
      conversions: 0,
      targetCourse: campTargetCourse,
      startDate: campStartDate,
      endDate: campEndDate,
      status: 'Ativa',
      utmSource: campUtm.toLowerCase().replace(/\s+/g, '_'),
      description: campDesc,
    });

    setCampName('');
    setCampDesc('');
    setIsNewCampOpen(false);
  };

  const generatedUrl = `${window.location.origin}/estudante/matricula?utm_source=${genChannel}&curso=${encodeURIComponent(
    genCourse
  )}`;

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(generatedUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleTriggerBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastMessage || !broadcastTargetLabel || broadcastSending) return;
    const activeKeys = broadcastAll
      ? BROADCAST_AUDIENCE_OPTIONS.map((o) => o.key)
      : broadcastGroups;

    setBroadcastSending(true);
    setBroadcastResult(null);
    const res = await onSendBulkBroadcast(
      broadcastChannel,
      broadcastTargetLabel,
      broadcastMessage,
      activeKeys
    );
    setBroadcastSending(false);

    if (res && typeof res === 'object') {
      if (res.requiresExternalConfig) {
        setBroadcastResult({
          tone: 'warning',
          text:
            res.error ||
            `Canal ${broadcastChannel} ainda não configurado no servidor. O registro foi salvo apenas como manual.`,
        });
      } else if ((res.sentCount || 0) > 0 || (res.queuedCount || 0) > 0) {
        setBroadcastResult({
          tone: (res.failedCount || 0) > 0 || (res.queuedCount || 0) > 0 ? 'warning' : 'success',
          text: `Disparo concluído: ${res.sentCount || 0} enviado(s), ${res.queuedCount || 0} na fila offline, ${res.failedCount || 0} falha(s).`,
        });
      } else {
        setBroadcastResult({
          tone: 'error',
          text: res.error || 'Nenhuma mensagem foi enviada. Verifique os contatos cadastrados.',
        });
      }
    } else {
      setBroadcastResult({
        tone: 'warning',
        text: 'Campanha registrada no histórico interno.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-purple-950 to-slate-900 rounded-2xl p-4 sm:p-6 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-500/30 text-purple-300 border border-purple-400/30 uppercase tracking-wider">
              Área de Marketing & Captação
            </span>
            <span className="text-slate-400 text-xs">• Estratégia GUIE</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight mt-1">
            Campanhas & Canais de Aquisição
          </h1>
          <p className="text-slate-300 text-xs mt-1 max-w-2xl">
            Monitore o custo por lead (CPL), custo de aquisição (CAC), campanhas ativas e dispare comunicações em massa para acelerar as matrículas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsNewCampOpen(true)}
            className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs rounded-xl shadow transition flex items-center space-x-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Criar Nova Campanha</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center space-x-4">
          <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
              Investimento Total
            </span>
            <span className="text-2xl font-black text-slate-900">
              R$ {totalBudgetSpent.toLocaleString('pt-BR')}
            </span>
            <span className="text-[11px] text-slate-500 block">Em anúncios e materiais</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center space-x-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
              Leads Gerados
            </span>
            <span className="text-2xl font-black text-blue-600">{totalLeadsGenerated}</span>
            <span className="text-[11px] text-slate-500 block">
              Custo por Lead: <strong>R$ {averageCPL}</strong>
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center space-x-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
              Matrículas Convertidas
            </span>
            <span className="text-2xl font-black text-emerald-600">{totalConversions}</span>
            <span className="text-[11px] text-slate-500 block">
              Conversão de{' '}
              {totalLeadsGenerated > 0
                ? Math.round((totalConversions / totalLeadsGenerated) * 100)
                : 0}
              %
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center space-x-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Target className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
              CAC Médio
            </span>
            <span className="text-2xl font-black text-slate-900">
              R$ {averageCAC.toLocaleString('pt-BR')}
            </span>
            <span className="text-[11px] text-emerald-600 font-semibold block">
              Retorno Rápido (LTV &gt; 12x)
            </span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="sticky top-[65px] z-20 bg-white/95 backdrop-blur-sm rounded-2xl border border-slate-200 shadow-sm overflow-x-auto subtle-scrollbar">
        <div className="flex flex-nowrap border-b border-slate-200 min-w-max">
          {[
            { id: 'campanhas', label: 'Campanhas', icon: Megaphone },
            ...(onAddAnnouncement && onUpdateAnnouncement && onDeleteAnnouncement
              ? [{ id: 'avisos_slides', label: 'Avisos (Portal)', icon: Bell }]
              : []),
            ...(agendaAtivaEnabled
              ? [{ id: 'agenda_ativa', label: 'Agenda Ativa', icon: CalendarClock }]
              : []),
            { id: 'pesquisa', label: 'Pesquisa', icon: ClipboardCheck },
            { id: 'avaliacoes', label: 'Avaliações', icon: Star },
            { id: 'links', label: 'Links de Inscrição', icon: Link },
            { id: 'disparador', label: 'Disparos em Massa', icon: Send },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-3 sm:py-3.5 px-3.5 sm:px-4 flex items-center space-x-1.5 text-xs font-semibold border-b-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-purple-600 text-purple-600 bg-purple-50/40'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-purple-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: CAMPANHAS */}
      {activeTab === 'campanhas' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {campaigns.map((camp) => {
              const cpl = camp.leadsGenerated > 0 ? Math.round(camp.spent / camp.leadsGenerated) : 0;
              const cac = camp.conversions > 0 ? Math.round(camp.spent / camp.conversions) : 0;
              return (
                <div
                  key={camp.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                        {camp.channel}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          camp.status === 'Ativa'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {camp.status}
                      </span>
                    </div>

                    <h3 className="font-bold text-sm text-slate-900 leading-tight">
                      {camp.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 line-clamp-2">
                      {camp.description}
                    </p>
                  </div>

                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Investimento:</span>
                      <strong className="text-slate-900">
                        R$ {camp.spent.toLocaleString('pt-BR')} / R$ {camp.budget.toLocaleString('pt-BR')}
                      </strong>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Leads Captados:</span>
                      <strong className="text-blue-600">{camp.leadsGenerated} leads</strong>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Matrículas Fechadas:</span>
                      <strong className="text-emerald-600">{camp.conversions}</strong>
                    </div>
                    <div className="flex justify-between text-slate-600 border-t border-slate-200 pt-1 text-[10px]">
                      <span>CPL: R$ {cpl}</span>
                      <span className="font-bold text-slate-800">CAC: R$ {cac}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] pt-1">
                    <span className="text-slate-400">UTM: {camp.utmSource}</span>
                    <button
                      onClick={() =>
                        onUpdateCampaign(camp.id, {
                          status: camp.status === 'Ativa' ? 'Pausada' : 'Ativa',
                        })
                      }
                      className="text-xs font-semibold text-purple-600 hover:text-purple-800"
                    >
                      {camp.status === 'Ativa' ? 'Pausar' : 'Ativar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: SLIDES, PROPAGANDAS & POPUPS DO PORTAL */}
      {activeTab === 'avisos_slides' &&
        onAddAnnouncement &&
        onUpdateAnnouncement &&
        onDeleteAnnouncement && (
          <AnnouncementsManagerTab
            announcements={announcements}
            defaultAuthor={currentAuthorName}
            onAddAnnouncement={onAddAnnouncement}
            onUpdateAnnouncement={onUpdateAnnouncement}
            onDeleteAnnouncement={onDeleteAnnouncement}
          />
        )}

      {/* TAB: AGENDA ATIVA (EVENTOS, LINKS & QR CODES) */}
      {activeTab === 'agenda_ativa' && agendaAtivaEnabled && (
        <AgendaAtivaMarketingTab onOpenAgendaAtiva={onOpenAgendaAtiva} />
      )}

      {/* TAB: PESQUISA (GERAÇÃO DE LEADS) */}
      {activeTab === 'pesquisa' && (
        <SurveysModule
          key="pesquisa"
          mode="pesquisa"
          contextLabel="Marketing · Geração de Leads"
        />
      )}

      {/* TAB: AVALIAÇÕES (NOTAS, ALUNOS & NÃO COMPRADORES) */}
      {activeTab === 'avaliacoes' && (
        <SurveysModule
          key="avaliacoes"
          mode="avaliacao"
          contextLabel="Marketing · Notas & Melhorias"
        />
      )}

      {/* TAB 2: LINK GENERATOR (UTM) */}
      {activeTab === 'links' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-5">
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                Gerador de Links de Captação com Rastreamento
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Gere URLs personalizadas para colar na biografia do Instagram, anúncios do Meta/Google ou panfletos impressos. Quando o prospect preencher a pré-matrícula, o sistema saberá exatamente de qual canal ele veio.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Canal de Divulgação (Origem)
                </label>
                <select
                  value={genChannel}
                  onChange={(e) => setGenChannel(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-purple-500"
                >
                  <option value="instagram_bio">Instagram - Link na Bio</option>
                  <option value="meta_ads_reels">Meta Ads (Anúncios no Reels/Feed)</option>
                  <option value="google_search">Google Ads (Pesquisa)</option>
                  <option value="whatsapp_direto">WhatsApp de Prospecção</option>
                  <option value="panfleto_paulista">Panfleto Rua / QR Code</option>
                  <option value="indicacao_alunos">Indicação de Alunos</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Curso em Destaque
                </label>
                <select
                  value={genCourse}
                  onChange={(e) => setGenCourse(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-purple-500"
                >
                  <option value="todos">Todos os Cursos da Escola</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Generated Link Display */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Link Pronto para Compartilhamento
              </span>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={generatedUrl}
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-700 select-all"
                />
                <button
                  onClick={handleCopyLink}
                  className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 shrink-0 shadow"
                >
                  {copiedLink ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedLink ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={onNavigateToExternalPortal}
                className="text-xs font-semibold text-purple-600 hover:text-purple-800 flex items-center space-x-1"
              >
                <span>Visualizar Portal de Matrícula Externa</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
            <h3 className="font-bold text-sm text-slate-900">Boas Práticas de Captação</h3>
            <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
              <div className="p-3 bg-purple-50 rounded-xl border border-purple-100 space-y-1">
                <strong className="text-purple-900 block font-semibold">
                  1. QR Code em Materiais Impressos
                </strong>
                <p className="text-[11px] text-purple-800">
                  Ao imprimir cartazes ou folhetos, utilize o link com a tag <code>panfleto</code> para mensurar quantas inscrições vieram da entrega física.
                </p>
              </div>
              <div className="p-3 bg-blue-50 rounded-xl border border-blue-100 space-y-1">
                <strong className="text-blue-900 block font-semibold">
                  2. Velocidade de Atendimento
                </strong>
                <p className="text-[11px] text-blue-800">
                  Os formulários preenchidos chegam imediatamente no módulo Comercial para primeiro contato em menos de 15 minutos.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: BULK BROADCAST */}
      {activeTab === 'disparador' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-5 w-full">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-sm text-slate-900">
                  Disparador de Campanhas em Massa
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    channelStatus.loading
                      ? 'bg-slate-100 text-slate-600 border-slate-200'
                      : isBroadcastChannelReady
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      : 'bg-amber-100 text-amber-800 border-amber-200'
                  }`}
                >
                  {channelStatus.loading
                    ? 'Verificando servidor...'
                    : isBroadcastChannelReady
                    ? broadcastChannel === 'Email'
                      ? 'SMTP Ativo — Envio Real'
                      : 'Motor WhatsApp Ativo — Envio Real'
                    : 'Aguardando Configuração Externa'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {isBroadcastChannelReady
                  ? 'Os destinatários reais dos grupos marcados serão processados pelo servidor (até 50 contatos únicos por disparo).'
                  : `Para enviar automaticamente por ${broadcastChannel}, configure ${
                      broadcastChannel === 'Email'
                        ? 'SMTP_HOST, SMTP_USER e SMTP_PASS'
                        : 'WHATSAPP_ENGINE_URL (ou o motor no Agenda Ativa WhatsApp)'
                    }. Sem isso, nenhum envio externo falso é marcado como entregue.`}
              </p>
            </div>
          </div>

          {broadcastResult && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center space-x-2 ${
                broadcastResult.tone === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : broadcastResult.tone === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{broadcastResult.text}</span>
            </div>
          )}

          <form onSubmit={handleTriggerBroadcast} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Canal de Transmissão
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setBroadcastChannel('WhatsApp')}
                    className={`flex-1 py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center space-x-1.5 transition ${
                      broadcastChannel === 'WhatsApp'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>WhatsApp Oficial</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBroadcastChannel('Email')}
                    className={`flex-1 py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center space-x-1.5 transition ${
                      broadcastChannel === 'Email'
                        ? 'bg-blue-50 border-blue-500 text-blue-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Mail className="w-4 h-4" />
                    <span>E-mail Marketing</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block font-semibold text-slate-700">
                  Quem vai receber este disparo? (marque um ou mais)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <label
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition select-none ${
                      broadcastAll
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={broadcastAll}
                      onChange={toggleBroadcastAll}
                      className="rounded border-slate-400 text-purple-600 focus:ring-purple-500"
                    />
                    <span>Todos</span>
                  </label>
                  {BROADCAST_AUDIENCE_OPTIONS.map((opt) => {
                    const checked = broadcastAll || broadcastGroups.includes(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition select-none ${
                          checked
                            ? opt.key === 'pais'
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                              : 'bg-purple-50 border-purple-500 text-purple-900'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBroadcastGroup(opt.key)}
                          className="rounded border-slate-400 text-purple-600 focus:ring-purple-500"
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
                {broadcastIsBilling && broadcastIncludesStudents && (
                  <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5">
                    Atenção: esta mensagem menciona cobrança/pagamento e também inclui alunos que não
                    são responsáveis. Para cobrar apenas quem paga, marque só{' '}
                    <strong>Responsáveis / Pais</strong>.
                  </p>
                )}
                {!broadcastTargetLabel && (
                  <p className="text-[11px] font-semibold text-rose-700">
                    Selecione pelo menos um público acima para enviar.
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block font-semibold text-slate-700">
                  Conteúdo da Mensagem
                </label>
                <span className="text-[10px] text-slate-400">
                  {broadcastMessage.length} caracteres
                </span>
              </div>
              <textarea
                rows={4}
                required
                value={broadcastMessage}
                onChange={(e) => setBroadcastMessage(e.target.value)}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-1 focus:ring-purple-500 leading-relaxed"
              />
            </div>

            {/* Quick Templates */}
            <div>
              <span className="text-[11px] font-semibold text-slate-500 block mb-1.5">
                Modelos Rápidos (Clique para aplicar):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  {
                    label: 'Volta às Aulas 100% Isenção',
                    msg: `🚀 Oferta Especial ${schoolName}: Faça sua matrícula esta semana e ganhe 100% de isenção na taxa de inscrição + material didático do 1º semestre!`,
                  },
                  {
                    label: 'Indique um Amigo (20% OFF)',
                    msg: '🎒 Estude com seus amigos! Indique um colega para as turmas de 2026 e ambos ganham 20% de desconto na mensalidade!',
                  },
                  {
                    label: 'Aviso de Abertura de Turma Noturna',
                    msg: '⏰ Últimas 3 vagas disponíveis para a turma noturna de Inglês Básico e Informática. Garanta sua vaga hoje mesmo!',
                  },
                ].map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => setBroadcastMessage(tpl.msg)}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-medium transition"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end">
              <button
                type="submit"
                disabled={broadcastSending || !broadcastTargetLabel}
                className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white rounded-xl font-bold text-xs shadow transition flex items-center space-x-2"
              >
                <Send className="w-4 h-4" />
                <span>
                  {broadcastSending
                    ? 'Enviando...'
                    : isBroadcastChannelReady
                    ? `Disparar via ${broadcastChannel}`
                    : 'Registrar / Testar Configuração'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CRIAR NOVA CAMPANHA */}
      {isNewCampOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-base text-slate-900">
                Criar Nova Campanha de Marketing
              </h3>
              <button
                onClick={() => setIsNewCampOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCampaign} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nome da Campanha *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Campanha de Inverno 2026 - Conversação"
                  value={campName}
                  onChange={(e) => setCampName(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Canal Principal
                  </label>
                  <select
                    value={campChannel}
                    onChange={(e) => setCampChannel(e.target.value as any)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-purple-500"
                  >
                    <option value="Meta (Instagram/FB)">Meta (Instagram/FB)</option>
                    <option value="Google Ads">Google Ads</option>
                    <option value="Indicação">Indicação de Alunos</option>
                    <option value="Outdoor & Panfleto">Outdoor & Panfleto</option>
                    <option value="Parcerias">Parcerias Corporativas</option>
                    <option value="WhatsApp">WhatsApp</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Orçamento Previsto (R$)
                  </label>
                  <input
                    type="number"
                    value={campBudget}
                    onChange={(e) => setCampBudget(Number(e.target.value))}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Curso Foco
                  </label>
                  <select
                    value={campTargetCourse}
                    onChange={(e) => setCampTargetCourse(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-purple-500"
                  >
                    <option value="Todos os Cursos">Todos os Cursos</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Identificador UTM
                  </label>
                  <input
                    type="text"
                    placeholder="meta_inverno_2026"
                    value={campUtm}
                    onChange={(e) => setCampUtm(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Descrição da Estratégia
                </label>
                <textarea
                  rows={2}
                  placeholder="Ex: Anúncios geolocalizados num raio de 5km destacando horários flexíveis e metodologia comunicativa."
                  value={campDesc}
                  onChange={(e) => setCampDesc(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsNewCampOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold shadow"
                >
                  Cadastrar Campanha
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
