import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AtSign, Hash, MessageSquare, Send } from 'lucide-react';
import { Colaborador, GuieTask, GuieTaskComment } from '../../types';

interface TaskChatSectionProps {
  comments: GuieTaskComment[];
  colaboradores: Colaborador[];
  allTasks: GuieTask[];
  currentTaskId: string;
  currentUserId: string;
  onSend: (
    text: string,
    meta: { mentions: string[]; mentionedTaskIds: string[] }
  ) => void;
  onOpenTask?: (taskId: string) => void;
}

type TriggerState =
  | {
      type: '@' | '#';
      query: string;
      startIndex: number;
      cursorIndex: number;
    }
  | null;

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function getActiveTrigger(text: string, cursorPos: number): TriggerState {
  const before = text.slice(0, cursorPos);
  // Find the last '@' or '#' that begins the text or follows whitespace/punctuation
  const match = before.match(/(?:^|[\s(])([@#])([^\s@#]*)$/);
  if (!match) return null;
  const symbol = match[1] as '@' | '#';
  const query = match[2] || '';
  const startIndex = before.length - query.length - 1;
  return {
    type: symbol,
    query,
    startIndex,
    cursorIndex: cursorPos,
  };
}

export const TaskChatSection: React.FC<TaskChatSectionProps> = ({
  comments,
  colaboradores,
  allTasks,
  currentTaskId,
  currentUserId,
  onSend,
  onOpenTask,
}) => {
  const [draft, setDraft] = useState('');
  const [trigger, setTrigger] = useState<TriggerState>(null);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const activeColaboradores = useMemo(
    () =>
      colaboradores
        .filter((c) => c.status !== 'Desligado')
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [colaboradores]
  );

  // Longest names first so "@Ana Flávia de Sene" matches before "@Ana"
  const sortedNames = useMemo(
    () => [...activeColaboradores].sort((a, b) => b.name.length - a.name.length),
    [activeColaboradores]
  );

  const taskByCode = useMemo(() => {
    const map = new Map<string, GuieTask>();
    allTasks.forEach((t) => {
      if (t.code) map.set(t.code.toUpperCase(), t);
    });
    return map;
  }, [allTasks]);

  const mentionCandidates = useMemo(() => {
    if (!trigger || trigger.type !== '@') return [];
    const q = trigger.query.trim().toLowerCase();
    return activeColaboradores
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          (c.role || '').toLowerCase().includes(q) ||
          (c.department || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 7);
  }, [trigger, activeColaboradores]);

  const taskCandidates = useMemo(() => {
    if (!trigger || trigger.type !== '#') return [];
    const q = trigger.query.trim().toLowerCase();
    return allTasks
      .filter((t) => t.id !== currentTaskId)
      .filter((t) => {
        if (!q) return true;
        return (
          (t.code || '').toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q)
        );
      })
      .slice(0, 7);
  }, [trigger, allTasks, currentTaskId]);

  const candidateCount =
    trigger?.type === '@'
      ? mentionCandidates.length
      : trigger?.type === '#'
      ? taskCandidates.length
      : 0;

  useEffect(() => {
    setHighlightIndex(0);
  }, [trigger?.type, trigger?.query]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [comments.length]);

  const updateTriggerFromElement = (el: HTMLTextAreaElement) => {
    const cursor = el.selectionStart ?? el.value.length;
    setTrigger(getActiveTrigger(el.value, cursor));
  };

  const insertToken = (replacement: string) => {
    const el = textareaRef.current;
    if (!trigger) return;
    const before = draft.slice(0, trigger.startIndex);
    const after = draft.slice(trigger.cursorIndex);
    const spacer = after.startsWith(' ') ? '' : ' ';
    const nextValue = `${before}${replacement}${spacer}${after}`;
    const nextCursor = before.length + replacement.length + spacer.length;
    setDraft(nextValue);
    setTrigger(null);
    requestAnimationFrame(() => {
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const openQuickTrigger = (symbol: '@' | '#') => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const prevChar = start > 0 ? draft[start - 1] : '';
    const prefix = prevChar && !/\s/.test(prevChar) ? ' ' : '';
    const inserted = `${prefix}${symbol}`;
    const nextValue = `${draft.slice(0, start)}${inserted}${draft.slice(end)}`;
    const nextCursor = start + inserted.length;
    setDraft(nextValue);
    setTrigger(getActiveTrigger(nextValue, nextCursor));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const extractReferences = (text: string) => {
    const mentions: string[] = [];
    const lower = text.toLowerCase();
    sortedNames.forEach((col) => {
      const target = `@${col.name.toLowerCase()}`;
      if (lower.includes(target) && !mentions.includes(col.id)) {
        mentions.push(col.id);
      }
    });

    const mentionedTaskIds: string[] = [];
    const hashMatches = text.match(/#[A-Za-z0-9_-]+/g) || [];
    hashMatches.forEach((raw) => {
      const code = raw.slice(1).toUpperCase();
      const found = taskByCode.get(code);
      if (found && !mentionedTaskIds.includes(found.id)) {
        mentionedTaskIds.push(found.id);
      }
    });

    return { mentions, mentionedTaskIds };
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    const meta = extractReferences(clean);
    onSend(clean, meta);
    setDraft('');
    setTrigger(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (trigger && candidateCount > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightIndex((i) => (i + 1) % candidateCount);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightIndex((i) => (i - 1 + candidateCount) % candidateCount);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        if (trigger.type === '@') {
          const pick = mentionCandidates[highlightIndex];
          if (pick) insertToken(`@${pick.name}`);
        } else {
          const pick = taskCandidates[highlightIndex];
          if (pick) insertToken(`#${pick.code || pick.id.slice(0, 6)}`);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setTrigger(null);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const renderMessageText = (text: string, isMine: boolean) => {
    const patterns: string[] = [];
    sortedNames.forEach((col) => {
      patterns.push(`@${escapeRegex(col.name)}`);
    });
    patterns.push('#[A-Za-z0-9_-]+');
    if (patterns.length === 0) return text;

    const regex = new RegExp(`(${patterns.join('|')})`, 'gi');
    const parts = text.split(regex);

    return parts.map((part, idx) => {
      if (!part) return null;

      if (part.startsWith('@')) {
        const matchedCol = sortedNames.find(
          (c) => `@${c.name.toLowerCase()}` === part.toLowerCase()
        );
        if (matchedCol) {
          return (
            <span
              key={idx}
              className={`inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md font-semibold text-[11px] ${
                isMine
                  ? 'bg-indigo-500/80 text-white'
                  : 'bg-indigo-100 text-indigo-800'
              }`}
              title={matchedCol.department || matchedCol.role || matchedCol.name}
            >
              {part}
            </span>
          );
        }
      }

      if (part.startsWith('#')) {
        const code = part.slice(1).toUpperCase();
        const foundTask = taskByCode.get(code);
        if (foundTask) {
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onOpenTask?.(foundTask.id)}
              title={`Abrir tarefa: ${foundTask.title}`}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded-md font-semibold text-[11px] transition underline-offset-2 hover:underline ${
                isMine
                  ? 'bg-white/20 text-white hover:bg-white/30'
                  : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
              }`}
            >
              <Hash className="w-2.5 h-2.5 shrink-0" />
              <span className="font-mono">{foundTask.code || code}</span>
              <span className="max-w-[140px] truncate font-medium">
                {foundTask.title}
              </span>
            </button>
          );
        }
      }

      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const detectedRefs = useMemo(() => extractReferences(draft), [draft, sortedNames, taskByCode]);
  const detectedNames = detectedRefs.mentions
    .map((id) => activeColaboradores.find((c) => c.id === id)?.name)
    .filter(Boolean) as string[];
  const detectedTasks = detectedRefs.mentionedTaskIds
    .map((id) => allTasks.find((t) => t.id === id))
    .filter(Boolean) as GuieTask[];

  return (
    <div className="flex flex-col border border-slate-200 rounded-xl bg-white overflow-hidden">
      {/* Chat thread */}
      <div className="max-h-[360px] min-h-[190px] overflow-y-auto p-3.5 space-y-3 bg-slate-50/60">
        {comments.length === 0 ? (
          <div className="h-40 flex flex-col items-center justify-center text-center px-4 gap-2 text-slate-400">
            <MessageSquare className="w-6 h-6 text-slate-300" />
            <p className="text-xs font-medium text-slate-500">
              Nenhuma mensagem no chat desta tarefa ainda.
            </p>
            <p className="text-[11px] text-slate-400">
              Use <span className="font-semibold text-indigo-600">@</span> para marcar pessoas e{' '}
              <span className="font-semibold text-amber-700">#</span> para vincular outras tarefas.
            </p>
          </div>
        ) : (
          comments.map((c) => {
            const isMine = c.authorId === currentUserId;
            return (
              <div
                key={c.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500 mb-1 px-1">
                  <span className="font-semibold text-slate-700">
                    {isMine ? 'Você' : c.authorName}
                  </span>
                  {!isMine && c.authorRole && (
                    <span className="text-slate-400">· {c.authorRole}</span>
                  )}
                  <span className="font-mono tabular-nums text-slate-400">
                    {new Date(c.createdAt).toLocaleString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div
                  className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words shadow-2xs ${
                    isMine
                      ? 'bg-indigo-600 text-white rounded-tr-sm'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm'
                  }`}
                >
                  {renderMessageText(c.text, isMine)}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Composer with @ and # autocomplete */}
      <div className="relative border-t border-slate-200 bg-white p-2.5 space-y-2">
        {trigger && candidateCount > 0 && (
          <div className="absolute left-2.5 right-2.5 bottom-full mb-1.5 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-20 max-h-56 overflow-y-auto">
            <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              {trigger.type === '@' ? (
                <>
                  <AtSign className="w-3 h-3 text-indigo-600" />
                  <span>Marcar pessoa</span>
                </>
              ) : (
                <>
                  <Hash className="w-3 h-3 text-amber-600" />
                  <span>Vincular tarefa</span>
                </>
              )}
            </div>

            {trigger.type === '@'
              ? mentionCandidates.map((col, idx) => (
                  <button
                    key={col.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      insertToken(`@${col.name}`);
                    }}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition ${
                      idx === highlightIndex
                        ? 'bg-indigo-50 text-indigo-900'
                        : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <span className="font-semibold truncate">{col.name}</span>
                    <span className="text-[11px] text-slate-400 truncate shrink-0">
                      {col.department || col.role}
                    </span>
                  </button>
                ))
              : taskCandidates.map((t, idx) => (
                  <button
                    key={t.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      insertToken(`#${t.code || t.id.slice(0, 6)}`);
                    }}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition ${
                      idx === highlightIndex
                        ? 'bg-amber-50 text-amber-950'
                        : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-bold text-[11px] text-amber-700 shrink-0">
                        #{t.code || t.id.slice(0, 6)}
                      </span>
                      <span className="font-medium truncate">{t.title}</span>
                    </div>
                    <span className="text-[10.5px] text-slate-400 shrink-0">
                      {t.departments?.[0] || ''}
                    </span>
                  </button>
                ))}
          </div>
        )}

        {(detectedNames.length > 0 || detectedTasks.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
            {detectedNames.map((name) => (
              <span
                key={name}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-semibold"
              >
                <AtSign className="w-2.5 h-2.5" />
                {name}
              </span>
            ))}
            {detectedTasks.map((t) => (
              <span
                key={t.id}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 font-semibold"
              >
                <Hash className="w-2.5 h-2.5" />
                {t.code || t.title}
              </span>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-2">
          <textarea
            ref={textareaRef}
            rows={2}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              updateTriggerFromElement(e.target);
            }}
            onClick={(e) => updateTriggerFromElement(e.currentTarget)}
            onKeyUp={(e) => {
              if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
                updateTriggerFromElement(e.currentTarget);
              }
            }}
            onKeyDown={handleKeyDown}
            placeholder="Escreva uma mensagem... Use @ para marcar pessoas ou # para marcar tarefas"
            className="w-full resize-none rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openQuickTrigger('@')}
                className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1 transition"
                title="Marcar colaborador"
              >
                <AtSign className="w-3 h-3" />
                <span>Marcar pessoa</span>
              </button>
              <button
                type="button"
                onClick={() => openQuickTrigger('#')}
                className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-200 hover:text-amber-800 text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1 transition"
                title="Marcar outra tarefa"
              >
                <Hash className="w-3 h-3" />
                <span>Marcar tarefa</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={!draft.trim()}
              className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Enviar</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
