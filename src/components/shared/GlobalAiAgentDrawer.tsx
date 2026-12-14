import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Sparkles,
  Send,
  Navigation,
  FileText,
  CheckCircle2,
  XCircle,
  Loader2,
  Trash2,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { buildAuthHeaders } from '../../services/sessionToken';
import {
  DeepNavEntityType,
  DeepNavTarget,
  OperationalDiagnosticItem,
} from '../../utils/schoolDiagnostics';

export interface AiAgentNavigationAction {
  route: string;
  subTab?: string | number;
  label: string;
}

export interface AiAgentEntityOpenAction {
  entityType: DeepNavEntityType;
  entityId?: string;
  entityName: string;
  label: string;
}

export interface AiAgentProposedAction {
  id: string;
  actionType:
    | 'write_off_billet'
    | 'update_doc_status'
    | 'register_occurrence'
    | 'update_pre_enrollment'
    | 'review_ponto_adjustment'
    | 'create_calendar_event'
    | string;
  targetId?: string;
  targetLabel: string;
  title: string;
  summary: string;
  params: Record<string, any>;
  executionState?: 'pending' | 'executed' | 'canceled' | 'error';
  executionMessage?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isError?: boolean;
  navigations?: AiAgentNavigationAction[];
  entityOpens?: AiAgentEntityOpenAction[];
  proposedActions?: AiAgentProposedAction[];
}

interface Props {
  open: boolean;
  pendingPrompt?: { text: string; nonce: number } | null;
  diagnostics: OperationalDiagnosticItem[];
  buildContextSnapshot: () => Record<string, any>;
  onDeepNavigate: (target: DeepNavTarget) => void;
  onExecuteProposedAction: (
    action: AiAgentProposedAction
  ) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
  onClose: () => void;
}

