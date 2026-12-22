import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  X,
} from 'lucide-react';
import { SchoolAnnouncement } from '../../types';
import {
  formatShortBrDate,
  getAnnouncementCategoryMeta,
  getDismissedPopupIds,
  getSafeExternalUrl,
  isPopupAnnouncement,
  markAnnouncementsSeen,
  markPopupDismissed,
} from '../../utils/announcementHelpers';

interface ImportantAnnouncementPopupProps {
  announcements: SchoolAnnouncement[];
  userKey: string;
  forceOpenAnnouncement?: SchoolAnnouncement | null;
  onCloseForceOpen?: () => void;
}

export const ImportantAnnouncementPopup: React.FC<ImportantAnnouncementPopupProps> = ({
  announcements,
  userKey,
  forceOpenAnnouncement = null,
  onCloseForceOpen,
}) => {
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => getDismissedPopupIds(userKey));
  const [isOpen, setIsOpen] = useState(true);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  useEffect(() => {
    setDismissedIds(getDismissedPopupIds(userKey));
    setIsOpen(true);
    setCurrentIdx(0);
  }, [userKey]);

  const queue = useMemo(() => {
    if (forceOpenAnnouncement) return [forceOpenAnnouncement];
    return announcements.filter((a) => isPopupAnnouncement(a) && !dismissedIds.has(a.id));
  }, [announcements, dismissedIds, forceOpenAnnouncement]);

  const active = forceOpenAnnouncement || (isOpen ? queue[currentIdx] : null);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (forceOpenAnnouncement && onCloseForceOpen) {
          onCloseForceOpen();
        } else {
          setIsOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, forceOpenAnnouncement, onCloseForceOpen]);

  if (!active) return null;

  const isForced = Boolean(forceOpenAnnouncement);
  const meta = getAnnouncementCategoryMeta(active.category);
  const safeCtaUrl = getSafeExternalUrl(active.ctaUrl);
  const hasImage = Boolean(active.imageUrl);
  const effectiveMode =
    active.popupMode === 'arte' && hasImage
      ? 'arte'
      : active.popupMode === 'mensagem'
      ? 'mensagem'
      : hasImage
      ? 'auto'
      : 'mensagem';

  const handleClose = (persistDismiss: boolean) => {
    markAnnouncementsSeen(userKey, [active.id]);
    if (isForced) {
      onCloseForceOpen?.();
      return;
    }
    if (persistDismiss) {
      markPopupDismissed(userKey, active.id);
      setDismissedIds((prev) => {
        const next = new Set(prev);
        next.add(active.id);
        return next;
      });
      setDontShowAgain(false);
      setCurrentIdx(0);
    } else if (currentIdx < queue.length - 1) {
      setCurrentIdx((prev) => prev + 1);
    } else {
      setIsOpen(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4 animate-in fade-in duration-200"
      onClick={() => handleClose(dontShowAgain)}
    >
      <div
        className="relative bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top floating close button for artwork-only mode */}
        {effectiveMode === 'arte' ? (
          <>
            <button
              type="button"
              onClick={() => handleClose(dontShowAgain)}
              aria-label="Fechar aviso importante"
              className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-slate-950/80 hover:bg-slate-950 text-white flex items-center justify-center shadow-lg transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="bg-slate-950 flex items-center justify-center overflow-hidden max-h-[72vh]">
              <img
                src={active.imageUrl}
                alt={active.title}
                className="w-full max-h-[72vh] object-contain"
              />
            </div>

            <div className="p-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              {!isForced ? (
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={dontShowAgain}
                    onChange={(e) => setDontShowAgain(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Não mostrar novamente</span>
                </label>
              ) : (
                <span className="text-xs font-semibold text-slate-500">{active.title}</span>
              )}

              <div className="flex items-center gap-2 ml-auto">
                {safeCtaUrl && (
                  <a
                    href={safeCtaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <span>{active.ctaLabel?.trim() || 'Saiba mais'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleClose(dontShowAgain)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
                >
                  Entendi
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Header bar */}
            <div className="px-4 sm:px-5 py-3 bg-gradient-to-r from-amber-500 to-rose-500 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/90 leading-none">
                    Aviso Importante • {meta.label}
                  </p>
                  {queue.length > 1 && !isForced && (
                    <p className="text-[11px] font-semibold text-white/95 font-mono tabular-nums mt-0.5">
                      {currentIdx + 1} de {queue.length}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleClose(dontShowAgain)}
                aria-label="Fechar aviso"
                className="w-8 h-8 rounded-lg hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="overflow-y-auto flex-1">
              {effectiveMode === 'auto' && active.imageUrl && (
                <div className="bg-slate-900 flex items-center justify-center max-h-[38vh] overflow-hidden">
                  <img
                    src={active.imageUrl}
                    alt={active.title}
                    className="w-full max-h-[38vh] object-contain"
                  />
                </div>
              )}

              <div className="p-5 sm:p-6 space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span className="font-mono tabular-nums">{formatShortBrDate(active.date)}</span>
                  <span>•</span>
                  <span>{active.author}</span>
                  {active.eventDate && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold font-mono tabular-nums">
                      <Calendar className="w-3 h-3" />
                      {formatShortBrDate(active.eventDate)}
                    </span>
                  )}
                </div>

                <h3 className="text-lg font-bold text-slate-900 leading-snug">{active.title}</h3>
                <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                  {active.content}
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-3">
                {!isForced && (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={dontShowAgain}
                      onChange={(e) => setDontShowAgain(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Não mostrar novamente</span>
                  </label>
                )}

                {queue.length > 1 && !isForced && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={currentIdx === 0}
                      onClick={() => setCurrentIdx((prev) => Math.max(0, prev - 1))}
                      aria-label="Aviso anterior"
                      className="w-7 h-7 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={currentIdx >= queue.length - 1}
                      onClick={() => setCurrentIdx((prev) => Math.min(queue.length - 1, prev + 1))}
                      aria-label="Próximo aviso"
                      className="w-7 h-7 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                {safeCtaUrl && (
                  <a
                    href={safeCtaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <span>{active.ctaLabel?.trim() || 'Saiba mais'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleClose(dontShowAgain)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
                >
                  {isForced ? 'Fechar' : currentIdx < queue.length - 1 && !dontShowAgain ? 'Próximo' : 'Entendi'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
