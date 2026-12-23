import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Printer,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import { toast } from 'sonner';
import { PontoModuleSettings, SchoolInfo } from '../../types';
import {
  buildGeneralQrPayload,
  getGeneralUnitQrConfig,
  validateGeneralQrInput,
} from '../../utils/pontoEngine';
import { generateQrCodeDataUrl } from '../../utils/qrCode';
import { ClassroomQrScannerModal } from './ClassroomQrScannerModal';

interface PontoGeralQrPanelProps {
  schoolInfo: SchoolInfo;
  settings: PontoModuleSettings;
  isManager: boolean;
  scannedQrInput: string;
  onChangeQrInput: (value: string) => void;
  onGenerateGeneralQrToken: (
    unitName?: string,
    opts?: { rotateVersion?: boolean; enabled?: boolean }
  ) => void;
  hasOpenShift: boolean;
  mode?: 'all' | 'scanner' | 'plaques';
  onRequestContingency?: (reasonHint?: string) => void;
}

export const PontoGeralQrPanel: React.FC<PontoGeralQrPanelProps> = ({
  schoolInfo,
  settings,
  isManager,
  scannedQrInput,
  onChangeQrInput,
  onGenerateGeneralQrToken,
  hasOpenShift,
  mode = 'all',
  onRequestContingency,
}) => {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});

  const unitConfigs = useMemo(() => {
    const units =
      settings.units && settings.units.length > 0 ? settings.units : ['Unidade Principal'];
    return units.map((unitName) =>
      getGeneralUnitQrConfig({
        settings,
        schoolName: schoolInfo.name,
        unitName,
      })
    );
  }, [settings, schoolInfo.name]);

  useEffect(() => {
    let active = true;
    const generateAll = async () => {
      const next: Record<string, string> = {};
      for (const cfg of unitConfigs) {
        try {
          const payload = buildGeneralQrPayload({
            settings,
            schoolName: schoolInfo.name,
            unitName: cfg.unitName,
            token: cfg.token,
            version: cfg.version,
          });
          next[cfg.unitKey] = await generateQrCodeDataUrl(payload, { width: 240, margin: 2 });
        } catch {
          // ignore QR image generation failure
        }
      }
      if (active) setQrImages(next);
    };
    void generateAll();
    return () => {
      active = false;
    };
  }, [unitConfigs, settings, schoolInfo.name]);

  const qrValidation = useMemo(() => {
    if (!scannedQrInput.trim()) return null;
    return validateGeneralQrInput({
      qrInput: scannedQrInput,
      settings,
      schoolName: schoolInfo.name,
      availableUnits: settings.units,
    });
  }, [scannedQrInput, settings, schoolInfo.name]);

  const requireQr = settings.requireQrForGeneral !== false;

  const printUnitPlaque = (unitName: string, unitKey: string, payload: string, version: number) => {
    const imgUrl = qrImages[unitKey];
    if (!imgUrl) return;
    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Placa QR Ponto Geral - ${unitName}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; background:#fff; }
  .card { border:3px solid #0f172a; border-radius:24px; padding:32px; text-align:center; width:360px; background:#fff; }
  h1 { font-size:24px; margin:0 0 6px; color:#0f172a; }
  p { font-size:13px; color:#475569; margin:4px 0; }
  img { width:240px; height:240px; margin:16px auto; display:block; }
  .code { font-family:monospace; font-size:10px; background:#f1f5f9; padding:8px; border-radius:8px; word-break:break-all; color:#334155; margin-top:12px; }
  .tag { display:inline-block; background:#059669; color:#fff; font-weight:700; font-size:11px; padding:4px 12px; border-radius:999px; margin-bottom:10px; letter-spacing:0.04em; }
  .meta { font-size:11px; color:#64748b; margin-top:8px; }
</style>
</head>
<body>
  <div class="card">
    <div class="tag">PONTO GERAL • ${schoolInfo.name || 'GUIE'}</div>
    <h1>${unitName}</h1>
    <p>Placa Oficial de Registro de Jornada (v${version})</p>
    <img src="${imgUrl}" alt="QR Ponto Geral ${unitName}" />
    <p><strong>Escaneie dentro do app GUIE autenticado</strong> para registrar sua entrada ou saída.</p>
    <div class="code">${payload}</div>
    <p class="meta">Não compartilhe foto desta placa fora da unidade.</p>
  </div>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => iframe.remove(), 1500);
      }, 250);
    } else {
      iframe.remove();
      toast.error('Não foi possível preparar a impressão neste navegador.');
    }
  };

  const downloadUnitQrPng = (unitName: string, unitKey: string) => {
    const imgUrl = qrImages[unitKey];
    if (!imgUrl) return;
    const link = document.createElement('a');
    link.href = imgUrl;
    link.download = `qr-ponto-geral-${unitKey}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast.success(`Imagem QR de "${unitName}" baixada.`);
  };

  return (
    <div className="space-y-4">
      {/* Scanner & Validação do QR Code do Ponto Geral */}
      {mode !== 'plaques' && !hasOpenShift && (
        <div
          className={`rounded-2xl border p-4 space-y-3 transition ${
            qrValidation?.valid
              ? 'border-emerald-300 bg-emerald-50/70'
              : requireQr
                ? 'border-indigo-200 bg-indigo-50/40'
                : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5">
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  qrValidation?.valid
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-900 text-emerald-400'
                }`}
              >
                <QrCode className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="text-sm font-black text-slate-900">
                    Validação por QR Code da Unidade
                  </h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      requireQr
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {requireQr ? 'Padrão Obrigatório' : 'Opcional'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Assim como no Ponto Pedagógico, leia o QR Code oficial exibido na entrada/recepção da unidade para liberar a abertura do turno.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition whitespace-nowrap shadow-xs"
              >
                <QrCode className="h-4 w-4" />
                {qrValidation?.valid ? 'Ler Outro QR' : 'Escanear QR da Unidade'}
              </button>
              {onRequestContingency && (
                <button
                  type="button"
                  onClick={() => onRequestContingency()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 transition whitespace-nowrap"
                  title="Use quando o QR Code, câmera ou internet falhar"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Contingência Manual
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={scannedQrInput}
              onChange={(e) => onChangeQrInput(e.target.value)}
              placeholder="Ou digite/cole o código da placa (ex: GUIE_PONTO_QR:v1:unidade-principal:...)"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-800 focus:border-emerald-500 focus:outline-none"
            />
            {scannedQrInput && (
              <button
                type="button"
                onClick={() => onChangeQrInput('')}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 transition whitespace-nowrap"
              >
                Limpar
              </button>
            )}
          </div>

          {qrValidation && (
            <div
              className={`rounded-xl border px-3 py-2.5 flex items-start gap-2 text-xs ${
                qrValidation.valid
                  ? 'border-emerald-300 bg-white text-emerald-900'
                  : 'border-rose-300 bg-rose-50 text-rose-900'
              }`}
            >
              {qrValidation.valid ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-bold">
                  {qrValidation.valid
                    ? `QR Code Validado — ${qrValidation.unit?.unitName} (v${qrValidation.unit?.version})`
                    : 'QR Code Inválido ou Não Autorizado'}
                </p>
                <p className="text-[11px] opacity-90">
                  {qrValidation.valid
                    ? 'Agora selecione sua função abaixo e clique em "Iniciar Ponto nesta Função".'
                    : qrValidation.reason}
                </p>
                {!qrValidation.valid && onRequestContingency && (
                  <button
                    type="button"
                    onClick={() =>
                      onRequestContingency(
                        qrValidation.reason || 'Erro técnico na validação do QR Code'
                      )
                    }
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-400 transition"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Registrar manualmente (contingência com auditoria)
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Placas QR Code Oficiais das Unidades (Visão Gestor) */}
      {mode !== 'scanner' && isManager && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Placa Oficial QR Code — Ponto Geral ({unitConfigs.length})
              </h3>
              <p className="text-xs text-slate-500">
                Imprima e fixe na recepção ou entrada da unidade. Reemita o token sempre que precisar invalidar uma placa antiga.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {unitConfigs.map((cfg) => {
              const payload = buildGeneralQrPayload({
                settings,
                schoolName: schoolInfo.name,
                unitName: cfg.unitName,
                token: cfg.token,
                version: cfg.version,
              });
              return (
                <div
                  key={cfg.unitKey}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5 truncate">
                        <Building2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span className="truncate">{cfg.unitName}</span>
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Ponto Geral • Versão v{cfg.version}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onGenerateGeneralQrToken(cfg.unitName, { enabled: !cfg.enabled });
                        toast.success(
                          `QR Code de "${cfg.unitName}" ${!cfg.enabled ? 'ativado' : 'desativado'}.`
                        );
                      }}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition shrink-0 ${
                        cfg.enabled
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                      }`}
                    >
                      {cfg.enabled ? 'Ativo' : 'Desativado'}
                    </button>
                  </div>

                  {qrImages[cfg.unitKey] && (
                    <div className="flex justify-center rounded-xl bg-white p-3 border border-slate-200">
                      <img
                        src={qrImages[cfg.unitKey]}
                        alt={`QR Ponto Geral ${cfg.unitName}`}
                        className="h-36 w-36 object-contain"
                      />
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5">
                    <code className="flex-1 text-[10px] font-mono text-slate-600 break-all">
                      {payload}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(payload).catch(() => {});
                        toast.success('Código QR copiado.');
                      }}
                      className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
                      title="Copiar código QR"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => printUnitPlaque(cfg.unitName, cfg.unitKey, payload, cfg.version)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-[11px] font-bold text-white hover:bg-slate-800"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Imprimir
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadUnitQrPng(cfg.unitName, cfg.unitKey)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      title="Baixar PNG do QR Code"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onGenerateGeneralQrToken(cfg.unitName, { rotateVersion: true });
                        toast.success(`Novo token QR gerado para "${cfg.unitName}".`);
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      title="Rotacionar token QR (invalida placas antigas)"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Girar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {mode !== 'plaques' && (
        <ClassroomQrScannerModal
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          title="Ler QR Code do Ponto Geral"
          subtitle="Aponte a câmera autenticada do GUIE para a placa oficial na entrada/recepção da unidade."
          manualLabel="Código ou payload QR da unidade (fallback sem câmera)"
          manualPlaceholder="Ex: GUIE_PONTO_QR:v1:unidade-principal:... ou token curto"
          onDetected={(val) => {
            onChangeQrInput(val);
            setScannerOpen(false);
            const check = validateGeneralQrInput({
              qrInput: val,
              settings,
              schoolName: schoolInfo.name,
              availableUnits: settings.units,
            });
            if (check.valid) {
              toast.success(`QR Code validado: ${check.unit?.unitName}.`);
            } else {
              toast.error(check.reason || 'QR Code inválido para o Ponto Geral.');
            }
          }}
        />
      )}
    </div>
  );
};
