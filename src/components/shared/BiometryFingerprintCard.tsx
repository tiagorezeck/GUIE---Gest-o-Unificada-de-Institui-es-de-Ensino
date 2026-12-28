import React, { useRef, useState } from 'react';
import { Fingerprint, Upload, Usb, Trash2, ShieldCheck, Loader2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { FingerprintBiometryCard } from '../../types';
import {
  buildFingerprintBiometryCard,
  captureFromLocalBiometryReader,
  MANDATORY_BIOMETRY_LGPD_TEXT,
  normalizeFingerprintImageFile,
} from '../../services/biometryBridge';

interface Props {
  card?: FingerprintBiometryCard;
  signerName?: string;
  readerBridgeUrl?: string;
  editable?: boolean;
  capturedBy?: string;
  onSaveCard?: (card: FingerprintBiometryCard | undefined) => void;
}

const FINGER_OPTIONS: FingerprintBiometryCard['fingerLabel'][] = [
  'Polegar Direito',
  'Indicador Direito',
  'Polegar Esquerdo',
  'Indicador Esquerdo',
  'Outro',
];

export const BiometryFingerprintCard: React.FC<Props> = ({
  card,
  signerName = 'Contratante',
  readerBridgeUrl,
  editable = false,
  capturedBy,
  onSaveCard,
}) => {
  const [fingerLabel, setFingerLabel] = useState<FingerprintBiometryCard['fingerLabel']>(
    card?.fingerLabel || 'Polegar Direito'
  );
  const [lgpdAccepted, setLgpdAccepted] = useState(Boolean(card?.lgpdConsentAccepted));
  const [capturing, setCapturing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCaptureFromReader = async () => {
    setErrorMsg(null);
    if (!lgpdAccepted) {
      setErrorMsg('Confirme o consentimento LGPD antes de capturar a impressão digital.');
      return;
    }
    setCapturing(true);
    const res = await captureFromLocalBiometryReader(readerBridgeUrl);
    setCapturing(false);
    if (!res.ok || !res.imageDataUrl) {
      setErrorMsg(res.error || 'Nenhum leitor biométrico conectado.');
      toast.error(res.error || 'Nenhum leitor biométrico conectado.');
      return;
    }
    const nextCard = await buildFingerprintBiometryCard({
      fingerLabel,
      imageDataUrl: res.imageDataUrl,
      captureSource: 'leitor_usb',
      readerModel: res.readerModel,
      capturedBy,
    });
    onSaveCard?.(nextCard);
    toast.success(`Digital (${fingerLabel}) capturada no leitor biométrico!`);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    if (!lgpdAccepted) {
      setErrorMsg('Confirme o consentimento LGPD antes de importar a imagem da digital.');
      return;
    }
    setCapturing(true);
    try {
      const normalizedPng = await normalizeFingerprintImageFile(file);
      const nextCard = await buildFingerprintBiometryCard({
        fingerLabel,
        imageDataUrl: normalizedPng,
        captureSource: 'upload_manual',
        capturedBy,
      });
      onSaveCard?.(nextCard);
      toast.success(`Imagem da digital (${fingerLabel}) anexada ao card!`);
    } catch (err: any) {
      const msg = err?.message || 'Erro ao importar imagem da digital.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setCapturing(false);
    }
  };

  const handleRemove = () => {
    onSaveCard?.(undefined);
    setErrorMsg(null);
    toast.success('Card de biometria removido do contrato.');
  };

  const hasImage = Boolean(card?.imageDataUrl || card?.imageDriveUrl);
  const sourceLabel =
    card?.captureSource === 'leitor_usb'
      ? `Leitor USB${card.readerModel ? ` (${card.readerModel})` : ''}`
      : card?.captureSource === 'passkey_dispositivo'
      ? 'Passkey do Dispositivo'
      : 'Imagem Importada';

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0">
            <Fingerprint className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold text-slate-900">
              Card de Biometria — Impressão Digital (Padrão Identidade)
            </h4>
            <p className="text-[11px] text-slate-500">
              Vinculado a {signerName} • Mantém a assinatura por dedo ou caneta digital no contrato
            </p>
          </div>
        </div>
        {card && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
            <ShieldCheck className="w-3 h-3" />
            LGPD Registrado
          </span>
        )}
      </div>

      {/* Layout estilo carteira de identidade */}
      <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-start bg-slate-50 border border-slate-200 rounded-xl p-3">
        <div className="w-28 h-36 mx-auto sm:mx-0 shrink-0 rounded-lg border-2 border-slate-300 bg-white flex flex-col items-center justify-center overflow-hidden p-1">
          {hasImage ? (
            <img
              src={card?.imageDataUrl || card?.imageDriveUrl}
              alt={`Impressão digital - ${card?.fingerLabel}`}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="text-center px-2 space-y-1">
              <Fingerprint className="w-8 h-8 text-slate-300 mx-auto" />
              <span className="block text-[9px] font-bold text-slate-400 uppercase leading-tight">
                Sem digital cadastrada
              </span>
            </div>
          )}
        </div>

        <div className="flex-1 space-y-2 text-[11px] min-w-0">
          {card ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="bg-white border border-slate-200 rounded-lg p-2">
                <span className="block text-[10px] font-semibold text-slate-400 uppercase">Dedo Registrado</span>
                <strong className="text-slate-900">{card.fingerLabel}</strong>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2">
                <span className="block text-[10px] font-semibold text-slate-400 uppercase">Origem da Captura</span>
                <strong className="text-slate-900">{sourceLabel}</strong>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2">
                <span className="block text-[10px] font-semibold text-slate-400 uppercase">Data / Hora</span>
                <strong className="text-slate-900">
                  {new Date(card.capturedAt).toLocaleString('pt-BR')}
                </strong>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2">
                <span className="block text-[10px] font-semibold text-slate-400 uppercase">Hash SHA-256</span>
                <strong className="font-mono text-[10px] text-indigo-700 break-all">
                  {card.templateHashSha256.slice(0, 20)}...
                </strong>
              </div>
            </div>
          ) : (
            <p className="text-slate-600 leading-relaxed">
              Quando a escola possuir leitor biométrico USB (ou importar a imagem oficial do dedo escaneado), a digital aparecerá neste card e será impressa automaticamente no PDF do contrato junto com a assinatura manuscrita.
            </p>
          )}

          {editable && (
            <div className="space-y-2 pt-1">
              <label className="flex items-start gap-2 text-[10px] text-slate-700 bg-white border border-slate-200 rounded-lg p-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lgpdAccepted}
                  onChange={(e) => setLgpdAccepted(e.target.checked)}
                  className="mt-0.5 rounded border-slate-400 text-emerald-600"
                />
                <span className="leading-snug">{MANDATORY_BIOMETRY_LGPD_TEXT}</span>
              </label>

              {errorMsg && (
                <div className="flex items-start gap-1.5 text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={fingerLabel}
                  onChange={(e) =>
                    setFingerLabel(e.target.value as FingerprintBiometryCard['fingerLabel'])
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-800"
                >
                  {FINGER_OPTIONS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={capturing}
                  onClick={handleCaptureFromReader}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition"
                >
                  {capturing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Usb className="w-3.5 h-3.5" />
                  )}
                  <span>Capturar no Leitor</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/bmp"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={capturing}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importar Imagem</span>
                </button>

                {card && (
                  <button
                    type="button"
                    onClick={handleRemove}
                    className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 transition"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remover</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
