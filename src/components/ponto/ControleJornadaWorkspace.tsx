import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CloudUpload,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Fingerprint,
  History,
  Info,
  Layers,
  LayoutDashboard,
  Lock,
  MonitorSmartphone,
  Plus,
  QrCode,
  RefreshCw,
  Scale,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  Users,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AuthorizedDevice,
  CargoRH,
  ClassItem,
  Colaborador,
  DeviceChangeRequest,
  EmployeeDocumentRecord,
  MonthlyPontoClosing,
  OvertimePolicy,
  PedagogicalExecution,
  PontoAdjustmentRequest,
  PontoAuditEntry,
  PontoModuleSettings,
  PontoOccurrenceRecord,
  PontoOccurrenceType,
  PontoPausa,
  PontoRecord,
  PontoRegimeIsolation,
  Room,
  SchoolCalendarEvent,
  SchoolInfo,
  Teacher,
  TeacherSubstitution,
  TeacherSubstitutionScope,
  UserProfile,
  WorkSchedule,
  WorkScheduleType,
} from '../../types';
import { isSchoolManagerRole } from '../shared/UserAvatar';
import { PontoEletronicoPortal } from '../rh/PontoEletronicoPortal';
import { PontoPedagogicoPanel } from './PontoPedagogicoPanel';
import { PontoGeralQrPanel } from './PontoGeralQrPanel';
import { PontoSyncStatusBanner } from './PontoSyncStatusBanner';
import { PontoContingencyModal } from './PontoContingencyModal';
import {
  clearSyncedPontoQueueItems,
  enqueuePontoOfflineItem,
  flushPontoOfflineQueue,
  getPendingPontoQueueCount,
  isDeviceOnline,
  PontoOfflineQueueItem,
  subscribePontoOfflineQueue,
} from '../../services/pontoOfflineSync';
import {
  fetchServerPontoTime,
  verifyPontoQrOnServer,
} from '../../services/pontoApiClient';
import {
  computeMonthlyApurationForColaborador,
  consolidateMultiActivityDay,
  detectClientDeviceMetadata,
  getEffectivePontoSettings,
  isHolidayOrClosedDay,
  parseGeneralQrPayload,
  resolveColaboradorFunctionsAndRules,
  validateAuthorizedDevice,
  validateGeneralQrInput,
  verifyAuditChain,
} from '../../utils/pontoEngine';
import { formatMinutesHM, formatSignedMinutesHM } from '../../utils/pontoUtils';

export type ControleJornadaArea =
  | 'painel'
  | 'ponto_geral'
  | 'ponto_pedagogico'
  | 'escalas'
  | 'dispositivos'
  | 'autorizacoes'
  | 'ocorrencias'
  | 'apuracao'
  | 'relatorios'
  | 'auditoria';

interface ControleJornadaWorkspaceProps {
  currentUser: UserProfile;
  colaboradores: Colaborador[];
  cargosRH: CargoRH[];
  pontos: PontoRecord[];
  pontoAdjustments: PontoAdjustmentRequest[];
  employeeDocuments: EmployeeDocumentRecord[];
  rooms: Room[];
  classes: ClassItem[];
  teachers: Teacher[];
  events: SchoolCalendarEvent[];
  schoolInfo: SchoolInfo;
  workSchedules: WorkSchedule[];
  authorizedDevices: AuthorizedDevice[];
  deviceChangeRequests: DeviceChangeRequest[];
  teacherSubstitutions: TeacherSubstitution[];
  pedagogicalExecutions: PedagogicalExecution[];
  pontoOccurrences: PontoOccurrenceRecord[];
  pontoAuditLogs: PontoAuditEntry[];
  monthlyPontoClosings: MonthlyPontoClosing[];
  // PontoEletronicoPortal base handlers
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
  // Controle de Jornada & Execução Profissional handlers
  onIniciarPontoGeral: (params: {
    colaboradorId: string;
    funcaoId?: string;
    date?: string;
    startTime?: string;
    deviceFingerprint?: string;
    deviceLabel?: string;
    ipAddress?: string;
    notes?: string;
    qrInput?: string;
    enforceQr?: boolean;
    isContingency?: boolean;
    contingencyReason?: string;
    isOffline?: boolean;
    offlineClientId?: string;
  }) => { ok: boolean; error?: string; ponto?: PontoRecord; overlapAlert?: string };
  onTrocarFuncaoPontoComCorrecao: (params: {
    pontoId: string;
    newFuncaoId: string;
    reason: string;
    actorName: string;
  }) => { ok: boolean; error?: string; ponto?: PontoRecord };
  onGenerateGeneralQrToken?: (
    unitName?: string,
    opts?: { rotateVersion?: boolean; enabled?: boolean }
  ) => void;
  onGenerateRoomQrToken: (roomId: string, opts?: { rotateVersion?: boolean }) => Room | undefined;
  onOpenPedagogicalClassWithQr: (params: {
    qrInput: string;
    colaboradorId: string;
    classIdOverride?: string;
    deviceFingerprint?: string;
    deviceLabel?: string;
  }) => { ok: boolean; error?: string; execution?: PedagogicalExecution; ponto?: PontoRecord };
  onOpenPedagogicalClassWithContingency?: (params: {
    colaboradorId: string;
    roomId: string;
    classIdOverride?: string;
    reason: string;
    deviceFingerprint?: string;
    deviceLabel?: string;
    isOffline?: boolean;
    offlineClientId?: string;
  }) => { ok: boolean; error?: string; execution?: PedagogicalExecution; ponto?: PontoRecord };
  onMarkPontoOfflineSynced?: (
    items: Array<{ entityId: string; syncedAt?: string; kind?: string }>
  ) => number;
  onClosePedagogicalClass: (params: {
    executionId: string;
    lessonTopic?: string;
    activitiesPerformed?: string;
    pedagogicalOccurrences?: string;
    observations?: string;
    presentStudentsCount?: number;
    absentStudentsCount?: number;
    syncToLessonLog?: boolean;
  }) => { ok: boolean; error?: string; execution?: PedagogicalExecution };
  onMarkForgottenClosingsPending: () => { markedPontoIds: string[]; markedExecutionIds: string[] };
  onAddWorkSchedule: (s: Omit<WorkSchedule, 'id' | 'version' | 'createdAt'>) => WorkSchedule;
  onUpdateWorkSchedule: (id: string, u: Partial<WorkSchedule>) => WorkSchedule | undefined;
  onDeleteWorkSchedule: (id: string) => void;
  onUpdateColaborador: (id: string, u: Partial<Colaborador>) => void;
  onUpdateSchoolInfo: (i: Partial<SchoolInfo>) => void;
  onAuthorizeDevice: (params: {
    colaboradorId: string;
    colaboradorNome: string;
    userId?: string;
    deviceFingerprint: string;
    deviceLabel: string;
    platform: AuthorizedDevice['platform'];
    browser?: string;
    userAgent?: string;
    authorizedBy: string;
    revokePrevious?: boolean;
  }) => AuthorizedDevice;
  onRevokeDevice: (id: string, by: string, reason?: string) => AuthorizedDevice | undefined;
  onSubmitDeviceChangeRequest: (
    req: Omit<DeviceChangeRequest, 'id' | 'status' | 'createdAt'>
  ) => DeviceChangeRequest;
  onReviewDeviceChangeRequest: (
    id: string,
    decision: 'Aprovado' | 'Recusado',
    reviewer: string,
    notes?: string
  ) => DeviceChangeRequest | undefined;
  onCreateTeacherSubstitution: (
    sub: Omit<TeacherSubstitution, 'id' | 'createdAt'>
  ) => TeacherSubstitution;
  onReviewTeacherSubstitution: (
    id: string,
    decision: 'Aprovada' | 'Recusada' | 'Cancelada',
    reviewer: string,
    notes?: string
  ) => TeacherSubstitution | undefined;
  onReviewPontoAdjustment: (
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
  onAddPontoOccurrence: (
    occ: Omit<PontoOccurrenceRecord, 'id' | 'createdAt'>
  ) => PontoOccurrenceRecord;
  onJustifyPontoOccurrence: (id: string, justification: string) => PontoOccurrenceRecord | undefined;
  onReviewPontoOccurrence: (
    id: string,
    decision: 'Aprovada' | 'Recusada' | 'Resolvida',
    reviewer: string,
    opts?: { isAbonada?: boolean; reviewNotes?: string }
  ) => PontoOccurrenceRecord | undefined;
  onCloseMonthlyPonto: (
    month: string,
    colabId: string,
    closedBy: string,
    notes?: string
  ) => MonthlyPontoClosing | undefined;
}

const REGIME_LABELS: Record<PontoRegimeIsolation, string> = {
  clt_mensalista: 'CLT Mensalista',
  clt_horista: 'CLT Horista',
  freelancer: 'Freelancer / Avulso',
  pj_mensal: 'PJ / Pró-labore',
  estagio: 'Estágio',
  multi_funcao: 'Multi-função (Regimes Mistos)',
};

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const SCHEDULE_TYPE_LABELS: Record<WorkScheduleType, string> = {
  '5x2': '5x2 (Seg a Sex)',
  '6x1': '6x1 (Seg a Sáb)',
  personalizada: 'Personalizada',
  fixa: 'Jornada Fixa',
  variavel: 'Jornada Variável',
  por_aula: 'Por Aula (Docência)',
  por_contrato: 'Por Contrato / Projeto',
};

const OVERTIME_POLICY_LABELS: Record<OvertimePolicy, string> = {
  banco_horas: 'Banco de Horas (CLT)',
  hora_extra_autorizada: 'Hora Extra Mediante Autorização',
  somente_registro: 'Somente Registro (Sem Compensação)',
  nao_aplicavel: 'Não Aplicável (Freelancer/Contrato)',
};

const OCC_TYPE_LABELS: Record<PontoOccurrenceType, string> = {
  atraso: 'Atraso',
  saida_antecipada: 'Saída Antecipada',
  falta_injustificada: 'Falta Injustificada',
  falta_justificada: 'Falta Justificada',
  intervalo_incompleto: 'Intervalo Incompleto',
  excedente_nao_autorizado: 'Excedente Não Autorizado',
  hora_extra: 'Hora Extra',
  esquecimento_fechamento: 'Esquecimento de Fechamento',
  sobreposicao_atividades: 'Sobreposição de Atividades',
  dispositivo_nao_autorizado: 'Dispositivo Não Autorizado',
  troca_funcao: 'Troca Formal de Função',
  aula_sem_abertura: 'Aula Sem Abertura',
  qr_invalido: 'QR Code Inválido',
};

function sanitizeCsvCell(val: unknown): string {
  const s = String(val ?? '').replace(/"/g, '""');
  const trimmed = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${trimmed}"`;
}

export const ControleJornadaWorkspace: React.FC<ControleJornadaWorkspaceProps> = (props) => {
  const {
    currentUser,
    colaboradores,
    cargosRH,
    pontos,
    pontoAdjustments,
    employeeDocuments,
    rooms,
    classes,
    teachers,
    events,
    schoolInfo,
    workSchedules,
    authorizedDevices,
    deviceChangeRequests,
    teacherSubstitutions,
    pedagogicalExecutions,
    pontoOccurrences,
    pontoAuditLogs,
    monthlyPontoClosings,
  } = props;

  const userRoles = useMemo(
    () => Array.from(new Set([currentUser.role, ...(currentUser.secondaryRoles || [])])),
    [currentUser]
  );
  const isManager = useMemo(
    () =>
      userRoles.some((r) => isSchoolManagerRole(r)) ||
      userRoles.includes('secretaria'),
    [userRoles]
  );

  const [activeArea, setActiveArea] = useState<ControleJornadaArea>(() =>
    isManager ? 'painel' : 'ponto_geral'
  );

  const clientDevice = useMemo(() => detectClientDeviceMetadata(), []);
  const settings = useMemo(() => getEffectivePontoSettings(schoolInfo), [schoolInfo]);

  const linkedColaborador = useMemo(() => {
    const normalize = (s?: string) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
    return (
      colaboradores.find((c) => c.userProfileId === currentUser.id) ||
      colaboradores.find((c) => normalize(c.email) && normalize(c.email) === normalize(currentUser.email)) ||
      colaboradores.find((c) => normalize(c.name) === normalize(currentUser.name)) ||
      null
    );
  }, [colaboradores, currentUser]);

  const [selectedColabId, setSelectedColabId] = useState<string>(linkedColaborador?.id || '');
  const activeColab = useMemo(() => {
    if (isManager && selectedColabId) {
      return colaboradores.find((c) => c.id === selectedColabId) || linkedColaborador || colaboradores[0] || null;
    }
    return linkedColaborador;
  }, [isManager, selectedColabId, colaboradores, linkedColaborador]);

  // Resolved functions for active collaborator
  const resolvedActiveColab = useMemo(() => {
    if (!activeColab) return { pontoEnabled: false, functions: [] };
    return resolveColaboradorFunctionsAndRules({
      colaborador: activeColab,
      cargosRH,
      workSchedules,
      settings,
    });
  }, [activeColab, cargosRH, workSchedules, settings]);

  const todayStr = new Date().toISOString().split('T')[0];
  const currentMonthStr = todayStr.slice(0, 7);

  // Filters for Painel / Apuração / Relatórios
  const [filterMonth, setFilterMonth] = useState<string>(currentMonthStr);
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterUnit, setFilterUnit] = useState<string>('');
  const [filterColabId, setFilterColabId] = useState<string>('');
  const [filterModality, setFilterModality] = useState<'all' | 'geral' | 'pedagogico'>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterRoleSearch, setFilterRoleSearch] = useState<string>('');

