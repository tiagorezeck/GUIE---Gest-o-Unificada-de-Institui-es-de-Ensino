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
  XCircle,
  KeyRound,
  Link2,
  Eye,
  EyeOff,
  Download,
  TrendingUp,
  FileCheck2,
  PenTool,
  Loader2,
} from 'lucide-react';
import { 
  Colaborador, 
  ColaboradorFuncao,
  EmployeeDocumentCategory,
  EmployeeDocumentRecord,
  PontoRecord, 
  OcorrenciaRH, 
  ClassItem, 
  CargoRH, 
  PontoPausa,
  PontoAdjustmentRequest,
  SchoolInfo,
  FinancialAccount,
  UserAccount,
  InviteLinkRecord,
  Contract,
  Lead,
  Address,
} from '../../types';
import {
  maskCPF,
  maskPhone,
  maskRG,
  maskCEP,
  maskUF,
  normalizeEmail,
  formatCurrencyBRL,
  STANDARD_PLACEHOLDERS,
} from '../../utils/masks';
import { fetchAddressByCep } from '../../utils/cep';
import {
  calculateDistanceMeters,
  formatDistanceLabel,
  getCurrentBrowserPosition,
} from '../../utils/geo';
import { toast } from 'sonner';
import { ReciboDocenteModal } from './ReciboDocenteModal';
import { ColaboradorFuncoesEditor } from './ColaboradorFuncoesEditor';
import {
  attachPatchTargetToQueuedMedia,
  downloadFileSmart,
  resolveMediaUrl,
  saveMediaOfflineFirst,
} from '../../services/offlineStorage';
import {
  computeExpectedDailyWorkloadMinutes,
  extractLunchTimesFromPonto,
  formatMinutesHM,
  formatSignedMinutesHM,
} from '../../utils/pontoUtils';
import { generateEspelhoPontoPdf } from '../../utils/pontoDocumentPdf';
import { ResolvedImage } from '../shared/ResolvedImage';
import { DigitalSignaturePad } from '../shared/DigitalSignaturePad';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { UserPasswordModal, PasswordModalTarget } from '../shared/UserPasswordModal';
import { ColaboradorInviteModal } from './ColaboradorInviteModal';
import {
  UserAvatar,
  ROLE_DISPLAY_LABELS,
  STAFF_ROLES,
  isSchoolManagerRole,
} from '../shared/UserAvatar';
import {
  createManagedUser,
  listManagedUsersAndInvites,
  reviewUserAccess,
  updateManagedUser,
} from '../../services/authService';
import {
  buildColaboradorPayloadFromPending,
  generateStrongPassword,
  mapColaboradorRoleToAuthRole,
  normalizeNameLooseClient,
} from '../../utils/passwordHelper';
import {
  REMUNERACAO_TIPO_LABELS,
  colaboradorHasAnyRole,
  computeColaboradorMonthlyRemuneration,
  createDefaultFuncao,
  formatCombinedJobTitle,
  getCatalogItemForRole,
  getColaboradorFunctions,
  isColaboradorPontoEnabled,
  isColaboradorPureSocio,
  isColaboradorSocio,
  resolveAuthRolesFromFunctions,
  resolvePrimaryColaboradorRole,
} from '../../utils/colaboradorRoles';

