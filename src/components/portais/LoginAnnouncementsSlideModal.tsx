import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Info,
  Megaphone,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { AnnouncementSlideTemplate, SchoolAnnouncement } from '../../types';
import {
  MAX_PRESENTATION_SLIDES,
  SLIDE_DISPLAY_DURATION_MS,
  formatShortBrDate,
  getAnnouncementCategoryMeta,
  getAnnouncementTargetLabel,
  getSafeExternalUrl,
  getSlideTemplateLabel,
  markAnnouncementsSeen,
  markSessionAnnouncementsSeen,
  recordAnnouncementViewHistory,
  resolveAnnouncementSlideTemplate,
} from '../../utils/announcementHelpers';

interface LoginAnnouncementsSlideModalProps {
  isOpen: boolean;
  announcements: SchoolAnnouncement[];
  userKey: string;
  userName?: string;
  onConfirmClose: () => void;
}

const TICK_INTERVAL_MS = 50;

function extractHighlightLines(content: string): string[] {
  const rawLines = (content || '')
    .split(/\n+/)
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);
  if (rawLines.length >= 2) {
    return rawLines.slice(0, 3);
  }
  const sentences = (content || '')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 8);
  return (sentences.length > 0 ? sentences : rawLines).slice(0, 3);
}

/**
 * Apresentação moderna de avisos em primeiro plano (até 5 slides).
 * - Cada slide permanece por exatamente 5 segundos com transição automática suave.
 * - O botão X e o fechamento só são liberados após TODOS os slides serem efetivamente
 *   visualizados por pelo menos 5 segundos cada (inclusive quando há apenas 1 slide).
 */
