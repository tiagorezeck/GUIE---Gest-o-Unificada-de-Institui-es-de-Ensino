import React, { useEffect, useState } from 'react';
import {
  X,
  Send,
  MessageCircle,
  Mail,
  CheckCircle,
  AlertTriangle,
  ExternalLink,
  Info,
  Loader2,
} from 'lucide-react';
import { buildWhatsAppUrl, openExternalUrl } from '../../utils/externalLink';
import {
  getNotificationsChannelStatus,
  sendNotificationViaServer,
} from '../../services/notificationsClient';
import { NotificationLog } from '../../types';

interface Props {
  schoolName?: string;
  defaultRecipient?: string;
  defaultPhone?: string;
  defaultEmail?: string;
  presetMessage?: string;
  onClose: () => void;
  onSend: (
    channel: 'WhatsApp' | 'Email',
    recipient: string,
    message: string,
    meta?: {
      status?: NotificationLog['status'];
      recipientContact?: string;
      errorMessage?: string;
      serverMessageId?: string;
    }
  ) => void;
}

export const WhatsAppNotificationModal: React.FC<Props> = ({
  schoolName = 'GUIE',
  defaultRecipient = '',
  defaultPhone = '',
  defaultEmail = '',
  presetMessage,
  onClose,
  onSend,
}) => {
  const [channel, setChannel] = useState<'WhatsApp' | 'Email'>('WhatsApp');
  const [recipient, setRecipient] = useState(defaultRecipient);
  const [contactInfo, setContactInfo] = useState(defaultPhone);
  const [message, setMessage] = useState(
    presetMessage ||
      `Olá ${defaultRecipient || 'aluno(a)'}, lembramos que sua mensalidade escolar em ${schoolName} vence em breve. Evite juros e consulte as opções de pagamento no Portal do Aluno!`
  );
  const [channelStatus, setChannelStatus] = useState<{
    loading: boolean;
    smtpConfigured: boolean;
    whatsappConfigured: boolean;
  }>({ loading: true, smtpConfigured: false, whatsappConfigured: false });
  const [sending, setSending] = useState(false);
  const [resultState, setResultState] = useState<{
    status: NotificationLog['status'];
    title: string;
    detail: string;
  } | null>(null);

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

  const isServerReady =
    channel === 'Email' ? channelStatus.smtpConfigured : channelStatus.whatsappConfigured;

  const applyTemplate = (tmpl: string) => {
    setMessage(tmpl.replace(/\{NOME\}/g, recipient || 'aluno(a)').replace(/\{ESCOLA\}/g, schoolName));
  };

  const buildMailtoUrl = () => {
    const cleanEmail = (contactInfo || '').trim();
    if (!cleanEmail) return null;
    const subject = encodeURIComponent(`Comunicado - ${schoolName}`);
    const body = encodeURIComponent(message);
    return `mailto:${cleanEmail}?subject=${subject}&body=${body}`;
  };

  const handleOpenWhatsAppLink = () => {
    const waUrl = buildWhatsAppUrl(contactInfo, message);
    const didOpen = waUrl ? openExternalUrl(waUrl) : false;
    onSend('WhatsApp', recipient, message, {
      status: 'Registrado (Manual)',
      recipientContact: contactInfo,
      errorMessage: didOpen ? undefined : 'Telefone sem DDD válido para abrir o link.',
    });
    setResultState({
      status: 'Registrado (Manual)',
      title: didOpen ? 'WhatsApp aberto e registrado no histórico!' : 'Registro salvo (manual)',
      detail: didOpen
        ? `A conversa com ${recipient} (${contactInfo}) foi aberta no WhatsApp Web/App.`
        : `Verifique se o número ${contactInfo} possui DDD válido.`,
    });
    setTimeout(onClose, 2000);
  };

  const handleOpenEmailClient = () => {
    const mailto = buildMailtoUrl();
    if (mailto) {
      openExternalUrl(mailto);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;

    if (!isServerReady) {
      if (channel === 'WhatsApp') {
        handleOpenWhatsAppLink();
        return;
      }
      onSend('Email', recipient, message, {
        status: 'Registrado (Manual)',
        recipientContact: contactInfo,
      });
      setResultState({
        status: 'Registrado (Manual)',
        title: 'Contato registrado no histórico (manual)',
        detail: `Servidor SMTP não configurado. Nenhum e-mail automático foi disparado para ${contactInfo}.`,
      });
      setTimeout(onClose, 2000);
      return;
    }

    setSending(true);
    const res = await sendNotificationViaServer({
      channel,
      schoolName,
      subject: `Comunicado - ${schoolName}`,
      recipientName: recipient,
      recipientContact: contactInfo,
      message,
      queueIfOffline: true,
    });
    setSending(false);

    const item = res.results?.[0];
    const realStatus: NotificationLog['status'] = item?.status || (res.ok ? 'Enviado' : 'Falha');
    onSend(channel, recipient, message, {
      status: realStatus,
      recipientContact: contactInfo,
      errorMessage: item?.error || res.error,
      serverMessageId: item?.messageId,
    });

    if (realStatus === 'Enviado') {
      setResultState({
        status: 'Enviado',
        title:
          channel === 'Email'
            ? 'E-mail aceito pelo servidor SMTP!'
            : 'Mensagem enviada pelo motor WhatsApp!',
        detail: `Disparo real confirmado para ${recipient} (${contactInfo}).`,
      });
      setTimeout(onClose, 2000);
    } else if (realStatus === 'Na fila') {
      setResultState({
        status: 'Na fila',
        title: 'Motor WhatsApp offline — salva na fila',
        detail: `A mensagem para ${recipient} foi salva na fila na nuvem e será reenviada quando o motor voltar.`,
      });
      setTimeout(onClose, 2400);
    } else {
      setResultState({
        status: 'Falha',
        title: 'Falha no envio',
        detail: item?.error || res.error || 'Não foi possível concluir o disparo pelo servidor.',
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <span className="p-1.5 bg-emerald-600 rounded-lg">
              {channel === 'WhatsApp' ? <MessageCircle className="w-4 h-4" /> : <Mail className="w-4 h-4" />}
            </span>
            <h3 className="font-bold text-sm">Enviar & Registrar Comunicação</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {resultState ? (
          <div className="p-8 text-center space-y-3">
            {resultState.status === 'Enviado' ? (
              <CheckCircle className="w-12 h-12 text-emerald-600 mx-auto" />
            ) : resultState.status === 'Falha' ? (
              <AlertTriangle className="w-12 h-12 text-rose-600 mx-auto" />
            ) : (
              <Info className="w-12 h-12 text-amber-500 mx-auto" />
            )}
            <h4 className="font-bold text-slate-900 text-base">{resultState.title}</h4>
            <p className="text-xs text-slate-500">{resultState.detail}</p>
            {resultState.status === 'Falha' && (
              <div className="flex justify-center gap-2 pt-2">
                {channel === 'WhatsApp' && (
                  <button
                    type="button"
                    onClick={handleOpenWhatsAppLink}
                    className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir no WhatsApp Web</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setResultState(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700"
                >
                  Voltar
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setChannel('WhatsApp');
                  setContactInfo(defaultPhone);
                }}
                className={`flex-1 py-2 rounded-xl font-bold border flex items-center justify-center space-x-2 transition ${
                  channel === 'WhatsApp'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-300'
                }`}
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setChannel('Email');
                  setContactInfo(defaultEmail);
                }}
                className={`flex-1 py-2 rounded-xl font-bold border flex items-center justify-center space-x-2 transition ${
                  channel === 'Email'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-300'
                }`}
              >
                <Mail className="w-4 h-4" />
                <span>E-mail</span>
              </button>
            </div>

            <div
              className={`p-2.5 rounded-xl border text-[11px] flex items-start gap-2 ${
                isServerReady
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                {channelStatus.loading
                  ? 'Verificando canais de envio reais no servidor...'
                  : channel === 'WhatsApp'
                  ? channelStatus.whatsappConfigured
                    ? 'Motor WhatsApp conectado ao servidor. O envio será disparado automaticamente (ou salvo na fila se o motor estiver offline).'
                    : 'Motor WhatsApp ainda não configurado no servidor. Ao confirmar, o WhatsApp Web/App será aberto e o contato ficará registrado como manual.'
                  : channelStatus.smtpConfigured
                  ? 'Servidor SMTP ativo! O e-mail será enviado diretamente pelo servidor ao confirmar.'
                  : 'Servidor SMTP ainda não configurado (SMTP_HOST, SMTP_USER, SMTP_PASS). Você pode registrar manualmente ou abrir no seu app de e-mail.'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Destinatário</label>
                <input
                  type="text"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 outline-none font-semibold"
                  required
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {channel === 'WhatsApp' ? 'Telefone / WhatsApp' : 'Endereço de E-mail'}
                </label>
                <input
                  type="text"
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  placeholder={channel === 'WhatsApp' ? '(11) 99999-9999' : 'email@exemplo.com'}
                  className="w-full border border-slate-300 rounded-xl p-2.5 outline-none font-semibold"
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block font-medium text-slate-700">
                  Modelos Rápidos de Mensagem
                </label>
                <span className="text-[10px] text-slate-400">Clique para aplicar</span>
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                <button
                  type="button"
                  onClick={() =>
                    applyTemplate(
                      'Olá {NOME}, informamos que o seu boleto de mensalidade na {ESCOLA} está disponível. Consulte as opções de pagamento no Portal do Aluno!'
                    )
                  }
                  className="px-2.5 py-1 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 rounded-lg text-[10px] font-medium border border-slate-200 transition"
                >
                  💳 Boleto / Mensalidade
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyTemplate(
                      'Olá {NOME}, sua solicitação de documento na {ESCOLA} foi concluída e já está disponível para retirada na Secretaria ou download digital.'
                    )
                  }
                  className="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-700 rounded-lg text-[10px] font-medium border border-slate-200 transition"
                >
                  📄 Documento Disponível
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyTemplate(
                      'Olá {NOME}, lembramos sobre a importância da frequência nas aulas desta semana na {ESCOLA}. Em caso de dúvidas, consulte o Portal do Aluno.'
                    )
                  }
                  className="px-2.5 py-1 bg-slate-100 hover:bg-amber-50 hover:text-amber-700 text-slate-700 rounded-lg text-[10px] font-medium border border-slate-200 transition"
                >
                  📅 Alerta de Presença
                </button>
              </div>

              <label className="block font-medium text-slate-700 mb-1">
                Texto da Mensagem
              </label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 text-xs leading-relaxed"
                required
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700"
              >
                Cancelar
              </button>
              {channel === 'Email' && !isServerReady && (
                <button
                  type="button"
                  onClick={handleOpenEmailClient}
                  disabled={!contactInfo.trim()}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 rounded-xl font-semibold flex items-center space-x-1.5 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir no app de e-mail</span>
                </button>
              )}
              {channel === 'WhatsApp' && isServerReady && (
                <button
                  type="button"
                  onClick={handleOpenWhatsAppLink}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-semibold flex items-center space-x-1.5 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Link Direto</span>
                </button>
              )}
              <button
                type="submit"
                disabled={sending || channelStatus.loading}
                className={`px-5 py-2.5 text-white rounded-xl font-bold flex items-center space-x-2 shadow-sm transition disabled:opacity-60 ${
                  channel === 'WhatsApp'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {sending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Enviando...</span>
                  </>
                ) : isServerReady ? (
                  <>
                    <Send className="w-4 h-4" />
                    <span>{channel === 'Email' ? 'Enviar E-mail Real' : 'Enviar via Motor'}</span>
                  </>
                ) : channel === 'WhatsApp' ? (
                  <>
                    <ExternalLink className="w-4 h-4" />
                    <span>Abrir WhatsApp e Registrar</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Registrar no Histórico</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
