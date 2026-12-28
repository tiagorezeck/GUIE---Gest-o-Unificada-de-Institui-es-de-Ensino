import React, { useEffect, useState } from 'react';
import {
  Download,
  HardDrive,
  MonitorSmartphone,
  Share,
  ShieldCheck,
  WifiOff,
  X,
  CheckCircle2,
  FolderCheck,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import {
  pickLocalDesktopFolder,
  useOfflineStorageStatus,
} from '../../services/offlineStorage';
import { SchoolInfo } from '../../types';
import { PortalAppsInstallerSection } from './PortalAppsInstallerSection';

const INSTALL_POPUP_SEEN_KEY = 'learnup_install_popup_seen_v1';

interface FirstOpenInstallModalProps {
  schoolInfo: SchoolInfo;
  forceOpen?: boolean;
  onCloseManual?: () => void;
}

export const FirstOpenInstallModal: React.FC<FirstOpenInstallModalProps> = ({
  schoolInfo,
  forceOpen = false,
  onCloseManual,
}) => {
  const { canInstallNative, canShowIosHint, isInstalled, install } = usePWAInstall();
  const offlineStatus = useOfflineStorageStatus();

  const [isOpen, setIsOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(INSTALL_POPUP_SEEN_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [dontShowAgain, setDontShowAgain] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [folderMsg, setFolderMsg] = useState<string | null>(null);

  useEffect(() => {
    if (forceOpen) {
      setIsOpen(true);
    }
  }, [forceOpen]);

  useEffect(() => {
    if (isInstalled && !forceOpen) {
      setIsOpen(false);
    }
  }, [isInstalled, forceOpen]);

  const handleClose = () => {
    if (dontShowAgain) {
      try {
        localStorage.setItem(INSTALL_POPUP_SEEN_KEY, '1');
      } catch {
        // ignore storage error
      }
    }
    setIsOpen(false);
    onCloseManual?.();
  };

  const handleNativeInstall = async () => {
    setInstalling(true);
    try {
      const outcome = await install();
      if (outcome === 'accepted') {
        try {
          localStorage.setItem(INSTALL_POPUP_SEEN_KEY, '1');
        } catch {
          // ignore
        }
        setIsOpen(false);
        onCloseManual?.();
      }
    } finally {
      setInstalling(false);
    }
  };

  const handlePickFolder = async () => {
    const res = await pickLocalDesktopFolder();
    if (res.success) {
      setFolderMsg(`Pasta "${res.folderName}" vinculada para gravação offline!`);
    } else if (res.error) {
      setFolderMsg(res.error);
    }
  };

  if (!isOpen || (isInstalled && !forceOpen)) {
    return null;
  }

  const isIos =
    typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-modal-title"
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden text-slate-800 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-start justify-between gap-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src="/pwa-192x192.png"
                alt={schoolInfo.name || 'GUIE'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 object-contain"
              />
            </div>
            <div className="min-w-0">
              <h2 id="install-modal-title" className="text-base sm:text-lg font-bold text-white leading-tight">
                Instalar Aplicativos — {schoolInfo.name || 'Sistema Escolar'}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Instale o sistema completo ou portais separados no celular/PC com banco único sincronizado.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar janela de instalação"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto subtle-scrollbar flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-slate-900">
                <MonitorSmartphone className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>App Nativo</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Ícone direto na Área de Trabalho ou tela inicial do celular.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-slate-900">
                <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Modo Offline</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Salva dados e fotos localmente e sincroniza ao voltar a rede.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Banco Único</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Espelhamento completo em Script, Planilha Sheets e Drive.
              </p>
            </div>
          </div>

          <PortalAppsInstallerSection schoolInfo={schoolInfo} />

          {/* Platform-specific Install Guidance */}
          {canInstallNative ? (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-emerald-950">
                <p className="font-bold">Pronto para instalar neste dispositivo</p>
                <p className="text-emerald-800 mt-0.5">
                  Clique no botão ao lado para instalar o app selecionado agora mesmo.
                </p>
              </div>
              <button
                type="button"
                disabled={installing}
                onClick={handleNativeInstall}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>{installing ? 'Instalando...' : 'Instalar Agora'}</span>
              </button>
            </div>
          ) : canShowIosHint || isIos ? (
            <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 space-y-1.5">
              <p className="font-bold flex items-center gap-1.5">
                <Share className="w-4 h-4 text-indigo-600" />
                <span>Como instalar no iPhone ou iPad (Safari):</span>
              </p>
              <ol className="list-decimal pl-5 space-y-1 text-indigo-900">
                <li>
                  Toque no botão <strong>Compartilhar</strong> na barra inferior do Safari.
                </li>
                <li>
                  Role a lista e escolha <strong>Adicionar à Tela de Início</strong>.
                </li>
              </ol>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
              <p className="font-bold text-slate-900">Como instalar no Chrome, Edge ou Android:</p>
              <p className="leading-relaxed">
                Selecione o portal desejado acima, clique em <strong>Abrir Link do App</strong> e toque no ícone de <strong>Instalar</strong> na barra de endereço (ou <strong>⋮ &gt; Instalar aplicativo</strong>).
              </p>
            </div>
          )}

          {/* Optional PC Folder Binding */}
          {offlineStatus.supportsDesktopPicker && (
            <div className="p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2.5">
                <HardDrive className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">
                    {offlineStatus.desktopFolderName
                      ? `Pasta offline vinculada: ${offlineStatus.desktopFolderName}`
                      : 'Gravação em pasta local no computador (C:\\)'}
                  </p>
                  <p className="text-slate-500">
                    {folderMsg ||
                      'Opcional: escolha uma pasta no disco para manter cópia física de imagens e dados offline.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handlePickFolder}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <FolderCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>{offlineStatus.desktopFolderName ? 'Trocar Pasta' : 'Escolher Pasta'}</span>
              </button>
            </div>
          )}

          {isInstalled && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Este dispositivo já está executando o aplicativo instalado!</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>Não exibir este popup automaticamente ao abrir</span>
          </label>

          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition"
          >
            Continuar para o Sistema
          </button>
        </div>
      </div>
    </div>
  );
};
