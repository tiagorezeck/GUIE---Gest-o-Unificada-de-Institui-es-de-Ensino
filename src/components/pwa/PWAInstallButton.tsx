import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onOpenGuide?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ onOpenGuide }) => {
  const { canInstallNative, canShowIosHint, isInstalled, install } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled) return null;
  if (!canInstallNative && !canShowIosHint && !onOpenGuide) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          if (canInstallNative) {
            install().catch(() => {});
          } else if (onOpenGuide) {
            onOpenGuide();
          } else {
            setShowIosGuide((prev) => !prev);
          }
        }}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs font-semibold transition whitespace-nowrap shrink-0"
        title="Instalar Sistema Escolar como aplicativo offline"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Instalar App</span>
      </button>

      {showIosGuide && (
        <div className="absolute right-0 mt-2 w-72 bg-white text-slate-800 rounded-xl shadow-2xl border border-slate-200 p-4 z-50 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900">Instalar no iPhone / iPad</span>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-slate-600 leading-relaxed">
            Para usar offline na tela inicial do iOS, toque em{' '}
            <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
              <Share className="w-3.5 h-3.5" /> Compartilhar
            </span>{' '}
            e selecione <strong>&quot;Adicionar à Tela de Início&quot;</strong>.
          </p>
        </div>
      )}
    </div>
  );
};
