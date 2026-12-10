import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  KeyRound,
  Lock,
  Mail,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Smartphone,
  Tablet,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Contract,
  DefaultWitness,
  GuieSignAuditEntry,
  GuieSignContractRecord,
  GuieSignEmailLog,
  SchoolInfo,
  SchoolRepresentative,
  Student,
} from '../../types';
import { DigitalSignaturePad } from '../shared/DigitalSignaturePad';
import {
  generateContractPdf,
  generateGuieSignCertificatePdf,
  MANDATORY_CONSENT_TEXT,
  triggerBlobDownload,
} from '../../utils/guieSignPdf';
import { openFrontCameraStream } from '../../utils/camera';
import { generateQrCodeDataUrl } from '../../utils/qrCode';
import { useResolvedMediaUrl } from '../../services/offlineStorage';
import { resolveContractRenderedText } from '../../services/store';
import { buildAuthHeaders } from '../../services/sessionToken';

const PHOTO_AUTH_TEXT =
  'Autorizo a captura da minha fotografia atual pela câmera frontal exclusivamente para comprovação de identidade e integridade documental deste contrato.';

interface Props {
  contract: Contract;
  student?: Student;
  schoolInfo: SchoolInfo;
  representatives: SchoolRepresentative[];
  defaultWitnesses: DefaultWitness[];
  onUpdateWitnesses?: (
    contractId: string,
    selectedWitnessIds: string[],
    witnessSnapshots: Contract['witnessSnapshots']
  ) => void;
  onCompleted: (
    contractId: string,
    record: GuieSignContractRecord,
    signatureDataUrl: string,
    extra?: {
      sellerSignatureDataUrl?: string;
      schoolSignatureDataUrl?: string;
      schoolSignedByName?: string;
      witnessSnapshots?: Contract['witnessSnapshots'];
    }
  ) => void;
  onSaveAudit: (entry: GuieSignAuditEntry) => void;
  onUpdateEmailLogs: (contractId: string, logs: GuieSignEmailLog[]) => void;
  onClose: () => void;
}

type FlowMode = 'choose' | 'tablet' | 'qrcode';
type TabletStep = 'consent' | 'selfie' | 'signature' | 'finalizing' | 'done';

