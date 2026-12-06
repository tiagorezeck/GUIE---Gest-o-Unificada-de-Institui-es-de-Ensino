import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Users,
  Clock,
  AlertTriangle,
  Plus,
  Search,
  CheckCircle2,
  Calendar,
  DollarSign,
  Briefcase,
  UserCheck,
  Edit2,
  Trash2,
  FileText,
  Building,
  TrendingDown,
  Info,
  X,
  Phone,
  Mail,
  Camera,
  Upload,
  MapPin,
  Coffee,
  Check,
  Printer,
  ChevronRight,
  ShieldCheck,
  StopCircle,
  PlayCircle,
  RefreshCw,
  Award,
  ExternalLink,
  Navigation,
  XCircle
} from 'lucide-react';
import { 
  Colaborador, 
  PontoRecord, 
  OcorrenciaRH, 
  ClassItem, 
  CargoRH, 
  PontoPausa,
  PontoAdjustmentRequest,
  SchoolInfo,
  FinancialAccount,
} from '../../types';
import { maskCPF, maskPhone, formatCurrencyBRL } from '../../utils/masks';
import {
  calculateDistanceMeters,
  formatDistanceLabel,
  getCurrentBrowserPosition,
} from '../../utils/geo';
import { toast } from 'sonner';
import { ReciboDocenteModal } from './ReciboDocenteModal';
import { attachPatchTargetToQueuedMedia, saveMediaOfflineFirst } from '../../services/offlineStorage';
import { ResolvedImage } from '../shared/ResolvedImage';
import { DigitalSignaturePad } from '../shared/DigitalSignaturePad';
import { ConfirmDialog } from '../shared/ConfirmDialog';

interface ColaboradoresRHProps {
  colaboradores: Colaborador[];
  pontos: PontoRecord[];
  pontoAdjustments?: PontoAdjustmentRequest[];
  ocorrenciasRH: OcorrenciaRH[];
  cargosRH?: CargoRH[];
  schoolInfo?: SchoolInfo;
  classes: ClassItem[];
  currentUser: { name: string; role: string };
  onAddColaborador: (c: Omit<Colaborador, 'id'>) => Colaborador | void;
  onUpdateColaborador: (id: string, updates: Partial<Colaborador>) => void;
  onDeleteColaborador: (id: string) => void;
  onRegistrarPontoManual: (p: Omit<PontoRecord, 'id'>) => void;
  onAjustarPontoGestor: (
    pontoId: string,
    adjustments: {
      realEndTime?: string;
      discountMinutes?: number;
      discountReason?: string;
      adjustedBy: string;
      notes?: string;
    }
  ) => void;
  onAddOcorrenciaRH: (o: Omit<OcorrenciaRH, 'id'>) => void;
  onUpdateOcorrenciaRH: (id: string, updates: Partial<OcorrenciaRH>) => void;
  onDeleteOcorrenciaRH: (id: string) => void;
  onAddCargoRH?: (c: Omit<CargoRH, 'id'>) => void;
  onUpdateCargoRH?: (id: string, updates: Partial<CargoRH>) => void;
  onDeleteCargoRH?: (id: string) => void;
  onIniciarPausaPonto?: (pontoId: string, tipo: PontoPausa['tipo'], motivo?: string) => void;
  onFinalizarPausaPonto?: (pontoId: string, pausaId: string) => void;
  onFecharPontoColaborador?: (pontoId: string, realEndTime?: string, notes?: string) => void;
  onUpdateSchoolInfo?: (info: Partial<SchoolInfo>) => void;
  onReviewPontoAdjustment?: (
    requestId: string,
    decision: 'Aprovado' | 'Recusado',
    reviewerName: string,
    options?: {
      reviewNotes?: string;
      approvedStartTime?: string;
      approvedEndTime?: string;
      discountMinutes?: number;
    }
  ) => void;
  onOpenStandalonePonto?: () => void;
  financialAccounts?: FinancialAccount[];
  onPostPayrollToFinance?: (
    monthRef: string,
    totalAmount: number,
    description: string,
    contaId?: string
  ) => { ok: boolean; alreadyPosted?: boolean };
}