export const GlobalAiAgentDrawer: React.FC<Props> = ({
  open,
  pendingPrompt,
  diagnostics,
  buildContextSnapshot,
  onDeepNavigate,
  onExecuteProposedAction,
  onClose,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const lastHandledNonceRef = useRef<number>(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [open, messages, loading]);

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 35_000);
      let res: Response;
      try {
        res = await fetch('/api/ai-agent', {
          method: 'POST',
          credentials: 'include',
          signal: controller.signal,
          headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            message: clean,
            history: nextHistory.slice(-10).map((m) => ({
              role: m.role,
              text: m.text,
            })),
            context: buildContextSnapshot(),
          }),
        });
      } finally {
        window.clearTimeout(timeoutId);
      }

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || 'Não foi possível consultar o Agente de IA.');
      }

      const modelMsg: ChatMessage = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: String(json.reply || ''),
        navigations: Array.isArray(json.navigations) ? json.navigations : [],
        entityOpens: Array.isArray(json.entityOpens) ? json.entityOpens : [],
        proposedActions: Array.isArray(json.proposedActions)
          ? json.proposedActions.map((a: any) => ({ ...a, executionState: 'pending' }))
          : [],
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (err: any) {
      const isAbort = err?.name === 'AbortError';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'model',
          isError: true,
          text: isAbort
            ? 'A resposta do Agente demorou mais que o esperado. Tente novamente.'
            : err?.message || 'Erro de comunicação ao consultar o Agente de IA.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !pendingPrompt?.text) return;
    if (pendingPrompt.nonce === lastHandledNonceRef.current) return;
    lastHandledNonceRef.current = pendingPrompt.nonce;
    void sendMessage(pendingPrompt.text);
  }, [open, pendingPrompt]);

  const handleConfirmAction = async (msgId: string, action: AiAgentProposedAction) => {
    const result = await onExecuteProposedAction(action);
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId) return m;
        return {
          ...m,
          proposedActions: (m.proposedActions || []).map((a) =>
            a.id === action.id
              ? {
                  ...a,
                  executionState: result.ok ? 'executed' : 'error',
                  executionMessage: result.message,
                }
              : a
          ),
        };
      })
    );
  };

  const handleCancelAction = (msgId: string, actionId: string) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId) return m;
        return {
          ...m,
          proposedActions: (m.proposedActions || []).map((a) =>
            a.id === actionId
              ? {
                  ...a,
                  executionState: 'canceled',
                  executionMessage: 'Ação cancelada pelo usuário.',
                }
              : a
          ),
        };
      })
    );
  };

  if (!open) return null;

  const starterPrompts =
    diagnostics.length > 0
      ? diagnostics.slice(0, 4).map((d) => ({
          title: d.title,
          prompt: d.aiPrompt,
        }))
      : [
          {
            title: 'O que precisa de atenção hoje?',
            prompt:
              'Analise toda a escola hoje e me diga o que há de mais importante para ver e resolver.',
          },
          {
            title: 'Resumo financeiro e boletos',
            prompt: 'Como estão os boletos vencidos, a vencer e as despesas pendentes?',
          },
          {
            title: 'Pedidos de documentos e pré-matrículas',
            prompt: 'Há pedidos de documentos ou pré-matrículas aguardando atendimento?',
          },
        ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[2px] print:hidden">
      <div className="w-full max-w-xl bg-white h-full flex flex-col border-l border-slate-200 shadow-2xl animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-sm truncate">Agente Operacional do Sistema</h2>
              <p className="text-[11px] text-slate-400 truncate">
                Consulta dados reais, navega até telas e executa ações com confirmação
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                title="Limpar conversa"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              title="Fechar Agente"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto subtle-scrollbar p-4 sm:p-5 space-y-4 bg-slate-50">
          {messages.length === 0 && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2">
                <p className="text-xs font-bold text-slate-900">
                  Como posso ajudar agora?
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Pergunte sobre inadimplências, contas a pagar, notas baixas, faltas, pedidos de
                  documentos, reclamações, ou peça para abrir qualquer tela e resolver pendências
                  com sua confirmação.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Atalhos de Diagnóstico
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {starterPrompts.map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => void sendMessage(s.prompt)}
                      className="text-left p-3 rounded-xl bg-white hover:bg-indigo-50/60 border border-slate-200 hover:border-indigo-300 transition space-y-0.5"
                    >
                      <span className="text-xs font-bold text-slate-900 block">{s.title}</span>
                      <span className="text-[11px] text-slate-500 block">{s.prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-slate-900 text-white'
                    : msg.isError
                    ? 'bg-rose-50 text-rose-900 border border-rose-200'
                    : 'bg-white text-slate-800 border border-slate-200'
                }`}
              >
                {msg.text}
              </div>

              {/* Navigation & Entity Shortcuts */}
              {msg.role === 'model' &&
                ((msg.navigations && msg.navigations.length > 0) ||
                  (msg.entityOpens && msg.entityOpens.length > 0)) && (
                  <div className="mt-2 flex flex-wrap gap-1.5 max-w-[92%]">
                    {msg.navigations?.map((nav, i) => (
                      <button
                        key={`nav-${i}`}
                        type="button"
                        onClick={() => {
                          onDeepNavigate({ route: nav.route, subTab: nav.subTab });
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Navigation className="w-3 h-3 text-indigo-300" />
                        <span>{nav.label}</span>
                      </button>
                    ))}
                    {msg.entityOpens?.map((ent, i) => (
                      <button
                        key={`ent-${i}`}
                        type="button"
                        onClick={() => {
                          onDeepNavigate({
                            route: '/',
                            entityType: ent.entityType,
                            entityId: ent.entityId,
                            entityName: ent.entityName,
                          });
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <FileText className="w-3 h-3" />
                        <span>{ent.label}</span>
                      </button>
                    ))}
                  </div>
                )}

              {/* Confirmation-Gated Action Cards */}
              {msg.role === 'model' &&
                msg.proposedActions &&
                msg.proposedActions.length > 0 && (
                  <div className="mt-2.5 space-y-2 w-full max-w-[92%]">
                    {msg.proposedActions.map((act) => (
                      <div
                        key={act.id}
                        className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                          act.executionState === 'executed'
                            ? 'bg-emerald-50 border-emerald-200'
                            : act.executionState === 'canceled'
                            ? 'bg-slate-100 border-slate-200 opacity-75'
                            : act.executionState === 'error'
                            ? 'bg-rose-50 border-rose-200'
                            : 'bg-amber-50/70 border-amber-200'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900">{act.title}</p>
                            {act.targetLabel && (
                              <p className="text-[11px] text-slate-600 font-medium">
                                Alvo: {act.targetLabel}
                              </p>
                            )}
                            <p className="text-[11px] text-slate-700 mt-1">{act.summary}</p>
                          </div>
                        </div>

                        {act.executionState === 'pending' ? (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => void handleConfirmAction(msg.id, act)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Confirmar e Executar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancelAction(msg.id, act.id)}
                              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Cancelar</span>
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold pt-0.5">
                            {act.executionState === 'executed' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : act.executionState === 'error' ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            )}
                            <span
                              className={
                                act.executionState === 'executed'
                                  ? 'text-emerald-800'
                                  : act.executionState === 'error'
                                  ? 'text-rose-800'
                                  : 'text-slate-600'
                              }
                            >
                              {act.executionMessage}
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 w-fit">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
              <span>Analisando dados do sistema...</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Footer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-3.5 sm:p-4 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            placeholder="Pergunte sobre alunos, boletos, turmas ou peça para abrir/executar algo..."
            className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-300 focus:border-indigo-500 rounded-xl text-xs text-slate-900 outline-none transition"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Enviar</span>
          </button>
        </form>
      </div>
    </div>
  );
};
