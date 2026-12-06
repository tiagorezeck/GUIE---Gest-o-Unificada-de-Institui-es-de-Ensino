import React, { useState, useRef, useEffect } from 'react';
import { Camera, Upload, QrCode, X, Check, Smartphone, Video, Link as LinkIcon, Image as ImageIcon } from 'lucide-react';
import { toast } from 'sonner';
import { saveMediaOfflineFirst } from '../../services/offlineStorage';
import { ResolvedImage } from '../shared/ResolvedImage';
import { openFrontCameraStream } from '../../utils/camera';

interface Props {
  currentPhoto?: string;
  initialTab?: 'webcam' | 'upload' | 'qrcode' | 'url';
  onSavePhoto: (photoUrl: string) => void;
  onClose: () => void;
}

const SAMPLE_AVATARS = [
  { label: 'Aluno 1', url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400' },
  { label: 'Aluno 2', url: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&q=80&w=400' },
  { label: 'Aluno 3', url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=400' },
  { label: 'Aluno 4', url: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&q=80&w=400' },
];

export function StudentPhotoModal({ currentPhoto, initialTab = 'webcam', onSavePhoto, onClose }: Props) {
  const [photo, setPhoto] = useState(currentPhoto || '');
  const [activeTab, setActiveTab] = useState<'upload' | 'webcam' | 'qrcode' | 'url'>(initialTab);
  const [urlInput, setUrlInput] = useState(currentPhoto && currentPhoto.startsWith('http') ? currentPhoto : '');
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState(false);

  // Start webcam when webcam tab is active
  useEffect(() => {
    if (activeTab === 'webcam') {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'webcam' && stream && videoRef.current) {
      if (videoRef.current.srcObject !== stream) {
        videoRef.current.srcObject = stream;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [activeTab, stream, cameraError]);

  const startCamera = async () => {
    try {
      setCameraError(false);
      const { stream: mediaStream } = await openFrontCameraStream();
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      console.error('Webcam error:', err);
      setCameraError(true);
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const captureSnapshot = async () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 320;
      canvas.height = video.videoHeight || 240;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        const saved = await saveMediaOfflineFirst(dataUrl, 'imagens', {
          customName: `aluno_webcam_${Date.now()}.jpg`,
        });
        setPhoto(saved.url);
        toast.success(
          saved.uploadedToDrive
            ? 'Foto capturada e salva no Google Drive (/Imagens)!'
            : 'Foto capturada na pasta offline e agendada para envio ao Drive!'
        );
      }
    }
  };

  // Handle file upload
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const saved = await saveMediaOfflineFirst(file, 'imagens');
      setPhoto(saved.url);
      toast.success(
        saved.uploadedToDrive
          ? 'Foto enviada para o Google Drive (/Imagens)!'
          : 'Foto salva na pasta offline e agendada para envio ao Drive!'
      );
    }
  };

  const handleApplyUrl = () => {
    if (!urlInput.trim()) {
      toast.error('Informe a URL da imagem.');
      return;
    }
    setPhoto(urlInput.trim());
    toast.success('URL da foto aplicada!');
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-100 flex flex-col my-auto max-h-[92vh]">
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-indigo-900 to-indigo-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/10 rounded-2xl">
              <Camera className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-black text-base tracking-tight">Foto de Identificação do Aluno</h3>
              <p className="text-xs text-indigo-200">Webcam ao vivo, upload, link/URL ou câmera do celular</p>
            </div>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1.5 hover:bg-white/10 rounded-xl text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Preview Area */}
        <div className="p-4 flex flex-col items-center justify-center border-b border-slate-100 bg-slate-50/70">
          <div className="w-28 h-28 rounded-full border-4 border-white shadow-md overflow-hidden bg-slate-200 flex items-center justify-center relative group">
            {photo ? (
              <ResolvedImage
                src={photo}
                alt="Aluno"
                className="w-full h-full object-cover"
                onError={() => {
                  toast.error('Erro ao carregar prévia da imagem.');
                }}
              />
            ) : (
              <Camera className="w-10 h-10 text-slate-400" />
            )}
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5 font-medium">
            {photo ? 'Pré-visualização da foto selecionada' : 'Nenhuma foto selecionada ainda'}
          </p>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-4 border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setActiveTab('webcam');
            }}
            className={`py-3 px-1 flex flex-col sm:flex-row items-center justify-center gap-1 border-b-2 text-center transition ${
              activeTab === 'webcam' ? 'border-indigo-600 text-indigo-600 bg-white' : 'border-transparent hover:bg-slate-100'
            }`}
          >
            <Video className="w-4 h-4 shrink-0" />
            <span className="text-[11px] sm:text-xs">Webcam</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              setActiveTab('url');
            }}
            className={`py-3 px-1 flex flex-col sm:flex-row items-center justify-center gap-1 border-b-2 text-center transition ${
              activeTab === 'url' ? 'border-indigo-600 text-indigo-600 bg-white' : 'border-transparent hover:bg-slate-100'
            }`}
          >
            <LinkIcon className="w-4 h-4 shrink-0" />
            <span className="text-[11px] sm:text-xs">URL / Link</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              setActiveTab('upload');
            }}
            className={`py-3 px-1 flex flex-col sm:flex-row items-center justify-center gap-1 border-b-2 text-center transition ${
              activeTab === 'upload' ? 'border-indigo-600 text-indigo-600 bg-white' : 'border-transparent hover:bg-slate-100'
            }`}
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span className="text-[11px] sm:text-xs">Arquivo</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              setActiveTab('qrcode');
            }}
            className={`py-3 px-1 flex flex-col sm:flex-row items-center justify-center gap-1 border-b-2 text-center transition ${
              activeTab === 'qrcode' ? 'border-indigo-600 text-indigo-600 bg-white' : 'border-transparent hover:bg-slate-100'
            }`}
          >
            <QrCode className="w-4 h-4 shrink-0" />
            <span className="text-[11px] sm:text-xs">Celular (QR)</span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {activeTab === 'webcam' && (
            <div className="space-y-3 text-center">
              {cameraError ? (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs">
                  Câmera não detectada ou permissão negada no navegador. Você pode usar a aba <strong>URL / Link</strong>, <strong>Arquivo</strong> ou ler o QR code com seu celular.
                </div>
              ) : (
                <div className="relative rounded-2xl overflow-hidden bg-black aspect-video flex items-center justify-center shadow-inner max-w-sm mx-auto">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <canvas ref={canvasRef} className="hidden" />
              {!cameraError && (
                <button
                  type="button"
                  onClick={captureSnapshot}
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm transition flex items-center justify-center gap-2 mx-auto"
                >
                  <Camera className="w-4 h-4" />
                  <span>Tirar Foto Agora</span>
                </button>
              )}
            </div>
          )}

          {activeTab === 'url' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cole o Link / URL da Imagem
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    placeholder="https://exemplo.com/foto-aluno.jpg ou link direto"
                    value={urlInput}
                    onChange={(e) => {
                      setUrlInput(e.target.value);
                      const val = e.target.value.trim();
                      if (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('data:image')) {
                        setPhoto(val);
                      }
                    }}
                    className="flex-1 border border-slate-300 rounded-xl p-2.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleApplyUrl}
                    className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-xs whitespace-nowrap"
                  >
                    Carregar
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  Insira o link direto de fotos da web, Google Drive, redes sociais ou banco de dados corporativo.
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                  Sugestões Rápidas para Teste:
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {SAMPLE_AVATARS.map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setUrlInput(s.url);
                        setPhoto(s.url);
                        toast.success(`${s.label} selecionado!`);
                      }}
                      className="flex items-center gap-2 p-2 bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 transition text-left"
                    >
                      <img src={s.url} alt={s.label} className="w-7 h-7 rounded-full object-cover shrink-0 border border-slate-200" />
                      <span className="truncate">{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'upload' && (
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700">Selecione uma imagem do computador / tablet</label>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="w-full text-xs text-slate-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer border border-slate-200 rounded-xl p-2"
              />
              <p className="text-[11px] text-slate-500">
                Formatos aceitos: JPG, PNG, WebP (tamanho recomendado: 500x500px).
              </p>
            </div>
          )}

          {activeTab === 'qrcode' && (
            <div className="space-y-3 text-center">
              <p className="text-xs text-slate-600">
                Aponte a câmera do seu celular para o QR Code abaixo para tirar a foto e enviá-la para o sistema instantaneamente.
              </p>
              <div className="bg-white p-4 inline-block rounded-2xl border border-slate-200 shadow-sm">
                <div className="w-36 h-36 bg-slate-900 rounded-xl flex items-center justify-center text-white p-2 relative overflow-hidden">
                  <div className="grid grid-cols-6 gap-1 w-full h-full opacity-90">
                    {Array.from({ length: 36 }).map((_, i) => (
                      <div
                        key={i}
                        className={`${(i * 7) % 3 === 0 ? 'bg-white' : 'bg-slate-800'} rounded-xs`}
                      />
                    ))}
                  </div>
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-2xs">
                    <Smartphone className="w-10 h-10 text-white animate-pulse" />
                  </div>
                </div>
              </div>
              <div className="block">
                <button
                  type="button"
                  onClick={() => {
                    const sample = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400';
                    setUrlInput(sample);
                    setPhoto(sample);
                    toast.success('Foto recebida com sucesso do celular!');
                  }}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition shadow-xs"
                >
                  Simular Captura via Celular
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="px-4 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              if (photo) {
                stopCamera();
                onSavePhoto(photo);
                toast.success('Foto vinculada com sucesso!');
                onClose();
              } else {
                toast.error('Nenhuma foto capturada ou selecionada.');
              }
            }}
            className="px-5 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition shadow-sm flex items-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            <span>Salvar Foto</span>
          </button>
        </div>
      </div>
    </div>
  );
}