export const GuieSignModal: React.FC<Props> = ({
  contract,
  student,
  schoolInfo,
  representatives,
  defaultWitnesses,
  onUpdateWitnesses,
  onCompleted,
  onSaveAudit,
  onUpdateEmailLogs,
  onClose,
}) => {
  const isParent = Boolean(contract.responsibleName || (student?.parent?.isFinancialResponsible && student?.parent?.name));
  const signerName = contract.responsibleName || (isParent ? student?.parent?.name : '') || contract.studentName;
  const signerCpf = contract.responsibleCpf || (isParent ? student?.parent?.cpf : '') || contract.studentCpf;
  const signerPhone = (isParent ? student?.parent?.phone : '') || student?.phone || '';
  const signerEmail = (isParent ? student?.parent?.email : '') || student?.email || '';

  const resolvedLogoUrl = useResolvedMediaUrl(schoolInfo.logoUrl);
  const effectiveLogoUrl =
    resolvedLogoUrl ||
    (schoolInfo.logoUrl && !schoolInfo.logoUrl.startsWith('offline-media://') ? schoolInfo.logoUrl : '');

  const defaultRep = useMemo(
    () =>
      representatives.find((r) => r.name === contract.schoolRepresentativeName) ||
      representatives.find((r) => r.isDefault) ||
      representatives[0],
    [representatives, contract.schoolRepresentativeName]
  );

  const [witness1Id, setWitness1Id] = useState<string>(
    () => contract.selectedWitnessIds?.[0] || contract.witnessSnapshots?.[0]?.id || defaultWitnesses[0]?.id || ''
  );
  const [witness2Id, setWitness2Id] = useState<string>(
    () => contract.selectedWitnessIds?.[1] || contract.witnessSnapshots?.[1]?.id || defaultWitnesses[1]?.id || ''
  );

  const effectiveWitnesses = useMemo(() => {
    const pick = (id: string, fallbackIndex: number) => {
      if (id) {
        const fromDb = defaultWitnesses.find((w) => w.id === id);
        if (fromDb) {
          return {
            id: fromDb.id,
            name: fromDb.name,
            cpf: fromDb.cpf,
            signatureDataUrl: fromDb.signatureDataUrl,
          };
        }
        const fromSnap = (contract.witnessSnapshots || []).find((w) => w.id === id);
        if (fromSnap) return fromSnap;
      }
      return contract.witnessSnapshots?.[fallbackIndex];
    };
    const w1 = pick(witness1Id, 0);
    const w2 = pick(witness2Id, 1);
    return [w1, w2].filter(Boolean) as NonNullable<Contract['witnessSnapshots']>;
  }, [witness1Id, witness2Id, defaultWitnesses, contract.witnessSnapshots]);

  const handleWitnessChange = (nextW1Id: string, nextW2Id: string) => {
    setWitness1Id(nextW1Id);
    setWitness2Id(nextW2Id);
    if (onUpdateWitnesses) {
      const w1 = defaultWitnesses.find((w) => w.id === nextW1Id);
      const w2 = defaultWitnesses.find((w) => w.id === nextW2Id);
      const chosen = [w1, w2].filter(Boolean) as DefaultWitness[];
      onUpdateWitnesses(
        contract.id,
        chosen.map((w) => w.id),
        chosen.map((w) => ({
          id: w.id,
          name: w.name,
          cpf: w.cpf,
          signatureDataUrl: w.signatureDataUrl,
        }))
      );
    }
  };

  const [mode, setMode] = useState<FlowMode>('choose');
  const [tabletStep, setTabletStep] = useState<TabletStep>('consent');
  const [operationId, setOperationId] = useState<string>(() => `GS-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`);
  const [clientIp, setClientIp] = useState<string>('127.0.0.1');
  const [smtpConfigured, setSmtpConfigured] = useState<boolean>(false);

  // Reading & Consent
  const [hasReadFullContract, setHasReadFullContract] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentAt, setConsentAt] = useState<string>('');

  // Optional real OTP (only if SMTP configured)
  const [sessionToken, setSessionToken] = useState<string>('');
  const [otpSentInfo, setOtpSentInfo] = useState<{ destinationMasked: string; sentAt: string } | null>(null);
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [otpValidatedAt, setOtpValidatedAt] = useState<string>('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState('');

  // Selfie camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [photoAuthAccepted, setPhotoAuthAccepted] = useState(true);
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [photoCapturedAt, setPhotoCapturedAt] = useState<string>('');
  const [photoConfirmed, setPhotoConfirmed] = useState(false);
  const [photoExceptionMode, setPhotoExceptionMode] = useState(false);
  const [photoFailureReason, setPhotoFailureReason] = useState('');

  // QR Code state
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrUrl, setQrUrl] = useState('');
  const [qrExpiresAt, setQrExpiresAt] = useState('');
  const [qrStatus, setQrStatus] = useState<'pendente' | 'em_andamento' | 'cancelado' | 'expirado' | 'concluido'>('pendente');
  const [qrSecondsLeft, setQrSecondsLeft] = useState<number>(0);

  // Completion state
  const [finalRecord, setFinalRecord] = useState<GuieSignContractRecord | null>(null);
  const [finalContractBlob, setFinalContractBlob] = useState<Blob | null>(null);
  const [finalCertBlob, setFinalCertBlob] = useState<Blob | null>(null);
  const [emailLogs, setEmailLogs] = useState<GuieSignEmailLog[]>([]);
  const [resendingEmail, setResendingEmail] = useState(false);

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
      mode === 'tablet' &&
      tabletStep === 'selfie' &&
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
  }, [cameraActive, mode, tabletStep, photoDataUrl, photoExceptionMode]);

  useEffect(() => {
    fetch('/api/guie-sign?action=health')
      .then((r) => r.json())
      .then((data) => {
        if (data?.ok) {
          setSmtpConfigured(Boolean(data.smtpConfigured));
          if (data.clientIp) setClientIp(String(data.clientIp));
        }
      })
      .catch(() => {});

    return () => {
      stopCamera();
    };
  }, []);

  // Countdown for QR expiration
  useEffect(() => {
    if (mode !== 'qrcode' || !qrExpiresAt || qrStatus === 'concluido' || qrStatus === 'cancelado') return;
    const timer = setInterval(() => {
      const diff = Math.max(0, Math.floor((Date.parse(qrExpiresAt) - Date.now()) / 1000));
      setQrSecondsLeft(diff);
      if (diff <= 0) {
        setQrStatus('expirado');
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [mode, qrExpiresAt, qrStatus]);

  // Poll QR Code completion
  useEffect(() => {
    if (mode !== 'qrcode' || !sessionToken || qrStatus === 'concluido' || qrStatus === 'cancelado' || qrStatus === 'expirado') {
      return;
    }
    let cancelled = false;
    const poll = setInterval(async () => {
      try {
        const res = await fetch(`/api/guie-sign?action=session_status&token=${encodeURIComponent(sessionToken)}`);
        const data = await res.json();
        if (cancelled || !data?.ok) return;
        if (data.status === 'cancelado') {
          setQrStatus('cancelado');
          onSaveAudit({
            id: `audit-${operationId}`,
            operationId,
            contractId: contract.id,
            contractNumber: contract.contractNumber,
            documentVersion: contract.documentVersion || 1,
            signerName,
            signerCpf,
            method: 'qrcode',
            status: 'cancelado',
            stepReached: data.stepReached || 'cancelado_celular',
            failureOrCancelReason: data.cancelReason || 'Cancelado pelo contratante no celular.',
            signerIp: clientIp,
            signerDevice: 'Celular via QR Code',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        } else if (data.status === 'expirado') {
          setQrStatus('expirado');
        } else if (data.status === 'concluido' && data.result) {
          setQrStatus('concluido');
          clearInterval(poll);
          await finalizeOperationFromResult({
            method: 'qrcode',
            opId: operationId,
            verificationCode: data.result.verificationCode,
            certificateNumber: data.result.certificateNumber,
            consentAtVal: data.result.consentAt,
            photoUrl: data.result.photoDataUrl,
            photoTime: data.result.photoCapturedAt,
            photoAuth: data.result.photoAuthorizationText,
            photoFail: data.result.photoFailureReason,
            sigUrl: data.result.signatureDataUrl,
            sigTime: data.result.signatureCapturedAt,
            ip: data.result.signerIp || clientIp,
            device: data.result.signerDevice || 'Celular via QR Code',
            completedAtVal: data.result.completedAt,
            otpVal: data.result.otpValidation,
            tokenForServerSync: sessionToken,
          });
        }
      } catch {
        // transient network retry
      }
    }, 1500);
    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, [mode, sessionToken, qrStatus]);

  const buildFrozenSnapshot = () => ({
    id: contract.id || `ct-${Date.now()}`,
    contractNumber: contract.contractNumber || `CTR-${contract.id || Date.now()}`,
    documentVersion: contract.documentVersion || 1,
    studentId: contract.studentId,
    studentName: contract.studentName,
    studentCpf: contract.studentCpf,
    responsibleName: contract.responsibleName,
    responsibleCpf: contract.responsibleCpf,
    courseName: contract.courseName,
    className: contract.className,
    sellerName: contract.sellerName,
    sellerSignatureDataUrl: contract.sellerSignatureDataUrl,
    schoolRepresentativeName: contract.schoolRepresentativeName || defaultRep?.name,
    schoolSignatureDataUrl: contract.schoolSignatureDataUrl || defaultRep?.signatureDataUrl,
    schoolSignedByName: contract.schoolSignedByName || contract.schoolRepresentativeName || defaultRep?.name,
    witnessSnapshots: effectiveWitnesses,
    totalAmount: contract.totalAmount,
    installments: contract.installments,
    installmentValue: contract.installmentValue,
    startDate: contract.startDate,
    endDate: contract.endDate,
    renderedText: contract.renderedText || resolveContractRenderedText(contract),
    isLockedSigned: contract.isLockedSigned,
    signerName,
    signerCpf,
    signerPhone,
    signerEmail,
    schoolInfo: {
      name: schoolInfo.name,
      razaoSocial: schoolInfo.razaoSocial,
      cnpj: schoolInfo.cnpj,
      email: schoolInfo.email,
      phone: schoolInfo.phone,
      address: schoolInfo.address,
      city: schoolInfo.city,
      state: schoolInfo.state,
      directorName: schoolInfo.directorName,
      logoUrl: effectiveLogoUrl || undefined,
    },
  });

  const startTabletFlow = async () => {
    setHasReadFullContract(true);
    setQrError('');
    const newOp = `GS-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    setOperationId(newOp);
    setMode('tablet');
    setTabletStep('consent');
    onSaveAudit({
      id: `audit-${newOp}`,
      operationId: newOp,
      contractId: contract.id,
      contractNumber: contract.contractNumber,
      documentVersion: contract.documentVersion || 1,
      signerName,
      signerCpf,
      method: 'tablet',
      status: 'iniciado',
      stepReached: 'leitura_e_declaracao',
      signerIp: clientIp,
      signerDevice: typeof navigator !== 'undefined' ? navigator.userAgent : 'Tablet GUIE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  };

  const startQrFlow = async () => {
    setHasReadFullContract(true);
    setQrError('');
    setQrLoading(true);
    stopCamera();
    try {
      const res = await fetch('/api/guie-sign?action=create_session', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          method: 'qrcode',
          ttlMinutes: 15,
          contractSnapshot: buildFrozenSnapshot(),
        }),
      });
      const rawText = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(`Resposta inesperada do servidor ao gerar QR Code (${res.status}).`);
      }
      if (!res.ok || !data?.ok || !data.token) {
        const msg = data?.error || 'Não foi possível gerar sessão segura de QR Code.';
        setQrError(msg);
        toast.error(msg);
        return;
      }
      const targetUrl = `${window.location.origin}/?signToken=${encodeURIComponent(data.token)}`;
      const qrImg = await generateQrCodeDataUrl(targetUrl, { width: 260, margin: 2 });
      setSessionToken(data.token);
      setOperationId(data.operationId);
      setQrExpiresAt(data.expiresAt);
      setQrUrl(targetUrl);
      setQrDataUrl(qrImg);
      setQrStatus('pendente');
      setSmtpConfigured(Boolean(data.smtpConfigured));
      setMode('qrcode');

      onSaveAudit({
        id: `audit-${data.operationId}`,
        operationId: data.operationId,
        contractId: contract.id,
        contractNumber: contract.contractNumber,
        documentVersion: contract.documentVersion || 1,
        signerName,
        signerCpf,
        method: 'qrcode',
        status: 'iniciado',
        stepReached: 'qr_gerado',
        signerIp: clientIp,
        signerDevice: 'Computador (Aguardando Celular)',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      const msg = err?.message || 'Erro de comunicação ao gerar QR Code de assinatura.';
      setQrError(msg);
      toast.error(msg);
    } finally {
      setQrLoading(false);
    }
  };

  const handleSendTabletOtp = async () => {
    setOtpError('');
    if (!signerEmail || !signerEmail.includes('@')) {
      setOtpError('Contratante sem e-mail válido cadastrado no sistema.');
      return;
    }
    setOtpBusy(true);
    try {
      let tok = sessionToken;
      if (!tok) {
        const sRes = await fetch('/api/guie-sign?action=create_session', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            method: 'tablet',
            operationId,
            ttlMinutes: 20,
            contractSnapshot: buildFrozenSnapshot(),
          }),
        });
        const sData = await sRes.json();
        if (!sData?.ok) throw new Error(sData?.error || 'Falha ao iniciar sessão OTP.');
        tok = sData.token;
        setSessionToken(tok);
      }
      const res = await fetch('/api/guie-sign?action=send_otp', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ token: tok, email: signerEmail }),
      });
      const data = await res.json();
      if (!data?.ok) {
        setOtpError(data?.error || 'Não foi possível enviar o código OTP.');
        return;
      }
      setOtpSentInfo({ destinationMasked: data.destinationMasked, sentAt: data.sentAt });
      toast.success(`Código de confirmação enviado para ${data.destinationMasked}`);
    } catch (err: any) {
      setOtpError(err?.message || 'Erro ao disparar código OTP.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyTabletOtp = async () => {
    setOtpError('');
    if (!sessionToken || !otpCodeInput.trim()) {
      setOtpError('Digite o código recebido no e-mail.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await fetch('/api/guie-sign?action=verify_otp', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ token: sessionToken, code: otpCodeInput.trim() }),
      });
      const data = await res.json();
      if (!data?.ok || !data?.valid) {
        setOtpError(data?.error || 'Código inválido.');
        return;
      }
      setOtpValidatedAt(data.validatedAt || new Date().toISOString());
      toast.success('Identidade confirmada por código único!');
    } catch {
      setOtpError('Falha ao validar código.');
    } finally {
      setOtpBusy(false);
    }
  };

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
      setCameraError(err?.message || 'Permissão de câmera negada ou câmera indisponível.');
      setPhotoExceptionMode(true);
    } finally {
      setCameraLoading(false);
    }
  };

  const captureSelfie = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    if (!video.videoWidth || !video.videoHeight) {
      toast.error('Aguarde a imagem da câmera carregar antes de capturar.');
      return;
    }
    const w = Math.min(480, video.videoWidth);
    const ratio = video.videoHeight / video.videoWidth;
    const h = Math.round(w * ratio);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    setPhotoDataUrl(dataUrl);
    setPhotoCapturedAt(new Date().toISOString());
    setPhotoConfirmed(false);
    stopCamera();
  };

  const handleGoToSelfie = () => {
    if (!consentAccepted) {
      toast.error('Marque a declaração obrigatória de concordância antes de prosseguir.');
      return;
    }
    if (otpSentInfo && !otpValidatedAt) {
      toast.error('Valide o código OTP enviado para prosseguir.');
      return;
    }
    const cAt = consentAt || new Date().toISOString();
    setConsentAt(cAt);
    setTabletStep('selfie');
    if (!photoDataUrl) {
      startFrontCamera();
    }
  };

  const finalizeOperationFromResult = async (params: {
    method: 'tablet' | 'qrcode';
    opId: string;
    verificationCode?: string;
    certificateNumber?: string;
    consentAtVal: string;
    photoUrl?: string;
    photoTime?: string;
    photoAuth?: string;
    photoFail?: string;
    sigUrl: string;
    sigTime: string;
    ip: string;
    device: string;
    completedAtVal: string;
    otpVal?: GuieSignContractRecord['otpValidation'];
    tokenForServerSync?: string;
  }) => {
    setTabletStep('finalizing');
    setMode(params.method);

    const vCode =
      params.verificationCode ||
      `GUIE-SIGN-${Math.random().toString(16).slice(2, 6).toUpperCase()}-${Math.random()
        .toString(16)
        .slice(2, 6)
        .toUpperCase()}-${Date.now().toString(16).slice(-4).toUpperCase()}`;
    const certNum =
      params.certificateNumber || `CERT-${new Date().getFullYear()}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;

    const schoolSig = contract.schoolSignatureDataUrl || defaultRep?.signatureDataUrl;
    const schoolRepName = contract.schoolSignedByName || contract.schoolRepresentativeName || defaultRep?.name || schoolInfo.directorName;

    const draftRecord: GuieSignContractRecord = {
      operationId: params.opId,
      verificationCode: vCode,
      certificateNumber: certNum,
      method: params.method,
      version: contract.documentVersion || 1,
      consentText: MANDATORY_CONSENT_TEXT,
      consentAccepted: true,
      consentAt: params.consentAtVal,
      photoDataUrl: params.photoUrl,
      photoCapturedAt: params.photoTime,
      photoAuthorizationText: params.photoUrl ? params.photoAuth || PHOTO_AUTH_TEXT : undefined,
      photoFailureReason: params.photoFail,
      signatureCapturedAt: params.sigTime,
      signerName,
      signerCpf,
      signerPhone,
      signerEmail,
      signerIp: params.ip,
      signerDevice: params.device,
      otpValidation: params.otpVal,
      finalPdfHash: '',
      emailLogs: [],
      completedAt: params.completedAtVal,
    };

    const signedContractPreview: Contract = {
      ...contract,
      status: 'Assinado',
      isLockedSigned: true,
      renderedText: contract.renderedText || resolveContractRenderedText(contract),
      signatureDataUrl: params.sigUrl,
      signedAt: params.completedAtVal,
      signedByName: signerName,
      schoolSignatureDataUrl: schoolSig,
      schoolSignedByName: schoolRepName,
      witnessSnapshots: effectiveWitnesses,
      guieSign: draftRecord,
    };

    const contractPdf = await generateContractPdf(signedContractPreview, schoolInfo, {
      clientSignatureOverride: params.sigUrl,
      schoolSignatureOverride: schoolSig,
      sellerSignatureOverride: contract.sellerSignatureDataUrl,
      witnessSnapshotsOverride: effectiveWitnesses,
      guieSignOverride: draftRecord,
    });

    draftRecord.finalPdfHash = contractPdf.sha256;
    draftRecord.finalPdfBase64 = contractPdf.base64;

    const verifyUrl = `${window.location.origin}/?verifySign=${encodeURIComponent(vCode)}`;
    const certPdf = await generateGuieSignCertificatePdf(signedContractPreview, schoolInfo, draftRecord, verifyUrl);
    draftRecord.certificatePdfBase64 = certPdf.base64;

    try {
      await fetch('/api/guie-sign?action=register_verification', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          token: params.tokenForServerSync,
          verificationCode: vCode,
          certificateNumber: certNum,
          operationId: params.opId,
          contractId: contract.id,
          contractNumber: contract.contractNumber,
          documentVersion: contract.documentVersion || 1,
          signerName,
          signerCpf,
          schoolName: schoolInfo.name || schoolInfo.razaoSocial,
          schoolCnpj: schoolInfo.cnpj,
          signedAt: params.completedAtVal,
          method: params.method,
          finalPdfHash: contractPdf.sha256,
          consentAt: params.consentAtVal,
        }),
      });
    } catch {
      // keep local proof even if offline
    }

    let dispatchedLogs: GuieSignEmailLog[] = [];
    try {
      const mailRes = await fetch('/api/guie-sign?action=send_emails', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          contractNumber: contract.contractNumber,
          verificationCode: vCode,
          certificateNumber: certNum,
          signerName,
          signerEmail,
          schoolName: schoolInfo.name || schoolInfo.razaoSocial,
          schoolEmail: schoolInfo.email,
          finalPdfHash: contractPdf.sha256,
          contractPdfBase64: contractPdf.base64,
          certificatePdfBase64: certPdf.base64,
        }),
      });
      const mailData = await mailRes.json();
      if (Array.isArray(mailData?.emailLogs)) {
        dispatchedLogs = mailData.emailLogs;
      }
    } catch {
      dispatchedLogs = [
        {
          id: `mail-err-${Date.now()}`,
          recipientType: 'contratante',
          recipientName: signerName,
          recipientEmail: signerEmail || 'Não informado',
          subject: `Contrato ${contract.contractNumber}`,
          status: 'Falha no envio',
          attempts: 1,
          lastAttemptAt: new Date().toISOString(),
          errorMessage: 'Falha de rede ao contactar servidor de e-mail.',
        },
      ];
    }

    draftRecord.emailLogs = dispatchedLogs;

    onCompleted(contract.id, draftRecord, params.sigUrl, {
      sellerSignatureDataUrl: contract.sellerSignatureDataUrl,
      schoolSignatureDataUrl: schoolSig,
      schoolSignedByName: schoolRepName,
      witnessSnapshots: effectiveWitnesses,
    });

    onSaveAudit({
      id: `audit-${params.opId}`,
      operationId: params.opId,
      contractId: contract.id,
      contractNumber: contract.contractNumber,
      documentVersion: contract.documentVersion || 1,
      signerName,
      signerCpf,
      method: params.method,
      status: 'concluido',
      stepReached: 'concluido',
      consentAt: params.consentAtVal,
      otpValidatedAt: params.otpVal?.validatedAt,
      photoCapturedAt: params.photoTime,
      photoDataUrl: params.photoUrl,
      signatureCapturedAt: params.sigTime,
      signatureDataUrl: params.sigUrl,
      signerIp: params.ip,
      signerDevice: params.device,
      finalPdfHash: contractPdf.sha256,
      verificationCode: vCode,
      certificateNumber: certNum,
      emailLogs: dispatchedLogs,
      createdAt: params.consentAtVal,
      updatedAt: params.completedAtVal,
    });

    setFinalContractBlob(contractPdf.blob);
    setFinalCertBlob(certPdf.blob);
    setFinalRecord(draftRecord);
    setEmailLogs(dispatchedLogs);
    setTabletStep('done');
    toast.success(`Contrato assinado e autenticado (${vCode})!`);
  };

  const handleTabletSignatureConfirm = async (sigDataUrl: string) => {
    const now = new Date().toISOString();
    const otpRecord: GuieSignContractRecord['otpValidation'] = otpValidatedAt
      ? {
          channel: 'email',
          destinationMasked: otpSentInfo?.destinationMasked,
          sentAt: otpSentInfo?.sentAt,
          validatedAt: otpValidatedAt,
          valid: true,
        }
      : {
          channel: 'admin_presencial',
          valid: false,
          methodNote: smtpConfigured
            ? 'Assinatura presencial sem envio de OTP solicitado'
            : 'SMTP não configurado no ambiente; conferência presencial pelo atendente',
        };

    await finalizeOperationFromResult({
      method: 'tablet',
      opId: operationId,
      consentAtVal: consentAt || now,
      photoUrl: photoExceptionMode ? undefined : photoDataUrl,
      photoTime: photoExceptionMode ? undefined : photoCapturedAt,
      photoAuth: PHOTO_AUTH_TEXT,
      photoFail: photoExceptionMode ? photoFailureReason : undefined,
      sigUrl: sigDataUrl,
      sigTime: now,
      ip: clientIp,
      device: typeof navigator !== 'undefined' ? navigator.userAgent : 'Tablet GUIE',
      completedAtVal: now,
      otpVal: otpRecord,
    });
  };

  const handleCancelFlow = async (reasonText?: string) => {
    stopCamera();
    if (tabletStep === 'done' || finalRecord) {
      onClose();
      return;
    }

    const stepName =
      mode === 'qrcode'
        ? `qrcode_${qrStatus}`
        : mode === 'tablet'
        ? `tablet_${tabletStep}`
        : 'leitura_inicial';

    if (mode !== 'choose') {
      if (sessionToken) {
        await fetch('/api/guie-sign?action=cancel_session', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            token: sessionToken,
            reason: reasonText || 'Operação cancelada antes da conclusão.',
            stepReached: stepName,
            hadPhoto: Boolean(photoDataUrl),
            photoCapturedAt,
          }),
        }).catch(() => {});
      }

      onSaveAudit({
        id: `audit-${operationId}`,
        operationId,
        contractId: contract.id,
        contractNumber: contract.contractNumber,
        documentVersion: contract.documentVersion || 1,
        signerName,
        signerCpf,
        method: mode === 'qrcode' ? 'qrcode' : 'tablet',
        status: 'cancelado',
        stepReached: stepName,
        failureOrCancelReason: reasonText || 'Operação interrompida antes da assinatura final.',
        consentAt: consentAt || undefined,
        photoCapturedAt: photoCapturedAt || undefined,
        photoDataUrl: photoDataUrl || undefined,
        signerIp: clientIp,
        signerDevice: typeof navigator !== 'undefined' ? navigator.userAgent : 'GUIE',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      toast.info('Operação encerrada sem assinatura. Tentativa registrada na trilha de auditoria.');
    }
    onClose();
  };

  const handleResendEmails = async () => {
    if (!finalRecord) return;
    setResendingEmail(true);
    try {
      const prevAttempts: Record<string, number> = {};
      emailLogs.forEach((l) => {
        prevAttempts[l.recipientType] = l.attempts || 1;
      });
      const res = await fetch('/api/guie-sign?action=send_emails', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          contractNumber: contract.contractNumber,
          verificationCode: finalRecord.verificationCode,
          certificateNumber: finalRecord.certificateNumber,
          signerName,
          signerEmail,
          schoolName: schoolInfo.name || schoolInfo.razaoSocial,
          schoolEmail: schoolInfo.email,
          finalPdfHash: finalRecord.finalPdfHash,
          contractPdfBase64: finalRecord.finalPdfBase64,
          certificatePdfBase64: finalRecord.certificatePdfBase64,
          previousAttempts: prevAttempts,
        }),
      });
      const data = await res.json();
      if (Array.isArray(data?.emailLogs)) {
        setEmailLogs(data.emailLogs);
        onUpdateEmailLogs(contract.id, data.emailLogs);
        if (data.ok) {
          toast.success('Reenvio aceito pelo servidor SMTP com código original preservado!');
        } else {
          toast.warning('Falha no reenvio SMTP registrada no histórico.');
        }
      }
    } catch {
      toast.error('Erro de conexão ao tentar reenviar e-mails.');
    } finally {
      setResendingEmail(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-4 flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="p-2 bg-indigo-600 rounded-xl shrink-0">
              <ShieldCheck className="w-5 h-5 text-white" />
            </span>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base tracking-tight truncate">
                GUIE SIGN — Assinatura Eletrônica &amp; Comprovação Documental
              </h3>
              <p className="text-[11px] text-slate-300 font-mono truncate tabular-nums">
                {contract.contractNumber} (V{contract.documentVersion || 1}) • {signerName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleCancelFlow('Fechado pelo atendente/usuário')}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition shrink-0"
            title="Fechar GUIE SIGN"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {/* Identificação Reaproveitada (Seção 4) */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Contratante</span>
              <span className="font-bold text-slate-900">{signerName}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">CPF / CNPJ</span>
              <span className="font-mono font-bold text-slate-800 tabular-nums">{signerCpf || 'Não informado'}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Telefone</span>
              <span className="font-mono text-slate-700 tabular-nums">{signerPhone || 'Não cadastrado'}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">E-mail</span>
              <span className="text-slate-700 truncate block">{signerEmail || 'Não cadastrado'}</span>
            </div>
          </div>

          {/* MODO 0: LEITURA INTEGRAL & ESCOLHA DO FLUXO */}
          {mode === 'choose' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  1. Leitura Integral do Contrato (Versão {contract.documentVersion || 1})
                </h4>
                <span className="text-[11px] font-mono text-slate-500">Documento bloqueado contra alteração</span>
              </div>

              <div className="bg-slate-100 border border-slate-300 rounded-2xl p-4 max-h-64 overflow-y-auto">
                <div className="bg-white p-5 rounded-xl border border-slate-200 text-xs text-slate-800 leading-relaxed">
                  {(() => {
                    const html = contract.renderedText || resolveContractRenderedText(contract);
                    return html ? (
                      <div dangerouslySetInnerHTML={{ __html: html }} />
                    ) : (
                      <p>
                        Contrato Nº {contract.contractNumber} referente ao curso {contract.courseName} ({contract.className}), no valor total de R${' '}
                        {contract.totalAmount.toFixed(2)}.
                      </p>
                    );
                  })()}
                </div>
              </div>

              {defaultWitnesses.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-slate-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-indigo-600" />
                      Testemunhas no Rodapé do Contrato (Banco de Testemunhas • Apenas CPF)
                    </span>
                    {defaultWitnesses.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          const shuffled = [...defaultWitnesses].sort(() => Math.random() - 0.5);
                          handleWitnessChange(shuffled[0].id, shuffled[1].id);
                          toast.success('2 testemunhas sorteadas do banco!');
                        }}
                        className="text-[11px] font-bold text-indigo-700 hover:underline flex items-center gap-1"
                      >
                        <Shuffle className="w-3 h-3" /> Sortear 2
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      { label: 'Testemunha 1', value: witness1Id, onChange: (val: string) => handleWitnessChange(val, witness2Id), snap: effectiveWitnesses[0] },
                      { label: 'Testemunha 2', value: witness2Id, onChange: (val: string) => handleWitnessChange(witness1Id, val), snap: effectiveWitnesses[1] },
                    ].map((slot) => (
                      <div key={slot.label} className="bg-white p-2.5 rounded-xl border border-slate-200 space-y-1.5">
                        <label className="block text-[10px] font-bold uppercase text-slate-500">{slot.label}</label>
                        <select
                          value={slot.value}
                          onChange={(e) => slot.onChange(e.target.value)}
                          className="w-full px-2 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          <option value="">Selecionar testemunha...</option>
                          {defaultWitnesses.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name} ({w.cpf})
                            </option>
                          ))}
                        </select>
                        {slot.snap && (
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[10px] text-slate-600">
                            <span className="font-mono">CPF: {slot.snap.cpf}</span>
                            {slot.snap.signatureDataUrl ? (
                              <img src={slot.snap.signatureDataUrl} alt="Assinatura" className="h-5 object-contain" />
                            ) : (
                              <span className="text-slate-400 italic">Sem assinatura salva</span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasReadFullContract}
                  onChange={(e) => setHasReadFullContract(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-indigo-600"
                />
                <span className="text-xs font-semibold text-slate-800">
                  Confirmo a leitura integral do contrato acima e desejo escolher como assinar abaixo.
                </span>
              </label>

              {qrError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center gap-2">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>{qrError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <button
                  type="button"
                  disabled={qrLoading}
                  onClick={startTabletFlow}
                  className="p-4 rounded-2xl border-2 border-indigo-200 bg-white hover:bg-indigo-50 disabled:opacity-50 text-left transition flex items-start gap-3.5 cursor-pointer"
                >
                  <span className="p-2.5 bg-indigo-600 text-white rounded-xl shrink-0">
                    <Tablet className="w-5 h-5" />
                  </span>
                  <div className="space-y-1">
                    <div className="font-extrabold text-sm text-slate-900">
                      Assinar neste Dispositivo (Notebook / Tablet)
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      O contratante aceita a declaração, captura a selfie pela câmera do notebook/tablet e assina na tela.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={qrLoading}
                  onClick={startQrFlow}
                  className="p-4 rounded-2xl border-2 border-emerald-200 bg-white hover:bg-emerald-50 disabled:opacity-50 text-left transition flex items-start gap-3.5 cursor-pointer"
                >
                  <span className="p-2.5 bg-emerald-600 text-white rounded-xl shrink-0">
                    {qrLoading ? <RefreshCw className="w-5 h-5 animate-spin" /> : <QrCode className="w-5 h-5" />}
                  </span>
                  <div className="space-y-1">
                    <div className="font-extrabold text-sm text-slate-900">
                      {qrLoading ? 'Gerando QR Code Seguro...' : 'Assinar pelo Celular via QR Code (Fluxo B — PC)'}
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Gera QR Code exclusivo de uso único vinculado a esta versão exata. Este computador atualiza automaticamente após a assinatura.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* MODO B: QR CODE PARA CELULAR */}
          {mode === 'qrcode' && tabletStep !== 'finalizing' && tabletStep !== 'done' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center bg-slate-50 border border-slate-200 rounded-2xl p-5">
              <div className="flex flex-col items-center justify-center space-y-3 bg-white p-5 rounded-2xl border border-slate-200">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="QR Code GUIE SIGN" className="w-56 h-56 object-contain" />
                ) : (
                  <div className="w-56 h-56 flex items-center justify-center bg-slate-100 rounded-xl text-xs text-slate-500">
                    Gerando QR Code...
                  </div>
                )}
                <div className="text-center space-y-1">
                  <div className="text-xs font-extrabold text-slate-900 flex items-center justify-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-emerald-600" />
                    <span>Escaneie com a câmera do celular do contratante</span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                    Token único • Expira em {Math.floor(qrSecondsLeft / 60)}m {String(qrSecondsLeft % 60).padStart(2, '0')}s
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">
                    Operação {operationId}
                  </span>
                  <h4 className="font-black text-base text-slate-900">Aguardando assinatura no celular</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    No celular, o contratante verá o contrato somente leitura, marcará a declaração obrigatória, capturará a selfie frontal e assinará na tela.
                  </p>
                </div>

                {qrStatus === 'pendente' && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2.5 text-xs text-amber-900 font-semibold">
                    <Clock className="w-4 h-4 text-amber-600 animate-pulse shrink-0" />
                    <span>Monitorando confirmação do celular em tempo real...</span>
                  </div>
                )}

                {qrStatus === 'expirado' && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-semibold space-y-2">
                    <div className="flex items-center gap-2">
                      <XCircle className="w-4 h-4" />
                      <span>Este QR Code expirou por segurança.</span>
                    </div>
                    <button
                      type="button"
                      onClick={startQrFlow}
                      className="px-3 py-1.5 bg-rose-600 text-white rounded-lg font-bold text-xs"
                    >
                      Gerar Novo QR Code
                    </button>
                  </div>
                )}

                {qrStatus === 'cancelado' && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-semibold">
                    Operação cancelada no celular. Registro salvo como não concluído.
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Link direto da operação (uso único)</label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      readOnly
                      value={qrUrl}
                      className="flex-1 min-w-[180px] px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-[11px] text-slate-700"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(qrUrl);
                        toast.success('Link da operação copiado.');
                      }}
                      className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copiar
                    </button>
                    <a
                      href={qrUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Abrir Link
                    </a>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={qrLoading}
                    onClick={startQrFlow}
                    className="px-3.5 py-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl text-xs font-bold flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${qrLoading ? 'animate-spin' : ''}`} />
                    <span>Regerar QR Code</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCancelFlow('QR Code cancelado no computador antes da assinatura')}
                    className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-bold"
                  >
                    Cancelar Operação
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODO A (TABLET): ETAPA 1 — DECLARAÇÃO & OTP REAL */}
          {mode === 'tablet' && tabletStep === 'consent' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3">
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-amber-700" />
                  <span>Declaração Obrigatória de Concordância</span>
                </div>
                <p className="text-xs sm:text-sm font-medium text-slate-900 leading-relaxed bg-white p-3.5 rounded-xl border border-amber-200">
                  &ldquo;{MANDATORY_CONSENT_TEXT}&rdquo;
                </p>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-emerald-600"
                  />
                  <span className="text-xs font-bold text-slate-900">
                    Li e concordo integralmente com a declaração acima e com todas as cláusulas do contrato.
                  </span>
                </label>
              </div>

              {/* Confirmação adicional de identidade (Seção 4) */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-indigo-600" />
                    Confirmação Adicional de Identidade (OTP)
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {smtpConfigured ? 'Canal E-mail SMTP ativo' : 'Canal externo não configurado'}
                  </span>
                </div>

                {smtpConfigured ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={otpBusy || Boolean(otpValidatedAt)}
                        onClick={handleSendTabletOtp}
                        className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold whitespace-nowrap"
                      >
                        {otpSentInfo ? 'Reenviar Código por E-mail' : `Enviar Código para ${signerEmail || 'E-mail'}`}
                      </button>
                      {otpValidatedAt && (
                        <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" /> Código validado em{' '}
                          {new Date(otpValidatedAt).toLocaleTimeString('pt-BR')}
                        </span>
                      )}
                    </div>

                    {otpSentInfo && !otpValidatedAt && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={otpCodeInput}
                          onChange={(e) => setOtpCodeInput(e.target.value)}
                          placeholder="Código de 6 dígitos"
                          className="px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono text-sm tracking-widest w-44 outline-none"
                        />
                        <button
                          type="button"
                          disabled={otpBusy}
                          onClick={handleVerifyTabletOtp}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold"
                        >
                          Validar Código
                        </button>
                      </div>
                    )}
                    {otpError && <p className="text-xs font-semibold text-rose-600">{otpError}</p>}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-600">
                    Envio automático de OTP por e-mail/WhatsApp não configurado no servidor (<code className="font-mono">SMTP_HOST</code>/<code className="font-mono">SMTP_USER</code>/<code className="font-mono">SMTP_PASS</code> ausentes). Nenhuma simulação será exibida; a verificação ocorre presencialmente no atendimento com selfie + assinatura.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => handleCancelFlow('Cancelado na etapa de declaração')}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleGoToSelfie}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-extrabold shadow-xs"
                >
                  Avançar para Registro Fotográfico (Selfie)
                </button>
              </div>
            </div>
          )}

          {/* MODO A (TABLET): ETAPA 2 — SELFIE PELA CÂMERA FRONTAL */}
          {mode === 'tablet' && tabletStep === 'selfie' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                  <Camera className="w-4 h-4 text-indigo-600" />
                  Registro Fotográfico Atual (Câmera Frontal Obrigatória — Sem Galeria)
                </h4>
                <span className="text-[11px] font-mono text-slate-500">Operação {operationId}</span>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={photoAuthAccepted}
                  onChange={(e) => setPhotoAuthAccepted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-indigo-600"
                />
                <span className="text-slate-700 font-medium">{PHOTO_AUTH_TEXT}</span>
              </label>

              {!photoExceptionMode ? (
                <div className="bg-slate-900 rounded-2xl p-4 flex flex-col items-center space-y-3">
                  {!photoDataUrl ? (
                    <>
                      <div className="relative w-full max-w-sm">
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
                          className="w-full rounded-xl bg-black aspect-[4/3] object-cover border border-slate-700"
                        />
                        {(cameraLoading || (cameraActive && !videoReady)) && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/70 rounded-xl text-white text-xs font-semibold gap-2">
                            <RefreshCw className="w-5 h-5 animate-spin text-indigo-400" />
                            <span>Abrindo câmera do dispositivo...</span>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          disabled={!cameraActive || !videoReady || !photoAuthAccepted}
                          onClick={captureSelfie}
                          className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-extrabold flex items-center gap-2"
                        >
                          <Camera className="w-4 h-4" /> Capturar Selfie Agora
                        </button>
                        {(!cameraActive || cameraError) && (
                          <button
                            type="button"
                            disabled={cameraLoading}
                            onClick={startFrontCamera}
                            className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold"
                          >
                            {cameraLoading ? 'Conectando...' : 'Ativar Câmera Frontal'}
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <img
                        src={photoDataUrl}
                        alt="Selfie capturada para conferência"
                        className="w-full max-w-sm rounded-xl aspect-[4/3] object-cover border-2 border-emerald-400"
                      />
                      <p className="text-[11px] font-mono text-emerald-300 tabular-nums">
                        Capturada em {new Date(photoCapturedAt).toLocaleString('pt-BR')}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoDataUrl('');
                            setPhotoCapturedAt('');
                            startFrontCamera();
                          }}
                          className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Refazer Imagem
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoConfirmed(true);
                            setTabletStep('signature');
                          }}
                          className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4" /> Confirmar Fotografia e Ir p/ Assinatura
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl space-y-3 text-xs">
                  <div className="flex items-center gap-2 text-rose-800 font-extrabold">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Exceção Técnica de Câmera: {cameraError || 'Câmera indisponível'}</span>
                  </div>
                  <p className="text-slate-700">
                    Por segurança, não é permitido selecionar fotos antigas da galeria. Tente reativar a câmera do notebook, use a assinatura pelo celular via QR Code, ou registre o motivo técnico para constar no certificado:
                  </p>
                  <input
                    type="text"
                    value={photoFailureReason}
                    onChange={(e) => setPhotoFailureReason(e.target.value)}
                    placeholder="Ex: Notebook sem webcam funcional / permissão bloqueada pelo navegador"
                    className="w-full px-3 py-2 bg-white border border-rose-300 rounded-xl outline-none"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={startFrontCamera}
                      className="px-3.5 py-2 bg-slate-800 text-white rounded-xl font-bold"
                    >
                      Tentar Câmera Novamente
                    </button>
                    <button
                      type="button"
                      onClick={startQrFlow}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1.5"
                    >
                      <QrCode className="w-3.5 h-3.5" /> Gerar QR Code p/ Celular
                    </button>
                    <button
                      type="button"
                      disabled={photoFailureReason.trim().length < 8}
                      onClick={() => setTabletStep('signature')}
                      className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-45 text-white rounded-xl font-bold"
                    >
                      Registrar Exceção Técnica e Ir p/ Assinatura
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => handleCancelFlow('Cancelado na etapa de captura fotográfica')}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-100"
                >
                  Cancelar Operação
                </button>
              </div>
            </div>
          )}

          {/* MODO A (TABLET): ETAPA 3 — ASSINATURA MANUSCRITA */}
          {mode === 'tablet' && tabletStep === 'signature' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-slate-800 uppercase tracking-wider">
                  Assinatura Manuscrita na Tela (Dedo ou Caneta Digital)
                </span>
                {photoConfirmed && (
                  <span className="text-emerald-700 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Selfie confirmada
                  </span>
                )}
              </div>

              <DigitalSignaturePad
                signeeName={signerName}
                confirmLabel="Finalizar e Autenticar Contrato"
                onConfirm={handleTabletSignatureConfirm}
                onCancel={() => handleCancelFlow('Cancelado na etapa de assinatura manuscrita')}
              />
            </div>
          )}

          {tabletStep === 'finalizing' && (
            <div className="py-12 text-center space-y-3">
              <RefreshCw className="w-10 h-10 text-indigo-600 animate-spin mx-auto" />
              <h4 className="font-extrabold text-slate-900 text-base">Gerando PDF Assinado, Hash SHA-256 e Certificado...</h4>
              <p className="text-xs text-slate-500">Registrando evidências e processando envios de e-mail.</p>
            </div>
          )}

          {/* CONCLUSÃO + DOWNLOADS + STATUS DE E-MAIL */}
          {tabletStep === 'done' && finalRecord && (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 text-emerald-900 font-black text-base">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>Assinatura Eletrônica Concluída &amp; Contrato Bloqueado</span>
                  </div>
                  <span className="font-mono text-xs font-bold bg-white px-3 py-1 rounded-lg border border-emerald-300 text-emerald-900">
                    {finalRecord.verificationCode}
                  </span>
                </div>
                <p className="text-xs text-emerald-800 font-mono tabular-nums break-all">
                  SHA-256 PDF Final: {finalRecord.finalPdfHash}
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {finalContractBlob && (
                  <button
                    type="button"
                    onClick={() =>
                      triggerBlobDownload(
                        finalContractBlob,
                        `Contrato_${contract.contractNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}_Assinado.pdf`
                      )
                    }
                    className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Baixar Contrato Assinado (PDF)
                  </button>
                )}
                {finalCertBlob && (
                  <button
                    type="button"
                    onClick={() =>
                      triggerBlobDownload(finalCertBlob, `Certificado_GUIE_SIGN_${finalRecord.verificationCode}.pdf`)
                    }
                    className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-2"
                  >
                    <FileCheck2 className="w-4 h-4" /> Baixar Certificado GUIE SIGN (PDF)
                  </button>
                )}
                <a
                  href={`/?verifySign=${encodeURIComponent(finalRecord.verificationCode)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-2"
                >
                  <Lock className="w-4 h-4 text-emerald-600" /> Abrir Página de Verificação Pública
                </a>
              </div>

              {/* Log real dos disparos de e-mail */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-xs text-slate-800 flex items-center gap-2">
                    <Mail className="w-4 h-4 text-indigo-600" />
                    <span>Log de Envio de Cópias por E-mail</span>
                  </div>
                  <button
                    type="button"
                    disabled={resendingEmail}
                    onClick={handleResendEmails}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${resendingEmail ? 'animate-spin' : ''}`} />
                    <span>Reenviar (Preservar Código)</span>
                  </button>
                </div>

                <div className="space-y-2 text-xs">
                  {emailLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 bg-white rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-bold text-slate-900">
                          {log.recipientType === 'contratante' ? 'Contratante' : 'Instituição'}: {log.recipientName} (
                          {log.recipientEmail})
                        </div>
                        {log.errorMessage && <div className="text-[11px] text-rose-600 mt-0.5">{log.errorMessage}</div>}
                        {log.serverMessageId && (
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                            Message-ID: {log.serverMessageId}
                          </div>
                        )}
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold whitespace-nowrap self-start sm:self-center ${
                          log.status === 'Aceito pelo servidor' || log.status === 'Entregue'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {log.status} • {log.attempts}ª tent.
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-extrabold"
                >
                  Concluir e Voltar ao Contrato
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
