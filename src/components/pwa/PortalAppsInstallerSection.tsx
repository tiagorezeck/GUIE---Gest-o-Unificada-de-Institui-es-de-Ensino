import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  DollarSign,
  Download,
  ExternalLink,
  GraduationCap,
  Megaphone,
  School,
  Share,
  Smartphone,
  TrendingUp,
  UserCheck,
  BookOpen,
} from 'lucide-react';
import {
  PORTAL_APPS,
  PortalAppKey,
  applyDynamicPortalManifest,
  buildPortalInstallUrl,
  getPortalAppMeta,
  resolvePortalAppFromLocation,
} from '../../utils/portalApps';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { SchoolInfo } from '../../types';

const PORTAL_ICONS: Record<PortalAppKey, React.ComponentType<{ className?: string }>> = {
  ponto: Clock,
  aluno: GraduationCap,
  familia: UserCheck,
  professor: BookOpen,
  comercial: TrendingUp,
  marketing: Megaphone,
  financeiro: DollarSign,
  sistema: School,
};

interface PortalAppsInstallerSectionProps {
  schoolInfo: SchoolInfo;
  selectedApp?: PortalAppKey;
  onSelectApp?: (key: PortalAppKey) => void;
  compact?: boolean;
}

export const PortalAppsInstallerSection: React.FC<PortalAppsInstallerSectionProps> = ({
  schoolInfo,
  selectedApp: controlledApp,
  onSelectApp,
  compact = false,
}) => {
  const [internalApp, setInternalApp] = useState<PortalAppKey>(() =>
    controlledApp || resolvePortalAppFromLocation()
  );
  const selectedApp = controlledApp || internalApp;

  const { canInstallNative, canShowIosHint, isInstalled, install } = usePWAInstall();
  const [installing, setInstalling] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const meta = getPortalAppMeta(selectedApp);
  const portalUrl = buildPortalInstallUrl(selectedApp, { includeGas: true });

  useEffect(() => {
    applyDynamicPortalManifest(selectedApp, schoolInfo.name);
  }, [selectedApp, schoolInfo.name]);

  const handleChooseApp = (key: PortalAppKey) => {
    setInternalApp(key);
    onSelectApp?.(key);
    applyDynamicPortalManifest(key, schoolInfo.name);
    setStatusNote(
      `Manifesto alternado para "${getPortalAppMeta(key).title}". Todos os portais compartilham o mesmo banco de dados.`
    );
  };

  const handleNativeInstall = async () => {
    setInstalling(true);
    try {
      applyDynamicPortalManifest(selectedApp, schoolInfo.name);
      const outcome = await install();
      if (outcome === 'accepted') {
        setStatusNote(`Aplicativo "${meta.shortName}" instalado com sucesso!`);
      } else if (outcome === 'unavailable') {
        setStatusNote(
          'Use "Abrir Link do App" para instalar pelo ícone da barra do navegador ou "Adicionar à Tela de Início".'
        );
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleCopy = async (url: string, key: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore clipboard fallback
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-indigo-600" />
            <span>Apps Individuais por Portal (Mesmo Banco de Dados)</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Instale cada portal separado no celular ou notebook — todos sincronizam na mesma base local e Google Drive/Sheets.
          </p>
        </div>
      </div>

      {/* Portal Grid Selector */}
      <div
        className={`grid gap-2 ${
          compact
            ? 'grid-cols-2 sm:grid-cols-4'
            : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        {PORTAL_APPS.map((app) => {
          const Icon = PORTAL_ICONS[app.key];
          const active = selectedApp === app.key;
          return (
            <button
              key={app.key}
              type="button"
              onClick={() => handleChooseApp(app.key)}
              className={`p-2.5 rounded-xl border text-left transition flex flex-col gap-1.5 ${
                active
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    active ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>
                {app.key === 'ponto' && (
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                      active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    GPS
                  </span>
                )}
              </div>
              <span className="text-[11px] font-bold leading-tight truncate">
                {app.shortName}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Portal Action Bar */}
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">{meta.title}</p>
            <p className="text-[11px] text-slate-500 leading-snug">{meta.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {canInstallNative && (
              <button
                type="button"
                disabled={installing}
                onClick={handleNativeInstall}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{installing ? 'Instalando...' : `Instalar ${meta.shortName}`}</span>
              </button>
            )}

            <a
              href={portalUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir Link do App</span>
            </a>

            <button
              type="button"
              onClick={() => handleCopy(portalUrl, selectedApp)}
              className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition"
            >
              {copiedKey === selectedApp ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedKey === selectedApp ? 'Copiado' : 'Copiar Link'}</span>
            </button>
          </div>
        </div>

        {canShowIosHint && !isInstalled && (
          <p className="text-[11px] text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
            <Share className="w-3.5 h-3.5 shrink-0" />
            <span>
              No iPhone/iPad: toque em <strong>Compartilhar</strong> &gt;{' '}
              <strong>Adicionar à Tela de Início</strong> após abrir o link do portal.
            </span>
          </p>
        )}

        {statusNote && (
          <p className="text-[11px] text-slate-600 leading-relaxed">{statusNote}</p>
        )}
      </div>
    </div>
  );
};