export const LoginAnnouncementsSlideModal: React.FC<LoginAnnouncementsSlideModalProps> = ({
  isOpen,
  announcements,
  userKey,
  userName,
  onConfirmClose,
}) => {
  const [lockedSlides, setLockedSlides] = useState<SchoolAnnouncement[]>([]);
  const prevOpenRef = useRef(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [viewedIds, setViewedIds] = useState<Set<string>>(() => new Set());
  const [blockedHint, setBlockedHint] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const recordedIdsRef = useRef<Set<string>>(new Set());

  // Fotografa os slides (até 5) ao abrir para que marcar cada slide como visto na sessão
  // não remova slides restantes durante a própria apresentação.
  useEffect(() => {
    if (isOpen && !prevOpenRef.current) {
      const snapshot = (announcements || []).slice(0, MAX_PRESENTATION_SLIDES);
      setLockedSlides(snapshot);
      setActiveIndex(0);
      setDirection('next');
      setElapsedMs(0);
      setViewedIds(new Set());
      setBlockedHint(false);
      recordedIdsRef.current = new Set();
    } else if (!isOpen && prevOpenRef.current) {
      setLockedSlides([]);
    }
    prevOpenRef.current = isOpen;
  }, [isOpen, announcements]);

  const slides = useMemo(
    () => (isOpen && lockedSlides.length > 0 ? lockedSlides : (announcements || []).slice(0, MAX_PRESENTATION_SLIDES)),
    [isOpen, lockedSlides, announcements]
  );
  const count = slides.length;

  const allViewed = count > 0 && slides.every((s) => viewedIds.has(s.id));
  const viewedCount = slides.reduce((acc, s) => acc + (viewedIds.has(s.id) ? 1 : 0), 0);
  const remainingCount = Math.max(0, count - viewedCount);

  const current = slides[activeIndex] || slides[0];
  const currentAlreadyViewed = current ? viewedIds.has(current.id) : false;

  const triggerBlockedHint = useCallback(() => {
    setBlockedHint(true);
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setBlockedHint(false), 2800);
  }, []);

  const persistSlideViewed = useCallback(
    (ann: SchoolAnnouncement) => {
      if (recordedIdsRef.current.has(ann.id)) return;
      recordedIdsRef.current.add(ann.id);
      markAnnouncementsSeen(userKey, [ann.id]);
      recordAnnouncementViewHistory(userKey, [{ id: ann.id, title: ann.title }], 'slide');
    },
    [userKey]
  );

  const handleClosePresentation = useCallback(() => {
    if (!allViewed) {
      triggerBlockedHint();
      return;
    }
    const ids = slides.map((s) => s.id);
    markAnnouncementsSeen(userKey, ids);
    markSessionAnnouncementsSeen(userKey, ids);
    slides.forEach((s) => persistSlideViewed(s));
    onConfirmClose();
  }, [allViewed, triggerBlockedHint, slides, userKey, persistSlideViewed, onConfirmClose]);

  const goToSlide = useCallback(
    (nextIndex: number, dir?: 'next' | 'prev') => {
      if (count <= 1) return;
      const wrapped = ((nextIndex % count) + count) % count;
      setDirection(dir || (wrapped >= activeIndex ? 'next' : 'prev'));
      setActiveIndex(wrapped);
      setElapsedMs(0);
    },
    [count, activeIndex]
  );

  // Cronômetro exato de 5 segundos por slide + avanço automático
  useEffect(() => {
    if (!isOpen || !current || allViewed) return;

    const timer = window.setInterval(() => {
      setElapsedMs((prev) => {
        const next = prev + TICK_INTERVAL_MS;
        if (next >= SLIDE_DISPLAY_DURATION_MS) {
          // Marca o slide atual como efetivamente visualizado (5s completos)
          setViewedIds((prevSet) => {
            const updated = new Set(prevSet);
            const justCompleted = !updated.has(current.id);
            updated.add(current.id);

            if (justCompleted) {
              persistSlideViewed(current);
            }

            // Encontra o próximo slide ainda não visualizado; avança suavemente em ciclo
            const nextUnviewedExists = slides.some((s) => !updated.has(s.id));
            if (nextUnviewedExists && count > 1) {
              window.setTimeout(() => {
                setDirection('next');
                setActiveIndex((idx) => (idx + 1) % count);
                setElapsedMs(0);
              }, 0);
            }
            return updated;
          });
          return SLIDE_DISPLAY_DURATION_MS;
        }
        return next;
      });
    }, TICK_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [isOpen, current, allViewed, count, slides, persistSlideViewed]);

  // Teclado: setas navegam; Esc só fecha após todos os slides serem concluídos
  useEffect(() => {
    if (!isOpen || count === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (allViewed) {
          handleClosePresentation();
        } else {
          triggerBlockedHint();
        }
      } else if (e.key === 'ArrowRight' && count > 1) {
        goToSlide(activeIndex + 1, 'next');
      } else if (e.key === 'ArrowLeft' && count > 1) {
        goToSlide(activeIndex - 1, 'prev');
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    };
  }, [isOpen, count, allViewed, activeIndex, goToSlide, handleClosePresentation, triggerBlockedHint]);

  if (!isOpen || !current || count === 0) return null;

  const template: AnnouncementSlideTemplate = resolveAnnouncementSlideTemplate(current, activeIndex);
  const meta = getAnnouncementCategoryMeta(current.category);
  const safeCtaUrl = getSafeExternalUrl(current.ctaUrl);
  const isImportant = String(current.priority || '').toLowerCase() === 'importante';
  const currentProgressPct = currentAlreadyViewed
    ? 100
    : Math.min(100, (elapsedMs / SLIDE_DISPLAY_DURATION_MS) * 100);
  const secondsLeft = currentAlreadyViewed
    ? 0
    : Math.max(1, Math.ceil((SLIDE_DISPLAY_DURATION_MS - elapsedMs) / 1000));

  const CategoryIcon =
    current.category === 'propaganda'
      ? Megaphone
      : current.category === 'evento'
        ? Calendar
        : Bell;

  const firstName = userName ? userName.split(' ')[0] : '';
  const highlightLines = extractHighlightLines(current.content);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || count <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) > 45) {
      if (delta < 0) goToSlide(activeIndex + 1, 'next');
      else goToSlide(activeIndex - 1, 'prev');
    }
  };

  const animClass =
    direction === 'next'
      ? 'animate-in fade-in slide-in-from-right-4 duration-300'
      : 'animate-in fade-in slide-in-from-left-4 duration-300';

  const renderSlideBody = () => {
    // 1. SLIDE CLÁSSICO COM IMAGEM
    if (template === 'classico') {
      return (
        <div key={current.id} className={`flex flex-col ${animClass}`}>
          {current.imageUrl ? (
            <div className="relative bg-slate-900 h-52 sm:h-64 overflow-hidden">
              <img
                src={current.imageUrl}
                alt={current.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/25 to-transparent" />
              <div className="absolute bottom-4 left-5 right-5 text-white">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    <CategoryIcon className="w-3 h-3" />
                    {meta.label}
                  </span>
                  {isImportant && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                      <AlertTriangle className="w-3 h-3" />
                      Urgente
                    </span>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-black leading-tight drop-shadow-sm">
                  {current.title}
                </h2>
              </div>
            </div>
          ) : (
            <div className="relative bg-gradient-to-br from-slate-900 via-blue-950 to-blue-800 px-6 py-8 sm:py-10 text-white overflow-hidden">
              <div className="absolute -right-8 -top-8 w-40 h-40 rounded-full bg-blue-500/20 blur-2xl pointer-events-none" />
              <div className="relative flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
                  <CategoryIcon className="w-8 h-8 text-blue-200" />
                </div>
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-blue-500/30 border border-blue-300/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-100">
                      {meta.label}
                    </span>
                    <span className="text-[11px] text-blue-200/80 font-mono tabular-nums">
                      {formatShortBrDate(current.date)}
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black leading-tight">
                    {current.title}
                  </h2>
                </div>
              </div>
            </div>
          )}

          <div className="p-5 sm:p-6 bg-white space-y-4">
            <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed whitespace-pre-line">
              {current.content}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-700">{current.author}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-blue-600" />
                  {getAnnouncementTargetLabel(current.target, current.targets)}
                </span>
              </div>
              {safeCtaUrl && (
                <a
                  href={safeCtaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold transition shadow-xs"
                >
                  <span>{current.ctaLabel?.trim() || 'Saiba mais'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      );
    }

    // 2. SLIDE COM DESTAQUES E ÍCONES
    if (template === 'destaques') {
      const highlightIcons = [Sparkles, Calendar, CheckCircle2];
      return (
        <div key={current.id} className={`flex flex-col ${animClass}`}>
          <div className="bg-gradient-to-r from-slate-900 to-blue-900 px-6 py-6 text-white">
            <div className="flex flex-wrap items-center gap-2 mb-2.5">
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                <Sparkles className="w-3 h-3" />
                Destaques • {meta.label}
              </span>
              {current.eventDate && (
                <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-0.5 text-[10px] font-bold font-mono tabular-nums text-white">
                  <Calendar className="w-3 h-3 text-emerald-300" />
                  {formatShortBrDate(current.eventDate)}
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-black leading-tight">{current.title}</h2>
          </div>

          <div className="p-5 sm:p-6 bg-white space-y-4">
            <div className="grid grid-cols-1 gap-2.5">
              {highlightLines.map((line, idx) => {
                const Icon = highlightIcons[idx % highlightIcons.length];
                return (
                  <div
                    key={idx}
                    className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80"
                  >
                    <span className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Icon className="w-4 h-4" />
                    </span>
                    <p className="text-sm text-slate-700 leading-relaxed pt-1">{line}</p>
                  </div>
                );
              })}
            </div>

            {current.imageUrl && (
              <div className="rounded-2xl overflow-hidden border border-slate-200 max-h-40 bg-slate-900">
                <img
                  src={current.imageUrl}
                  alt={current.title}
                  className="w-full h-40 object-cover"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
              <span>
                Por <strong className="text-slate-700">{current.author}</strong> •{' '}
                {getAnnouncementTargetLabel(current.target, current.targets)}
              </span>
              {safeCtaUrl && (
                <a
                  href={safeCtaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold transition"
                >
                  <span>{current.ctaLabel?.trim() || 'Ver programação'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      );
    }

    // 3. SLIDE DE ALERTA URGENTE
    if (template === 'alerta') {
      return (
        <div key={current.id} className={`flex flex-col ${animClass}`}>
          <div className="bg-gradient-to-r from-red-700 via-rose-600 to-red-800 px-6 py-6 text-white">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-7 h-7 text-amber-200" />
              </div>
              <div className="min-w-0 space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-white text-red-700 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                  Atenção • Aviso Importante
                </span>
                <h2 className="text-xl sm:text-2xl font-black leading-tight">{current.title}</h2>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 bg-white space-y-4">
            {current.imageUrl && (
              <div className="rounded-2xl overflow-hidden border border-red-200 bg-slate-950 max-h-48">
                <img
                  src={current.imageUrl}
                  alt={current.title}
                  className="w-full max-h-48 object-contain"
                />
              </div>
            )}

            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 sm:p-5">
              <p className="text-sm sm:text-[15px] text-red-950 leading-relaxed whitespace-pre-line font-medium">
                {current.content}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono tabular-nums">{formatShortBrDate(current.date)}</span>
                <span>•</span>
                <span className="font-semibold text-slate-700">{current.author}</span>
                <span>•</span>
                <span>{getAnnouncementTargetLabel(current.target, current.targets)}</span>
              </div>
              {safeCtaUrl && (
                <a
                  href={safeCtaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white px-4 py-2 text-xs font-bold transition"
                >
                  <span>{current.ctaLabel?.trim() || 'Verificar agora'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      );
    }

    // 4. SLIDE INFORMATIVO
    if (template === 'informativo') {
      return (
        <div key={current.id} className={`flex flex-col bg-white ${animClass}`}>
          <div className="p-6 sm:p-7 border-l-[6px] border-l-blue-600 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    <Info className="w-3 h-3" />
                    Informativo • {meta.label}
                  </span>
                  {current.expiresAt && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 font-mono tabular-nums">
                      Válido até {formatShortBrDate(current.expiresAt)}
                    </span>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight">
                  {current.title}
                </h2>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-slate-900 text-blue-300 flex items-center justify-center shrink-0">
                <Info className="w-6 h-6" />
              </div>
            </div>

            {current.imageUrl && (
              <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 max-h-44">
                <img
                  src={current.imageUrl}
                  alt={current.title}
                  className="w-full max-h-44 object-cover"
                />
              </div>
            )}

            <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed whitespace-pre-line">
              {current.content}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
                <p className="text-[10px] font-bold uppercase text-slate-400">Publicado em</p>
                <p className="text-xs font-bold text-slate-800 font-mono tabular-nums mt-0.5">
                  {formatShortBrDate(current.date)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
                <p className="text-[10px] font-bold uppercase text-slate-400">Responsável</p>
                <p className="text-xs font-bold text-slate-800 truncate mt-0.5">{current.author}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
                <p className="text-[10px] font-bold uppercase text-slate-400">Público</p>
                <p className="text-xs font-bold text-slate-800 truncate mt-0.5">
                  {getAnnouncementTargetLabel(current.target, current.targets)}
                </p>
              </div>
            </div>

            {safeCtaUrl && (
              <div>
                <a
                  href={safeCtaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold transition"
                >
                  <span>{current.ctaLabel?.trim() || 'Consultar detalhes'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        </div>
      );
    }

    // 5. SLIDE COM CHAMADA PARA AÇÃO (CTA)
    return (
      <div
        key={current.id}
        className={`flex flex-col bg-gradient-to-br from-slate-900 via-blue-950 to-blue-700 text-white ${animClass}`}
      >
        <div className="p-6 sm:p-8 flex flex-col items-center text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shadow-lg">
            {current.category === 'propaganda' ? (
              <Megaphone className="w-8 h-8 text-blue-200" />
            ) : (
              <Sparkles className="w-8 h-8 text-blue-200" />
            )}
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/25 border border-blue-300/30 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-100">
            {meta.label} • Oportunidade
          </span>

          <h2 className="text-2xl sm:text-3xl font-black leading-tight max-w-xl">
            {current.title}
          </h2>

          <p className="text-sm sm:text-[15px] text-blue-100/90 leading-relaxed max-w-lg whitespace-pre-line">
            {current.content}
          </p>

          {current.imageUrl && (
            <div className="w-full max-w-md rounded-2xl overflow-hidden border border-white/15 bg-slate-950/60 max-h-40">
              <img
                src={current.imageUrl}
                alt={current.title}
                className="w-full max-h-40 object-cover"
              />
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            {safeCtaUrl && (
              <a
                href={safeCtaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-blue-50 text-slate-900 px-6 py-3 text-sm font-black shadow-lg transition"
              >
                <span>{current.ctaLabel?.trim() || 'Acessar agora'}</span>
                <ArrowRight className="w-4 h-4 text-blue-600" />
              </a>
            )}
          </div>

          <p className="text-[11px] text-blue-200/75 pt-1">
            {current.author} • {formatShortBrDate(current.date)} •{' '}
            {getAnnouncementTargetLabel(current.target, current.targets)}
          </p>
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Apresentação de Avisos GUIE"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-3 sm:p-5 animate-in fade-in duration-200"
      onClick={() => {
        if (allViewed) handleClosePresentation();
        else triggerBlockedHint();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] rounded-3xl bg-white shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Barra superior GUIE — botão X só aparece após concluir TODOS os slides */}
        <div className="px-4 sm:px-5 py-3 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-xs font-black shrink-0">
              G
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate leading-tight">
                {firstName ? `Comunicados para ${firstName}` : 'Comunicados do Portal GUIE'}
              </p>
              <p className="text-[10px] text-slate-400 truncate">
                {getSlideTemplateLabel(template)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="inline-flex items-center rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1 text-[11px] font-bold font-mono tabular-nums text-blue-200">
              {activeIndex + 1} de {count}
            </span>

            {/* REGRA OBRIGATÓRIA: botão X só renderiza após visualizar TODOS os slides por 5s */}
            {allViewed ? (
              <button
                type="button"
                onClick={handleClosePresentation}
                aria-label="Fechar apresentação de avisos"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-emerald-600 text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <span
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-[10px] font-semibold font-mono tabular-nums text-slate-300"
                title="Aguarde a exibição de todos os avisos para fechar"
              >
                <Clock className="w-3 h-3 text-blue-400" />
                {currentAlreadyViewed ? 'Visto' : `${secondsLeft}s`}
              </span>
            )}
          </div>
        </div>

        {/* Conteúdo do Slide */}
        <div className="relative overflow-y-auto flex-1 bg-white">
          {renderSlideBody()}

          {/* Setas laterais flutuantes em telas maiores */}
          {count > 1 && (
            <>
              <button
                type="button"
                onClick={() => goToSlide(activeIndex - 1, 'prev')}
                aria-label="Slide anterior"
                className="hidden sm:flex absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-900/65 hover:bg-slate-900 text-white items-center justify-center shadow-lg transition cursor-pointer backdrop-blur-xs"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => goToSlide(activeIndex + 1, 'next')}
                aria-label="Próximo slide"
                className="hidden sm:flex absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-900/65 hover:bg-slate-900 text-white items-center justify-center shadow-lg transition cursor-pointer backdrop-blur-xs"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {/* Barras de Progresso + Controles */}
        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 space-y-2.5 shrink-0">
          {/* Segmentos de progresso (5s por slide) */}
          <div className="flex items-center gap-1.5">
            {slides.map((s, idx) => {
              const isViewed = viewedIds.has(s.id);
              const isActive = idx === activeIndex;
              const widthPct = isViewed ? 100 : isActive ? currentProgressPct : 0;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goToSlide(idx)}
                  aria-label={`Ir para aviso ${idx + 1}: ${s.title}`}
                  className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden cursor-pointer group"
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-75 ease-linear ${
                      isViewed ? 'bg-emerald-500' : 'bg-blue-600'
                    }`}
                    style={{ width: `${widthPct}%` }}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              {count > 1 && (
                <div className="flex items-center gap-1 sm:hidden shrink-0">
                  <button
                    type="button"
                    onClick={() => goToSlide(activeIndex - 1, 'prev')}
                    aria-label="Slide anterior"
                    className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => goToSlide(activeIndex + 1, 'next')}
                    aria-label="Próximo slide"
                    className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {allViewed ? (
                <p className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Todos os avisos foram apresentados.</span>
                </p>
              ) : (
                <p
                  className={`text-[11px] font-semibold transition ${
                    blockedHint ? 'text-red-700' : 'text-slate-600'
                  }`}
                >
                  {blockedHint
                    ? `Aguarde a exibição dos ${remainingCount} aviso(s) restante(s) para fechar.`
                    : `${viewedCount} de ${count} concluído(s) • cada aviso fica ${
                        SLIDE_DISPLAY_DURATION_MS / 1000
                      }s na tela.`}
                </p>
              )}
            </div>

            {allViewed && (
              <button
                type="button"
                onClick={handleClosePresentation}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 text-xs font-black shadow-sm transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Fechar apresentação</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
