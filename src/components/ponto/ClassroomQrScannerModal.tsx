import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, QrCode, RefreshCw, ShieldCheck, X, Keyboard, AlertTriangle } from 'lucide-react';

interface ClassroomQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDetected: (qrPayload: string) => void;
  title?: string;
  subtitle?: string;
  manualLabel?: string;
  manualPlaceholder?: string;
}

export const ClassroomQrScannerModal: React.FC<ClassroomQrScannerModalProps> = ({
  isOpen,
  onClose,
  onDetected,
  title = 'Ler QR Code da Sala de Aula',
  subtitle = 'Aponte a câmera autenticada do GUIE para a placa de QR Code instalada na sala.',
  manualLabel = 'Código ou payload QR da sala (fallback sem câmera)',
  manualPlaceholder = 'Ex: GUIE_ROOM_QR:v1:room-1:... ou token curto',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async (facing: 'environment' | 'user') => {
    stopCamera();
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Câmera não disponível neste navegador/contexto. Use a digitação do código da sala abaixo.'
      );
      return;
    }

    try {
      let stream: MediaStream | null = null;
      const attempts: MediaStreamConstraints[] = [
        { video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
        { video: { facingMode: facing }, audio: false },
        { video: true, audio: false },
      ];
      let lastErr: any = null;
      for (const c of attempts) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(c);
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!stream) {
        throw lastErr || new Error('Não foi possível acessar a câmera.');
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      const BarcodeDetectorCtor = (window as any).BarcodeDetector;
      const detector = BarcodeDetectorCtor ? new BarcodeDetectorCtor({ formats: ['qr_code'] }) : null;

      const scanFrame = async () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !streamRef.current) return;

        if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
          if (detector) {
            try {
              const codes = await detector.detect(video);
              if (Array.isArray(codes) && codes.length > 0 && codes[0]?.rawValue) {
                const value = String(codes[0].rawValue).trim();
                stopCamera();
                onDetected(value);
                return;
              }
            } catch {
              // fallback to jsQR below
            }
          }

          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (decoded?.data) {
              const value = String(decoded.data).trim();
              stopCamera();
              onDetected(value);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err: any) {
      setCameraError(
        err?.message ||
          'Permissão de câmera negada ou câmera indisponível. Digite ou cole o código da sala abaixo.'
      );
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    void startCamera(cameraFacing);
    return () => {
      stopCamera();
    };
  }, [isOpen, cameraFacing]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-slate-900 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold">{title}</h3>
              <p className="text-[11px] text-slate-300">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="rounded-xl p-2 text-slate-300 hover:bg-white/10 hover:text-white transition"
            aria-label="Fechar leitor"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 aspect-video flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-cover ${cameraActive ? 'opacity-100' : 'opacity-20'}`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {cameraActive && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-44 w-44 rounded-2xl border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]" />
              </div>
            )}

            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-white">
                {cameraError ? (
                  <>
                    <AlertTriangle className="h-8 w-8 text-amber-400 mb-2" />
                    <p className="text-xs text-slate-200 max-w-xs">{cameraError}</p>
                  </>
                ) : (
                  <>
                    <Camera className="h-8 w-8 text-emerald-400 animate-pulse mb-2" />
                    <p className="text-xs text-slate-200">Iniciando leitura segura dentro do GUIE...</p>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
              Leitura autenticada na sessão atual
            </span>
            <button
              type="button"
              onClick={() => setCameraFacing((prev) => (prev === 'environment' ? 'user' : 'environment'))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Alternar câmera
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualCode.trim()) return;
              stopCamera();
              onDetected(manualCode.trim());
            }}
            className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2"
          >
            <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-600">
              <Keyboard className="h-3.5 w-3.5" />
              {manualLabel}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={manualPlaceholder}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-800 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Validar
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
