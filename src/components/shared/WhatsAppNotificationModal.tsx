import React, { useState } from 'react';
import { X, Send, MessageCircle, Mail, CheckCircle } from 'lucide-react';

interface Props {
  defaultRecipient?: string;
  defaultPhone?: string;
  defaultEmail?: string;
  presetMessage?: string;
  onClose: () => void;
  onSend: (channel: 'WhatsApp' | 'Email', recipient: string, message: string) => void;
}

export const WhatsAppNotificationModal: React.FC<Props> = ({
  defaultRecipient = 'Lucas Gabriel Oliveira',
  defaultPhone = '(11) 98123-4567',
  defaultEmail = 'lucas.gabriel.ol@gmail.com',
  presetMessage,
  onClose,
  onSend,
}) => {
  const [channel, setChannel] = useState<'WhatsApp' | 'Email'>('WhatsApp');
  const [recipient, setRecipient] = useState(defaultRecipient);
  const [contactInfo, setContactInfo] = useState(defaultPhone);
  const [message, setMessage] = useState(
    presetMessage ||
      `Olá ${defaultRecipient}, lembramos que sua mensalidade escolar da LearnUp Idiomas vence em breve. Evite juros e pague facilmente via PIX pelo portal do aluno!`
  );
  const [sentSuccess, setSentSuccess] = useState(false);

  const applyTemplate = (tmpl: string) => {
    setMessage(tmpl.replace(/\{NOME\}/g, recipient));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSend(channel, recipient, message);
    setSentSuccess(true);
    setTimeout(() => {
      setSentSuccess(false);
      onClose();
    }, 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <span className="p-1.5 bg-emerald-600 rounded-lg">
              {channel === 'WhatsApp' ? <MessageCircle className="w-4 h-4" /> : <Mail className="w-4 h-4" />}
            </span>
            <h3 className="font-bold text-sm">Disparo de Notificação Automatizada</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {sentSuccess ? (
          <div className="p-8 text-center space-y-3">
            <CheckCircle className="w-12 h-12 text-emerald-600 mx-auto animate-bounce" />
            <h4 className="font-bold text-slate-900 text-base">Mensagem Disparada com Sucesso!</h4>
            <p className="text-xs text-slate-500">
              O canal {channel} enviou a mensagem para {recipient} ({contactInfo}).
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
                <span>WhatsApp Automático</span>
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
                <span>E-mail Transacional</span>
              </button>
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
                      'Olá {NOME}, informamos que o seu boleto de mensalidade na LearnUp Idiomas está disponível. Pague com facilidade via PIX no Portal!'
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
                      'Olá {NOME}, sua solicitação de documento foi concluída com sucesso e já está disponível para retirada na Secretaria ou download digital.'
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
                      'Olá {NOME}, lembramos sobre a importância da frequência nas aulas desta semana. Em caso de dúvidas, consulte o Portal do Aluno.'
                    )
                  }
                  className="px-2.5 py-1 bg-slate-100 hover:bg-amber-50 hover:text-amber-700 text-slate-700 rounded-lg text-[10px] font-medium border border-slate-200 transition"
                >
                  📅 Alerta de Presença
                </button>
              </div>

              <label className="block font-medium text-slate-700 mb-1">
                Texto / Mensagem Automatizada
              </label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 text-xs leading-relaxed"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center space-x-2 shadow-sm transition"
              >
                <Send className="w-4 h-4" />
                <span>Enviar Notificação Agora</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
