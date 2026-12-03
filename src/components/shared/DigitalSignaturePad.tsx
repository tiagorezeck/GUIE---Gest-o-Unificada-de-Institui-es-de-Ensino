import React, { useRef, useState, useEffect, useCallback } from 'react';
import { RotateCcw, Check, PenTool } from 'lucide-react';

interface Props {
  signeeName: string;
  onConfirm: (signatureDataUrl: string) => void;
  onCancel?: () => void;
  initialDataUrl?: string;
  confirmLabel?: string;
  title?: string;
  compact?: boolean;
  onChange?: (signatureDataUrl: string | null) => void;
}

export const DigitalSignaturePad: React.FC<Props> = ({
  signeeName,
  onConfirm,
  onCancel,
  initialDataUrl,
  confirmLabel = 'Confirmar Assinatura Digital',
  title = 'Painel de Assinatura Manuscrita',
  compact = false,
  onChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasDrawn, setHasDrawn] = useState(Boolean(initialDataUrl));

  const initCanvas = useCallback(
    (loadInitial: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const cssWidth = canvas.clientWidth || 560;
      const cssHeight = canvas.clientHeight || (compact ? 144 : 180);

      canvas.width = Math.round(cssWidth * dpr);
      canvas.height = Math.round(cssHeight * dpr);

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (loadInitial && initialDataUrl) {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, cssWidth, cssHeight);
          setHasDrawn(true);
        };
        img.src = initialDataUrl;
      }
    },
    [compact, initialDataUrl]
  );

  useEffect(() => {
    initCanvas(true);
  }, [initCanvas]);

  const getCoordinates = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoordinates(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y + 0.01);
    ctx.stroke();
    drawingRef.current = true;
    setHasDrawn(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (onChange && canvasRef.current) {
      onChange(canvasRef.current.toDataURL('image/png'));
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    setHasDrawn(false);
    if (onChange) onChange(null);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) return;
    const dataUrl = canvas.toDataURL('image/png');
    onConfirm(dataUrl);
  };

  return (
    <div className={`bg-slate-50 border border-slate-300 rounded-2xl ${compact ? 'p-3.5 space-y-3' : 'p-5 space-y-4'} shadow-xs`}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div className="flex items-center space-x-2">
          <PenTool className="w-4 h-4 text-indigo-600 shrink-0" />
          <span className="font-bold text-xs text-slate-800">{title}</span>
        </div>
        <span className="text-[11px] text-slate-500 font-medium">
          Signatário: <strong className="text-slate-800">{signeeName || 'A definir'}</strong>
        </span>
      </div>

      <div className="relative bg-white rounded-xl border border-dashed border-slate-300 overflow-hidden shadow-inner flex flex-col items-center justify-center">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full ${compact ? 'h-36' : 'h-44 sm:h-48'} cursor-crosshair touch-none select-none`}
          style={{ touchAction: 'none' }}
        />

        <div className="pointer-events-none absolute bottom-4 left-6 right-6 border-b border-slate-200 flex justify-between text-[10px] text-slate-400 pb-1">
          <span>✕ Assine aqui com o dedo, caneta digital ou mouse</span>
          <span className="font-mono">Traço Digital PNG</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
        <button
          type="button"
          onClick={handleClear}
          className="px-3.5 py-2 min-h-[40px] bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg font-semibold flex items-center space-x-1.5 transition whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Limpar / Refazer</span>
        </button>

        <div className="flex items-center space-x-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 min-h-[40px] border border-slate-300 hover:bg-slate-100 rounded-xl font-medium text-slate-600 whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>
          )}
          <button
            type="button"
            disabled={!hasDrawn}
            onClick={handleSave}
            className={`px-5 py-2 min-h-[40px] rounded-xl font-bold flex items-center space-x-1.5 shadow-xs transition whitespace-nowrap shrink-0 ${
              hasDrawn
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-slate-300 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
