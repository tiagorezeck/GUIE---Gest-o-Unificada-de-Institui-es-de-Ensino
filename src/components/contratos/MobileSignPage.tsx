import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  KeyRound,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { DigitalSignaturePad } from '../shared/DigitalSignaturePad';
import {
  generateContractPdf,
  generateGuieSignCertificatePdf,
  MANDATORY_CONSENT_TEXT,
  triggerBlobDownload,
} from '../../utils/guieSignPdf';
import { openFrontCameraStream } from '../../utils/camera';
import { Contract, GuieSignContractRecord, SchoolInfo } from '../../types';

const PHOTO_AUTH_TEXT =
  'Autorizo a captura da minha fotografia atual pela câmera frontal exclusivamente para comprovação de identidade e integridade documental deste contrato.';

interface Props {
  token: string;
}

export const MobileSignPage: React.FC<Props> = ({ token }) => {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [session, setSession] = useState<any>(null);
  const [step, setStep] = useState<'review' | 'selfie' | 'signature' | 'done' | 'cancelled'>('review');

  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentAt, setConsentAt] = useState('');

  // Optional real OTP
  const [otpSentInfo, setOtpSentInfo] = useState<{ destinationMasked: string; sentAt: string } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpValidatedAt, setOtpValidatedAt] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState('');

  // Camera
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [photoAuthAccepted, setPhotoAuthAccepted] = useState(true);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [photoCapturedAt, setPhotoCapturedAt] = useState('');
  const [photoExceptionMode, setPhotoExceptionMode] = useState(false);
  const [photoFailureReason, setPhotoFailureReason] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [completedInfo, setCompletedInfo] = useState<{
    verificationCode: string;
    certificateNumber: string;
    finalPdfHash: string;
    contractBlob?: Blob;
    certBlob?: Blob;
  } | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setVideoReady(false);
  };

  useEffect(() => {
    if (
      cameraActive &&
      streamRef.current &&
      step === 'selfie' &&
      !photoDataUrl &&
      !photoExceptionMode &&
      videoRef.current
    ) {
      const video = videoRef.current;
      if (video.srcObject !== streamRef.current) {
        video.srcObject = streamRef.current;
      }
      video.play().catch(() => {});
    }
  }, [cameraActive, step, photoDataUrl, photoExceptionMode]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/guie-sign?action=get_session&token=${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!active) return;
        if (!data?.ok || !data.session) {
          setErrorMsg(data?.error || 'Link de assinatura inválido ou inexistente.');
        } else {
          setSession(data.session);
          if (data.session.otpValidated) {
            setOtpValidatedAt(new Date().toISOString());
          }
        }
      } catch {
        if (active) setErrorMsg('Não foi possível conectar ao servidor do GUIE SIGN.');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      stopCamera();
    };
  }, [token]);

  const startFrontCamera = async () => {
    setCameraError('');
    setPhotoExceptionMode(false);
    setCameraLoading(true);
    setVideoReady(false);
    try {
      stopCamera();
      const { stream } = await openFrontCameraStream();
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      setCameraError(err?.message || 'Permissão negada ou câmera indisponível.');
      setPhotoExceptionMode(true);
    } finally {
      setCameraLoading(false);
    }
  };

  const captureSelfie = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    if (!video.videoWidth || !video.videoHeight) return;
    const w = Math.min(480, video.videoWidth);
    const ratio = video.videoHeight / video.videoWidth;
    const h = Math.round(w * ratio);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    setPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.78));
    setPhotoCapturedAt(new Date().toISOString());
    stopCamera();
  };

  const handleSendOtp = async () => {
    setOtpError('');
    setOtpBusy(true);
    try {
      const res = await fetch('/api/guie-sign?action=send_otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!data?.ok) {
        setOtpError(data?.error || 'Não foi possível enviar o código.');
      } else {
        setOtpSentInfo({ destinationMasked: data.destinationMasked, sentAt: data.sentAt });
      }
    } catch {
      setOtpError('Erro de comunicação ao solicitar código.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setOtpError('');
    setOtpBusy(true);
    try {
      const res = await fetch('/api/guie-sign?action=verify_otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, code: otpCode.trim() }),
      });
      const data = await res.json();
      if (!data?.ok || !data?.valid) {
        setOtpError(data?.error || 'Código inválido.');
      } else {
        setOtpValidatedAt(data.validatedAt || new Date().toISOString());
      }
    } catch {
      setOtpError('Erro ao validar código.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleCancelOperation = async (reason: string) => {
    stopCamera();
    try {
      await fetch('/api/guie-sign?action=cancel_session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          reason,
          stepReached: `mobile_${step}`,
          hadPhoto: Boolean(photoDataUrl),
          photoCapturedAt,
        }),
      });
    } catch {
      // ignore
    }
    setStep('cancelled');
  };

  const handleConfirmSignature = async (signatureDataUrl: string) => {
    if (!session) return;
    setSubmitting(true);
    try {
      const snap = session.contractSnapshot;
      const schoolInfo: SchoolInfo = {
        name: snap.schoolInfo?.name || 'Instituição',
        razaoSocial: snap.schoolInfo?.razaoSocial || snap.schoolInfo?.name || 'Instituição',
        cnpj: snap.schoolInfo?.cnpj || '',
        phone: snap.schoolInfo?.phone || '',
        email: snap.schoolInfo?.email || '',
        address: snap.schoolInfo?.address || '',
        city: snap.schoolInfo?.city || '',
        state: snap.schoolInfo?.state || '',
        directorName: snap.schoolInfo?.directorName || '',
        pedagogicalCoordinator: '',
        logoUrl: snap.schoolInfo?.logoUrl,
      };

      const vCode = `GUIE-SIGN-${Math.random().toString(16).slice(2, 6).toUpperCase()}-${Math.random()
        .toString(16)
        .slice(2, 6)
        .toUpperCase()}-${Date.now().toString(16).slice(-4).toUpperCase()}`;
      const certNum = `CERT-${new Date().getFullYear()}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
      const nowIso = new Date().toISOString();

      const contractObj: Contract = {
        ...snap,
        status: 'Assinado',
        signatureDataUrl,
        signedAt: nowIso,
        signedByName: snap.signerName || snap.studentName,
      };

      const partialGuieSign: GuieSignContractRecord = {
        operationId: session.operationId,
        verificationCode: vCode,
        certificateNumber: certNum,
        method: 'qrcode',
        version: session.documentVersion || 1,
        consentText: MANDATORY_CONSENT_TEXT,
        consentAccepted: true,
        consentAt: consentAt || nowIso,
        photoDataUrl: photoExceptionMode ? undefined : photoDataUrl,
        photoCapturedAt: photoExceptionMode ? undefined : photoCapturedAt,
        photoAuthorizationText: photoExceptionMode ? undefined : PHOTO_AUTH_TEXT,
        photoFailureReason: photoExceptionMode ? photoFailureReason : undefined,
        signatureCapturedAt: nowIso,
        signerName: snap.signerName || snap.studentName,
        signerCpf: snap.signerCpf || snap.studentCpf,
        signerPhone: snap.signerPhone,
        signerEmail: snap.signerEmail,
        signerIp: session.clientIp || '127.0.0.1',
        signerDevice: typeof navigator !== 'undefined' ? navigator.userAgent : 'Dispositivo Móvel',
        finalPdfHash: '',
        emailLogs: [],
        completedAt: nowIso,
      };

      const contractPdf = await generateContractPdf(contractObj, schoolInfo, {
        clientSignatureOverride: signatureDataUrl,
        schoolSignatureOverride: snap.schoolSignatureDataUrl,
        sellerSignatureOverride: snap.sellerSignatureDataUrl,
        witnessSnapshotsOverride: snap.witnessSnapshots,
        guieSignOverride: partialGuieSign,
      });

      partialGuieSign.finalPdfHash = contractPdf.sha256;
      const verifyUrl = `${window.location.origin}/?verifySign=${encodeURIComponent(vCode)}`;
      const certPdf = await generateGuieSignCertificatePdf(contractObj, schoolInfo, partialGuieSign, verifyUrl);

      const res = await fetch('/api/guie-sign?action=complete_session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          method: 'qrcode',
          verificationCode: vCode,
          certificateNumber: certNum,
          consentAccepted: true,
          consentText: MANDATORY_CONSENT_TEXT,
          consentAt: consentAt || nowIso,
          photoDataUrl: photoExceptionMode ? undefined : photoDataUrl,
          photoCapturedAt: photoExceptionMode ? undefined : photoCapturedAt,
          photoAuthorizationText: photoExceptionMode ? undefined : PHOTO_AUTH_TEXT,
          photoFailureReason: photoExceptionMode ? photoFailureReason : undefined,
          signatureDataUrl,
          signatureCapturedAt: nowIso,
          signerDevice: typeof navigator !== 'undefined' ? navigator.userAgent : 'Celular',
          finalPdfHash: contractPdf.sha256,
        }),
      });
      const data = await res.json();
      if (!data?.ok) {
        setErrorMsg(data?.error || 'Não foi possível concluir a assinatura.');
        return;
      }

      setCompletedInfo({
        verificationCode: vCode,
        certificateNumber: certNum,
        finalPdfHash: contractPdf.sha256,
        contractBlob: contractPdf.blob,
        certBlob: certPdf.blob,
      });
      setStep('done');
    } catch {
      setErrorMsg('Erro ao transmitir assinatura ao sistema.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-slate-700 font-semibold text-sm">
        Carregando operação segura GUIE SIGN...
      </div>
    );
  }

  if (errorMsg || !session || session.status === 'expirado' || session.status === 'concluido' || session.status === 'cancelado') {
    const blockedMsg =
      errorMsg ||
      (session?.status === 'expirado'
        ? 'Este QR Code expirou por segurança. Solicite um novo QR Code no computador.'
        : session?.status === 'concluido'
        ? 'Este QR Code de uso único já foi utilizado para assinar este contrato.'
        : 'Esta operação de assinatura foi cancelada.');

    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-6 border border-slate-200 shadow-lg text-center space-y-4">
          <XCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-lg font-black text-slate-900">Operação Indisponível</h2>
          <p className="text-xs text-slate-600 leading-relaxed">{blockedMsg}</p>
        </div>
      </div>
    );
  }

  const snap = session.contractSnapshot;

  return (
    <div className="min-h-screen bg-slate-100 pb-10">
      <header className="sticky top-0 z-20 bg-slate-900 text-white px-4 py-3.5 shadow-md flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <div className="font-extrabold text-sm truncate">GUIE SIGN • {snap.schoolInfo?.name || 'Instituição'}</div>
            <div className="text-[11px] text-slate-300 font-mono truncate tabular-nums">
              {session.contractNumber} (V{session.documentVersion})
            </div>
          </div>
        </div>
        <span className="px-2 py-1 rounded-lg bg-slate-800 text-[10px] font-mono text-emerald-300 shrink-0">
          Somente Leitura
        </span>
      </header>

      <main className="max-w-xl mx-auto p-4 space-y-4">
        {/* Identificação fixa do contratante */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 text-xs space-y-1">
          <div className="text-[10px] font-bold uppercase text-slate-400">Contratante Identificado</div>
          <div className="font-black text-sm text-slate-900">{snap.signerName || snap.studentName}</div>
          <div className="font-mono text-slate-600 tabular-nums">
            CPF: {snap.signerCpf || snap.studentCpf} • Curso: {snap.courseName}
          </div>
        </div>

        {step === 'cancelled' && (
          <div className="bg-white rounded-2xl p-6 border border-rose-200 text-center space-y-2">
            <XCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <h3 className="font-black text-slate-900">Assinatura Cancelada</h3>
            <p className="text-xs text-slate-600">O processo foi encerrado sem conclusão e registrado no histórico.</p>
          </div>
        )}

        {step === 'review' && (
          <div className="space-y-4">
            <details className="bg-white rounded-2xl border border-slate-200 overflow-hidden" open>
              <summary className="px-4 py-3 font-extrabold text-xs text-slate-800 bg-slate-50 border-b border-slate-200 flex items-center gap-2 cursor-pointer">
                <FileText className="w-4 h-4 text-indigo-600" />
                Visualizar Contrato Integral (Imutável)
              </summary>
              <div className="p-4 max-h-60 overflow-y-auto text-xs text-slate-800 leading-relaxed">
                {snap.renderedText ? (
                  <div dangerouslySetInnerHTML={{ __html: snap.renderedText }} />
                ) : (
                  <p>
                    Contrato {snap.contractNumber} — {snap.courseName} — Valor Total R$ {Number(snap.totalAmount || 0).toFixed(2)}.
                  </p>
                )}
              </div>
            </details>

            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-extrabold uppercase text-amber-900">Declaração Obrigatória de Concordância</div>
              <p className="text-xs text-slate-900 bg-white p-3 rounded-xl border border-amber-200 leading-relaxed">
                &ldquo;{MANDATORY_CONSENT_TEXT}&rdquo;
              </p>
              <label className="flex items-start gap-3 min-h-[44px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-1 w-5 h-5 accent-emerald-600 shrink-0"
                />
                <span className="text-xs font-bold text-slate-900 leading-snug">
                  Concordo livremente com todas as cláusulas e obrigações deste contrato.
                </span>
              </label>
            </div>

            {session.smtpConfigured && snap.signerEmail && (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 text-xs">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-indigo-600" /> Confirmação por Código (Opcional / E-mail)
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={otpBusy || Boolean(otpValidatedAt)}
                    onClick={handleSendOtp}
                    className="min-h-[44px] px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold"
                  >
                    {otpSentInfo ? 'Reenviar Código' : 'Enviar Código p/ E-mail'}
                  </button>
                  {otpValidatedAt && (
                    <span className="text-emerald-700 font-bold self-center">Validado!</span>
                  )}
                </div>
                {otpSentInfo && !otpValidatedAt && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="Código 6 dígitos"
                      className="flex-1 min-h-[44px] px-3 border border-slate-300 rounded-xl font-mono text-sm"
                    />
                    <button
                      type="button"
                      disabled={otpBusy}
                      onClick={handleVerifyOtp}
                      className="min-h-[44px] px-4 bg-emerald-600 text-white rounded-xl font-bold"
                    >
                      Validar
                    </button>
                  </div>
                )}
                {otpError && <p className="text-rose-600 font-semibold">{otpError}</p>}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={!consentAccepted || Boolean(otpSentInfo && !otpValidatedAt)}
                onClick={() => {
                  setConsentAt(new Date().toISOString());
                  setStep('selfie');
                  startFrontCamera();
                }}
                className="w-full min-h-[48px] px-5 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white rounded-2xl text-sm font-extrabold"
              >
                Avançar para Selfie (Câmera Frontal)
              </button>
              <button
                type="button"
                onClick={() => handleCancelOperation('Cancelado pelo contratante durante leitura')}
                className="w-full min-h-[44px] px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-2xl text-xs font-bold"
              >
                Cancelar Assinatura
              </button>
            </div>
          </div>
        )}

        {step === 'selfie' && (
          <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Camera className="w-4 h-4 text-indigo-600" /> Captura da Selfie (Câmera Frontal)
            </h3>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <input
                type="checkbox"
                checked={photoAuthAccepted}
                onChange={(e) => setPhotoAuthAccepted(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-indigo-600 shrink-0"
              />
              <span>{PHOTO_AUTH_TEXT}</span>
            </label>

            {!photoExceptionMode ? (
              <div className="bg-slate-900 rounded-2xl p-3 flex flex-col items-center space-y-3">
                {!photoDataUrl ? (
                  <>
                    <div className="relative w-full">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        onLoadedMetadata={() => {
                          setVideoReady(true);
                          videoRef.current?.play().catch(() => {});
                        }}
                        onCanPlay={() => setVideoReady(true)}
                        className="w-full rounded-xl bg-black aspect-[4/3] object-cover"
                      />
                      {(cameraLoading || (cameraActive && !videoReady)) && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/70 rounded-xl text-white text-xs font-semibold gap-2">
                          <RefreshCw className="w-5 h-5 animate-spin text-indigo-400" />
                          <span>Abrindo câmera...</span>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={!cameraActive || !videoReady || !photoAuthAccepted}
                      onClick={captureSelfie}
                      className="w-full min-h-[48px] bg-emerald-600 disabled:opacity-50 text-white rounded-xl text-sm font-extrabold"
                    >
                      Capturar Fotografia Atual
                    </button>
                  </>
                ) : (
                  <>
                    <img
                      src={photoDataUrl}
                      alt="Selfie capturada"
                      className="w-full rounded-xl aspect-[4/3] object-cover border-2 border-emerald-400"
                    />
                    <div className="flex w-full gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoDataUrl('');
                          setPhotoCapturedAt('');
                          startFrontCamera();
                        }}
                        className="flex-1 min-h-[44px] bg-slate-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1"
                      >
                        <RotateCcw className="w-4 h-4" /> Refazer
                      </button>
                      <button
                        type="button"
                        onClick={() => setStep('signature')}
                        className="flex-1 min-h-[44px] bg-emerald-600 text-white rounded-xl text-xs font-extrabold"
                      >
                        Confirmar Foto
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl space-y-3 text-xs">
                <div className="font-bold text-rose-800 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4" /> Câmera Indisponível ({cameraError})
                </div>
                <input
                  type="text"
                  value={photoFailureReason}
                  onChange={(e) => setPhotoFailureReason(e.target.value)}
                  placeholder="Descreva o motivo técnico (ex: permissão negada no navegador)"
                  className="w-full min-h-[44px] px-3 bg-white border border-rose-300 rounded-xl"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={startFrontCamera}
                    className="flex-1 min-h-[44px] bg-slate-800 text-white rounded-xl font-bold"
                  >
                    Tentar Novamente
                  </button>
                  <button
                    type="button"
                    disabled={photoFailureReason.trim().length < 6}
                    onClick={() => setStep('signature')}
                    className="flex-1 min-h-[44px] bg-amber-600 disabled:opacity-45 text-white rounded-xl font-bold"
                  >
                    Continuar c/ Exceção
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleCancelOperation('Cancelado na etapa de selfie')}
              className="w-full min-h-[44px] border border-slate-300 text-slate-700 rounded-xl text-xs font-bold"
            >
              Cancelar Assinatura
            </button>
          </div>
        )}

        {step === 'signature' && (
          <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900">Assine na tela com o dedo ou caneta digital</h3>
            {submitting ? (
              <div className="py-10 text-center text-xs font-bold text-indigo-700">
                Finalizando e registrando assinatura no computador...
              </div>
            ) : (
              <DigitalSignaturePad
                signeeName={snap.signerName || snap.studentName}
                confirmLabel="Confirmar e Finalizar Assinatura"
                onConfirm={handleConfirmSignature}
                onCancel={() => handleCancelOperation('Cancelado na tela de assinatura')}
              />
            )}
          </div>
        )}

        {step === 'done' && completedInfo && (
          <div className="bg-white rounded-3xl p-6 border border-emerald-200 shadow-md space-y-4 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <h3 className="text-lg font-black text-slate-900">Contrato Assinado com Sucesso!</h3>
            <p className="text-xs text-slate-600">
              A confirmação já foi enviada automaticamente ao computador do atendimento.
            </p>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 font-mono text-xs space-y-1">
              <div className="font-bold text-slate-900">{completedInfo.verificationCode}</div>
              <div className="text-[10px] text-slate-500 break-all">SHA-256: {completedInfo.finalPdfHash}</div>
            </div>
            <div className="flex flex-col gap-2">
              {completedInfo.contractBlob && (
                <button
                  type="button"
                  onClick={() =>
                    triggerBlobDownload(completedInfo.contractBlob!, `Contrato_${session.contractNumber}_Assinado.pdf`)
                  }
                  className="w-full min-h-[44px] bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" /> Baixar Contrato Assinado (PDF)
                </button>
              )}
              {completedInfo.certBlob && (
                <button
                  type="button"
                  onClick={() =>
                    triggerBlobDownload(completedInfo.certBlob!, `Certificado_${completedInfo.verificationCode}.pdf`)
                  }
                  className="w-full min-h-[44px] bg-indigo-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2"
                >
                  <FileCheck2 className="w-4 h-4" /> Baixar Certificado GUIE SIGN (PDF)
                </button>
              )}
              <a
                href={`/?verifySign=${encodeURIComponent(completedInfo.verificationCode)}`}
                className="w-full min-h-[44px] border border-slate-300 text-slate-800 rounded-xl text-xs font-bold flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4 text-emerald-600" /> Verificar Código Publicamente
              </a>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
