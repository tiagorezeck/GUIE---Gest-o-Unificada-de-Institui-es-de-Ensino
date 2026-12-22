import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  Megaphone,
  Bell,
  ExternalLink,
  AlertTriangle,
  X,
} from 'lucide-react';
import { SchoolAnnouncement } from '../../types';
import {
  formatShortBrDate,
  getAnnouncementCategoryMeta,
  getSafeExternalUrl,
} from '../../utils/announcementHelpers';

interface AnnouncementsSliderProps {
  announcements: SchoolAnnouncement[];
  onViewAll?: () => void;
  autoPlayMs?: number;
}

export const AnnouncementsSlider: React.FC<AnnouncementsSliderProps> = ({
  announcements,
  onViewAll,
  autoPlayMs = 6000,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [selectedAnn, setSelectedAnn] = useState<SchoolAnnouncement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const count = announcements.length;

  useEffect(() => {
    if (activeIndex >= count) {
      setActiveIndex(0);
    }
  }, [count, activeIndex]);

  useEffect(() => {
    if (count <= 1 || isPaused || selectedAnn) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, autoPlayMs);
    return () => window.clearInterval(timer);
  }, [count, isPaused, selectedAnn, autoPlayMs]);

  if (count === 0) return null;

  const current = announcements[activeIndex] || announcements[0];
  const meta = getAnnouncementCategoryMeta(current.category);
  const safeCtaUrl = getSafeExternalUrl(current.ctaUrl);
  const isImportant = current.priority === 'importante';

  const handlePrev = () => setActiveIndex((prev) => (prev - 1 + count) % count);
  const handleNext = () => setActiveIndex((prev) => (prev + 1) % count);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || count <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) > 45) {
      if (delta < 0) handleNext();
      else handlePrev();
    }
  };

  const CategoryIcon =
    current.category === 'propaganda'
      ? Megaphone
      : current.category === 'evento'
      ? Calendar
      : Bell;

  return (
    <>
      <div
        className={`relative rounded-2xl overflow-hidden border border-slate-200/80 shadow-sm bg-gradient-to-r ${meta.slideGradient} text-white select-none`}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Background artwork when provided */}
        {current.imageUrl && (
          <>
            <img
              src={current.imageUrl}
              alt={current.title}
              className="absolute inset-0 w-full h-full object-cover object-center transition-all duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/72 to-slate-950/35" />
          </>
        )}

        {/* Decorative subtle radial glow when no artwork */}
        {!current.imageUrl && (
          <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-white/5 blur-2xl pointer-events-none" />
        )}

        <div className="relative z-10 p-4 sm:p-6 min-h-[168px] sm:min-h-[192px] flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/15 text-white border border-white/20 backdrop-blur-xs">
                <CategoryIcon className="w-3 h-3" />
                {meta.label}
              </span>
              {isImportant && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-400 text-slate-950">
                  <AlertTriangle className="w-3 h-3" />
                  Importante
                </span>
              )}
              {current.eventDate && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-emerald-500/25 text-emerald-100 border border-emerald-300/30 font-mono tabular-nums">
                  <Calendar className="w-3 h-3" />
                  {formatShortBrDate(current.eventDate)}
                </span>
              )}
            </div>

            {onViewAll && (
              <button
                type="button"
                onClick={onViewAll}
                className="text-[11px] font-semibold text-white/85 hover:text-white underline-offset-2 hover:underline shrink-0 cursor-pointer"
              >
                Ver mural ({count})
              </button>
            )}
          </div>

          <div className="max-w-2xl space-y-1.5">
            <h2 className="text-base sm:text-xl font-bold tracking-tight leading-snug line-clamp-2">
              {current.title}
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-200/95 leading-relaxed line-clamp-2">
              {current.content}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedAnn(current)}
                className="px-3.5 py-1.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold transition shadow-xs cursor-pointer"
              >
                Ver detalhes
              </button>
              {safeCtaUrl && (
                <a
                  href={safeCtaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-1.5 rounded-xl bg-indigo-500/90 hover:bg-indigo-500 text-white border border-indigo-300/40 text-xs font-bold inline-flex items-center gap-1.5 transition"
                >
                  <span>{current.ctaLabel?.trim() || 'Saiba mais'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {count > 1 && (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5">
                  {announcements.map((ann, idx) => (
                    <button
                      key={ann.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`Ir para slide ${idx + 1}: ${ann.title}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        idx === activeIndex ? 'w-6 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1 ml-1">
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Slide anterior"
                    className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center transition cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Próximo slide"
                    className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center transition cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Detail Modal */}
      {selectedAnn && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
          onClick={() => setSelectedAnn(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedAnn.imageUrl ? (
              <div className="relative bg-slate-900 shrink-0 max-h-[50vh] overflow-hidden flex items-center justify-center">
                <img
                  src={selectedAnn.imageUrl}
                  alt={selectedAnn.title}
                  className="w-full max-h-[50vh] object-contain"
                />
                <button
                  type="button"
                  onClick={() => setSelectedAnn(null)}
                  aria-label="Fechar aviso"
                  className="absolute top-3 right-3 w-8 h-8 rounded-full bg-slate-950/75 hover:bg-slate-950 text-white flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-white/15 text-white">
                    {getAnnouncementCategoryMeta(selectedAnn.category).label}
                  </span>
                  {selectedAnn.priority === 'importante' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-400 text-slate-950">
                      Importante
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAnn(null)}
                  aria-label="Fechar aviso"
                  className="text-slate-300 hover:text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="p-5 sm:p-6 overflow-y-auto space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                <span className="font-mono tabular-nums">{formatShortBrDate(selectedAnn.date)}</span>
                <span>•</span>
                <span>{selectedAnn.author}</span>
                {selectedAnn.eventDate && (
                  <>
                    <span>•</span>
                    <span className="text-emerald-700 font-semibold font-mono tabular-nums">
                      Evento em {formatShortBrDate(selectedAnn.eventDate)}
                    </span>
                  </>
                )}
              </div>
              <h3 className="text-lg font-bold text-slate-900 leading-snug">{selectedAnn.title}</h3>
              <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                {selectedAnn.content}
              </p>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              {getSafeExternalUrl(selectedAnn.ctaUrl) && (
                <a
                  href={getSafeExternalUrl(selectedAnn.ctaUrl)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                >
                  <span>{selectedAnn.ctaLabel?.trim() || 'Acessar'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setSelectedAnn(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