interface ColaboradoresRHProps {
  colaboradores: Colaborador[];
  pontos: PontoRecord[];
  pontoAdjustments?: PontoAdjustmentRequest[];
  ocorrenciasRH: OcorrenciaRH[];
  cargosRH?: CargoRH[];
  schoolInfo?: SchoolInfo;
  classes: ClassItem[];
  contracts?: Contract[];
  leads?: Lead[];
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
  onRestoreBasicCargosRH?: () => number | void;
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
  onEditPontoFullAdmin?: (
    pontoId: string,
    updates: {
      date?: string;
      startTime?: string;
      lunchStart?: string;
      lunchEnd?: string;
      realEndTime?: string;
      locationName?: string;
      discountMinutes?: number;
      discountReason?: string;
      manualDurationMinutes?: number | null;
      notes?: string;
      adjustedBy: string;
    }
  ) => void;
  onDeletePonto?: (pontoId: string) => void;
  onUpdateColaboradorHourBank?: (
    colaboradorId: string,
    hourBankMinutes: number,
    options?: { dailyWorkloadHours?: number; notes?: string; updatedBy?: string }
  ) => void;
  employeeDocuments?: EmployeeDocumentRecord[];
  onAddEmployeeDocument?: (docData: Omit<EmployeeDocumentRecord, 'id'>) => EmployeeDocumentRecord | void;
  onDeleteEmployeeDocument?: (docId: string) => void;
  onOpenStandalonePonto?: () => void;
  financialAccounts?: FinancialAccount[];
  onPostPayrollToFinance?: (
    monthRef: string,
    totalAmount: number,
    description: string,
    contaId?: string
  ) => { ok: boolean; alreadyPosted?: boolean };
  currentUserId?: string;
  userAccounts?: UserAccount[];
  inviteLinks?: InviteLinkRecord[];
  onUpdateAuthCollections?: (payload: {
    userAccounts?: UserAccount[];
    inviteLinks?: InviteLinkRecord[];
  }) => void;
  initialTab?: 'colaboradores' | 'pontos' | 'documentos' | 'fechamento' | 'ocorrencias' | 'cargos';
  tabSyncNonce?: number;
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
  contracts = [],
  leads = [],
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
  onRestoreBasicCargosRH,
  onIniciarPausaPonto,
  onFinalizarPausaPonto,
  onFecharPontoColaborador,
  onUpdateSchoolInfo,
  onReviewPontoAdjustment,
  onEditPontoFullAdmin,
  onDeletePonto,
  onUpdateColaboradorHourBank,
  employeeDocuments = [],
  onAddEmployeeDocument,
  onDeleteEmployeeDocument,
  onOpenStandalonePonto,
  financialAccounts = [],
  onPostPayrollToFinance,
  currentUserId,
  userAccounts = [],
  inviteLinks = [],
  onUpdateAuthCollections,
  initialTab = 'colaboradores',
  tabSyncNonce = 0,
}) => {
  const canManageAuth = isSchoolManagerRole(currentUser.role);
  const [activeTab, setActiveTab] = useState<'colaboradores' | 'pontos' | 'documentos' | 'fechamento' | 'ocorrencias' | 'cargos'>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, tabSyncNonce]);
  const [passwordModalTarget, setPasswordModalTarget] = useState<PasswordModalTarget | null>(null);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteModalColab, setInviteModalColab] = useState<Colaborador | null>(null);
  const [expandedPendingId, setExpandedPendingId] = useState<string | null>(null);
  const [processingPendingId, setProcessingPendingId] = useState<string | null>(null);
  const [colabAccessMode, setColabAccessMode] = useState<'none' | 'define_now' | 'first_access'>('none');
  const [colabPassword, setColabPassword] = useState('');
  const [showColabPassword, setShowColabPassword] = useState(false);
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
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<NonNullable<Colaborador['gender']> | ''>('');
  const [addrZip, setAddrZip] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrNumber, setAddrNumber] = useState('');
  const [addrComplement, setAddrComplement] = useState('');
  const [addrNeighborhood, setAddrNeighborhood] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [isLoadingCep, setIsLoadingCep] = useState(false);
  const [jobTitle, setJobTitle] = useState('Professor(a)');
  const [department, setDepartment] = useState<Colaborador['department']>('Pedagógico');
  const [role, setRole] = useState<Colaborador['role']>('professor');
  const [funcoes, setFuncoes] = useState<ColaboradorFuncao[]>(() => [
    createDefaultFuncao('professor', { title: 'Professor(a)', amount: 50 }),
  ]);
  const [pontoEnabled, setPontoEnabled] = useState<boolean>(true);
  const [contractType, setContractType] = useState<Colaborador['contractType']>('Horista');
  const [paymentDay, setPaymentDay] = useState<Colaborador['paymentDay']>('5º dia útil');
  const [pixKey, setPixKey] = useState('');
  const [bankInfo, setBankInfo] = useState('');
  const [baseSalary, setBaseSalary] = useState<string>('');
  const [hourlyRate, setHourlyRate] = useState<string>('50');
  const [weeklyHours, setWeeklyHours] = useState<string>('24');
  const [dailyWorkloadHours, setDailyWorkloadHours] = useState<string>('8');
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

  // Modais Ponto & GPS (upgrade pontoHM: edição completa + filtros data/mês + Banco de Horas)
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [adjustingPonto, setAdjustingPonto] = useState<PontoRecord | null>(null);
  const [adjustDate, setAdjustDate] = useState('');
  const [adjustStartTime, setAdjustStartTime] = useState('');
  const [adjustLunchStart, setAdjustLunchStart] = useState('');
  const [adjustLunchEnd, setAdjustLunchEnd] = useState('');
  const [adjustRealEndTime, setAdjustRealEndTime] = useState('');
  const [adjustLocationName, setAdjustLocationName] = useState('');
  const [adjustDiscountMinutes, setAdjustDiscountMinutes] = useState(0);
  const [adjustDiscountReason, setAdjustDiscountReason] = useState('');
  const [adjustManualHours, setAdjustManualHours] = useState<string>('');
  const [adjustNotes, setAdjustNotes] = useState('');

  // Banco de Horas Modal (Admin)
  const [hourBankTarget, setHourBankTarget] = useState<Colaborador | null>(null);
  const [hourBankEditHours, setHourBankEditHours] = useState<string>('0');
  const [hourBankDailyWorkload, setHourBankDailyWorkload] = useState<string>('8');
  const [hourBankEditNotes, setHourBankEditNotes] = useState<string>('');

  // Holerites & Documentos RH (Admin)
  const [showDocUploadModal, setShowDocUploadModal] = useState(false);
  const [docColabId, setDocColabId] = useState(colaboradores[0]?.id || '');
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<EmployeeDocumentCategory>('Holerite');
  const [docRefMonth, setDocRefMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [docRequiresSign, setDocRequiresSign] = useState(true);
  const [docNotes, setDocNotes] = useState('');
  const [docSelectedFile, setDocSelectedFile] = useState<File | null>(null);
  const [docUploading, setDocUploading] = useState(false);
  const [docFilterColab, setDocFilterColab] = useState('todos');
  const [adminPreviewDoc, setAdminPreviewDoc] = useState<EmployeeDocumentRecord | null>(null);
  const [adminPreviewUrl, setAdminPreviewUrl] = useState<string>('');
  const [adminPreviewSigned, setAdminPreviewSigned] = useState(false);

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
  const [pontoDateFilter, setPontoDateFilter] = useState('');
  const [pontoMonthFilter, setPontoMonthFilter] = useState('');

  // Modais Ocorrência
  const [showAddOcModal, setShowAddOcModal] = useState(false);
  const [ocColabId, setOcColabId] = useState(colaboradores[0]?.id || '');
  const [ocDate, setOcDate] = useState(new Date().toISOString().split('T')[0]);
  const [ocType, setOcType] = useState<OcorrenciaRH['type']>('Atestado Médico');
  const [ocDesc, setOcDesc] = useState('');
  const [ocHours, setOcHours] = useState('1 dia');
  const [ocAbonado, setOcAbonado] = useState(true);
  const [ocDescontar, setOcDescontar] = useState(false);

  // Modal Novo / Editar Cargo
  const [showCargoModal, setShowCargoModal] = useState(false);
  const [editingCargoId, setEditingCargoId] = useState<string | null>(null);
  const [cargoTitle, setCargoTitle] = useState('');
  const [cargoDept, setCargoDept] = useState<CargoRH['department']>('Pedagógico');
  const [cargoRateType, setCargoRateType] = useState<
    'hora' | 'mensal' | 'diaria' | 'comissao' | 'fixo_comissao' | 'fixo_fechamento'
  >('hora');
  const [cargoSuggestedRate, setCargoSuggestedRate] = useState<number>(0);
  const [cargoCommissionPercent, setCargoCommissionPercent] = useState<number>(0);
  const [cargoClosingBonus, setCargoClosingBonus] = useState<number>(0);
  const [cargoDesc, setCargoDesc] = useState('');
  const [cargoSelectedContracts, setCargoSelectedContracts] = useState<('CLT' | 'PJ' | 'Horista' | 'Freelancer' | 'Estágio')[]>(['CLT', 'PJ']);

  // Fechamento & Recibos
  const [fechamentoMes, setFechamentoMes] = useState<string>(new Date().toISOString().slice(0, 7)); // YYYY-MM
  const [fechamentoFilter, setFechamentoFilter] = useState<'todos' | 'acumulo' | 'variaveis' | 'fixos'>('todos');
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
    setBirthDate('');
    setGender('');
    setAddrZip('');
    setAddrStreet('');
    setAddrNumber('');
    setAddrComplement('');
    setAddrNeighborhood('');
    setAddrCity('');
    setAddrState('');
    setIsLoadingCep(false);
    setJobTitle('Professor(a)');
    setDepartment('Pedagógico');
    setRole('professor');
    setFuncoes([createDefaultFuncao('professor', { title: 'Professor(a)', amount: 0 })]);
    setPontoEnabled(true);
    setContractType('Horista');
    setPaymentDay('5º dia útil');
    setPixKey('');
    setBankInfo('');
    setBaseSalary('');
    setHourlyRate('');
    setWeeklyHours('24');
    setDailyWorkloadHours('8');
    setHireDate(new Date().toISOString().split('T')[0]);
    setStatus('Ativo');
    setAvatar('');
    setNotes('');
    setSignatureDataUrl('');
    setSignatureEnabled(false);
    setShowColabSignPad(false);
    setColabAccessMode('none');
    setColabPassword('');
    setShowColabPassword(false);
    setEditingColab(null);
  };

  // Sincroniza fila de contas e links de convite ao abrir o módulo RH
  useEffect(() => {
    if (!canManageAuth || !onUpdateAuthCollections) return;
    let active = true;
    listManagedUsersAndInvites()
      .then((data) => {
        if (!active) return;
        onUpdateAuthCollections({
          userAccounts: data.userAccounts,
          inviteLinks: data.inviteLinks,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [canManageAuth]);

  const findLinkedAccount = (colab: Colaborador): UserAccount | undefined => {
    if (!userAccounts.length) return undefined;
    return (
      userAccounts.find((u) => u.colaboradorId === colab.id || (colab.userProfileId && u.id === colab.userProfileId)) ||
      userAccounts.find(
        (u) =>
          (colab.email && u.email && u.email.toLowerCase() === colab.email.toLowerCase()) ||
          normalizeNameLooseClient(u.name) === normalizeNameLooseClient(colab.name)
      )
    );
  };

  const pendingStaffRequests = useMemo(() => {
    if (!canManageAuth) return [];
    return userAccounts.filter((u) => {
      const targetRole = u.requestedRole || u.role;
      const isColabOnboarding = Boolean(u.pendingColaboradorData);
      const isStaffPending =
        STAFF_ROLES.includes(targetRole) &&
        (u.status === 'pendente' || Boolean(u.passwordPendingApproval));
      return isColabOnboarding || isStaffPending;
    });
  }, [canManageAuth, userAccounts]);

  const handleApprovePendingColab = async (acc: UserAccount) => {
    setProcessingPendingId(acc.id);
    try {
      const chosenRole = acc.requestedRole || acc.role;
      const isPasswordOnly =
        acc.status === 'ativo' && Boolean(acc.passwordPendingApproval) && !acc.pendingColaboradorData;

      if (isPasswordOnly) {
        const res = await reviewUserAccess({
          userId: acc.id,
          decision: 'aprovar_senha',
          role: chosenRole,
        });
        onUpdateAuthCollections?.({ userAccounts: res.userAccounts });
        toast.success(res.message);
        return;
      }

      let linkedColabId = acc.colaboradorId;
      let createdOrUpdated = false;
      if (acc.pendingColaboradorData) {
        const payload = buildColaboradorPayloadFromPending(acc, chosenRole);
        const existingColab =
          (linkedColabId ? colaboradores.find((c) => c.id === linkedColabId) : undefined) ||
          colaboradores.find(
            (c) =>
              (payload.cpf && c.cpf && c.cpf.replace(/\D/g, '') === payload.cpf.replace(/\D/g, '')) ||
              normalizeNameLooseClient(c.name) === normalizeNameLooseClient(payload.name)
          );
        if (existingColab) {
          onUpdateColaborador(existingColab.id, payload);
          linkedColabId = existingColab.id;
        } else {
          const created = onAddColaborador(payload);
          if (created?.id) linkedColabId = created.id;
        }
        createdOrUpdated = true;
      }

      const res = await reviewUserAccess({
        userId: acc.id,
        decision: 'aprovar',
        role: chosenRole,
        colaboradorId: linkedColabId || undefined,
        clearPendingColaboradorData: createdOrUpdated,
      });
      onUpdateAuthCollections?.({ userAccounts: res.userAccounts });
      toast.success(
        createdOrUpdated
          ? `${acc.name} aprovado(a) e adicionado(a) à equipe RH!`
          : res.message
      );
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao aprovar solicitação.');
    } finally {
      setProcessingPendingId(null);
    }
  };

  const handleRejectPendingColab = async (acc: UserAccount) => {
    setProcessingPendingId(acc.id);
    try {
      const isPasswordOnly =
        acc.status === 'ativo' && Boolean(acc.passwordPendingApproval) && !acc.pendingColaboradorData;
      const res = await reviewUserAccess({
        userId: acc.id,
        decision: isPasswordOnly ? 'recusar_senha' : 'rejeitar',
      });
      onUpdateAuthCollections?.({ userAccounts: res.userAccounts });
      toast.info(res.message);
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao recusar solicitação.');
    } finally {
      setProcessingPendingId(null);
    }
  };

  const handleOpenEdit = (colab: Colaborador) => {
    setEditingColab(colab);
    setName(colab.name);
    setEmail(colab.email);
    setPhone(colab.phone);
    setCpf(colab.cpf);
    setRg(colab.rg || '');
    setBirthDate(colab.birthDate || '');
    setGender(colab.gender || '');
    setAddrZip(colab.address?.zip || '');
    setAddrStreet(colab.address?.street || '');
    setAddrNumber(colab.address?.number || '');
    setAddrComplement(colab.address?.complement || '');
    setAddrNeighborhood(colab.address?.neighborhood || '');
    setAddrCity(colab.address?.city || '');
    setAddrState(colab.address?.state || '');
    setIsLoadingCep(false);
    const hydratedFuncoes = getColaboradorFunctions(colab);
    setFuncoes(hydratedFuncoes);
    setPontoEnabled(isColaboradorPontoEnabled(colab));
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
    setDailyWorkloadHours(
      colab.dailyWorkloadHours !== undefined ? String(colab.dailyWorkloadHours) : '8'
    );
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

  const isFreelancerCadastro = useMemo(
    () =>
      funcoes.length > 0
        ? funcoes.some((f) => f.role === 'freelancer' || f.contractType === 'Freelancer')
        : contractType === 'Freelancer' || role === 'freelancer',
    [funcoes, contractType, role]
  );

  const handleToggleQuickFreelancer = (enableFreelancer: boolean) => {
    if (enableFreelancer) {
      setContractType('Freelancer');
      setFuncoes((prev) => {
        if (prev.length === 0) {
          return [
            createDefaultFuncao('freelancer', {
              title: 'Freelancer',
              contractType: 'Freelancer',
            }),
          ];
        }
        if (prev.some((f) => f.role === 'freelancer' || f.contractType === 'Freelancer')) {
          return prev;
        }
        return prev.map((f, idx) =>
          idx === 0
            ? {
                ...f,
                contractType: 'Freelancer',
              }
            : f
        );
      });
    } else {
      setFuncoes((prev) =>
        prev.map((f) => {
          if (f.contractType !== 'Freelancer' && f.role !== 'freelancer') return f;
          const fallbackContract =
            f.role === 'professor' || f.role === 'instrutor' ? 'Horista' : 'CLT';
          return {
            ...f,
            contractType: fallbackContract,
          };
        })
      );
      setContractType('Horista');
    }
  };

  // Salvar Colaborador
  const handleSaveColaborador = (e: React.FormEvent) => {
    e.preventDefault();
    const isFreelancerSave =
      (funcoes.length > 0
        ? funcoes.some((f) => f.role === 'freelancer' || f.contractType === 'Freelancer')
        : contractType === 'Freelancer' || role === 'freelancer');

    if (isFreelancerSave) {
      if (!name.trim()) {
        toast.error('Informe ao menos o Nome Completo do(a) colaborador(a) Freelancer.');
        return;
      }
    } else if (!name.trim() || !email.trim() || !cpf.trim()) {
      toast.error('Preencha os campos obrigatórios (Nome, E-mail e CPF).');
      return;
    }

    const cleanedFuncoes: ColaboradorFuncao[] = (
      funcoes.length > 0
        ? funcoes
        : [createDefaultFuncao(role, { title: jobTitle.trim() || 'Colaborador(a)' })]
    ).map((f) => ({
      ...f,
      title: (f.title || '').trim() || getCatalogItemForRole(f.role).shortLabel,
      amount: Number.isFinite(Number(f.amount)) ? Math.max(0, Number(f.amount)) : 0,
      commissionPercent:
        f.commissionPercent !== undefined && Number.isFinite(Number(f.commissionPercent)) && Number(f.commissionPercent) > 0
          ? Number(f.commissionPercent)
          : undefined,
      closingBonusPerEnrollment:
        f.closingBonusPerEnrollment !== undefined &&
        Number.isFinite(Number(f.closingBonusPerEnrollment)) &&
        Number(f.closingBonusPerEnrollment) > 0
          ? Number(f.closingBonusPerEnrollment)
          : undefined,
      expectedUnits:
        f.expectedUnits !== undefined && Number.isFinite(Number(f.expectedUnits)) && Number(f.expectedUnits) > 0
          ? Number(f.expectedUnits)
          : undefined,
    }));

    const { primaryRole, secondaryRoles } = resolvePrimaryColaboradorRole(cleanedFuncoes);
    const primaryFn =
      cleanedFuncoes.find((f) => f.role === primaryRole) || cleanedFuncoes[0];
    const combinedTitle = formatCombinedJobTitle(cleanedFuncoes);
    const sumFixed = Number(
      cleanedFuncoes
        .filter(
          (f) =>
            f.remunerationType === 'mensal' ||
            f.remunerationType === 'pro_labore' ||
            f.remunerationType === 'fixo_comissao' ||
            f.remunerationType === 'fixo_fechamento'
        )
        .reduce((s, f) => s + f.amount, 0)
        .toFixed(2)
    );
    const firstHourly = cleanedFuncoes.find(
      (f) => f.remunerationType === 'hora' && f.amount > 0
    );
    const isPureSocioNow = cleanedFuncoes.every((f) => f.role === 'socio');
    const effectivePontoEnabled = isPureSocioNow ? false : Boolean(pontoEnabled);

    const hasAddress =
      addrZip.trim() ||
      addrStreet.trim() ||
      addrNumber.trim() ||
      addrComplement.trim() ||
      addrNeighborhood.trim() ||
      addrCity.trim() ||
      addrState.trim();
    const formattedAddress: Address | undefined = hasAddress
      ? {
          zip: addrZip.trim(),
          street: addrStreet.trim(),
          number: addrNumber.trim(),
          complement: addrComplement.trim() || undefined,
          neighborhood: addrNeighborhood.trim(),
          city: addrCity.trim(),
          state: addrState.trim(),
        }
      : undefined;

    const payload: Omit<Colaborador, 'id'> = {
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      cpf: cpf.trim(),
      rg: rg.trim(),
      birthDate: birthDate.trim() || undefined,
      gender: gender || undefined,
      address: formattedAddress,
      jobTitle: combinedTitle,
      department: primaryFn.department || department,
      role: primaryRole,
      secondaryRoles: secondaryRoles.length > 0 ? secondaryRoles : undefined,
      funcoes: cleanedFuncoes,
      pontoEnabled: effectivePontoEnabled,
      contractType: primaryFn.contractType || contractType,
      paymentDay,
      pixKey: pixKey.trim() || undefined,
      bankInfo: bankInfo.trim() || undefined,
      baseSalary: sumFixed > 0 ? sumFixed : baseSalary ? Number(baseSalary) : undefined,
      hourlyRate: firstHourly ? firstHourly.amount : undefined,
      weeklyHours: weeklyHours ? Number(weeklyHours) : undefined,
      dailyWorkloadHours: dailyWorkloadHours ? Number(dailyWorkloadHours) : 8,
      hireDate,
      status,
      avatar: avatar.trim() || undefined,
      signatureDataUrl: signatureDataUrl || undefined,
      signatureEnabled: Boolean(signatureDataUrl && signatureEnabled),
      notes: notes.trim(),
    };

    const { primaryAuthRole, secondaryAuthRoles } = resolveAuthRolesFromFunctions(cleanedFuncoes);
    const safePrimaryAuthRole =
      primaryAuthRole === 'master' && currentUser.role !== 'master'
        ? 'secretaria'
        : primaryAuthRole;
    const safeSecondaryAuthRoles = secondaryAuthRoles.filter(
      (r) =>
        r !== safePrimaryAuthRole &&
        r !== 'master' &&
        (currentUser.role === 'master' || (r !== 'socio' && r !== 'diretor'))
    );

    if (editingColab) {
      onUpdateColaborador(editingColab.id, payload);
      if (payload.avatar?.startsWith('offline-media://')) {
        void attachPatchTargetToQueuedMedia(payload.avatar, {
          collection: 'colaboradores',
          recordId: editingColab.id,
          field: 'avatar',
        });
      }
      // Keep linked login account roles in sync when manager edits accumulated functions
      const linkedAcc = findLinkedAccount(editingColab);
      if (canManageAuth && linkedAcc && linkedAcc.role !== 'master') {
        const canAssignPrimary =
          currentUser.role === 'master' ||
          ((safePrimaryAuthRole !== 'socio' && safePrimaryAuthRole !== 'diretor') ||
            linkedAcc.role === safePrimaryAuthRole);
        const nextRoleForAuth = canAssignPrimary ? safePrimaryAuthRole : linkedAcc.role;
        const prevSec = (linkedAcc.secondaryRoles || []).slice().sort().join(',');
        const nextSec = safeSecondaryAuthRoles
          .filter((r) => r !== nextRoleForAuth)
          .slice()
          .sort()
          .join(',');
        if (linkedAcc.role !== nextRoleForAuth || prevSec !== nextSec) {
          void updateManagedUser({
            userId: linkedAcc.id,
            role: nextRoleForAuth,
            secondaryRoles: safeSecondaryAuthRoles.filter((r) => r !== nextRoleForAuth),
          })
            .then((res) => {
              onUpdateAuthCollections?.({ userAccounts: res.userAccounts });
            })
            .catch(() => {
              // Silent fallback: RH profile already saved
            });
        }
      }
      toast.success(`Colaborador(a) ${name} atualizado(a) com sucesso!`);
    } else {
      if (canManageAuth && colabAccessMode === 'define_now') {
        if (colabPassword.length < 6) {
          toast.error('Para liberar o login agora, informe uma senha com no mínimo 6 caracteres.');
          return;
        }
        const lowered = colabPassword.trim().toLowerCase();
        if (lowered === 'admin' || lowered === '123456' || lowered === '12345678') {
          toast.error('Por segurança, escolha uma senha diferente da senha padrão.');
          return;
        }
      }

      const created = onAddColaborador(payload);
      if (created && payload.avatar?.startsWith('offline-media://')) {
        void attachPatchTargetToQueuedMedia(payload.avatar, {
          collection: 'colaboradores',
          recordId: created.id,
          field: 'avatar',
        });
      }

      if (canManageAuth && colabAccessMode !== 'none') {
        const safeCreateRole =
          currentUser.role !== 'master' &&
          (safePrimaryAuthRole === 'socio' || safePrimaryAuthRole === 'diretor')
            ? 'secretaria'
            : safePrimaryAuthRole;
        const avatarForAuth =
          payload.avatar && !payload.avatar.startsWith('offline-media://')
            ? payload.avatar
            : undefined;
        void createManagedUser({
          name: payload.name,
          email: payload.email,
          phone: payload.phone,
          role: safeCreateRole,
          secondaryRoles: safeSecondaryAuthRoles.filter((r) => r !== safeCreateRole),
          passwordMode: colabAccessMode === 'first_access' ? 'first_access' : 'define_now',
          ...(colabAccessMode === 'define_now' ? { password: colabPassword } : {}),
          avatar: avatarForAuth,
          colaboradorId: created?.id,
        })
          .then((res) => {
            onUpdateAuthCollections?.({ userAccounts: res.userAccounts });
            if (created?.id && res.user?.id) {
              onUpdateColaborador(created.id, { userProfileId: res.user.id });
            }
            toast.success(res.message);
          })
          .catch((err: any) => {
            toast.error(
              `Ficha RH salva, mas não foi possível criar o login: ${err?.message || 'erro desconhecido'}`
            );
          });
      } else {
        toast.success(`Colaborador(a) ${name} cadastrado(a) com sucesso!`);
      }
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
    if (!isColaboradorPontoEnabled(colab)) {
      toast.warning(
        `${colab.name} está dispensado(a) de registro de ponto. Ative o ponto no cadastro para registrar.`
      );
      return;
    }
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

    if (fence?.enabled && !isSchoolManagerRole(currentUser.role)) {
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

  // Ajuste / Edição Completa de Ponto pelo Gestor (espelho de admin.html do pontoHM)
  const handleOpenAdjustPonto = (p: PontoRecord) => {
    const lunch = extractLunchTimesFromPonto(p);
    setAdjustingPonto(p);
    setAdjustDate(p.date || '');
    setAdjustStartTime(p.startTime || '08:00');
    setAdjustLunchStart(lunch.lunchStart || '');
    setAdjustLunchEnd(lunch.lunchEnd || '');
    setAdjustRealEndTime(p.realEndTime || p.expectedEndTime || '');
    setAdjustLocationName(p.locationName || '');
    setAdjustDiscountMinutes(p.discountMinutes || 0);
    setAdjustDiscountReason(p.discountReason || '');
    setAdjustManualHours('');
    setAdjustNotes(p.notes || '');
  };

  const handleSavePontoAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingPonto) return;

    if (adjustDiscountMinutes > 0 && !adjustDiscountReason.trim()) {
      toast.error('Por favor, informe a justificativa/motivo do desconto aplicado.');
      return;
    }

    const manualTrim = adjustManualHours.trim().replace(',', '.');
    const parsedManualMinutes =
      manualTrim !== '' && Number.isFinite(Number(manualTrim)) && Number(manualTrim) >= 0
        ? Math.round(Number(manualTrim) * 60)
        : null;

    if (onEditPontoFullAdmin) {
      onEditPontoFullAdmin(adjustingPonto.id, {
        date: adjustDate || adjustingPonto.date,
        startTime: adjustStartTime || adjustingPonto.startTime,
        lunchStart: adjustLunchStart,
        lunchEnd: adjustLunchEnd,
        realEndTime: adjustRealEndTime,
        locationName: adjustLocationName.trim(),
        discountMinutes: Number(adjustDiscountMinutes),
        discountReason: adjustDiscountReason.trim(),
        manualDurationMinutes: parsedManualMinutes,
        notes: adjustNotes.trim(),
        adjustedBy: currentUser.name || 'Gestor / Diretor',
      });
    } else {
      onAjustarPontoGestor(adjustingPonto.id, {
        realEndTime: adjustRealEndTime,
        discountMinutes: Number(adjustDiscountMinutes),
        discountReason: adjustDiscountReason.trim(),
        adjustedBy: currentUser.name || 'Gestor / Diretor',
        notes: adjustNotes.trim(),
      });
    }

    toast.success(`Espelho de ponto de ${adjustingPonto.colaboradorNome} atualizado.`);
    setAdjustingPonto(null);
  };

  const handleOpenHourBankModal = (colab: Colaborador) => {
    setHourBankTarget(colab);
    const currentHours = Number(((colab.hourBankMinutes || 0) / 60).toFixed(2));
    setHourBankEditHours(String(currentHours));
    const expectedMin = computeExpectedDailyWorkloadMinutes(colab);
    setHourBankDailyWorkload(String(Number((expectedMin / 60).toFixed(2))));
    setHourBankEditNotes(colab.hourBankNotes || '');
  };

  const handleSaveHourBank = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hourBankTarget || !onUpdateColaboradorHourBank) return;
    const hoursVal = Number(String(hourBankEditHours).replace(',', '.'));
    const dailyVal = Number(String(hourBankDailyWorkload).replace(',', '.'));
    if (!Number.isFinite(hoursVal)) {
      toast.error('Informe um saldo válido em horas (ex: 2.5 ou -1.5).');
      return;
    }
    const nextMin = Math.round(hoursVal * 60);
    onUpdateColaboradorHourBank(hourBankTarget.id, nextMin, {
      dailyWorkloadHours: Number.isFinite(dailyVal) && dailyVal >= 0 ? dailyVal : 8,
      notes: hourBankEditNotes.trim() || undefined,
      updatedBy: currentUser.name || 'Gestor RH',
    });
    toast.success(`Banco de horas de ${hourBankTarget.name} atualizado!`);
    setHourBankTarget(null);
  };

  const handleUploadEmployeeDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddEmployeeDocument) return;
    const colab = colaboradores.find((c) => c.id === docColabId);
    if (!colab) {
      toast.error('Selecione o colaborador destinatário.');
      return;
    }
    if (!docSelectedFile) {
      toast.error('Selecione o arquivo PDF ou imagem para enviar.');
      return;
    }
    const titleFinal = docTitle.trim() || docSelectedFile.name;

    setDocUploading(true);
    const toastId = toast.loading('Enviando documento para o cofre/Drive...');
    try {
      const saved = await saveMediaOfflineFirst(docSelectedFile, 'documentos', {
        customName: docSelectedFile.name,
      });
      const created = onAddEmployeeDocument({
        colaboradorId: colab.id,
        colaboradorNome: colab.name,
        title: titleFinal,
        category: docCategory,
        referenceMonth: docRefMonth || undefined,
        fileName: docSelectedFile.name,
        mimeType: docSelectedFile.type || 'application/pdf',
        fileUrl: saved.url,
        downloadUrl: saved.downloadUrl,
        driveFileId: saved.driveFileId,
        status: 'Pendente',
        requiresSignature: docRequiresSign,
        sentAt: new Date().toISOString(),
        sentBy: currentUser.name || 'RH / Direção',
        notes: docNotes.trim() || undefined,
      });
      if (created?.id && saved.url.startsWith('offline-media://')) {
        void attachPatchTargetToQueuedMedia(saved.url, {
          collection: 'rhDocuments',
          recordId: created.id,
          field: 'fileUrl',
          downloadField: 'downloadUrl',
          driveFileIdField: 'driveFileId',
        });
      }
      toast.dismiss(toastId);
      toast.success(`"${titleFinal}" enviado para ${colab.name}!`);
      setShowDocUploadModal(false);
      setDocTitle('');
      setDocNotes('');
      setDocSelectedFile(null);
    } catch (err: any) {
      toast.dismiss(toastId);
      toast.error(err?.message || 'Falha ao anexar documento.');
    } finally {
      setDocUploading(false);
    }
  };

  const handleOpenAdminPreviewDoc = async (doc: EmployeeDocumentRecord, signedVersion = false) => {
    const rawUrl = signedVersion && doc.signedFileUrl ? doc.signedFileUrl : doc.fileUrl;
    const resolved = await resolveMediaUrl(rawUrl);
    setAdminPreviewSigned(signedVersion);
    setAdminPreviewUrl(resolved || rawUrl);
    setAdminPreviewDoc(doc);
  };

  const openNewCargoModal = () => {
    setEditingCargoId(null);
    setCargoTitle('');
    setCargoDept('Pedagógico');
    setCargoRateType('mensal');
    setCargoSuggestedRate(0);
    setCargoCommissionPercent(0);
    setCargoClosingBonus(0);
    setCargoDesc('');
    setCargoSelectedContracts(['CLT', 'PJ']);
    setShowCargoModal(true);
  };

  const openEditCargoModal = (cargo: CargoRH) => {
    setEditingCargoId(cargo.id);
    setCargoTitle(cargo.title || '');
    setCargoDept(cargo.department || 'Geral');
    setCargoRateType(cargo.rateType || 'mensal');
    setCargoSuggestedRate(Number(cargo.suggestedSalaryOrRate || 0));
    setCargoCommissionPercent(Number(cargo.commissionPercent || 0));
    setCargoClosingBonus(Number(cargo.closingBonusPerEnrollment || 0));
    setCargoDesc(cargo.description || '');
    setCargoSelectedContracts(
      cargo.contractModels && cargo.contractModels.length > 0 ? [...cargo.contractModels] : ['CLT']
    );
    setShowCargoModal(true);
  };

  // Salvar Novo ou Editar Cargo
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

    const payload = {
      title: cargoTitle.trim(),
      department: cargoDept,
      contractModels: cargoSelectedContracts,
      rateType: cargoRateType,
      suggestedSalaryOrRate: Math.max(0, Number(cargoSuggestedRate) || 0),
      commissionPercent:
        cargoRateType === 'fixo_comissao' || cargoRateType === 'comissao'
          ? Math.max(0, Number(cargoCommissionPercent) || 0)
          : undefined,
      closingBonusPerEnrollment:
        cargoRateType === 'fixo_fechamento'
          ? Math.max(0, Number(cargoClosingBonus) || 0)
          : undefined,
      description: cargoDesc.trim(),
      active: true,
    };

    if (editingCargoId && onUpdateCargoRH) {
      onUpdateCargoRH(editingCargoId, payload);
      toast.success(`Cargo "${payload.title}" atualizado!`);
      setShowCargoModal(false);
      setEditingCargoId(null);
      return;
    }

    if (onAddCargoRH) {
      onAddCargoRH(payload);
      toast.success(`Cargo "${payload.title}" cadastrado na estrutura da escola!`);
      setShowCargoModal(false);
      setEditingCargoId(null);
      setCargoTitle('');
      setCargoDesc('');
    }
  };

  // Filtros (considera todas as funções acumuladas)
  const filteredColaboradores = useMemo(() => {
    const q = searchColab.trim().toLowerCase();
    return colaboradores.filter((c) => {
      const fns = getColaboradorFunctions(c);
      const matchSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.jobTitle || '').toLowerCase().includes(q) ||
        (c.cpf || '').includes(searchColab) ||
        fns.some(
          (f) =>
            f.title.toLowerCase().includes(q) ||
            getCatalogItemForRole(f.role).label.toLowerCase().includes(q) ||
            f.department.toLowerCase().includes(q)
        );

      const matchDept =
        deptFilter === 'todos' ||
        c.department === deptFilter ||
        fns.some((f) => f.department === deptFilter);
      const matchRegime =
        regimeFilter === 'todos' ||
        c.contractType === regimeFilter ||
        fns.some((f) => f.contractType === regimeFilter);

      return matchSearch && matchDept && matchRegime;
    });
  }, [colaboradores, searchColab, deptFilter, regimeFilter]);

  const filteredPontos = useMemo(() => {
    return pontos.filter((p) => {
      const matchColab = pontoColabFilter === 'todos' || p.colaboradorId === pontoColabFilter;
      const matchStatus = pontoStatusFilter === 'todos' || p.status === pontoStatusFilter;
      const matchDate = !pontoDateFilter || p.date === pontoDateFilter;
      const matchMonth = !pontoMonthFilter || p.date.startsWith(pontoMonthFilter);
      return matchColab && matchStatus && matchDate && matchMonth;
    });
  }, [pontos, pontoColabFilter, pontoStatusFilter, pontoDateFilter, pontoMonthFilter]);

  const filteredDocuments = useMemo(() => {
    return (employeeDocuments || [])
      .filter((d) => docFilterColab === 'todos' || d.colaboradorId === docFilterColab)
      .sort((a, b) => (b.sentAt || '').localeCompare(a.sentAt || ''));
  }, [employeeDocuments, docFilterColab]);

  // Contadores
  const hojeStr = new Date().toISOString().split('T')[0];
  const pontosHojeCount = pontos.filter((p) => p.date === hojeStr).length;
  const pontosAjustadosCount = pontos.filter((p) => p.status === 'ajustado_gestor' || p.discountMinutes > 0).length;
  const pontosEmAndamento = pontos.filter((p) => p.status === 'em_andamento');

  // Colaboradores ativos para fechamento unificado (todas as funções: fixos, sócios, docentes, freelancers e acúmulos)
  const colaboradoresAtivosFechamento = useMemo(() => {
    return colaboradores.filter((c) => c.status !== 'Desligado');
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
          {canManageAuth && (
            <button
              onClick={() => {
                setInviteModalColab(null);
                setInviteModalOpen(true);
              }}
              className="flex items-center space-x-1.5 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-md"
              title="Gerar link para o colaborador preencher o cadastro completo e criar senha"
            >
              <Link2 className="w-4 h-4" />
              <span>Enviar Link Cadastro</span>
            </button>
          )}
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
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-clip">
        {/* Navigation Tabs Header */}
        <div className="sticky top-[65px] z-20 rounded-t-2xl p-3.5 sm:p-4 border-b border-slate-200 bg-slate-50/95 backdrop-blur-sm shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto subtle-scrollbar pb-1 sm:pb-0">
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
              {
                id: 'documentos',
                label: 'Holerites & Docs',
                icon: FileCheck2,
                badge:
                  employeeDocuments.filter((d) => d.requiresSignature && d.status !== 'Assinado')
                    .length > 0
                    ? `${
                        employeeDocuments.filter(
                          (d) => d.requiresSignature && d.status !== 'Assinado'
                        ).length
                      } pend.`
                    : undefined,
              },
              { id: 'fechamento', label: 'Fechamento & Recibos (Unificado)', icon: FileText, highlight: true },
              { id: 'ocorrencias', label: 'Faltas & Ocorrências', icon: AlertTriangle },
              { id: 'cargos', label: 'Cargos & Estrutura', icon: Building },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap shrink-0 ${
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

            {activeTab === 'documentos' && onAddEmployeeDocument && (
              <button
                onClick={() => {
                  if (!docColabId && colaboradores[0]) setDocColabId(colaboradores[0].id);
                  setShowDocUploadModal(true);
                }}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
              >
                <Upload className="w-4 h-4" />
                <span>Enviar Holerite / Doc</span>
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
            {/* Solicitações Pendentes de Cadastro Completo / Senha de 1º Acesso */}
            {canManageAuth && pendingStaffRequests.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 overflow-hidden">
                <div className="px-4 py-3 border-b border-amber-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                    <h4 className="font-bold text-xs sm:text-sm text-amber-950">
                      Cadastros e Senhas Aguardando sua Aprovação ({pendingStaffRequests.length})
                    </h4>
                  </div>
                </div>
                <div className="divide-y divide-amber-200/70">
                  {pendingStaffRequests.map((acc) => {
                    const colabData = acc.pendingColaboradorData;
                    const isPasswordOnly =
                      acc.status === 'ativo' && Boolean(acc.passwordPendingApproval) && !colabData;
                    const isAwaitingUserPwd =
                      acc.status === 'pendente' &&
                      Boolean(acc.allowFirstAccessPassword) &&
                      !acc.passwordPendingApproval &&
                      !acc.hasPassword &&
                      !colabData;
                    const isExpanded = expandedPendingId === acc.id;
                    const displayRole = acc.requestedRole || acc.role;

                    return (
                      <div key={acc.id} className="p-3.5 sm:p-4 bg-white/80 space-y-2.5">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <UserAvatar
                              name={acc.name}
                              role={displayRole}
                              avatar={acc.avatar}
                              className="w-10 h-10 rounded-xl border border-slate-200 shrink-0"
                            />
                            <div className="min-w-0 space-y-0.5 text-xs">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-slate-900">{acc.name}</span>
                                {colabData && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                                    Ficha Completa
                                  </span>
                                )}
                                {acc.passwordPendingApproval && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                    {isPasswordOnly ? 'Nova senha pendente' : 'Senha de 1º acesso'}
                                  </span>
                                )}
                                {isAwaitingUserPwd && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                                    Aguardando definir senha
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-600">
                                Login: <strong className="font-mono">{acc.name}</strong> •{' '}
                                {colabData?.jobTitle || ROLE_DISPLAY_LABELS[displayRole]}
                                {colabData?.cpf ? ` • CPF ${colabData.cpf}` : ''}
                                {acc.phone ? ` • ${acc.phone}` : ''}
                              </p>
                              {colabData && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedPendingId(isExpanded ? null : acc.id)}
                                  className="text-[11px] font-bold text-indigo-700 hover:underline"
                                >
                                  {isExpanded ? 'Ocultar dados da ficha' : 'Ver dados completos (PIX, banco, assinatura)'}
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={processingPendingId === acc.id}
                              onClick={() =>
                                setPasswordModalTarget({
                                  existingAccount: acc,
                                  name: acc.name,
                                  email: acc.email,
                                  phone: acc.phone,
                                  role: displayRole,
                                  avatar: acc.avatar,
                                  colaboradorId: acc.colaboradorId,
                                })
                              }
                              className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <KeyRound className="w-3 h-3" />
                              <span>Definir Senha</span>
                            </button>
                            {!isAwaitingUserPwd && (
                              <button
                                type="button"
                                disabled={processingPendingId === acc.id}
                                onClick={() => handleApprovePendingColab(acc)}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>
                                  {colabData
                                    ? 'Aprovar & Adicionar ao Time'
                                    : isPasswordOnly
                                    ? 'Aceitar Senha'
                                    : 'Aceitar & Liberar'}
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={processingPendingId === acc.id}
                              onClick={() => handleRejectPendingColab(acc)}
                              className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <XCircle className="w-3 h-3" />
                              <span>Recusar</span>
                            </button>
                          </div>
                        </div>

                        {colabData && isExpanded && (
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                            <div>
                              <span className="text-slate-500 font-bold block">CPF / RG</span>
                              <span className="font-mono text-slate-800">
                                {colabData.cpf || '—'} {colabData.rg ? `• ${colabData.rg}` : ''}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500 font-bold block">Depto / Regime</span>
                              <span className="text-slate-800">
                                {colabData.department || '—'} • {colabData.contractType || '—'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500 font-bold block">Nascimento / E-mail</span>
                              <span className="text-slate-800">
                                {colabData.birthDate || '—'} {acc.email ? `• ${acc.email}` : ''}
                              </span>
                            </div>
                            {colabData.pixKey && (
                              <div>
                                <span className="text-slate-500 font-bold block">Chave PIX</span>
                                <span className="font-mono text-slate-800 break-all">{colabData.pixKey}</span>
                              </div>
                            )}
                            {colabData.bankInfo && (
                              <div className="sm:col-span-2">
                                <span className="text-slate-500 font-bold block">Banco</span>
                                <span className="text-slate-800">{colabData.bankInfo}</span>
                              </div>
                            )}
                            {colabData.signatureDataUrl && (
                              <div className="sm:col-span-3">
                                <span className="text-slate-500 font-bold block mb-1">Assinatura Digital</span>
                                <img
                                  src={colabData.signatureDataUrl}
                                  alt="Assinatura"
                                  className="h-10 bg-white border border-slate-200 rounded px-2 py-0.5 object-contain"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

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
                const linkedAcc = findLinkedAccount(colab);
                const isLockedMaster =
                  currentUser.role !== 'master' && linkedAcc?.role === 'master';

                const colabFuncoes = getColaboradorFunctions(colab);
                const pontoAtivo = isColaboradorPontoEnabled(colab);
                const ehSocio = isColaboradorSocio(colab);
                const resumoRemun = computeColaboradorMonthlyRemuneration(
                  colab,
                  pontos.filter((p) => p.colaboradorId === colab.id && p.date.startsWith(fechamentoMes)),
                  {
                    contracts,
                    leads,
                    mesAno: fechamentoMes,
                  }
                );

                return (
                  <div
                    key={colab.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-indigo-300 transition-all shadow-2xs flex flex-col justify-between group"
                  >
                    <div>
                      {/* Topo do card com foto */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center space-x-3 min-w-0">
                          <div className="relative shrink-0">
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
                          <div className="min-w-0">
                            <h4 className="font-bold text-slate-900 text-sm leading-tight group-hover:text-indigo-600 transition truncate">
                              {colab.name}
                            </h4>
                            <p className="text-xs font-semibold text-slate-600 mt-0.5 line-clamp-1">
                              {colab.jobTitle}
                            </p>
                            <div className="flex flex-wrap items-center gap-1 mt-1.5">
                              {colabFuncoes.map((fn) => {
                                const cat = getCatalogItemForRole(fn.role);
                                return (
                                  <span
                                    key={fn.id}
                                    className={`inline-block px-1.5 py-0.5 border text-[10px] font-bold rounded-md ${cat.badgeClass}`}
                                    title={`${fn.title} (${fn.department})`}
                                  >
                                    {fn.title || cat.shortLabel}
                                  </span>
                                );
                              })}
                              {!pontoAtivo && (
                                <span className="inline-block px-1.5 py-0.5 bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-bold rounded-md">
                                  Sem ponto
                                </span>
                              )}
                              {(colaboradorHasAnyRole(colab, ['comercial', 'diretor', 'socio']) ||
                                colab.signatureDataUrl) && (
                                <span
                                  className={`inline-block px-1.5 py-0.5 text-[10px] font-bold rounded-md ${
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
                          {canManageAuth && !isLockedMaster && (
                            <button
                              onClick={() => {
                                setInviteModalColab(colab);
                                setInviteModalOpen(true);
                              }}
                              className="p-1.5 text-slate-400 hover:text-emerald-600 rounded-lg hover:bg-emerald-50 transition"
                              title="Enviar link para o colaborador completar a própria ficha"
                            >
                              <Link2 className="w-4 h-4" />
                            </button>
                          )}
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
                          {colab.email ? (
                            <span className="truncate">{colab.email}</span>
                          ) : (
                            <span className="truncate text-slate-400 italic">E-mail não informado</span>
                          )}
                        </div>
                        <div className="flex items-center space-x-2">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {colab.phone ? (
                            <span>{maskPhone(colab.phone)}</span>
                          ) : (
                            <span className="text-slate-400 italic">Telefone não informado</span>
                          )}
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
                        {colabFuncoes.length > 1 ? (
                          <div className="pt-1.5 mt-1 border-t border-dashed border-slate-200 space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                              Remunerações por função
                            </span>
                            {colabFuncoes.map((fn) => {
                              const t = REMUNERACAO_TIPO_LABELS[fn.remunerationType] || REMUNERACAO_TIPO_LABELS.mensal;
                              const pct = Number(fn.commissionPercent || 0);
                              const closingBonus = Number(fn.closingBonusPerEnrollment || 0);
                              let valText = 'A combinar';
                              if (fn.remunerationType === 'fixo_comissao') {
                                valText = `${formatCurrencyBRL(fn.amount)} + ${pct}%`;
                              } else if (fn.remunerationType === 'fixo_fechamento') {
                                valText = `${formatCurrencyBRL(fn.amount)} + ${formatCurrencyBRL(closingBonus)}/matr.`;
                              } else if (fn.remunerationType === 'comissao' && pct > 0) {
                                valText = `${pct}%${fn.amount > 0 ? ` + ${formatCurrencyBRL(fn.amount)}` : ''}`;
                              } else if (fn.amount > 0) {
                                valText = `${formatCurrencyBRL(fn.amount)}${t.unit === '/mês' ? '' : t.unit}`;
                              }
                              return (
                                <div
                                  key={fn.id}
                                  className="flex items-center justify-between gap-2 text-[11px]"
                                >
                                  <span className="text-slate-600 truncate">
                                    {fn.title} <span className="text-slate-400">({t.short})</span>
                                  </span>
                                  <span className="font-mono font-semibold text-slate-800 whitespace-nowrap">
                                    {valText}
                                  </span>
                                </div>
                              );
                            })}
                            {resumoRemun.totalEstimadoMensal > 0 && (
                              <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-100">
                                <span className="font-bold text-emerald-800">Unificado (est.):</span>
                                <span className="font-mono font-extrabold text-emerald-700">
                                  {formatCurrencyBRL(resumoRemun.totalEstimadoMensal)}
                                </span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-500 font-medium">Remuneração:</span>
                            <span className="font-bold text-emerald-700 font-mono">
                              {(() => {
                                const fn0 = colabFuncoes[0];
                                if (!fn0) return 'A combinar';
                                if (fn0.remunerationType === 'fixo_comissao') {
                                  return `${formatCurrencyBRL(fn0.amount)} + ${Number(fn0.commissionPercent || 0)}%`;
                                }
                                if (fn0.remunerationType === 'fixo_fechamento') {
                                  return `${formatCurrencyBRL(fn0.amount)} + ${formatCurrencyBRL(Number(fn0.closingBonusPerEnrollment || 0))}/matr.`;
                                }
                                if (fn0.remunerationType === 'comissao' && Number(fn0.commissionPercent || 0) > 0) {
                                  return `${Number(fn0.commissionPercent)}%${fn0.amount > 0 ? ` + ${formatCurrencyBRL(fn0.amount)}` : ''}`;
                                }
                                if (fn0.amount > 0) {
                                  const t0 = REMUNERACAO_TIPO_LABELS[fn0.remunerationType] || REMUNERACAO_TIPO_LABELS.mensal;
                                  return `${formatCurrencyBRL(fn0.amount)}${
                                    t0.unit === '/mês'
                                      ? fn0.remunerationType === 'pro_labore'
                                        ? ' (pró-labore)'
                                        : ''
                                      : t0.unit
                                  }`;
                                }
                                return 'A combinar';
                              })()}
                            </span>
                          </div>
                        )}
                        {colab.pixKey && (
                          <div className="flex items-center justify-between text-[11px] truncate">
                            <span className="text-slate-500 font-medium">Chave PIX:</span>
                            <span className="font-mono text-slate-700 truncate">{colab.pixKey}</span>
                          </div>
                        )}
                        {pontoAtivo && (
                          <div className="flex items-center justify-between text-[11px] pt-1 border-t border-dashed border-slate-200">
                            <span className="text-slate-500 font-medium">Banco de Horas:</span>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`font-mono font-bold px-1.5 py-0.5 rounded ${
                                  (colab.hourBankMinutes || 0) >= 0
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-rose-50 text-rose-700'
                                }`}
                              >
                                {formatSignedMinutesHM(colab.hourBankMinutes || 0)}
                              </span>
                              {onUpdateColaboradorHourBank && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenHourBankModal(colab)}
                                  className="text-[10px] font-bold text-indigo-600 hover:underline"
                                  title="Editar Banco de Horas e Carga Diária"
                                >
                                  Editar
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Botões de Acesso (Senha) & Ponto Presencial com GPS */}
                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                      {canManageAuth && !isLockedMaster && (
                        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px]">
                          <div className="min-w-0">
                            <span className="text-slate-500 block text-[10px]">
                              Acesso (login = nome)
                            </span>
                            <span
                              className={`font-bold truncate block ${
                                linkedAcc?.passwordPendingApproval
                                  ? 'text-amber-700'
                                  : linkedAcc?.status === 'ativo' && linkedAcc.hasPassword !== false
                                  ? 'text-emerald-700'
                                  : linkedAcc?.allowFirstAccessPassword
                                  ? 'text-indigo-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              {linkedAcc?.passwordPendingApproval
                                ? 'Senha aguardando aceite'
                                : linkedAcc?.status === 'ativo' && linkedAcc.hasPassword !== false
                                ? 'Login ativo'
                                : linkedAcc?.allowFirstAccessPassword
                                ? 'Aguardando 1º acesso'
                                : linkedAcc
                                ? `Status: ${linkedAcc.status}`
                                : 'Sem senha cadastrada'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const mappedRole = mapColaboradorRoleToAuthRole(colab.role);
                              const safeRole =
                                mappedRole === 'master' && currentUser.role !== 'master'
                                  ? 'secretaria'
                                  : mappedRole;
                              setPasswordModalTarget({
                                existingAccount: linkedAcc,
                                name: linkedAcc?.name || colab.name,
                                email: linkedAcc?.email || colab.email,
                                phone: linkedAcc?.phone || colab.phone,
                                role: linkedAcc?.role || safeRole,
                                avatar:
                                  linkedAcc?.avatar ||
                                  (colab.avatar && !colab.avatar.startsWith('offline-media://')
                                    ? colab.avatar
                                    : undefined),
                                colaboradorId: colab.id,
                              });
                            }}
                            className="px-2.5 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
                            title="Definir, redefinir ou liberar senha para 1º acesso"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>
                              {linkedAcc?.hasPassword ? 'Redefinir Senha' : 'Definir Senha'}
                            </span>
                          </button>
                        </div>
                      )}

                      {!pontoAtivo ? (
                        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-[11px] text-slate-600">
                          <span className="font-bold flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                            <span>Dispensado de Ponto</span>
                          </span>
                          <span className="text-[10px] text-slate-500 font-medium">
                            {isColaboradorPureSocio(colab)
                              ? 'Sócio'
                              : ehSocio
                              ? 'Sócio (opc.)'
                              : 'Desabilitado'}
                          </span>
                        </div>
                      ) : pontoHoje ? (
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

            {/* Filtros de Ponto & Exportação Espelho PDF (espelho de admin.html) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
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

              <input
                type="date"
                value={pontoDateFilter}
                onChange={(e) => setPontoDateFilter(e.target.value)}
                title="Filtrar por data específica"
                className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
              />

              <input
                type="month"
                value={pontoMonthFilter}
                onChange={(e) => setPontoMonthFilter(e.target.value)}
                title="Filtrar por mês"
                className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
              />

              <div className="flex items-center gap-2">
                {(pontoDateFilter || pontoMonthFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPontoDateFilter('');
                      setPontoMonthFilter('');
                    }}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
                  >
                    Limpar Datas
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const targetColab =
                      pontoColabFilter !== 'todos'
                        ? colaboradores.find((c) => c.id === pontoColabFilter)
                        : colaboradores[0];
                    if (!targetColab) {
                      toast.warning('Cadastre ou selecione um colaborador para gerar o Espelho PDF.');
                      return;
                    }
                    generateEspelhoPontoPdf({
                      schoolInfo,
                      colaborador: targetColab,
                      pontos,
                      monthRef: pontoMonthFilter || fechamentoMes || 'todos',
                    });
                    toast.success(`Espelho de ponto PDF de ${targetColab.name} gerado!`);
                  }}
                  className="flex-1 px-3 py-2.5 bg-slate-900 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Espelho PDF</span>
                </button>
              </div>
            </div>

            {pontoColabFilter !== 'todos' && (() => {
              const selColab = colaboradores.find((c) => c.id === pontoColabFilter);
              if (!selColab) return null;
              const bankMin = selColab.hourBankMinutes || 0;
              return (
                <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    {bankMin >= 0 ? (
                      <TrendingUp className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <TrendingDown className="w-4 h-4 text-rose-600" />
                    )}
                    <div>
                      <span className="font-bold text-slate-900">{selColab.name}</span>
                      <span className="text-slate-600 ml-2">
                        Carga diária: {formatMinutesHM(computeExpectedDailyWorkloadMinutes(selColab))}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-mono font-black text-sm ${
                        bankMin >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      Banco de Horas: {formatSignedMinutesHM(bankMin)}
                    </span>
                    {onUpdateColaboradorHourBank && (
                      <button
                        type="button"
                        onClick={() => handleOpenHourBankModal(selColab)}
                        className="px-3 py-1 bg-white border border-indigo-200 text-indigo-700 rounded-lg font-bold hover:bg-indigo-100"
                      >
                        Ajustar Banco
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Lista / Tabela de Pontos */}
            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Data & Horário</th>
                    <th className="py-3 px-4">Colaborador(a)</th>
                    <th className="py-3 px-4">Tipo & Atividade</th>
                    <th className="py-3 px-4">Localização & GPS</th>
                    <th className="py-3 px-4">Pausas / Almoço</th>
                    <th className="py-3 px-4 text-center">Duração Líquida</th>
                    <th className="py-3 px-4 text-center">Saldo / Descontos</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPontos.map((p) => {
                    const isOpen = p.status === 'em_andamento';
                    const hasDiscount = (p.discountMinutes || 0) > 0;
                    const horasDecimais = Number((p.durationMinutes / 60).toFixed(2));
                    const pausasAbertas = (p.pausas || []).filter((pa) => !pa.endTime);
                    const lunch = extractLunchTimesFromPonto(p);
                    const targetColab = colaboradores.find((c) => c.id === p.colaboradorId);
                    const expectedMin =
                      p.expectedWorkloadMinutes ?? computeExpectedDailyWorkloadMinutes(targetColab);
                    const dayOv = isOpen
                      ? null
                      : p.overtimeMinutes !== undefined
                      ? p.overtimeMinutes
                      : p.durationMinutes - expectedMin;

                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-bold text-slate-900 block">
                            {new Date(p.date + 'T00:00:00').toLocaleDateString('pt-BR')}
                          </span>
                          <span className="font-mono text-slate-600 block text-[11px]">
                            {p.startTime} - {p.realEndTime || p.expectedEndTime || (isOpen ? 'Em aberto...' : '--:--')}
                          </span>
                          {(lunch.lunchStart || lunch.lunchEnd) && (
                            <span className="font-mono text-[10px] text-amber-700 block">
                              Almoço: {lunch.lunchStart || '--:--'} - {lunch.lunchEnd || '...'}
                            </span>
                          )}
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
                                {formatMinutesHM(p.durationMinutes)}
                              </span>
                              <span className="text-[10px] text-slate-500">({horasDecimais}h)</span>
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center whitespace-nowrap space-y-0.5">
                          {dayOv !== null && (
                            <span
                              className={`block font-mono font-bold text-[11px] ${
                                dayOv >= 0 ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {formatSignedMinutesHM(dayOv)}
                            </span>
                          )}
                          {hasDiscount ? (
                            <div>
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-bold text-[10px] border border-amber-200">
                                -{p.discountMinutes} min
                              </span>
                              {p.discountReason && (
                                <span className="block text-[10px] text-amber-800 font-medium truncate max-w-[130px] mx-auto mt-0.5" title={p.discountReason}>
                                  {p.discountReason}
                                </span>
                              )}
                            </div>
                          ) : (
                            dayOv === null && <span className="text-slate-400 text-[11px]">—</span>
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
                            title="Editar horários completos, almoço, local e descontos"
                          >
                            Editar / Ajustar
                          </button>
                          {onDeletePonto && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  open: true,
                                  title: 'Excluir Registro de Ponto',
                                  message: `Deseja realmente excluir o ponto de ${p.colaboradorNome} em ${new Date(
                                    p.date + 'T00:00:00'
                                  ).toLocaleDateString('pt-BR')}? O saldo no Banco de Horas será recalculado automaticamente.`,
                                  confirmLabel: 'Excluir Ponto',
                                  variant: 'danger',
                                  onConfirm: () => {
                                    onDeletePonto(p.id);
                                    toast.success('Registro de ponto excluído.');
                                    setConfirmState((prev) => ({ ...prev, open: false }));
                                  },
                                })
                              }
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition inline-flex items-center"
                              title="Excluir registro de ponto"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2B: HOLERITES & DOCUMENTOS DO TIME (ENVIO + ASSINATURA DIGITAL) */}
        {activeTab === 'documentos' && (
          <div className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-indigo-50/60 rounded-2xl border border-indigo-100">
              <div>
                <h3 className="font-bold text-indigo-950 text-base flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-indigo-600" />
                  <span>Holerites, Folhas de Ponto &amp; Documentos da Equipe</span>
                </h3>
                <p className="text-xs text-indigo-800 mt-0.5">
                  Envie PDFs ou imagens para o colaborador visualizar, baixar e assinar digitalmente no próprio PDF direto pelo Portal do Ponto.
                </p>
              </div>
              <select
                value={docFilterColab}
                onChange={(e) => setDocFilterColab(e.target.value)}
                className="px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs font-semibold text-slate-800"
              >
                <option value="todos">Todos os Colaboradores</option>
                {colaboradores.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {filteredDocuments.length === 0 ? (
              <div className="p-10 text-center border border-dashed border-slate-300 rounded-2xl text-xs text-slate-500 space-y-2">
                <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="font-semibold">Nenhum documento enviado ainda.</p>
                {onAddEmployeeDocument && (
                  <button
                    type="button"
                    onClick={() => setShowDocUploadModal(true)}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold inline-flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Enviar Primeiro Documento</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">Documento</th>
                      <th className="py-3 px-4">Colaborador</th>
                      <th className="py-3 px-4">Competência</th>
                      <th className="py-3 px-4 text-center">Status Assinatura</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDocuments.map((doc) => (
                      <tr key={doc.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                            {doc.category}
                          </span>
                          <p className="font-bold text-slate-900 mt-1">{doc.title}</p>
                          <p className="text-[11px] text-slate-500 truncate max-w-[260px]">
                            {doc.signedFileName || doc.fileName}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-800 block">{doc.colaboradorNome}</span>
                          <span className="text-[11px] text-slate-400">
                            Enviado em {new Date(doc.sentAt).toLocaleDateString('pt-BR')}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700">
                          {doc.referenceMonth || '—'}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              doc.status === 'Assinado'
                                ? 'bg-emerald-100 text-emerald-800'
                                : doc.status === 'Visualizado'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {doc.status}
                          </span>
                          {doc.signedAt && (
                            <span className="block text-[10px] text-emerald-700 mt-0.5">
                              {new Date(doc.signedAt).toLocaleString('pt-BR')}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => void handleOpenAdminPreviewDoc(doc, false)}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold"
                          >
                            Original
                          </button>
                          {doc.status === 'Assinado' && doc.signedFileUrl && (
                            <button
                              type="button"
                              onClick={() => void handleOpenAdminPreviewDoc(doc, true)}
                              className="px-2.5 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <PenTool className="w-3 h-3" />
                              <span>Ver Assinado</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              const useSigned = Boolean(doc.signedFileUrl);
                              const res = await downloadFileSmart({
                                fileUrl: useSigned ? doc.signedFileUrl : doc.fileUrl,
                                downloadUrl: useSigned ? doc.signedDownloadUrl : doc.downloadUrl,
                                driveFileId: useSigned ? doc.signedDriveFileId : doc.driveFileId,
                                fileName: useSigned ? doc.signedFileName || doc.fileName : doc.fileName,
                              });
                              if (res.ok) toast.success(res.message || 'Download iniciado!');
                              else toast.error(res.message || 'Arquivo indisponível.');
                            }}
                            className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>Baixar</span>
                          </button>
                          {onDeleteEmployeeDocument && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  open: true,
                                  title: 'Excluir Documento',
                                  message: `Remover "${doc.title}" enviado para ${doc.colaboradorNome}?`,
                                  confirmLabel: 'Excluir',
                                  variant: 'danger',
                                  onConfirm: () => {
                                    onDeleteEmployeeDocument(doc.id);
                                    toast.success('Documento removido.');
                                    setConfirmState((prev) => ({ ...prev, open: false }));
                                  },
                                })
                              }
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 inline-flex items-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: FECHAMENTO UNIFICADO & RECIBOS DISCRIMINADOS POR FUNÇÃO */}
        {activeTab === 'fechamento' && (
          <div className="p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-indigo-50/60 rounded-2xl border border-indigo-100">
              <div>
                <h3 className="font-bold text-indigo-950 text-base flex items-center gap-2">
                  <Award className="w-5 h-5 text-indigo-600" />
                  <span>Fechamento Mensal Unificado &amp; Recibos Discriminados</span>
                </h3>
                <p className="text-xs text-indigo-800 mt-0.5">
                  Calcula cada função acumulada separadamente (fixo, pró-labore, hora-aula, diária e comissão) e apresenta o total unificado por colaborador.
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
              const payrollRows = colaboradoresAtivosFechamento.map((colab) => {
                const pontosDoMes = pontos.filter(
                  (p) => p.colaboradorId === colab.id && p.date.startsWith(fechamentoMes)
                );
                const resumo = computeColaboradorMonthlyRemuneration(colab, pontosDoMes, {
                  contracts,
                  leads,
                  mesAno: fechamentoMes,
                });
                return { colab, pontosDoMes, resumo };
              });

              const totalFixos = Number(
                payrollRows.reduce((acc, r) => acc + r.resumo.totalFixo, 0).toFixed(2)
              );
              const totalProLabore = Number(
                payrollRows.reduce((acc, r) => acc + r.resumo.totalProLabore, 0).toFixed(2)
              );
              const totalVariaveis = Number(
                payrollRows.reduce((acc, r) => acc + r.resumo.totalVariavel, 0).toFixed(2)
              );
              const totalFolhaMes = Number(
                payrollRows.reduce((acc, r) => acc + r.resumo.totalUnificado, 0).toFixed(2)
              );
              const bankAccounts = financialAccounts.filter((a) => a.type !== 'cartao_credito');

              const visibleRows = payrollRows.filter(({ resumo }) => {
                if (fechamentoFilter === 'acumulo') return resumo.hasMultipleFunctions;
                if (fechamentoFilter === 'variaveis') return resumo.hasHourlyOrDaily;
                if (fechamentoFilter === 'fixos')
                  return resumo.totalFixo > 0 || resumo.totalProLabore > 0;
                return true;
              });

              return (
                <>
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 bg-emerald-50/70 rounded-2xl border border-emerald-200">
                    <div className="flex flex-wrap items-center gap-5 text-xs">
                      <div>
                        <span className="text-emerald-800 block font-medium">Salários Fixos</span>
                        <strong className="text-slate-900 text-sm font-mono">
                          {formatCurrencyBRL(totalFixos)}
                        </strong>
                      </div>
                      {totalProLabore > 0 && (
                        <div>
                          <span className="text-violet-800 block font-medium">Pró-Labore / Sócios</span>
                          <strong className="text-violet-900 text-sm font-mono">
                            {formatCurrencyBRL(totalProLabore)}
                          </strong>
                        </div>
                      )}
                      <div>
                        <span className="text-emerald-800 block font-medium">
                          Horas / Diárias / Comissões
                        </span>
                        <strong className="text-slate-900 text-sm font-mono">
                          {formatCurrencyBRL(totalVariaveis)}
                        </strong>
                      </div>
                      <div className="pl-3 border-l border-emerald-300">
                        <span className="text-emerald-900 block font-bold">
                          Total Unificado ({fechamentoMes})
                        </span>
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
                              title: 'Lançar Folha Unificada no Financeiro',
                              message: `Confirmar o lançamento da folha de pagamento de ${fechamentoMes} no valor total unificado de ${formatCurrencyBRL(totalFolhaMes)}?\n\nFixos: ${formatCurrencyBRL(totalFixos)}${totalProLabore > 0 ? ` • Pró-Labore: ${formatCurrencyBRL(totalProLabore)}` : ''} • Variáveis (horas/diárias/comissões): ${formatCurrencyBRL(totalVariaveis)}`,
                              confirmLabel: 'Lançar Folha',
                              variant: 'default',
                              onConfirm: () => {
                                const res = onPostPayrollToFinance(
                                  fechamentoMes,
                                  totalFolhaMes,
                                  `Folha de Pagamento ${fechamentoMes} (${payrollRows.length} colaboradores)`,
                                  payrollAccountId || undefined
                                );
                                if (res.alreadyPosted) {
                                  toast.warning(
                                    `A folha de ${fechamentoMes} já foi lançada anteriormente no Financeiro.`
                                  );
                                } else if (res.ok) {
                                  toast.success(
                                    `Folha de ${fechamentoMes} (${formatCurrencyBRL(totalFolhaMes)}) lançada no Financeiro!`
                                  );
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

                  {/* Filtros rápidos do fechamento */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {[
                      { id: 'todos', label: `Todos (${payrollRows.length})` },
                      {
                        id: 'acumulo',
                        label: `Com Acúmulo de Funções (${
                          payrollRows.filter((r) => r.resumo.hasMultipleFunctions).length
                        })`,
                      },
                      {
                        id: 'variaveis',
                        label: `Horistas & Diárias (${
                          payrollRows.filter((r) => r.resumo.hasHourlyOrDaily).length
                        })`,
                      },
                      {
                        id: 'fixos',
                        label: `Fixos & Pró-Labore (${
                          payrollRows.filter(
                            (r) => r.resumo.totalFixo > 0 || r.resumo.totalProLabore > 0
                          ).length
                        })`,
                      },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFechamentoFilter(opt.id as any)}
                        className={`px-3 py-1.5 rounded-xl border font-bold transition ${
                          fechamentoFilter === opt.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {/* Tabela Unificada de Remunerações */}
                  <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4">Colaborador(a)</th>
                          <th className="py-3 px-4">Remunerações Separadas por Função</th>
                          <th className="py-3 px-4 text-center">Dia de Pgto</th>
                          <th className="py-3 px-4 text-center">Ponto / Horas</th>
                          <th className="py-3 px-4 text-center">Descontos</th>
                          <th className="py-3 px-4 text-right">Total Unificado</th>
                          <th className="py-3 px-4 text-right">Recibo Oficial</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {visibleRows.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-slate-500">
                              Nenhum colaborador encontrado neste filtro.
                            </td>
                          </tr>
                        ) : (
                          visibleRows.map(({ colab, resumo }) => {
                            const pontoAtivo = isColaboradorPontoEnabled(colab);
                            const horasLiq = Number((resumo.totalMinutosLiquidos / 60).toFixed(2));
                            return (
                              <tr key={colab.id} className="hover:bg-slate-50 transition align-top">
                                <td className="py-3 px-4">
                                  <div className="flex items-center space-x-2.5">
                                    <ResolvedImage
                                      src={colab.avatar}
                                      fallbackSrc={`https://ui-avatars.com/api/?name=${encodeURIComponent(colab.name)}&background=6366f1&color=fff&bold=true`}
                                      alt={colab.name}
                                      className="w-8 h-8 rounded-xl object-cover border border-slate-200 shrink-0"
                                    />
                                    <div className="min-w-0">
                                      <span className="font-bold text-slate-900 block">
                                        {colab.name}
                                      </span>
                                      <span className="font-mono text-slate-500 text-[10px] block">
                                        {colab.cpf || 'CPF não informado'}
                                      </span>
                                      {resumo.hasMultipleFunctions && (
                                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                                          {resumo.items.length} funções acumuladas
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                <td className="py-3 px-4">
                                  <div className="space-y-1 min-w-[230px]">
                                    {resumo.items.map((item) => {
                                      const cat = getCatalogItemForRole(item.funcao.role);
                                      return (
                                        <div
                                          key={item.funcao.id}
                                          className="flex items-center justify-between gap-3 px-2 py-1 rounded-lg bg-slate-50 border border-slate-100 text-[11px]"
                                        >
                                          <div className="min-w-0">
                                            <span
                                              className={`inline-block px-1.5 py-0.2 rounded border text-[9px] font-extrabold mr-1.5 ${cat.badgeClass}`}
                                            >
                                              {item.typeLabel}
                                            </span>
                                            <span className="font-semibold text-slate-800">
                                              {item.funcao.title}
                                            </span>
                                            <span className="block text-[10px] text-slate-500">
                                              {item.unitsLabel}
                                            </span>
                                          </div>
                                          <span className="font-mono font-bold text-slate-900 whitespace-nowrap">
                                            {formatCurrencyBRL(item.net)}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </td>

                                <td className="py-3 px-4 text-center whitespace-nowrap">
                                  <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded text-[11px] border border-indigo-100">
                                    {colab.paymentDay || '5º dia útil'}
                                  </span>
                                </td>

                                <td className="py-3 px-4 text-center whitespace-nowrap">
                                  {!pontoAtivo && resumo.totalPontos === 0 ? (
                                    <span className="inline-block px-2 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200 text-[10px] font-bold">
                                      Sem ponto
                                    </span>
                                  ) : resumo.totalPontos > 0 ? (
                                    <>
                                      <span className="font-bold text-indigo-700 text-sm block">
                                        {horasLiq}h
                                      </span>
                                      <span className="text-[10px] text-slate-500">
                                        {resumo.totalPontos}{' '}
                                        {resumo.totalPontos === 1 ? 'registro' : 'registros'}
                                      </span>
                                    </>
                                  ) : (
                                    <span className="text-slate-400">0h</span>
                                  )}
                                </td>

                                <td className="py-3 px-4 text-center whitespace-nowrap">
                                  {resumo.totalMinutosDescontados > 0 ? (
                                    <span className="text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded text-[11px]">
                                      -{resumo.totalMinutosDescontados} min
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>

                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <span className="font-extrabold text-emerald-700 text-sm font-mono block">
                                    {formatCurrencyBRL(resumo.totalUnificado)}
                                  </span>
                                  {resumo.hasMultipleFunctions && (
                                    <span className="text-[10px] text-slate-400">
                                      soma das {resumo.items.length} funções
                                    </span>
                                  )}
                                </td>

                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <button
                                    onClick={() => setReciboTargetColab(colab)}
                                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 ml-auto shadow-2xs"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>Gerar Recibo</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Cargos, Funções &amp; Modelos de Contrato</h3>
                <p className="text-xs text-slate-500">
                  Cargos básicos da escola (Diretor, Secretaria, Comercial, Marketing, Limpeza, Professor, Instrutor e Freelancer). Todos podem ser editados ou excluídos.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {onRestoreBasicCargosRH && (
                  <button
                    type="button"
                    onClick={() => {
                      const added = onRestoreBasicCargosRH();
                      if (typeof added === 'number' && added > 0) {
                        toast.success(`${added} cargo(s) básico(s) restaurado(s).`);
                      } else {
                        toast.info('Todos os cargos básicos já estão cadastrados.');
                      }
                    }}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Restaurar Básicos</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={openNewCargoModal}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Adicionar Cargo</span>
                </button>
              </div>
            </div>

            {cargosRH.length === 0 ? (
              <div className="p-8 bg-slate-50 border border-dashed border-slate-300 rounded-2xl text-center text-xs text-slate-500 space-y-2">
                <p className="font-semibold text-slate-700">Nenhum cargo cadastrado.</p>
                <p>Adicione um novo cargo ou restaure os 8 cargos básicos da escola.</p>
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {cargosRH.map((cargo) => (
                <div key={cargo.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col justify-between hover:border-indigo-300 transition">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                        {cargo.department}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {onUpdateCargoRH && (
                          <button
                            type="button"
                            onClick={() => openEditCargoModal(cargo)}
                            title="Editar cargo"
                            className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDeleteCargoRH && (
                          <button
                            type="button"
                            title="Excluir cargo"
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
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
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
                      {cargo.rateType === 'fixo_comissao'
                        ? `R$ ${Number(cargo.suggestedSalaryOrRate || 0).toFixed(2)} + ${Number(cargo.commissionPercent || 0)}%`
                        : cargo.rateType === 'fixo_fechamento'
                        ? `R$ ${Number(cargo.suggestedSalaryOrRate || 0).toFixed(2)} + R$ ${Number(cargo.closingBonusPerEnrollment || 0).toFixed(2)}/matr.`
                        : cargo.suggestedSalaryOrRate && cargo.suggestedSalaryOrRate > 0
                        ? cargo.rateType === 'hora'
                          ? `R$ ${cargo.suggestedSalaryOrRate.toFixed(2)}/hora`
                          : cargo.rateType === 'diaria'
                          ? `R$ ${cargo.suggestedSalaryOrRate.toFixed(2)}/diária`
                          : `R$ ${cargo.suggestedSalaryOrRate.toFixed(2)}/mês`
                        : 'A definir'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            )}
          </div>
        )}
      </div>

      {/* MODAL 1: CADASTRAR OU EDITAR COLABORADOR COM UPLOAD E CÂMERA */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-2 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-2xl w-full max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] flex flex-col shadow-2xl overflow-hidden">
            <div className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-100 px-4 sm:px-6 py-3.5 sm:py-4 bg-white">
              <h3 className="font-bold text-slate-900 text-sm sm:text-lg flex items-center gap-2 min-w-0">
                <UserCheck className="w-5 h-5 text-indigo-600 shrink-0" />
                <span className="truncate">
                  {editingColab ? 'Editar Colaborador(a)' : 'Cadastrar Novo Colaborador no Time'}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Fechar modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveColaborador}
              className="flex-1 min-h-0 flex flex-col text-xs overflow-hidden"
            >
              <div className="flex-1 min-h-0 overflow-y-auto subtle-scrollbar px-4 sm:px-6 py-4 space-y-4">
              {/* Seção de Foto do Colaborador (Upload do PC ou Tirar pela Câmera) */}
              <div className="p-3.5 sm:p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center gap-3.5 sm:gap-4">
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

              {/* Modo Rápido Freelancer (Serviço Único / Palestra / Aula Avulsa) */}
              <div className="p-3 rounded-2xl bg-cyan-50/70 border border-cyan-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="font-bold text-cyan-950 text-xs">
                    Tipo de Ficha: {isFreelancerCadastro ? 'Freelancer / Serviço Único (só Nome obrigatório)' : 'Cadastro Completo Padrão'}
                  </p>
                  <p className="text-[11px] text-cyan-800/90 mt-0.5 leading-snug">
                    {isFreelancerCadastro
                      ? 'Para serviços avulsos, palestras ou aulas únicas (inclusive Professor Freelancer), apenas o Nome Completo é obrigatório.'
                      : 'Para equipe fixa (CLT/PJ/Horista), informe Nome, E-mail, Telefone e CPF.'}
                  </p>
                </div>
                <div className="inline-flex rounded-xl bg-white p-1 border border-cyan-200 shrink-0 self-start sm:self-center">
                  <button
                    type="button"
                    onClick={() => handleToggleQuickFreelancer(false)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                      !isFreelancerCadastro
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Completo
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleQuickFreelancer(true)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                      isFreelancerCadastro
                        ? 'bg-cyan-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-cyan-50'
                    }`}
                  >
                    Freelancer (Só Nome)
                  </button>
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
                  <label className="block font-semibold text-slate-700 mb-1">
                    E-mail Institucional {isFreelancerCadastro ? <span className="text-slate-400 font-normal">(opcional)</span> : '*'}
                  </label>
                  <input
                    type="email"
                    required={!isFreelancerCadastro}
                    placeholder={isFreelancerCadastro ? 'Opcional para freelancer' : STANDARD_PLACEHOLDERS.email}
                    value={email}
                    onChange={(e) => setEmail(normalizeEmail(e.target.value))}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Contato / WhatsApp {isFreelancerCadastro ? <span className="text-slate-400 font-normal">(opcional)</span> : '*'}
                  </label>
                  <input
                    type="tel"
                    required={!isFreelancerCadastro}
                    placeholder={isFreelancerCadastro ? 'Opcional' : STANDARD_PLACEHOLDERS.phone}
                    value={phone}
                    onChange={(e) => setPhone(maskPhone(e.target.value))}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    CPF {isFreelancerCadastro ? <span className="text-slate-400 font-normal">(opcional)</span> : '*'}
                  </label>
                  <input
                    type="text"
                    required={!isFreelancerCadastro}
                    placeholder={isFreelancerCadastro ? 'Opcional' : STANDARD_PLACEHOLDERS.cpf}
                    value={cpf}
                    onChange={(e) => setCpf(maskCPF(e.target.value))}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">RG</label>
                  <input
                    type="text"
                    placeholder={STANDARD_PLACEHOLDERS.rg}
                    value={rg}
                    onChange={(e) => setRg(maskRG(e.target.value))}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono"
                  />
                </div>
              </div>

              {/* Dados Pessoais Demográficos & Endereço com Busca por CEP */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Data de Nascimento
                    </label>
                    <input
                      type="date"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl p-2.5 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Sexo</label>
                    <select
                      value={gender}
                      onChange={(e) =>
                        setGender(e.target.value as NonNullable<Colaborador['gender']> | '')
                      }
                      className="w-full border border-slate-300 rounded-xl p-2.5 bg-white"
                    >
                      <option value="">Não informado</option>
                      <option value="Feminino">Feminino</option>
                      <option value="Masculino">Masculino</option>
                      <option value="Outro">Outro</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">CEP</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder={STANDARD_PLACEHOLDERS.cep}
                        value={addrZip}
                        onChange={async (e) => {
                          const masked = maskCEP(e.target.value);
                          setAddrZip(masked);
                          if (masked.replace(/\D/g, '').length === 8) {
                            setIsLoadingCep(true);
                            const res = await fetchAddressByCep(masked);
                            setIsLoadingCep(false);
                            if (res.found) {
                              setAddrZip(res.cep);
                              setAddrStreet((prev) => res.street || prev);
                              setAddrComplement((prev) => res.complement || prev);
                              setAddrNeighborhood((prev) => res.neighborhood || prev);
                              setAddrCity((prev) => res.city || prev);
                              setAddrState((prev) => res.state || prev);
                              toast.success('Endereço localizado pelo CEP!');
                            } else if (res.error) {
                              toast.error(res.error);
                            }
                          }
                        }}
                        className="flex-1 min-w-0 border border-slate-300 rounded-xl p-2.5 font-mono bg-white"
                      />
                      <button
                        type="button"
                        disabled={isLoadingCep}
                        onClick={async () => {
                          setIsLoadingCep(true);
                          const res = await fetchAddressByCep(addrZip);
                          setIsLoadingCep(false);
                          if (res.found) {
                            setAddrZip(res.cep);
                            setAddrStreet((prev) => res.street || prev);
                            setAddrComplement((prev) => res.complement || prev);
                            setAddrNeighborhood((prev) => res.neighborhood || prev);
                            setAddrCity((prev) => res.city || prev);
                            setAddrState((prev) => res.state || prev);
                            toast.success('Endereço localizado pelo CEP!');
                          } else {
                            toast.error(res.error || 'CEP não encontrado.');
                          }
                        }}
                        className="px-3 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white font-semibold flex items-center justify-center shrink-0"
                        title="Buscar endereço pelo CEP"
                      >
                        {isLoadingCep ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Search className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <label className="block font-semibold text-slate-700 mb-1">Logradouro / Rua</label>
                    <input
                      type="text"
                      placeholder="Rua, avenida, praça..."
                      value={addrStreet}
                      onChange={(e) => setAddrStreet(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl p-2.5 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Número</label>
                    <input
                      type="text"
                      placeholder="Nº"
                      value={addrNumber}
                      onChange={(e) => setAddrNumber(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl p-2.5 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block font-semibold text-slate-700 mb-1">Complemento</label>
                    <input
                      type="text"
                      placeholder="Apto, bloco, casa..."
                      value={addrComplement}
                      onChange={(e) => setAddrComplement(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl p-2.5 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block font-semibold text-slate-700 mb-1">Bairro</label>
                    <input
                      type="text"
                      placeholder="Bairro"
                      value={addrNeighborhood}
                      onChange={(e) => setAddrNeighborhood(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl p-2.5 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block font-semibold text-slate-700 mb-1">Cidade</label>
                    <input
                      type="text"
                      placeholder="Cidade"
                      value={addrCity}
                      onChange={(e) => setAddrCity(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl p-2.5 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">UF</label>
                    <input
                      type="text"
                      maxLength={2}
                      placeholder={STANDARD_PLACEHOLDERS.uf}
                      value={addrState}
                      onChange={(e) => setAddrState(maskUF(e.target.value))}
                      className="w-full border border-slate-300 rounded-xl p-2.5 font-mono uppercase bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Funções Acumuladas, Remuneração Separada + Unificada e Controle de Ponto */}
              <ColaboradorFuncoesEditor
                funcoes={funcoes}
                onChangeFuncoes={setFuncoes}
                pontoEnabled={pontoEnabled}
                onChangePontoEnabled={setPontoEnabled}
                cargosRH={cargosRH}
                allowPrivilegedRoles={isSchoolManagerRole(currentUser.role)}
              />

              {/* Pagamento, PIX, Carga Diária e Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Dia de Fechamento / Pgto *</label>
                  <select
                    value={paymentDay}
                    onChange={(e) => setPaymentDay(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-bold text-indigo-700 bg-white"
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
                  <label className="block font-semibold text-slate-700 mb-1">Chave PIX para Honorários</label>
                  <input
                    type="text"
                    placeholder="CPF, E-mail ou Telefone..."
                    value={pixKey}
                    onChange={(e) => setPixKey(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono bg-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jornada Diária (Banco h/dia)</label>
                  <input
                    type="number"
                    min="0"
                    max="24"
                    step="0.5"
                    placeholder="8"
                    value={dailyWorkloadHours}
                    onChange={(e) => setDailyWorkloadHours(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono bg-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 bg-white"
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

              {!editingColab && canManageAuth && (
                <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2.5">
                  <div className="flex items-center gap-1.5 font-bold text-indigo-950">
                    <KeyRound className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>Acesso ao Sistema (Login = Nome do Colaborador)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setColabAccessMode('none')}
                      className={`p-2 rounded-xl border font-bold text-left transition ${
                        colabAccessMode === 'none'
                          ? 'bg-white border-indigo-500 text-slate-900 shadow-2xs'
                          : 'bg-white/60 border-slate-200 text-slate-600'
                      }`}
                    >
                      Só ficha RH
                      <span className="block font-normal text-[10px] text-slate-500">
                        Defino a senha depois
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setColabAccessMode('define_now')}
                      className={`p-2 rounded-xl border font-bold text-left transition ${
                        colabAccessMode === 'define_now'
                          ? 'bg-white border-indigo-500 text-indigo-900 shadow-2xs'
                          : 'bg-white/60 border-slate-200 text-slate-600'
                      }`}
                    >
                      Definir senha agora
                      <span className="block font-normal text-[10px] text-slate-500">
                        Já libera o acesso
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setColabAccessMode('first_access')}
                      className={`p-2 rounded-xl border font-bold text-left transition ${
                        colabAccessMode === 'first_access'
                          ? 'bg-white border-amber-500 text-amber-900 shadow-2xs'
                          : 'bg-white/60 border-slate-200 text-slate-600'
                      }`}
                    >
                      Define no 1º acesso
                      <span className="block font-normal text-[10px] text-slate-500">
                        Com minha aprovação
                      </span>
                    </button>
                  </div>
                  {colabAccessMode === 'define_now' && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-slate-700">
                          Senha inicial (mín. 6 caracteres)
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setColabPassword(generateStrongPassword(10));
                            setShowColabPassword(true);
                          }}
                          className="text-[11px] font-bold text-indigo-700 hover:underline"
                        >
                          Gerar senha forte
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          type={showColabPassword ? 'text' : 'password'}
                          value={colabPassword}
                          onChange={(e) => setColabPassword(e.target.value)}
                          placeholder="Digite ou gere a senha"
                          className="w-full px-3 py-2 pr-9 bg-white border border-slate-300 rounded-xl font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowColabPassword((v) => !v)}
                          className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                        >
                          {showColabPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                  {colabAccessMode === 'first_access' && (
                    <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                      O colaborador poderá clicar em <strong>&quot;1º acesso / definir senha&quot;</strong> na tela de login usando o nome <strong>{name || 'cadastrado'}</strong>. A senha só entra em vigor após você aprovar.
                    </p>
                  )}
                </div>
              )}

              </div>

              <div className="shrink-0 px-4 sm:px-6 py-3 sm:py-3.5 border-t border-slate-200 bg-slate-50/90 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-slate-700 font-medium transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs transition"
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
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-4">
          <div className="bg-slate-900 text-white rounded-2xl sm:rounded-3xl max-w-md w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto subtle-scrollbar p-4 sm:p-5 space-y-4 shadow-2xl border border-slate-800">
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

      {/* MODAL 2: EDIÇÃO COMPLETA & AUDITORIA DE PONTO GESTOR (espelho de admin.html) */}
      {adjustingPonto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-2 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto subtle-scrollbar p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2 text-amber-600">
                <ShieldCheck className="w-5 h-5" />
                <h3 className="font-bold text-slate-900 text-base">
                  Edição Completa &amp; Auditoria de Ponto (Gestor)
                </h3>
              </div>
              <button onClick={() => setAdjustingPonto(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePontoAdjustment} className="space-y-4 text-xs">
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
                <p className="font-bold text-amber-900">{adjustingPonto.colaboradorNome}</p>
                <p className="text-amber-800 text-[11px] mt-0.5">
                  Atividade: {adjustingPonto.className || 'Presencial'} • Atual:{' '}
                  {adjustingPonto.startTime} às{' '}
                  {adjustingPonto.realEndTime || adjustingPonto.expectedEndTime || '--:--'} (
                  {formatMinutesHM(adjustingPonto.durationMinutes)})
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={adjustDate}
                    onChange={(e) => setAdjustDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Localização / Endereço</label>
                  <input
                    type="text"
                    value={adjustLocationName}
                    onChange={(e) => setAdjustLocationName(e.target.value)}
                    placeholder="Sede da Escola / GPS"
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Entrada *</label>
                  <input
                    type="time"
                    required
                    value={adjustStartTime}
                    onChange={(e) => setAdjustStartTime(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Início Almoço</label>
                  <input
                    type="time"
                    value={adjustLunchStart}
                    onChange={(e) => setAdjustLunchStart(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Fim Almoço</label>
                  <input
                    type="time"
                    value={adjustLunchEnd}
                    onChange={(e) => setAdjustLunchEnd(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Saída Real</label>
                  <input
                    type="time"
                    value={adjustRealEndTime}
                    onChange={(e) => setAdjustRealEndTime(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Desconto Gestor (minutos)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="480"
                    value={adjustDiscountMinutes}
                    onChange={(e) => setAdjustDiscountMinutes(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-bold text-amber-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Total Líquido Manual (horas, opcional)
                  </label>
                  <input
                    type="text"
                    value={adjustManualHours}
                    onChange={(e) => setAdjustManualHours(e.target.value)}
                    placeholder="Auto (ou ex: 7.5)"
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Justificativa do Desconto {adjustDiscountMinutes > 0 ? '*' : '(opcional)'}
                </label>
                <input
                  type="text"
                  placeholder="Ex: Saiu 25 minutos mais cedo antes do término da jornada"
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
                  Salvar &amp; Recalcular Banco de Horas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: INICIAR PAUSA JUSTIFICADA */}
      {pausaPontoTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-2 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto subtle-scrollbar p-4 sm:p-6 shadow-2xl space-y-4">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-2 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto subtle-scrollbar p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2 text-indigo-600">
                <Briefcase className="w-5 h-5" />
                <h3 className="font-bold text-slate-900 text-base">
                  {editingCargoId ? 'Editar Cargo da Escola' : 'Adicionar Novo Cargo na Escola'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCargoModal(false);
                  setEditingCargoId(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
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
                  <label className="block font-semibold text-slate-700 mb-1">Forma de Pagamento</label>
                  <select
                    value={cargoRateType}
                    onChange={(e) => setCargoRateType(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-xl p-2.5"
                  >
                    <option value="hora">Por Hora-Aula / R$</option>
                    <option value="mensal">Salário Mensal / R$</option>
                    <option value="diaria">Diária / R$</option>
                    <option value="comissao">Somente Comissão (%)</option>
                    <option value="fixo_comissao">Fixo + Comissão (%)</option>
                    <option value="fixo_fechamento">Fixo + Fechamento (por matrícula)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {cargoRateType === 'fixo_comissao' || cargoRateType === 'fixo_fechamento'
                      ? 'Salário Fixo Sugerido (R$)'
                      : 'Remuneração Sugerida (R$)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={cargoSuggestedRate}
                    onChange={(e) => setCargoSuggestedRate(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-bold"
                  />
                </div>

                {(cargoRateType === 'fixo_comissao' || cargoRateType === 'comissao') && (
                  <div>
                    <label className="block font-semibold text-sky-800 mb-1">
                      % de Comissão Sugerida (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={cargoCommissionPercent}
                      onChange={(e) => setCargoCommissionPercent(Number(e.target.value))}
                      className="w-full border border-sky-300 rounded-xl p-2.5 font-bold text-sky-900"
                    />
                  </div>
                )}

                {cargoRateType === 'fixo_fechamento' && (
                  <div>
                    <label className="block font-semibold text-emerald-800 mb-1">
                      Ganho por Matrícula Fechada (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={cargoClosingBonus}
                      onChange={(e) => setCargoClosingBonus(Number(e.target.value))}
                      className="w-full border border-emerald-300 rounded-xl p-2.5 font-bold text-emerald-900"
                    />
                  </div>
                )}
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
                  onClick={() => {
                    setShowCargoModal(false);
                    setEditingCargoId(null);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs"
                >
                  {editingCargoId ? 'Salvar Alterações' : 'Salvar Cargo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: REGISTRAR PONTO MANUAL */}
      {showManualPontoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-2 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto subtle-scrollbar p-4 sm:p-6 shadow-2xl space-y-4">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-2 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto subtle-scrollbar p-4 sm:p-6 shadow-2xl space-y-4">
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
          contracts={contracts}
          leads={leads}
          schoolInfo={schoolInfo}
          mesAno={fechamentoMes}
          onClose={() => setReciboTargetColab(null)}
        />
      )}

      {/* MODAL 8: DEFINIR / REDEFINIR SENHA DO COLABORADOR */}
      {passwordModalTarget && (
        <UserPasswordModal
          target={passwordModalTarget}
          schoolName={schoolInfo.name}
          isSelf={Boolean(
            currentUserId && passwordModalTarget.existingAccount?.id === currentUserId
          )}
          onClose={() => setPasswordModalTarget(null)}
          onSaved={({ user, userAccounts: nextAccounts, message }) => {
            onUpdateAuthCollections?.({ userAccounts: nextAccounts });
            if (passwordModalTarget.colaboradorId && user?.id) {
              onUpdateColaborador(passwordModalTarget.colaboradorId, {
                userProfileId: user.id,
              });
            }
            toast.success(message);
          }}
        />
      )}

      {/* MODAL 9: ENVIAR LINK DE CADASTRO COMPLETO DO COLABORADOR */}
      {inviteModalOpen && (
        <ColaboradorInviteModal
          schoolName={schoolInfo.name}
          currentUserRole={currentUser.role}
          inviteLinks={inviteLinks}
          targetColaborador={inviteModalColab}
          onClose={() => {
            setInviteModalOpen(false);
            setInviteModalColab(null);
          }}
          onInvitesUpdated={(nextInvites) =>
            onUpdateAuthCollections?.({ inviteLinks: nextInvites })
          }
          onNotify={(msg, type) => {
            if (type === 'error') toast.error(msg);
            else if (type === 'info') toast.info(msg);
            else toast.success(msg);
          }}
        />
      )}

      {/* MODAL 10: EDITAR BANCO DE HORAS DO COLABORADOR (espelho de admin.html #hourBankModal) */}
      {hourBankTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-2 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto subtle-scrollbar p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-indigo-600">
                <Clock className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Editar Banco de Horas</h3>
                  <p className="text-[11px] text-slate-500">{hourBankTarget.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHourBankTarget(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveHourBank} className="space-y-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <span className="text-slate-600 font-medium">Saldo Atual:</span>
                <span
                  className={`font-mono font-black text-sm ${
                    (hourBankTarget.hourBankMinutes || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {formatSignedMinutesHM(hourBankTarget.hourBankMinutes || 0)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Novo Saldo (em horas decimais) *
                  </label>
                  <input
                    type="text"
                    required
                    value={hourBankEditHours}
                    onChange={(e) => setHourBankEditHours(e.target.value)}
                    placeholder="Ex: 3.5 ou -2"
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono font-bold"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Use valores negativos para saldo devedor.
                  </span>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Carga Diária Base (horas) *
                  </label>
                  <input
                    type="text"
                    required
                    value={hourBankDailyWorkload}
                    onChange={(e) => setHourBankDailyWorkload(e.target.value)}
                    placeholder="8"
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Observação / Justificativa</label>
                <textarea
                  rows={2}
                  value={hourBankEditNotes}
                  onChange={(e) => setHourBankEditNotes(e.target.value)}
                  placeholder="Ex: Compensação de folga ou ajuste inicial de banco de horas..."
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setHourBankTarget(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs"
                >
                  Salvar Banco de Horas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 11: ENVIAR HOLERITE / DOCUMENTO PARA COLABORADOR */}
      {showDocUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-2 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto subtle-scrollbar p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-indigo-600">
                <Upload className="w-5 h-5" />
                <h3 className="font-bold text-slate-900 text-base">
                  Enviar Holerite ou Documento ao Colaborador
                </h3>
              </div>
              <button
                type="button"
                disabled={docUploading}
                onClick={() => setShowDocUploadModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadEmployeeDocument} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Colaborador Destinatário *</label>
                <select
                  required
                  value={docColabId}
                  onChange={(e) => setDocColabId(e.target.value)}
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
                  <label className="block font-semibold text-slate-700 mb-1">Categoria *</label>
                  <select
                    value={docCategory}
                    onChange={(e) => setDocCategory(e.target.value as EmployeeDocumentCategory)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-semibold"
                  >
                    <option value="Holerite">Holerite</option>
                    <option value="Folha de Ponto">Folha de Ponto</option>
                    <option value="Recibo">Recibo de Pagamento</option>
                    <option value="Contrato">Contrato / Aditivo</option>
                    <option value="Advertência">Advertência / Comunicado</option>
                    <option value="Outros">Outros</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mês Competência</label>
                  <input
                    type="month"
                    value={docRefMonth}
                    onChange={(e) => setDocRefMonth(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Título do Documento *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Holerite Novembro/2026 ou Espelho de Ponto"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Arquivo PDF ou Imagem *</label>
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  required
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setDocSelectedFile(f);
                    if (f && !docTitle.trim()) {
                      setDocTitle(f.name.replace(/\.[^.]+$/, ''));
                    }
                  }}
                  className="w-full border border-slate-300 rounded-xl p-2 bg-slate-50"
                />
              </div>

              <label className="flex items-center gap-2 p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={docRequiresSign}
                  onChange={(e) => setDocRequiresSign(e.target.checked)}
                  className="rounded text-indigo-600 h-4 w-4"
                />
                <span className="font-semibold text-indigo-950">
                  Solicitar Assinatura Digital do Colaborador direto no PDF
                </span>
              </label>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Observações (opcional)</label>
                <textarea
                  rows={2}
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  placeholder="Instruções ou recado rápido ao colaborador..."
                  className="w-full border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={docUploading}
                  onClick={() => setShowDocUploadModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={docUploading}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl font-bold shadow-xs"
                >
                  {docUploading ? 'Enviando...' : 'Enviar Documento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 12: VISUALIZAR DOCUMENTO RH IN-APP */}
      {adminPreviewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">
                  {adminPreviewDoc.title} {adminPreviewSigned ? '(Assinado pelo Colaborador)' : ''}
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {adminPreviewDoc.colaboradorNome} •{' '}
                  {adminPreviewSigned ? adminPreviewDoc.signedFileName : adminPreviewDoc.fileName}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAdminPreviewDoc(null);
                    setAdminPreviewUrl('');
                  }}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 p-3 sm:p-4 overflow-auto flex items-center justify-center min-h-[60vh]">
              {!adminPreviewUrl ? (
                <p className="text-xs text-slate-500">Carregando arquivo...</p>
              ) : (adminPreviewSigned ||
                  adminPreviewDoc.mimeType.toLowerCase().includes('pdf') ||
                  adminPreviewDoc.fileName.toLowerCase().endsWith('.pdf')) ? (
                <iframe
                  title={adminPreviewDoc.title}
                  src={adminPreviewUrl}
                  className="w-full h-[65vh] rounded-xl bg-white border border-slate-200"
                />
              ) : (
                <img
                  src={adminPreviewUrl}
                  alt={adminPreviewDoc.title}
                  className="max-w-full max-h-[65vh] rounded-xl shadow-md object-contain bg-white"
                />
              )}
            </div>
          </div>
        </div>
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