  // Drill-down individual modal
  const [drillDownColabId, setDrillDownColabId] = useState<string | null>(null);

  // Ponto Geral function selector, QR Code & formal function switch state
  const [chosenFuncaoId, setChosenFuncaoId] = useState<string>('');
  const [generalQrInput, setGeneralQrInput] = useState<string>('');
  const [switchModalOpen, setSwitchModalOpen] = useState(false);

  // Offline queue & online status + Contingência manual modal
  const [isOnline, setIsOnline] = useState<boolean>(() => isDeviceOnline());
  const [offlineQueue, setOfflineQueue] = useState<PontoOfflineQueueItem[]>([]);
  const [isSyncingQueue, setIsSyncingQueue] = useState<boolean>(false);
  const [contingencyModal, setContingencyModal] = useState<{
    open: boolean;
    mode: 'geral' | 'pedagogico';
    roomId?: string;
    reasonHint?: string;
  }>({ open: false, mode: 'geral' });

  const runQueueSync = useCallback(
    async (notifyIfNothing = false) => {
      const pending = getPendingPontoQueueCount();
      if (pending === 0) {
        if (notifyIfNothing) toast.info('Todos os registros de ponto já estão sincronizados.');
        return;
      }
      setIsSyncingQueue(true);
      try {
        const res = await flushPontoOfflineQueue({
          onSynced: (syncedItems) => {
            props.onMarkPontoOfflineSynced?.(
              syncedItems.map((item) => ({
                entityId: item.entityId,
                syncedAt: item.syncedAt,
                kind: item.kind,
              }))
            );
          },
        });
        if (res.syncedCount > 0) {
          toast.success(`${res.syncedCount} registro(s) salvo(s) offline sincronizado(s) com sucesso!`);
        } else if (!res.online && notifyIfNothing) {
          toast.warning('Sem conexão no momento. Os registros continuam salvos com segurança neste aparelho.');
        }
      } finally {
        setIsSyncingQueue(false);
      }
    },
    [props.onMarkPontoOfflineSynced]
  );

