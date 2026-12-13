import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  MapPin,
  Fingerprint,
  Smartphone,
  Play,
  Square,
  Coffee,
  Send,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ExternalLink,
  RefreshCw,
  Trash2,
  ShieldCheck,
  Navigation,
  FileEdit,
  UserCheck,
  ShieldOff,
  Layers,
  Utensils,
  FileText,
  Download,
  Eye,
  PenTool,
  X,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Colaborador,
  EmployeeDocumentRecord,
  PontoAdjustmentRequest,
  PontoPausa,
  PontoRecord,
  SchoolInfo,
  UserProfile,
} from '../../types';
import {
  calculateDistanceMeters,
  formatDistanceLabel,
  GeoCoordinates,
  getCurrentBrowserPosition,
} from '../../utils/geo';
import {
  deleteMyPasskey,
  isWebAuthnSupported,
  listMyPasskeys,
  PasskeySummary,
  registerDeviceBiometrics,
} from '../../services/authService';
import { buildPortalInstallUrl } from '../../utils/portalApps';
import { isSchoolManagerRole } from '../shared/UserAvatar';
import {
  getColaboradorFunctions,
  isColaboradorPontoEnabled,
  isColaboradorPureSocio,
  isColaboradorSocio,
  REMUNERACAO_TIPO_LABELS,
} from '../../utils/colaboradorRoles';
import {
  computeExpectedDailyWorkloadMinutes,
  computePontoDurations,
  extractLunchTimesFromPonto,
  formatMinutesHM,
  formatSignedMinutesHM,
} from '../../utils/pontoUtils';
import { stampSignatureOnEmployeeDocument } from '../../utils/pontoDocumentPdf';
import {
  downloadFileSmart,
  resolveMediaUrl,
  saveMediaOfflineFirst,
} from '../../services/offlineStorage';
import { DigitalSignaturePad } from '../shared/DigitalSignaturePad';

interface Props {
  currentUser: UserProfile;
  colaboradores: Colaborador[];
  pontos: PontoRecord[];
  pontoAdjustments: PontoAdjustmentRequest[];
  employeeDocuments?: EmployeeDocumentRecord[];
  schoolInfo: SchoolInfo;
  onRegistrarPonto: (ponto: Omit<PontoRecord, 'id'>) => PontoRecord | void;
  onFecharPonto: (pontoId: string, realEndTime?: string, notes?: string) => void;
  onIniciarPausa: (pontoId: string, tipo: PontoPausa['tipo'], motivo?: string) => void;
  onFinalizarPausa: (pontoId: string, pausaId: string) => void;
  onSubmitPontoAdjustment: (
    req: Omit<PontoAdjustmentRequest, 'id' | 'status' | 'createdAt'>
  ) => PontoAdjustmentRequest | void;
  onMarkDocumentViewed?: (docId: string) => void;
  onSignEmployeeDocument?: (
    docId: string,
    payload: {
      signedByName: string;
      signedAt?: string;
      signedFileName: string;
      signedFileUrl: string;
      signedDownloadUrl?: string;
      signedDriveFileId?: string;
      signatureDataUrl: string;
      signatureHash: string;
    }
  ) => EmployeeDocumentRecord | undefined | void;
  onOpenInstallModal?: () => void;
  onOpenAdminRH?: () => void;
}

const REQUEST_TYPE_LABELS: Record<PontoAdjustmentRequest['requestType'], string> = {
  abertura: 'Esqueci / Não consegui abrir o ponto',
  fechamento: 'Esqueci / Não consegui fechar o ponto',
  correcao: 'Correção de horário / justificativa externa',
};