export const ColaboradoresRH: React.FC<ColaboradoresRHProps> = ({
  colaboradores,
  pontos,
  pontoAdjustments = [],
  ocorrenciasRH,
  cargosRH = [],
  schoolInfo = {
    name: 'GUIE - Sistema Escolar',
    cnpj: '',
    razaoSocial: 'GUIE Educação e Gestão Escolar',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: '',
    directorName: 'Direção Geral',
    pedagogicalCoordinator: 'Coordenação Pedagógica',
  },
  classes,
  currentUser,
  onAddColaborador,
  onUpdateColaborador,
  onDeleteColaborador,
  onRegistrarPontoManual,
  onAjustarPontoGestor,
  onAddOcorrenciaRH,
  onUpdateOcorrenciaRH,
  onDeleteOcorrenciaRH,
  onAddCargoRH,
  onUpdateCargoRH,
  onDeleteCargoRH,
  onIniciarPausaPonto,
  onFinalizarPausaPonto,
  onFecharPontoColaborador,
  onUpdateSchoolInfo,
  onReviewPontoAdjustment,
  onOpenStandalonePonto,
  financialAccounts = [],
  onPostPayrollToFinance,
}) => {
  const [activeTab, setActiveTab] = useState<'colaboradores' | 'pontos' | 'fechamento' | 'ocorrencias' | 'cargos'>('colaboradores');
  const [payrollAccountId, setPayrollAccountId] = useState<string>(
    () => financialAccounts.find((a) => a.type !== 'cartao_credito')?.id || ''
  );
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    variant?: 'danger' | 'warning' | 'default';
    onConfirm: () => void;
  }>({ open: false, title: '', message: '', onConfirm: () => {} });

  // Filtros Colaboradores
  const [searchColab, setSearchColab] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('todos');
  const [regimeFilter, setRegimeFilter] = useState<string>('todos');

  // Modais Colaborador
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingColab, setEditingColab] = useState<Colaborador | null>(null);

  // Form Colaborador
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [cpf, setCpf] = useState('');
  const [rg, setRg] = useState('');
  const [jobTitle, setJobTitle] = useState('Professor de Idiomas');
  const [department, setDepartment] = useState<Colaborador['department']>('Pedagógico');
  const [role, setRole] = useState<Colaborador['role']>('professor');
  const [contractType, setContractType] = useState<Colaborador['contractType']>('Horista');
  const [paymentDay, setPaymentDay] = useState<Colaborador['paymentDay']>('5º dia útil');
  const [pixKey, setPixKey] = useState('');
  const [bankInfo, setBankInfo] = useState('');
  const [baseSalary, setBaseSalary] = useState<string>('');
  const [hourlyRate, setHourlyRate] = useState<string>('50');
  const [weeklyHours, setWeeklyHours] = useState<string>('24');
  const [hireDate, setHireDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [status, setStatus] = useState<Colaborador['status']>('Ativo');
  const [avatar, setAvatar] = useState('');
  const [notes, setNotes] = useState('');
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [signatureEnabled, setSignatureEnabled] = useState(false);
  const [showColabSignPad, setShowColabSignPad] = useState(false);

  // Câmera ao vivo para foto
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modais Ponto & GPS
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [adjustingPonto, setAdjustingPonto] = useState<PontoRecord | null>(null);
  const [adjustRealEndTime, setAdjustRealEndTime] = useState('');
  const [adjustDiscountMinutes, setAdjustDiscountMinutes] = useState(0);
  const [adjustDiscountReason, setAdjustDiscountReason] = useState('');
  const [adjustNotes, setAdjustNotes] = useState('');

  // Pausa Modal
  const [pausaPontoTarget, setPausaPontoTarget] = useState<PontoRecord | null>(null);
  const [pausaTipo, setPausaTipo] = useState<PontoPausa['tipo']>('Almoço');
  const [pausaMotivo, setPausaMotivo] = useState('');

  // Ponto Manual Modal
  const [showManualPontoModal, setShowManualPontoModal] = useState(false);
  const [manualColabId, setManualColabId] = useState(colaboradores[0]?.id || '');
  const [manualDate, setManualDate] = useState(new Date().toISOString().split('T')[0]);
  const [manualStartTime, setManualStartTime] = useState('08:00');
  const [manualEndTime, setManualEndTime] = useState('17:00');
  const [manualNotes, setManualNotes] = useState('');

  // Filtros Ponto
  const [pontoColabFilter, setPontoColabFilter] = useState('todos');
  const [pontoStatusFilter, setPontoStatusFilter] = useState('todos');

  // Modais Ocorrência
  const [showAddOcModal, setShowAddOcModal] = useState(false);
  const [ocColabId, setOcColabId] = useState(colaboradores[0]?.id || '');
  const [ocDate, setOcDate] = useState(new Date().toISOString().split('T')[0]);
  const [ocType, setOcType] = useState<OcorrenciaRH['type']>('Atestado Médico');
  const [ocDesc, setOcDesc] = useState('');
  const [ocHours, setOcHours] = useState('1 dia');
  const [ocAbonado, setOcAbonado] = useState(true);
  const [ocDescontar, setOcDescontar] = useState(false);

  // Modal Novo Cargo
  const [showCargoModal, setShowCargoModal] = useState(false);
  const [cargoTitle, setCargoTitle] = useState('');
  const [cargoDept, setCargoDept] = useState<CargoRH['department']>('Pedagógico');
  const [cargoRateType, setCargoRateType] = useState<'hora' | 'mensal' | 'diaria'>('hora');
  const [cargoSuggestedRate, setCargoSuggestedRate] = useState<number>(50);
  const [cargoDesc, setCargoDesc] = useState('');
  const [cargoSelectedContracts, setCargoSelectedContracts] = useState<('CLT' | 'PJ' | 'Horista' | 'Freelancer' | 'Estágio')[]>(['Horista', 'Freelancer']);

  // Fechamento & Recibos
  const [fechamentoMes, setFechamentoMes] = useState<string>(new Date().toISOString().slice(0, 7)); // YYYY-MM
  const [reciboTargetColab, setReciboTargetColab] = useState<Colaborador | null>(null);

  // Configuração da Cerca GPS da Escola (Ponto)
  const [showGeoConfig, setShowGeoConfig] = useState(false);
  const [geoEnabled, setGeoEnabled] = useState<boolean>(Boolean(schoolInfo.pontoGeofence?.enabled));
  const [geoLat, setGeoLat] = useState<string>(
    schoolInfo.pontoGeofence?.latitude !== undefined ? String(schoolInfo.pontoGeofence.latitude) : ''
  );
  const [geoLng, setGeoLng] = useState<string>(
    schoolInfo.pontoGeofence?.longitude !== undefined ? String(schoolInfo.pontoGeofence.longitude) : ''
  );
  const [geoRadius, setGeoRadius] = useState<string>(
    String(schoolInfo.pontoGeofence?.radiusMeters || 150)
  );
  const [geoLabel, setGeoLabel] = useState<string>(
    schoolInfo.pontoGeofence?.addressLabel || schoolInfo.address || schoolInfo.name
  );
  const [capturingSchoolGps, setCapturingSchoolGps] = useState(false);

  useEffect(() => {
    if (schoolInfo.pontoGeofence) {
      setGeoEnabled(Boolean(schoolInfo.pontoGeofence.enabled));
      setGeoLat(String(schoolInfo.pontoGeofence.latitude));
      setGeoLng(String(schoolInfo.pontoGeofence.longitude));
      setGeoRadius(String(schoolInfo.pontoGeofence.radiusMeters || 150));
      setGeoLabel(schoolInfo.pontoGeofence.addressLabel || schoolInfo.address || schoolInfo.name);
    }
  }, [schoolInfo.pontoGeofence]);

  // Limpeza da câmera ao fechar modal
  useEffect(() => {
    if (!showCameraModal && cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      setCameraStream(null);
    }
  }, [showCameraModal, cameraStream]);

  // Reset Form Colaborador
  const resetColabForm = () => {
    setName('');
    setEmail('');
    setPhone('');
    setCpf('');
    setRg('');
    setJobTitle(cargosRH[0]?.title || 'Professor de Idiomas');
    setDepartment('Pedagógico');
    setRole('professor');
    setContractType('Horista');
    setPaymentDay('5º dia útil');
    setPixKey('');
    setBankInfo('');
    setBaseSalary('');
    setHourlyRate('50');
    setWeeklyHours('24');
    setHireDate(new Date().toISOString().split('T')[0]);
    setStatus('Ativo');
    setAvatar('');
    setNotes('');
    setSignatureDataUrl('');
    setSignatureEnabled(false);
    setShowColabSignPad(false);
    setEditingColab(null);
  };

  const handleOpenEdit = (colab: Colaborador) => {
    setEditingColab(colab);
    setName(colab.name);
    setEmail(colab.email);
    setPhone(colab.phone);
    setCpf(colab.cpf);
    setRg(colab.rg || '');
    setJobTitle(colab.jobTitle);
    setDepartment(colab.department);
    setRole(colab.role);
    setContractType(colab.contractType);
    setPaymentDay(colab.paymentDay || '5º dia útil');
    setPixKey(colab.pixKey || '');
    setBankInfo(colab.bankInfo || '');
    setBaseSalary(colab.baseSalary ? String(colab.baseSalary) : '');
    setHourlyRate(colab.hourlyRate ? String(colab.hourlyRate) : '');
    setWeeklyHours(colab.weeklyHours ? String(colab.weeklyHours) : '');
    setHireDate(colab.hireDate);
    setStatus(colab.status);
    setAvatar(colab.avatar || '');
    setNotes(colab.notes || '');
    setSignatureDataUrl(colab.signatureDataUrl || '');
    setSignatureEnabled(Boolean(colab.signatureEnabled && colab.signatureDataUrl));
    setShowColabSignPad(false);
    setShowAddModal(true);
  };

  // Upload de arquivo de foto (Offline + Google Drive /Imagens)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Por favor, selecione um arquivo de imagem válido (PNG, JPG, WEBP).');
      return;
    }

    try {
      const saved = await saveMediaOfflineFirst(file, 'imagens');
      setAvatar(saved.url);
      toast.success(
        saved.uploadedToDrive
          ? 'Foto salva no Google Drive (/Imagens)!'
          : 'Foto salva na pasta offline e agendada para envio ao Drive!'
      );
    } catch {
      toast.error('Erro ao salvar a imagem selecionada.');
    }
  };

  // Iniciar Câmera
  const handleStartCamera = async () => {
    setCameraError(null);
    setShowCameraModal(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
      setCameraStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err: any) {
      console.error('Camera error', err);
      setCameraError('Não foi possível acessar a webcam/câmera. Verifique as permissões do navegador.');
    }
  };

  // Capturar snapshot da câmera
  const handleCapturePhoto = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 480;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const photoDataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const saved = await saveMediaOfflineFirst(photoDataUrl, 'imagens', {
        customName: `colab_camera_${Date.now()}.jpg`,
      });
      setAvatar(saved.url);
      toast.success(
        saved.uploadedToDrive
          ? 'Foto capturada e salva no Google Drive (/Imagens)!'
          : 'Foto capturada na pasta offline e agendada para envio ao Drive!'
      );
      setShowCameraModal(false);
    }
  };

  // Salvar Colaborador
  const handleSaveColaborador = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !cpf.trim()) {
      toast.error('Preencha os campos obrigatórios (Nome, E-mail e CPF).');
      return;
    }

    const payload: Omit<Colaborador, 'id'> = {
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      cpf: cpf.trim(),
      rg: rg.trim(),
      jobTitle: jobTitle.trim(),
      department,
      role,
      contractType,
      paymentDay,
      pixKey: pixKey.trim() || undefined,
      bankInfo: bankInfo.trim() || undefined,
      baseSalary: baseSalary ? Number(baseSalary) : undefined,
      hourlyRate: hourlyRate ? Number(hourlyRate) : undefined,
      weeklyHours: weeklyHours ? Number(weeklyHours) : undefined,
      hireDate,
      status,
      avatar: avatar.trim() || undefined,
      signatureDataUrl: signatureDataUrl || undefined,
      signatureEnabled: Boolean(signatureDataUrl && signatureEnabled),
      notes: notes.trim(),
    };

    if (editingColab) {
      onUpdateColaborador(editingColab.id, payload);
      if (payload.avatar?.startsWith('offline-media://')) {
        void attachPatchTargetToQueuedMedia(payload.avatar, {
          collection: 'colaboradores',
          recordId: editingColab.id,
          field: 'avatar',
        });
      }
      toast.success(`Colaborador(a) ${name} atualizado(a) com sucesso!`);
    } else {
      const created = onAddColaborador(payload);
      if (created && payload.avatar?.startsWith('offline-media://')) {
        void attachPatchTargetToQueuedMedia(payload.avatar, {
          collection: 'colaboradores',
          recordId: created.id,
          field: 'avatar',
        });
      }
      toast.success(`Colaborador(a) ${name} cadastrado(a) com sucesso!`);
    }

    setShowAddModal(false);
    resetColabForm();
  };

  const handleCaptureSchoolGps = async () => {
    setCapturingSchoolGps(true);
    try {
      const pos = await getCurrentBrowserPosition(10000);
      setGeoLat(pos.latitude.toFixed(6));
      setGeoLng(pos.longitude.toFixed(6));
      setGeoEnabled(true);
      if (!geoLabel.trim()) setGeoLabel(schoolInfo.address || schoolInfo.name);
      toast.success('Coordenadas GPS da escola capturadas! Clique em Salvar Localização.');
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível capturar o GPS atual.');
    } finally {
      setCapturingSchoolGps(false);
    }
  };

  const handleSaveSchoolGeofence = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateSchoolInfo) return;
    const lat = Number(String(geoLat).replace(',', '.'));
    const lng = Number(String(geoLng).replace(',', '.'));
    const radius = Math.max(20, Number(geoRadius) || 150);

    if (geoEnabled && (!Number.isFinite(lat) || !Number.isFinite(lng) || geoLat.trim() === '' || geoLng.trim() === '')) {
      toast.error('Informe latitude e longitude válidas ou clique em Usar GPS Atual.');
      return;
    }

    onUpdateSchoolInfo({
      pontoGeofence: {
        enabled: geoEnabled,
        latitude: Number.isFinite(lat) ? lat : 0,
        longitude: Number.isFinite(lng) ? lng : 0,
        radiusMeters: radius,
        addressLabel: geoLabel.trim() || schoolInfo.address || schoolInfo.name,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser.name,
      },
    });
    toast.success(
      geoEnabled
        ? `Cerca GPS ativada (${radius} m em torno de ${geoLabel || schoolInfo.name})!`
        : 'Validação estrita por cerca GPS desativada.'
    );
    setShowGeoConfig(false);
  };

  // Bater Ponto Presencial com GPS (usando cerca configurada da escola)
  const handleBaterPontoGPS = async (colab: Colaborador) => {
    setIsGettingLocation(true);
    const toastId = toast.loading(`Obtendo localização GPS para ${colab.name}...`);
    const fence = schoolInfo.pontoGeofence;

    try {
      const pos = await getCurrentBrowserPosition(9000);
      toast.dismiss(toastId);
      setIsGettingLocation(false);

      if (fence?.enabled) {
        const dist = calculateDistanceMeters(pos.latitude, pos.longitude, fence.latitude, fence.longitude);
        const maxRadius = fence.radiusMeters || 150;
        if (dist > maxRadius) {
          toast.error(
            `Localização a ${formatDistanceLabel(dist)} da escola (limite: ${maxRadius} m). Solicite ajuste manual pelo gestor.`
          );
          return;
        }
        registrarPontoComGPS(
          colab,
          pos.latitude,
          pos.longitude,
          `${fence.addressLabel || schoolInfo.name} (${formatDistanceLabel(dist)})`,
          'Escola Confirmada'
        );
      } else {
        registrarPontoComGPS(
          colab,
          pos.latitude,
          pos.longitude,
          `GPS (${pos.latitude.toFixed(4)}, ${pos.longitude.toFixed(4)})`,
          'GPS Registrado'
        );
      }
    } catch (err: any) {
      toast.dismiss(toastId);
      setIsGettingLocation(false);
      if (fence?.enabled) {
        toast.error(err?.message || 'GPS obrigatório ativo: habilite a localização ou use Ponto Manual (Gestor).');
        return;
      }
      toast.warning('GPS indisponível. Ponto registrado como presencial.');
      registrarPontoComGPS(colab, undefined, undefined, schoolInfo.address || 'Sede da Escola', 'Sem Localização');
    }
  };

  const registrarPontoComGPS = (
    colab: Colaborador,
    lat?: number,
    lng?: number,
    locName?: string,
    locStatus?: 'Escola Confirmada' | 'GPS Registrado' | 'Local Externo' | 'Sem Localização'
  ) => {
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const dateStr = now.toISOString().split('T')[0];

    onRegistrarPontoManual({
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      date: dateStr,
      tipo: 'escola_presencial',
      startTime: timeStr,
      expectedEndTime: '18:00',
      durationMinutes: 0,
      status: 'em_andamento',
      discountMinutes: 0,
      latitude: lat,
      longitude: lng,
      locationName: locName,
      locationStatus: locStatus,
      notes: `Ponto eletrônico presencial aberto via GPS às ${timeStr}.`,
    });

    toast.success(`Ponto aberto para ${colab.name} às ${timeStr}! Local: ${locName}`);
  };

  // Iniciar Pausa
  const handleConfirmIniciarPausa = () => {
    if (!pausaPontoTarget || !onIniciarPausaPonto) return;
    onIniciarPausaPonto(pausaPontoTarget.id, pausaTipo, pausaMotivo.trim());
    toast.success(`Pausa de ${pausaTipo} iniciada para ${pausaPontoTarget.colaboradorNome}.`);
    setPausaPontoTarget(null);
    setPausaMotivo('');
  };

  // Finalizar Pausa
  const handleRetornarPausa = (p: PontoRecord, pausa: PontoPausa) => {
    if (!onFinalizarPausaPonto) return;
    onFinalizarPausaPonto(p.id, pausa.id);
    toast.success(`Pausa de ${pausa.tipo} encerrada.`);
  };

  // Encerrar Ponto do Colaborador
  const handleFecharPontoHoje = async (p: PontoRecord) => {
    if (!onFecharPontoColaborador) return;
    const fence = schoolInfo.pontoGeofence;
    let closeLocNote = '';

    if (fence?.enabled && currentUser.role !== 'master') {
      try {
        const pos = await getCurrentBrowserPosition(8000);
        const dist = calculateDistanceMeters(pos.latitude, pos.longitude, fence.latitude, fence.longitude);
        if (dist > (fence.radiusMeters || 150)) {
          toast.error(`Fora da escola (${formatDistanceLabel(dist)}). Use Solicitar Ajuste ao Administrador.`);
          return;
        }
        closeLocNote = ` (GPS ${formatDistanceLabel(dist)})`;
      } catch (err: any) {
        toast.error(err?.message || 'Ative o GPS para fechar o ponto ou solicite ajuste ao Administrador.');
        return;
      }
    }

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    onFecharPontoColaborador(p.id, timeStr, `Expediente encerrado às ${timeStr}${closeLocNote}.`);
    toast.success(`Ponto finalizado com sucesso às ${timeStr}!`);
  };

  // Ajuste de Ponto pelo Gestor
  const handleOpenAdjustPonto = (p: PontoRecord) => {
    setAdjustingPonto(p);
    setAdjustRealEndTime(p.realEndTime || p.expectedEndTime || p.startTime);
    setAdjustDiscountMinutes(p.discountMinutes || 0);
    setAdjustDiscountReason(p.discountReason || '');
    setAdjustNotes(p.notes || '');
  };

  const handleSavePontoAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingPonto) return;

    if (adjustDiscountMinutes > 0 && !adjustDiscountReason.trim()) {
      toast.error('Por favor, informe a justificativa/motivo do desconto aplicado.');
      return;
    }

    onAjustarPontoGestor(adjustingPonto.id, {
      realEndTime: adjustRealEndTime,
      discountMinutes: Number(adjustDiscountMinutes),
      discountReason: adjustDiscountReason.trim(),
      adjustedBy: currentUser.name || 'Gestor / Diretor',
      notes: adjustNotes.trim(),
    });

    toast.success(`Espelho de ponto de ${adjustingPonto.colaboradorNome} atualizado.`);
    setAdjustingPonto(null);
  };

  // Salvar Novo Cargo
  const handleSaveCargo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cargoTitle.trim()) {
      toast.error('Informe o título do cargo.');
      return;
    }
    if (cargoSelectedContracts.length === 0) {
      toast.error('Selecione pelo menos um modelo de contrato para este cargo.');
      return;
    }

    if (onAddCargoRH) {
      onAddCargoRH({
        title: cargoTitle.trim(),
        department: cargoDept,
        contractModels: cargoSelectedContracts,
        rateType: cargoRateType,
        suggestedSalaryOrRate: Number(cargoSuggestedRate),
        description: cargoDesc.trim(),
        active: true,
      });
      toast.success(`Cargo "${cargoTitle}" cadastrado na estrutura da escola!`);
      setShowCargoModal(false);
      setCargoTitle('');
      setCargoDesc('');
    }
  };

  // Filtros
  const filteredColaboradores = useMemo(() => {
    return colaboradores.filter((c) => {
      const matchSearch =
        c.name.toLowerCase().includes(searchColab.toLowerCase()) ||
        (c.email || '').toLowerCase().includes(searchColab.toLowerCase()) ||
        c.jobTitle.toLowerCase().includes(searchColab.toLowerCase()) ||
        c.cpf.includes(searchColab);

      const matchDept = deptFilter === 'todos' || c.department === deptFilter;
      const matchRegime = regimeFilter === 'todos' || c.contractType === regimeFilter;

      return matchSearch && matchDept && matchRegime;
    });
  }, [colaboradores, searchColab, deptFilter, regimeFilter]);

  const filteredPontos = useMemo(() => {
    return pontos.filter((p) => {
      const matchColab = pontoColabFilter === 'todos' || p.colaboradorId === pontoColabFilter;
      const matchStatus = pontoStatusFilter === 'todos' || p.status === pontoStatusFilter;
      return matchColab && matchStatus;
    });
  }, [pontos, pontoColabFilter, pontoStatusFilter]);

  // Contadores
  const hojeStr = new Date().toISOString().split('T')[0];
  const pontosHojeCount = pontos.filter((p) => p.date === hojeStr).length;
  const pontosAjustadosCount = pontos.filter((p) => p.status === 'ajustado_gestor' || p.discountMinutes > 0).length;
  const pontosEmAndamento = pontos.filter((p) => p.status === 'em_andamento');

  // Colaboradores elegíveis para fechamento (Docentes e Freelancers)
  const colaboradoresDocentes = useMemo(() => {
    return colaboradores.filter((c) => {
      return (
        c.contractType === 'Horista' ||
        c.contractType === 'Freelancer' ||
        c.role === 'professor' ||
        c.department === 'Pedagógico'
      );
    });
  }, [colaboradores]);

  const pendingAdjustments = useMemo(
    () => (pontoAdjustments || []).filter((a) => a.status === 'Pendente'),
    [pontoAdjustments]
  );

  return (
    <div className="space-y-6">
      {/* Header do Módulo Time */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-4 sm:p-6 rounded-3xl text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center space-x-2 text-cyan-400 font-semibold text-xs uppercase tracking-wider mb-1">
            <UserCheck className="w-4 h-4" />
            <span>Módulo de Gestão de Pessoas</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-2">
            Time
          </h1>
          <p className="text-slate-300 text-xs mt-1 max-w-2xl leading-relaxed">
            Gestão de colaboradores, registro de ponto com validação por GPS da escola, controle de pausas, 
            aprovação de ajustes e fechamento com recibo discriminado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 relative z-10">
          {onOpenStandalonePonto && (
            <button
              type="button"
              onClick={onOpenStandalonePonto}
              className="flex items-center space-x-1.5 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-md"
            >
              <Clock className="w-4 h-4" />
              <span>Abrir Portal do Ponto</span>
            </button>
          )}
          <a
            href="/ponto?app=ponto"
            target="_blank"
            rel="noreferrer"
            className="flex items-center space-x-1.5 px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition border border-white/20"
            title="Abrir Portal do Ponto em nova guia para instalar separado"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">App Ponto</span>
          </a>
          <button
            onClick={() => {
              resetColabForm();
              setShowAddModal(true);
            }}
            className="flex items-center space-x-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-md"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Colaborador</span>
          </button>
          <button
            onClick={() => setShowCargoModal(true)}
            className="flex items-center space-x-1.5 px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition border border-white/20"
          >
            <Briefcase className="w-4 h-4" />
            <span>+ Novo Cargo</span>
          </button>
        </div>

        <div className="absolute right-0 top-0 bottom-0 w-80 bg-radial from-indigo-500/10 to-transparent pointer-events-none" />
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total de Colaboradores</p>
            <h3 className="text-2xl font-black text-slate-900 mt-1">{colaboradores.length}</h3>
            <p className="text-[11px] text-emerald-600 font-semibold mt-0.5">
              {colaboradores.filter((c) => c.status === 'Ativo').length} ativos no momento
            </p>
          </div>
          <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pontos Hoje & Abertos</p>
            <h3 className="text-2xl font-black text-slate-900 mt-1">{pontosHojeCount}</h3>
            <p className="text-[11px] text-indigo-600 font-semibold mt-0.5">
              {pontosEmAndamento.length} pontos em andamento
            </p>
          </div>
          <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Ajustes & Descontos Gestor</p>
            <h3 className="text-2xl font-black text-amber-600 mt-1">{pontosAjustadosCount}</h3>
            <p className="text-[11px] text-amber-700 font-semibold mt-0.5">Controle de saída antecipada</p>
          </div>
          <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center">
            <TrendingDown className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Cargos Estruturados</p>
            <h3 className="text-2xl font-black text-slate-900 mt-1">{cargosRH.length}</h3>
            <p className="text-[11px] text-cyan-600 font-semibold mt-0.5">Docência, Faxina, Secretaria, etc.</p>
          </div>
          <div className="w-12 h-12 bg-cyan-50 text-cyan-600 rounded-2xl flex items-center justify-center">
            <Building className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Navigation Tabs Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto subtle-scrollbar pb-1">
            {[
              { id: 'colaboradores', label: 'Equipe & Colaboradores', icon: Users },
              { 
                id: 'pontos', 
                label: 'Espelho de Ponto (GPS & Ajustes)', 
                icon: Clock, 
                badge:
                  pendingAdjustments.length > 0
                    ? `${pendingAdjustments.length} pedido(s)`
                    : pontosEmAndamento.length > 0
                    ? `${pontosEmAndamento.length} abertos`
                    : undefined 
              },
              { id: 'fechamento', label: 'Fechamento & Recibos Docentes', icon: FileText, highlight: true },
              { id: 'ocorrencias', label: 'Faltas & Ocorrências', icon: AlertTriangle },
              { id: 'cargos', label: 'Cargos & Estrutura', icon: Building },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : tab.highlight
                      ? 'bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span className="px-1.5 py-0.2 bg-emerald-500 text-white rounded-full text-[10px]">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {activeTab === 'colaboradores' && (
              <button
                onClick={() => {
                  resetColabForm();
                  setShowAddModal(true);
                }}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Novo Colaborador</span>
              </button>
            )}

            {activeTab === 'pontos' && (
              <button
                onClick={() => setShowManualPontoModal(true)}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar Ponto Manual</span>
              </button>
            )}

            {activeTab === 'cargos' && (
              <button
                onClick={() => setShowCargoModal(true)}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Adicionar Novo Cargo</span>
              </button>
            )}

            {activeTab === 'ocorrencias' && (
              <button
                onClick={() => setShowAddOcModal(true)}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Nova Ocorrência / Falta</span>
              </button>
            )}
          </div>
        </div>

        {/* TAB 1: COLABORADORES */}
        {activeTab === 'colaboradores' && (
          <div className="p-5 space-y-4">
            {/* Filtros e Busca */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar por nome, e-mail, cargo ou CPF..."
                  value={searchColab}
                  onChange={(e) => setSearchColab(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                <option value="todos">Todos os Departamentos</option>
                <option value="Pedagógico">Pedagógico / Docência</option>
                <option value="Comercial">Comercial & Vendas</option>
                <option value="Secretaria">Secretaria & Atendimento</option>
                <option value="Financeiro">Financeiro</option>
                <option value="Direção">Direção & Gestão</option>
                <option value="Marketing">Marketing</option>
                <option value="Operacional & Manutenção">Operacional & Limpeza / Faxina</option>
              </select>

              <select
                value={regimeFilter}
                onChange={(e) => setRegimeFilter(e.target.value)}
                className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                <option value="todos">Todos os Regimes (CLT, PJ, Horista, Freelancer)</option>
                <option value="CLT">CLT (Mensalista)</option>
                <option value="PJ">PJ (Prestador PJ)</option>
                <option value="Horista">Horista (Professor por hora/aula)</option>
                <option value="Freelancer">Freelancer (Sob Demanda)</option>
                <option value="Estágio">Estágio</option>
              </select>
            </div>

            {/* Grid de Cards de Colaboradores */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredColaboradores.map((colab) => {
                const pontoHoje = pontos.find(
                  (p) => p.colaboradorId === colab.id && p.date === hojeStr && p.status === 'em_andamento'
                );

                return (
                  <div
                    key={colab.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-indigo-300 transition-all shadow-2xs flex flex-col justify-between group"
                  >
                    <div>
                      {/* Topo do card com foto */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center space-x-3">
                          <div className="relative">
                            <ResolvedImage
                              src={colab.avatar}
                              fallbackSrc={`https://ui-avatars.com/api/?name=${encodeURIComponent(colab.name)}&background=6366f1&color=fff&bold=true`}
                              alt={colab.name}
                              className="w-14 h-14 rounded-2xl object-cover border-2 border-indigo-100 shadow-xs"
                            />
                            <span
                              className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white ${
                                colab.status === 'Ativo' ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                              title={colab.status}
                            />
                          </div>
                          <div>
                            <h4 className="font-bold text-slate-900 text-sm leading-tight group-hover:text-indigo-600 transition">
                              {colab.name}
                            </h4>
                            <p className="text-xs font-semibold text-slate-600 mt-0.5 line-clamp-1">
                              {colab.jobTitle}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold rounded-md">
                                {colab.department}
                              </span>
                              {(colab.role === 'comercial' || colab.signatureDataUrl) && (
                                <span
                                  className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-md ${
                                    colab.signatureEnabled && colab.signatureDataUrl
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {colab.signatureEnabled && colab.signatureDataUrl
                                    ? 'Habilitado p/ Contratos'
                                    : 'Assinatura Pendente'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center space-x-1">
                          <button
                            onClick={() => handleOpenEdit(colab)}
                            className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-slate-50 transition"
                            title="Editar Dados e Foto"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              setConfirmState({
                                open: true,
                                title: 'Remover colaborador',
                                message: `Deseja realmente remover ${colab.name} da equipe?`,
                                confirmLabel: 'Remover',
                                variant: 'danger',
                                onConfirm: () => {
                                  onDeleteColaborador(colab.id);
                                  toast.success('Colaborador removido.');
                                  setConfirmState((prev) => ({ ...prev, open: false }));
                                },
                              });
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-50 transition"
                            title="Remover Colaborador"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Informações de Contato e Contrato */}
                      <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                        <div className="flex items-center space-x-2 truncate">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{colab.email}</span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{maskPhone(colab.phone)}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] pt-1">
                          <span className="text-slate-500 font-medium">Contrato:</span>
                          <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                            {colab.contractType}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500 font-medium">Dia de Pagamento:</span>
                          <span className="font-bold text-indigo-700">
                            {colab.paymentDay || '5º dia útil'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500 font-medium">Remuneração:</span>
                          <span className="font-bold text-emerald-700">
                            {colab.hourlyRate
                              ? `R$ ${colab.hourlyRate.toFixed(2)}/hora`
                              : colab.baseSalary
                              ? formatCurrencyBRL(colab.baseSalary)
                              : 'A combinar'}
                          </span>
                        </div>
                        {colab.pixKey && (
                          <div className="flex items-center justify-between text-[11px] truncate">
                            <span className="text-slate-500 font-medium">Chave PIX:</span>
                            <span className="font-mono text-slate-700 truncate">{colab.pixKey}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Botão de Ação Rápida de Ponto Presencial com GPS */}
                    <div className="mt-4 pt-3 border-t border-slate-100">
                      {pontoHoje ? (
                        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-xs font-bold text-emerald-800">
                              Ponto Aberto ({pontoHoje.startTime})
                            </span>
                          </div>
                          <button
                            onClick={() => handleFecharPontoHoje(pontoHoje)}
                            className="text-[11px] font-bold text-rose-700 hover:underline"
                          >
                            Encerrar
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleBaterPontoGPS(colab)}
                          disabled={isGettingLocation}
                          className="w-full py-2 bg-slate-900 hover:bg-indigo-600 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-2xs"
                        >
                          <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Bater Ponto Agora (GPS)</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: ESPELHO DE PONTO, CERCA GPS DA ESCOLA & PEDIDOS DE AJUSTE */}
        {activeTab === 'pontos' && (
          <div className="p-4 sm:p-5 space-y-5">
            {/* Localização da Escola (Geofence Config) */}
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Navigation className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-xs sm:text-sm text-slate-900">
                      Localização da Escola para Ponto Eletrônico (GPS)
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      {schoolInfo.pontoGeofence?.enabled
                        ? `Ativa • Raio de ${schoolInfo.pontoGeofence.radiusMeters} m em ${schoolInfo.pontoGeofence.addressLabel || schoolInfo.address} (${schoolInfo.pontoGeofence.latitude.toFixed(5)}, ${schoolInfo.pontoGeofence.longitude.toFixed(5)})`
                        : 'Defina as coordenadas da escola para impedir que pontos sejam abertos ou fechados fora do local.'}
                    </p>
                  </div>
                </div>

                {onUpdateSchoolInfo && (
                  <button
                    type="button"
                    onClick={() => setShowGeoConfig((prev) => !prev)}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition"
                  >
                    {showGeoConfig ? 'Ocultar Mapa/GPS' : 'Configurar Local da Escola'}
                  </button>
                )}
              </div>

              {showGeoConfig && onUpdateSchoolInfo && (
                <form
                  onSubmit={handleSaveSchoolGeofence}
                  className="bg-white rounded-2xl border border-indigo-100 p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={geoEnabled}
                        onChange={(e) => setGeoEnabled(e.target.checked)}
                        className="rounded text-indigo-600 h-4 w-4"
                      />
                      <span>Exigir que o colaborador esteja dentro do raio da escola ao abrir/fechar ponto</span>
                    </label>

                    <button
                      type="button"
                      disabled={capturingSchoolGps}
                      onClick={handleCaptureSchoolGps}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-lg font-bold flex items-center gap-1.5"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>{capturingSchoolGps ? 'Obtendo GPS...' : 'Usar Minha Localização Atual como Escola'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Latitude</label>
                      <input
                        type="text"
                        value={geoLat}
                        onChange={(e) => setGeoLat(e.target.value)}
                        placeholder="-23.561400"
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Longitude</label>
                      <input
                        type="text"
                        value={geoLng}
                        onChange={(e) => setGeoLng(e.target.value)}
                        placeholder="-46.655800"
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Raio Permitido (metros)</label>
                      <input
                        type="number"
                        min={20}
                        max={5000}
                        value={geoRadius}
                        onChange={(e) => setGeoRadius(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Nome / Endereço da Sede</label>
                      <input
                        type="text"
                        value={geoLabel}
                        onChange={(e) => setGeoLabel(e.target.value)}
                        placeholder="Sede da Escola"
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowGeoConfig(false)}
                      className="px-3.5 py-2 border border-slate-300 rounded-xl font-semibold text-slate-700"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold"
                    >
                      Salvar Localização da Escola
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Solicitações de Ajuste Enviadas pela Equipe */}
            {pontoAdjustments.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-xs sm:text-sm text-amber-950 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>
                      Solicitações de Ajuste de Ponto ({pendingAdjustments.length} pendente(s))
                    </span>
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {pontoAdjustments.slice(0, 12).map((adj) => (
                    <div
                      key={adj.id}
                      className="bg-white rounded-xl border border-amber-200/80 p-3.5 space-y-2 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900">{adj.colaboradorNome}</p>
                          <p className="text-[11px] text-slate-500">
                            {new Date(adj.date + 'T00:00:00').toLocaleDateString('pt-BR')} •{' '}
                            <strong className="uppercase">{adj.requestType}</strong> ({adj.requestedStartTime || '--:--'}
                            {adj.requestedEndTime ? ` às ${adj.requestedEndTime}` : ''})
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            adj.status === 'Aprovado'
                              ? 'bg-emerald-100 text-emerald-800'
                              : adj.status === 'Recusado'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {adj.status}
                        </span>
                      </div>

                      <p className="text-slate-700 leading-snug">{adj.reason}</p>
                      {adj.locationNote && (
                        <p className="text-[11px] font-mono text-slate-400">{adj.locationNote}</p>
                      )}

                      {adj.status === 'Pendente' && onReviewPontoAdjustment && (
                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => {
                              onReviewPontoAdjustment(adj.id, 'Recusado', currentUser.name, {
                                reviewNotes: 'Ajuste não autorizado pela administração.',
                              });
                              toast.info(`Solicitação de ${adj.colaboradorNome} recusada.`);
                            }}
                            className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-bold flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Recusar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onReviewPontoAdjustment(adj.id, 'Aprovado', currentUser.name, {
                                approvedStartTime: adj.requestedStartTime,
                                approvedEndTime: adj.requestedEndTime,
                                reviewNotes: 'Aprovado e aplicado ao espelho de ponto.',
                              });
                              toast.success(`Ponto de ${adj.colaboradorNome} ajustado e aprovado!`);
                            }}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Aprovar & Aplicar Ponto</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Filtros de Ponto */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={pontoColabFilter}
                onChange={(e) => setPontoColabFilter(e.target.value)}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                <option value="todos">Todos os Colaboradores</option>
                {colaboradores.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.jobTitle})
                  </option>
                ))}
              </select>

              <select
                value={pontoStatusFilter}
                onChange={(e) => setPontoStatusFilter(e.target.value)}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                <option value="todos">Todos os Status</option>
                <option value="em_andamento">Em Andamento (Ponto Aberto)</option>
                <option value="finalizado">Finalizado / Regular</option>
                <option value="ajustado_gestor">Ajustado pelo Gestor (Com Desconto)</option>
              </select>
            </div>

            {/* Lista / Tabela de Pontos */}
            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Data & Horário</th>
                    <th className="py-3 px-4">Colaborador(a)</th>
                    <th className="py-3 px-4">Tipo & Atividade</th>
                    <th className="py-3 px-4">Localização & GPS</th>
                    <th className="py-3 px-4">Pausas Justificadas</th>
                    <th className="py-3 px-4 text-center">Duração Líquida</th>
                    <th className="py-3 px-4 text-center">Descontos Gestor</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPontos.map((p) => {
                    const isOpen = p.status === 'em_andamento';
                    const hasDiscount = (p.discountMinutes || 0) > 0;
                    const horasDecimais = Number((p.durationMinutes / 60).toFixed(2));
                    const pausasAbertas = (p.pausas || []).filter((pa) => !pa.endTime);

                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-bold text-slate-900 block">
                            {new Date(p.date + 'T00:00:00').toLocaleDateString('pt-BR')}
                          </span>
                          <span className="font-mono text-slate-600 block text-[11px]">
                            {p.startTime} - {p.realEndTime || p.expectedEndTime || (isOpen ? 'Em aberto...' : '--:--')}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-900 block">{p.colaboradorNome}</span>
                          <span className="text-[11px] text-slate-500">ID: {p.colaboradorId}</span>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center space-x-1.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                p.tipo === 'aula_turma'
                                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              }`}
                            >
                              {p.tipo === 'aula_turma' ? 'Aula Regular' : 'Presencial Escola'}
                            </span>
                          </div>
                          <span className="font-semibold text-slate-800 block text-[11px] mt-0.5">
                            {p.className || 'Ponto de Jornada de Trabalho'}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          {p.locationName ? (
                            <div>
                              <div className="flex items-center space-x-1 text-slate-800 font-medium">
                                <MapPin className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                                <span className="truncate max-w-[150px]">{p.locationName}</span>
                              </div>
                              <span
                                className={`inline-block text-[10px] font-bold px-1.5 py-0.2 rounded mt-0.5 ${
                                  p.locationStatus === 'Escola Confirmada'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-cyan-100 text-cyan-800'
                                }`}
                              >
                                {p.locationStatus || 'GPS Confirmado'}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px]">Sede Central</span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          {(p.pausas && p.pausas.length > 0) ? (
                            <div className="space-y-1">
                              {p.pausas.map((pa) => (
                                <div key={pa.id} className="text-[11px] flex items-center gap-1">
                                  <span className="font-semibold text-slate-800">{pa.tipo}:</span>
                                  <span className="font-mono text-slate-600">
                                    {pa.startTime} {pa.endTime ? `às ${pa.endTime} (${pa.durationMinutes}m)` : '(em andamento)'}
                                  </span>
                                  {!pa.endTime && (
                                    <button
                                      onClick={() => handleRetornarPausa(p, pa)}
                                      className="px-1.5 py-0.2 bg-emerald-600 text-white rounded text-[10px] font-bold hover:bg-emerald-700 ml-1"
                                    >
                                      Retornar
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px]">Sem pausas</span>
                          )}
                          {isOpen && pausasAbertas.length === 0 && (
                            <button
                              onClick={() => {
                                setPausaPontoTarget(p);
                                setPausaTipo('Almoço');
                                setPausaMotivo('');
                              }}
                              className="mt-1 text-[10px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-0.5"
                            >
                              <Coffee className="w-3 h-3" />
                              <span>+ Iniciar Pausa</span>
                            </button>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {isOpen ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full text-[11px]">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                              Em aula / Aberto
                            </span>
                          ) : (
                            <div>
                              <span className="font-bold text-slate-900 block">
                                {Math.floor(p.durationMinutes / 60)}h {p.durationMinutes % 60}m
                              </span>
                              <span className="text-[10px] text-slate-500">({horasDecimais}h)</span>
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {hasDiscount ? (
                            <div>
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-bold text-[11px] border border-amber-200">
                                -{p.discountMinutes} min
                              </span>
                              {p.discountReason && (
                                <span className="block text-[10px] text-amber-800 font-medium truncate max-w-[130px] mx-auto mt-0.5" title={p.discountReason}>
                                  {p.discountReason}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px]">—</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                          {isOpen && (
                            <button
                              onClick={() => handleFecharPontoHoje(p)}
                              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold transition shadow-xs"
                            >
                              Fechar Ponto
                            </button>
                          )}
                          <button
                            onClick={() => handleOpenAdjustPonto(p)}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-600 rounded-lg text-[11px] font-bold transition border border-slate-200"
                            title="Auditar horário de saída e aplicar descontos"
                          >
                            Ajustar / Descontar
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: FECHAMENTO & RECIBOS DOCENTES (DOCENTES E FREELANCERS) */}
        {activeTab === 'fechamento' && (
          <div className="p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-indigo-50/60 rounded-2xl border border-indigo-100">
              <div>
                <h3 className="font-bold text-indigo-950 text-base flex items-center gap-2">
                  <Award className="w-5 h-5 text-indigo-600" />
                  <span>Fechamento Mensal & Emissão de Recibo Discriminado</span>
                </h3>
                <p className="text-xs text-indigo-800 mt-0.5">
                  Cálculo automático de horas trabalhadas, aulas assinaladas e descontos por vencimento para professores e freelancers.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="text-xs font-bold text-indigo-900">Mês de Apuração:</label>
                <input
                  type="month"
                  value={fechamentoMes}
                  onChange={(e) => setFechamentoMes(e.target.value)}
                  className="px-3 py-1.5 bg-white border border-indigo-200 rounded-xl text-xs font-bold text-slate-900 shadow-2xs"
                />
              </div>
            </div>

            {(() => {
              const activeStaff = colaboradores.filter((c) => c.status !== 'Desligado');
              const totalFixos = activeStaff
                .filter((c) => c.contractType !== 'Horista' && c.contractType !== 'Freelancer')
                .reduce((acc, c) => acc + Number(c.baseSalary || 0), 0);
              const totalHoristas = colaboradoresDocentes.reduce((acc, doc) => {
                const mins = pontos
                  .filter((p) => p.colaboradorId === doc.id && p.date.startsWith(fechamentoMes))
                  .reduce((s, p) => s + p.durationMinutes, 0);
                const hrs = Number((mins / 60).toFixed(2));
                const rate = doc.hourlyRate || 50;
                return acc + Number((hrs * rate).toFixed(2));
              }, 0);
              const totalFolhaMes = Number((totalFixos + totalHoristas).toFixed(2));
              const bankAccounts = financialAccounts.filter((a) => a.type !== 'cartao_credito');

              return (
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 bg-emerald-50/70 rounded-2xl border border-emerald-200">
                  <div className="flex flex-wrap items-center gap-6 text-xs">
                    <div>
                      <span className="text-emerald-800 block font-medium">Salários Fixos (Ativos)</span>
                      <strong className="text-slate-900 text-sm font-mono">{formatCurrencyBRL(totalFixos)}</strong>
                    </div>
                    <div>
                      <span className="text-emerald-800 block font-medium">Docentes / Horistas ({fechamentoMes})</span>
                      <strong className="text-slate-900 text-sm font-mono">{formatCurrencyBRL(totalHoristas)}</strong>
                    </div>
                    <div>
                      <span className="text-emerald-900 block font-bold">Total da Folha ({fechamentoMes})</span>
                      <strong className="text-emerald-700 text-base font-extrabold font-mono">
                        {formatCurrencyBRL(totalFolhaMes)}
                      </strong>
                    </div>
                  </div>

                  {onPostPayrollToFinance && (
                    <div className="flex flex-wrap items-center gap-2">
                      {bankAccounts.length > 0 && (
                        <select
                          value={payrollAccountId}
                          onChange={(e) => setPayrollAccountId(e.target.value)}
                          className="px-3 py-2 bg-white border border-emerald-200 rounded-xl text-xs font-semibold text-slate-800"
                          title="Conta bancária de saída"
                        >
                          {bankAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.nome || acc.label}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        disabled={totalFolhaMes <= 0}
                        onClick={() => {
                          setConfirmState({
                            open: true,
                            title: 'Lançar Folha no Financeiro',
                            message: `Confirmar o lançamento da folha de pagamento de ${fechamentoMes} no valor total de ${formatCurrencyBRL(totalFolhaMes)} como despesa confirmada?\n\nFixos: ${formatCurrencyBRL(totalFixos)} • Horistas/Docentes: ${formatCurrencyBRL(totalHoristas)}`,
                            confirmLabel: 'Lançar Folha',
                            variant: 'default',
                            onConfirm: () => {
                              const res = onPostPayrollToFinance(
                                fechamentoMes,
                                totalFolhaMes,
                                `Folha de Pagamento ${fechamentoMes} (${activeStaff.length} colaboradores)`,
                                payrollAccountId || undefined
                              );
                              if (res.alreadyPosted) {
                                toast.warning(`A folha de ${fechamentoMes} já foi lançada anteriormente no Financeiro.`);
                              } else if (res.ok) {
                                toast.success(`Folha de ${fechamentoMes} (${formatCurrencyBRL(totalFolhaMes)}) lançada no Financeiro!`);
                              }
                              setConfirmState((prev) => ({ ...prev, open: false }));
                            },
                          });
                        }}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
                      >
                        <DollarSign className="w-4 h-4" />
                        <span>Lançar Folha no Financeiro</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Tabela de Colaboradores Docentes / Freelancers */}
            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Docente / Freelancer</th>
                    <th className="py-3 px-4">Cargo & Regime</th>
                    <th className="py-3 px-4 text-center">Dia de Pgto</th>
                    <th className="py-3 px-4 text-center">Aulas no Mês</th>
                    <th className="py-3 px-4 text-center">Horas Líquidas</th>
                    <th className="py-3 px-4 text-center">Descontos Aplicados</th>
                    <th className="py-3 px-4 text-center">Valor / Hora</th>
                    <th className="py-3 px-4 text-right">Total a Pagar</th>
                    <th className="py-3 px-4 text-right">Recibo Oficial</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {colaboradoresDocentes.map((docente) => {
                    const pontosDoMes = pontos.filter(
                      (p) => p.colaboradorId === docente.id && p.date.startsWith(fechamentoMes)
                    );
                    const totalMinutos = pontosDoMes.reduce((acc, p) => acc + p.durationMinutes, 0);
                    const totalDescontos = pontosDoMes.reduce((acc, p) => acc + (p.discountMinutes || 0), 0);
                    const horasDecimais = Number((totalMinutos / 60).toFixed(2));
                    const rate = docente.hourlyRate || 50;
                    const totalPagar = Number((horasDecimais * rate).toFixed(2));

                    return (
                      <tr key={docente.id} className="hover:bg-slate-50 transition">
                        <td className="py-3 px-4">
                          <div className="flex items-center space-x-2.5">
                            <img
                              src={
                                docente.avatar ||
                                `https://ui-avatars.com/api/?name=${encodeURIComponent(docente.name)}&background=6366f1&color=fff&bold=true`
                              }
                              alt={docente.name}
                              className="w-8 h-8 rounded-xl object-cover border border-slate-200"
                            />
                            <div>
                              <span className="font-bold text-slate-900 block">{docente.name}</span>
                              <span className="font-mono text-slate-500 text-[10px]">{docente.cpf}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <span className="font-semibold text-slate-800 block">{docente.jobTitle}</span>
                          <span className="inline-block px-1.5 py-0.2 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                            {docente.contractType}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-center">
                          <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded text-[11px] border border-indigo-100">
                            {docente.paymentDay || '5º dia útil'}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-center font-bold text-slate-900">
                          {pontosDoMes.length} aulas
                        </td>

                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span className="font-bold text-indigo-700 text-sm">
                            {horasDecimais}h
                          </span>
                          <span className="text-[10px] text-slate-500 block">
                            ({Math.floor(totalMinutos / 60)}h {totalMinutos % 60}m)
                          </span>
                        </td>

                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {totalDescontos > 0 ? (
                            <span className="text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded text-[11px]">
                              -{totalDescontos} min
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center font-semibold text-slate-700">
                          R$ {rate.toFixed(2)}/h
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap font-extrabold text-emerald-700 text-sm">
                          R$ {totalPagar.toFixed(2)}
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => setReciboTargetColab(docente)}
                            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 ml-auto shadow-2xs"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Gerar Recibo</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: FALTAS & OCORRÊNCIAS DE RH */}
        {activeTab === 'ocorrencias' && (
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Registro Disciplinar & Absenteísmo</h3>
                <p className="text-xs text-slate-500">Histórico de atestados médicos, atrasos justificados, advertências e horas extras.</p>
              </div>
              <button
                onClick={() => setShowAddOcModal(true)}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar Nova Ocorrência</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {ocorrenciasRH.map((oc) => (
                <div key={oc.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        oc.type === 'Falta' ? 'bg-rose-100 text-rose-800' :
                        oc.type === 'Atestado Médico' ? 'bg-blue-100 text-blue-800' :
                        oc.type === 'Hora Extra' ? 'bg-emerald-100 text-emerald-800' :
                        'bg-amber-100 text-amber-800'
                      }`}>
                        {oc.type}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {new Date(oc.date + 'T00:00:00').toLocaleDateString('pt-BR')}
                      </span>
                    </div>

                    <h4 className="font-bold text-slate-900 text-sm mt-2">{oc.colaboradorNome}</h4>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">{oc.description}</p>
                    {oc.hoursOrMinutes && (
                      <p className="text-[11px] text-slate-500 mt-1">Duração: <span className="font-semibold text-slate-700">{oc.hoursOrMinutes}</span></p>
                    )}
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                    <span className={oc.isAbonado ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                      {oc.isAbonado ? '✓ Abonado' : 'Não abonado'}
                    </span>
                    <button
                      onClick={() => {
                        setConfirmState({
                          open: true,
                          title: 'Excluir ocorrência',
                          message: 'Deseja excluir esta ocorrência de RH?',
                          confirmLabel: 'Excluir',
                          variant: 'danger',
                          onConfirm: () => {
                            onDeleteOcorrenciaRH(oc.id);
                            toast.success('Ocorrência removida.');
                            setConfirmState((prev) => ({ ...prev, open: false }));
                          },
                        });
                      }}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: CARGOS & ESTRUTURA DINÂMICA */}
        {activeTab === 'cargos' && (
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Cargos, Funções & Modelos de Contrato</h3>
                <p className="text-xs text-slate-500">
                  Gerencie todos os cargos da escola (Faxineiro, Freelancer em Docência, Professores, Consultores, etc.).
                </p>
              </div>
              <button
                onClick={() => setShowCargoModal(true)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
              >
                <Plus className="w-4 h-4" />
                <span>+ Adicionar Cargo</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {cargosRH.map((cargo) => (
                <div key={cargo.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col justify-between hover:border-indigo-300 transition">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                        {cargo.department}
                      </span>
                      {onDeleteCargoRH && (
                        <button
                          onClick={() => {
                            setConfirmState({
                              open: true,
                              title: 'Remover cargo',
                              message: `Deseja remover o cargo "${cargo.title}"?`,
                              confirmLabel: 'Remover',
                              variant: 'danger',
                              onConfirm: () => {
                                onDeleteCargoRH(cargo.id);
                                toast.success('Cargo removido da estrutura.');
                                setConfirmState((prev) => ({ ...prev, open: false }));
                              },
                            });
                          }}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <h4 className="font-bold text-slate-900 text-sm mt-2">{cargo.title}</h4>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{cargo.description || 'Sem descrição.'}</p>

                    <div className="mt-3 flex flex-wrap gap-1">
                      {cargo.contractModels.map((m) => (
                        <span key={m} className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">Remuneração Base:</span>
                    <span className="font-bold text-slate-900">
                      {cargo.rateType === 'hora'
                        ? `R$ ${cargo.suggestedSalaryOrRate?.toFixed(2)}/hora`
                        : `R$ ${cargo.suggestedSalaryOrRate?.toFixed(2)}/mês`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MODAL 1: CADASTRAR OU EDITAR COLABORADOR COM UPLOAD E CÂMERA */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-lg flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-indigo-600" />
                <span>{editingColab ? 'Editar Colaborador(a)' : 'Cadastrar Novo Colaborador no Time'}</span>
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveColaborador} className="space-y-4 text-xs">
              {/* Seção de Foto do Colaborador (Upload do PC ou Tirar pela Câmera) */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center gap-4">
                <div className="relative shrink-0">
                  <ResolvedImage
                    src={avatar}
                    fallbackSrc={`https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'Colaborador')}&background=6366f1&color=fff&bold=true`}
                    alt="Preview"
                    className="w-20 h-20 rounded-2xl object-cover border-2 border-indigo-200 shadow-md"
                  />
                  {avatar && (
                    <button
                      type="button"
                      onClick={() => setAvatar('')}
                      className="absolute -top-2 -right-2 bg-rose-600 text-white rounded-full p-1 shadow hover:bg-rose-700"
                      title="Remover foto"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="space-y-2 w-full text-center sm:text-left">
                  <span className="font-bold text-slate-800 text-xs block">Foto do Colaborador</span>
                  <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                      accept="image/*"
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center space-x-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-700 hover:bg-slate-100 transition shadow-2xs"
                    >
                      <Upload className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Escolher Arquivo</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleStartCamera}
                      className="flex items-center space-x-1.5 px-3 py-1.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition shadow-2xs"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Tirar Foto pela Câmera</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="Ou cole uma URL de imagem externa..."
                    value={avatar.startsWith('data:') || avatar.startsWith('offline-media://') ? '' : avatar}
                    onChange={(e) => setAvatar(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-2.5 py-1.5 text-[11px] bg-white"
                  />
                </div>
              </div>

              {/* Informações Básicas */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nome Completo *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Carlos Alberto da Silva"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">E-mail Institucional *</label>
                  <input
                    type="email"
                    required
                    placeholder="Ex: carlos.silva@learnupescola.com.br"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Telefone / WhatsApp *</label>
                  <input
                    type="text"
                    required
                    placeholder="(11) 98765-4321"
                    value={phone}
                    onChange={(e) => setPhone(maskPhone(e.target.value))}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">CPF *</label>
                  <input
                    type="text"
                    required
                    placeholder="000.000.000-00"
                    value={cpf}
                    onChange={(e) => setCpf(maskCPF(e.target.value))}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">RG</label>
                  <input
                    type="text"
                    placeholder="00.000.000-0"
                    value={rg}
                    onChange={(e) => setRg(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                </div>
              </div>

              {/* Cargo e Departamento */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Cargo / Função *</label>
                  <input
                    type="text"
                    list="cargos-list"
                    required
                    placeholder="Escolha ou digite o cargo..."
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                  <datalist id="cargos-list">
                    {cargosRH.map((c) => (
                      <option key={c.id} value={c.title} />
                    ))}
                    <option value="Faxineiro / Auxiliar de Limpeza" />
                    <option value="Freelancer em Docência" />
                    <option value="Professor de Idiomas" />
                    <option value="Secretária Geral" />
                  </datalist>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Departamento *</label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  >
                    <option value="Pedagógico">Pedagógico</option>
                    <option value="Comercial">Comercial</option>
                    <option value="Secretaria">Secretaria</option>
                    <option value="Financeiro">Financeiro</option>
                    <option value="Direção">Direção</option>
                    <option value="Marketing">Marketing</option>
                    <option value="Operacional & Manutenção">Operacional & Limpeza / Faxina</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Modelo de Contrato *</label>
                  <select
                    value={contractType}
                    onChange={(e) => setContractType(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  >
                    <option value="CLT">CLT (Mensalista)</option>
                    <option value="PJ">PJ (Prestador)</option>
                    <option value="Horista">Horista (Professor)</option>
                    <option value="Freelancer">Freelancer (Por Demanda)</option>
                    <option value="Estágio">Estágio</option>
                  </select>
                </div>
              </div>

              {/* Pagamento e Vencimento */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Dia de Fechamento / Pgto *</label>
                  <select
                    value={paymentDay}
                    onChange={(e) => setPaymentDay(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-bold text-indigo-700"
                  >
                    <option value="5º dia útil">5º dia útil (Padrão)</option>
                    <option value="01">Dia 01</option>
                    <option value="05">Dia 05</option>
                    <option value="10">Dia 10</option>
                    <option value="15">Dia 15</option>
                    <option value="30">Dia 30</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Valor Hora-Aula (R$/h)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ex: 50.00"
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Salário Mensal Fixo (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ex: 2800.00"
                    value={baseSalary}
                    onChange={(e) => setBaseSalary(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Chave PIX para Honorários</label>
                  <input
                    type="text"
                    placeholder="CPF, E-mail ou Telefone para pagamento..."
                    value={pixKey}
                    onChange={(e) => setPixKey(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  >
                    <option value="Ativo">Ativo</option>
                    <option value="Férias">Férias</option>
                    <option value="Afastado">Afastado</option>
                    <option value="Desligado">Desligado</option>
                  </select>
                </div>
              </div>

              {/* Assinatura Digital & Habilitação em Contratos */}
              <div className="p-3.5 bg-indigo-50/50 rounded-2xl border border-indigo-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">Assinatura Digital &amp; Habilitação Contratual</p>
                    <p className="text-[11px] text-slate-500">
                      Vendedores e gestores com assinatura salva ficam habilitados para assinar contratos da escola.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        signatureDataUrl && signatureEnabled
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {signatureDataUrl && signatureEnabled ? 'Habilitado' : 'Não habilitado'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowColabSignPad((v) => !v)}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold"
                    >
                      {signatureDataUrl ? 'Alterar Assinatura' : 'Cadastrar Assinatura'}
                    </button>
                  </div>
                </div>

                {signatureDataUrl && !showColabSignPad && (
                  <div className="p-2.5 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-3">
                    <img src={signatureDataUrl} alt="Assinatura do colaborador" className="h-12 object-contain" />
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={signatureEnabled}
                          onChange={(e) => setSignatureEnabled(e.target.checked)}
                          className="w-3.5 h-3.5 rounded text-indigo-600"
                        />
                        <span>Habilitado</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setSignatureDataUrl('');
                          setSignatureEnabled(false);
                        }}
                        className="text-[11px] font-semibold text-rose-600 hover:underline"
                      >
                        Remover
                      </button>
                    </div>
                  </div>
                )}

                {showColabSignPad && (
                  <DigitalSignaturePad
                    compact
                    signeeName={name || 'Colaborador'}
                    title="Assinatura do Colaborador / Vendedor"
                    confirmLabel="Confirmar & Habilitar"
                    onCancel={() => setShowColabSignPad(false)}
                    onConfirm={(url) => {
                      setSignatureDataUrl(url);
                      setSignatureEnabled(true);
                      setShowColabSignPad(false);
                      toast.success('Assinatura capturada! Clique em Salvar para habilitar.');
                    }}
                  />
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Observações Internas</label>
                <textarea
                  rows={2}
                  placeholder="Informações contratuais adicionais, disponibilidade..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs"
                >
                  {editingColab ? 'Salvar Alterações' : 'Cadastrar no Time'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CÂMERA AO VIVO */}
      {showCameraModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="bg-slate-900 text-white rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Camera className="w-4 h-4 text-cyan-400" />
                <span>Capturar Foto do Colaborador</span>
              </h3>
              <button
                onClick={() => setShowCameraModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {cameraError ? (
              <div className="p-4 bg-rose-950/60 border border-rose-800 rounded-2xl text-xs text-rose-200">
                {cameraError}
              </div>
            ) : (
              <div className="relative rounded-2xl overflow-hidden bg-black aspect-square flex items-center justify-center">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 border-2 border-white/20 rounded-2xl pointer-events-none" />
              </div>
            )}

            <div className="flex justify-between items-center pt-2">
              <button
                type="button"
                onClick={() => setShowCameraModal(false)}
                className="px-4 py-2 text-xs text-slate-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleCapturePhoto}
                disabled={Boolean(cameraError)}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg disabled:opacity-50"
              >
                <Camera className="w-4 h-4" />
                <span>Capturar Foto Agora</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: AJUSTAR PONTO GESTOR (DESCONTAR SAÍDA ANTECIPADA) */}
      {adjustingPonto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2 text-amber-600">
                <ShieldCheck className="w-5 h-5" />
                <h3 className="font-bold text-slate-900 text-base">Auditoria & Ajuste de Ponto (Gestor)</h3>
              </div>
              <button onClick={() => setAdjustingPonto(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePontoAdjustment} className="space-y-4 text-xs">
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
                <p className="font-bold text-amber-900">{adjustingPonto.colaboradorNome}</p>
                <p className="text-amber-800 text-[11px] mt-0.5">
                  Aula / Ponto: {adjustingPonto.className || 'Presencial'} • Data: {adjustingPonto.date}
                </p>
                <p className="text-amber-700 text-[11px]">
                  Horário Registrado Inicial: {adjustingPonto.startTime} às {adjustingPonto.realEndTime || adjustingPonto.expectedEndTime || '--:--'}
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Horário Real de Saída (HH:mm) *</label>
                <input
                  type="time"
                  required
                  value={adjustRealEndTime}
                  onChange={(e) => setAdjustRealEndTime(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-mono text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Desconto de Minutos Não Cumpridos (minutos)
                </label>
                <input
                  type="number"
                  min="0"
                  max="480"
                  value={adjustDiscountMinutes}
                  onChange={(e) => setAdjustDiscountMinutes(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-bold text-amber-700"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  Ex: Se saiu 25 min mais cedo, informe 25 para abater do fechamento da hora-aula.
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Justificativa / Motivo do Desconto *</label>
                <input
                  type="text"
                  placeholder="Ex: Saiu 25 minutos mais cedo antes do término da turma noturna"
                  value={adjustDiscountReason}
                  onChange={(e) => setAdjustDiscountReason(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Observações da Gestão</label>
                <textarea
                  rows={2}
                  placeholder="Anotações para constar no espelho do colaborador..."
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustingPonto(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold shadow-xs"
                >
                  Salvar Ajuste do Gestor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: INICIAR PAUSA JUSTIFICADA */}
      {pausaPontoTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2 text-indigo-600">
                <Coffee className="w-5 h-5" />
                <h3 className="font-bold text-slate-900 text-base">Iniciar Pausa Justificada</h3>
              </div>
              <button onClick={() => setPausaPontoTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-slate-600">
                Registrando pausa para <strong>{pausaPontoTarget.colaboradorNome}</strong>.
              </p>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tipo de Pausa *</label>
                <select
                  value={pausaTipo}
                  onChange={(e) => setPausaTipo(e.target.value as any)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-bold"
                >
                  <option value="Almoço">Almoço (Intervalo Regulamentar)</option>
                  <option value="Lanche">Lanche / Café</option>
                  <option value="Médico">Consulta Médica / Emergência</option>
                  <option value="Serviço Externo">Serviço Externo / Bancário</option>
                  <option value="Outros">Outros</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Motivo / Detalhes</label>
                <input
                  type="text"
                  placeholder="Ex: Almoço no refeitório, ida rápida à farmácia..."
                  value={pausaMotivo}
                  onChange={(e) => setPausaMotivo(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPausaPontoTarget(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmIniciarPausa}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs"
                >
                  Confirmar Início da Pausa
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: NOVO CARGO DINÂMICO */}
      {showCargoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2 text-indigo-600">
                <Briefcase className="w-5 h-5" />
                <h3 className="font-bold text-slate-900 text-base">Adicionar Novo Cargo na Escola</h3>
              </div>
              <button onClick={() => setShowCargoModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCargo} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Título do Cargo *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Faxineiro / Serviços Gerais, Freelancer em Docência, etc."
                  value={cargoTitle}
                  onChange={(e) => setCargoTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Departamento *</label>
                  <select
                    value={cargoDept}
                    onChange={(e) => setCargoDept(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  >
                    <option value="Pedagógico">Pedagógico</option>
                    <option value="Comercial">Comercial</option>
                    <option value="Secretaria">Secretaria</option>
                    <option value="Financeiro">Financeiro</option>
                    <option value="Direção">Direção</option>
                    <option value="Marketing">Marketing</option>
                    <option value="Operacional & Manutenção">Operacional & Limpeza / Faxina</option>
                    <option value="Geral">Geral</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tipo de Remuneração</label>
                  <select
                    value={cargoRateType}
                    onChange={(e) => setCargoRateType(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  >
                    <option value="hora">Por Hora-Aula / R$</option>
                    <option value="mensal">Salário Mensal / R$</option>
                    <option value="diaria">Diária / R$</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Remuneração Sugerida (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={cargoSuggestedRate}
                  onChange={(e) => setCargoSuggestedRate(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Modelos de Contrato Aceitos *</label>
                <div className="flex flex-wrap gap-2 pt-1">
                  {(['CLT', 'PJ', 'Horista', 'Freelancer', 'Estágio'] as const).map((m) => {
                    const isSelected = cargoSelectedContracts.includes(m);
                    return (
                      <button
                        type="button"
                        key={m}
                        onClick={() => {
                          if (isSelected) {
                            setCargoSelectedContracts(cargoSelectedContracts.filter((c) => c !== m));
                          } else {
                            setCargoSelectedContracts([...cargoSelectedContracts, m]);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                          isSelected
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {isSelected ? '✓ ' : ''}{m}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Descrição das Atribuições</label>
                <textarea
                  rows={2}
                  placeholder="Responsabilidades principais deste cargo..."
                  value={cargoDesc}
                  onChange={(e) => setCargoDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCargoModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs"
                >
                  Salvar Cargo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: REGISTRAR PONTO MANUAL */}
      {showManualPontoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2 text-indigo-600">
                <Clock className="w-5 h-5" />
                <h3 className="font-bold text-slate-900 text-base">Registrar Ponto Manual</h3>
              </div>
              <button onClick={() => setShowManualPontoModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const colab = colaboradores.find((c) => c.id === manualColabId);
                if (!colab) return;
                const [startH, startM] = manualStartTime.split(':').map(Number);
                const [endH, endM] = manualEndTime.split(':').map(Number);
                const totalMin = Math.max(0, (endH * 60 + endM) - (startH * 60 + startM));

                onRegistrarPontoManual({
                  colaboradorId: colab.id,
                  colaboradorNome: colab.name,
                  date: manualDate,
                  tipo: 'manual',
                  startTime: manualStartTime,
                  expectedEndTime: manualEndTime,
                  realEndTime: manualEndTime,
                  durationMinutes: totalMin,
                  status: 'finalizado',
                  discountMinutes: 0,
                  locationName: `Sede ${schoolInfo?.name || 'GUIE'} - Registro Manual`,
                  locationStatus: 'Escola Confirmada',
                  notes: manualNotes,
                });
                toast.success(`Ponto manual registrado para ${colab.name}.`);
                setShowManualPontoModal(false);
              }}
              className="space-y-4 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Colaborador(a) *</label>
                <select
                  value={manualColabId}
                  onChange={(e) => setManualColabId(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-bold"
                >
                  {colaboradores.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.jobTitle})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Entrada *</label>
                  <input
                    type="time"
                    required
                    value={manualStartTime}
                    onChange={(e) => setManualStartTime(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Saída *</label>
                  <input
                    type="time"
                    required
                    value={manualEndTime}
                    onChange={(e) => setManualEndTime(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Observações</label>
                <textarea
                  rows={2}
                  placeholder="Justificativa do registro manual..."
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowManualPontoModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs"
                >
                  Salvar Ponto Manual
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: REGISTRAR OCORRÊNCIA / FALTA */}
      {showAddOcModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2 text-rose-600">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="font-bold text-slate-900 text-base">Registrar Ocorrência / Falta</h3>
              </div>
              <button onClick={() => setShowAddOcModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const colab = colaboradores.find((c) => c.id === ocColabId);
                if (!colab) return;
                onAddOcorrenciaRH({
                  colaboradorId: colab.id,
                  colaboradorNome: colab.name,
                  date: ocDate,
                  type: ocType,
                  description: ocDesc,
                  hoursOrMinutes: ocHours,
                  isAbonado: ocAbonado,
                  deductFromPayroll: ocDescontar,
                  status: 'Aprovado',
                  registeredBy: currentUser.name || 'Gestor RH',
                });
                toast.success(`Ocorrência de ${ocType} registrada para ${colab.name}.`);
                setShowAddOcModal(false);
              }}
              className="space-y-4 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Colaborador(a) *</label>
                <select
                  value={ocColabId}
                  onChange={(e) => setOcColabId(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-bold"
                >
                  {colaboradores.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.jobTitle})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={ocDate}
                    onChange={(e) => setOcDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tipo de Ocorrência *</label>
                  <select
                    value={ocType}
                    onChange={(e) => setOcType(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-bold"
                  >
                    <option value="Atestado Médico">Atestado Médico</option>
                    <option value="Falta">Falta Injustificada</option>
                    <option value="Atraso">Atraso</option>
                    <option value="Advertência">Advertência Disciplinar</option>
                    <option value="Hora Extra">Hora Extra</option>
                    <option value="Elogio">Elogio / Reconhecimento</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Duração / Ausência</label>
                <input
                  type="text"
                  placeholder="Ex: 1 dia, 45 minutos, 4 horas..."
                  value={ocHours}
                  onChange={(e) => setOcHours(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Descrição / Justificativa *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Detalhes da ocorrência ou atestado médico apresentado..."
                  value={ocDesc}
                  onChange={(e) => setOcDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ocAbonado}
                    onChange={(e) => setOcAbonado(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="font-semibold text-slate-800">Abonar Ausência</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ocDescontar}
                    onChange={(e) => setOcDescontar(e.target.checked)}
                    className="rounded text-rose-600 focus:ring-rose-500"
                  />
                  <span className="font-semibold text-rose-700">Descontar em Folha</span>
                </label>
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddOcModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold shadow-xs"
                >
                  Salvar Ocorrência
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 7: RECIBO DISCRIMINADO DE DOCENTE / FREELANCER (IMPRIMÍVEL) */}
      {reciboTargetColab && (
        <ReciboDocenteModal
          colaborador={reciboTargetColab}
          pontos={pontos}
          schoolInfo={schoolInfo}
          mesAno={fechamentoMes}
          onClose={() => setReciboTargetColab(null)}
        />
      )}

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        variant={confirmState.variant}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
};