  useEffect(() => {
    const unsub = subscribePontoOfflineQueue(setOfflineQueue);
    const handleOnline = () => {
      setIsOnline(true);
      void runQueueSync(false);
    };
    const handleOffline = () => {
      setIsOnline(false);
      toast.warning('Sem internet: o ponto continua funcionando e será salvo offline neste aparelho.');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Tenta sincronizar pendências antigas ao abrir o módulo online
    if (isDeviceOnline()) {
      void runQueueSync(false);
    }

    const timer = window.setInterval(() => {
      if (isDeviceOnline() && getPendingPontoQueueCount() > 0) {
        void runQueueSync(false);
      }
    }, 30000);

    return () => {
      unsub();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(timer);
    };
  }, [runQueueSync]);

  const pendingSyncCount = useMemo(() => getPendingPontoQueueCount(offlineQueue), [offlineQueue]);
  const [switchNewFuncaoId, setSwitchNewFuncaoId] = useState('');
  const [switchReason, setSwitchReason] = useState('');

  // Escalas form state
  const [schedName, setSchedName] = useState('');
  const [schedType, setSchedType] = useState<WorkScheduleType>('5x2');
  const [schedEntry, setSchedEntry] = useState('08:00');
  const [schedExit, setSchedExit] = useState('17:00');
  const [schedBreak, setSchedBreak] = useState(60);
  const [schedWorkload, setSchedWorkload] = useState(480);
  const [schedTolEntry, setSchedTolEntry] = useState(10);
  const [schedTolExit, setSchedTolExit] = useState(10);
  const [schedAllowComp, setSchedAllowComp] = useState(false);
  const [schedOvertimePolicy, setSchedOvertimePolicy] = useState<OvertimePolicy>('banco_horas');
  const [schedHolidayBehavior, setSchedHolidayBehavior] =
    useState<WorkSchedule['holidayBehavior']>('folga_remunerada');
  const [schedWeekDays, setSchedWeekDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [assignColabId, setAssignColabId] = useState('');
  const [assignSchedId, setAssignSchedId] = useState('');

  // Dispositivos state
  const [deviceSwapReason, setDeviceSwapReason] = useState('');
  const [deviceAuthColabId, setDeviceAuthColabId] = useState('');

  // Substituições state
  const [subScope, setSubScope] = useState<TeacherSubstitutionScope>('aula_unica');
  const [subClassId, setSubClassId] = useState('');
  const [subColabId, setSubColabId] = useState('');
  const [subStartDate, setSubStartDate] = useState(todayStr);
  const [subEndDate, setSubEndDate] = useState(todayStr);
  const [subReason, setSubReason] = useState('');

  // Ocorrências justify/create state
  const [occJustifyId, setOccJustifyId] = useState<string | null>(null);
  const [occJustifyText, setOccJustifyText] = useState('');
  const [newOccColabId, setNewOccColabId] = useState('');
  const [newOccDate, setNewOccDate] = useState(todayStr);
  const [newOccType, setNewOccType] = useState<PontoOccurrenceType>('falta_injustificada');
  const [newOccMinutes, setNewOccMinutes] = useState(0);
  const [newOccDesc, setNewOccDesc] = useState('');

  // Relatórios scope
  const [reportScope, setReportScope] = useState<'individual' | 'pedagogico' | 'geral' | 'fechamento'>('fechamento');

  // Audit chain check result & record diff modal
  const [auditCheckResult, setAuditCheckResult] = useState<{
    valid: boolean;
    checkedCount: number;
    brokenSequences: number[];
  } | null>(null);
  const [inspectPonto, setInspectPonto] = useState<PontoRecord | null>(null);

  const visibleAreas: Array<{
    id: ControleJornadaArea;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    managerOnly?: boolean;
  }> = useMemo(() => {
    const pendingDeviceReqs = deviceChangeRequests.filter((r) => r.status === 'Pendente').length;
    const pendingAdj = pontoAdjustments.filter((a) => a.status === 'Pendente').length;
    const pendingSubs = teacherSubstitutions.filter((s) => s.status === 'Pendente').length;
    const openOccs = pontoOccurrences.filter((o) => o.status === 'Aberta' || o.status === 'Justificada').length;
    const forgottenCount =
      pontos.filter((p) => p.status === 'pendente_fechamento').length +
      pedagogicalExecutions.filter((e) => e.status === 'pendente_fechamento').length;

    const allTabs: Array<{
      id: ControleJornadaArea;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      managerOnly?: boolean;
    }> = [
      { id: 'painel', label: 'Painel', icon: LayoutDashboard, badge: forgottenCount || undefined, managerOnly: true },
      { id: 'ponto_geral', label: 'Ponto Geral', icon: Fingerprint },
      { id: 'ponto_pedagogico', label: 'Ponto Pedagógico', icon: QrCode },
      { id: 'escalas', label: 'Escalas', icon: CalendarDays },
      { id: 'autorizacoes', label: 'Autorizações', icon: UserCheck, badge: isManager && pendingAdj + pendingSubs > 0 ? pendingAdj + pendingSubs : undefined, managerOnly: true },
      { id: 'ocorrencias', label: 'Ocorrências', icon: AlertTriangle, badge: openOccs || undefined },
      { id: 'apuracao', label: 'Apuração', icon: Scale },
      { id: 'relatorios', label: 'Relatórios', icon: FileSpreadsheet },
      { id: 'auditoria', label: 'Auditoria', icon: History, managerOnly: true },
      { id: 'dispositivos', label: 'Dispositivos', icon: Smartphone, badge: isManager && pendingDeviceReqs ? pendingDeviceReqs : undefined },
    ];
    return isManager ? allTabs : allTabs.filter((t) => !t.managerOnly);
  }, [
    isManager,
    deviceChangeRequests,
    pontoAdjustments,
    teacherSubstitutions,
    pontoOccurrences,
    pontos,
    pedagogicalExecutions,
  ]);

  // Open general shift for active collaborator
  const activeOpenGeneralPonto = useMemo(() => {
    if (!activeColab) return undefined;
    return pontos.find(
      (p) =>
        p.colaboradorId === activeColab.id &&
        p.status === 'em_andamento' &&
        (p.modality || (p.tipo === 'aula_turma' ? 'pedagogico' : 'geral')) === 'geral'
    );
  }, [pontos, activeColab]);

  const activeColabTodayConsolidation = useMemo(() => {
    if (!activeColab) return null;
    return consolidateMultiActivityDay({
      date: todayStr,
      colaborador: activeColab,
      records: pontos,
      workSchedules,
      events,
      settings,
    });
  }, [activeColab, todayStr, pontos, workSchedules, events, settings]);

  const activeColabDeviceCheck = useMemo(() => {
    if (!activeColab) return null;
    return validateAuthorizedDevice({
      colaboradorId: activeColab.id,
      deviceFingerprint: clientDevice.deviceFingerprint,
      authorizedDevices,
      requireAuthorizedDevice: settings.requireAuthorizedDevice,
    });
  }, [activeColab, clientDevice.deviceFingerprint, authorizedDevices, settings.requireAuthorizedDevice]);

  // Filtered records for Painel & Apuração
  const filteredPontos = useMemo(() => {
    return pontos.filter((p) => {
      if (filterMonth && !String(p.date || '').startsWith(filterMonth)) return false;
      if (filterDate && p.date !== filterDate) return false;
      if (filterColabId && p.colaboradorId !== filterColabId) return false;
      if (filterUnit && (p.unitName || 'Unidade Principal') !== filterUnit) return false;
      const mod = p.modality || (p.tipo === 'aula_turma' ? 'pedagogico' : 'geral');
      if (filterModality !== 'all' && mod !== filterModality) return false;
      if (filterStatus !== 'all' && p.status !== filterStatus) return false;
      if (filterRoleSearch.trim()) {
        const q = filterRoleSearch.toLowerCase();
        const hay = `${p.colaboradorNome} ${p.funcaoTitle || ''} ${p.className || ''} ${p.roomName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [pontos, filterMonth, filterDate, filterColabId, filterUnit, filterModality, filterStatus, filterRoleSearch]);

  // Monthly apuration across visible collaborators
  const monthlyApurations = useMemo(() => {
    const targetColabs = isManager
      ? colaboradores.filter((c) => {
          if (filterColabId && c.id !== filterColabId) return false;
          if (filterUnit && (c.unitName || 'Unidade Principal') !== filterUnit) return false;
          if (filterRoleSearch.trim()) {
            const q = filterRoleSearch.toLowerCase();
            if (!`${c.name} ${c.jobTitle}`.toLowerCase().includes(q)) return false;
          }
          return true;
        })
      : activeColab
      ? [activeColab]
      : [];

    return targetColabs.map((c) =>
      computeMonthlyApurationForColaborador({
        referenceMonth: filterMonth,
        colaborador: c,
        pontos,
        executions: pedagogicalExecutions,
        occurrences: pontoOccurrences,
        workSchedules,
        events,
        settings,
      })
    );
  }, [
    isManager,
    colaboradores,
    activeColab,
    filterColabId,
    filterUnit,
    filterRoleSearch,
    filterMonth,
    pontos,
    pedagogicalExecutions,
    pontoOccurrences,
    workSchedules,
    events,
    settings,
  ]);

  // KPI metrics for Painel
  const panelKpis = useMemo(() => {
    const openShiftsNow = pontos.filter(
      (p) => p.status === 'em_andamento' && (p.modality || 'geral') === 'geral'
    ).length;
    const openLessonsNow = pedagogicalExecutions.filter((e) => e.status === 'aberta').length;
    const todayLessons = pedagogicalExecutions.filter((e) => e.date === todayStr).length;
    const forgotten =
      pontos.filter((p) => p.status === 'pendente_fechamento').length +
      pedagogicalExecutions.filter((e) => e.status === 'pendente_fechamento').length;
    const pendingRequests =
      pontoAdjustments.filter((a) => a.status === 'Pendente').length +
      deviceChangeRequests.filter((d) => d.status === 'Pendente').length +
      teacherSubstitutions.filter((s) => s.status === 'Pendente').length;
    const openOccs = pontoOccurrences.filter(
      (o) => o.status === 'Aberta' || o.status === 'Justificada'
    ).length;
    const totalWorkedMinMonth = monthlyApurations.reduce((s, a) => s + a.workedMinutes, 0);
    return {
      openShiftsNow,
      openLessonsNow,
      todayLessons,
      forgotten,
      pendingRequests,
      openOccs,
      totalWorkedMinMonth,
    };
  }, [
    pontos,
    pedagogicalExecutions,
    todayStr,
    pontoAdjustments,
    deviceChangeRequests,
    teacherSubstitutions,
    pontoOccurrences,
    monthlyApurations,
  ]);

  const holidayToday = useMemo(() => isHolidayOrClosedDay(todayStr, events), [todayStr, events]);

  // Handlers
  const handleStartPontoGeralByFunction = async (funcaoId?: string) => {
    if (!activeColab) {
      toast.error('Nenhum colaborador vinculado ao seu login.');
      return;
    }
    const targetFnId =
      funcaoId ||
      (resolvedActiveColab.functions.length === 1
        ? resolvedActiveColab.functions[0].funcao.id
        : chosenFuncaoId);
    if (!targetFnId && resolvedActiveColab.functions.length > 1) {
      toast.error('Selecione qual atividade você vai realizar antes de iniciar o ponto.');
      return;
    }
    const requireQr = settings.requireQrForGeneral !== false;
    if (requireQr) {
      const qrCheck = validateGeneralQrInput({
        qrInput: generalQrInput,
        settings,
        schoolName: schoolInfo.name,
        availableUnits: settings.units,
      });
      if (!qrCheck.valid) {
        toast.error(qrCheck.reason || 'Leia o QR Code oficial da unidade antes de iniciar o ponto.');
        return;
      }
    }

    let offlineMode = !isDeviceOnline();
    let serverDate: string | undefined;
    let serverTime: string | undefined;
    let serverIp: string | undefined;
    let verifiedByServer = false;

    if (!offlineMode) {
      const parsedGeneral = parseGeneralQrPayload(generalQrInput.trim());
      if (parsedGeneral?.unitKey && parsedGeneral?.token) {
        const srv = await verifyPontoQrOnServer({
          roomId: parsedGeneral.unitKey,
          token: parsedGeneral.token,
          version: parsedGeneral.version,
        });
        if (!srv.ok && !srv.offlineOrUnavailable) {
          toast.error(srv.error || 'Validação do QR Code recusada pelo servidor.');
          return;
        }
        if (srv.ok) {
          serverDate = srv.date;
          serverTime = srv.timeHHMM;
          serverIp = srv.ipAddress;
          verifiedByServer = true;
        }
      } else {
        const srvTime = await fetchServerPontoTime();
        if (srvTime.ok) {
          serverDate = srvTime.date;
          serverTime = srvTime.timeHHMM;
          serverIp = srvTime.ipAddress;
          verifiedByServer = true;
        }
      }
    }

    const res = props.onIniciarPontoGeral({
      colaboradorId: activeColab.id,
      funcaoId: targetFnId || undefined,
      date: serverDate,
      startTime: serverTime,
      ipAddress: serverIp,
      deviceFingerprint: clientDevice.deviceFingerprint,
      deviceLabel: clientDevice.deviceLabel,
      qrInput: generalQrInput.trim() || undefined,
      enforceQr: requireQr,
      isOffline: offlineMode,
    });
    if (!res.ok) {
      toast.error(res.error || 'Não foi possível iniciar o ponto.');
      return;
    }
    if (res.ponto) {
      enqueuePontoOfflineItem({
        entityId: res.ponto.id,
        kind: 'ponto_geral_abertura',
        colaboradorId: activeColab.id,
        colaboradorNome: activeColab.name,
        date: res.ponto.date,
        timeHHMM: res.ponto.startTime,
        origin: offlineMode ? 'offline_qr' : 'qr_code',
        summary: `Entrada em ${res.ponto.funcaoTitle || activeColab.jobTitle}${
          verifiedByServer ? ' (horário oficial)' : ''
        }`,
        initialStatus: offlineMode ? 'pendente' : 'sincronizado',
      });
    }
    setGeneralQrInput('');
    toast.success(
      offlineMode
        ? `Turno salvo OFFLINE às ${res.ponto?.startTime} — será enviado automaticamente quando a internet voltar.`
        : `Turno iniciado em "${res.ponto?.funcaoTitle}" às ${res.ponto?.startTime}${
            verifiedByServer ? ' (horário oficial de Brasília)' : ''
          } (Comprovante ${res.ponto?.receiptCode}).`
    );
    if (res.overlapAlert) {
      toast.warning(res.overlapAlert);
    }
  };

  const handleConfirmContingency = async (payload: {
    reason: string;
    funcaoId?: string;
    roomId?: string;
    classIdOverride?: string;
  }) => {
    if (!activeColab) {
      toast.error('Nenhum colaborador vinculado ao seu login.');
      return;
    }
    const offlineMode = !isDeviceOnline();
    const offlineClientId = `off-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    let serverDate: string | undefined;
    let serverTime: string | undefined;
    let serverIp: string | undefined;
    if (!offlineMode) {
      const srvTime = await fetchServerPontoTime();
      if (srvTime.ok) {
        serverDate = srvTime.date;
        serverTime = srvTime.timeHHMM;
        serverIp = srvTime.ipAddress;
      }
    }

    if (contingencyModal.mode === 'geral') {
      const targetFnId =
        payload.funcaoId ||
        (resolvedActiveColab.functions.length === 1
          ? resolvedActiveColab.functions[0].funcao.id
          : chosenFuncaoId);
      const res = props.onIniciarPontoGeral({
        colaboradorId: activeColab.id,
        funcaoId: targetFnId || undefined,
        date: serverDate,
        startTime: serverTime,
        ipAddress: serverIp,
        deviceFingerprint: clientDevice.deviceFingerprint,
        deviceLabel: clientDevice.deviceLabel,
        isContingency: true,
        contingencyReason: payload.reason,
        isOffline: offlineMode,
        offlineClientId,
      });
      if (!res.ok) {
        toast.error(res.error || 'Não foi possível registrar ponto em contingência.');
        return;
      }
      if (res.ponto) {
        enqueuePontoOfflineItem({
          entityId: res.ponto.id,
          kind: 'ponto_geral_abertura',
          colaboradorId: activeColab.id,
          colaboradorNome: activeColab.name,
          date: res.ponto.date,
          timeHHMM: res.ponto.startTime,
          origin: offlineMode ? 'offline_manual' : 'contingencia_manual',
          reason: payload.reason,
          summary: `Entrada em contingência (${res.ponto.funcaoTitle || activeColab.jobTitle})`,
          initialStatus: offlineMode ? 'pendente' : 'sincronizado',
        });
      }
      setContingencyModal({ open: false, mode: 'geral' });
      toast.success(
        offlineMode
          ? 'Ponto manual salvo OFFLINE e enviado para validação do gestor quando reconectar.'
          : 'Ponto em contingência registrado e enviado para validação em Autorizações.'
      );
      return;
    }

    // Modo Pedagógico
    if (!props.onOpenPedagogicalClassWithContingency || !payload.roomId) {
      toast.error('Registro em contingência pedagógica indisponível.');
      return;
    }
    const res = props.onOpenPedagogicalClassWithContingency({
      colaboradorId: activeColab.id,
      roomId: payload.roomId,
      classIdOverride: payload.classIdOverride,
      reason: payload.reason,
      deviceFingerprint: clientDevice.deviceFingerprint,
      deviceLabel: clientDevice.deviceLabel,
      isOffline: offlineMode,
      offlineClientId,
    });
    if (!res.ok) {
      toast.error(res.error || 'Não foi possível abrir a aula em contingência.');
      return;
    }
    if (res.execution) {
      enqueuePontoOfflineItem({
        entityId: res.execution.id,
        kind: 'ponto_pedagogico_abertura',
        colaboradorId: activeColab.id,
        colaboradorNome: activeColab.name,
        date: res.execution.date,
        timeHHMM: res.execution.openedAt,
        origin: offlineMode ? 'offline_manual' : 'contingencia_manual',
        reason: payload.reason,
        summary: `Aula em contingência — ${res.execution.roomName}`,
        initialStatus: offlineMode ? 'pendente' : 'sincronizado',
      });
    }
    setContingencyModal({ open: false, mode: 'pedagogico' });
    toast.success(
      offlineMode
        ? 'Aula aberta em contingência OFFLINE — será sincronizada automaticamente ao reconectar.'
        : 'Aula aberta em contingência e enviada para validação do gestor em Autorizações.'
    );
  };

  const handleConfirmFormalFunctionSwitch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOpenGeneralPonto) return;
    if (!switchNewFuncaoId) {
      toast.error('Escolha a nova atividade.');
      return;
    }
    const res = props.onTrocarFuncaoPontoComCorrecao({
      pontoId: activeOpenGeneralPonto.id,
      newFuncaoId: switchNewFuncaoId,
      reason: switchReason,
      actorName: currentUser.name,
    });
    if (!res.ok) {
      toast.error(res.error || 'Erro ao realizar troca formal de função.');
      return;
    }
    toast.success(`Função corrigida formalmente para "${res.ponto?.funcaoTitle}" com trilha de auditoria.`);
    setSwitchModalOpen(false);
    setSwitchReason('');
  };

  const handleCreateSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedName.trim()) {
      toast.error('Informe o nome da escala.');
      return;
    }
    props.onAddWorkSchedule({
      name: schedName.trim(),
      type: schedType,
      weekDays: schedWeekDays,
      entryTime: schedEntry,
      exitTime: schedExit,
      expectedBreakMinutes: Number(schedBreak) || 0,
      dailyWorkloadMinutes: Number(schedWorkload) || 480,
      toleranceEntryMinutes: Number(schedTolEntry) || 0,
      toleranceExitMinutes: Number(schedTolExit) || 0,
      allowAutoCompensation: schedAllowComp,
      overtimePolicy: schedOvertimePolicy,
      holidayBehavior: schedHolidayBehavior,
      active: true,
    });
    toast.success(`Escala "${schedName.trim()}" criada com sucesso.`);
    setSchedName('');
  };

  const handleCreateSubstitution = (e: React.FormEvent) => {
    e.preventDefault();
    const cls = classes.find((c) => c.id === subClassId);
    const subColab = colaboradores.find((c) => c.id === subColabId);
    if (!cls || !subColab) {
      toast.error('Selecione a turma e o professor substituto.');
      return;
    }
    if (!subReason.trim()) {
      toast.error('Informe o motivo da substituição.');
      return;
    }
    props.onCreateTeacherSubstitution({
      scope: subScope,
      classId: cls.id,
      className: cls.name,
      roomName: cls.room,
      originalTeacherId: cls.teacherId,
      originalTeacherName: cls.teacherName,
      substituteTeacherId: subColab.teacherId,
      substituteColaboradorId: subColab.id,
      substituteTeacherName: subColab.name,
      startDate: subStartDate,
      endDate: subEndDate || subStartDate,
      reason: subReason.trim(),
      status: isManager ? 'Aprovada' : 'Pendente',
      createdBy: currentUser.name,
      approvedBy: isManager ? currentUser.name : undefined,
      approvedAt: isManager ? new Date().toISOString() : undefined,
    });
    toast.success(
      isManager
        ? `Substituição aprovada para ${subColab.name} na turma ${cls.name}.`
        : 'Solicitação de substituição enviada para aprovação.'
    );
    setSubReason('');
  };

  // Exports (CSV, XLSX, PDF)
  const buildReportRows = () => {
    if (reportScope === 'pedagogico') {
      return pedagogicalExecutions
        .filter((ex) => !filterMonth || ex.date.startsWith(filterMonth))
        .map((ex) => ({
          Data: ex.date,
          Docente: ex.colaboradorNome,
          Substituto: ex.isSubstitute ? 'Sim' : 'Não',
          Sala: ex.roomName,
          Turma: ex.className,
          Abertura: ex.openedAt,
          Encerramento: ex.closedAt || 'Pendente',
          Duracao_Min: ex.durationMinutes,
          Conteudo: ex.lessonTopic || '',
          Presentes: ex.presentStudentsCount ?? '',
          Status: ex.status,
        }));
    }
    if (reportScope === 'fechamento') {
      return monthlyApurations.map((a) => ({
        Mes: a.referenceMonth,
        Colaborador: a.colaboradorNome,
        Regime_Isolado: REGIME_LABELS[a.regime],
        Tempo_Registrado_HM: formatMinutesHM(a.registeredMinutes),
        Tempo_Trabalhado_HM: formatMinutesHM(a.workedMinutes),
        Tempo_Computavel_HM: formatMinutesHM(a.computableMinutes),
        Tempo_Remuneravel_HM: formatMinutesHM(a.remunerableMinutes),
        Deficit_Atraso_HM: formatMinutesHM(a.deficitMinutes),
        Excedente_HE_HM: formatMinutesHM(a.surplusMinutes),
        Aulas_Pedagogicas: a.pedagogicalClassesCount,
        Ocorrencias: a.occurrencesCount,
        Estimativa_R$: a.estimatedAmount.toFixed(2),
      }));
    }
    return filteredPontos.map((p) => ({
      Data: p.date,
      Colaborador: p.colaboradorNome,
      Funcao: p.funcaoTitle || '',
      Modalidade: p.modality || (p.tipo === 'aula_turma' ? 'pedagogico' : 'geral'),
      Turma_Sala: [p.className, p.roomName].filter(Boolean).join(' • '),
      Entrada: p.startTime,
      Saida: p.realEndTime || 'Pendente',
      Trabalhado_Min: p.workedMinutes ?? p.durationMinutes,
      Computavel_Min: p.computableMinutes ?? p.durationMinutes,
      Remuneravel_Min: p.remunerableMinutes ?? p.durationMinutes,
      Regime: p.ruleSnapshot?.regime ? REGIME_LABELS[p.ruleSnapshot.regime] : '',
      Comprovante: p.receiptCode || '',
      Status: p.status,
    }));
  };

  const handleExportCsv = () => {
    const rows = buildReportRows();
    if (rows.length === 0) {
      toast.warning('Não há dados filtrados para exportar.');
      return;
    }
    const headers = Object.keys(rows[0]);
    const csvLines = [
      headers.map(sanitizeCsvCell).join(';'),
      ...rows.map((r) => headers.map((h) => sanitizeCsvCell((r as any)[h])).join(';')),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `guie_ponto_${reportScope}_${filterMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Arquivo CSV exportado com sucesso.');
  };

  const handleExportXlsx = () => {
    const rows = buildReportRows();
    if (rows.length === 0) {
      toast.warning('Não há dados filtrados para exportar.');
      return;
    }
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Apuracao_GUIE');
    XLSX.writeFile(wb, `guie_ponto_${reportScope}_${filterMonth}.xlsx`);
    toast.success('Planilha XLSX exportada com sucesso.');
  };

  const handleExportPdf = () => {
    const rows = buildReportRows();
    if (rows.length === 0) {
      toast.warning('Não há dados filtrados para gerar PDF.');
      return;
    }
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    doc.setFontSize(14);
    doc.text(`${schoolInfo.name || 'GUIE'} — Espelho de Controle de Jornada (${reportScope.toUpperCase()})`, 40, 40);
    doc.setFontSize(9);
    doc.text(`Competência: ${filterMonth} • Gerado em ${new Date().toLocaleString('pt-BR')} • Emitido por ${currentUser.name}`, 40, 58);

    const headers = Object.keys(rows[0]);
    let y = 85;
    doc.setFontSize(7.5);
    doc.text(headers.join(' | '), 40, y);
    y += 14;
    for (const row of rows.slice(0, 60)) {
      if (y > 540) {
        doc.addPage();
        y = 40;
      }
      const line = headers.map((h) => String((row as any)[h] ?? '').slice(0, 22)).join(' | ');
      doc.text(line, 40, y);
      y += 12;
    }
    doc.save(`guie_ponto_${reportScope}_${filterMonth}.pdf`);
    toast.success('Espelho PDF gerado com sucesso.');
  };

  const drillDownColab = useMemo(
    () => (drillDownColabId ? colaboradores.find((c) => c.id === drillDownColabId) || null : null),
    [drillDownColabId, colaboradores]
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-4 sm:space-y-5">
      {/* Header Principal do Módulo Controle de Jornada */}
      <div className="rounded-2xl bg-slate-950 text-white px-4 py-3.5 sm:px-5 sm:py-4 shadow-xl border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 lg:gap-4">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black tracking-tight leading-tight">
                Controle de Jornada & Execução Profissional
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-300 whitespace-nowrap shrink-0">
                <ShieldCheck className="h-3 w-3 shrink-0" />
                Integrado ao GUIE
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 truncate">
              Ponto geral, aulas por QR Code, escalas, dispositivos, substituições e fechamento mensal com trilha de auditoria.
            </p>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 text-slate-950 px-2.5 py-1.5 text-[11px] font-black whitespace-nowrap shrink-0">
                <WifiOff className="h-3.5 w-3.5 shrink-0" />
                Offline
              </span>
            )}
            {isOnline && pendingSyncCount > 0 && (
              <button
                type="button"
                onClick={() => void runQueueSync(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500/25 border border-indigo-400/50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-200 hover:bg-indigo-500/35 whitespace-nowrap shrink-0"
              >
                <CloudUpload className="h-3.5 w-3.5 shrink-0" />
                {pendingSyncCount} pend.
              </button>
            )}
            {holidayToday.isHoliday && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 whitespace-nowrap shrink-0">
                <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                <span className="max-w-[180px] sm:max-w-none truncate">Calendário: {holidayToday.event?.title}</span>
              </span>
            )}
            {props.onOpenInstallModal && (
              <button
                type="button"
                onClick={props.onOpenInstallModal}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-800 transition whitespace-nowrap shrink-0"
              >
                <MonitorSmartphone className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                App / PWA
              </button>
            )}
            {props.onOpenAdminRH && isManager && (
              <button
                type="button"
                onClick={props.onOpenAdminRH}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-white/20 transition whitespace-nowrap shrink-0"
              >
                <Users className="h-3.5 w-3.5 shrink-0" />
                Equipe (RH)
              </button>
            )}
          </div>
        </div>

        {/* Barra de Navegação das 10 Áreas — linha única no notebook e rolagem suave até mobile */}
        <nav
          aria-label="Navegação do Controle de Jornada"
          className="mt-3 flex flex-nowrap items-center gap-1 border-t border-slate-800/90 pt-3 overflow-x-auto subtle-scrollbar"
        >
          {visibleAreas.map((tab) => {
            const Icon = tab.icon;
            const active = activeArea === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveArea(tab.id)}
                className={`inline-flex items-center gap-1 xl:gap-1.5 rounded-xl px-2 xl:px-2.5 py-1.5 text-[11px] xl:text-xs font-bold tracking-tight transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'bg-slate-900/90 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-black ${
                      active ? 'bg-slate-950 text-emerald-400' : 'bg-amber-500 text-slate-950'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Aviso de Modo Offline / Fila de Sincronização Automática */}
      <PontoSyncStatusBanner
        isOnline={isOnline}
        queue={offlineQueue}
        syncing={isSyncingQueue}
        onSyncNow={() => void runQueueSync(true)}
        onClearSynced={() => {
          clearSyncedPontoQueueItems();
          toast.success('Registros sincronizados removidos da visualização da fila.');
        }}
      />

      {/* ================================================================= */}
      {/* 1. PAINEL DE ACOMPANHAMENTO                                       */}
      {/* ================================================================= */}
      {activeArea === 'painel' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Em Turno Agora', value: panelKpis.openShiftsNow, tone: 'emerald' },
              { label: 'Aulas Abertas', value: panelKpis.openLessonsNow, tone: 'indigo' },
              { label: 'Aulas Hoje', value: panelKpis.todayLessons, tone: 'slate' },
              { label: 'Sem Fechamento', value: panelKpis.forgotten, tone: 'amber' },
              { label: 'Solicitações Pend.', value: panelKpis.pendingRequests, tone: 'rose' },
              { label: `Horas (${filterMonth})`, value: formatMinutesHM(panelKpis.totalWorkedMinMonth), tone: 'emerald' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <p className="text-[11px] font-bold uppercase text-slate-500">{kpi.label}</p>
                <p className="mt-1 text-2xl font-black text-slate-900">{kpi.value}</p>
              </div>
            ))}
          </div>

          {/* Barra de Filtros */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Filter className="h-4 w-4 text-emerald-600" />
                Filtros de Acompanhamento
              </h2>
              <button
                type="button"
                onClick={() => {
                  const res = props.onMarkForgottenClosingsPending();
                  if (res.markedPontoIds.length === 0) {
                    toast.info('Nenhum registro expirado sem fechamento encontrado.');
                  } else {
                    toast.warning(`${res.markedPontoIds.length} registro(s) marcados como pendente_fechamento.`);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-200"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Auditar Esquecimentos Agora
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Mês Competência</label>
                <input
                  type="month"
                  value={filterMonth}
                  onChange={(e) => setFilterMonth(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Data Específica</label>
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Colaborador</label>
                <select
                  value={filterColabId}
                  onChange={(e) => setFilterColabId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                >
                  <option value="">Todos os profissionais</option>
                  {colaboradores.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Unidade</label>
                <select
                  value={filterUnit}
                  onChange={(e) => setFilterUnit(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                >
                  <option value="">Todas as unidades</option>
                  {(settings.units || []).map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Modalidade</label>
                <select
                  value={filterModality}
                  onChange={(e) => setFilterModality(e.target.value as any)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                >
                  <option value="all">Geral + Pedagógico</option>
                  <option value="geral">Somente Ponto Geral</option>
                  <option value="pedagogico">Somente Ponto Pedagógico</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Busca Função / Turma</label>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={filterRoleSearch}
                    onChange={(e) => setFilterRoleSearch(e.target.value)}
                    placeholder="Nome, função, sala..."
                    className="w-full rounded-xl border border-slate-300 pl-8 pr-2 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Resumo por profissional com drill-down */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-black text-slate-900">
              Situação Consolidada da Equipe ({monthlyApurations.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <th className="py-2 pr-3">Profissional</th>
                    <th className="py-2 pr-3">Regime Contratual</th>
                    <th className="py-2 pr-3">Trabalhado</th>
                    <th className="py-2 pr-3">Computável</th>
                    <th className="py-2 pr-3">Aulas QR</th>
                    <th className="py-2 pr-3">Pendências / Ocorr.</th>
                    <th className="py-2">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyApurations.map((ap) => (
                    <tr key={ap.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-bold text-slate-900">{ap.colaboradorNome}</td>
                      <td className="py-2.5 pr-3">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                          {REGIME_LABELS[ap.regime]}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-bold">{formatMinutesHM(ap.workedMinutes)}</td>
                      <td className="py-2.5 pr-3 font-mono">{formatMinutesHM(ap.computableMinutes)}</td>
                      <td className="py-2.5 pr-3 font-mono">{ap.pedagogicalClassesCount}</td>
                      <td className="py-2.5 pr-3">
                        <span className="text-slate-600">
                          {ap.occurrencesCount} ocorr. • {ap.pendingCount} pend.
                        </span>
                      </td>
                      <td className="py-2.5">
                        <button
                          type="button"
                          onClick={() => setDrillDownColabId(ap.colaboradorId)}
                          className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800"
                        >
                          Ver Linha do Tempo
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Últimas marcações filtradas */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-black text-slate-900">
              Registros Recentes ({filteredPontos.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <th className="py-2 pr-3">Data</th>
                    <th className="py-2 pr-3">Profissional</th>
                    <th className="py-2 pr-3">Atividade / Sala</th>
                    <th className="py-2 pr-3">Entrada / Saída</th>
                    <th className="py-2 pr-3">Duração</th>
                    <th className="py-2">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPontos.slice(0, 25).map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-2 pr-3 font-mono">{p.date}</td>
                      <td className="py-2 pr-3 font-semibold text-slate-900">{p.colaboradorNome}</td>
                      <td className="py-2 pr-3">
                        <span className="font-bold">{p.funcaoTitle || p.className || 'Geral'}</span>
                        {p.roomName && (
                          <span className="block text-[11px] text-slate-500">
                            {p.roomName} • {p.className}
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-3 font-mono">
                        {p.startTime} &rarr; {p.realEndTime || '--:--'}
                      </td>
                      <td className="py-2 pr-3 font-mono font-bold">
                        {formatMinutesHM(p.workedMinutes ?? p.durationMinutes)}
                      </td>
                      <td className="py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            p.status === 'pendente_fechamento'
                              ? 'bg-amber-100 text-amber-800'
                              : p.status === 'em_andamento'
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. PONTO GERAL — QUAL ATIVIDADE VOCÊ VAI REALIZAR AGORA?           */}
      {/* ================================================================= */}
      {activeArea === 'ponto_geral' && (
        <div className="space-y-6">
          {isManager && colaboradores.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-700">
                Visualizar / Testar Ponto Geral como colaborador:
              </span>
              <select
                value={activeColab?.id || ''}
                onChange={(e) => setSelectedColabId(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold"
              >
                {colaboradores.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.jobTitle})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Bloco de Seleção de Atividade + Regra Carregada do Cadastro */}
          {activeColab && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black text-slate-900">
                    Qual atividade você vai realizar agora?
                  </h2>
                  <p className="text-xs text-slate-500">
                    As regras, horários previstos e vínculos abaixo vêm automaticamente do seu cadastro oficial no GUIE.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-bold ${
                      activeColabDeviceCheck?.authorized
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    {activeColabDeviceCheck?.authorized
                      ? `Dispositivo Autorizado: ${clientDevice.deviceLabel}`
                      : 'Dispositivo Não Autorizado'}
                  </span>
                </div>
              </div>

              {activeOpenGeneralPonto ? (
                <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-black uppercase text-white">
                      <Lock className="h-3 w-3" />
                      Função Travada no Turno Atual
                    </div>
                    <h3 className="text-base font-black text-slate-900">
                      {activeOpenGeneralPonto.funcaoTitle || activeColab.jobTitle}
                    </h3>
                    <p className="text-xs text-slate-600">
                      Entrada às <strong className="font-mono">{activeOpenGeneralPonto.startTime}</strong> • Regime:{' '}
                      <strong>
                        {activeOpenGeneralPonto.ruleSnapshot
                          ? REGIME_LABELS[activeOpenGeneralPonto.ruleSnapshot.regime]
                          : 'Padrão'}
                      </strong>{' '}
                      • Comprovante <code className="font-mono">{activeOpenGeneralPonto.receiptCode}</code>
                      {activeOpenGeneralPonto.qrValidatedAt && (
                        <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <QrCode className="h-3 w-3" />
                          QR Validado ({activeOpenGeneralPonto.unitName || 'Unidade Principal'})
                        </span>
                      )}
                      {(activeOpenGeneralPonto.registrationOrigin === 'contingencia_manual' ||
                        activeOpenGeneralPonto.registrationOrigin === 'offline_manual') && (
                        <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <ShieldAlert className="h-3 w-3" />
                          Contingência Manual (aguardando validação)
                        </span>
                      )}
                      {activeOpenGeneralPonto.syncStatus === 'pendente_sync' && (
                        <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          <WifiOff className="h-3 w-3" />
                          Salvo Offline (pendente sync)
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {resolvedActiveColab.functions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSwitchNewFuncaoId(
                            resolvedActiveColab.functions.find(
                              (f) => f.funcao.id !== activeOpenGeneralPonto.funcaoId
                            )?.funcao.id || ''
                          );
                          setSwitchModalOpen(true);
                        }}
                        className="rounded-xl border border-amber-400 bg-amber-100 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-200 transition"
                      >
                        Troca Formal de Função (com Auditoria)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const offlineMode = !isDeviceOnline();
                        const now = new Date();
                        const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                        props.onFecharPonto(activeOpenGeneralPonto.id);
                        enqueuePontoOfflineItem({
                          entityId: activeOpenGeneralPonto.id,
                          kind: 'ponto_geral_fechamento',
                          colaboradorId: activeOpenGeneralPonto.colaboradorId,
                          colaboradorNome: activeOpenGeneralPonto.colaboradorNome,
                          date: activeOpenGeneralPonto.date,
                          timeHHMM: hhmm,
                          origin: offlineMode ? 'offline_qr' : 'qr_code',
                          summary: `Saída de ${activeOpenGeneralPonto.funcaoTitle || activeColab.jobTitle}`,
                          initialStatus: offlineMode ? 'pendente' : 'sincronizado',
                        });
                        toast.success(
                          offlineMode
                            ? 'Saída salva OFFLINE — subirá automaticamente quando a internet voltar.'
                            : 'Saída registrada com sucesso!'
                        );
                      }}
                      className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-black text-white hover:bg-rose-700 transition"
                    >
                      Registrar Saída
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <PontoGeralQrPanel
                    mode="scanner"
                    schoolInfo={schoolInfo}
                    settings={settings}
                    isManager={isManager}
                    scannedQrInput={generalQrInput}
                    onChangeQrInput={setGeneralQrInput}
                    onGenerateGeneralQrToken={(unitName, opts) =>
                      props.onGenerateGeneralQrToken?.(unitName, opts)
                    }
                    hasOpenShift={Boolean(activeOpenGeneralPonto)}
                    onRequestContingency={(reasonHint) =>
                      setContingencyModal({ open: true, mode: 'geral', reasonHint })
                    }
                  />
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {resolvedActiveColab.functions.map((item) => {
                    const selected =
                      resolvedActiveColab.functions.length === 1 || chosenFuncaoId === item.funcao.id;
                    return (
                      <div
                        key={item.funcao.id}
                        onClick={() => setChosenFuncaoId(item.funcao.id)}
                        className={`cursor-pointer rounded-2xl border p-4 transition space-y-2 ${
                          selected
                            ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20'
                            : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-black text-slate-900">{item.funcao.title}</h4>
                            <p className="text-[11px] font-semibold text-slate-500">
                              {item.funcao.contractType} • {REGIME_LABELS[item.regime]}
                            </p>
                          </div>
                          <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            {formatMinutesHM(item.expectedWorkloadMinutes)}/dia
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          Horário:{' '}
                          <strong>
                            {item.plannedStartTime && item.plannedEndTime
                              ? `${item.plannedStartTime} às ${item.plannedEndTime}`
                              : 'Escala flexível / conforme cadastro'}
                          </strong>
                        </p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStartPontoGeralByFunction(item.funcao.id);
                          }}
                          className="w-full rounded-xl bg-slate-900 py-2 text-xs font-bold text-white hover:bg-emerald-600 transition"
                        >
                          Iniciar Ponto nesta Função
                        </button>
                      </div>
                    );
                  })}
                  </div>
                </div>
              )}

              {/* Consolidação do dia com detecção de sobreposição */}
              {activeColabTodayConsolidation && activeColabTodayConsolidation.recordsCount > 0 && (
                <div
                  className={`rounded-2xl border p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    activeColabTodayConsolidation.overlapDetected
                      ? 'border-amber-300 bg-amber-50'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div>
                    <p className="font-black text-slate-900 flex items-center gap-1.5">
                      <Layers className="h-4 w-4 text-indigo-600" />
                      Consolidação de Atividades Hoje ({todayStr}) — {activeColabTodayConsolidation.recordsCount} registro(s)
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      Tempo real trabalhado deduplicado:{' '}
                      <strong>{formatMinutesHM(activeColabTodayConsolidation.totalWorkedMinutes)}</strong>
                      {activeColabTodayConsolidation.overlapDetected && (
                        <span className="ml-2 font-bold text-amber-800">
                          • Alerta: {activeColabTodayConsolidation.overlapMinutes} min de sobreposição detectada (não somada duas vezes).
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Placas QR Code oficiais das unidades (Visão Gestor) */}
          <PontoGeralQrPanel
            mode="plaques"
            schoolInfo={schoolInfo}
            settings={settings}
            isManager={isManager}
            scannedQrInput={generalQrInput}
            onChangeQrInput={setGeneralQrInput}
            onGenerateGeneralQrToken={(unitName, opts) =>
              props.onGenerateGeneralQrToken?.(unitName, opts)
            }
            hasOpenShift={Boolean(activeOpenGeneralPonto)}
          />

          {/* Portal GPS / Biometria / Pausas / Holerites já existente */}
          <PontoEletronicoPortal
            currentUser={currentUser}
            colaboradores={colaboradores}
            pontos={pontos}
            pontoAdjustments={pontoAdjustments}
            employeeDocuments={employeeDocuments}
            schoolInfo={schoolInfo}
            onRegistrarPonto={props.onRegistrarPonto}
            onFecharPonto={props.onFecharPonto}
            onIniciarPausa={props.onIniciarPausa}
            onFinalizarPausa={props.onFinalizarPausa}
            onSubmitPontoAdjustment={props.onSubmitPontoAdjustment}
            onMarkDocumentViewed={props.onMarkDocumentViewed}
            onSignEmployeeDocument={props.onSignEmployeeDocument}
            onOpenInstallModal={props.onOpenInstallModal}
            onOpenAdminRH={props.onOpenAdminRH}
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* 3. PONTO PEDAGÓGICO                                               */}
      {/* ================================================================= */}
      {activeArea === 'ponto_pedagogico' && (
        <PontoPedagogicoPanel
          colaborador={activeColab}
          allColaboradores={colaboradores}
          isManager={isManager}
          rooms={rooms}
          classes={classes}
          teachers={teachers}
          pontos={pontos}
          executions={pedagogicalExecutions}
          substitutions={teacherSubstitutions}
          workSchedules={workSchedules}
          events={events}
          schoolInfo={schoolInfo}
          deviceFingerprint={clientDevice.deviceFingerprint}
          deviceLabel={clientDevice.deviceLabel}
          onGenerateRoomQr={props.onGenerateRoomQrToken}
          onOpenClassWithQr={(params) => {
            const offlineMode = !isDeviceOnline();
            const res = props.onOpenPedagogicalClassWithQr(params);
            if (res.ok && res.execution) {
              enqueuePontoOfflineItem({
                entityId: res.execution.id,
                kind: 'ponto_pedagogico_abertura',
                colaboradorId: res.execution.colaboradorId,
                colaboradorNome: res.execution.colaboradorNome,
                date: res.execution.date,
                timeHHMM: res.execution.openedAt,
                origin: offlineMode ? 'offline_qr' : 'qr_code',
                summary: `Aula aberta na ${res.execution.roomName}`,
                initialStatus: offlineMode ? 'pendente' : 'sincronizado',
              });
            }
            return res;
          }}
          onCloseClass={(params) => {
            const offlineMode = !isDeviceOnline();
            const res = props.onClosePedagogicalClass(params);
            if (res.ok && res.execution) {
              enqueuePontoOfflineItem({
                entityId: res.execution.id,
                kind: 'ponto_pedagogico_fechamento',
                colaboradorId: res.execution.colaboradorId,
                colaboradorNome: res.execution.colaboradorNome,
                date: res.execution.date,
                timeHHMM: res.execution.closedAt || '00:00',
                origin: offlineMode ? 'offline_qr' : 'qr_code',
                summary: `Aula encerrada na ${res.execution.roomName}`,
                initialStatus: offlineMode ? 'pendente' : 'sincronizado',
              });
            }
            return res;
          }}
          onCheckForgottenClosings={props.onMarkForgottenClosingsPending}
          onRequestContingency={(opts) =>
            setContingencyModal({
              open: true,
              mode: 'pedagogico',
              roomId: opts?.roomId,
              reasonHint: opts?.reasonHint,
            })
          }
        />
      )}

      {/* ================================================================= */}
      {/* 4. ESCALAS E JORNADAS                                             */}
      {/* ================================================================= */}
      {activeArea === 'escalas' && (
        <div className="space-y-6">
          {/* Lista de escalas existentes */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-900">
                  Escalas e Regras de Jornada ({workSchedules.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Alterações geram nova versão (v+1), preservando o <code className="font-mono">ruleSnapshot</code> dos pontos históricos já gravados.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {workSchedules.map((sc) => (
                <div key={sc.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                        {SCHEDULE_TYPE_LABELS[sc.type]} • v{sc.version}
                      </span>
                      <h3 className="text-sm font-black text-slate-900 mt-1">{sc.name}</h3>
                    </div>
                    {isManager && (
                      <button
                        type="button"
                        onClick={() => props.onDeleteWorkSchedule(sc.id)}
                        className="text-slate-400 hover:text-rose-600"
                        title="Remover escala"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-700 font-mono">
                    {sc.entryTime} &rarr; {sc.exitTime} ({formatMinutesHM(sc.dailyWorkloadMinutes)}/dia • Pausa {sc.expectedBreakMinutes}m)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Dias: {sc.weekDays.map((d) => WEEKDAY_SHORT[d]).join(', ')} • Tolerância: {sc.toleranceEntryMinutes}m/{sc.toleranceExitMinutes}m
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Política HE: <strong>{OVERTIME_POLICY_LABELS[sc.overtimePolicy]}</strong>
                    {sc.allowAutoCompensation ? ' • Compensação automática ativa' : ' • Atraso e excedente separados'}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {isManager && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Nova escala */}
              <form
                onSubmit={handleCreateSchedule}
                className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
              >
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Plus className="h-4 w-4 text-emerald-600" />
                  Criar Nova Escala de Jornada
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">Nome da Escala</label>
                    <input
                      type="text"
                      value={schedName}
                      onChange={(e) => setSchedName(e.target.value)}
                      placeholder="Ex: Secretaria 5x2 Comercial"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Tipo</label>
                    <select
                      value={schedType}
                      onChange={(e) => setSchedType(e.target.value as WorkScheduleType)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      {Object.entries(SCHEDULE_TYPE_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Política de Excedente</label>
                    <select
                      value={schedOvertimePolicy}
                      onChange={(e) => setSchedOvertimePolicy(e.target.value as OvertimePolicy)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      {Object.entries(OVERTIME_POLICY_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Entrada Prevista</label>
                    <input
                      type="time"
                      value={schedEntry}
                      onChange={(e) => setSchedEntry(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Saída Prevista</label>
                    <input
                      type="time"
                      value={schedExit}
                      onChange={(e) => setSchedExit(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Carga Diária (min)</label>
                    <input
                      type="number"
                      min={30}
                      value={schedWorkload}
                      onChange={(e) => setSchedWorkload(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Intervalo Previsto (min)</label>
                    <input
                      type="number"
                      min={0}
                      value={schedBreak}
                      onChange={(e) => setSchedBreak(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Tolerância Entrada / Saída (min)</label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={0}
                        value={schedTolEntry}
                        onChange={(e) => setSchedTolEntry(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        value={schedTolExit}
                        onChange={(e) => setSchedTolExit(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Comportamento em Feriado</label>
                    <select
                      value={schedHolidayBehavior}
                      onChange={(e) => setSchedHolidayBehavior(e.target.value as any)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="folga_remunerada">Folga Remunerada</option>
                      <option value="extra_se_trabalhado">Hora Extra se Trabalhado</option>
                      <option value="aula_suspensa">Aula Suspensa</option>
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold text-slate-700 mb-1.5">Dias da Semana</span>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAY_SHORT.map((d, idx) => {
                      const checked = schedWeekDays.includes(idx);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() =>
                            setSchedWeekDays((prev) =>
                              checked ? prev.filter((x) => x !== idx) : [...prev, idx].sort()
                            )
                          }
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold border ${
                            checked
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-300'
                          }`}
                        >
                          {d}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={schedAllowComp}
                    onChange={(e) => setSchedAllowComp(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Permitir compensação automática de atraso com excedente (desmarcado = mantém separados)
                </label>

                <button
                  type="submit"
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-black text-white hover:bg-emerald-700"
                >
                  Salvar Escala Oficial
                </button>
              </form>

              {/* Vincular escala ao colaborador + Configurações do Ponto */}
              <div className="space-y-6">
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
                  <h3 className="text-sm font-black text-slate-900">
                    Vincular Escala ao Colaborador
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={assignColabId}
                      onChange={(e) => setAssignColabId(e.target.value)}
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="">Selecione o profissional...</option>
                      {colaboradores.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={assignSchedId}
                      onChange={(e) => setAssignSchedId(e.target.value)}
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="">Selecione a escala...</option>
                      {workSchedules.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!assignColabId || !assignSchedId) {
                        toast.error('Escolha o profissional e a escala.');
                        return;
                      }
                      props.onUpdateColaborador(assignColabId, { defaultScheduleId: assignSchedId });
                      toast.success('Escala padrão vinculada ao cadastro do colaborador.');
                    }}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Aplicar Vínculo no Cadastro
                  </button>
                </div>

                {/* Configurações Globais de Ponto & Campos Obrigatórios do Ponto Pedagógico */}
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
                  <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <Settings2 className="h-4 w-4 text-indigo-600" />
                    Regras Gerais de Controle & Fechamento de Aula
                  </h3>
                  <label className="flex items-center justify-between text-xs font-medium text-slate-700">
                    <span>Exigir QR Code oficial da unidade no Ponto Geral (padrão unificado)</span>
                    <input
                      type="checkbox"
                      checked={settings.requireQrForGeneral !== false}
                      onChange={(e) =>
                        props.onUpdateSchoolInfo({
                          pontoSettings: {
                            ...settings,
                            requireQrForGeneral: e.target.checked,
                          },
                        })
                      }
                    />
                  </label>

                  {/* Dois Modelos: QR Code (sem aparelho) vs Biometria (com leitor USB/Passkey) */}
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Fingerprint className="h-4 w-4 text-indigo-700" />
                      <span className="text-xs font-black text-slate-900">
                        Modelos de Validação: QR Code & Biometria (Opcional por Escola)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="space-y-1">
                        <label className="block font-bold text-slate-700">
                          Modelo do Ponto Eletrônico
                        </label>
                        <select
                          value={settings.pontoVerificationMode || 'qr'}
                          onChange={(e) => {
                            const nextMode = e.target.value as 'qr' | 'biometria' | 'hibrido';
                            props.onUpdateSchoolInfo({
                              pontoSettings: {
                                ...settings,
                                pontoVerificationMode: nextMode,
                                requireQrForGeneral: nextMode !== 'biometria',
                              },
                            });
                          }}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                        >
                          <option value="qr">Apenas QR Code (sem aparelho biométrico)</option>
                          <option value="biometria">Biometria (substitui o QR Code)</option>
                          <option value="hibrido">Híbrido (QR Code + Biometria)</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="block font-bold text-slate-700">
                          Modelo Biométrico dos Contratos (GUIE SIGN)
                        </label>
                        <select
                          value={settings.contractBiometryMode || 'facial'}
                          onChange={(e) =>
                            props.onUpdateSchoolInfo({
                              pontoSettings: {
                                ...settings,
                                contractBiometryMode: e.target.value as
                                  | 'facial'
                                  | 'digital_aparelho'
                                  | 'ambos',
                              },
                            })
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                        >
                          <option value="facial">Foto Facial + Assinatura (dedo/caneta)</option>
                          <option value="digital_aparelho">
                            Digital (Leitor Biométrico) + Assinatura
                          </option>
                          <option value="ambos">Ambos (Foto Facial + Digital + Assinatura)</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1 text-xs">
                      <label className="block font-bold text-slate-700">
                        Endereço local do leitor biométrico USB (opcional)
                      </label>
                      <input
                        type="url"
                        placeholder="Ex.: http://localhost:8090/capture"
                        value={settings.biometryReader?.bridgeUrl || ''}
                        onChange={(e) =>
                          props.onUpdateSchoolInfo({
                            pontoSettings: {
                              ...settings,
                              biometryReader: {
                                ...(settings.biometryReader || {}),
                                enabled: Boolean(e.target.value.trim()),
                                bridgeUrl: e.target.value,
                              },
                            },
                          })
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                      />
                      <p className="text-[11px] text-slate-500">
                        Escolas sem leitor biométrico continuam usando QR Code no ponto e foto facial + assinatura manuscrita nos contratos. Quando um leitor for instalado, basta informar o endereço do agente local para capturar a digital e gerar o card estilo identidade.
                      </p>
                    </div>
                  </div>
                  <label className="flex items-center justify-between text-xs font-medium text-slate-700">
                    <span>Exigir dispositivo autorizado para bater ponto / abrir aula</span>
                    <input
                      type="checkbox"
                      checked={settings.requireAuthorizedDevice}
                      onChange={(e) =>
                        props.onUpdateSchoolInfo({
                          pontoSettings: {
                            ...settings,
                            requireAuthorizedDevice: e.target.checked,
                          },
                        })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs font-medium text-slate-700">
                    <span>Exigir Conteúdo / Tema ao encerrar aula (QR Pedagógico)</span>
                    <input
                      type="checkbox"
                      checked={settings.pedagogicalRequiredFields.requireLessonSummary}
                      onChange={(e) =>
                        props.onUpdateSchoolInfo({
                          pontoSettings: {
                            ...settings,
                            pedagogicalRequiredFields: {
                              ...settings.pedagogicalRequiredFields,
                              requireLessonSummary: e.target.checked,
                            },
                          },
                        })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs font-medium text-slate-700">
                    <span>Exigir Atividades Realizadas ao encerrar aula</span>
                    <input
                      type="checkbox"
                      checked={settings.pedagogicalRequiredFields.requireActivities}
                      onChange={(e) =>
                        props.onUpdateSchoolInfo({
                          pontoSettings: {
                            ...settings,
                            pedagogicalRequiredFields: {
                              ...settings.pedagogicalRequiredFields,
                              requireActivities: e.target.checked,
                            },
                          },
                        })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs font-medium text-slate-700">
                    <span>Exigir Quantidade de Alunos Presentes ao encerrar aula</span>
                    <input
                      type="checkbox"
                      checked={settings.pedagogicalRequiredFields.requireStudentAttendance}
                      onChange={(e) =>
                        props.onUpdateSchoolInfo({
                          pontoSettings: {
                            ...settings,
                            pedagogicalRequiredFields: {
                              ...settings.pedagogicalRequiredFields,
                              requireStudentAttendance: e.target.checked,
                            },
                          },
                        })
                      }
                    />
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 5. DISPOSITIVOS AUTORIZADOS                                       */}
      {/* ================================================================= */}
      {activeArea === 'dispositivos' && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-black text-slate-900">Dispositivo Atual Detectado</h2>
                <p className="text-xs text-slate-500">
                  Fingerprint: <code className="font-mono font-bold">{clientDevice.deviceFingerprint}</code> • {clientDevice.deviceLabel}
                </p>
              </div>
              {activeColab && (
                <div className="flex flex-wrap gap-2">
                  {isManager && (
                    <button
                      type="button"
                      onClick={() => {
                        const target =
                          colaboradores.find((c) => c.id === deviceAuthColabId) || activeColab;
                        props.onAuthorizeDevice({
                          colaboradorId: target.id,
                          colaboradorNome: target.name,
                          userId: target.userProfileId,
                          deviceFingerprint: clientDevice.deviceFingerprint,
                          deviceLabel: clientDevice.deviceLabel,
                          platform: clientDevice.platform,
                          browser: clientDevice.browser,
                          userAgent: clientDevice.userAgent,
                          authorizedBy: currentUser.name,
                          revokePrevious: true,
                        });
                        toast.success(`Dispositivo atual autorizado para ${target.name}.`);
                      }}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-700"
                    >
                      Autorizar Este Dispositivo
                    </button>
                  )}
                </div>
              )}
            </div>

            {activeColab && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <h3 className="text-xs font-black uppercase text-slate-600">
                  Solicitar Troca de Dispositivo ({activeColab.name})
                </h3>
                <div className="flex flex-col sm:flex-row gap-2">
                  {isManager && (
                    <select
                      value={deviceAuthColabId}
                      onChange={(e) => setDeviceAuthColabId(e.target.value)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    >
                      <option value="">Usar {activeColab.name}</option>
                      {colaboradores.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    value={deviceSwapReason}
                    onChange={(e) => setDeviceSwapReason(e.target.value)}
                    placeholder="Motivo da troca (ex: troquei de celular, usando computador da recepção)..."
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!deviceSwapReason.trim()) {
                        toast.error('Informe o motivo da troca de dispositivo.');
                        return;
                      }
                      props.onSubmitDeviceChangeRequest({
                        colaboradorId: activeColab.id,
                        colaboradorNome: activeColab.name,
                        userId: currentUser.id,
                        newDeviceFingerprint: clientDevice.deviceFingerprint,
                        newDeviceLabel: clientDevice.deviceLabel,
                        platform: clientDevice.platform,
                        userAgent: clientDevice.userAgent,
                        reason: deviceSwapReason.trim(),
                      });
                      toast.success('Solicitação de troca de dispositivo enviada para aprovação administrativa.');
                      setDeviceSwapReason('');
                    }}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Solicitar Troca
                  </button>
                </div>
              </div>
            )}
          </div>

          {isManager && deviceChangeRequests.length > 0 && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
              <h3 className="text-sm font-black text-slate-900">
                Solicitações de Troca de Dispositivo ({deviceChangeRequests.length})
              </h3>
              <div className="space-y-2">
                {deviceChangeRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-black text-slate-900">
                        {req.colaboradorNome} &rarr; {req.newDeviceLabel} ({req.newDeviceFingerprint})
                      </p>
                      <p className="text-slate-600 mt-0.5">Motivo: {req.reason}</p>
                      <span className="text-[11px] text-slate-400">Status: {req.status}</span>
                    </div>
                    {req.status === 'Pendente' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            props.onReviewDeviceChangeRequest(req.id, 'Aprovado', currentUser.name);
                            toast.success('Troca aprovada e dispositivo anterior revogado.');
                          }}
                          className="rounded-xl bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                        >
                          Aprovar & Revogar Anterior
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            props.onReviewDeviceChangeRequest(req.id, 'Recusado', currentUser.name);
                            toast.info('Solicitação recusada.');
                          }}
                          className="rounded-xl border border-rose-300 px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-50"
                        >
                          Recusar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Lista de dispositivos registrados */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
            <h3 className="text-sm font-black text-slate-900">
              Dispositivos Vinculados ({authorizedDevices.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <th className="py-2 pr-3">Colaborador</th>
                    <th className="py-2 pr-3">Dispositivo / Fingerprint</th>
                    <th className="py-2 pr-3">Autorizado Por</th>
                    <th className="py-2 pr-3">Status</th>
                    {isManager && <th className="py-2">Ação</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {authorizedDevices
                    .filter((d) => isManager || d.colaboradorId === activeColab?.id)
                    .map((dev) => (
                      <tr key={dev.id}>
                        <td className="py-2.5 pr-3 font-bold text-slate-900">{dev.colaboradorNome}</td>
                        <td className="py-2.5 pr-3">
                          <span>{dev.deviceLabel}</span>
                          <code className="block text-[10px] font-mono text-slate-500">{dev.deviceFingerprint}</code>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">{dev.authorizedBy}</td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              dev.status === 'ativo'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {dev.status}
                          </span>
                        </td>
                        {isManager && (
                          <td className="py-2.5">
                            {dev.status === 'ativo' && (
                              <button
                                type="button"
                                onClick={() => {
                                  props.onRevokeDevice(dev.id, currentUser.name, 'Revogado manualmente no painel');
                                  toast.info('Dispositivo revogado.');
                                }}
                                className="rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                              >
                                Revogar
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 6. AUTORIZAÇÕES E SUBSTITUIÇÕES                                   */}
      {/* ================================================================= */}
      {activeArea === 'autorizacoes' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateSubstitution}
              className="lg:col-span-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-3"
            >
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-indigo-600" />
                Autorizar Substituição Docente
              </h3>
              <select
                value={subScope}
                onChange={(e) => setSubScope(e.target.value as TeacherSubstitutionScope)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="aula_unica">Aula Única</option>
                <option value="diaria">Diária (Dia Inteiro)</option>
                <option value="temporaria">Temporária (Período)</option>
                <option value="permanente">Permanente / Definitiva</option>
              </select>
              <select
                value={subClassId}
                onChange={(e) => setSubClassId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">Selecione a turma...</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.room} • {c.scheduleTime}) — Titular: {c.teacherName}
                  </option>
                ))}
              </select>
              <select
                value={subColabId}
                onChange={(e) => setSubColabId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">Professor(a) Substituto(a)...</option>
                {colaboradores.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.jobTitle})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={subStartDate}
                  onChange={(e) => setSubStartDate(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="date"
                  value={subEndDate}
                  onChange={(e) => setSubEndDate(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <input
                type="text"
                value={subReason}
                onChange={(e) => setSubReason(e.target.value)}
                placeholder="Motivo da substituição (ex: atestado, evento pedagógico)..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-black text-white hover:bg-indigo-700"
              >
                Registrar Substituição
              </button>
            </form>

            <div className="lg:col-span-7 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <h3 className="text-sm font-black text-slate-900">
                Substituições & Ajustes Pendentes
              </h3>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {teacherSubstitutions.map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-2xl border border-slate-200 p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-black text-slate-900">
                        {sub.className} ({sub.scope})
                      </p>
                      <p className="text-slate-600">
                        {sub.originalTeacherName} &rarr; <strong>{sub.substituteTeacherName}</strong> ({sub.startDate} a {sub.endDate})
                      </p>
                      <span className="text-[11px] text-slate-500">Status: {sub.status} • {sub.reason}</span>
                    </div>
                    {isManager && sub.status === 'Pendente' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => props.onReviewTeacherSubstitution(sub.id, 'Aprovada', currentUser.name)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white"
                        >
                          Aprovar
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onReviewTeacherSubstitution(sub.id, 'Recusada', currentUser.name)}
                          className="rounded-lg border border-rose-300 px-3 py-1.5 font-bold text-rose-700"
                        >
                          Recusar
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {pontoAdjustments
                  .filter((a) => a.status === 'Pendente')
                  .map((adj) => (
                    <div
                      key={adj.id}
                      className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-black text-slate-900">
                          Ajuste de Ponto ({adj.requestType}) — {adj.colaboradorNome}
                        </p>
                        <p className="text-slate-700">
                          {adj.date} • Entrada: {adj.requestedStartTime || '--'} • Saída: {adj.requestedEndTime || '--'}
                        </p>
                        <p className="text-[11px] text-slate-500">{adj.reason}</p>
                      </div>
                      {isManager && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              props.onReviewPontoAdjustment(adj.id, 'Aprovado', currentUser.name);
                              toast.success('Ajuste aprovado preservando o registro original imutável.');
                            }}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white"
                          >
                            Aprovar Ajuste
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onReviewPontoAdjustment(adj.id, 'Recusado', currentUser.name)}
                            className="rounded-lg border border-rose-300 px-3 py-1.5 font-bold text-rose-700"
                          >
                            Recusar
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 7. OCORRÊNCIAS E JUSTIFICATIVAS                                   */}
      {/* ================================================================= */}
      {activeArea === 'ocorrencias' && (
        <div className="space-y-6">
          {isManager && (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-black text-slate-900">Registrar Ocorrência Manual</h3>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                <select
                  value={newOccColabId}
                  onChange={(e) => setNewOccColabId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Profissional...</option>
                  {colaboradores.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={newOccDate}
                  onChange={(e) => setNewOccDate(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <select
                  value={newOccType}
                  onChange={(e) => setNewOccType(e.target.value as PontoOccurrenceType)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  {Object.entries(OCC_TYPE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  value={newOccMinutes}
                  onChange={(e) => setNewOccMinutes(Number(e.target.value))}
                  placeholder="Minutos"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const col = colaboradores.find((c) => c.id === newOccColabId);
                    if (!col || !newOccDesc.trim()) {
                      toast.error('Selecione o profissional e descreva a ocorrência.');
                      return;
                    }
                    props.onAddPontoOccurrence({
                      colaboradorId: col.id,
                      colaboradorNome: col.name,
                      date: newOccDate,
                      type: newOccType,
                      severity: 'alerta',
                      minutesImpact: Number(newOccMinutes) || 0,
                      description: newOccDesc.trim(),
                      status: 'Aberta',
                      isAbonada: false,
                      createdBy: currentUser.name,
                    });
                    toast.success('Ocorrência registrada.');
                    setNewOccDesc('');
                  }}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
                >
                  Lançar
                </button>
              </div>
              <input
                type="text"
                value={newOccDesc}
                onChange={(e) => setNewOccDesc(e.target.value)}
                placeholder="Descrição da ocorrência..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          )}

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
            <h3 className="text-sm font-black text-slate-900">
              Ocorrências & Justificativas ({pontoOccurrences.length})
            </h3>
            <div className="space-y-3">
              {pontoOccurrences
                .filter((o) => isManager || o.colaboradorId === activeColab?.id)
                .map((occ) => (
                  <div key={occ.id} className="rounded-2xl border border-slate-200 p-4 text-xs space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 mr-2">
                          {OCC_TYPE_LABELS[occ.type]}
                        </span>
                        <strong className="text-slate-900">{occ.colaboradorNome}</strong> • {occ.date}
                        {occ.minutesImpact > 0 && ` (${occ.minutesImpact} min)`}
                      </div>
                      <span className="font-bold text-slate-700">
                        Status: {occ.status} {occ.isAbonada ? '(Abonada)' : ''}
                      </span>
                    </div>
                    <p className="text-slate-700">{occ.description}</p>
                    {occ.justification && (
                      <p className="rounded-xl bg-slate-50 p-2.5 text-slate-700 border border-slate-200">
                        <strong>Justificativa:</strong> {occ.justification}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {occ.status === 'Aberta' && (
                        <button
                          type="button"
                          onClick={() => {
                            setOccJustifyId(occ.id);
                            setOccJustifyText(occ.justification || '');
                          }}
                          className="rounded-lg border border-slate-300 px-3 py-1 font-bold text-slate-700 hover:bg-slate-50"
                        >
                          Enviar Justificativa
                        </button>
                      )}
                      {isManager && (occ.status === 'Aberta' || occ.status === 'Justificada') && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              props.onReviewPontoOccurrence(occ.id, 'Aprovada', currentUser.name, {
                                isAbonada: true,
                              });
                              toast.success('Ocorrência abonada.');
                            }}
                            className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white"
                          >
                            Aprovar & Abonar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              props.onReviewPontoOccurrence(occ.id, 'Recusada', currentUser.name, {
                                isAbonada: false,
                              });
                              toast.info('Justificativa recusada.');
                            }}
                            className="rounded-lg border border-rose-300 px-3 py-1 font-bold text-rose-700"
                          >
                            Recusar
                          </button>
                        </>
                      )}
                    </div>

                    {occJustifyId === occ.id && (
                      <div className="flex gap-2 pt-2">
                        <input
                          type="text"
                          value={occJustifyText}
                          onChange={(e) => setOccJustifyText(e.target.value)}
                          placeholder="Descreva sua justificativa..."
                          className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!occJustifyText.trim()) return;
                            props.onJustifyPontoOccurrence(occ.id, occJustifyText.trim());
                            setOccJustifyId(null);
                            toast.success('Justificativa enviada.');
                          }}
                          className="rounded-xl bg-slate-900 px-3 py-1.5 font-bold text-white"
                        >
                          Enviar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 8. APURAÇÃO DE HORAS (COM ISOLAMENTO POR REGIME)                  */}
      {/* ================================================================= */}
      {activeArea === 'apuracao' && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900">
                  Apuração de Horas & Isolamento por Regime ({filterMonth})
                </h2>
                <p className="text-xs text-slate-500">
                  Separação rigorosa entre Tempo Registrado, Trabalhado, Computável e Remunerável — sem misturar CLT Mensalista, Horista e Freelancer.
                </p>
              </div>
              <input
                type="month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <th className="py-2 pr-3">Profissional</th>
                    <th className="py-2 pr-3">Regime</th>
                    <th className="py-2 pr-3">Registrado</th>
                    <th className="py-2 pr-3">Trabalhado</th>
                    <th className="py-2 pr-3">Computável</th>
                    <th className="py-2 pr-3">Remunerável</th>
                    <th className="py-2 pr-3">Déficit</th>
                    <th className="py-2 pr-3">Excedente</th>
                    <th className="py-2 pr-3">Aulas</th>
                    <th className="py-2">Estimativa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyApurations.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-bold text-slate-900">{a.colaboradorNome}</td>
                      <td className="py-2.5 pr-3">
                        <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                          {REGIME_LABELS[a.regime]}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{formatMinutesHM(a.registeredMinutes)}</td>
                      <td className="py-2.5 pr-3 font-mono font-bold">{formatMinutesHM(a.workedMinutes)}</td>
                      <td className="py-2.5 pr-3 font-mono">{formatMinutesHM(a.computableMinutes)}</td>
                      <td className="py-2.5 pr-3 font-mono text-emerald-700 font-bold">
                        {formatMinutesHM(a.remunerableMinutes)}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-rose-700">{formatMinutesHM(a.deficitMinutes)}</td>
                      <td className="py-2.5 pr-3 font-mono text-amber-700">{formatMinutesHM(a.surplusMinutes)}</td>
                      <td className="py-2.5 pr-3 font-mono">{a.pedagogicalClassesCount}</td>
                      <td className="py-2.5 font-mono font-bold">
                        {a.estimatedAmount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 9. RELATÓRIOS & CONFORMIDADE PORTARIA MTP 671/2021                */}
      {/* ================================================================= */}
      {activeArea === 'relatorios' && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-black text-slate-900">
                  Relatórios, Fechamento Mensal & Exportação
                </h2>
                <p className="text-xs text-slate-500">
                  Exporte espelhos reais em CSV, Planilha XLSX ou PDF diretamente dos dados consolidados.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportXlsx}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Exportar XLSX
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Gerar PDF
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['fechamento', 'pedagogico', 'geral', 'individual'] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setReportScope(sc)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                    reportScope === sc
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {sc === 'fechamento'
                    ? 'Fechamento Mensal'
                    : sc === 'pedagogico'
                    ? 'Ponto Pedagógico (Aulas)'
                    : sc === 'geral'
                    ? 'Ponto Geral (Turnos)'
                    : 'Espelho Individual'}
                </button>
              ))}
            </div>

            {isManager && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-4">
                <div className="text-xs">
                  <strong className="text-slate-900">Fechamento Oficial da Competência ({filterMonth}):</strong>{' '}
                  <span className="text-slate-600">
                    {monthlyPontoClosings.filter((c) => c.referenceMonth === filterMonth).length} profissional(is) fechado(s).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    let count = 0;
                    for (const ap of monthlyApurations) {
                      props.onCloseMonthlyPonto(filterMonth, ap.colaboradorId, currentUser.name);
                      count++;
                    }
                    toast.success(`Fechamento mensal consolidado com hash de integridade para ${count} profissional(is).`);
                  }}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white hover:bg-indigo-700"
                >
                  Fechar Competência {filterMonth}
                </button>
              </div>
            )}
          </div>

          {/* Nota Técnica Transparente sobre Portaria MTP 671/2021 */}
          <div className="rounded-3xl border border-indigo-200 bg-indigo-50/70 p-6 space-y-2 text-xs">
            <h3 className="text-sm font-black text-indigo-950 flex items-center gap-2">
              <Info className="h-4 w-4 text-indigo-700" />
              Conformidade Técnica e Escopo Legal (Portaria MTP nº 671/2021)
            </h3>
            <p className="text-indigo-900">
              <strong>Controles técnicos já implementados no GUIE:</strong> preservação do registro original imutável (<code className="font-mono">originalData</code>) em qualquer ajuste, trilha de auditoria sequencial com encadeamento por hash (<code className="font-mono">entryHash / previousHash</code>), código de comprovante por marcação, versionamento de regras (<code className="font-mono">ruleSnapshot</code>) e exportação em CSV/XLSX/PDF.
            </p>
            <p className="text-indigo-800">
              <strong>Observação institucional:</strong> estes recursos fornecem lastro operacional e rastreabilidade interna; a homologação jurídica formal como REP-P (Registro Eletrônico de Ponto via Programa) exige emissão de arquivo AFD/AEJ oficial padronizado, assinatura digital ICP-Brasil (e-CNPJ/carimbo de tempo) e registro do programa no INPI/MTE conforme a Portaria MTP 671/2021.
            </p>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 10. HISTÓRICO E AUDITORIA                                         */}
      {/* ================================================================= */}
      {activeArea === 'auditoria' && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900">
                  Trilha Imutável de Auditoria ({pontoAuditLogs.length} eventos)
                </h2>
                <p className="text-xs text-slate-500">
                  Cada evento registra <code className="font-mono">sequence</code>, <code className="font-mono">previousHash</code> e <code className="font-mono">entryHash</code> para validação de integridade.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const res = verifyAuditChain(pontoAuditLogs);
                  setAuditCheckResult(res);
                  if (res.valid) {
                    toast.success(`Cadeia de auditoria íntegra (${res.checkedCount} registros validados).`);
                  } else {
                    toast.error(`Quebra de cadeia detectada nas sequências: ${res.brokenSequences.join(', ')}`);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-black text-white hover:bg-slate-800"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Verificar Integridade da Cadeia
              </button>
            </div>

            {auditCheckResult && (
              <div
                className={`rounded-2xl border p-4 text-xs font-bold ${
                  auditCheckResult.valid
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-rose-300 bg-rose-50 text-rose-900'
                }`}
              >
                {auditCheckResult.valid
                  ? `Cadeia íntegra e verificada sem adulterações: ${auditCheckResult.checkedCount} registros sequenciais conferidos.`
                  : `Alerta de integridade nas sequências: ${auditCheckResult.brokenSequences.join(', ')}`}
              </div>
            )}

            <div className="space-y-2 max-h-[460px] overflow-y-auto">
              {[...pontoAuditLogs]
                .sort((a, b) => b.sequence - a.sequence)
                .slice(0, 100)
                .map((log) => (
                  <div key={log.id} className="rounded-2xl border border-slate-200 p-3 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-slate-900">
                        #{log.sequence} • {log.action}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {new Date(log.timestamp).toLocaleString('pt-BR')} • Hash {log.entryHash}
                      </span>
                    </div>
                    <p className="text-slate-700">{log.summary}</p>
                    <p className="text-[11px] text-slate-500">
                      Ator: {log.actorName} ({log.actorRole}) • PrevHash: <code className="font-mono">{log.previousHash}</code>
                    </p>
                  </div>
                ))}
            </div>
          </div>

          {/* Comparação Original Imutável vs Ajustado */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
            <h3 className="text-sm font-black text-slate-900">
              Registros com Comparação Original Imutável & Snapshot de Regra
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <th className="py-2 pr-3">Data</th>
                    <th className="py-2 pr-3">Colaborador</th>
                    <th className="py-2 pr-3">Original</th>
                    <th className="py-2 pr-3">Atual</th>
                    <th className="py-2 pr-3">Versão Regra</th>
                    <th className="py-2">Comparar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pontos.slice(0, 25).map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 pr-3 font-mono">{p.date}</td>
                      <td className="py-2 pr-3 font-bold">{p.colaboradorNome}</td>
                      <td className="py-2 pr-3 font-mono text-slate-600">
                        {p.originalData
                          ? `${p.originalData.startTime}–${p.originalData.realEndTime || '--'}`
                          : '—'}
                      </td>
                      <td className="py-2 pr-3 font-mono">
                        {p.startTime}–{p.realEndTime || '--'}
                      </td>
                      <td className="py-2 pr-3 font-mono">v{p.ruleSnapshot?.version || 1}</td>
                      <td className="py-2">
                        <button
                          type="button"
                          onClick={() => setInspectPonto(p)}
                          className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-200"
                        >
                          Inspecionar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAIS AUXILIARES                                                 */}
      {/* ================================================================= */}
      {switchModalOpen && activeOpenGeneralPonto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <form
            onSubmit={handleConfirmFormalFunctionSwitch}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">
                Troca Formal de Função em Turno Aberto
              </h3>
              <button type="button" onClick={() => setSwitchModalOpen(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Não é permitido alternar função silenciosamente com o turno aberto. Informe a nova função e a justificativa obrigatória para auditoria.
            </p>
            <select
              value={switchNewFuncaoId}
              onChange={(e) => setSwitchNewFuncaoId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            >
              {resolvedActiveColab.functions.map((f) => (
                <option key={f.funcao.id} value={f.funcao.id}>
                  {f.funcao.title} ({f.funcao.contractType})
                </option>
              ))}
            </select>
            <textarea
              rows={3}
              value={switchReason}
              onChange={(e) => setSwitchReason(e.target.value)}
              placeholder="Justificativa formal da correção..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSwitchModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-black text-white hover:bg-amber-700"
              >
                Confirmar Correção Auditada
              </button>
            </div>
          </form>
        </div>
      )}

      {drillDownColab && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Linha do Tempo Individual — {drillDownColab.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {drillDownColab.jobTitle} • Competência {filterMonth}
                </p>
              </div>
              <button type="button" onClick={() => setDrillDownColabId(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <div className="space-y-2">
              {pontos
                .filter((p) => p.colaboradorId === drillDownColab.id && p.date.startsWith(filterMonth))
                .map((p) => (
                  <div key={p.id} className="rounded-2xl border border-slate-200 p-3 text-xs flex justify-between items-center">
                    <div>
                      <p className="font-bold text-slate-900">
                        {p.date} • {p.funcaoTitle || p.className || 'Geral'}
                      </p>
                      <p className="text-slate-600 font-mono">
                        {p.startTime} &rarr; {p.realEndTime || 'em aberto'} ({formatMinutesHM(p.workedMinutes ?? p.durationMinutes)})
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold">
                      {p.status}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {inspectPonto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">
                Comparação Imutável do Registro ({inspectPonto.date})
              </h3>
              <button type="button" onClick={() => setInspectPonto(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <h4 className="font-black text-slate-900 mb-2">Registro Original Imutável</h4>
                <pre className="whitespace-pre-wrap font-mono text-[11px] text-slate-700">
                  {JSON.stringify(inspectPonto.originalData || 'Sem snapshot original', null, 2)}
                </pre>
              </div>
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3">
                <h4 className="font-black text-indigo-950 mb-2">Regra Capturada no Momento (ruleSnapshot)</h4>
                <pre className="whitespace-pre-wrap font-mono text-[11px] text-indigo-900">
                  {JSON.stringify(inspectPonto.ruleSnapshot || 'Sem ruleSnapshot', null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      <PontoContingencyModal
        isOpen={contingencyModal.open}
        mode={contingencyModal.mode}
        isOnline={isOnline}
        colaboradorName={activeColab?.name}
        rooms={rooms}
        classes={classes}
        defaultRoomId={contingencyModal.roomId}
        defaultReason={contingencyModal.reasonHint}
        functionOptions={resolvedActiveColab.functions.map((f) => ({
          id: f.funcao.id,
          title: f.funcao.title,
        }))}
        defaultFuncaoId={chosenFuncaoId}
        onClose={() => setContingencyModal((prev) => ({ ...prev, open: false }))}
        onConfirm={handleConfirmContingency}
      />
    </div>
  );
};
