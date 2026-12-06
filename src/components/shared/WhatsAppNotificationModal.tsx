import React, { useState } from 'react';
import { X, Send, MessageCircle, Mail, CheckCircle, ExternalLink, Info } from 'lucide-react';
import { buildWhatsAppUrl, openExternalUrl } from '../../utils/externalLink';

interface Props {
  schoolName?: string;
  defaultRecipient?: string;
  defaultPhone?: string;
  defaultEmail?: string;
  presetMessage?: string;
  onClose: () => void;
  onSend: (channel: 'WhatsApp' | 'Email', recipient: string, message: string) => void;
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
  const [sentSuccess, setSentSuccess] = useState(false);
  const [openedExternal, setOpenedExternal] = useState(false);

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let didOpen = false;
    if (channel === 'WhatsApp') {
      const waUrl = buildWhatsAppUrl(contactInfo, message);
      if (waUrl) {
        didOpen = openExternalUrl(waUrl);
      }
    }
    setOpenedExternal(didOpen);
    onSend(channel, recipient, message);
    setSentSuccess(true);
    setTimeout(() => {
      setSentSuccess(false);
      onClose();
    }, 1800);
  };

  const handleOpenEmailClient = () => {
    const mailto = buildMailtoUrl();
    if (mailto) {
      openExternalUrl(mailto);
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

        {sentSuccess ? (
          <div className="p-8 text-center space-y-3">
            <CheckCircle className="w-12 h-12 text-emerald-600 mx-auto" />
            <h4 className="font-bold text-slate-900 text-base">
              {channel === 'WhatsApp' && openedExternal
                ? 'WhatsApp aberto e contato registrado no histórico!'
                : 'Contato registrado no histórico!'}
            </h4>
            <p className="text-xs text-slate-500">
              {channel === 'WhatsApp'
                ? openedExternal
                  ? `A conversa com ${recipient} (${contactInfo}) foi aberta no WhatsApp e salva no log do sistema.`
                  : `Registro salvo para ${recipient}. Verifique se o número possui DDD válido para abrir o WhatsApp.`
                : `A mensagem para ${recipient} (${contactInfo}) foi registrada no histórico interno (sem disparo SMTP automático).`}
            </p>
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
                <span>WhatsApp (Link Direto)</span>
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
                <span>E-mail (Registro / App)</span>
              </button>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
              <span>
                {channel === 'WhatsApp'
                  ? 'Ao confirmar, o sistema abre o WhatsApp Web/App com a mensagem preenchida e registra o contato no histórico.'
                  : 'Não há servidor SMTP em massa ativo. O botão abaixo registra o aviso no histórico; use "Abrir no app de e-mail" para enviar pelo seu cliente.'}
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
              {channel === 'Email' && (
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
              <button
                type="submit"
                className={`px-5 py-2.5 text-white rounded-xl font-bold flex items-center space-x-2 shadow-sm transition ${
                  channel === 'WhatsApp'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {channel === 'WhatsApp' ? (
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
