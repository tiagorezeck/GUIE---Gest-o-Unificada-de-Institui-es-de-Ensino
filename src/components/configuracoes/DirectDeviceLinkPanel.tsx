import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  MessageSquare,
  QrCode,
  Smartphone,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { getEffectiveDriveUrl, getRuntimeServerConfig } from '../../services/driveDatabase';

interface DirectDeviceLinkPanelProps {
  schoolName: string;
  appsScriptUrl: string;
  spreadsheetUrl?: string;
  driveRootUrl?: string;
  onNotify: (text: string, type?: 'success' | 'info' | 'error') => void;
  onOpenInstallPopup?: () => void;
}

export const DirectDeviceLinkPanel: React.FC<DirectDeviceLinkPanelProps> = ({
  schoolName,
  appsScriptUrl,
  spreadsheetUrl,
  driveRootUrl,
  onNotify,
  onOpenInstallPopup,
}) => {
  const runtimeInfo = getRuntimeServerConfig();
  const effectiveUrl = (appsScriptUrl || getEffectiveDriveUrl() || '').trim();

  const [targetDestination, setTargetDestination] = useState<
    | 'app'
    | 'ponto'
    | 'aluno'
    | 'familia'
    | 'professor'
    | 'comercial'
    | 'marketing'
    | 'financeiro'
    | 'cadastro'
    | 'dados'
  >('app');
  const [embedGasInLink, setEmbedGasInLink] = useState<boolean>(
    () => runtimeInfo.source === 'none' || (Boolean(effectiveUrl) && effectiveUrl !== runtimeInfo.webappUrl)
  );
  useEffect(() => {
    if (effectiveUrl && effectiveUrl !== runtimeInfo.webappUrl) {
      setEmbedGasInLink(true);
    }
  }, [effectiveUrl, runtimeInfo.webappUrl]);
  const [showQr, setShowQr] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const PUBLIC_ORIGIN_KEY = 'guie_custom_public_origin_v1';
  const [customOriginInput, setCustomOriginInput] = useState<string>(() => {
    try {
      return localStorage.getItem(PUBLIC_ORIGIN_KEY) || '';
    } catch {
      return '';
    }
  });

  const isPreviewHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.includes('run.app') ||
      window.location.hostname.includes('aistudio'));

  const resolvedOrigin = useMemo(() => {
    const trimmed = customOriginInput.trim();
    if (trimmed) {
      try {
        const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
        const parsed = new URL(candidate);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return parsed.origin;
        }
      } catch {
        // Fallback to window origin while user is typing
      }
    }
    return typeof window !== 'undefined' ? window.location.origin : '';
  }, [customOriginInput]);

  useEffect(() => {
    try {
      const clean = customOriginInput.trim();
      if (clean) {
        localStorage.setItem(PUBLIC_ORIGIN_KEY, clean);
      } else {
        localStorage.removeItem(PUBLIC_ORIGIN_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [customOriginInput]);

  const directUrl = useMemo(() => {
    if (typeof window === 'undefined' || !resolvedOrigin) return '/';
    const base = new URL(resolvedOrigin);
    if (targetDestination === 'dados') {
      base.pathname = '/configuracoes';
      base.searchParams.set('aba', 'dados');
    } else if (targetDestination === 'cadastro') {
      base.pathname = '/cadastro';
    } else if (targetDestination === 'ponto') {
      base.pathname = '/ponto';
      base.searchParams.set('app', 'ponto');
    } else if (targetDestination === 'aluno') {
      base.pathname = '/aluno';
      base.searchParams.set('app', 'aluno');
    } else if (targetDestination === 'familia') {
      base.pathname = '/familia';
      base.searchParams.set('app', 'familia');
    } else if (targetDestination === 'professor') {
      base.pathname = '/professores';
      base.searchParams.set('app', 'professor');
    } else if (targetDestination === 'comercial') {
      base.pathname = '/comercial';
      base.searchParams.set('app', 'comercial');
    } else if (targetDestination === 'marketing') {
      base.pathname = '/marketing';
      base.searchParams.set('app', 'marketing');
    } else if (targetDestination === 'financeiro') {
      base.pathname = '/adm';
      base.searchParams.set('app', 'financeiro');
    } else {
      base.pathname = '/';
    }

    if (embedGasInLink && effectiveUrl) {
      base.searchParams.set('gas', effectiveUrl);
    }
    return base.toString();
  }, [resolvedOrigin, targetDestination, embedGasInLink, effectiveUrl]);

  useEffect(() => {
    let mounted = true;
    if (!showQr || !directUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(directUrl, {
      width: 200,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((dataUrl) => {
        if (mounted) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (mounted) setQrDataUrl('');
      });
    return () => {
      mounted = false;
    };
  }, [directUrl, showQr]);

  const copyValue = async (text: string, key: string, successText: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2200);
      onNotify(successText, 'success');
    } catch {
      onNotify('Selecione e copie o link manualmente no campo exibido.', 'info');
    }
  };

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `Acesse o sistema da ${schoolName} diretamente neste dispositivo:\n${directUrl}`
  )}`;

  const vercelEnvSnippet = [
    `GAS_WEBAPP_URL="${effectiveUrl || 'https://script.google.com/macros/s/SEU_ID/exec'}"`,
    `DRIVE_API_SECRET="SUA_CHAVE_SECRETA_DO_APPS_SCRIPT"`,
  ].join('\n');

  return (
    <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h3 className="font-bold text-base text-slate-900 tracking-tight">
              Link Direto para Abrir em Outros Dispositivos &amp; Celular
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Abra o sistema no celular, tablet ou outro computador já apontando para o mesmo Script, Planilha Sheets e Google Drive.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenInstallPopup && (
            <button
              type="button"
              onClick={onOpenInstallPopup}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition"
            >
              Popup de Instalação PWA
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowQr((v) => !v)}
            className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>{showQr ? 'Ocultar QR Code' : 'Mostrar QR Code'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className={`${showQr ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-4`}>
          {/* Destination selector */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-bold text-slate-500 uppercase tracking-wider text-[11px] mr-1 w-full sm:w-auto">
              App / Portal de Destino:
            </span>
            {(
              [
                { id: 'app', label: 'Sistema Completo' },
                { id: 'ponto', label: 'App Ponto Time' },
                { id: 'aluno', label: 'Portal Aluno' },
                { id: 'familia', label: 'Portal Responsável' },
                { id: 'professor', label: 'Portal Professor' },
                { id: 'comercial', label: 'Portal Comercial' },
                { id: 'marketing', label: 'Portal MKT' },
                { id: 'financeiro', label: 'Portal Financeiro' },
                { id: 'cadastro', label: '1º Acesso' },
                { id: 'dados', label: 'Aba Dados' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTargetDestination(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg font-semibold transition whitespace-nowrap text-[11px] ${
                  targetDestination === opt.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Optional Public Vercel Domain Override (crucial when generating links inside AI Studio) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Domínio Público do Sistema (ex: sua URL da Vercel)
              </label>
              {customOriginInput && (
                <button
                  type="button"
                  onClick={() => setCustomOriginInput('')}
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Usar domínio atual
                </button>
              )}
            </div>
            <input
              type="text"
              value={customOriginInput}
              onChange={(e) => setCustomOriginInput(e.target.value)}
              placeholder={
                typeof window !== 'undefined'
                  ? `Padrão atual: ${window.location.origin} (ou cole https://seu-app.vercel.app)`
                  : 'https://seu-app.vercel.app'
              }
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
            />
            {isPreviewHost && !customOriginInput.trim() && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Você está no ambiente de visualização do AI Studio. Para abrir o Link Direto em outro navegador ou celular, informe acima o endereço publicado na Vercel (ex.: <code className="font-mono">https://seu-app.vercel.app</code>).
                </span>
              </div>
            )}
          </div>

          {/* Direct Link Box */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
              Link Direto Multi-Dispositivo
            </label>
            <div className="flex flex-col sm:flex-row flex-wrap gap-2">
              <div className="relative flex-1 min-w-52">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  readOnly
                  value={directUrl}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  copyValue(
                    directUrl,
                    'direct',
                    'Link direto copiado! Abra no celular ou outro computador.'
                  )
                }
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition"
              >
                {copiedKey === 'direct' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedKey === 'direct' ? 'Copiado!' : 'Copiar Link'}</span>
              </button>

              <a
                href={directUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir em Nova Aba</span>
              </a>

              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Enviar WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Toggle & Security Notice */}
          <div className="flex flex-col gap-2 text-xs text-slate-600">
            {effectiveUrl ? (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={embedGasInLink}
                  onChange={(e) => setEmbedGasInLink(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>
                  Incorporar URL pública <code className="font-mono">/exec</code> do Google Apps Script no link para auto-conectar novos aparelhos instantaneamente
                </span>
              </label>
            ) : (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Cole e teste a URL <code className="font-mono">/exec</code> acima para que o link direto já sincronize automaticamente com seu Google Sheets &amp; Drive em outros aparelhos.
                </span>
              </div>
            )}

            <p className="text-[11px] text-slate-500">
              Por segurança, o <code className="font-mono">API_SECRET</code> nunca é colocado na URL. Para autenticação automática em qualquer navegador sem precisar do parâmetro <code className="font-mono">?gas=</code>, configure as variáveis abaixo na Vercel:
            </p>
          </div>

          {/* Quick External Cloud Links + Vercel Env Helper */}
          <div className="pt-2 flex flex-wrap items-center gap-2 text-xs">
            {spreadsheetUrl && (
              <a
                href={spreadsheetUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
                <span>Link Google Sheets</span>
              </a>
            )}
            {driveRootUrl && (
              <a
                href={driveRootUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 text-indigo-600" />
                <span>Link Pasta Google Drive</span>
              </a>
            )}
            <button
              type="button"
              onClick={() =>
                copyValue(
                  vercelEnvSnippet,
                  'env',
                  'Variáveis GAS_WEBAPP_URL e DRIVE_API_SECRET copiadas para colar na Vercel!'
                )
              }
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {copiedKey === 'env' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Terminal className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>Copiar Env para Vercel</span>
            </button>
          </div>
        </div>

        {/* QR Code Column */}
        {showQr && (
          <div className="lg:col-span-4 p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col items-center text-center space-y-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Escaneie no Celular
            </span>
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR Code do Link Direto para Outros Dispositivos"
                className="w-40 h-40 rounded-lg border border-slate-200 bg-white p-1.5"
              />
            ) : (
              <div className="w-40 h-40 rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center text-xs text-slate-400">
                Gerando QR...
              </div>
            )}
            <p className="text-[11px] text-slate-500 leading-relaxed max-w-52">
              Aponte a câmera do celular para abrir o aplicativo e instalar direto na tela inicial.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