export const PontoEletronicoPortal: React.FC<Props> = ({
  currentUser,
  colaboradores,
  pontos,
  pontoAdjustments,
  employeeDocuments = [],
  schoolInfo,
  onRegistrarPonto,
  onFecharPonto,
  onIniciarPausa,
  onFinalizarPausa,
  onSubmitPontoAdjustment,
  onMarkDocumentViewed,
  onSignEmployeeDocument,
  onOpenInstallModal,
  onOpenAdminRH,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [selectedColabId, setSelectedColabId] = useState<string>('');
  const [selectedFuncaoId, setSelectedFuncaoId] = useState<string>('');

  // GPS live status
  const [coords, setCoords] = useState<GeoCoordinates | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  // Break modal
  const [pausaTipo, setPausaTipo] = useState<PontoPausa['tipo']>('Almoço');
  const [pausaMotivo, setPausaMotivo] = useState('');
  const [showPausaBox, setShowPausaBox] = useState(false);

  // Adjustment request state
  const [showAdjustmentForm, setShowAdjustmentForm] = useState(false);
  const [adjType, setAdjType] = useState<PontoAdjustmentRequest['requestType']>('abertura');
  const [adjDate, setAdjDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [adjStartTime, setAdjStartTime] = useState('08:00');
  const [adjEndTime, setAdjEndTime] = useState('17:00');
  const [adjReason, setAdjReason] = useState('');
  const [adjTargetPontoId, setAdjTargetPontoId] = useState<string | undefined>(undefined);

  // WebAuthn biometrics state
  const [passkeys, setPasskeys] = useState<PasskeySummary[]>([]);
  const [loadingPasskeys, setLoadingPasskeys] = useState(false);
  const [registeringBio, setRegisteringBio] = useState(false);
  const [deviceLabel, setDeviceLabel] = useState('');
  const [bioError, setBioError] = useState<string | null>(null);

  // Employee Documents & Digital PDF Signature state
  const [previewDoc, setPreviewDoc] = useState<EmployeeDocumentRecord | null>(null);
  const [previewResolvedUrl, setPreviewResolvedUrl] = useState<string>('');
  const [previewSignedMode, setPreviewSignedMode] = useState(false);
  const [signTargetDoc, setSignTargetDoc] = useState<EmployeeDocumentRecord | null>(null);
  const [signingBusy, setSigningBusy] = useState(false);
  const [showHourBankDetails, setShowHourBankDetails] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Resolve matched collaborator for logged-in user
  const matchedCollaborator = useMemo(() => {
    const normName = (currentUser.name || '').trim().toLowerCase();
    const normEmail = (currentUser.email || '').trim().toLowerCase();
    return (
      colaboradores.find((c) => currentUser.colaboradorId && c.id === currentUser.colaboradorId) ||
      colaboradores.find((c) => c.userProfileId === currentUser.id) ||
      colaboradores.find((c) => currentUser.teacherId && c.teacherId === currentUser.teacherId) ||
      colaboradores.find((c) => normEmail && (c.email || '').trim().toLowerCase() === normEmail) ||
      colaboradores.find((c) => normName && (c.name || '').trim().toLowerCase() === normName) ||
      null
    );
  }, [colaboradores, currentUser]);

  const isManager = useMemo(
    () =>
      isSchoolManagerRole(currentUser.role) ||
      (currentUser.secondaryRoles || []).some((r) => isSchoolManagerRole(r)),
    [currentUser.role, currentUser.secondaryRoles]
  );

  const activeColaboradorRecord = useMemo(() => {
    if (isManager && selectedColabId) {
      return colaboradores.find((c) => c.id === selectedColabId) || null;
    }
    return matchedCollaborator;
  }, [isManager, selectedColabId, colaboradores, matchedCollaborator]);

  const subjectIsPureSocio = useMemo(() => {
    if (activeColaboradorRecord) return isColaboradorPureSocio(activeColaboradorRecord);
    return (
      currentUser.role === 'socio' &&
      !(currentUser.secondaryRoles && currentUser.secondaryRoles.length > 0)
    );
  }, [activeColaboradorRecord, currentUser.role, currentUser.secondaryRoles]);

  const subjectIsSocio = useMemo(() => {
    if (activeColaboradorRecord) return isColaboradorSocio(activeColaboradorRecord);
    return currentUser.role === 'socio' || Boolean(currentUser.secondaryRoles?.includes('socio'));
  }, [activeColaboradorRecord, currentUser.role, currentUser.secondaryRoles]);

  const subjectPontoEnabled = useMemo(() => {
    if (activeColaboradorRecord) return isColaboradorPontoEnabled(activeColaboradorRecord);
    if (subjectIsPureSocio || subjectIsSocio) return false;
    return true;
  }, [activeColaboradorRecord, subjectIsPureSocio, subjectIsSocio]);

  const variableFunctions = useMemo(() => {
    if (!activeColaboradorRecord) return [];
    return getColaboradorFunctions(activeColaboradorRecord).filter(
      (f) => f.remunerationType === 'hora' || f.remunerationType === 'diaria'
    );
  }, [activeColaboradorRecord]);

  useEffect(() => {
    setSelectedFuncaoId(variableFunctions[0]?.id || '');
  }, [activeColaboradorRecord?.id, variableFunctions]);

  const effectiveSubject = useMemo(() => {
    if (isManager && selectedColabId) {
      const picked = colaboradores.find((c) => c.id === selectedColabId);
      if (picked) {
        return {
          id: picked.id,
          name: picked.name,
          jobTitle: picked.jobTitle,
          department: picked.department,
          avatar: picked.avatar,
        };
      }
    }
    if (matchedCollaborator) {
      return {
        id: matchedCollaborator.id,
        name: matchedCollaborator.name,
        jobTitle: matchedCollaborator.jobTitle,
        department: matchedCollaborator.department,
        avatar: matchedCollaborator.avatar || currentUser.avatar,
      };
    }
    return {
      id: currentUser.colaboradorId || currentUser.id,
      name: currentUser.name,
      jobTitle:
        currentUser.role === 'master'
          ? 'Administrador do Sistema'
          : currentUser.role === 'socio'
          ? 'Sócio(a)'
          : currentUser.role === 'diretor'
          ? 'Diretor(a)'
          : currentUser.role === 'secretaria'
          ? 'Secretaria Escolar'
          : currentUser.role === 'professor'
          ? 'Professor(a)'
          : currentUser.role === 'instrutor'
          ? 'Instrutor(a)'
          : currentUser.role === 'freelancer'
          ? 'Freelancer'
          : currentUser.role === 'comercial'
          ? 'Consultor Comercial'
          : 'Equipe Escolar',
      department: 'Escola',
      avatar: currentUser.avatar,
    };
  }, [currentUser, isManager, selectedColabId, colaboradores, matchedCollaborator]);

  const geofence = schoolInfo.pontoGeofence;
  const distanceMeters = useMemo(() => {
    if (!coords || !geofence || !geofence.enabled) return null;
    return calculateDistanceMeters(
      coords.latitude,
      coords.longitude,
      geofence.latitude,
      geofence.longitude
    );
  }, [coords, geofence]);

  const isInsideGeofence = useMemo(() => {
    if (!geofence?.enabled) return true;
    if (distanceMeters === null) return false;
    return distanceMeters <= (geofence.radiusMeters || 150);
  }, [geofence, distanceMeters]);

  const refreshGpsLocation = async (silent = false): Promise<GeoCoordinates | null> => {
    setGpsLoading(true);
    setGpsError(null);
    try {
      const pos = await getCurrentBrowserPosition(10000);
      setCoords(pos);
      if (!silent) {
        toast.success('Localização GPS atualizada!');
      }
      return pos;
    } catch (err: any) {
      const msg = err?.message || 'Erro ao obter GPS.';
      setGpsError(msg);
      if (!silent) {
        toast.error(msg);
      }
      return null;
    } finally {
      setGpsLoading(false);
    }
  };

  useEffect(() => {
    void refreshGpsLocation(true);
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingPasskeys(true);
    listMyPasskeys()
      .then((list) => {
        if (active) setPasskeys(list);
      })
      .catch(() => {
        // Ignore when offline or not configured
      })
      .finally(() => {
        if (active) setLoadingPasskeys(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser.id]);

  const todayStr = now.toISOString().split('T')[0];
  const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;

  const myPontos = useMemo(() => {
    return (pontos || [])
      .filter((p) => {
        if (p.colaboradorId === effectiveSubject.id) return true;
        return (
          (p.colaboradorNome || '').trim().toLowerCase() ===
          effectiveSubject.name.trim().toLowerCase()
        );
      })
      .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`));
  }, [pontos, effectiveSubject]);

  const openPonto = useMemo(
    () => myPontos.find((p) => p.status === 'em_andamento') || null,
    [myPontos]
  );

  const openPausa = useMemo(
    () => (openPonto?.pausas || []).find((pa) => !pa.endTime) || null,
    [openPonto]
  );

  const myAdjustments = useMemo(() => {
    return (pontoAdjustments || []).filter(
      (adj) =>
        adj.colaboradorId === effectiveSubject.id ||
        (adj.userId && adj.userId === currentUser.id) ||
        (adj.colaboradorNome || '').trim().toLowerCase() ===
          effectiveSubject.name.trim().toLowerCase()
    );
  }, [pontoAdjustments, effectiveSubject, currentUser.id]);

  const todayPontos = useMemo(
    () => myPontos.filter((p) => p.date === todayStr),
    [myPontos, todayStr]
  );

  const primaryTodayPonto = useMemo(
    () => openPonto || todayPontos[0] || null,
    [openPonto, todayPontos]
  );

  const expectedDailyMin = useMemo(
    () => computeExpectedDailyWorkloadMinutes(activeColaboradorRecord),
    [activeColaboradorRecord]
  );

  const hourBankMinutes = useMemo(() => {
    if (activeColaboradorRecord?.hourBankMinutes !== undefined) {
      return activeColaboradorRecord.hourBankMinutes;
    }
    return myPontos
      .filter((p) => p.status !== 'em_andamento')
      .reduce((acc, p) => {
        const expected = p.expectedWorkloadMinutes ?? expectedDailyMin;
        const ov = p.overtimeMinutes !== undefined ? p.overtimeMinutes : p.durationMinutes - expected;
        return acc + ov;
      }, 0);
  }, [activeColaboradorRecord, myPontos, expectedDailyMin]);

  const myDocuments = useMemo(() => {
    const normName = effectiveSubject.name.trim().toLowerCase();
    return (employeeDocuments || [])
      .filter(
        (d) =>
          d.colaboradorId === effectiveSubject.id ||
          (normName && (d.colaboradorNome || '').trim().toLowerCase() === normName)
      )
      .sort((a, b) => (b.sentAt || '').localeCompare(a.sentAt || ''));
  }, [employeeDocuments, effectiveSubject]);

  const pendingSignDocsCount = useMemo(
    () => myDocuments.filter((d) => d.requiresSignature && d.status !== 'Assinado').length,
    [myDocuments]
  );

  const todayLunchSummary = useMemo(
    () => (primaryTodayPonto ? extractLunchTimesFromPonto(primaryTodayPonto) : {}),
    [primaryTodayPonto]
  );

  const liveTodayMetrics = useMemo(() => {
    if (!primaryTodayPonto) return null;
    const targetEnd =
      primaryTodayPonto.status === 'em_andamento'
        ? currentHHMM
        : primaryTodayPonto.realEndTime || primaryTodayPonto.expectedEndTime;
    const calc = computePontoDurations({
      startTime: primaryTodayPonto.startTime,
      endTime: targetEnd,
      pausas: primaryTodayPonto.pausas,
      lunchStart: todayLunchSummary.lunchStart,
      lunchEnd: todayLunchSummary.lunchEnd,
      discountMinutes: primaryTodayPonto.discountMinutes || 0,
      expectedWorkloadMinutes: primaryTodayPonto.expectedWorkloadMinutes ?? expectedDailyMin,
    });
    return {
      ...calc,
      netDisplay:
        primaryTodayPonto.status === 'em_andamento'
          ? calc.netDurationMinutes
          : primaryTodayPonto.durationMinutes,
      overtimeDisplay:
        primaryTodayPonto.status === 'em_andamento'
          ? calc.overtimeMinutes
          : primaryTodayPonto.overtimeMinutes ?? calc.overtimeMinutes,
    };
  }, [primaryTodayPonto, currentHHMM, todayLunchSummary, expectedDailyMin]);

  const verifyGeofenceOrPromptAdjustment = async (
    intendedType: 'abertura' | 'fechamento',
    pontoToClose?: PontoRecord
  ): Promise<{
    allowed: boolean;
    pos?: GeoCoordinates;
    dist?: number;
    locName: string;
    locStatus: PontoRecord['locationStatus'];
  }> => {
    const pos = await refreshGpsLocation(true);

    if (!geofence || !geofence.enabled) {
      if (pos) {
        return {
          allowed: true,
          pos,
          locName: `GPS (${pos.latitude.toFixed(5)}, ${pos.longitude.toFixed(5)})`,
          locStatus: 'GPS Registrado',
        };
      }
      return {
        allowed: true,
        locName: schoolInfo.address || 'Sede da Escola (GPS opcional)',
        locStatus: 'Sem Localização',
      };
    }

    if (!pos) {
      setAdjType(intendedType);
      setAdjDate(pontoToClose?.date || todayStr);
      if (intendedType === 'abertura') setAdjStartTime(currentHHMM);
      else {
        setAdjStartTime(pontoToClose?.startTime || '08:00');
        setAdjEndTime(currentHHMM);
      }
      setAdjTargetPontoId(pontoToClose?.id);
      setAdjReason('Não foi possível validar o GPS no aparelho. Solicito ajuste manual ao Administrador.');
      setShowAdjustmentForm(true);
      toast.error(
        'Para bater o ponto na escola, ative o GPS ou envie a solicitação de ajuste ao Administrador abaixo.'
      );
      return {
        allowed: false,
        locName: 'GPS indisponível',
        locStatus: 'Sem Localização',
      };
    }

    const dist = calculateDistanceMeters(
      pos.latitude,
      pos.longitude,
      geofence.latitude,
      geofence.longitude
    );
    const maxRadius = geofence.radiusMeters || 150;

    if (dist > maxRadius) {
      setAdjType(intendedType);
      setAdjDate(pontoToClose?.date || todayStr);
      if (intendedType === 'abertura') setAdjStartTime(currentHHMM);
      else {
        setAdjStartTime(pontoToClose?.startTime || '08:00');
        setAdjEndTime(currentHHMM);
      }
      setAdjTargetPontoId(pontoToClose?.id);
      setAdjReason(
        `Localização atual a ${formatDistanceLabel(dist)} da escola (limite permitido: ${maxRadius} m). Solicito validação do Administrador.`
      );
      setShowAdjustmentForm(true);
      toast.error(
        `Você está a ${formatDistanceLabel(dist)} da escola (limite: ${maxRadius} m). O ponto automático só é permitido na escola — envie uma solicitação ao Administrador.`
      );
      return {
        allowed: false,
        pos,
        dist,
        locName: `Fora da escola (${formatDistanceLabel(dist)})`,
        locStatus: 'Local Externo',
      };
    }

    return {
      allowed: true,
      pos,
      dist,
      locName: `${geofence.addressLabel || schoolInfo.name} (${formatDistanceLabel(dist)})`,
      locStatus: 'Escola Confirmada',
    };
  };

  const handleAbrirPonto = async () => {
    if (!subjectPontoEnabled) {
      toast.warning(`${effectiveSubject.name} está dispensado(a) de registro de ponto.`);
      return;
    }
    if (openPonto) {
      toast.warning('Você já possui um ponto em aberto hoje.');
      return;
    }
    const check = await verifyGeofenceOrPromptAdjustment('abertura');
    if (!check.allowed) return;

    const chosenFn =
      variableFunctions.length > 0
        ? variableFunctions.find((f) => f.id === selectedFuncaoId) || variableFunctions[0]
        : null;

    onRegistrarPonto({
      colaboradorId: effectiveSubject.id,
      colaboradorNome: effectiveSubject.name,
      date: todayStr,
      tipo: 'escola_presencial',
      startTime: currentHHMM,
      expectedEndTime: '18:00',
      durationMinutes: 0,
      status: 'em_andamento',
      discountMinutes: 0,
      latitude: check.pos?.latitude,
      longitude: check.pos?.longitude,
      locationName: check.locName,
      locationStatus: check.locStatus,
      ...(chosenFn ? { funcaoId: chosenFn.id, funcaoTitle: chosenFn.title } : {}),
      notes: `Ponto aberto pelo Portal do Time às ${currentHHMM}${
        chosenFn ? ` • Função: ${chosenFn.title}` : ''
      }.`,
    });
    toast.success(
      `Ponto aberto às ${currentHHMM}${chosenFn ? ` (${chosenFn.title})` : ''}! (${check.locName})`
    );
  };

  const handleFecharPonto = async () => {
    if (!openPonto) return;
    if (openPausa) {
      toast.warning('Encerre sua pausa em andamento antes de fechar o expediente.');
      return;
    }
    const check = await verifyGeofenceOrPromptAdjustment('fechamento', openPonto);
    if (!check.allowed) return;

    onFecharPonto(
      openPonto.id,
      currentHHMM,
      `${openPonto.notes ? openPonto.notes + ' | ' : ''}Ponto fechado às ${currentHHMM} (${check.locName}).`
    );
    toast.success(`Ponto encerrado às ${currentHHMM}!`);
  };

  const handleSubmitAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjReason.trim()) {
      toast.error('Descreva o motivo para enviar a solicitação ao Administrador.');
      return;
    }

    onSubmitPontoAdjustment({
      pontoId: adjTargetPontoId,
      colaboradorId: effectiveSubject.id,
      colaboradorNome: effectiveSubject.name,
      userId: currentUser.id,
      date: adjDate,
      requestType: adjType,
      requestedStartTime: adjStartTime || undefined,
      requestedEndTime: adjType === 'abertura' ? undefined : adjEndTime || undefined,
      reason: adjReason.trim(),
      latitude: coords?.latitude,
      longitude: coords?.longitude,
      distanceMeters: distanceMeters ?? undefined,
      locationNote: coords
        ? `GPS (${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)})${
            distanceMeters !== null ? ` • ${formatDistanceLabel(distanceMeters)} da escola` : ''
          }`
        : 'Sem sinal de GPS no momento do pedido',
    });

    toast.success('Solicitação enviada ao Administrador para análise e ajuste do ponto!');
    setAdjReason('');
    setAdjTargetPontoId(undefined);
    setShowAdjustmentForm(false);
  };

  const handleEnableBiometrics = async () => {
    setBioError(null);
    setRegisteringBio(true);
    try {
      const res = await registerDeviceBiometrics(
        deviceLabel.trim() || 'Celular / Notebook do Colaborador'
      );
      setPasskeys(res.passkeys);
      setDeviceLabel('');
      toast.success(res.message);
    } catch (err: any) {
      const msg = err?.message || 'Não foi possível cadastrar biometria.';
      setBioError(msg);
      toast.error(msg);
    } finally {
      setRegisteringBio(false);
    }
  };

  const handleOpenPreviewDoc = async (doc: EmployeeDocumentRecord, signedVersion = false) => {
    if (!signedVersion && doc.status === 'Pendente') {
      onMarkDocumentViewed?.(doc.id);
    }
    const rawUrl = signedVersion && doc.signedFileUrl ? doc.signedFileUrl : doc.fileUrl;
    const resolved = await resolveMediaUrl(rawUrl);
    setPreviewSignedMode(signedVersion);
    setPreviewResolvedUrl(resolved || rawUrl);
    setPreviewDoc(doc);
  };

  const handleDownloadEmployeeDoc = async (doc: EmployeeDocumentRecord, preferSigned = true) => {
    const useSigned = preferSigned && Boolean(doc.signedFileUrl);
    const res = await downloadFileSmart({
      fileUrl: useSigned ? doc.signedFileUrl : doc.fileUrl,
      downloadUrl: useSigned ? doc.signedDownloadUrl : doc.downloadUrl,
      driveFileId: useSigned ? doc.signedDriveFileId : doc.driveFileId,
      fileName: useSigned ? doc.signedFileName || `${doc.title} - Assinado.pdf` : doc.fileName,
    });
    if (res.ok) {
      toast.success(res.message || 'Download iniciado!');
    } else {
      toast.error(res.message || 'Não foi possível baixar o documento.');
    }
  };

  const handleExecuteSignDocument = async (signatureDataUrl: string) => {
    if (!signTargetDoc || !onSignEmployeeDocument) return;
    setSigningBusy(true);
    const toastId = toast.loading('Aplicando assinatura digital no documento...');
    try {
      const stamped = await stampSignatureOnEmployeeDocument({
        fileUrl: signTargetDoc.fileUrl,
        fileName: signTargetDoc.fileName,
        mimeType: signTargetDoc.mimeType,
        signatureDataUrl,
        signerName: effectiveSubject.name,
        signerCpf: activeColaboradorRecord?.cpf,
        schoolName: schoolInfo.name,
      });

      const signedPdfFile = new File([stamped.signedBlob], stamped.signedFileName, {
        type: 'application/pdf',
      });
      const saved = await saveMediaOfflineFirst(signedPdfFile, 'documentos', {
        customName: stamped.signedFileName,
        patchTarget: {
          collection: 'rhDocuments',
          recordId: signTargetDoc.id,
          field: 'signedFileUrl',
          downloadField: 'signedDownloadUrl',
          driveFileIdField: 'signedDriveFileId',
        },
      });

      onSignEmployeeDocument(signTargetDoc.id, {
        signedByName: effectiveSubject.name,
        signedAt: stamped.signedAtIso,
        signedFileName: stamped.signedFileName,
        signedFileUrl: saved.url,
        signedDownloadUrl: saved.downloadUrl,
        signedDriveFileId: saved.driveFileId,
        signatureDataUrl,
        signatureHash: stamped.signatureHash,
      });

      toast.dismiss(toastId);
      toast.success(`Documento "${signTargetDoc.title}" assinado com sucesso!`);
      setSignTargetDoc(null);
    } catch (err: any) {
      toast.dismiss(toastId);
      toast.error(err?.message || 'Erro ao assinar documento.');
    } finally {
      setSigningBusy(false);
    }
  };

  const standalonePontoUrl = buildPortalInstallUrl('ponto', { includeGas: false });

  return (
    <div className="space-y-4 sm:space-y-6 max-w-6xl mx-auto">
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 text-white rounded-3xl p-4 sm:p-6 shadow-lg border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <Clock className="w-4 h-4 shrink-0" />
            <span>Portal do Time • Ponto Eletrônico Oficial</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            Olá, {effectiveSubject.name}
          </h1>
          <p className="text-xs text-slate-300">
            {effectiveSubject.jobTitle} • {schoolInfo.name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isManager && colaboradores.length > 0 && (
            <select
              value={selectedColabId}
              onChange={(e) => setSelectedColabId(e.target.value)}
              className="px-3 py-2 bg-slate-800 border border-slate-700 text-white rounded-xl text-xs font-semibold max-w-full sm:max-w-60"
              aria-label="Selecionar colaborador"
            >
              <option value="">Meu Usuário ({currentUser.name})</option>
              {colaboradores.map((c) => {
                const exempt = !isColaboradorPontoEnabled(c);
                return (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.jobTitle}){exempt ? ' • Sem ponto' : ''}
                  </option>
                );
              })}
            </select>
          )}

          {onOpenInstallModal && (
            <button
              type="button"
              onClick={onOpenInstallModal}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Instalar App do Ponto</span>
            </button>
          )}

          <a
            href={standalonePontoUrl}
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white border border-white/15 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Abrir Separado</span>
          </a>

          {isManager && onOpenAdminRH && (
            <button
              type="button"
              onClick={onOpenAdminRH}
              className="px-3.5 py-2 bg-indigo-600/80 hover:bg-indigo-600 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Configurar Local / RH</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Grid: Clock + Punch Controls | GPS Geofence + Biometrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Left: Live Clock & Actions */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Horário Oficial do Sistema
              </span>
              <p className="text-3xl sm:text-4xl font-black font-mono tabular-nums text-slate-900 mt-0.5">
                {now.toLocaleTimeString('pt-BR')}
              </p>
              <p className="text-xs text-slate-500 capitalize">
                {now.toLocaleDateString('pt-BR', {
                  weekday: 'long',
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
            </div>

            <div className="flex flex-col items-start sm:items-end gap-1.5">
              {openPonto ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Jornada Aberta às {openPonto.startTime}</span>
                </span>
              ) : !subjectPontoEnabled ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-100 text-violet-800 text-xs font-bold">
                  <ShieldOff className="w-3.5 h-3.5" />
                  <span>Dispensado de Ponto</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
                  <span>Ponto Aguardando Abertura</span>
                </span>
              )}

              {openPausa && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                  <Coffee className="w-3 h-3" />
                  <span>Em pausa ({openPausa.tipo}) desde {openPausa.startTime}</span>
                </span>
              )}
            </div>
          </div>

          {/* Primary Punch Actions */}
          {!openPonto ? (
            !subjectPontoEnabled ? (
              <div className="p-4 sm:p-5 rounded-2xl bg-violet-50/80 border border-violet-200 space-y-2.5">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-violet-100 text-violet-700 shrink-0">
                    <ShieldOff className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 text-xs text-violet-950">
                    <p className="font-bold text-sm">
                      {effectiveSubject.name} está dispensado(a) de registro de ponto
                    </p>
                    <p className="text-violet-800 leading-relaxed">
                      {subjectIsPureSocio
                        ? 'A função Sócio(a) é isenta de bater ponto automaticamente.'
                        : subjectIsSocio
                        ? 'Sócio(a) com acúmulo de função fica dispensado(a) de ponto por padrão. Se quiser registrar horas ou diárias extras, ative o botão de ponto no cadastro em Time / RH.'
                        : 'O registro de ponto está desabilitado no cadastro deste colaborador (ex.: Diretor/Proprietário). Para ativar, ajuste a chave de ponto no cadastro em Time / RH.'}
                    </p>
                  </div>
                </div>
                {isManager && onOpenAdminRH && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={onOpenAdminRH}
                      className="px-3.5 py-1.5 bg-violet-700 hover:bg-violet-800 text-white rounded-xl text-xs font-semibold transition"
                    >
                      Gerenciar no Time / RH
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {variableFunctions.length >= 2 && (
                  <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-2xl space-y-1.5 text-xs">
                    <label className="font-bold text-indigo-950 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Função referente a este ponto</span>
                    </label>
                    <select
                      value={selectedFuncaoId}
                      onChange={(e) => setSelectedFuncaoId(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl font-semibold text-slate-800"
                    >
                      {variableFunctions.map((fn) => {
                        const meta = REMUNERACAO_TIPO_LABELS[fn.remunerationType];
                        return (
                          <option key={fn.id} value={fn.id}>
                            {fn.title} — {meta.short} (R$ {fn.amount.toFixed(2)}
                            {meta.unit})
                          </option>
                        );
                      })}
                    </select>
                    <p className="text-[11px] text-indigo-700">
                      Assim a remuneração desta função é somada separadamente no fechamento mensal.
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  disabled={gpsLoading}
                  onClick={handleAbrirPonto}
                  className="w-full py-4 px-5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-2xl font-black text-sm sm:text-base shadow-md flex items-center justify-center gap-2.5 transition"
                >
                  <Play className="w-5 h-5" />
                  <span>{gpsLoading ? 'Validando GPS...' : 'Bater Entrada / Abrir Ponto'}</span>
                </button>
              </div>
            )
          ) : (
            <div className="space-y-3">
              <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-2xl text-xs text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="font-bold">
                    Entrada registrada em {openPonto.locationName || 'Escola'}
                    {openPonto.funcaoTitle ? ` • ${openPonto.funcaoTitle}` : ''}
                  </p>
                  <p className="text-[11px] text-emerald-800">
                    Início: <strong className="font-mono">{openPonto.startTime}</strong>
                    {openPonto.pausas && openPonto.pausas.length > 0
                      ? ` • ${openPonto.pausas.length} pausa(s) registrada(s)`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {openPausa ? (
                  <button
                    type="button"
                    onClick={() => {
                      onFinalizarPausa(openPonto.id, openPausa.id);
                      toast.success(
                        openPausa.tipo === 'Almoço'
                          ? `Retorno do almoço registrado às ${currentHHMM}!`
                          : `Pausa (${openPausa.tipo}) encerrada!`
                      );
                    }}
                    className="py-3.5 px-4 bg-amber-500 hover:bg-amber-600 text-white rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <Utensils className="w-4 h-4" />
                    <span>
                      {openPausa.tipo === 'Almoço'
                        ? 'Retornar do Almoço'
                        : `Encerrar Pausa (${openPausa.tipo})`}
                    </span>
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {!todayLunchSummary.lunchStart ? (
                      <button
                        type="button"
                        onClick={() => {
                          onIniciarPausa(openPonto.id, 'Almoço', 'Intervalo de almoço');
                          toast.success(`Início de almoço registrado às ${currentHHMM}!`);
                        }}
                        className="py-3.5 px-3 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <Utensils className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Almoçar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setPausaTipo('Lanche');
                          setShowPausaBox((prev) => !prev);
                        }}
                        className="py-3.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <Coffee className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Outra Pausa</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setPausaTipo(todayLunchSummary.lunchStart ? 'Serviço Externo' : 'Lanche');
                        setShowPausaBox((prev) => !prev);
                      }}
                      className="py-3.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition"
                    >
                      <Coffee className="w-4 h-4 text-slate-600 shrink-0" />
                      <span>Pausas</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={gpsLoading}
                  onClick={handleFecharPonto}
                  className="py-3.5 px-4 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition"
                >
                  <Square className="w-4 h-4" />
                  <span>{gpsLoading ? 'Validando GPS...' : 'Finalizar Expediente (Saída)'}</span>
                </button>
              </div>

              {showPausaBox && !openPausa && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      value={pausaTipo}
                      onChange={(e) => setPausaTipo(e.target.value as PontoPausa['tipo'])}
                      className="px-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold"
                    >
                      <option value="Almoço">Almoço / Intervalo</option>
                      <option value="Lanche">Lanche / Café</option>
                      <option value="Médico">Médico / Saúde</option>
                      <option value="Serviço Externo">Serviço Externo</option>
                      <option value="Outros">Outros</option>
                    </select>
                    <input
                      type="text"
                      value={pausaMotivo}
                      onChange={(e) => setPausaMotivo(e.target.value)}
                      placeholder="Observação rápida (opcional)"
                      className="px-3 py-2 bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPausaBox(false)}
                      className="px-3 py-1.5 text-slate-600 hover:bg-slate-200 rounded-lg font-semibold"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onIniciarPausa(openPonto.id, pausaTipo, pausaMotivo.trim());
                        setShowPausaBox(false);
                        setPausaMotivo('');
                        toast.success(`Pausa (${pausaTipo}) iniciada!`);
                      }}
                      className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold"
                    >
                      Confirmar Pausa
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Detalhes do Ponto de Hoje (Espelho Instantâneo estilo pontoHM) */}
          {primaryTodayPonto && liveTodayMetrics && (
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Ponto de Hoje ({new Date(todayStr + 'T00:00:00').toLocaleDateString('pt-BR')})</span>
                </span>
                <span
                  className={`font-mono font-bold text-[11px] px-2 py-0.5 rounded-full ${
                    liveTodayMetrics.overtimeDisplay >= 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  Saldo Dia: {formatSignedMinutesHM(liveTodayMetrics.overtimeDisplay)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                <div className="p-2 bg-white rounded-xl border border-slate-200/80">
                  <span className="text-slate-400 block text-[10px]">Entrada</span>
                  <strong className="font-mono text-slate-900">{primaryTodayPonto.startTime}</strong>
                </div>
                <div className="p-2 bg-white rounded-xl border border-slate-200/80">
                  <span className="text-slate-400 block text-[10px]">Início Almoço</span>
                  <strong className="font-mono text-slate-900">
                    {todayLunchSummary.lunchStart || '—'}
                  </strong>
                </div>
                <div className="p-2 bg-white rounded-xl border border-slate-200/80">
                  <span className="text-slate-400 block text-[10px]">Fim Almoço</span>
                  <strong className="font-mono text-slate-900">
                    {todayLunchSummary.lunchEnd || (openPausa?.tipo === 'Almoço' ? 'Em pausa...' : '—')}
                  </strong>
                </div>
                <div className="p-2 bg-white rounded-xl border border-slate-200/80">
                  <span className="text-slate-400 block text-[10px]">Saída</span>
                  <strong className="font-mono text-slate-900">
                    {primaryTodayPonto.realEndTime || (primaryTodayPonto.status === 'em_andamento' ? 'Aberto' : '--:--')}
                  </strong>
                </div>
                <div className="p-2 bg-white rounded-xl border border-slate-200/80 col-span-2 sm:col-span-1">
                  <span className="text-slate-400 block text-[10px]">Líquido</span>
                  <strong className="font-mono text-indigo-700">
                    {formatMinutesHM(liveTodayMetrics.netDisplay)}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* Request Admin Adjustment (only when ponto is enabled or there is an open ponto) */}
          {(subjectPontoEnabled || openPonto) && (
            <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">
                Esqueceu de bater, ficou sem GPS ou está fora da escola a trabalho?
              </p>
              <button
                type="button"
                onClick={() => {
                  setAdjType(openPonto ? 'fechamento' : 'abertura');
                  setAdjDate(openPonto?.date || todayStr);
                  setAdjStartTime(openPonto?.startTime || '08:00');
                  setAdjEndTime(currentHHMM);
                  setAdjTargetPontoId(openPonto?.id);
                  setShowAdjustmentForm((prev) => !prev);
                }}
                className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition shrink-0"
              >
                <FileEdit className="w-3.5 h-3.5" />
                <span>Solicitar Ajuste ao Administrador</span>
              </button>
            </div>
          )}
        </div>

        {/* Right: GPS Perimeter Status & Biometrics Enrollment */}
        <div className="lg:col-span-5 space-y-4">
          {/* GPS Fence Status Card */}
          <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-indigo-600" />
                <span>Cerca GPS da Escola</span>
              </h2>
              <button
                type="button"
                onClick={() => void refreshGpsLocation(false)}
                disabled={gpsLoading}
                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold flex items-center gap-1 transition"
              >
                <RefreshCw className={`w-3 h-3 ${gpsLoading ? 'animate-spin' : ''}`} />
                <span>Atualizar GPS</span>
              </button>
            </div>

            {!geofence?.enabled ? (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-600 space-y-1">
                <p className="font-semibold text-slate-800">
                  Cerca GPS obrigatória ainda não ativada pelo Administrador.
                </p>
                <p className="text-[11px]">
                  Quando o Administrador marcar o endereço da escola no módulo Time / RH, o ponto passará a validar a distância exata automaticamente.
                </p>
              </div>
            ) : gpsError ? (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>GPS indisponível no momento</span>
                </p>
                <p className="text-[11px]">{gpsError}</p>
              </div>
            ) : coords && distanceMeters !== null ? (
              <div
                className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                  isInsideGeofence
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="flex items-center gap-1.5">
                    <Navigation className="w-4 h-4" />
                    {isInsideGeofence
                      ? 'Dentro do perímetro da escola'
                      : 'Fora do perímetro permitido'}
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatDistanceLabel(distanceMeters)}
                  </span>
                </div>
                <p className="text-[11px] opacity-85">
                  Local autorizado: <strong>{geofence.addressLabel || schoolInfo.address}</strong> • Raio máx.:{' '}
                  <strong>{geofence.radiusMeters} m</strong>
                </p>
                {!isInsideGeofence && (
                  <p className="text-[11px] font-semibold">
                    Aproximar-se da escola para bater o ponto ou enviar solicitação ao Administrador.
                  </p>
                )}
              </div>
            ) : (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-500">
                Obtendo coordenadas atuais...
              </div>
            )}
          </div>

          {/* Banco de Horas Card (espelho de user.html do pontoHM) */}
          <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    hourBankMinutes >= 0
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {hourBankMinutes >= 0 ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : (
                    <TrendingDown className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <h2 className="font-bold text-sm text-slate-900">Meu Banco de Horas</h2>
                  <p className="text-[11px] text-slate-500">
                    Carga diária base: <strong className="font-mono">{formatMinutesHM(expectedDailyMin)}</strong>
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span
                  className={`text-lg font-black font-mono tabular-nums ${
                    hourBankMinutes >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {formatSignedMinutesHM(hourBankMinutes)}
                </span>
                <button
                  type="button"
                  onClick={() => setShowHourBankDetails((v) => !v)}
                  className="block ml-auto text-[11px] font-bold text-indigo-600 hover:underline"
                >
                  {showHourBankDetails ? 'Ocultar detalhes' : 'Ver saldo por dia'}
                </button>
              </div>
            </div>

            {showHourBankDetails && (
              <div className="pt-2 border-t border-slate-100 space-y-1.5 max-h-48 overflow-y-auto subtle-scrollbar text-[11px]">
                {myPontos.filter((p) => p.status !== 'em_andamento').length === 0 ? (
                  <p className="text-slate-400 text-center py-2">
                    Nenhum turno finalizado para compor saldo diário ainda.
                  </p>
                ) : (
                  myPontos
                    .filter((p) => p.status !== 'em_andamento')
                    .slice(0, 15)
                    .map((p) => {
                      const expected = p.expectedWorkloadMinutes ?? expectedDailyMin;
                      const ov =
                        p.overtimeMinutes !== undefined
                          ? p.overtimeMinutes
                          : p.durationMinutes - expected;
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70"
                        >
                          <span className="font-semibold text-slate-700">
                            {new Date(p.date + 'T00:00:00').toLocaleDateString('pt-BR')} •{' '}
                            <span className="font-mono text-slate-500">
                              {formatMinutesHM(p.durationMinutes)}
                            </span>
                          </span>
                          <span
                            className={`font-mono font-bold ${
                              ov >= 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {formatSignedMinutesHM(ov)}
                          </span>
                        </div>
                      );
                    })
                )}
              </div>
            )}
          </div>

          {/* Device Biometrics Card */}
          <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Fingerprint className="w-4 h-4 text-emerald-600" />
                <span>Biometria do Celular / Dispositivo</span>
              </h2>
              <span className="text-[11px] font-mono text-slate-400">
                {passkeys.length} ativa(s)
              </span>
            </div>

            <p className="text-[11px] text-slate-600 leading-relaxed">
              Habilite sua digital ou reconhecimento facial para entrar no Portal do Ponto sem precisar digitar a senha toda vez neste aparelho.
            </p>

            {!isWebAuthnSupported() && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800">
                Navegador sem suporte a WebAuthn/Biometria ou bloqueado nesta janela. Use o link{' '}
                <strong>Abrir Separado</strong> ou instale o app no celular.
              </div>
            )}

            {bioError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-700">
                {bioError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={deviceLabel}
                onChange={(e) => setDeviceLabel(e.target.value)}
                placeholder="Nome do aparelho (ex: Meu Celular)"
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
              <button
                type="button"
                onClick={handleEnableBiometrics}
                disabled={registeringBio}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition shrink-0"
              >
                <Fingerprint className="w-4 h-4 text-emerald-400" />
                <span>{registeringBio ? 'Lendo digital...' : 'Ativar Biometria'}</span>
              </button>
            </div>

            {!loadingPasskeys && passkeys.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {passkeys.map((pk) => (
                  <div
                    key={pk.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 truncate">{pk.label}</p>
                      <p className="text-[10px] text-slate-400 font-mono">
                        Ativada em {new Date(pk.createdAt).toLocaleDateString('pt-BR')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const updated = await deleteMyPasskey(pk.id);
                        setPasskeys(updated);
                        toast.success('Biometria removida deste aparelho.');
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition"
                      title="Remover biometria"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Adjustment Request Form (shown when clicked or when GPS blocks punch) */}
      {showAdjustmentForm && (
        <form
          onSubmit={handleSubmitAdjustment}
          className="bg-white rounded-3xl border-2 border-amber-300 p-4 sm:p-6 shadow-sm space-y-4 text-xs"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-amber-100">
            <div className="flex items-center gap-2 text-amber-800">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Solicitar Ajuste de Ponto ao Administrador
                </h3>
                <p className="text-[11px] text-slate-500">
                  O Administrador receberá sua justificativa para validar e registrar/corrigir o ponto no sistema.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAdjustmentForm(false)}
              className="text-slate-400 hover:text-slate-700 font-bold px-2 py-1"
            >
              Fechar
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Tipo de Ajuste *</label>
              <select
                value={adjType}
                onChange={(e) => setAdjType(e.target.value as PontoAdjustmentRequest['requestType'])}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold"
              >
                {Object.entries(REQUEST_TYPE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Data *</label>
              <input
                type="date"
                required
                value={adjDate}
                onChange={(e) => setAdjDate(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Entrada</label>
                <input
                  type="time"
                  value={adjStartTime}
                  onChange={(e) => setAdjStartTime(e.target.value)}
                  className="w-full px-2.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                />
              </div>
              {adjType !== 'abertura' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Saída</label>
                  <input
                    type="time"
                    value={adjEndTime}
                    onChange={(e) => setAdjEndTime(e.target.value)}
                    className="w-full px-2.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                  />
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Motivo / Justificativa para o Administrador *
            </label>
            <textarea
              rows={3}
              required
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="Ex: Esqueci de fechar o ponto às 17:00 ao sair da escola, ou precisei fazer atendimento externo..."
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdjustmentForm(false)}
              className="px-4 py-2 border border-slate-300 rounded-xl font-semibold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold flex items-center gap-1.5 transition"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Enviar Pedido ao Administrador</span>
            </button>
          </div>
        </form>
      )}

      {/* Adjustment Requests History */}
      {myAdjustments.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-amber-600" />
            <span>Minhas Solicitações de Ajuste ({myAdjustments.length})</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {myAdjustments.map((adj) => (
              <div
                key={adj.id}
                className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {new Date(adj.date + 'T00:00:00').toLocaleDateString('pt-BR')} •{' '}
                    {adj.requestType.toUpperCase()}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                      adj.status === 'Aprovado'
                        ? 'bg-emerald-100 text-emerald-800'
                        : adj.status === 'Recusado'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {adj.status === 'Aprovado' && <CheckCircle2 className="w-3 h-3" />}
                    {adj.status === 'Recusado' && <XCircle className="w-3 h-3" />}
                    <span>{adj.status}</span>
                  </span>
                </div>
                <p className="text-slate-600">{adj.reason}</p>
                <div className="text-[11px] font-mono text-slate-500">
                  Solicitado: {adj.requestedStartTime || '--:--'}
                  {adj.requestedEndTime ? ` às ${adj.requestedEndTime}` : ''}
                </div>
                {adj.reviewNotes && (
                  <p className="text-[11px] text-indigo-700 font-medium pt-1 border-t border-slate-200">
                    Gestão ({adj.reviewedBy}): {adj.reviewNotes}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Meus Documentos, Holerites & Assinatura Digital em PDF (espelho de user.html + SignedDocumentService) */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-600" />
              <span>Meus Documentos &amp; Holerites</span>
              {pendingSignDocsCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                  {pendingSignDocsCount} para assinar
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500">
              Visualize holerites, folhas de ponto ou contratos enviados pelo RH e assine digitalmente no próprio PDF.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-slate-500">
            {myDocuments.length} documento(s)
          </span>
        </div>

        {myDocuments.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            Nenhum documento ou holerite enviado para você até o momento.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {myDocuments.map((doc) => (
              <div
                key={doc.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-slate-50/70 transition"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-[10px]">
                      {doc.category}
                    </span>
                    {doc.referenceMonth && (
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono font-bold text-[10px]">
                        {doc.referenceMonth}
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        doc.status === 'Assinado'
                          ? 'bg-emerald-100 text-emerald-800'
                          : doc.status === 'Visualizado'
                          ? 'bg-sky-100 text-sky-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {doc.status}
                    </span>
                  </div>
                  <p className="font-bold text-slate-900 truncate">{doc.title}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    Arquivo: {doc.signedFileName || doc.fileName} • Enviado em{' '}
                    {new Date(doc.sentAt).toLocaleDateString('pt-BR')}
                    {doc.signedAt ? ` • Assinado em ${new Date(doc.signedAt).toLocaleString('pt-BR')}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleOpenPreviewDoc(doc, doc.status === 'Assinado')}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Visualizar</span>
                  </button>

                  {doc.requiresSignature && doc.status !== 'Assinado' && onSignEmployeeDocument && (
                    <button
                      type="button"
                      onClick={() => setSignTargetDoc(doc)}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold inline-flex items-center gap-1.5 shadow-2xs transition"
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      <span>Assinar PDF</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleDownloadEmployeeDoc(doc, true)}
                    className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{doc.status === 'Assinado' ? 'Baixar Assinado' : 'Baixar'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Responsive History: Cards on Mobile, Table on Tablet/Notebook */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm text-slate-900">Meu Histórico de Pontos</h3>
            <p className="text-xs text-slate-500">
              Registros recentes com horário, pausas, saldo diário e confirmação de local
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-slate-500">
            {myPontos.length} registro(s)
          </span>
        </div>

        {myPontos.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Nenhum registro de ponto encontrado ainda.
          </div>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="divide-y divide-slate-100 md:hidden">
              {myPontos.slice(0, 20).map((p) => {
                const expected = p.expectedWorkloadMinutes ?? expectedDailyMin;
                const dayOv =
                  p.status === 'em_andamento'
                    ? null
                    : p.overtimeMinutes !== undefined
                    ? p.overtimeMinutes
                    : p.durationMinutes - expected;
                return (
                  <div key={p.id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        {new Date(p.date + 'T00:00:00').toLocaleDateString('pt-BR')}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          p.status === 'em_andamento'
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.status === 'ajustado_gestor'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {p.status === 'em_andamento'
                          ? 'Em andamento'
                          : p.status === 'ajustado_gestor'
                          ? 'Ajustado Admin'
                          : 'Finalizado'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-mono text-slate-700">
                      <span>
                        {p.startTime} → {p.realEndTime || p.expectedEndTime || '--:--'}
                      </span>
                      <span className="font-bold">
                        {p.status === 'em_andamento'
                          ? 'Aberto'
                          : `${formatMinutesHM(p.durationMinutes)}${
                              dayOv !== null ? ` (${formatSignedMinutesHM(dayOv)})` : ''
                            }`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <MapPin className="w-3 h-3 text-cyan-600 shrink-0" />
                        <span className="truncate">{p.locationName || 'Sede da Escola'}</span>
                      </span>
                      {p.funcaoTitle && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                          {p.funcaoTitle}
                        </span>
                      )}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Tablet & Notebook Table */}
            <div className="hidden md:block overflow-x-auto subtle-scrollbar">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Data</th>
                    <th className="py-3 px-4">Entrada / Saída</th>
                    <th className="py-3 px-4">Localização</th>
                    <th className="py-3 px-4">Pausas</th>
                    <th className="py-3 px-4 text-center">Líquido</th>
                    <th className="py-3 px-4 text-center">Saldo Dia</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {myPontos.slice(0, 30).map((p) => {
                    const expected = p.expectedWorkloadMinutes ?? expectedDailyMin;
                    const dayOv =
                      p.status === 'em_andamento'
                        ? null
                        : p.overtimeMinutes !== undefined
                        ? p.overtimeMinutes
                        : p.durationMinutes - expected;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                          <span>{new Date(p.date + 'T00:00:00').toLocaleDateString('pt-BR')}</span>
                          {p.funcaoTitle && (
                            <span className="block mt-0.5 text-[10px] font-semibold text-indigo-700">
                              {p.funcaoTitle}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                          {p.startTime} → {p.realEndTime || p.expectedEndTime || 'Em aberto...'}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                            <span>{p.locationName || 'Sede da Escola'}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {p.pausas && p.pausas.length > 0
                            ? p.pausas
                                .map((pa) => `${pa.tipo} (${pa.startTime}-${pa.endTime || '...'})`)
                                .join(', ')
                            : 'Sem pausas'}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-slate-900 whitespace-nowrap">
                          {p.status === 'em_andamento'
                            ? 'Em andamento'
                            : formatMinutesHM(p.durationMinutes)}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap font-mono font-bold">
                          {dayOv === null ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <span className={dayOv >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                              {formatSignedMinutesHM(dayOv)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              p.status === 'em_andamento'
                                ? 'bg-emerald-100 text-emerald-800'
                                : p.status === 'ajustado_gestor'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {p.status === 'em_andamento'
                              ? 'Aberto'
                              : p.status === 'ajustado_gestor'
                              ? 'Ajustado Admin'
                              : 'Finalizado'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Modal In-App de Visualização de Documento / Holerite (sem window.open) */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">
                  {previewDoc.title} {previewSignedMode ? '(Versão Assinada)' : ''}
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {previewDoc.category} • {previewSignedMode ? previewDoc.signedFileName : previewDoc.fileName}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {previewDoc.status === 'Assinado' && previewDoc.signedFileUrl && (
                  <button
                    type="button"
                    onClick={() => void handleOpenPreviewDoc(previewDoc, !previewSignedMode)}
                    className="px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-bold"
                  >
                    {previewSignedMode ? 'Ver Original' : 'Ver Assinado'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDownloadEmployeeDoc(previewDoc, previewSignedMode)}
                  className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewDoc(null);
                    setPreviewResolvedUrl('');
                  }}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 p-3 sm:p-4 overflow-auto flex items-center justify-center min-h-[60vh]">
              {!previewResolvedUrl ? (
                <p className="text-xs text-slate-500">Carregando arquivo...</p>
              ) : (previewSignedMode ||
                  previewDoc.mimeType.toLowerCase().includes('pdf') ||
                  previewDoc.fileName.toLowerCase().endsWith('.pdf')) ? (
                <iframe
                  title={previewDoc.title}
                  src={previewResolvedUrl}
                  className="w-full h-[65vh] rounded-xl bg-white border border-slate-200"
                />
              ) : (
                <img
                  src={previewResolvedUrl}
                  alt={previewDoc.title}
                  className="max-w-full max-h-[65vh] rounded-xl shadow-md object-contain bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Assinatura Digital em PDF (espelho de SignedDocumentService) */}
      {signTargetDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto subtle-scrollbar p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-indigo-600">
                <PenTool className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    Assinar Documento Digitalmente
                  </h3>
                  <p className="text-[11px] text-slate-500">{signTargetDoc.title}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={signingBusy}
                onClick={() => setSignTargetDoc(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeColaboradorRecord?.signatureDataUrl && (
              <div className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <img
                    src={activeColaboradorRecord.signatureDataUrl}
                    alt="Assinatura cadastrada"
                    className="h-10 bg-white border border-indigo-200 rounded-lg px-2 py-0.5 object-contain"
                  />
                  <div>
                    <p className="font-bold text-indigo-950">Usar assinatura cadastrada</p>
                    <p className="text-[11px] text-indigo-700">
                      Estampa sua assinatura salva direto no PDF oficial.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={signingBusy}
                  onClick={() =>
                    void handleExecuteSignDocument(activeColaboradorRecord.signatureDataUrl!)
                  }
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl font-bold shrink-0 transition"
                >
                  {signingBusy ? 'Assinando...' : 'Assinar com Salva'}
                </button>
              </div>
            )}

            <DigitalSignaturePad
              signeeName={effectiveSubject.name}
              title="Desenhe sua assinatura com o dedo ou mouse"
              confirmLabel={signingBusy ? 'Gerando PDF Assinado...' : 'Assinar & Gerar PDF'}
              onCancel={() => {
                if (!signingBusy) setSignTargetDoc(null);
              }}
              onConfirm={(sigUrl) => {
                if (!signingBusy) void handleExecuteSignDocument(sigUrl);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
