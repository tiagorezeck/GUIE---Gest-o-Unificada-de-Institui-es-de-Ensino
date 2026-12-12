import { useState, useEffect } from 'react';
import {
  Student,
  ClassItem,
  Course,
  Teacher,
  Room,
  PreEnrollment,
  Billet,
  Transaction,
  Contract,
  AttendanceRecord,
  GradeRecord,
  LessonLog,
  StudyMaterial,
  SchoolAnnouncement,
  NotificationItem,
  SchoolInfo,
  UserProfile,
  DocumentRequest,
  NotificationLog,
  Lead,
  LeadInteraction,
  LeadStage,
  SaleParticipantSplit,
  MarketingCampaign,
  PedagogicalOccurrence,
  CourseSubject,
  CourseAssignment,
  StudentSubmission,
  ContractDocument,
  FinancialAccount,
  PlanoContaItem,
  MetaFinanceira,
  ContractTemplate,
  ContractTemplateVersion,
  SchoolRepresentative,
  SchoolCalendarEvent,
  Colaborador,
  PontoRecord,
  OcorrenciaRH,
  CargoRH,
  PontoPausa,
  PontoAdjustmentRequest,
  UserAccount,
  InviteLinkRecord,
  DefaultWitness,
  GuieSignAuditEntry,
  GuieSignContractRecord,
  GuieSignEmailLog,
  RbacConfig,
} from '../types';
import {
  INITIAL_ATTENDANCE,
  INITIAL_BILLETS,
  INITIAL_CLASSES,
  INITIAL_CONTRACTS,
  INITIAL_COURSES,
  INITIAL_GRADES,
  INITIAL_LESSON_LOGS,
  INITIAL_STUDY_MATERIALS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PROFILES,
  INITIAL_PRE_ENROLLMENTS,
  INITIAL_ROOMS,
  INITIAL_SCHOOL_INFO,
  INITIAL_STUDENTS,
  INITIAL_TEACHERS,
  INITIAL_TRANSACTIONS,
  INITIAL_DOCUMENT_REQUESTS,
  INITIAL_NOTIFICATION_LOGS,
  INITIAL_LEADS,
  INITIAL_CAMPAIGNS,
  INITIAL_OCCURRENCES,
  INITIAL_SUBJECTS,
  INITIAL_ASSIGNMENTS,
  INITIAL_SUBMISSIONS,
  INITIAL_CONTRACT_DOCS,
  INITIAL_FINANCIAL_ACCOUNTS,
  INITIAL_PLANO_CONTAS,
  INITIAL_METAS_FINANCEIRAS,
  INITIAL_CONTRACT_TEMPLATES,
  INITIAL_CONTRACT_TEMPLATE_VERSIONS,
  INITIAL_REPRESENTATIVES,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_COLABORADORES,
  INITIAL_CARGOS_RH,
  INITIAL_PONTOS,
  INITIAL_OCORRENCIAS_RH,
  INITIAL_DEFAULT_WITNESSES,
} from './mockData';
import {
  CloudResetResult,
  fetchFromGoogleDrive,
  getEffectiveDriveUrl,
  hasValidCloudUrl,
  hydrateRuntimeConfig,
  isCloudActive,
  normalizeGasUrl,
  pushToGoogleDrive,
  resetGoogleDriveDatabase,
  saveDriveConfig,
  subscribeDriveConfig,
} from './driveDatabase';
import {
  clearAllOfflineStorage,
  deleteLocalBackupSnapshot,
  flushOfflineQueue,
  getLocalBackupSnapshot,
  getOfflineStorageStatus,
  initOfflineConnectivityWatcher,
  listLocalBackupSnapshots,
  loadAllCollectionsFromIndexedDB,
  LocalBackupRecord,
  markDatabaseSyncDirty,
  PatchRecordTarget,
  readDatabaseSnapshotFromLocal,
  registerOfflineSyncBridge,
  saveCollectionToIndexedDB,
  saveLocalBackupSnapshot,
  saveMediaOfflineFirst,
  scheduleDatabaseSnapshotMirror,
  writeDatabaseSnapshotToLocal,
} from './offlineStorage';
import { buildDataReplacementMap, renderContractFromTemplate } from '../utils/contractEngine';
import { generateRandomWitnesses } from '../utils/witnessUtils';
import { formatRoomList, parseRoomList, sortClassesByWeekday, sortScheduleDays } from '../utils/classSorting';

const PREFIX = 'sistema_escolar_v2_';

const PERSISTED_COLLECTIONS = [
  'schoolInfo',
  'courses',
  'teachers',
  'rooms',
  'classes',
  'students',
  'preEnrollments',
  'billets',
  'transactions',
  'contracts',
  'attendance',
  'grades',
  'lessonLogs',
  'studyMaterials',
  'announcements',
  'notifications',
  'documentRequests',
  'notificationLogs',
  'leads',
  'campaigns',
  'occurrences',
  'subjects',
  'assignments',
  'submissions',
  'contractDocs',
  'financialAccounts',
  'planoContas',
  'metasFinanceiras',
  'contractTemplates',
  'contractTemplateVersions',
  'schoolRepresentatives',
  'defaultWitnesses',
  'guieSignAudits',
  'events',
  'colaboradores',
  'cargosRH',
  'pontos',
  'pontoAdjustments',
  'ocorrenciasRH',
  'userAccounts',
  'inviteLinks',
  'rbacConfig',
] as const;

const OBJECT_COLLECTION_KEYS = new Set<string>(['schoolInfo', 'rbacConfig']);

export interface CloudSyncState {
  bootstrapping: boolean;
  loadedFromCloud: boolean;
  syncing: boolean;
  lastSyncTimestamp: number | null;
  lastError: string | null;
  source: string | null;
  cloudRev?: number;
}

let cloudState: CloudSyncState = {
  bootstrapping: false,
  loadedFromCloud: false,
  syncing: false,
  lastSyncTimestamp: null,
  lastError: null,
  source: null,
  cloudRev: 0,
};

let isApplyingCloudSnapshot = false;
let demoSandboxActive = false;
let savedStateBeforeDemo: any = null;
let savedDirtyBeforeDemo: string[] = [];
let autoSyncTimer: ReturnType<typeof setTimeout> | null = null;
let liveSyncTimer: ReturnType<typeof setInterval> | null = null;
let liveSyncListenersAttached = false;
let bootstrapPromise: Promise<boolean> | null = null;
let lastKnownCloudRev = 0;
let lastBackgroundPullAt = 0;

const dirtyCollections = new Set<string>();
const deletedIdsByCollection = new Map<string, Set<string>>();
const liveWrittenKeys = new Set<string>();

const PENDING_KEYS_STORAGE_KEY = PREFIX + '_pending_keys_v1';
const FAST_OUTBOX_STORAGE_KEY = PREFIX + '_fast_outbox_v1';
const MAX_FAST_OUTBOX_BYTES = 180 * 1024;

function serializeDeletedIdsMap(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  deletedIdsByCollection.forEach((set, col) => {
    if (set.size > 0) out[col] = Array.from(set);
  });
  return out;
}

function restoreDeletedIdsMap(raw?: Record<string, string[]>) {
  if (!raw || typeof raw !== 'object') return;
  Object.entries(raw).forEach(([col, ids]) => {
    if (Array.isArray(ids)) {
      ids.forEach((id) => trackDeletedId(col, id));
    }
  });
}

function persistPendingSyncMetadata() {
  if (typeof localStorage === 'undefined' || demoSandboxActive) return;
  try {
    if (dirtyCollections.size === 0) {
      localStorage.removeItem(PENDING_KEYS_STORAGE_KEY);
      localStorage.removeItem(FAST_OUTBOX_STORAGE_KEY);
      return;
    }
    const keysArr = Array.from(dirtyCollections);
    localStorage.setItem(PENDING_KEYS_STORAGE_KEY, JSON.stringify(keysArr));

    // Buffer rápido e temporário em localStorage apenas para edições pendentes pequenas (zerado após envio)
    if (typeof state !== 'undefined') {
      const fastOutbox: Record<string, any> = {};
      for (const k of keysArr) {
        fastOutbox[k] = (state as any)[k];
      }
      const serialized = JSON.stringify(fastOutbox);
      if (serialized.length <= MAX_FAST_OUTBOX_BYTES) {
        localStorage.setItem(FAST_OUTBOX_STORAGE_KEY, serialized);
      } else {
        localStorage.removeItem(FAST_OUTBOX_STORAGE_KEY);
      }
    }
  } catch {
    // Caso não caiba no buffer rápido, IndexedDB e Pasta Local já garantem a persistência
    try {
      localStorage.removeItem(FAST_OUTBOX_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

function clearPendingSyncMetadata() {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(PENDING_KEYS_STORAGE_KEY);
      localStorage.removeItem(FAST_OUTBOX_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  markDatabaseSyncDirty(false);
}

function readPendingFastOutbox(): { pendingKeys: string[]; outbox: Record<string, any> } {
  let pendingKeys: string[] = [];
  let outbox: Record<string, any> = {};
  if (typeof localStorage === 'undefined') return { pendingKeys, outbox };
  try {
    const rawKeys = localStorage.getItem(PENDING_KEYS_STORAGE_KEY);
    if (rawKeys) {
      const parsed = JSON.parse(rawKeys);
      if (Array.isArray(parsed)) pendingKeys = parsed.filter((x) => typeof x === 'string');
    }
  } catch {
    // ignore
  }
  try {
    const rawOutbox = localStorage.getItem(FAST_OUTBOX_STORAGE_KEY);
    if (rawOutbox) {
      const parsed = JSON.parse(rawOutbox);
      if (parsed && typeof parsed === 'object') outbox = parsed;
    }
  } catch {
    // ignore
  }
  return { pendingKeys, outbox };
}

function trackDeletedId(collection: string, id: string) {
  if (!id) return;
  let set = deletedIdsByCollection.get(collection);
  if (!set) {
    set = new Set<string>();
    deletedIdsByCollection.set(collection, set);
  }
  set.add(id);
}

function getItemKey(item: any): string | null {
  if (!item || typeof item !== 'object') return null;
  if (typeof item.id === 'string' && item.id) return item.id;
  if (typeof item.codigo === 'string' && item.codigo) return item.codigo;
  if (typeof item.periodo === 'string' && item.periodo) return item.periodo;
  return null;
}

function extractCloudRev(res: any): number {
  const fromRoot = Number(res?.rev || 0);
  const fromMeta = Number(res?.data?._meta?.rev || 0);
  const best = Math.max(Number.isFinite(fromRoot) ? fromRoot : 0, Number.isFinite(fromMeta) ? fromMeta : 0);
  return best;
}

async function computeSha256Hex(payload: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback hash only if Web Crypto is unavailable
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function getDefaultRbacConfig(): RbacConfig {
  return {
    permissions: {},
    enabledModules: {},
  };
}

function isProfessorLike(colab: Partial<Colaborador>): boolean {
  if (colab.role === 'professor' || colab.role === 'instrutor') return true;
  if (
    Array.isArray(colab.secondaryRoles) &&
    colab.secondaryRoles.some((r) => r === 'professor' || r === 'instrutor')
  ) {
    return true;
  }
  if (
    Array.isArray(colab.funcoes) &&
    colab.funcoes.some(
      (f) =>
        f.role === 'professor' ||
        f.role === 'instrutor' ||
        (f.role === 'freelancer' && f.department === 'Pedagógico') ||
        (f.title && /prof|docent|instrut|tutor|palestr/i.test(f.title))
    )
  ) {
    return true;
  }
  if (colab.role === 'freelancer' && colab.department === 'Pedagógico') return true;
  if (colab.jobTitle && /prof|docent|instrut|tutor|palestr/i.test(colab.jobTitle)) return true;
  return false;
}

function getStored<T>(key: string, fallback: T): T {
  try {
    if (key === 'currentUser') {
      const item = localStorage.getItem(PREFIX + key);
      return item ? JSON.parse(item) : fallback;
    }
    const { outbox } = readPendingFastOutbox();
    if (outbox[key] !== undefined) {
      return outbox[key] as T;
    }
    // Migração única de chaves legadas que possam existir em localStorage (serão limpas logo em seguida)
    const legacy = localStorage.getItem(PREFIX + key);
    return legacy ? JSON.parse(legacy) : fallback;
  } catch {
    return fallback;
  }
}

function setStored<T>(key: string, value: T, skipAutoSync = false): void {
  if (demoSandboxActive) return;
  liveWrittenKeys.add(key);

  if (key === 'currentUser') {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // ignore
    }
    return;
  }

  // Não mantém coleções pesadas no localStorage (evita cota de 5MB); grava no Cofre/Pasta Local + IndexedDB
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // ignore
  }
  void saveCollectionToIndexedDB(key, value);

  if (!skipAutoSync && !isApplyingCloudSnapshot) {
    dirtyCollections.add(key);
    persistPendingSyncMetadata();
    markDatabaseSyncDirty(true);
    scheduleCloudAutoSync();
  }

  // Sempre espelha database_root.json localmente na Pasta PC / OPFS
  scheduleDatabaseSnapshotMirror(buildSnapshotFromState(), {
    dirtyCollections: Array.from(dirtyCollections),
    deletedIds: serializeDeletedIdsMap(),
  });
}

function buildSnapshotFromState(): Record<string, any> {
  const snapshot: Record<string, any> = {};
  if (typeof state === 'undefined') return snapshot;
  for (const key of PERSISTED_COLLECTIONS) {
    snapshot[key] = (state as any)[key];
  }
  return snapshot;
}

function scheduleCloudAutoSync() {
  if (demoSandboxActive) return;
  if (!isCloudActive()) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    markDatabaseSyncDirty(true);
    return;
  }
  if (autoSyncTimer) clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(() => {
    autoSyncTimer = null;
    SchoolStore.pushToCloud({ silent: true }).catch(() => {
      markDatabaseSyncDirty(true);
    });
  }, 1000);
}

function migrateContractTemplatesIfNeeded(
  templates: ContractTemplate[],
  versions: ContractTemplateVersion[]
): { templates: ContractTemplate[]; versions: ContractTemplateVersion[]; changed: boolean } {
  const officialDefault = INITIAL_CONTRACT_TEMPLATES[0];
  const officialVersion = INITIAL_CONTRACT_TEMPLATE_VERSIONS[0];
  const list = Array.isArray(templates) ? [...templates] : [];
  const verList = Array.isArray(versions) ? [...versions] : [];

  const padraoIdx = list.findIndex((t) => t.id === 'tmpl-padrao');
  if (padraoIdx >= 0) {
    const existing = list[padraoIdx];
    const isUntouchedLegacyV1 =
      (existing.version || 1) === 1 &&
      Array.isArray(existing.clauses) &&
      existing.clauses.length === 6 &&
      existing.clauses[0]?.id === 'cls-1' &&
      existing.clauses[0]?.title === 'CLÁUSULA PRIMEIRA - DO OBJETO CONTRATUAL';

    if (isUntouchedLegacyV1) {
      list[padraoIdx] = officialDefault;
      if (!verList.some((v) => v.id === officialVersion.id)) {
        verList.unshift(officialVersion);
      }
      return { templates: list, versions: verList, changed: true };
    }

    const hasOfficialAlready = list.some(
      (t) =>
        t.id === 'tmpl-oficial-ficha' ||
        (t.clauses?.length === 12 && t.clauses[0]?.title === 'DO OBJETO' && t.clauses[11]?.title === 'DO FORO')
    );
    if (!hasOfficialAlready) {
      list.push({
        ...officialDefault,
        id: 'tmpl-oficial-ficha',
        isDefault: false,
      });
      return { templates: list, versions: verList, changed: true };
    }
  } else if (list.length === 0) {
    return { templates: INITIAL_CONTRACT_TEMPLATES, versions: INITIAL_CONTRACT_TEMPLATE_VERSIONS, changed: true };
  }

  return { templates: list, versions: verList, changed: false };
}

function buildContractHtmlFromDeps(
  c: Contract,
  deps: {
    templates: ContractTemplate[];
    students: Student[];
    classes: ClassItem[];
    courses: Course[];
    schoolInfo: SchoolInfo;
    schoolRepresentatives: SchoolRepresentative[];
    resolvedLogoUrl?: string;
  }
): string {
  const officialTemplate =
    (c.templateId && deps.templates.find((t) => t.id === c.templateId)) ||
    deps.templates.find((t) => t.id === 'tmpl-padrao') ||
    deps.templates.find((t) => t.isDefault) ||
    deps.templates[0] ||
    INITIAL_CONTRACT_TEMPLATES[0];

  if (!officialTemplate) return c.renderedText || '';

  const defaultRep =
    deps.schoolRepresentatives.find((r) => r.name === c.schoolRepresentativeName) ||
    deps.schoolRepresentatives.find((r) => r.isDefault) ||
    deps.schoolRepresentatives[0];

  const student =
    deps.students.find((s) => s.id === c.studentId) ||
    ({
      id: c.studentId,
      name: c.studentName,
      cpf: c.studentCpf,
      email: '',
      phone: '',
      courseName: c.courseName,
      className: c.className,
      enrollmentDate: c.startDate,
      monthlyFee: c.installmentValue,
      dueDay: c.dueDay || 10,
      status: 'Ativo',
      academicHistory: [],
    } as unknown as Student);

  const cls = deps.classes.find((cl) => cl.name === c.className || cl.id === student.classId);
  const course = deps.courses.find((cr) => cr.name === c.courseName || cr.id === cls?.courseId);
  const dataMap = {
    schoolInfo: deps.schoolInfo,
    student,
    classItem: cls,
    course,
    contractNumber: c.contractNumber,
    totalAmount: c.totalAmount,
    enrollmentFee: c.enrollmentFee ?? 0,
    installments: c.installments,
    installmentValue: c.installmentValue,
    dueDay: c.dueDay || student.dueDay || 10,
    startDate: c.startDate,
    endDate: c.endDate,
    sellerName: c.sellerName || '',
    representative: defaultRep,
    studentProfession: c.studentProfession || student.profession || 'Estudante',
    paymentMethod: c.paymentMethod || 'PIX / Boleto',
    entryPaymentDate: c.entryPaymentDate || c.startDate,
    administrativeFee: c.administrativeFee ?? 0,
    punctualityDiscountPercent: c.punctualityDiscountPercent ?? 10,
    workbooksCount: c.workbooksCount ?? 4,
    materialPaymentMethod: c.materialPaymentMethod || 'Isento',
    materialInstallments: c.materialInstallments ?? 0,
    customClassName: c.className,
    customScheduleTime: c.classScheduleOverride,
    customNotes: c.notes,
    resolvedLogoUrl: deps.resolvedLogoUrl,
  };
  const repMap = buildDataReplacementMap(dataMap);
  return renderContractFromTemplate(officialTemplate, repMap, dataMap);
}

/**
 * Strips bulky auto-generated HTML (`renderedText`) from unlocked, standard contracts so
 * large contract lists stay a few KBs in localStorage/JSON/Sheets and render on-demand in modals/PDFs.
 */
function compactContractsForStorage(contracts: Contract[]): { contracts: Contract[]; changed: boolean } {
  if (!Array.isArray(contracts) || contracts.length === 0) {
    return { contracts: contracts || [], changed: false };
  }
  let changed = false;
  const compacted = contracts.map((c) => {
    if (!c) return c;
    const isFrozen = Boolean(c.isLockedSigned || c.status === 'Assinado' || c.hasCustomClauses);
    if (!isFrozen && c.renderedText && c.renderedText.includes('data-ficha-matricula="true"')) {
      changed = true;
      const { renderedText: _discarded, ...rest } = c;
      return rest as Contract;
    }
    return c;
  });
  return { contracts: compacted, changed };
}

export function resolveContractRenderedText(
  contract: Contract | null | undefined,
  options?: { resolvedLogoUrl?: string }
): string {
  if (!contract) return '';
  const raw = contract.renderedText || '';
  const isLocked = Boolean(contract.isLockedSigned || contract.status === 'Assinado');
  const effectiveLogoUrl =
    options?.resolvedLogoUrl ||
    (state.schoolInfo?.logoUrl && !state.schoolInfo.logoUrl.startsWith('offline-media://')
      ? state.schoolInfo.logoUrl
      : '');

  if (
    raw &&
    (isLocked ||
      contract.hasCustomClauses ||
      (raw.includes('data-ficha-matricula="true"') && raw.includes('data-contract-header="v2"')))
  ) {
    if (!isLocked && effectiveLogoUrl && !raw.includes('data-school-logo="true"') && raw.includes('data-contract-header="v2"')) {
      return raw.replace(
        /<div class="w-16 h-16 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 flex items-center justify-center font-black text-lg tracking-tight">[^<]*<\/div>/,
        `<div class="w-20 h-20 rounded-xl border border-slate-200 bg-white p-1.5 flex items-center justify-center shadow-2xs"><img data-school-logo="true" src="${effectiveLogoUrl}" alt="Logo da Instituição" class="max-h-full max-w-full object-contain" /></div>`
      );
    }
    return raw;
  }

  return buildContractHtmlFromDeps(contract, {
    templates: state.contractTemplates || INITIAL_CONTRACT_TEMPLATES,
    students: state.students || [],
    classes: state.classes || [],
    courses: state.courses || [],
    schoolInfo: state.schoolInfo || EMPTY_SCHOOL_INFO,
    schoolRepresentatives: state.schoolRepresentatives || [],
    resolvedLogoUrl: effectiveLogoUrl,
  });
}

export const EMPTY_SCHOOL_INFO: SchoolInfo = {
  name: 'Minha Escola',
  cnpj: '',
  razaoSocial: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  state: '',
  directorName: '',
  pedagogicalCoordinator: '',
  logoUrl: '',
};

export function formatSequentialNumber(
  prefix: string | undefined,
  num: number,
  padding: number | undefined = 4
): string {
  const safeNum = Math.max(1, Math.floor(Number(num) || 1));
  const safePad = Math.max(1, Math.min(10, Math.floor(Number(padding ?? 4) || 4)));
  return `${prefix || ''}${String(safeNum).padStart(safePad, '0')}`;
}

export function detectSequenceFromExisting(
  values: Array<string | undefined>
): { prefix: string; nextNumber: number; padding: number } {
  let bestNum = 0;
  let bestPrefix = '';
  let bestPadding = 4;

  for (const raw of values) {
    const val = (raw || '').trim();
    if (!val) continue;
    const match = val.match(/^(.*?)(\d+)$/);
    if (!match) continue;
    const num = Number(match[2]);
    if (Number.isFinite(num) && num >= bestNum) {
      bestNum = num;
      bestPrefix = match[1];
      bestPadding = Math.max(1, match[2].length);
    }
  }

  return {
    prefix: bestPrefix,
    nextNumber: bestNum + 1,
    padding: bestPadding,
  };
}

export function previewNextEnrollmentNumber(
  schoolInfo?: Partial<SchoolInfo>,
  students?: Student[]
): string {
  if (schoolInfo?.enrollmentSeqNext && schoolInfo.enrollmentSeqNext > 0) {
    return formatSequentialNumber(
      schoolInfo.enrollmentSeqPrefix,
      schoolInfo.enrollmentSeqNext,
      schoolInfo.enrollmentSeqPadding ?? 4
    );
  }
  const detected = detectSequenceFromExisting((students || []).map((s) => s.enrollmentNumber));
  return formatSequentialNumber(
    schoolInfo?.enrollmentSeqPrefix !== undefined ? schoolInfo.enrollmentSeqPrefix : detected.prefix,
    detected.nextNumber,
    schoolInfo?.enrollmentSeqPadding ?? detected.padding
  );
}

export function previewNextContractNumber(
  schoolInfo?: Partial<SchoolInfo>,
  contracts?: Contract[]
): string {
  if (schoolInfo?.contractSeqNext && schoolInfo.contractSeqNext > 0) {
    return formatSequentialNumber(
      schoolInfo.contractSeqPrefix,
      schoolInfo.contractSeqNext,
      schoolInfo.contractSeqPadding ?? 4
    );
  }
  const year = new Date().getFullYear();
  const detected = detectSequenceFromExisting((contracts || []).map((c) => c.contractNumber));
  if (detected.nextNumber > 1 && detected.prefix) {
    return formatSequentialNumber(detected.prefix, detected.nextNumber, detected.padding);
  }
  return `CTR-${year}-${String((contracts?.length || 0) + 1).padStart(4, '0')}`;
}

const NEUTRAL_ADMIN_PROFILE: UserProfile = {
  id: 'usr-default-admin',
  name: 'Administrador',
  email: '',
  role: 'master',
  avatar: '/icon.svg',
};

export const DEFAULT_BASIC_CARGOS_RH: CargoRH[] = [
  {
    id: 'cargo-basic-socio',
    title: 'Sócio',
    department: 'Direção',
    contractModels: ['PJ'],
    suggestedSalaryOrRate: 0,
    rateType: 'mensal',
    defaultRole: 'socio',
    pontoExemptByDefault: true,
    description:
      'Proprietário / sócio da escola. Acesso total (como Diretor, exceto Motor BD), dispensado de bater ponto e pode acumular funções (ex: Diretor, Professor).',
    active: true,
  },
  {
    id: 'cargo-basic-diretor',
    title: 'Diretor',
    department: 'Direção',
    contractModels: ['PJ', 'CLT'],
    suggestedSalaryOrRate: 0,
    rateType: 'mensal',
    defaultRole: 'diretor',
    description:
      'Gestão completa da escola com acesso a todas as áreas, exceto o motor de banco de dados (exclusivo do Admin). Registro de ponto opcional.',
    active: true,
  },
  {
    id: 'cargo-basic-secretaria',
    title: 'Secretaria',
    department: 'Secretaria',
    contractModels: ['CLT', 'Estágio'],
    suggestedSalaryOrRate: 0,
    rateType: 'mensal',
    description: 'Atendimento, matrículas, turmas, emissão de declarações, contratos e suporte escolar.',
    active: true,
  },
  {
    id: 'cargo-basic-comercial',
    title: 'Comercial',
    department: 'Comercial',
    contractModels: ['CLT', 'PJ'],
    suggestedSalaryOrRate: 0,
    rateType: 'mensal',
    description: 'Atendimento de leads, CRM, agendamentos, visitas e fechamento de matrículas.',
    active: true,
  },
  {
    id: 'cargo-basic-marketing',
    title: 'Marketing',
    department: 'Marketing',
    contractModels: ['PJ', 'CLT', 'Freelancer'],
    suggestedSalaryOrRate: 0,
    rateType: 'mensal',
    description: 'Campanhas, redes sociais, tráfego pago, captação de alunos e eventos escolares.',
    active: true,
  },
  {
    id: 'cargo-basic-limpeza',
    title: 'Limpeza',
    department: 'Operacional & Manutenção',
    contractModels: ['CLT', 'Freelancer'],
    suggestedSalaryOrRate: 0,
    rateType: 'mensal',
    description: 'Higienização, organização das salas, áreas comuns e serviços gerais da escola.',
    active: true,
  },
  {
    id: 'cargo-basic-professor',
    title: 'Professor',
    department: 'Pedagógico',
    contractModels: ['Horista', 'CLT', 'PJ', 'Freelancer'],
    suggestedSalaryOrRate: 0,
    rateType: 'hora',
    description: 'Planejamento e ministração de aulas, diário de classe, notas, chamadas e acompanhamento.',
    active: true,
  },
  {
    id: 'cargo-basic-instrutor',
    title: 'Instrutor',
    department: 'Pedagógico',
    contractModels: ['Horista', 'CLT', 'PJ', 'Freelancer'],
    suggestedSalaryOrRate: 0,
    rateType: 'hora',
    description: 'Instrução prática, oficinas, monitoria, laboratórios e apoio pedagógico às turmas.',
    active: true,
  },
  {
    id: 'cargo-basic-freelancer',
    title: 'Freelancer',
    department: 'Geral',
    contractModels: ['Freelancer', 'Horista'],
    suggestedSalaryOrRate: 0,
    rateType: 'diaria',
    description: 'Profissional autônomo contratado sob demanda para substituições, reforço, projetos ou eventos.',
    active: true,
  },
];

function cloneBasicCargosRH(): CargoRH[] {
  return DEFAULT_BASIC_CARGOS_RH.map((c) => ({
    ...c,
    contractModels: [...c.contractModels],
  }));
}

const RESET_AT_STORAGE_KEY = PREFIX + '_last_reset_at';
const LAST_CONNECTED_DB_URL_KEY = PREFIX + '_last_connected_db_url_v1';

function getStoredLastResetAt(): string {
  try {
    return localStorage.getItem(RESET_AT_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function setStoredLastResetAt(iso: string) {
  try {
    if (iso) localStorage.setItem(RESET_AT_STORAGE_KEY, iso);
    else localStorage.removeItem(RESET_AT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function getLastConnectedDbUrl(): string {
  try {
    return normalizeGasUrl(localStorage.getItem(LAST_CONNECTED_DB_URL_KEY) || '');
  } catch {
    return '';
  }
}

function setLastConnectedDbUrl(url: string) {
  try {
    const clean = normalizeGasUrl(url);
    if (clean) localStorage.setItem(LAST_CONNECTED_DB_URL_KEY, clean);
    else localStorage.removeItem(LAST_CONNECTED_DB_URL_KEY);
  } catch {
    // ignore
  }
}

function hasMeaningfulCloudData(rawData: any): boolean {
  if (!rawData || typeof rawData !== 'object') return false;
  for (const key of PERSISTED_COLLECTIONS) {
    const candidate = rawData[key] !== undefined ? rawData[key] : rawData[PREFIX + key];
    if (Array.isArray(candidate) && candidate.length > 0) return true;
    if (key === 'schoolInfo' && candidate && typeof candidate === 'object') {
      const name = String(candidate.name || '').trim();
      const cnpj = String(candidate.cnpj || '').trim();
      if ((name && name !== 'Minha Escola') || Boolean(cnpj)) return true;
    }
  }
  return false;
}

function buildEmptyDatabaseState(options?: {
  keepSchoolInfo?: SchoolInfo;
  keepUsers?: UserAccount[];
  keepInvites?: InviteLinkRecord[];
  keepCurrentUser?: UserProfile;
}) {
  const defaultTemplate = INITIAL_CONTRACT_TEMPLATES[0] ? [INITIAL_CONTRACT_TEMPLATES[0]] : [];
  const defaultVersion = INITIAL_CONTRACT_TEMPLATE_VERSIONS[0]
    ? [INITIAL_CONTRACT_TEMPLATE_VERSIONS[0]]
    : [];
  return {
    schoolInfo: options?.keepSchoolInfo ? { ...options.keepSchoolInfo } : { ...EMPTY_SCHOOL_INFO },
    courses: [] as Course[],
    teachers: [] as Teacher[],
    rooms: [] as Room[],
    classes: [] as ClassItem[],
    students: [] as Student[],
    preEnrollments: [] as PreEnrollment[],
    billets: [] as Billet[],
    transactions: [] as Transaction[],
    contracts: [] as Contract[],
    attendance: [] as AttendanceRecord[],
    grades: [] as GradeRecord[],
    lessonLogs: [] as LessonLog[],
    studyMaterials: [] as StudyMaterial[],
    announcements: [] as SchoolAnnouncement[],
    notifications: [] as NotificationItem[],
    documentRequests: [] as DocumentRequest[],
    notificationLogs: [] as NotificationLog[],
    leads: [] as Lead[],
    campaigns: [] as MarketingCampaign[],
    occurrences: [] as PedagogicalOccurrence[],
    subjects: [] as CourseSubject[],
    assignments: [] as CourseAssignment[],
    submissions: [] as StudentSubmission[],
    contractDocs: [] as ContractDocument[],
    currentUser: options?.keepCurrentUser || NEUTRAL_ADMIN_PROFILE,
    financialAccounts: [] as FinancialAccount[],
    planoContas: [] as PlanoContaItem[],
    metasFinanceiras: [] as MetaFinanceira[],
    contractTemplates: defaultTemplate,
    contractTemplateVersions: defaultVersion,
    schoolRepresentatives: [] as SchoolRepresentative[],
    defaultWitnesses: [] as DefaultWitness[],
    guieSignAudits: [] as GuieSignAuditEntry[],
    events: [] as SchoolCalendarEvent[],
    colaboradores: [] as Colaborador[],
    cargosRH: cloneBasicCargosRH(),
    pontos: [] as PontoRecord[],
    pontoAdjustments: [] as PontoAdjustmentRequest[],
    ocorrenciasRH: [] as OcorrenciaRH[],
    userAccounts: options?.keepUsers ? [...options.keepUsers] : ([] as UserAccount[]),
    inviteLinks: options?.keepInvites ? [...options.keepInvites] : ([] as InviteLinkRecord[]),
    rbacConfig: getDefaultRbacConfig(),
  };
}

const initialTemplatesMigration = migrateContractTemplatesIfNeeded(
  getStored<import('../types').ContractTemplate[]>(
    'contractTemplates',
    INITIAL_CONTRACT_TEMPLATES[0] ? [INITIAL_CONTRACT_TEMPLATES[0]] : []
  ),
  getStored<import('../types').ContractTemplateVersion[]>(
    'contractTemplateVersions',
    INITIAL_CONTRACT_TEMPLATE_VERSIONS[0] ? [INITIAL_CONTRACT_TEMPLATE_VERSIONS[0]] : []
  )
);

const initialSchoolInfo = getStored<SchoolInfo>('schoolInfo', EMPTY_SCHOOL_INFO);
const initialCourses = getStored<Course[]>('courses', []);
const initialClasses = getStored<ClassItem[]>('classes', []);
const initialStudents = getStored<Student[]>('students', []);
const initialReps = getStored<import('../types').SchoolRepresentative[]>('schoolRepresentatives', []);
const initialWitnesses = getStored<DefaultWitness[]>('defaultWitnesses', []);
const initialContractsCompaction = compactContractsForStorage(getStored<Contract[]>('contracts', []));

let state = {
  schoolInfo: initialSchoolInfo,
  courses: initialCourses,
  teachers: getStored<Teacher[]>('teachers', []),
  rooms: getStored<Room[]>('rooms', []),
  classes: initialClasses,
  students: initialStudents,
  preEnrollments: getStored<PreEnrollment[]>('preEnrollments', []),
  billets: getStored<Billet[]>('billets', []),
  transactions: getStored<Transaction[]>('transactions', []),
  contracts: initialContractsCompaction.contracts,
  attendance: getStored<AttendanceRecord[]>('attendance', []),
  grades: getStored<GradeRecord[]>('grades', []),
  lessonLogs: getStored<LessonLog[]>('lessonLogs', []),
  studyMaterials: getStored<StudyMaterial[]>('studyMaterials', []),
  announcements: getStored<SchoolAnnouncement[]>('announcements', []),
  notifications: getStored<NotificationItem[]>('notifications', []),
  documentRequests: getStored<DocumentRequest[]>('documentRequests', []),
  notificationLogs: getStored<NotificationLog[]>('notificationLogs', []),
  leads: getStored<Lead[]>('leads', []),
  campaigns: getStored<MarketingCampaign[]>('campaigns', []),
  occurrences: getStored<PedagogicalOccurrence[]>('occurrences', []),
  subjects: getStored<CourseSubject[]>('subjects', []),
  assignments: getStored<CourseAssignment[]>('assignments', []),
  submissions: getStored<StudentSubmission[]>('submissions', []),
  contractDocs: getStored<ContractDocument[]>('contractDocs', []),
  currentUser: getStored<UserProfile>('currentUser', NEUTRAL_ADMIN_PROFILE),
  financialAccounts: getStored<FinancialAccount[]>('financialAccounts', []),
  planoContas: getStored<PlanoContaItem[]>('planoContas', []),
  metasFinanceiras: getStored<MetaFinanceira[]>('metasFinanceiras', []),
  contractTemplates: initialTemplatesMigration.templates,
  contractTemplateVersions: initialTemplatesMigration.versions,
  schoolRepresentatives: initialReps,
  defaultWitnesses: initialWitnesses,
  guieSignAudits: getStored<GuieSignAuditEntry[]>('guieSignAudits', []),
  events: getStored<SchoolCalendarEvent[]>('events', []),
  colaboradores: getStored<Colaborador[]>('colaboradores', []),
  cargosRH: getStored<CargoRH[]>('cargosRH', cloneBasicCargosRH()),
  pontos: getStored<PontoRecord[]>('pontos', []),
  pontoAdjustments: getStored<PontoAdjustmentRequest[]>('pontoAdjustments', []),
  ocorrenciasRH: getStored<OcorrenciaRH[]>('ocorrenciasRH', []),
  userAccounts: getStored<UserAccount[]>('userAccounts', []),
  inviteLinks: getStored<InviteLinkRecord[]>('inviteLinks', []),
  rbacConfig: getDefaultRbacConfig(),
};
state.rbacConfig = getStored<RbacConfig>('rbacConfig', getDefaultRbacConfig());

// One-time migration: ensure the basic "Sócio" role exists once for existing workspaces (still editable/deletable)
try {
  const socioMigKey = `${PREFIX}_migrated_cargo_socio_v1`;
  if (!localStorage.getItem(socioMigKey)) {
    const hasSocio = (state.cargosRH || []).some(
      (c) =>
        c.id === 'cargo-basic-socio' ||
        c.defaultRole === 'socio' ||
        (c.title || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === 'socio'
    );
    if (!hasSocio) {
      const socioCargo = DEFAULT_BASIC_CARGOS_RH.find((c) => c.id === 'cargo-basic-socio');
      if (socioCargo) {
        state.cargosRH = [{ ...socioCargo, contractModels: [...socioCargo.contractModels] }, ...(state.cargosRH || [])];
        setStored('cargosRH', state.cargosRH);
      }
    }
    localStorage.setItem(socioMigKey, '1');
  }
} catch {
  // ignore storage errors
}

function reconcileOverdueBilletsInMemory(billets: Billet[]): { billets: Billet[]; changed: boolean } {
  if (!Array.isArray(billets) || billets.length === 0) return { billets: billets || [], changed: false };
  const todayStr = new Date().toISOString().split('T')[0];
  let changed = false;
  const updated = billets.map((b) => {
    if (b && b.status === 'Aberto' && b.dueDate && b.dueDate < todayStr) {
      changed = true;
      return { ...b, status: 'Vencido' as const };
    }
    return b;
  });
  return { billets: updated, changed };
}

function syncTeachersFromColaboradoresInMemory(
  colaboradores: Colaborador[],
  teachers: Teacher[]
): { colaboradores: Colaborador[]; teachers: Teacher[]; changed: boolean } {
  const nextTeachers = [...(teachers || [])];
  let changed = false;
  const nextColabs = (colaboradores || []).map((c) => {
    if (!isProfessorLike(c) || c.status === 'Desligado') return c;
    const match =
      (c.teacherId && nextTeachers.find((t) => t.id === c.teacherId)) ||
      nextTeachers.find(
        (t) =>
          (c.email && t.email && t.email.toLowerCase() === c.email.toLowerCase()) ||
          t.name.trim().toLowerCase() === c.name.trim().toLowerCase()
      );
    if (match) {
      if (c.teacherId !== match.id) {
        changed = true;
        return { ...c, teacherId: match.id };
      }
      return c;
    }
    const created: Teacher = {
      id: `teacher-sync-${c.id}`,
      name: c.name,
      email: c.email || '',
      phone: c.phone || '',
      specialty: c.jobTitle || 'Docente',
    };
    nextTeachers.push(created);
    changed = true;
    return { ...c, teacherId: created.id };
  });
  return { colaboradores: nextColabs, teachers: nextTeachers, changed };
}

const initialOverdueCheck = reconcileOverdueBilletsInMemory(state.billets);
if (initialOverdueCheck.changed) {
  state.billets = initialOverdueCheck.billets;
  setStored('billets', state.billets, true);
}
const initialTeacherSync = syncTeachersFromColaboradoresInMemory(state.colaboradores, state.teachers);
if (initialTeacherSync.changed) {
  state.colaboradores = initialTeacherSync.colaboradores;
  state.teachers = initialTeacherSync.teachers;
  setStored('colaboradores', state.colaboradores, true);
  setStored('teachers', state.teachers, true);
}

if (initialTemplatesMigration.changed) {
  setStored('contractTemplates', state.contractTemplates, true);
  setStored('contractTemplateVersions', state.contractTemplateVersions, true);
}
if (initialContractsCompaction.changed) {
  setStored('contracts', state.contracts, true);
}

// Limpa chaves legadas de coleções no localStorage, migrando-as antes para o IndexedDB + Pasta Local
if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
  try {
    let migratedLegacy = false;
    for (const key of PERSISTED_COLLECTIONS) {
      const storageKey = PREFIX + key;
      if (localStorage.getItem(storageKey) !== null) {
        void saveCollectionToIndexedDB(key, (state as any)[key]);
        localStorage.removeItem(storageKey);
        migratedLegacy = true;
      }
    }
    if (migratedLegacy) {
      scheduleDatabaseSnapshotMirror(buildSnapshotFromState(), {
        dirtyCollections: Array.from(dirtyCollections),
        deletedIds: serializeDeletedIdsMap(),
      });
    }
  } catch {
    // ignore cleanup errors
  }
}

type Listener = () => void;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((listener) => listener());
}

export const SchoolStore = {
  get state() {
    return state;
  },

  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  buildRichDemoCollections() {
    const clone = <T,>(val: T): T => JSON.parse(JSON.stringify(val));
    const colaboradores = clone(INITIAL_COLABORADORES);
    if (colaboradores[0]) {
      colaboradores[0] = {
        ...colaboradores[0],
        role: 'socio',
        secondaryRoles: ['diretor'],
        pontoEnabled: false,
        jobTitle: 'Sócio(a) • Diretor(a) Geral',
        funcoes: [
          {
            id: 'fn-demo-socio-1',
            role: 'socio',
            title: 'Sócio(a) Proprietário',
            department: 'Direção',
            contractType: 'PJ',
            remunerationType: 'pro_labore',
            amount: 6500,
            notes: 'Retirada mensal de pró-labore (dispensado de ponto).',
          },
          {
            id: 'fn-demo-diretor-1',
            role: 'diretor',
            title: 'Diretor(a) Geral',
            department: 'Direção',
            contractType: 'PJ',
            remunerationType: 'mensal',
            amount: 6000,
            notes: 'Gestão executiva e pedagógica.',
          },
        ],
      };
    }
    if (colaboradores[1]) {
      colaboradores[1] = {
        ...colaboradores[1],
        secondaryRoles: ['coordenador'],
        pontoEnabled: true,
        jobTitle: 'Professor(a) de Inglês • Coordenador(a)',
        funcoes: [
          {
            id: 'fn-demo-prof-2',
            role: 'professor',
            title: 'Professor(a) de Inglês',
            department: 'Pedagógico',
            contractType: 'Horista',
            remunerationType: 'hora',
            amount: 55,
            expectedUnits: 40,
            notes: 'Hora-aula turmas noturnas e sábados.',
          },
          {
            id: 'fn-demo-coord-2',
            role: 'coordenador',
            title: 'Coordenador(a) Adjunto',
            department: 'Pedagógico',
            contractType: 'PJ',
            remunerationType: 'mensal',
            amount: 1200,
            notes: 'Gratificação fixa de coordenação.',
          },
        ],
      };
    }

    const pontos = clone(INITIAL_PONTOS);
    if (pontos[0]) {
      pontos[0] = {
        ...pontos[0],
        funcaoId: 'fn-demo-prof-2',
        funcaoTitle: 'Professor(a) de Inglês',
      };
    }

    const demoPontoAdjustments: PontoAdjustmentRequest[] = [
      {
        id: 'adj-demo-1',
        pontoId: pontos[0]?.id || 'ponto-1',
        colaboradorId: colaboradores[1]?.id || 'colab-2',
        colaboradorNome: colaboradores[1]?.name || 'Prof. Carlos Alberto Silva',
        userId: 'demo-acc-professor',
        date: '2026-10-26',
        requestType: 'correcao',
        requestedStartTime: '19:00',
        requestedEndTime: '20:40',
        reason: 'Exemplo de solicitação de ajuste de horário (aula externa).',
        locationNote: 'GPS (-23.56140, -46.65580) • 12m da escola',
        latitude: -23.5614,
        longitude: -46.6558,
        distanceMeters: 12,
        status: 'Aprovado',
        createdAt: '2026-10-26T21:00:00.000Z',
        reviewedBy: 'Roberto Fernandes',
        reviewedAt: '2026-10-27T09:15:00.000Z',
        reviewNotes: 'Registro validado conforme diário de classe.',
      },
    ];

    const demoGuieSignAudits: GuieSignAuditEntry[] = [
      {
        id: 'gs-demo-1',
        operationId: 'op-demo-0001',
        contractId: INITIAL_CONTRACTS[0]?.id || 'ctr-1',
        contractNumber: INITIAL_CONTRACTS[0]?.contractNumber || 'CTR-2026-001',
        documentVersion: 1,
        signerName: INITIAL_STUDENTS[0]?.name || 'Aluno Exemplo',
        signerCpf: INITIAL_STUDENTS[0]?.cpf || '000.000.000-00',
        method: 'qrcode',
        status: 'concluido',
        stepReached: 'finalizado',
        consentAt: '2026-10-10T14:00:00.000Z',
        otpValidatedAt: '2026-10-10T14:01:00.000Z',
        signatureCapturedAt: '2026-10-10T14:02:00.000Z',
        signerIp: '192.0.2.10',
        signerDevice: 'Exemplo Mobile Browser',
        finalPdfHash: 'demo-sha256-hash-exemplo-0001',
        verificationCode: 'DEMO-GS-2026',
        certificateNumber: 'CERT-DEMO-0001',
        createdAt: '2026-10-10T14:00:00.000Z',
        updatedAt: '2026-10-10T14:02:00.000Z',
      },
    ];

    const demoData = {
      schoolInfo: clone(INITIAL_SCHOOL_INFO),
      courses: clone(INITIAL_COURSES),
      teachers: clone(INITIAL_TEACHERS),
      rooms: clone(INITIAL_ROOMS),
      classes: clone(INITIAL_CLASSES),
      students: clone(INITIAL_STUDENTS),
      preEnrollments: clone(INITIAL_PRE_ENROLLMENTS),
      billets: clone(INITIAL_BILLETS),
      transactions: clone(INITIAL_TRANSACTIONS),
      contracts: clone(INITIAL_CONTRACTS),
      attendance: clone(INITIAL_ATTENDANCE),
      grades: clone(INITIAL_GRADES),
      lessonLogs: clone(INITIAL_LESSON_LOGS),
      studyMaterials: clone(INITIAL_STUDY_MATERIALS),
      announcements: clone(INITIAL_ANNOUNCEMENTS),
      notifications: clone(INITIAL_NOTIFICATIONS),
      documentRequests: clone(INITIAL_DOCUMENT_REQUESTS),
      notificationLogs: clone(INITIAL_NOTIFICATION_LOGS),
      leads: clone(INITIAL_LEADS),
      campaigns: clone(INITIAL_CAMPAIGNS),
      occurrences: clone(INITIAL_OCCURRENCES),
      subjects: clone(INITIAL_SUBJECTS),
      assignments: clone(INITIAL_ASSIGNMENTS),
      submissions: clone(INITIAL_SUBMISSIONS),
      contractDocs: clone(INITIAL_CONTRACT_DOCS),
      financialAccounts: clone(INITIAL_FINANCIAL_ACCOUNTS),
      planoContas: clone(INITIAL_PLANO_CONTAS),
      metasFinanceiras: clone(INITIAL_METAS_FINANCEIRAS),
      contractTemplates: clone(INITIAL_CONTRACT_TEMPLATES),
      contractTemplateVersions: clone(INITIAL_CONTRACT_TEMPLATE_VERSIONS),
      schoolRepresentatives: clone(INITIAL_REPRESENTATIVES),
      defaultWitnesses: clone(INITIAL_DEFAULT_WITNESSES),
      guieSignAudits: demoGuieSignAudits,
      events: clone(INITIAL_CALENDAR_EVENTS),
      colaboradores,
      cargosRH: clone(INITIAL_CARGOS_RH),
      pontos,
      pontoAdjustments: demoPontoAdjustments,
      ocorrenciasRH: clone(INITIAL_OCORRENCIAS_RH),
      rbacConfig: getDefaultRbacConfig(),
    };

    return demoData;
  },

  getDemoSnapshotForExport(): Record<string, any> {
    const rich = this.buildRichDemoCollections();
    const demoAccounts: UserAccount[] = [
      {
        id: 'demo-acc-socio',
        name: 'Roberto Fernandes (Demo)',
        email: 'socio@escola-exemplo.local',
        phone: '(11) 90000-0001',
        role: 'socio',
        secondaryRoles: ['diretor'],
        status: 'ativo',
        avatar: '',
        createdAt: new Date().toISOString(),
        hasPassword: true,
      },
      {
        id: 'demo-acc-secretaria',
        name: 'Secretaria Exemplo',
        email: 'secretaria@escola-exemplo.local',
        phone: '(11) 90000-0002',
        role: 'secretaria',
        secondaryRoles: ['comercial'],
        status: 'ativo',
        avatar: '',
        createdAt: new Date().toISOString(),
        hasPassword: true,
      },
      {
        id: 'demo-acc-professor',
        name: 'Prof. Carlos Alberto (Demo)',
        email: 'docente@escola-exemplo.local',
        phone: '(11) 90000-0003',
        role: 'professor',
        status: 'ativo',
        avatar: '',
        createdAt: new Date().toISOString(),
        hasPassword: true,
      },
    ];
    const demoInvites: InviteLinkRecord[] = [
      {
        id: 'inv-demo-1',
        code: 'COL-DEMO01',
        label: 'Convite Exemplo — Colaborador',
        inviteType: 'colaborador_completo',
        defaultRole: 'professor',
        defaultJobTitle: 'Professor(a)',
        defaultDepartment: 'Pedagógico',
        allowRoleSelection: true,
        requiresApproval: true,
        createdBy: 'Administrador',
        createdAt: new Date().toISOString(),
        active: true,
        usageCount: 0,
      },
    ];
    return {
      ...rich,
      userAccounts: demoAccounts,
      inviteLinks: demoInvites,
    };
  },

  isDemoSandbox(): boolean {
    return demoSandboxActive;
  },

  enterDemoSandbox(customRole?: UserProfile['role']): UserProfile {
    if (autoSyncTimer) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = null;
    }
    this.stopCloudLiveSync();

    if (!demoSandboxActive) {
      try {
        savedStateBeforeDemo = JSON.parse(JSON.stringify(state));
      } catch {
        savedStateBeforeDemo = { ...state };
      }
      savedDirtyBeforeDemo = Array.from(dirtyCollections);
    }

    demoSandboxActive = true;
    const safeRole: UserProfile['role'] =
      customRole && customRole !== 'master' ? customRole : 'diretor';

    const demoUser: UserProfile = {
      id: 'demo-visitor-diretor',
      name: 'Diretor(a) Demo',
      email: 'demo@escola-exemplo.local',
      role: safeRole,
      avatar: '',
    };

    const demoUserAccounts: UserAccount[] = [
      {
        id: 'demo-acc-diretor',
        name: 'Diretor(a) Demo',
        email: 'direcao@escola-exemplo.local',
        phone: '(11) 90000-0001',
        role: 'diretor',
        secondaryRoles: ['professor'],
        status: 'ativo',
        avatar: '',
        createdAt: new Date().toISOString(),
        hasPassword: true,
      },
      {
        id: 'demo-acc-secretaria',
        name: 'Secretaria Exemplo',
        email: 'secretaria@escola-exemplo.local',
        phone: '(11) 90000-0002',
        role: 'secretaria',
        secondaryRoles: ['comercial'],
        status: 'ativo',
        avatar: '',
        createdAt: new Date().toISOString(),
        hasPassword: true,
      },
      {
        id: 'demo-acc-professor',
        name: 'Professor(a) Exemplo',
        email: 'docente@escola-exemplo.local',
        phone: '(11) 90000-0003',
        role: 'professor',
        status: 'ativo',
        avatar: '',
        createdAt: new Date().toISOString(),
        hasPassword: true,
      },
    ];

    const rich = this.buildRichDemoCollections();

    state = {
      ...rich,
      currentUser: demoUser,
      userAccounts: demoUserAccounts,
      inviteLinks: [],
    };

    dirtyCollections.clear();
    deletedIdsByCollection.clear();
    notify();
    return demoUser;
  },

  exitDemoSandbox() {
    if (!demoSandboxActive) return;
    if (autoSyncTimer) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = null;
    }
    demoSandboxActive = false;
    if (savedStateBeforeDemo) {
      state = savedStateBeforeDemo;
      savedStateBeforeDemo = null;
    }
    dirtyCollections.clear();
    for (const key of savedDirtyBeforeDemo) {
      dirtyCollections.add(key);
    }
    savedDirtyBeforeDemo = [];
    deletedIdsByCollection.clear();
    notify();
  },

  async seedDemoData(options?: { syncCloud?: boolean }): Promise<{
    cloudSynced: boolean;
    warning?: string;
    collectionsSynced?: number;
    rowsWritten?: number;
    spreadsheetUrl?: string;
  }> {
    if (demoSandboxActive) {
      this.enterDemoSandbox(state.currentUser?.role);
      return { cloudSynced: false };
    }
    if (autoSyncTimer) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = null;
    }
    const preservedUser = state.currentUser;
    const preservedAccounts = state.userAccounts || [];
    const preservedInvites = state.inviteLinks || [];

    const rich = this.buildRichDemoCollections();

    state = {
      ...rich,
      currentUser: preservedUser || NEUTRAL_ADMIN_PROFILE,
      userAccounts: preservedAccounts,
      inviteLinks: preservedInvites,
    };

    isApplyingCloudSnapshot = true;
    try {
      Object.keys(state).forEach((k) => {
        setStored(k, (state as any)[k], true);
      });
    } finally {
      isApplyingCloudSnapshot = false;
    }

    dirtyCollections.clear();
    deletedIdsByCollection.clear();
    clearPendingSyncMetadata();
    scheduleDatabaseSnapshotMirror(this.getFullDatabaseSnapshot(), {
      dirtyCollections: [],
      deletedIds: {},
    });
    notify();

    let cloudSynced = false;
    let warning: string | undefined;
    let collectionsSynced: number | undefined;
    let rowsWritten: number | undefined;
    let spreadsheetUrl: string | undefined;

    if (options?.syncCloud !== false) {
      if (!hasValidCloudUrl()) {
        await hydrateRuntimeConfig().catch(() => {});
      }
      if (hasValidCloudUrl()) {
        try {
          const pushRes = await this.pushToCloud({ silent: false, skipPreMerge: true });
          cloudSynced = true;
          collectionsSynced = pushRes?.collectionsSynced;
          rowsWritten = pushRes?.rowsWritten;
          spreadsheetUrl = pushRes?.spreadsheetUrl;
        } catch (err: any) {
          warning =
            err?.message ||
            'Dados fictícios salvos localmente, mas houve falha ao enviar para a nuvem.';
        }
      }
    }

    return { cloudSynced, warning, collectionsSynced, rowsWritten, spreadsheetUrl };
  },

  async clearAllData(options: {
    confirm: string;
    keepSchoolInfo?: boolean;
    wipeFiles?: boolean;
    wipeCheckpoints?: boolean;
    wipeBackups?: boolean;
    wipeUsers?: boolean;
  }): Promise<CloudResetResult & { localCleared: boolean }> {
    if (demoSandboxActive) {
      throw new Error(
        'Modo Demonstração ativo: os dados reais estão protegidos. Use "Restaurar Demo" para reiniciar os exemplos.'
      );
    }
    if (String(options.confirm || '').trim().toUpperCase() !== 'ZERAR TUDO') {
      throw new Error('Digite ZERAR TUDO para confirmar a limpeza completa.');
    }

    // Cancela qualquer auto-sync pendente para não sobrescrever o reset
    if (autoSyncTimer) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = null;
    }

    // 0. Salva um backup local protegido ANTES de zerar tudo para que o usuário
    // possa restaurar os dados caso se arrependa ou tenha perdido os dados na nuvem.
    try {
      const preResetSnapshot = this.getFullDatabaseSnapshot();
      await saveLocalBackupSnapshot(preResetSnapshot, {
        reason: 'pre_reset',
        label: 'Backup automático antes de Zerar Tudo',
        sourceUrl: getEffectiveDriveUrl() || undefined,
      });
    } catch {
      // não impede o reset caso IndexedDB/OPFS esteja indisponível
    }

    const cleanState = buildEmptyDatabaseState({
      keepSchoolInfo: options.keepSchoolInfo ? state.schoolInfo : undefined,
      keepUsers: options.wipeUsers ? [] : state.userAccounts || [],
      keepInvites: options.wipeUsers ? [] : state.inviteLinks || [],
      keepCurrentUser: options.wipeUsers ? NEUTRAL_ADMIN_PROFILE : state.currentUser,
    });

    const emptySnapshot: Record<string, any> = {};
    for (const key of PERSISTED_COLLECTIONS) {
      emptySnapshot[key] = (cleanState as any)[key];
    }

    // 1. Executa o reset no servidor + Google Drive + Google Sheets enquanto a sessão master ainda é válida
    const cloudRes = await resetGoogleDriveDatabase({
      confirm: 'ZERAR TUDO',
      emptySnapshot,
      wipeFiles: options.wipeFiles !== false,
      wipeCheckpoints: options.wipeCheckpoints !== false,
      wipeBackups: options.wipeBackups !== false,
      wipeUsers: options.wipeUsers === true,
    });

    // 2. Zera estado em memória, localStorage, IndexedDB e Pasta Local
    isApplyingCloudSnapshot = true;
    try {
      state = cleanState;
      try {
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k) continue;
          if (
            k.startsWith(PREFIX) ||
            k.startsWith('sistema_escolar_') ||
            k.startsWith('learnup_') ||
            k.startsWith('guie_sign_')
          ) {
            keysToRemove.push(k);
          }
        }
        keysToRemove.forEach((k) => localStorage.removeItem(k));
      } catch {
        // ignore
      }

      // 3. Limpa cache de mídias offline / coleções (IndexedDB) e fila de uploads antes de regravar base limpa
      await clearAllOfflineStorage();

      for (const key of PERSISTED_COLLECTIONS) {
        await saveCollectionToIndexedDB(key, (state as any)[key]);
      }
      if (!options.wipeUsers) {
        setStored('currentUser', state.currentUser, true);
      }

      const resetIso = cloudRes.resetAt || new Date().toISOString();
      setStoredLastResetAt(resetIso);
      if (typeof cloudRes.rev === 'number' && cloudRes.rev > 0) {
        lastKnownCloudRev = cloudRes.rev;
      }
    } finally {
      isApplyingCloudSnapshot = false;
    }

    dirtyCollections.clear();
    deletedIdsByCollection.clear();
    clearPendingSyncMetadata();

    await writeDatabaseSnapshotToLocal(this.getFullDatabaseSnapshot(), {
      dirtyCollections: [],
      deletedIds: {},
    });

    cloudState = {
      ...cloudState,
      syncing: false,
      lastSyncTimestamp: Date.now(),
      lastError: null,
      cloudRev: lastKnownCloudRev,
      source: cloudRes.cloudWiped ? 'cloud-reset' : 'local-reset',
    };
    notify();

    return {
      ...cloudRes,
      localCleared: true,
    };
  },

  resetDefaults() {
    void this.seedDemoData({ syncCloud: true });
  },

  getCloudState(): CloudSyncState {
    return cloudState;
  },

  getFullDatabaseSnapshot(): Record<string, any> {
    const snapshot: Record<string, any> = {};
    for (const key of PERSISTED_COLLECTIONS) {
      snapshot[key] = (state as any)[key];
    }
    return snapshot;
  },

  applyDatabaseSnapshot(rawData: Record<string, any>): number {
    if (!rawData || typeof rawData !== 'object') return 0;
    isApplyingCloudSnapshot = true;
    let appliedCount = 0;
    try {
      for (const key of PERSISTED_COLLECTIONS) {
        const candidate = rawData[key] !== undefined ? rawData[key] : rawData[PREFIX + key];
        if (candidate !== undefined) {
          let parsed = candidate;
          if (typeof parsed === 'string') {
            try {
              parsed = JSON.parse(parsed);
            } catch {
              // keep raw if not JSON
            }
          }
          if (parsed !== undefined && parsed !== null) {
            (state as any)[key] = parsed;
            setStored(key, parsed, true);
            appliedCount++;
          }
        }
      }
      const migratedAfterSnapshot = migrateContractTemplatesIfNeeded(
        state.contractTemplates,
        state.contractTemplateVersions
      );
      if (migratedAfterSnapshot.changed) {
        state.contractTemplates = migratedAfterSnapshot.templates;
        state.contractTemplateVersions = migratedAfterSnapshot.versions;
        setStored('contractTemplates', state.contractTemplates, true);
        setStored('contractTemplateVersions', state.contractTemplateVersions, true);
      }
      const compactedContracts = compactContractsForStorage(state.contracts);
      if (compactedContracts.changed) {
        state.contracts = compactedContracts.contracts;
        setStored('contracts', state.contracts, true);
      }
      const overdueAfterSnapshot = reconcileOverdueBilletsInMemory(state.billets);
      if (overdueAfterSnapshot.changed) {
        state.billets = overdueAfterSnapshot.billets;
        setStored('billets', state.billets, true);
      }
      const teacherSyncAfterSnapshot = syncTeachersFromColaboradoresInMemory(state.colaboradores, state.teachers);
      if (teacherSyncAfterSnapshot.changed) {
        state.colaboradores = teacherSyncAfterSnapshot.colaboradores;
        state.teachers = teacherSyncAfterSnapshot.teachers;
        setStored('colaboradores', state.colaboradores, true);
        setStored('teachers', state.teachers, true);
      }
      if (appliedCount > 0) {
        notify();
      }
    } finally {
      isApplyingCloudSnapshot = false;
    }
    return appliedCount;
  },

  mergeRemoteSnapshot(rawData: Record<string, any>): number {
    if (!rawData || typeof rawData !== 'object') return 0;
    isApplyingCloudSnapshot = true;
    let appliedCount = 0;
    try {
      for (const key of PERSISTED_COLLECTIONS) {
        const candidate = rawData[key] !== undefined ? rawData[key] : rawData[PREFIX + key];
        if (candidate === undefined || candidate === null) continue;
        let parsed = candidate;
        if (typeof parsed === 'string') {
          try {
            parsed = JSON.parse(parsed);
          } catch {
            // keep raw
          }
        }
        if (parsed === undefined || parsed === null) continue;

        if (!dirtyCollections.has(key)) {
          (state as any)[key] = parsed;
          setStored(key, parsed, true);
          appliedCount++;
          continue;
        }

        // Dirty collection merge: preserve local edits & deletions while picking up new remote items
        if (OBJECT_COLLECTION_KEYS.has(key)) {
          const localObj = (state as any)[key];
          if (localObj && typeof localObj === 'object' && typeof parsed === 'object') {
            (state as any)[key] = { ...parsed, ...localObj };
            setStored(key, (state as any)[key], true);
            appliedCount++;
          }
          continue;
        }

        const localArr = (state as any)[key];
        if (Array.isArray(localArr) && Array.isArray(parsed)) {
          const deletedSet = deletedIdsByCollection.get(key) || new Set<string>();
          const localMap = new Map<string, any>();
          for (const item of localArr) {
            const k = getItemKey(item);
            if (k) localMap.set(k, item);
          }
          const merged: any[] = [...localArr];
          for (const remoteItem of parsed) {
            const k = getItemKey(remoteItem);
            if (!k) continue;
            if (deletedSet.has(k)) continue;
            if (!localMap.has(k)) {
              merged.push(remoteItem);
            }
          }
          (state as any)[key] = merged;
          setStored(key, merged, true);
          appliedCount++;
        }
      }

      const overdueMerged = reconcileOverdueBilletsInMemory(state.billets);
      if (overdueMerged.changed) {
        state.billets = overdueMerged.billets;
        setStored('billets', state.billets, true);
      }
      const teacherSyncAfterMerge = syncTeachersFromColaboradoresInMemory(state.colaboradores, state.teachers);
      if (teacherSyncAfterMerge.changed) {
        state.colaboradores = teacherSyncAfterMerge.colaboradores;
        state.teachers = teacherSyncAfterMerge.teachers;
        setStored('colaboradores', state.colaboradores, true);
        setStored('teachers', state.teachers, true);
      }
      if (appliedCount > 0) {
        notify();
      }
    } finally {
      isApplyingCloudSnapshot = false;
    }
    return appliedCount;
  },

  reconcileOverdueBillets(): number {
    const res = reconcileOverdueBilletsInMemory(state.billets);
    if (res.changed) {
      state.billets = res.billets;
      setStored('billets', state.billets, true);
      notify();
      return state.billets.filter((b) => b.status === 'Vencido').length;
    }
    return 0;
  },

  patchRecordMediaUrl(
    target: PatchRecordTarget,
    fileUrl: string,
    downloadUrl?: string,
    driveFileId?: string
  ) {
    if (target.collection === 'schoolInfo') {
      state.schoolInfo = { ...state.schoolInfo, [target.field]: fileUrl };
      setStored('schoolInfo', state.schoolInfo, true);
      notify();
      return;
    }

    const arr = (state as any)[target.collection];
    if (!Array.isArray(arr)) return;

    let changed = false;
    const updated = arr.map((item: any) => {
      if (item && item.id === target.recordId) {
        changed = true;
        const patch: Record<string, any> = { [target.field]: fileUrl };
        if (target.downloadField && downloadUrl) {
          patch[target.downloadField] = downloadUrl;
        }
        if (target.driveFileIdField && driveFileId) {
          patch[target.driveFileIdField] = driveFileId;
        }
        return { ...item, ...patch };
      }
      return item;
    });

    if (changed) {
      (state as any)[target.collection] = updated;
      setStored(target.collection, updated, true);
      notify();
    }
  },

  async hydratePublicCatalog(): Promise<boolean> {
    try {
      await hydrateRuntimeConfig();
      const res = await fetch('/api/public-enroll', { cache: 'no-store' });
      if (!res.ok) return false;
      const json = await res.json();
      if (!json?.ok) return false;
      isApplyingCloudSnapshot = true;
      try {
        if (json.schoolInfo && typeof json.schoolInfo === 'object') {
          state.schoolInfo = { ...state.schoolInfo, ...json.schoolInfo };
          setStored('schoolInfo', state.schoolInfo, true);
        }
        if (Array.isArray(json.courses) && json.courses.length > 0) {
          state.courses = json.courses;
          setStored('courses', state.courses, true);
        }
      } finally {
        isApplyingCloudSnapshot = false;
      }
      notify();
      return true;
    } catch {
      return false;
    }
  },

  async submitPublicPreEnrollment(
    data: Omit<PreEnrollment, 'id' | 'createdAt' | 'status'>
  ): Promise<{ ok: boolean; preEnrollment?: PreEnrollment; persistedToCloud?: boolean; error?: string }> {
    try {
      const res = await fetch('/api/public-enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.ok) {
        const created: PreEnrollment = json.preEnrollment || {
          ...data,
          id: 'pre-' + Date.now(),
          createdAt: new Date().toISOString(),
          status: 'Pendente',
        };
        state.preEnrollments = [created, ...(state.preEnrollments || []).filter((p) => p.id !== created.id)];
        setStored('preEnrollments', state.preEnrollments, true);
        notify();
        return { ok: true, preEnrollment: created, persistedToCloud: Boolean(json.persistedToCloud) };
      }
      if (res.status === 429 || res.status === 400) {
        return { ok: false, error: json?.error || 'Não foi possível enviar a pré-matrícula.' };
      }
    } catch {
      // fallback offline local
    }
    const localPre = this.addPreEnrollment(data);
    return { ok: true, preEnrollment: localPre, persistedToCloud: false };
  },

  resetBootstrapLock() {
    bootstrapPromise = null;
    this.stopCloudLiveSync();
    dirtyCollections.clear();
    deletedIdsByCollection.clear();
    lastKnownCloudRev = 0;
  },

  async switchDatabaseConnection(
    newUrl: string,
    options?: { mode?: 'pull' | 'auto' | 'keep_local' }
  ): Promise<{
    switched: boolean;
    cloudHasData: boolean;
    appliedCount: number;
    rev: number;
    source?: string;
  }> {
    if (demoSandboxActive) {
      return { switched: false, cloudHasData: false, appliedCount: 0, rev: 0 };
    }
    const normalized = normalizeGasUrl(newUrl || getEffectiveDriveUrl());
    if (!normalized) {
      return { switched: false, cloudHasData: false, appliedCount: 0, rev: 0 };
    }

    if (autoSyncTimer) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = null;
    }

    bootstrapPromise = null;
    lastKnownCloudRev = 0;
    lastBackgroundPullAt = 0;
    dirtyCollections.clear();
    deletedIdsByCollection.clear();
    clearPendingSyncMetadata();
    setStoredLastResetAt('');
    setLastConnectedDbUrl(normalized);

    if (options?.mode === 'keep_local') {
      cloudState = {
        ...cloudState,
        bootstrapping: false,
        syncing: false,
        cloudRev: 0,
        lastError: null,
      };
      notify();
      return { switched: true, cloudHasData: false, appliedCount: 0, rev: 0 };
    }

    cloudState = { ...cloudState, syncing: true, lastError: null };
    notify();

    try {
      const res = await fetchFromGoogleDrive(normalized, undefined, { nocache: true });
      const cloudData = res?.data;
      const remoteRev = extractCloudRev(res);
      const meaningful = hasMeaningfulCloudData(cloudData);
      const remoteResetAt = String(cloudData?._meta?.resetAt || '');
      let appliedCount = 0;

      if (cloudData && typeof cloudData === 'object' && (meaningful || remoteResetAt || options?.mode === 'pull')) {
        appliedCount = this.applyDatabaseSnapshot(cloudData);
        if (remoteResetAt) setStoredLastResetAt(remoteResetAt);
        lastKnownCloudRev = remoteRev;
        const snapshot = this.getFullDatabaseSnapshot();
        await writeDatabaseSnapshotToLocal(snapshot, { dirtyCollections: [], deletedIds: {} });
        if (meaningful || hasMeaningfulCloudData(snapshot)) {
          await saveLocalBackupSnapshot(snapshot, {
            reason: 'url_connect',
            label: 'Backup automático ao conectar URL',
            sourceUrl: normalized,
          });
        }
        cloudState = {
          bootstrapping: false,
          loadedFromCloud: true,
          syncing: false,
          lastSyncTimestamp: Date.now(),
          lastError: null,
          source: res?.source || 'drive-json',
          cloudRev: lastKnownCloudRev,
        };
      } else {
        lastKnownCloudRev = remoteRev;
        cloudState = {
          ...cloudState,
          bootstrapping: false,
          loadedFromCloud: Boolean(res?.hasDatabase),
          syncing: false,
          lastSyncTimestamp: Date.now(),
          lastError: null,
          source: res?.source || 'empty-cloud',
          cloudRev: lastKnownCloudRev,
        };
      }
      notify();
      return {
        switched: true,
        cloudHasData: meaningful,
        appliedCount,
        rev: lastKnownCloudRev,
        source: res?.source,
      };
    } catch (err: any) {
      const msg = err?.message || 'Erro ao sincronizar novo link do banco de dados.';
      cloudState = { ...cloudState, syncing: false, lastError: msg };
      notify();
      throw err;
    }
  },

  startCloudLiveSync(intervalMs = 30000) {
    if (demoSandboxActive) return;
    if (typeof window === 'undefined') return;
    if (liveSyncTimer) clearInterval(liveSyncTimer);

    const runQuietPull = async (force = false) => {
      if (demoSandboxActive) return;
      if (!isCloudActive()) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (!force && typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (cloudState.syncing || cloudState.bootstrapping) return;

      const activeUrl = getEffectiveDriveUrl();
      const prevUrl = getLastConnectedDbUrl();
      if (activeUrl && prevUrl && activeUrl !== prevUrl) {
        try {
          await this.switchDatabaseConnection(activeUrl, { mode: 'auto' });
        } catch {
          // retry on next tick
        }
        return;
      }

      const now = Date.now();
      if (!force && now - lastBackgroundPullAt < 10000) return;
      lastBackgroundPullAt = now;

      const offlineStatus = getOfflineStorageStatus();
      const hasPendingLocal =
        dirtyCollections.size > 0 ||
        offlineStatus.pendingDatabaseSync ||
        offlineStatus.pendingUploadsCount > 0;

      try {
        const res = await fetchFromGoogleDrive(undefined, undefined, { nocache: true });
        if (activeUrl && !prevUrl) {
          setLastConnectedDbUrl(activeUrl);
        }
        const prevKnownRev = lastKnownCloudRev;
        const remoteRev = extractCloudRev(res);
        const cloudData = res?.data;
        if (cloudData && typeof cloudData === 'object' && Object.keys(cloudData).length > 0) {
          const remoteResetAt = String(cloudData?._meta?.resetAt || '');
          const localResetAt = getStoredLastResetAt();
          const isNewRemoteReset = Boolean(remoteResetAt && remoteResetAt !== localResetAt);
          if (isNewRemoteReset) {
            dirtyCollections.clear();
            deletedIdsByCollection.clear();
            clearPendingSyncMetadata();
            markDatabaseSyncDirty(false);
            this.applyDatabaseSnapshot(cloudData);
            setStoredLastResetAt(remoteResetAt);
            if (remoteRev > lastKnownCloudRev) lastKnownCloudRev = remoteRev;
          } else if (remoteRev === 0 || remoteRev > lastKnownCloudRev) {
            if (dirtyCollections.size > 0 || offlineStatus.pendingDatabaseSync) {
              this.mergeRemoteSnapshot(cloudData);
              if (remoteRev > lastKnownCloudRev) lastKnownCloudRev = remoteRev;
              await flushOfflineQueue();
              await this.pushToCloud({ silent: true, skipPreMerge: true });
            } else {
              this.applyDatabaseSnapshot(cloudData);
              if (remoteRev > lastKnownCloudRev) lastKnownCloudRev = remoteRev;
              if (offlineStatus.pendingUploadsCount > 0) {
                await flushOfflineQueue();
              }
            }
            if (remoteRev > prevKnownRev) {
              const updatedSnap = this.getFullDatabaseSnapshot();
              if (hasMeaningfulCloudData(updatedSnap)) {
                void saveLocalBackupSnapshot(updatedSnap, {
                  reason: 'cloud_pull',
                  label: 'Backup automático sincronizado da nuvem',
                  sourceUrl: activeUrl || undefined,
                });
              }
            }
          } else if (hasPendingLocal) {
            await flushOfflineQueue();
            if (dirtyCollections.size > 0 || getOfflineStorageStatus().pendingDatabaseSync) {
              await this.pushToCloud({ silent: true, skipPreMerge: true });
            }
          }
        } else if (hasPendingLocal) {
          await flushOfflineQueue();
          if (dirtyCollections.size > 0 || getOfflineStorageStatus().pendingDatabaseSync) {
            await this.pushToCloud({ silent: true, skipPreMerge: true });
          }
        }
        cloudState = {
          ...cloudState,
          loadedFromCloud: true,
          lastSyncTimestamp: Date.now(),
          cloudRev: lastKnownCloudRev,
          lastError: null,
        };
        notify();
      } catch {
        // Mesmo se a leitura inicial falhar logo ao reconectar, tenta subir fila pendente local
        if (hasPendingLocal && (typeof navigator === 'undefined' || navigator.onLine)) {
          try {
            await flushOfflineQueue();
            if (dirtyCollections.size > 0 || getOfflineStorageStatus().pendingDatabaseSync) {
              await this.pushToCloud({ silent: true, skipPreMerge: true });
            }
          } catch {
            // silent background retry on next 30s tick
          }
        }
      }
    };

    liveSyncTimer = setInterval(() => {
      void runQuietPull(false);
    }, intervalMs);

    if (!liveSyncListenersAttached) {
      liveSyncListenersAttached = true;
      const onVisibilityOrFocus = () => {
        if (document.visibilityState === 'visible') {
          void runQuietPull(false);
        }
      };
      const onOnline = () => {
        setTimeout(() => {
          void runQuietPull(true);
        }, 600);
      };
      const unsubscribeCfg = subscribeDriveConfig(() => {
        const nextUrl = getEffectiveDriveUrl();
        const prevUrl = getLastConnectedDbUrl();
        if (nextUrl && prevUrl && nextUrl !== prevUrl && !cloudState.syncing && !cloudState.bootstrapping) {
          void this.switchDatabaseConnection(nextUrl, { mode: 'auto' }).catch(() => {});
        }
      });
      window.addEventListener('focus', onVisibilityOrFocus);
      document.addEventListener('visibilitychange', onVisibilityOrFocus);
      window.addEventListener('online', onOnline);
      (window as any).__guieLiveSyncHandler = onVisibilityOrFocus;
      (window as any).__guieLiveSyncOnlineHandler = onOnline;
      (window as any).__guieLiveSyncUnsubscribeCfg = unsubscribeCfg;
    }
  },

  stopCloudLiveSync() {
    if (liveSyncTimer) {
      clearInterval(liveSyncTimer);
      liveSyncTimer = null;
    }
    if (typeof window !== 'undefined' && liveSyncListenersAttached) {
      const handler = (window as any).__guieLiveSyncHandler;
      if (handler) {
        window.removeEventListener('focus', handler);
        document.removeEventListener('visibilitychange', handler);
      }
      const onlineHandler = (window as any).__guieLiveSyncOnlineHandler;
      if (onlineHandler) {
        window.removeEventListener('online', onlineHandler);
      }
      const unsubCfg = (window as any).__guieLiveSyncUnsubscribeCfg;
      if (typeof unsubCfg === 'function') {
        unsubCfg();
      }
      liveSyncListenersAttached = false;
    }
  },

  async bootstrapFromCloud(): Promise<boolean> {
    if (demoSandboxActive) return false;
    if (bootstrapPromise) return bootstrapPromise;

    bootstrapPromise = (async () => {
      await hydrateFromLocalFolderAndIndexedDB();
      await hydrateRuntimeConfig();
      scheduleDatabaseSnapshotMirror(this.getFullDatabaseSnapshot(), {
        dirtyCollections: Array.from(dirtyCollections),
        deletedIds: serializeDeletedIdsMap(),
      });
      if (!isCloudActive()) {
        bootstrapPromise = null;
        return false;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        bootstrapPromise = null;
        return false;
      }

      const activeUrl = getEffectiveDriveUrl();
      const prevUrl = getLastConnectedDbUrl();
      const switchedUrl = Boolean(activeUrl && prevUrl && activeUrl !== prevUrl);

      if (switchedUrl) {
        lastKnownCloudRev = 0;
        dirtyCollections.clear();
        deletedIdsByCollection.clear();
        clearPendingSyncMetadata();
        setStoredLastResetAt('');
      }

      cloudState = { ...cloudState, bootstrapping: true, lastError: null };
      notify();

      try {
        const res = await fetchFromGoogleDrive(undefined, undefined, { nocache: switchedUrl || !prevUrl });
        const cloudData = res?.data;
        const remoteRev = extractCloudRev(res);
        if (cloudData && typeof cloudData === 'object' && Object.keys(cloudData).length > 0) {
          const remoteResetAt = String(cloudData?._meta?.resetAt || '');
          const localResetAt = getStoredLastResetAt();
          const isNewRemoteReset = Boolean(remoteResetAt && remoteResetAt !== localResetAt);
          const isFirstConnectWithData = !prevUrl && hasMeaningfulCloudData(cloudData);
          if (switchedUrl || isNewRemoteReset || isFirstConnectWithData) {
            dirtyCollections.clear();
            deletedIdsByCollection.clear();
            clearPendingSyncMetadata();
            this.applyDatabaseSnapshot(cloudData);
            if (remoteResetAt) setStoredLastResetAt(remoteResetAt);
          } else if (dirtyCollections.size > 0) {
            // Havia edições feitas localmente offline: mescla com a nuvem, envia tudo e limpa fila temporária
            this.mergeRemoteSnapshot(cloudData);
            if (remoteRev > lastKnownCloudRev) lastKnownCloudRev = remoteRev;
            await this.pushToCloud({ silent: true, skipPreMerge: true });
          } else {
            this.applyDatabaseSnapshot(cloudData);
            clearPendingSyncMetadata();
          }
        }
        if (activeUrl) setLastConnectedDbUrl(activeUrl);
        if (remoteRev > lastKnownCloudRev) lastKnownCloudRev = remoteRev;
        const postBootstrapSnapshot = this.getFullDatabaseSnapshot();
        if (hasMeaningfulCloudData(postBootstrapSnapshot)) {
          await writeDatabaseSnapshotToLocal(postBootstrapSnapshot, {
            dirtyCollections: Array.from(dirtyCollections),
            deletedIds: serializeDeletedIdsMap(),
          });
          void saveLocalBackupSnapshot(postBootstrapSnapshot, {
            reason: switchedUrl || !prevUrl ? 'url_connect' : 'cloud_pull',
            label:
              switchedUrl || !prevUrl
                ? 'Backup automático ao conectar URL'
                : 'Backup automático da nuvem',
            sourceUrl: activeUrl || undefined,
          });
        }
        cloudState = {
          bootstrapping: false,
          loadedFromCloud: true,
          syncing: false,
          lastSyncTimestamp: Date.now(),
          lastError: null,
          source: res?.source || 'cloud',
          cloudRev: lastKnownCloudRev,
        };
        notify();
        return true;
      } catch (err: any) {
        bootstrapPromise = null;
        cloudState = {
          ...cloudState,
          bootstrapping: false,
          syncing: false,
          lastError: err?.message || 'Erro ao hidratar banco da nuvem.',
        };
        saveDriveConfig({ syncStatus: 'error', lastMessage: cloudState.lastError || undefined });
        notify();
        return false;
      }
    })();

    return bootstrapPromise;
  },

  async pushToCloud(options?: { silent?: boolean; skipPreMerge?: boolean }): Promise<any> {
    if (demoSandboxActive) {
      if (options?.silent) return null;
      throw new Error('Modo Demonstração ativo: as alterações de teste não são enviadas para a nuvem.');
    }
    if (!isCloudActive() && options?.silent) return null;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      markDatabaseSyncDirty(true);
      if (options?.silent) return null;
      throw new Error('Sem conexão com a internet. Dados salvos na pasta local e marcados para envio automático.');
    }

    cloudState = { ...cloudState, syncing: true, lastError: null };
    notify();

    try {
      // Revision-aware merge before push so another device's recent changes are not overwritten
      if (!options?.skipPreMerge && lastKnownCloudRev > 0 && dirtyCollections.size > 0) {
        try {
          const check = await fetchFromGoogleDrive(undefined, undefined, { nocache: true });
          const remoteRev = extractCloudRev(check);
          if (remoteRev > lastKnownCloudRev && check?.data && typeof check.data === 'object') {
            this.mergeRemoteSnapshot(check.data);
            lastKnownCloudRev = remoteRev;
          }
        } catch {
          // proceed with local push if pre-check fails transiently
        }
      }

      const activeUrl = getEffectiveDriveUrl();
      if (activeUrl) setLastConnectedDbUrl(activeUrl);
      const snapshot = this.getFullDatabaseSnapshot();
      const res = await pushToGoogleDrive(undefined, snapshot, undefined);
      const nextRev = extractCloudRev(res);
      if (nextRev > 0) {
        lastKnownCloudRev = nextRev;
      } else {
        lastKnownCloudRev += 1;
      }
      dirtyCollections.clear();
      deletedIdsByCollection.clear();
      // Dados enviados para a nuvem: zera fila temporária do localStorage e atualiza Pasta Local
      clearPendingSyncMetadata();
      markDatabaseSyncDirty(false);
      await writeDatabaseSnapshotToLocal(snapshot, { dirtyCollections: [], deletedIds: {} });
      if (hasMeaningfulCloudData(snapshot)) {
        void saveLocalBackupSnapshot(snapshot, {
          reason: 'cloud_pull',
          label: 'Backup automático após envio à nuvem',
          sourceUrl: activeUrl || undefined,
        });
      }
      cloudState = {
        ...cloudState,
        syncing: false,
        loadedFromCloud: true,
        lastSyncTimestamp: Date.now(),
        lastError: null,
        source: 'cloud-push',
        cloudRev: lastKnownCloudRev,
      };
      notify();
      return res;
    } catch (err: any) {
      const msg = err?.message || 'Erro ao enviar banco de dados para o Google Drive.';
      markDatabaseSyncDirty(true);
      cloudState = { ...cloudState, syncing: false, lastError: msg };
      saveDriveConfig({ syncStatus: 'error', lastMessage: msg });
      notify();
      if (!options?.silent) throw err;
      return null;
    }
  },

  async pullFromCloud(nocache = true): Promise<any> {
    if (demoSandboxActive) {
      throw new Error('Modo Demonstração ativo: saia do modo demo para puxar dados reais da nuvem.');
    }
    const activeUrl = getEffectiveDriveUrl();
    const prevUrl = getLastConnectedDbUrl();
    const switchedUrl = Boolean(activeUrl && prevUrl && activeUrl !== prevUrl);
    if (switchedUrl) {
      lastKnownCloudRev = 0;
      dirtyCollections.clear();
      deletedIdsByCollection.clear();
      clearPendingSyncMetadata();
      setStoredLastResetAt('');
    }
    cloudState = { ...cloudState, syncing: true, lastError: null };
    notify();

    try {
      const res = await fetchFromGoogleDrive(undefined, undefined, { nocache });
      const cloudData = res?.data;
      const remoteRev = extractCloudRev(res);
      let appliedCount = 0;
      if (cloudData && typeof cloudData === 'object') {
        appliedCount =
          !switchedUrl && dirtyCollections.size > 0
            ? this.mergeRemoteSnapshot(cloudData)
            : this.applyDatabaseSnapshot(cloudData);
      }
      if (activeUrl) setLastConnectedDbUrl(activeUrl);
      if (remoteRev > lastKnownCloudRev) lastKnownCloudRev = remoteRev;
      const postPullSnapshot = this.getFullDatabaseSnapshot();
      if (appliedCount > 0 && hasMeaningfulCloudData(postPullSnapshot)) {
        await writeDatabaseSnapshotToLocal(postPullSnapshot, {
          dirtyCollections: Array.from(dirtyCollections),
          deletedIds: serializeDeletedIdsMap(),
        });
        await saveLocalBackupSnapshot(postPullSnapshot, {
          reason: switchedUrl ? 'url_connect' : 'cloud_pull',
          label: switchedUrl ? 'Backup automático ao conectar URL' : 'Backup sincronizado da nuvem',
          sourceUrl: activeUrl || undefined,
        });
      }
      cloudState = {
        bootstrapping: false,
        loadedFromCloud: true,
        syncing: false,
        lastSyncTimestamp: Date.now(),
        lastError: null,
        source: res?.source || 'drive-json',
        cloudRev: lastKnownCloudRev,
      };
      notify();
      return { ...res, appliedCount };
    } catch (err: any) {
      const msg = err?.message || 'Erro ao puxar dados do Google Drive.';
      cloudState = { ...cloudState, syncing: false, lastError: msg };
      saveDriveConfig({ syncStatus: 'error', lastMessage: msg });
      notify();
      throw err;
    }
  },

  async listLocalBackups(): Promise<LocalBackupRecord[]> {
    return listLocalBackupSnapshots();
  },

  async createManualLocalBackup(label?: string): Promise<LocalBackupRecord | null> {
    const snapshot = this.getFullDatabaseSnapshot();
    return saveLocalBackupSnapshot(snapshot, {
      reason: 'manual',
      label: label?.trim() || 'Backup Local Manual',
      sourceUrl: getEffectiveDriveUrl() || undefined,
    });
  },

  async restoreLocalBackup(
    backupId: string,
    options?: { syncCloud?: boolean }
  ): Promise<{
    appliedCount: number;
    cloudSynced: boolean;
    warning?: string;
    record: LocalBackupRecord;
  }> {
    if (demoSandboxActive) {
      throw new Error('Saia do Modo Demonstração antes de restaurar um backup local.');
    }
    const record = await getLocalBackupSnapshot(backupId);
    if (!record || !record.snapshot || typeof record.snapshot !== 'object') {
      throw new Error('Backup local não encontrado ou corrompido.');
    }

    if (autoSyncTimer) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = null;
    }

    dirtyCollections.clear();
    deletedIdsByCollection.clear();
    clearPendingSyncMetadata();
    setStoredLastResetAt('');

    const appliedCount = this.applyDatabaseSnapshot(record.snapshot);
    const snapshot = this.getFullDatabaseSnapshot();
    await writeDatabaseSnapshotToLocal(snapshot, { dirtyCollections: [], deletedIds: {} });

    let cloudSynced = false;
    let warning: string | undefined;
    const shouldSync =
      options?.syncCloud !== false &&
      isCloudActive() &&
      hasValidCloudUrl() &&
      (typeof navigator === 'undefined' || navigator.onLine);

    if (shouldSync) {
      try {
        await this.pushToCloud({ silent: false, skipPreMerge: true });
        cloudSynced = true;
      } catch (err: any) {
        markDatabaseSyncDirty(true);
        warning =
          err?.message ||
          'Backup restaurado localmente, mas não foi possível reenviar para a nuvem agora.';
      }
    } else if (options?.syncCloud !== false && hasValidCloudUrl()) {
      markDatabaseSyncDirty(true);
      warning = 'Backup restaurado localmente (offline). Será enviado automaticamente quando a rede voltar.';
    }

    notify();
    return { appliedCount, cloudSynced, warning, record };
  },

  async deleteLocalBackup(backupId: string): Promise<void> {
    await deleteLocalBackupSnapshot(backupId);
  },

  saveRbacConfig(config: Partial<RbacConfig>) {
    const next: RbacConfig = {
      permissions: config.permissions ?? state.rbacConfig?.permissions ?? {},
      enabledModules: config.enabledModules ?? state.rbacConfig?.enabledModules ?? {},
      updatedAt: new Date().toISOString(),
      updatedBy: state.currentUser?.name || 'Administrador',
    };
    state.rbacConfig = next;
    setStored('rbacConfig', next);
    notify();
    return next;
  },

  setCurrentUser(user: UserProfile) {
    state.currentUser = user;
    setStored('currentUser', user);
    notify();
  },

  setAuthCollections(
    payload: { userAccounts?: UserAccount[]; inviteLinks?: InviteLinkRecord[] },
    skipCloudSync = true
  ) {
    if (Array.isArray(payload.userAccounts)) {
      state.userAccounts = payload.userAccounts.map((acc: any) => {
        const { passwordHash: _ignored, ...safe } = acc || {};
        return safe as UserAccount;
      });
      setStored('userAccounts', state.userAccounts, skipCloudSync);
    }
    if (Array.isArray(payload.inviteLinks)) {
      state.inviteLinks = payload.inviteLinks;
      setStored('inviteLinks', state.inviteLinks, skipCloudSync);
    }
    notify();
  },

  updateSchoolInfo(info: Partial<SchoolInfo>) {
    state.schoolInfo = { ...state.schoolInfo, ...info };
    setStored('schoolInfo', state.schoolInfo);
    notify();
  },

  allocateNextEnrollmentNumber(): string {
    const existingSet = new Set(
      (state.students || []).map((s) => (s.enrollmentNumber || '').trim()).filter(Boolean)
    );
    const detected = detectSequenceFromExisting(
      (state.students || []).map((s) => s.enrollmentNumber)
    );
    const prefix =
      state.schoolInfo.enrollmentSeqPrefix !== undefined
        ? state.schoolInfo.enrollmentSeqPrefix
        : detected.prefix;
    const padding = state.schoolInfo.enrollmentSeqPadding ?? detected.padding ?? 4;
    let nextNum =
      state.schoolInfo.enrollmentSeqNext && state.schoolInfo.enrollmentSeqNext > 0
        ? state.schoolInfo.enrollmentSeqNext
        : detected.nextNumber;

    let candidate = formatSequentialNumber(prefix, nextNum, padding);
    while (existingSet.has(candidate)) {
      nextNum += 1;
      candidate = formatSequentialNumber(prefix, nextNum, padding);
    }

    state.schoolInfo = {
      ...state.schoolInfo,
      enrollmentSeqPrefix: prefix,
      enrollmentSeqPadding: padding,
      enrollmentSeqNext: nextNum + 1,
    };
    setStored('schoolInfo', state.schoolInfo);
    return candidate;
  },

  allocateNextContractNumber(): string {
    if (state.schoolInfo.contractSeqNext && state.schoolInfo.contractSeqNext > 0) {
      const existingSet = new Set(
        (state.contracts || []).map((c) => (c.contractNumber || '').trim()).filter(Boolean)
      );
      const prefix = state.schoolInfo.contractSeqPrefix ?? '';
      const padding = state.schoolInfo.contractSeqPadding ?? 4;
      let nextNum = state.schoolInfo.contractSeqNext;
      let candidate = formatSequentialNumber(prefix, nextNum, padding);
      while (existingSet.has(candidate)) {
        nextNum += 1;
        candidate = formatSequentialNumber(prefix, nextNum, padding);
      }
      state.schoolInfo = {
        ...state.schoolInfo,
        contractSeqPrefix: prefix,
        contractSeqPadding: padding,
        contractSeqNext: nextNum + 1,
      };
      setStored('schoolInfo', state.schoolInfo);
      return candidate;
    }
    const year = new Date().getFullYear();
    return `CTR-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
  },

  createOfficialContractForStudent(
    student: Student,
    opts?: {
      installments?: number;
      enrollmentFee?: number;
      paymentMethod?: string;
      sellerName?: string;
      saleSplits?: SaleParticipantSplit[];
      leadId?: string;
      totalAmountOverride?: number;
      persist?: boolean;
      contractNumber?: string;
      manualSigned?: boolean;
      status?: Contract['status'];
    }
  ): Contract {
    const cls = state.classes.find((c) => c.id === student.classId || c.name === student.className);
    const course = state.courses.find(
      (cr) => cr.id === student.courseId || cr.id === cls?.courseId || cr.name === student.courseName
    );
    const template =
      state.contractTemplates.find((t) => t.isDefault) ||
      state.contractTemplates.find((t) => t.id === 'tmpl-padrao') ||
      state.contractTemplates[0] ||
      INITIAL_CONTRACT_TEMPLATES[0];

    const defaultRep =
      state.schoolRepresentatives.find((r) => r.isDefault) || state.schoolRepresentatives[0];
    const defaultWits = (state.defaultWitnesses || []).filter((w) => w.isDefault).slice(0, 2);
    const fallbackWits = defaultWits.length >= 2 ? defaultWits : (state.defaultWitnesses || []).slice(0, 2);

    const installments = Math.max(1, Number(opts?.installments || course?.durationMonths || 12));
    const enrollmentFee = Math.max(0, Number(opts?.enrollmentFee ?? 0));
    const hasOverrideTotal =
      typeof opts?.totalAmountOverride === 'number' && opts.totalAmountOverride > 0;
    const installmentValue = hasOverrideTotal
      ? Number((Math.max(0, opts!.totalAmountOverride! - enrollmentFee) / installments).toFixed(2))
      : Number(student.monthlyFee || course?.monthlyFee || 0);
    const totalAmount = hasOverrideTotal
      ? Number(opts!.totalAmountOverride!.toFixed(2))
      : installmentValue * installments + enrollmentFee;
    const startDate = student.enrollmentDate || new Date().toISOString().split('T')[0];
    const endDateObj = new Date(startDate + 'T12:00:00');
    endDateObj.setMonth(endDateObj.getMonth() + installments);
    const endDate = endDateObj.toISOString().split('T')[0];
    const contractNum =
      opts?.contractNumber?.trim() || this.allocateNextContractNumber();
    const splitsList = opts?.saleSplits && opts.saleSplits.length > 0 ? opts.saleSplits : undefined;
    const sellerName =
      opts?.sellerName ||
      (splitsList ? splitsList.map((s) => s.name).join(' / ') : undefined) ||
      state.currentUser?.name ||
      'Secretaria';

    const dataMap = {
      schoolInfo: state.schoolInfo,
      student,
      classItem: cls,
      course,
      contractNumber: contractNum,
      totalAmount,
      enrollmentFee,
      installments,
      installmentValue,
      dueDay: student.dueDay || 10,
      startDate,
      endDate,
      sellerName,
      representative: defaultRep,
      studentProfession: student.profession || 'Estudante',
      paymentMethod: opts?.paymentMethod || 'PIX / Boleto',
      entryPaymentDate: startDate,
      administrativeFee: 0,
      punctualityDiscountPercent: 10,
      workbooksCount: 0,
      materialPaymentMethod: 'Isento',
      materialInstallments: 0,
    };
    const isManualSigned = Boolean(opts?.manualSigned);
    const repMap = buildDataReplacementMap(dataMap);
    const renderedText =
      !isManualSigned && template ? renderContractFromTemplate(template, repMap, dataMap) : undefined;

    const hasResponsible = Boolean(student.parent?.isFinancialResponsible && student.parent?.name);
    const newContract: Contract = {
      id: `ct-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      contractNumber: contractNum,
      studentId: student.id,
      studentName: student.name,
      studentCpf: student.cpf,
      responsibleName: hasResponsible ? student.parent?.name : undefined,
      responsibleCpf: hasResponsible ? student.parent?.cpf : undefined,
      courseName: student.courseName || course?.name || '',
      className: student.className || cls?.name || '',
      totalAmount,
      enrollmentFee,
      installments,
      installmentValue,
      dueDay: student.dueDay || 10,
      startDate,
      endDate,
      status: isManualSigned ? 'Assinado' : opts?.status || 'Pendente',
      manualSigned: isManualSigned || undefined,
      isLockedSigned: false,
      templateId: isManualSigned ? undefined : template?.id,
      templateVersion: isManualSigned ? undefined : template?.version || 2,
      documentVersion: 1,
      paymentMethod: opts?.paymentMethod || 'PIX / Boleto',
      entryPaymentDate: startDate,
      sellerName,
      saleSplits: splitsList,
      leadId: opts?.leadId,
      schoolRepresentativeName: defaultRep?.name || state.schoolInfo.directorName,
      witnessSnapshots: isManualSigned
        ? undefined
        : fallbackWits.map((w) => ({
            id: w.id,
            name: w.name,
            cpf: w.cpf,
            signatureDataUrl: w.signatureDataUrl,
          })),
      selectedWitnessIds: isManualSigned ? undefined : fallbackWits.map((w) => w.id),
      renderedText,
      signedByName: isManualSigned ? (hasResponsible ? student.parent?.name : student.name) : undefined,
      signedAt: isManualSigned ? startDate : undefined,
      notes: isManualSigned ? 'Contrato assinado manualmente fora do sistema (legado).' : undefined,
      createdAt: new Date().toISOString(),
      createdBy: state.currentUser?.name || 'Secretaria',
    };

    if (opts?.persist !== false) {
      state.contracts = [newContract, ...(state.contracts || [])];
      setStored('contracts', state.contracts);
      notify();
    }
    return newContract;
  },

  addStudent(
    studentData: Omit<Student, 'id' | 'academicHistory'>,
    options?: {
      skipAutoContract?: boolean;
      skipAutoBillets?: boolean;
      installments?: number;
      enrollmentFee?: number;
      paymentMethod?: string;
      sellerName?: string;
      saleSplits?: SaleParticipantSplit[];
      leadId?: string;
      totalAmountOverride?: number;
    }
  ): Student {
    const id = 'student-' + Date.now();
    const nowYear = new Date().getFullYear();
    const semester = `${nowYear}.${new Date().getMonth() < 6 ? 1 : 2}`;
    const manualMatricula = (studentData.enrollmentNumber || '').trim();
    const enrollmentNumber = manualMatricula || this.allocateNextEnrollmentNumber();

    const newStudent: Student = {
      ...studentData,
      enrollmentNumber,
      id,
      academicHistory: [
        {
          semester,
          courseName: studentData.courseName,
          finalGrade: 0,
          attendancePercentage: 100,
          status: 'Em curso',
        },
      ],
    };

    state.students = [newStudent, ...state.students];
    setStored('students', state.students);

    if (studentData.classId) {
      this.addStudentToClass(studentData.classId, id);
    }

    const course = state.courses.find(
      (cr) => cr.id === newStudent.courseId || cr.name === newStudent.courseName
    );
    const totalInstallments = Math.max(
      1,
      Math.min(48, Number(options?.installments || course?.durationMonths || 12))
    );
    const enrollmentFee = Math.max(0, Number(options?.enrollmentFee ?? 0));

    if (!options?.skipAutoContract) {
      this.createOfficialContractForStudent(newStudent, {
        installments: totalInstallments,
        enrollmentFee,
        paymentMethod: options?.paymentMethod,
        sellerName: options?.sellerName,
        saleSplits: options?.saleSplits,
        leadId: options?.leadId,
        totalAmountOverride: options?.totalAmountOverride,
        persist: true,
      });
    }

    if (!options?.skipAutoBillets) {
      const today = new Date();
      const todayStr = today.toISOString().split('T')[0];
      const baseId = Date.now();
      const createdBillets: Billet[] = [];

      if (enrollmentFee > 0) {
        const feeCents = String(Math.round(enrollmentFee * 100)).padStart(14, '0');
        createdBillets.push({
          id: `billet-${baseId}-mat`,
          billetNumber: `23793.${Math.floor(10000 + Math.random() * 90000)} ${Math.floor(10000 + Math.random() * 90000)}.${Math.floor(100000 + Math.random() * 900000)} ${Math.floor(10000 + Math.random() * 90000)}.${Math.floor(100000 + Math.random() * 900000)} 1 ${feeCents}`,
          studentId: id,
          studentName: newStudent.name,
          studentCpf: newStudent.cpf,
          courseName: newStudent.courseName,
          className: newStudent.className,
          amount: enrollmentFee,
          dueDate: newStudent.enrollmentDate || todayStr,
          status: 'Aberto',
          barcode: `23791${Math.floor(1000000000 + Math.random() * 9000000000)}${Math.floor(1000000000 + Math.random() * 9000000000)}`,
          referenceMonth: `Matrícula (${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()})`,
        });
      }

      if (newStudent.monthlyFee > 0) {
        const dueDay = Math.max(1, Math.min(28, Number(newStudent.dueDay || 10)));
        const amountCents = String(Math.round(newStudent.monthlyFee * 100)).padStart(14, '0');
        for (let i = 0; i < totalInstallments; i++) {
          const due = new Date(today.getFullYear(), today.getMonth() + i, dueDay);
          const dueDateStr = due.toISOString().split('T')[0];
          const refMonth = `${String(due.getMonth() + 1).padStart(2, '0')}/${due.getFullYear()}`;
          createdBillets.push({
            id: `billet-${baseId}-${i + 1}`,
            billetNumber: `23793.${Math.floor(10000 + Math.random() * 90000)} ${Math.floor(10000 + Math.random() * 90000)}.${Math.floor(100000 + Math.random() * 900000)} ${Math.floor(10000 + Math.random() * 90000)}.${Math.floor(100000 + Math.random() * 900000)} 1 ${amountCents}`,
            studentId: id,
            studentName: newStudent.name,
            studentCpf: newStudent.cpf,
            courseName: newStudent.courseName,
            className: newStudent.className,
            amount: newStudent.monthlyFee,
            dueDate: dueDateStr,
            status: dueDateStr < todayStr ? 'Vencido' : 'Aberto',
            barcode: `23791${Math.floor(1000000000 + Math.random() * 9000000000)}${Math.floor(1000000000 + Math.random() * 9000000000)}`,
            referenceMonth: refMonth,
          });
        }
      }

      if (createdBillets.length > 0) {
        state.billets = [...state.billets, ...createdBillets];
        setStored('billets', state.billets);
      }
    }

    this.addNotification({
      title: 'Novo Aluno Matriculado',
      message: `${newStudent.name} foi matriculado(a) com sucesso!`,
      type: 'success',
      link: '/secretaria',
    });

    notify();
    return newStudent;
  },

  updateStudent(id: string, updates: Partial<Student>) {
    state.students = state.students.map((s) => (s.id === id ? { ...s, ...updates } : s));
    setStored('students', state.students);
    notify();
  },

  deleteStudent(id: string) {
    const student = state.students.find((s) => s.id === id);
    if (student && student.classId) {
      this.removeStudentFromClass(student.classId, id);
    }
    trackDeletedId('students', id);
    state.students = state.students.filter((s) => s.id !== id);
    setStored('students', state.students);
    notify();
  },

  addClass(classData: Omit<ClassItem, 'id' | 'enrolledStudentIds'>): ClassItem {
    const regTeacher = (state.teachers || []).find(
      (t) =>
        (classData.teacherId && t.id === classData.teacherId) ||
        (classData.teacherName && t.name.trim().toLowerCase() === classData.teacherName.trim().toLowerCase())
    );
    if (!regTeacher) {
      throw new Error('Selecione um professor cadastrado no sistema (inclusive Freelancer).');
    }
    const normalizedRooms = parseRoomList(classData.room, classData.rooms);
    const newClass: ClassItem = {
      ...classData,
      teacherId: regTeacher.id,
      teacherName: regTeacher.name,
      rooms: normalizedRooms,
      room: normalizedRooms.length > 0 ? formatRoomList(normalizedRooms) : classData.room,
      scheduleDays: sortScheduleDays(classData.scheduleDays || []),
      id: 'class-' + Date.now(),
      enrolledStudentIds: [],
    };
    state.classes = sortClassesByWeekday([newClass, ...state.classes]);
    setStored('classes', state.classes);
    notify();
    return newClass;
  },

  updateClass(id: string, updates: Partial<ClassItem>) {
    const normalizedUpdates: Partial<ClassItem> = { ...updates };
    if (updates.teacherId !== undefined || updates.teacherName !== undefined) {
      const regTeacher = (state.teachers || []).find(
        (t) =>
          (updates.teacherId && t.id === updates.teacherId) ||
          (updates.teacherName && t.name.trim().toLowerCase() === updates.teacherName.trim().toLowerCase())
      );
      if (!regTeacher) {
        throw new Error('Selecione um professor cadastrado no sistema (inclusive Freelancer).');
      }
      normalizedUpdates.teacherId = regTeacher.id;
      normalizedUpdates.teacherName = regTeacher.name;
    }
    if (updates.rooms !== undefined || updates.room !== undefined) {
      const normalizedRooms = parseRoomList(updates.room, updates.rooms);
      normalizedUpdates.rooms = normalizedRooms;
      normalizedUpdates.room =
        normalizedRooms.length > 0 ? formatRoomList(normalizedRooms) : updates.room || '';
    }
    if (updates.scheduleDays !== undefined) {
      normalizedUpdates.scheduleDays = sortScheduleDays(updates.scheduleDays);
    }
    state.classes = sortClassesByWeekday(
      state.classes.map((c) => (c.id === id ? { ...c, ...normalizedUpdates } : c))
    );
    setStored('classes', state.classes);
    notify();
  },

  deleteClass(id: string) {
    trackDeletedId('classes', id);
    state.classes = state.classes.filter((c) => c.id !== id);
    setStored('classes', state.classes);
    notify();
  },

  addTeacher(teacherData: Omit<Teacher, 'id'>): Teacher {
    const newTeacher: Teacher = {
      ...teacherData,
      id: 'teacher-' + Date.now(),
    };
    state.teachers = [...state.teachers, newTeacher];
    setStored('teachers', state.teachers);
    notify();
    return newTeacher;
  },

  updateTeacher(id: string, updates: Partial<Teacher>) {
    state.teachers = state.teachers.map((t) => (t.id === id ? { ...t, ...updates } : t));
    setStored('teachers', state.teachers);
    notify();
  },

  deleteTeacher(id: string) {
    trackDeletedId('teachers', id);
    state.teachers = state.teachers.filter((t) => t.id !== id);
    setStored('teachers', state.teachers);
    notify();
  },

  addStudentToClass(classId: string, studentId: string) {
    state.classes = state.classes.map((c) => {
      if (c.id === classId && !c.enrolledStudentIds.includes(studentId)) {
        const updated = [...c.enrolledStudentIds, studentId];
        return {
          ...c,
          enrolledStudentIds: updated,
          status: updated.length >= c.maxCapacity ? 'Lotada' : c.status,
        };
      }
      return c;
    });
    setStored('classes', state.classes);
    notify();
  },

  removeStudentFromClass(classId: string, studentId: string) {
    state.classes = state.classes.map((c) => {
      if (c.id === classId) {
        const updated = c.enrolledStudentIds.filter((id) => id !== studentId);
        return {
          ...c,
          enrolledStudentIds: updated,
          status: updated.length < c.maxCapacity && c.status === 'Lotada' ? 'Aberta' : c.status,
        };
      }
      return c;
    });
    setStored('classes', state.classes);
    notify();
  },

  addPreEnrollment(data: Omit<PreEnrollment, 'id' | 'createdAt' | 'status'>): PreEnrollment {
    const newPre: PreEnrollment = {
      ...data,
      id: 'pre-' + Date.now(),
      createdAt: new Date().toISOString(),
      status: 'Pendente',
    };
    state.preEnrollments = [newPre, ...state.preEnrollments];
    setStored('preEnrollments', state.preEnrollments);
    this.addNotification({
      title: 'Nova Pré-Matrícula Recebida',
      message: `${newPre.studentName} enviou solicitação para ${newPre.courseName}.`,
      type: 'info',
      link: '/secretaria',
    });
    notify();
    return newPre;
  },

  updatePreEnrollmentStatus(id: string, status: PreEnrollment['status']) {
    state.preEnrollments = state.preEnrollments.map((p) => (p.id === id ? { ...p, status } : p));
    setStored('preEnrollments', state.preEnrollments);
    notify();
  },

  convertPreEnrollmentToStudent(preId: string, classId: string): Student | null {
    const pre = state.preEnrollments.find((p) => p.id === preId);
    const cls = state.classes.find((c) => c.id === classId);
    const course = cls ? state.courses.find((co) => co.id === cls.courseId) : null;

    if (!pre || !cls || !course) return null;

    const student = this.addStudent({
      name: pre.studentName,
      cpf: pre.cpf || '',
      rg: '',
      birthDate: pre.birthDate || '',
      gender: 'Outro',
      email: pre.email || '',
      phone: pre.phone || '',
      address: {
        street: '',
        number: '',
        neighborhood: '',
        city: state.schoolInfo?.city || '',
        state: state.schoolInfo?.state || '',
        zip: '',
      },
      parent: {
        name: pre.studentName,
        cpf: pre.cpf || '',
        relationship: 'Próprio',
        phone: pre.phone || '',
        email: pre.email || '',
        isFinancialResponsible: true,
      },
      classId: cls.id,
      className: cls.name,
      courseId: course.id,
      courseName: course.name,
      enrollmentDate: new Date().toISOString().split('T')[0],
      monthlyFee: course.monthlyFee,
      dueDay: 10,
      status: 'Ativo',
      notes: `Convertido de pré-matrícula em ${new Date().toLocaleDateString('pt-BR')}. PENDENTE: completar CPF/endereço antes da assinatura do contrato.`,
      documents: [
        {
          id: 'doc-auto-' + Date.now(),
          name: 'Ficha de Pré-Matrícula Online',
          type: 'Online',
          uploadDate: new Date().toISOString().split('T')[0],
          status: 'Entregue',
        },
      ],
    });

    this.updatePreEnrollmentStatus(preId, 'Matriculado');
    return student;
  },

  writeOffBillet(
    billetId: string,
    paymentMethod: 'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro',
    amountPaid?: number,
    contaId?: string
  ) {
    const billet = state.billets.find((b) => b.id === billetId);
    if (!billet) return;

    const finalAmount = amountPaid ?? billet.amount;
    const paidDate = new Date().toISOString().split('T')[0];

    const targetAccount =
      (contaId && (state.financialAccounts || []).find((a) => a.id === contaId)) ||
      (state.financialAccounts || []).find((a) => a.type !== 'cartao_credito') ||
      (state.financialAccounts || [])[0];

    state.billets = state.billets.map((b) =>
      b.id === billetId
        ? {
            ...b,
            status: 'Pago',
            paidDate,
            paymentDate: paidDate,
            paidAmount: finalAmount,
            paymentMethod,
          }
        : b
    );
    setStored('billets', state.billets);

    const tx: Transaction = {
      id: 'tx-' + Date.now(),
      type: 'receita',
      description: `Baixa de Boleto (${billet.referenceMonth}) - ${billet.studentName}`,
      category: 'Mensalidades',
      amount: finalAmount,
      date: paidDate,
      status: 'Confirmado',
      paymentMethod,
      contaId: targetAccount?.id,
    };
    state.transactions = [tx, ...state.transactions];
    setStored('transactions', state.transactions);

    if (targetAccount) {
      state.financialAccounts = (state.financialAccounts || []).map((acc) =>
        acc.id === targetAccount.id
          ? { ...acc, saldo: Number(((acc.saldo ?? 0) + finalAmount).toFixed(2)) }
          : acc
      );
      setStored('financialAccounts', state.financialAccounts);
    }

    this.addNotification({
      title: 'Baixa de Boleto Realizada',
      message: `Recebimento de R$ ${finalAmount.toFixed(2)} registrado para ${billet.studentName}.`,
      type: 'success',
      link: '/adm',
    });

    notify();
  },

  addCourse(courseData: Omit<Course, 'id'>) {
    const cleanModules = Array.isArray(courseData.modules)
      ? Array.from(
          new Map(
            courseData.modules
              .map((m) => String(m || '').trim())
              .filter(Boolean)
              .map((m) => [m.toLowerCase(), m])
          ).values()
        )
      : [];
    const newCourse: Course = { ...courseData, modules: cleanModules, id: 'course-' + Date.now() };
    state.courses = [...state.courses, newCourse];
    setStored('courses', state.courses);
    notify();
    return newCourse;
  },

  deleteCourse(id: string) {
    trackDeletedId('courses', id);
    state.courses = state.courses.filter((c) => c.id !== id);
    setStored('courses', state.courses);
    notify();
  },

  updateCourse(id: string, updates: Partial<Course>) {
    const normalizedUpdates: Partial<Course> = { ...updates };
    if (updates.modules !== undefined) {
      normalizedUpdates.modules = Array.from(
        new Map(
          (Array.isArray(updates.modules) ? updates.modules : [])
            .map((m) => String(m || '').trim())
            .filter(Boolean)
            .map((m) => [m.toLowerCase(), m])
        ).values()
      );
    }
    state.courses = state.courses.map((c) => (c.id === id ? { ...c, ...normalizedUpdates } : c));
    setStored('courses', state.courses);
    notify();
  },

  addCourseModule(courseIdOrName: string, moduleName: string): { course: Course; added: boolean } | null {
    const trimmedMod = String(moduleName || '').trim();
    const targetKey = String(courseIdOrName || '').trim();
    if (!trimmedMod || !targetKey) return null;

    const normalizedKey = targetKey.toLowerCase();
    const existingCourse = state.courses.find(
      (c) => c.id === targetKey || (c.name || '').trim().toLowerCase() === normalizedKey
    );

    if (existingCourse) {
      const currentMods = Array.isArray(existingCourse.modules) ? existingCourse.modules : [];
      const duplicate = currentMods.some(
        (m) => String(m || '').trim().toLowerCase() === trimmedMod.toLowerCase()
      );
      if (duplicate) {
        return { course: existingCourse, added: false };
      }
      const updatedCourse: Course = {
        ...existingCourse,
        modules: [...currentMods, trimmedMod],
      };
      state.courses = state.courses.map((c) => (c.id === existingCourse.id ? updatedCourse : c));
      setStored('courses', state.courses);
      notify();
      return { course: updatedCourse, added: true };
    }

    const createdCourse: Course = {
      id: 'course-' + Date.now(),
      name: targetKey,
      level: 'Livre',
      workloadHours: 40,
      monthlyFee: 0,
      durationMonths: 6,
      description: '',
      modules: [trimmedMod],
    };
    state.courses = [...state.courses, createdCourse];
    setStored('courses', state.courses);
    notify();
    return { course: createdCourse, added: true };
  },

  addRoom(roomData: Omit<Room, 'id'>) {
    const newRoom: Room = { ...roomData, id: 'room-' + Date.now() };
    state.rooms = [...state.rooms, newRoom];
    setStored('rooms', state.rooms);
    notify();
  },

  deleteRoom(id: string) {
    trackDeletedId('rooms', id);
    state.rooms = state.rooms.filter((r) => r.id !== id);
    setStored('rooms', state.rooms);
    notify();
  },

  updateRoom(id: string, updates: Partial<Room>) {
    state.rooms = state.rooms.map((r) => (r.id === id ? { ...r, ...updates } : r));
    setStored('rooms', state.rooms);
    notify();
  },

  addTransaction(txData: Omit<Transaction, 'id'>, options?: { skipBalanceUpdate?: boolean }) {
    const targetAccount =
      (txData.contaId && (state.financialAccounts || []).find((a) => a.id === txData.contaId)) ||
      undefined;
    const newTx: Transaction = { ...txData, id: 'tx-' + Date.now() };
    state.transactions = [newTx, ...state.transactions];
    setStored('transactions', state.transactions);

    if (!options?.skipBalanceUpdate && newTx.status === 'Confirmado' && targetAccount) {
      const delta = newTx.type === 'receita' ? newTx.amount : -newTx.amount;
      state.financialAccounts = (state.financialAccounts || []).map((acc) =>
        acc.id === targetAccount.id
          ? { ...acc, saldo: Number(((acc.saldo ?? 0) + delta).toFixed(2)) }
          : acc
      );
      setStored('financialAccounts', state.financialAccounts);
    }

    notify();
    return newTx;
  },

  postMonthlyPayrollToFinance(
    monthRef: string,
    totalAmount: number,
    description: string,
    contaId?: string
  ): { ok: boolean; alreadyPosted?: boolean; transaction?: Transaction } {
    const refTag = `[FOLHA:${monthRef}]`;
    const existing = (state.transactions || []).find(
      (t) => t.type === 'despesa' && (t.description?.includes(refTag) || (t.category === 'Folha de Pagamento' && t.description?.includes(monthRef)))
    );
    if (existing) {
      return { ok: false, alreadyPosted: true, transaction: existing };
    }
    const targetAcc =
      (contaId && (state.financialAccounts || []).find((a) => a.id === contaId)) ||
      (state.financialAccounts || []).find((a) => a.type !== 'cartao_credito');
    const tx = this.addTransaction({
      type: 'despesa',
      category: 'Folha de Pagamento',
      description: `${description} ${refTag}`,
      amount: Number(totalAmount.toFixed(2)),
      date: new Date().toISOString().split('T')[0],
      status: 'Confirmado',
      paymentMethod: 'Transferência / PIX',
      contaId: targetAcc?.id,
    });
    this.addNotification({
      title: 'Folha Lançada no Financeiro',
      message: `Folha ${monthRef} (R$ ${totalAmount.toFixed(2)}) lançada em Despesas.`,
      type: 'success',
      link: '/financeiro',
    });
    return { ok: true, transaction: tx };
  },

  saveAttendance(record: Omit<AttendanceRecord, 'id'>) {
    const existingIndex = state.attendance.findIndex(
      (a) => a.classId === record.classId && a.date === record.date
    );
    if (existingIndex >= 0) {
      state.attendance[existingIndex] = {
        ...state.attendance[existingIndex],
        entries: record.entries,
      };
    } else {
      state.attendance = [
        { ...record, id: 'att-' + Date.now() },
        ...state.attendance,
      ];
    }
    setStored('attendance', state.attendance);
    notify();
  },

  saveGrade(gradeData: Omit<GradeRecord, 'id' | 'finalAverage' | 'status'>) {
    const avg = Number(((gradeData.exam1 * 0.4) + (gradeData.exam2 * 0.4) + (gradeData.activities * 0.2)).toFixed(1));
    const status: GradeRecord['status'] = avg >= 7 ? 'Aprovado' : avg >= 5 ? 'Recuperação' : 'Reprovado';

    const existingIndex = state.grades.findIndex(
      (g) => g.classId === gradeData.classId && g.studentId === gradeData.studentId
    );

    const fullRecord: GradeRecord = {
      ...gradeData,
      id: existingIndex >= 0 ? state.grades[existingIndex].id : 'grd-' + Date.now(),
      finalAverage: avg,
      status,
    };

    if (existingIndex >= 0) {
      state.grades[existingIndex] = fullRecord;
    } else {
      state.grades = [fullRecord, ...state.grades];
    }

    setStored('grades', state.grades);
    notify();
  },

  addLessonLog(logData: Omit<LessonLog, 'id'>) {
    const newLog: LessonLog = { ...logData, id: 'log-' + Date.now() };
    state.lessonLogs = [newLog, ...state.lessonLogs];
    setStored('lessonLogs', state.lessonLogs);
    notify();
  },

  addStudyMaterial(materialData: Omit<StudyMaterial, 'id' | 'uploadDate'>): StudyMaterial {
    const newMat: StudyMaterial = {
      ...materialData,
      id: 'mat-' + Date.now(),
      uploadDate: new Date().toISOString().split('T')[0],
    };
    state.studyMaterials = [newMat, ...state.studyMaterials];
    setStored('studyMaterials', state.studyMaterials);
    this.addNotification({
      title: 'Novo Material de Estudo',
      message: `Novo arquivo "${newMat.title}" adicionado para a turma.`,
      type: 'success',
      link: '/aluno',
    });
    notify();
    return newMat;
  },

  deleteStudyMaterial(id: string) {
    state.studyMaterials = state.studyMaterials.filter((m) => m.id !== id);
    setStored('studyMaterials', state.studyMaterials);
    notify();
  },

  addAnnouncement(annData: Omit<SchoolAnnouncement, 'id' | 'date'>) {
    const newAnn: SchoolAnnouncement = {
      ...annData,
      id: 'ann-' + Date.now(),
      date: new Date().toISOString().split('T')[0],
    };
    state.announcements = [newAnn, ...state.announcements];
    setStored('announcements', state.announcements);
    notify();
  },

  deleteAnnouncement(id: string) {
    state.announcements = state.announcements.filter((a) => a.id !== id);
    setStored('announcements', state.announcements);
    notify();
  },

  addNotification(n: Omit<NotificationItem, 'id' | 'timestamp' | 'read'>) {
    const notif: NotificationItem = {
      ...n,
      id: 'notif-' + Date.now(),
      timestamp: 'Agora mesmo',
      read: false,
    };
    state.notifications = [notif, ...state.notifications];
    setStored('notifications', state.notifications);
    notify();
  },

  markNotificationRead(id: string) {
    state.notifications = state.notifications.map((n) =>
      n.id === id ? { ...n, read: true } : n
    );
    setStored('notifications', state.notifications, true);
    notify();
  },

  clearNotifications() {
    state.notifications = [];
    setStored('notifications', [], true);
    notify();
  },

  createDocumentRequest(studentId: string, studentName: string, docType: string, pickupNotes?: string): DocumentRequest {
    const newReq: DocumentRequest = {
      id: 'dreq-' + Date.now(),
      studentId,
      studentName,
      docType,
      requestDate: new Date().toISOString().split('T')[0],
      status: 'Pendente',
      pickupNotes: pickupNotes || 'Solicitação registrada no sistema.',
    };
    state.documentRequests = [newReq, ...state.documentRequests];
    setStored('documentRequests', state.documentRequests);
    this.addNotification({
      title: 'Nova Solicitação de Documento',
      message: `${studentName} solicitou "${docType}".`,
      type: 'info',
      link: '/secretaria',
    });
    notify();
    return newReq;
  },

  updateDocumentRequestStatus(id: string, status: DocumentRequest['status'], pickupNotes?: string) {
    state.documentRequests = state.documentRequests.map((d) =>
      d.id === id ? { ...d, status, ...(pickupNotes ? { pickupNotes } : {}) } : d
    );
    setStored('documentRequests', state.documentRequests);
    const req = state.documentRequests.find((d) => d.id === id);
    if (req) {
      this.addNotification({
        title: 'Status de Documento Atualizado',
        message: `${req.docType} de ${req.studentName} alterado para "${status}".`,
        type: status === 'Disponível' || status === 'Entregue' ? 'success' : 'info',
        link: '/secretaria',
      });
    }
    notify();
  },

  sendAutomatedNotification(channel: 'WhatsApp' | 'Email', recipientName: string, message: string): NotificationLog {
    const log: NotificationLog = {
      id: 'nlog-' + Date.now(),
      recipientName,
      channel,
      message,
      sentAt: new Date().toISOString(),
      status: 'Entregue',
    };
    state.notificationLogs = [log, ...state.notificationLogs];
    setStored('notificationLogs', state.notificationLogs);
    this.addNotification({
      title: `Disparo via ${channel}`,
      message: `Enviado para ${recipientName}: "${message.slice(0, 40)}..."`,
      type: 'success',
    });
    notify();
    return log;
  },

  addLead(leadData: Omit<Lead, 'id' | 'createdAt' | 'interactions'>): Lead {
    const newLead: Lead = {
      ...leadData,
      id: 'lead-' + Date.now(),
      createdAt: new Date().toISOString(),
      interactions: [],
    };
    state.leads = [newLead, ...state.leads];
    setStored('leads', state.leads);
    this.addNotification({
      title: 'Novo Lead Comercial',
      message: `${newLead.name} (${newLead.courseOfInterest}) adicionado ao funil.`,
      type: 'info',
      link: '/comercial',
    });

    notify();
    return newLead;
  },

  updateLead(id: string, updates: Partial<Lead>) {
    state.leads = state.leads.map((l) => (l.id === id ? { ...l, ...updates } : l));
    setStored('leads', state.leads);
    notify();
  },

  updateLeadStage(id: string, stage: LeadStage) {
    state.leads = state.leads.map((l) => (l.id === id ? { ...l, stage } : l));
    setStored('leads', state.leads);
    notify();
  },

  addLeadInteraction(leadId: string, interaction: Omit<LeadInteraction, 'id'>) {
    const inter: LeadInteraction = {
      ...interaction,
      id: 'inter-' + Date.now(),
    };
    state.leads = state.leads.map((l) =>
      l.id === leadId ? { ...l, interactions: [inter, ...l.interactions] } : l
    );
    setStored('leads', state.leads);
    notify();
  },

  convertLeadToStudent(
    leadId: string,
    classId: string,
    closingData?: {
      closedValue?: number;
      splits?: SaleParticipantSplit[];
      closedBy?: string;
    }
  ): Student | null {
    const lead = state.leads.find((l) => l.id === leadId);
    const cls = state.classes.find((c) => c.id === classId);
    const course = cls ? state.courses.find((co) => co.id === cls.courseId) : null;
    if (!lead || !cls || !course) return null;

    const baseClosedVal =
      typeof closingData?.closedValue === 'number' && closingData.closedValue > 0
        ? closingData.closedValue
        : lead.closedValue || lead.estimatedValue || course.monthlyFee * (course.durationMonths || 12);

    const normalizedSplits: SaleParticipantSplit[] | undefined =
      closingData?.splits && closingData.splits.length > 0
        ? closingData.splits.map((s) => {
            const pct =
              s.computedPercent ??
              (s.shareType === 'percent'
                ? s.value
                : baseClosedVal > 0
                ? Number(((s.value / baseClosedVal) * 100).toFixed(2))
                : 0);
            const amt =
              s.computedAmount ??
              (s.shareType === 'amount'
                ? s.value
                : Number(((baseClosedVal * pct) / 100).toFixed(2)));
            return {
              ...s,
              computedPercent: pct,
              computedAmount: amt,
            };
          })
        : undefined;

    const primarySellerName =
      normalizedSplits && normalizedSplits.length > 0
        ? normalizedSplits.map((s) => s.name).join(' / ')
        : lead.assignedTo || state.currentUser?.name || 'Equipe Comercial';

    const student = this.addStudent(
      {
        name: lead.name,
        cpf: '',
        rg: '',
        birthDate: '',
        gender: 'Outro',
        email: lead.email || '',
        phone: lead.phone || '',
        address: {
          street: '',
          number: '',
          neighborhood: '',
          city: state.schoolInfo?.city || '',
          state: state.schoolInfo?.state || '',
          zip: '',
        },
        parent: {
          name: lead.name,
          cpf: '',
          relationship: 'Próprio',
          phone: lead.phone || '',
          email: lead.email || '',
          isFinancialResponsible: true,
        },
        classId: cls.id,
        className: cls.name,
        courseId: course.id,
        courseName: course.name,
        enrollmentDate: new Date().toISOString().split('T')[0],
        monthlyFee: course.monthlyFee,
        dueDay: 10,
        status: 'Ativo',
        notes: `Convertido do funil comercial em ${new Date().toLocaleDateString('pt-BR')}. PENDENTE: completar CPF/endereço antes da assinatura do contrato.`,
        documents: [],
      },
      {
        sellerName: primarySellerName,
        saleSplits: normalizedSplits,
        leadId: lead.id,
        totalAmountOverride: baseClosedVal > 0 ? baseClosedVal : undefined,
      }
    );

    const todayStr = new Date().toISOString().split('T')[0];
    const closedBy = closingData?.closedBy || state.currentUser?.name || primarySellerName;
    const splitSummary = normalizedSplits
      ? normalizedSplits
          .map(
            (s) =>
              `${s.name} (${(s.computedPercent ?? 0).toFixed(1)}% / R$ ${(s.computedAmount ?? 0).toFixed(2)})`
          )
          .join(', ')
      : primarySellerName;

    const closingInteraction: LeadInteraction = {
      id: 'inter-' + Date.now(),
      date: new Date().toISOString().replace('T', ' ').slice(0, 16),
      type: 'Visita Presencial',
      notes: `Matrícula Fechada (Ganho) na turma ${cls.name}. Valor: R$ ${baseClosedVal.toFixed(2)}. Envolvidos: ${splitSummary}.`,
      user: closedBy,
    };

    state.leads = state.leads.map((l) =>
      l.id === leadId
        ? {
            ...l,
            stage: 'matriculado' as LeadStage,
            convertedStudentId: student.id,
            assignedTo: normalizedSplits?.[0]?.name || l.assignedTo,
            closingSplits: normalizedSplits || l.closingSplits,
            closedValue: baseClosedVal,
            closedAt: todayStr,
            closedBy,
            interactions: [closingInteraction, ...l.interactions],
          }
        : l
    );
    setStored('leads', state.leads);

    this.addNotification({
      title: 'Lead Convertido em Matrícula!',
      message: `${lead.name} agora é aluno(a) na turma ${cls.name}.`,
      type: 'success',
      link: '/comercial',
    });

    notify();
    return student;
  },

  closeLeadAsWon(
    leadId: string,
    closingData: {
      closedValue: number;
      splits: SaleParticipantSplit[];
      closedBy?: string;
      enrollNow?: boolean;
      classId?: string;
    }
  ): Student | null {
    const lead = state.leads.find((l) => l.id === leadId);
    if (!lead) return null;

    if (closingData.enrollNow && closingData.classId && !lead.convertedStudentId) {
      return this.convertLeadToStudent(leadId, closingData.classId, {
        closedValue: closingData.closedValue,
        splits: closingData.splits,
        closedBy: closingData.closedBy,
      });
    }

    const baseClosedVal = Number((closingData.closedValue || 0).toFixed(2));
    const normalizedSplits: SaleParticipantSplit[] = closingData.splits.map((s) => {
      const pct =
        s.computedPercent ??
        (s.shareType === 'percent'
          ? s.value
          : baseClosedVal > 0
          ? Number(((s.value / baseClosedVal) * 100).toFixed(2))
          : 0);
      const amt =
        s.computedAmount ??
        (s.shareType === 'amount'
          ? s.value
          : Number(((baseClosedVal * pct) / 100).toFixed(2)));
      return {
        ...s,
        computedPercent: pct,
        computedAmount: amt,
      };
    });

    const sellerLabel = normalizedSplits.map((s) => s.name).join(' / ') || lead.assignedTo;
    const closedBy = closingData.closedBy || state.currentUser?.name || sellerLabel;
    const todayStr = lead.closedAt || new Date().toISOString().split('T')[0];

    const splitSummary = normalizedSplits
      .map(
        (s) =>
          `${s.name} (${(s.computedPercent ?? 0).toFixed(1)}% / R$ ${(s.computedAmount ?? 0).toFixed(2)})`
      )
      .join(', ');

    const closingInteraction: LeadInteraction = {
      id: 'inter-' + Date.now(),
      date: new Date().toISOString().replace('T', ' ').slice(0, 16),
      type: 'Visita Presencial',
      notes: `${lead.stage === 'matriculado' ? 'Divisão de Venda Atualizada' : 'Venda Fechada (Ganho)'}. Valor: R$ ${baseClosedVal.toFixed(2)}. Envolvidos: ${splitSummary}.`,
      user: closedBy,
    };

    state.leads = state.leads.map((l) =>
      l.id === leadId
        ? {
            ...l,
            stage: 'matriculado' as LeadStage,
            assignedTo: normalizedSplits[0]?.name || l.assignedTo,
            closingSplits: normalizedSplits,
            closedValue: baseClosedVal,
            closedAt: todayStr,
            closedBy,
            interactions: [closingInteraction, ...l.interactions],
          }
        : l
    );
    setStored('leads', state.leads);

    // Sync any linked contract with the updated split and seller names
    let contractsChanged = false;
    state.contracts = (state.contracts || []).map((c) => {
      if (
        c.status !== 'Cancelado' &&
        (c.leadId === leadId || (lead.convertedStudentId && c.studentId === lead.convertedStudentId))
      ) {
        contractsChanged = true;
        return {
          ...c,
          sellerName: sellerLabel,
          saleSplits: normalizedSplits,
          leadId: c.leadId || leadId,
          totalAmount: baseClosedVal > 0 ? baseClosedVal : c.totalAmount,
        };
      }
      return c;
    });
    if (contractsChanged) {
      setStored('contracts', state.contracts);
    }

    this.addNotification({
      title: 'Fechamento Comercial Registrado!',
      message: `${lead.name} fechado por ${splitSummary}.`,
      type: 'success',
      link: '/comercial',
    });

    notify();
    return null;
  },

  addCampaign(campData: Omit<MarketingCampaign, 'id'>): MarketingCampaign {
    const camp: MarketingCampaign = {
      ...campData,
      id: 'camp-' + Date.now(),
    };
    state.campaigns = [camp, ...state.campaigns];
    setStored('campaigns', state.campaigns);
    this.addNotification({
      title: 'Nova Campanha de Marketing',
      message: `Campanha "${camp.name}" criada com sucesso.`,
      type: 'info',
      link: '/marketing',
    });
    notify();
    return camp;
  },

  updateCampaign(id: string, updates: Partial<MarketingCampaign>) {
    state.campaigns = state.campaigns.map((c) => (c.id === id ? { ...c, ...updates } : c));
    setStored('campaigns', state.campaigns);
    notify();
  },

  addOccurrence(occData: Omit<PedagogicalOccurrence, 'id'>): PedagogicalOccurrence {
    const occ: PedagogicalOccurrence = {
      ...occData,
      id: 'occ-' + Date.now(),
    };
    state.occurrences = [occ, ...state.occurrences];
    setStored('occurrences', state.occurrences);
    this.addNotification({
      title: `Ocorrência Pedagógica: ${occ.type}`,
      message: `${occ.studentName} (${occ.className}) - ${occ.title}`,
      type: occ.type === 'Elogio' ? 'success' : 'warning',
      link: '/professores',
    });
    notify();
    return occ;
  },

  deleteOccurrence(id: string) {
    state.occurrences = state.occurrences.filter((o) => o.id !== id);
    setStored('occurrences', state.occurrences);
    notify();
  },

  addSubject(subjData: Omit<CourseSubject, 'id'>): CourseSubject {
    const subj: CourseSubject = {
      ...subjData,
      id: 'subj-' + Date.now(),
    };
    state.subjects = [...state.subjects, subj];
    setStored('subjects', state.subjects);
    this.addNotification({
      title: 'Matéria Adicionada',
      message: `Disciplina "${subj.name}" vinculada ao curso.`,
      type: 'info',
      link: '/professores',
    });
    notify();
    return subj;
  },

  updateSubject(id: string, updates: Partial<CourseSubject>) {
    state.subjects = state.subjects.map((s) => (s.id === id ? { ...s, ...updates } : s));
    setStored('subjects', state.subjects);
    notify();
  },

  deleteSubject(id: string) {
    state.subjects = state.subjects.filter((s) => s.id !== id);
    setStored('subjects', state.subjects);
    notify();
  },

  addAssignment(asgData: Omit<CourseAssignment, 'id' | 'createdAt'>): CourseAssignment {
    const asg: CourseAssignment = {
      ...asgData,
      id: 'asg-' + Date.now(),
      createdAt: new Date().toISOString(),
    };
    state.assignments = [asg, ...state.assignments];
    setStored('assignments', state.assignments);
    this.addNotification({
      title: 'Novo Exercício Publicado',
      message: `${asg.className}: ${asg.title} (Entrega: ${asg.dueDate})`,
      type: 'info',
      link: '/professores',
    });
    notify();
    return asg;
  },

  updateAssignment(id: string, updates: Partial<CourseAssignment>) {
    state.assignments = state.assignments.map((a) => (a.id === id ? { ...a, ...updates } : a));
    setStored('assignments', state.assignments);
    notify();
  },

  deleteAssignment(id: string) {
    state.assignments = state.assignments.filter((a) => a.id !== id);
    setStored('assignments', state.assignments);
    notify();
  },

  submitAssignment(subData: Omit<StudentSubmission, 'id' | 'submittedAt' | 'status'>): StudentSubmission {
    const sub: StudentSubmission = {
      ...subData,
      id: 'sub-' + Date.now(),
      submittedAt: new Date().toISOString(),
      status: 'Pendente',
    };
    state.submissions = [sub, ...state.submissions];
    setStored('submissions', state.submissions);
    this.addNotification({
      title: 'Exercício Entregue por Aluno',
      message: `${sub.studentName} entregou a tarefa "${sub.assignmentTitle}".`,
      type: 'success',
      link: '/professores',
    });
    notify();
    return sub;
  },

  gradeSubmission(submissionId: string, score: number, teacherFeedback: string, evaluatedBy: string) {
    state.submissions = state.submissions.map((sub) => {
      if (sub.id === submissionId) {
        return {
          ...sub,
          score,
          teacherFeedback,
          evaluatedBy,
          evaluatedAt: new Date().toISOString(),
          status: 'Corrigido',
        };
      }
      return sub;
    });
    setStored('submissions', state.submissions);
    const sub = state.submissions.find((s) => s.id === submissionId);
    if (sub) {
      this.addNotification({
        title: 'Exercício Corrigido',
        message: `Nota ${score.toFixed(1)} atribuída para ${sub.studentName} na tarefa "${sub.assignmentTitle}".`,
        type: 'success',
        link: '/aluno',
      });
    }
    notify();
  },

  createContractDoc(data: Omit<ContractDocument, 'id' | 'hashValidation'>): ContractDocument {
    const id = 'ct-doc-' + Date.now();
    const doc: ContractDocument = {
      ...data,
      id,
      hashValidation: 'SHA256:calculando...',
    };
    state.contractDocs = [doc, ...state.contractDocs];
    setStored('contractDocs', state.contractDocs);
    notify();

    computeSha256Hex(JSON.stringify({ id, ...data })).then((hex) => {
      const realHash = `SHA256:${hex}`;
      state.contractDocs = state.contractDocs.map((d) =>
        d.id === id ? { ...d, hashValidation: realHash } : d
      );
      setStored('contractDocs', state.contractDocs);
      notify();
    }).catch(() => {});

    return doc;
  },

  signContractDoc(id: string, signatureDataUrl: string, signedByName: string) {
    const signedAt = new Date().toISOString();

    state.contracts = state.contracts.map((c) => {
      if (c.id === id) {
        return {
          ...c,
          status: 'Assinado',
          signatureDataUrl,
          signedByName,
          signedAt,
        };
      }
      return c;
    });
    setStored('contracts', state.contracts);

    state.contractDocs = state.contractDocs.map((doc) => {
      if (doc.id === id) {
        return {
          ...doc,
          status: 'Assinado',
          signatureDataUrl,
          signedByName,
          signedAt,
        };
      }
      return doc;
    });
    setStored('contractDocs', state.contractDocs);

    const targetContract = state.contracts.find((c) => c.id === id);
    const targetDoc = state.contractDocs.find((d) => d.id === id);
    const digestPayload = JSON.stringify({
      id,
      contractNumber: targetContract?.contractNumber || id,
      renderedText: targetContract?.renderedText || '',
      signedByName,
      signedAt,
      sigLength: signatureDataUrl.length,
      sigSample: signatureDataUrl.slice(0, 128),
    });

    computeSha256Hex(digestPayload)
      .then((hex) => {
        const realHash = `SHA256:${hex}`;
        if (targetContract && !targetContract.hashValidation) {
          state.contracts = state.contracts.map((c) =>
            c.id === id ? { ...c, hashValidation: realHash } : c
          );
          setStored('contracts', state.contracts);
        }
        if (targetDoc && (!targetDoc.hashValidation || targetDoc.hashValidation.includes('calculando'))) {
          state.contractDocs = state.contractDocs.map((d) =>
            d.id === id ? { ...d, hashValidation: realHash } : d
          );
          setStored('contractDocs', state.contractDocs);
        }
        notify();
      })
      .catch(() => {});

    this.addNotification({
      title: 'Contrato Assinado Digitalmente',
      message: `Contrato de matrícula formalizado por ${signedByName}.`,
      type: 'success',
      link: '/adm',
    });
    notify();
  },

  saveFinancialAccount(account: FinancialAccount) {
    const existing = [...(state.financialAccounts || [])];
    const index = existing.findIndex((c) => c.id === account.id);
    const normalized: FinancialAccount = {
      ...account,
      label: account.label || account.name || account.nome || '',
      name: account.label || account.name || account.nome || '',
      nome: account.label || account.name || account.nome || '',
      institution: account.institution || account.banco || '',
      banco: account.institution || account.banco || '',
      saldo: account.saldo ?? account.initialBalance ?? 0,
      initialBalance: account.initialBalance ?? account.saldo ?? 0,
    };

    if (index >= 0) {
      existing[index] = normalized;
    } else {
      existing.push(normalized);
    }
    state.financialAccounts = existing;
    setStored('financialAccounts', existing);
    this.addNotification({
      title: 'Conta Salva',
      message: `Conta "${normalized.nome}" configurada com sucesso.`,
      type: 'success',
    });
    notify();
  },

  removeFinancialAccount(id: string) {
    trackDeletedId('financialAccounts', id);
    state.financialAccounts = (state.financialAccounts || []).filter((c) => c.id !== id);
    setStored('financialAccounts', state.financialAccounts);
    this.addNotification({
      title: 'Conta Removida',
      message: 'A conta financeira foi removida.',
      type: 'info',
    });
    notify();
  },

  savePlanoConta(item: PlanoContaItem) {
    const existing = [...(state.planoContas || [])];
    const idx = existing.findIndex((p) => p.codigo === item.codigo);
    if (idx >= 0) {
      existing[idx] = item;
    } else {
      existing.push(item);
    }
    // Keep sorted by code
    existing.sort((a, b) => a.codigo.localeCompare(b.codigo, undefined, { numeric: true }));
    state.planoContas = existing;
    setStored('planoContas', existing);
    notify();
  },

  deletePlanoConta(codigo: string) {
    // Check for child accounts
    const hasChildren = (state.planoContas || []).some((p) => p.codigo !== codigo && p.codigo.startsWith(codigo + '.'));
    if (hasChildren) {
      throw new Error(`Não é possível excluir a conta ${codigo} pois ela possui subcontas subordinadas.`);
    }
    state.planoContas = (state.planoContas || []).filter((p) => p.codigo !== codigo);
    setStored('planoContas', state.planoContas);
    notify();
  },

  saveMetaFinanceira(meta: MetaFinanceira) {
    const existing = [...(state.metasFinanceiras || [])];
    const idx = existing.findIndex((m) => m.periodo === meta.periodo);
    if (idx >= 0) {
      existing[idx] = meta;
    } else {
      existing.push(meta);
    }
    state.metasFinanceiras = existing;
    setStored('metasFinanceiras', existing);
    notify();
  },

  saveContractTemplate(template: ContractTemplate, changeSummary?: string) {
    const existing = [...(state.contractTemplates || [])];
    const idx = existing.findIndex((t) => t.id === template.id);
    const updatedTemplate: ContractTemplate = {
      ...template,
      version: (template.version || 1) + (idx >= 0 ? 1 : 0),
      updatedAt: new Date().toISOString(),
    };
    if (updatedTemplate.isDefault) {
      for (let i = 0; i < existing.length; i++) {
        existing[i] = { ...existing[i], isDefault: false };
      }
    } else if (existing.length === 0) {
      updatedTemplate.isDefault = true;
    }
    if (idx >= 0) {
      existing[idx] = updatedTemplate;
    } else {
      existing.unshift(updatedTemplate);
    }
    if (!existing.some((t) => t.isDefault) && existing.length > 0) {
      existing[0] = { ...existing[0], isDefault: true };
    }
    state.contractTemplates = existing;
    setStored('contractTemplates', existing);

    // Save version history
    const versions = [...(state.contractTemplateVersions || [])];
    const newVersion: ContractTemplateVersion = {
      id: 'ver-' + Date.now(),
      templateId: updatedTemplate.id,
      version: updatedTemplate.version,
      title: updatedTemplate.title,
      presentationText: updatedTemplate.presentationText,
      clauses: updatedTemplate.clauses,
      includeFichaMatricula: updatedTemplate.includeFichaMatricula,
      headerSubtitle: updatedTemplate.headerSubtitle,
      fichaStudentSectionTitle: updatedTemplate.fichaStudentSectionTitle,
      fichaCourseSectionTitle: updatedTemplate.fichaCourseSectionTitle,
      fichaPaymentSectionTitle: updatedTemplate.fichaPaymentSectionTitle,
      paymentNotesText: updatedTemplate.paymentNotesText,
      closingNoteText: updatedTemplate.closingNoteText,
      savedAt: new Date().toISOString(),
      savedBy: updatedTemplate.updatedBy || 'Administrador',
      changeSummary: changeSummary || 'Atualização do modelo contratual.',
    };
    versions.unshift(newVersion);
    state.contractTemplateVersions = versions;
    setStored('contractTemplateVersions', versions);

    notify();
    return updatedTemplate;
  },

  setDefaultContractTemplate(id: string) {
    const existing = [...(state.contractTemplates || [])];
    if (!existing.some((t) => t.id === id)) return;
    state.contractTemplates = existing.map((t) => ({
      ...t,
      isDefault: t.id === id,
    }));
    setStored('contractTemplates', state.contractTemplates);
    notify();
  },

  deleteContractTemplate(id: string) {
    const existing = [...(state.contractTemplates || [])];
    const target = existing.find((t) => t.id === id);
    if (!target) return;
    if (existing.length <= 1) {
      throw new Error('O sistema precisa manter ao menos um modelo de contrato ativo.');
    }
    if (target.id === 'tmpl-padrao' || target.isDefault) {
      throw new Error('O modelo padrão do sistema não pode ser excluído.');
    }
    state.contractTemplates = existing.filter((t) => t.id !== id);
    setStored('contractTemplates', state.contractTemplates);
    notify();
  },

  restoreOfficialDefaultTemplate() {
    const official = INITIAL_CONTRACT_TEMPLATES[0];
    if (!official) return;
    const existing = [...(state.contractTemplates || [])];
    const idx = existing.findIndex((t) => t.id === official.id);
    const nextVersion = idx >= 0 ? (existing[idx].version || 1) + 1 : official.version;
    const restored: ContractTemplate = {
      ...official,
      clauses: official.clauses.map((c) => ({ ...c })),
      isDefault: true,
      version: nextVersion,
      updatedAt: new Date().toISOString(),
      updatedBy: state.currentUser?.name || 'Administração',
    };
    for (let i = 0; i < existing.length; i++) {
      existing[i] = { ...existing[i], isDefault: false };
    }
    if (idx >= 0) {
      existing[idx] = restored;
    } else {
      existing.unshift(restored);
    }
    state.contractTemplates = existing;
    setStored('contractTemplates', existing);
    notify();
    return restored;
  },

  saveSchoolRepresentative(rep: SchoolRepresentative) {
    const existing = [...(state.schoolRepresentatives || [])];
    const idx = existing.findIndex((r) => r.id === rep.id);
    if (rep.isDefault) {
      for (let i = 0; i < existing.length; i++) {
        existing[i] = { ...existing[i], isDefault: existing[i].id === rep.id };
      }
    }
    if (idx >= 0) {
      existing[idx] = rep;
    } else {
      existing.push(rep);
    }
    state.schoolRepresentatives = existing;
    setStored('schoolRepresentatives', existing);
    notify();
  },

  deleteSchoolRepresentative(id: string) {
    state.schoolRepresentatives = (state.schoolRepresentatives || []).filter((r) => r.id !== id);
    setStored('schoolRepresentatives', state.schoolRepresentatives);
    notify();
  },

  saveDefaultWitness(witness: DefaultWitness) {
    const existing = [...(state.defaultWitnesses || [])];
    const idx = existing.findIndex((w) => w.id === witness.id);
    if (idx >= 0) {
      existing[idx] = witness;
    } else {
      existing.push({ ...witness, createdAt: witness.createdAt || new Date().toISOString() });
    }
    state.defaultWitnesses = existing;
    setStored('defaultWitnesses', existing);
    notify();
  },

  deleteDefaultWitness(id: string) {
    state.defaultWitnesses = (state.defaultWitnesses || []).filter((w) => w.id !== id);
    setStored('defaultWitnesses', state.defaultWitnesses);
    notify();
  },

  randomizeDefaultWitnesses(): DefaultWitness[] {
    const generated = generateRandomWitnesses(2);
    const preservedNonDefault = (state.defaultWitnesses || []).filter((w) => !w.isDefault);
    state.defaultWitnesses = [...generated, ...preservedNonDefault];
    setStored('defaultWitnesses', state.defaultWitnesses);
    notify();
    return generated;
  },

  saveContract(contract: Contract) {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contract.id);
    if (idx >= 0) {
      const current = existing[idx];
      if (current.isLockedSigned && !current.manualSigned) {
        // Documento assinado via GUIE SIGN é imutável: apenas logs de e-mail podem ser atualizados
        const nextWithEmailsOnly: Contract = {
          ...current,
          guieSign: contract.guieSign
            ? {
                ...(current.guieSign || contract.guieSign),
                emailLogs: contract.guieSign.emailLogs,
              }
            : current.guieSign,
        };
        const coreChanged =
          current.renderedText !== contract.renderedText ||
          current.totalAmount !== contract.totalAmount ||
          current.studentName !== contract.studentName ||
          current.signatureDataUrl !== contract.signatureDataUrl;
        if (coreChanged) {
          throw new Error('Contrato já assinado e bloqueado contra edição. Crie uma nova versão para alterar.');
        }
        existing[idx] = nextWithEmailsOnly;
      } else {
        existing[idx] = contract;
      }
    } else {
      if (
        !contract.manualSigned &&
        state.schoolInfo.contractSeqNext &&
        state.schoolInfo.contractSeqNext > 0
      ) {
        const expectedNext = formatSequentialNumber(
          state.schoolInfo.contractSeqPrefix,
          state.schoolInfo.contractSeqNext,
          state.schoolInfo.contractSeqPadding ?? 4
        );
        if (contract.contractNumber === expectedNext) {
          state.schoolInfo = {
            ...state.schoolInfo,
            contractSeqNext: state.schoolInfo.contractSeqNext + 1,
          };
          setStored('schoolInfo', state.schoolInfo);
        }
      }
      existing.unshift({ ...contract, documentVersion: contract.documentVersion || 1 });
    }
    state.contracts = existing;
    setStored('contracts', existing);
    notify();
  },

  updateContractWitnesses(
    contractId: string,
    selectedWitnessIds: string[],
    witnessSnapshots: Contract['witnessSnapshots']
  ) {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx < 0) return;
    if (existing[idx].isLockedSigned) return;
    existing[idx] = {
      ...existing[idx],
      selectedWitnessIds,
      witnessSnapshots,
    };
    state.contracts = existing;
    setStored('contracts', existing);
    notify();
  },

  createNewContractVersion(contractId: string, createdBy = 'Administração'): Contract | undefined {
    const current = (state.contracts || []).find((c) => c.id === contractId);
    if (!current) return undefined;
    const nextVersion = (current.documentVersion || 1) + 1;
    const baseNumber = current.contractNumber.replace(/-V\d+$/i, '');
    const cloned: Contract = {
      ...current,
      id: `ct-${Date.now()}-v${nextVersion}`,
      contractNumber: `${baseNumber}-V${nextVersion}`,
      documentVersion: nextVersion,
      status: 'Pendente',
      isLockedSigned: false,
      signatureDataUrl: undefined,
      signedAt: undefined,
      signedByName: undefined,
      schoolSignatureDataUrl: undefined,
      schoolSignedAt: undefined,
      schoolSignedByName: undefined,
      guieSign: undefined,
      hashValidation: undefined,
      createdAt: new Date().toISOString(),
      createdBy,
      notes: `Nova versão (V${nextVersion}) gerada a partir de ${current.contractNumber}.`,
    };
    state.contracts = [cloned, ...(state.contracts || [])];
    setStored('contracts', state.contracts);
    this.addNotification({
      title: 'Nova Versão do Contrato Gerada',
      message: `${cloned.contractNumber} criado para nova assinatura sem alterar o documento anterior.`,
      type: 'info',
      link: '/financeiro',
    });
    notify();
    return cloned;
  },

  completeGuieSignContract(
    contractId: string,
    record: GuieSignContractRecord,
    signatureDataUrl: string,
    options?: {
      sellerSignatureDataUrl?: string;
      schoolSignatureDataUrl?: string;
      schoolSignedByName?: string;
      witnessSnapshots?: Contract['witnessSnapshots'];
    }
  ): Contract | undefined {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx < 0) return undefined;

    const current = existing[idx];
    if (current.isLockedSigned) {
      throw new Error('Este contrato já foi assinado de forma definitiva.');
    }

    // Strip heavy PDF base64 binaries from localStorage/database_root.json and offload to Google Drive/offlineStorage
    const rawFinalPdfBase64 = record.finalPdfBase64;
    const rawCertPdfBase64 = record.certificatePdfBase64;
    const lightweightRecord: GuieSignContractRecord = {
      ...record,
      finalPdfBase64: undefined,
      certificatePdfBase64: undefined,
    };

    const frozenRenderedText = current.renderedText || resolveContractRenderedText(current);
    const updated: Contract = {
      ...current,
      status: 'Assinado',
      isLockedSigned: true,
      renderedText: frozenRenderedText || current.renderedText,
      documentVersion: record.version || current.documentVersion || 1,
      signatureDataUrl,
      signedAt: record.completedAt,
      signedByName: record.signerName,
      sellerSignatureDataUrl: options?.sellerSignatureDataUrl || current.sellerSignatureDataUrl,
      schoolSignatureDataUrl: options?.schoolSignatureDataUrl || current.schoolSignatureDataUrl,
      schoolSignedByName: options?.schoolSignedByName || current.schoolSignedByName,
      schoolSignedAt:
        options?.schoolSignatureDataUrl && !current.schoolSignedAt ? record.completedAt : current.schoolSignedAt,
      witnessSnapshots: options?.witnessSnapshots || current.witnessSnapshots,
      hashValidation: `SHA256:${record.finalPdfHash}`,
      guieSign: lightweightRecord,
    };

    existing[idx] = updated;
    state.contracts = existing;
    setStored('contracts', existing);

    const safeNum = (updated.contractNumber || contractId).replace(/[^a-zA-Z0-9_-]/g, '_');
    if (rawFinalPdfBase64) {
      saveMediaOfflineFirst(`data:application/pdf;base64,${rawFinalPdfBase64}`, 'contratos', {
        customName: `Contrato_${safeNum}_Assinado_${record.verificationCode}.pdf`,
      })
        .then((saved) => {
          if (!saved?.success) return;
          state.contracts = (state.contracts || []).map((c) =>
            c.id === contractId && c.guieSign
              ? {
                  ...c,
                  guieSign: {
                    ...c.guieSign,
                    finalPdfUrl: saved.url || saved.localRef,
                    finalPdfDriveFileId: saved.driveFileId,
                  },
                }
              : c
          );
          setStored('contracts', state.contracts);
          notify();
        })
        .catch(() => {});
    }

    if (rawCertPdfBase64) {
      saveMediaOfflineFirst(`data:application/pdf;base64,${rawCertPdfBase64}`, 'contratos', {
        customName: `Certificado_GUIE_SIGN_${record.verificationCode}.pdf`,
      })
        .then((saved) => {
          if (!saved?.success) return;
          state.contracts = (state.contracts || []).map((c) =>
            c.id === contractId && c.guieSign
              ? {
                  ...c,
                  guieSign: {
                    ...c.guieSign,
                    certificatePdfUrl: saved.url || saved.localRef,
                    certificatePdfDriveFileId: saved.driveFileId,
                  },
                }
              : c
          );
          setStored('contracts', state.contracts);
          notify();
        })
        .catch(() => {});
    }

    this.addNotification({
      title: 'Contrato Assinado via GUIE SIGN',
      message: `${updated.contractNumber} (${record.signerName}) autenticado com código ${record.verificationCode}.`,
      type: 'success',
      link: '/adm',
    });
    notify();
    return updated;
  },

  updateGuieSignEmailLogs(contractId: string, emailLogs: GuieSignEmailLog[]) {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx >= 0 && existing[idx].guieSign) {
      existing[idx] = {
        ...existing[idx],
        guieSign: {
          ...existing[idx].guieSign!,
          emailLogs,
        },
      };
      state.contracts = existing;
      setStored('contracts', existing);
    }

    const audits = [...(state.guieSignAudits || [])];
    const operationId = existing[idx]?.guieSign?.operationId;
    if (operationId) {
      const aIdx = audits.findIndex((a) => a.operationId === operationId);
      if (aIdx >= 0) {
        audits[aIdx] = {
          ...audits[aIdx],
          emailLogs,
          updatedAt: new Date().toISOString(),
        };
        state.guieSignAudits = audits;
        setStored('guieSignAudits', audits);
      }
    }
    notify();
  },

  saveGuieSignAudit(entry: GuieSignAuditEntry) {
    // Avoid duplicating oversized base64 biometric photos inside audit history when already stored on contract
    const sanitizedEntry: GuieSignAuditEntry = {
      ...entry,
      photoDataUrl:
        entry.status === 'concluido' && entry.photoDataUrl && entry.photoDataUrl.length > 150000
          ? undefined
          : entry.photoDataUrl,
      signatureDataUrl:
        entry.status === 'concluido' && entry.signatureDataUrl && entry.signatureDataUrl.length > 150000
          ? undefined
          : entry.signatureDataUrl,
    };

    const audits = [...(state.guieSignAudits || [])];
    const idx = audits.findIndex((a) => a.operationId === sanitizedEntry.operationId || a.id === sanitizedEntry.id);
    if (idx >= 0) {
      const prev = audits[idx];
      if (prev.status === 'concluido') {
        // Histórico concluído é imutável; permite apenas atualizar logs de disparo de e-mail
        audits[idx] = {
          ...prev,
          emailLogs: sanitizedEntry.emailLogs || prev.emailLogs,
          updatedAt: new Date().toISOString(),
        };
      } else {
        audits[idx] = { ...prev, ...sanitizedEntry, updatedAt: new Date().toISOString() };
      }
    } else {
      audits.unshift(sanitizedEntry);
    }
    state.guieSignAudits = audits;
    setStored('guieSignAudits', audits);
    notify();
  },

  signContractClient(contractId: string, signatureDataUrl: string, signedByName: string) {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx >= 0) {
      const target = existing[idx];
      if (target.isLockedSigned) return;
      const isSchoolSigned = !!target.schoolSignatureDataUrl;
      const nextStatus = isSchoolSigned ? 'Assinado' : 'Pendente';
      const updated: Contract = {
        ...target,
        renderedText:
          nextStatus === 'Assinado'
            ? target.renderedText || resolveContractRenderedText(target)
            : target.renderedText,
        signatureDataUrl,
        signedAt: new Date().toISOString(),
        signedByName,
        status: nextStatus,
      };
      existing[idx] = updated;
      state.contracts = existing;
      setStored('contracts', existing);
      notify();
    }
  },

  signContractSchool(contractId: string, signatureDataUrl: string, schoolSignedByName: string) {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx >= 0) {
      const target = existing[idx];
      const isClientSigned = !!target.signatureDataUrl;
      const nextStatus = isClientSigned ? 'Assinado' : 'Pendente';
      const updated: Contract = {
        ...target,
        renderedText:
          nextStatus === 'Assinado'
            ? target.renderedText || resolveContractRenderedText(target)
            : target.renderedText,
        schoolSignatureDataUrl: signatureDataUrl,
        schoolSignedAt: new Date().toISOString(),
        schoolSignedByName,
        status: nextStatus,
      };
      existing[idx] = updated;
      state.contracts = existing;
      setStored('contracts', existing);
      notify();
    }
  },

  cancelContract(contractId: string) {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx >= 0) {
      if (existing[idx].isLockedSigned) {
        throw new Error('Contrato já autenticado pelo GUIE SIGN. Gere uma nova versão para substituí-lo.');
      }
      existing[idx] = {
        ...existing[idx],
        status: 'Cancelado',
      };
      state.contracts = existing;
      setStored('contracts', existing);
      notify();
    }
  },

  addEvent(event: Omit<SchoolCalendarEvent, 'id'>): SchoolCalendarEvent {
    const newEvent: SchoolCalendarEvent = {
      ...event,
      id: `evt-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      createdAt: new Date().toISOString(),
    };
    state.events = [newEvent, ...(state.events || [])];
    setStored('events', state.events);
    notify();
    return newEvent;
  },

  updateEvent(id: string, updates: Partial<SchoolCalendarEvent>) {
    state.events = (state.events || []).map((e) => (e.id === id ? { ...e, ...updates } : e));
    setStored('events', state.events);
    notify();
  },

  deleteEvent(id: string) {
    state.events = (state.events || []).filter((e) => e.id !== id);
    setStored('events', state.events);
    notify();
  },

  addColaborador(data: Omit<Colaborador, 'id'>): Colaborador {
    const colabId = `colab-${Date.now()}`;
    let linkedTeacherId = data.teacherId;

    if (isProfessorLike(data) && !linkedTeacherId) {
      const existingTeacher = (state.teachers || []).find(
        (t) =>
          (data.email && t.email && t.email.toLowerCase() === data.email.toLowerCase()) ||
          t.name.trim().toLowerCase() === data.name.trim().toLowerCase()
      );
      if (existingTeacher) {
        linkedTeacherId = existingTeacher.id;
      } else {
        const newTeacher: Teacher = {
          id: `teacher-${Date.now()}`,
          name: data.name,
          email: data.email || '',
          phone: data.phone || '',
          specialty: data.jobTitle || 'Docente',
        };
        state.teachers = [...(state.teachers || []), newTeacher];
        setStored('teachers', state.teachers);
        linkedTeacherId = newTeacher.id;
      }
    }

    const newColab: Colaborador = {
      ...data,
      id: colabId,
      teacherId: linkedTeacherId,
    };
    state.colaboradores = [newColab, ...(state.colaboradores || [])];
    setStored('colaboradores', state.colaboradores);
    this.addNotification({
      title: 'Novo Colaborador Cadastrado',
      message: `${newColab.name} foi adicionado(a) como ${newColab.jobTitle}.${linkedTeacherId ? ' Disponível automaticamente para turmas!' : ''}`,
      type: 'success',
      link: '/rh',
    });
    notify();
    return newColab;
  },

  updateColaborador(id: string, updates: Partial<Colaborador>) {
    const current = (state.colaboradores || []).find((c) => c.id === id);
    if (!current) return;
    const merged: Colaborador = { ...current, ...updates };

    if (isProfessorLike(merged) && merged.status !== 'Desligado') {
      if (merged.teacherId) {
        state.teachers = (state.teachers || []).map((t) =>
          t.id === merged.teacherId
            ? {
                ...t,
                name: merged.name,
                email: merged.email || t.email,
                phone: merged.phone || t.phone,
                specialty: merged.jobTitle || t.specialty,
              }
            : t
        );
        setStored('teachers', state.teachers);
      } else {
        const newTeacher: Teacher = {
          id: `teacher-${Date.now()}`,
          name: merged.name,
          email: merged.email || '',
          phone: merged.phone || '',
          specialty: merged.jobTitle || 'Docente',
        };
        state.teachers = [...(state.teachers || []), newTeacher];
        setStored('teachers', state.teachers);
        merged.teacherId = newTeacher.id;
      }
    }

    state.colaboradores = (state.colaboradores || []).map((c) => (c.id === id ? merged : c));
    setStored('colaboradores', state.colaboradores);
    notify();
  },

  deleteColaborador(id: string) {
    trackDeletedId('colaboradores', id);
    state.colaboradores = (state.colaboradores || []).filter((c) => c.id !== id);
    setStored('colaboradores', state.colaboradores);
    notify();
  },

  iniciarPontoTurma(
    colaboradorId: string,
    colaboradorNome: string,
    classId: string,
    className: string,
    startTime: string,
    expectedEndTime: string
  ): PontoRecord {
    const today = new Date().toISOString().split('T')[0];
    const newPonto: PontoRecord = {
      id: `ponto-${Date.now()}`,
      colaboradorId,
      colaboradorNome,
      date: today,
      tipo: 'aula_turma',
      classId,
      className,
      startTime,
      expectedEndTime,
      realEndTime: undefined,
      durationMinutes: 0,
      status: 'em_andamento',
      discountMinutes: 0,
    };
    state.pontos = [newPonto, ...(state.pontos || [])];
    setStored('pontos', state.pontos);
    this.addNotification({
      title: 'Ponto de Aula Aberto',
      message: `${colaboradorNome} iniciou a aula de ${className} às ${startTime}.`,
      type: 'info',
      link: '/rh',
    });
    notify();
    return newPonto;
  },

  finalizarPontoTurma(pontoId: string, realEndTime: string): PontoRecord | undefined {
    const existing = [...(state.pontos || [])];
    const idx = existing.findIndex((p) => p.id === pontoId);
    if (idx >= 0) {
      const p = existing[idx];
      const [startH, startM] = p.startTime.split(':').map(Number);
      const [endH, endM] = realEndTime.split(':').map(Number);
      const totalMin = Math.max(0, (endH * 60 + endM) - (startH * 60 + startM));

      const updated: PontoRecord = {
        ...p,
        realEndTime,
        durationMinutes: totalMin,
        status: p.status === 'ajustado_gestor' ? 'ajustado_gestor' : 'finalizado',
      };
      existing[idx] = updated;
      state.pontos = existing;
      setStored('pontos', existing);
      notify();
      return updated;
    }
    return undefined;
  },

  registrarPontoManual(pontoData: Omit<PontoRecord, 'id'>): PontoRecord {
    const newPonto: PontoRecord = {
      ...pontoData,
      id: `ponto-${Date.now()}`,
    };
    state.pontos = [newPonto, ...(state.pontos || [])];
    setStored('pontos', state.pontos);
    notify();
    return newPonto;
  },

  ajustarPontoGestor(
    pontoId: string,
    adjustments: {
      realEndTime?: string;
      discountMinutes?: number;
      discountReason?: string;
      adjustedBy: string;
      notes?: string;
    }
  ) {
    const existing = [...(state.pontos || [])];
    const idx = existing.findIndex((p) => p.id === pontoId);
    if (idx >= 0) {
      const target = existing[idx];
      const realEnd = adjustments.realEndTime || target.realEndTime || target.expectedEndTime || target.startTime;
      const [startH, startM] = target.startTime.split(':').map(Number);
      const [endH, endM] = realEnd.split(':').map(Number);
      const baseDuration = Math.max(0, (endH * 60 + endM) - (startH * 60 + startM));
      const discount = adjustments.discountMinutes ?? target.discountMinutes ?? 0;
      const finalDuration = Math.max(0, baseDuration - discount);

      const updated: PontoRecord = {
        ...target,
        realEndTime: realEnd,
        durationMinutes: finalDuration,
        discountMinutes: discount,
        discountReason: adjustments.discountReason || target.discountReason,
        adjustedBy: adjustments.adjustedBy,
        adjustedAt: new Date().toISOString(),
        notes: adjustments.notes !== undefined ? adjustments.notes : target.notes,
        status: 'ajustado_gestor',
      };
      existing[idx] = updated;
      state.pontos = existing;
      setStored('pontos', existing);
      this.addNotification({
        title: 'Ponto Ajustado pelo Gestor',
        message: `Ponto de ${target.colaboradorNome} ajustado por ${adjustments.adjustedBy}. Desconto: ${discount} min.`,
        type: 'warning',
        link: '/rh',
      });
      notify();
    }
  },

  addOcorrenciaRH(data: Omit<OcorrenciaRH, 'id'>): OcorrenciaRH {
    const newOc: OcorrenciaRH = {
      ...data,
      id: `oc-rh-${Date.now()}`,
    };
    state.ocorrenciasRH = [newOc, ...(state.ocorrenciasRH || [])];
    setStored('ocorrenciasRH', state.ocorrenciasRH);
    notify();
    return newOc;
  },

  updateOcorrenciaRH(id: string, updates: Partial<OcorrenciaRH>) {
    state.ocorrenciasRH = (state.ocorrenciasRH || []).map((o) =>
      o.id === id ? { ...o, ...updates } : o
    );
    setStored('ocorrenciasRH', state.ocorrenciasRH);
    notify();
  },

  deleteOcorrenciaRH(id: string) {
    state.ocorrenciasRH = (state.ocorrenciasRH || []).filter((o) => o.id !== id);
    setStored('ocorrenciasRH', state.ocorrenciasRH);
    notify();
  },

  // Gerenciamento Dinâmico de Cargos RH
  addCargoRH(cargo: Omit<CargoRH, 'id'>): CargoRH {
    const newCargo: CargoRH = {
      ...cargo,
      id: `cargo-${Date.now()}`,
    };
    state.cargosRH = [...(state.cargosRH || []), newCargo];
    setStored('cargosRH', state.cargosRH);
    this.addNotification({
      title: 'Novo Cargo Cadastrado',
      message: `Cargo "${newCargo.title}" cadastrado com sucesso no departamento ${newCargo.department}.`,
      type: 'info',
      link: '/rh',
    });
    notify();
    return newCargo;
  },

  updateCargoRH(id: string, updates: Partial<CargoRH>) {
    state.cargosRH = (state.cargosRH || []).map((c) =>
      c.id === id ? { ...c, ...updates } : c
    );
    setStored('cargosRH', state.cargosRH);
    notify();
  },

  deleteCargoRH(id: string) {
    state.cargosRH = (state.cargosRH || []).filter((c) => c.id !== id);
    setStored('cargosRH', state.cargosRH);
    notify();
  },

  restoreBasicCargosRH() {
    const current = state.cargosRH || [];
    const existingTitles = new Set(current.map((c) => c.title.trim().toLowerCase()));
    const missing = cloneBasicCargosRH().filter(
      (basic) => !existingTitles.has(basic.title.trim().toLowerCase()) && !current.some((c) => c.id === basic.id)
    );
    if (missing.length === 0) return 0;
    state.cargosRH = [...current, ...missing];
    setStored('cargosRH', state.cargosRH);
    notify();
    return missing.length;
  },

  // Pausas e Encerramento de Ponto do Colaborador
  iniciarPausaPonto(pontoId: string, tipo: PontoPausa['tipo'], motivo?: string): PontoPausa | undefined {
    const existing = [...(state.pontos || [])];
    const idx = existing.findIndex((p) => p.id === pontoId);
    if (idx >= 0) {
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const novaPausa: PontoPausa = {
        id: `pausa-${Date.now()}`,
        tipo,
        startTime: timeStr,
        motivo,
      };
      const p = existing[idx];
      const pausas = [...(p.pausas || []), novaPausa];
      existing[idx] = { ...p, pausas };
      state.pontos = existing;
      setStored('pontos', existing);
      notify();
      return novaPausa;
    }
    return undefined;
  },

  finalizarPausaPonto(pontoId: string, pausaId: string): PontoRecord | undefined {
    const existing = [...(state.pontos || [])];
    const idx = existing.findIndex((p) => p.id === pontoId);
    if (idx >= 0) {
      const p = existing[idx];
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const pausas = (p.pausas || []).map((pausa) => {
        if (pausa.id === pausaId && !pausa.endTime) {
          const [sH, sM] = pausa.startTime.split(':').map(Number);
          const [eH, eM] = timeStr.split(':').map(Number);
          const dur = Math.max(0, (eH * 60 + eM) - (sH * 60 + sM));
          return {
            ...pausa,
            endTime: timeStr,
            durationMinutes: dur,
          };
        }
        return pausa;
      });

      const updated = { ...p, pausas };
      existing[idx] = updated;
      state.pontos = existing;
      setStored('pontos', existing);
      notify();
      return updated;
    }
    return undefined;
  },

  fecharPontoColaborador(pontoId: string, realEndTime?: string, notes?: string): PontoRecord | undefined {
    const existing = [...(state.pontos || [])];
    const idx = existing.findIndex((p) => p.id === pontoId);
    if (idx >= 0) {
      const p = existing[idx];
      const now = new Date();
      const endTime = realEndTime || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const [sH, sM] = p.startTime.split(':').map(Number);
      const [eH, eM] = endTime.split(':').map(Number);
      let totalMin = Math.max(0, (eH * 60 + eM) - (sH * 60 + sM));

      // Descontar tempo de pausas não remuneradas (ex: almoço)
      const pausasDuration = (p.pausas || []).reduce((acc, pausa) => {
        return acc + (pausa.durationMinutes || 0);
      }, 0);

      const netDuration = Math.max(0, totalMin - (p.discountMinutes || 0));

      const updated: PontoRecord = {
        ...p,
        realEndTime: endTime,
        durationMinutes: netDuration,
        status: p.status === 'ajustado_gestor' ? 'ajustado_gestor' : 'finalizado',
        notes: notes !== undefined ? notes : p.notes,
      };
      existing[idx] = updated;
      state.pontos = existing;
      setStored('pontos', existing);
      notify();
      return updated;
    }
    return undefined;
  },

  submitPontoAdjustment(
    req: Omit<PontoAdjustmentRequest, 'id' | 'status' | 'createdAt'>
  ): PontoAdjustmentRequest {
    const newReq: PontoAdjustmentRequest = {
      ...req,
      id: `padj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'Pendente',
      createdAt: new Date().toISOString(),
    };
    state.pontoAdjustments = [newReq, ...(state.pontoAdjustments || [])];
    setStored('pontoAdjustments', state.pontoAdjustments);
    this.addNotification({
      title: 'Solicitação de Ajuste de Ponto',
      message: `${req.colaboradorNome} solicitou ajuste de ${req.requestType} (${req.date}): "${req.reason}"`,
      type: 'warning',
      link: '/rh',
    });
    notify();
    return newReq;
  },

  reviewPontoAdjustment(
    requestId: string,
    decision: 'Aprovado' | 'Recusado',
    reviewerName: string,
    options?: {
      reviewNotes?: string;
      approvedStartTime?: string;
      approvedEndTime?: string;
      discountMinutes?: number;
    }
  ): PontoAdjustmentRequest | undefined {
    const list = [...(state.pontoAdjustments || [])];
    const idx = list.findIndex((item) => item.id === requestId);
    if (idx < 0) return undefined;

    const current = list[idx];
    const nowIso = new Date().toISOString();
    const updatedReq: PontoAdjustmentRequest = {
      ...current,
      status: decision,
      reviewedBy: reviewerName,
      reviewedAt: nowIso,
      reviewNotes: options?.reviewNotes,
    };
    list[idx] = updatedReq;
    state.pontoAdjustments = list;
    setStored('pontoAdjustments', list);

    if (decision === 'Aprovado') {
      const start = options?.approvedStartTime || current.requestedStartTime || '08:00';
      const end = options?.approvedEndTime || current.requestedEndTime || '';
      const existingPontos = [...(state.pontos || [])];
      const targetIdx = current.pontoId
        ? existingPontos.findIndex((p) => p.id === current.pontoId)
        : existingPontos.findIndex(
            (p) =>
              p.colaboradorId === current.colaboradorId &&
              p.date === current.date
          );

      const calcDuration = (s: string, e: string, disc = 0) => {
        if (!s || !e) return 0;
        const [sH, sM] = s.split(':').map(Number);
        const [eH, eM] = e.split(':').map(Number);
        return Math.max(0, eH * 60 + eM - (sH * 60 + sM) - disc);
      };

      if (targetIdx >= 0) {
        const target = existingPontos[targetIdx];
        const finalStart = options?.approvedStartTime || current.requestedStartTime || target.startTime;
        const finalEnd = end || target.realEndTime || target.expectedEndTime || finalStart;
        const disc = options?.discountMinutes ?? target.discountMinutes ?? 0;
        existingPontos[targetIdx] = {
          ...target,
          startTime: finalStart,
          realEndTime: finalEnd,
          durationMinutes: calcDuration(finalStart, finalEnd, disc),
          discountMinutes: disc,
          status: 'ajustado_gestor',
          adjustedBy: reviewerName,
          adjustedAt: nowIso,
          notes: `${target.notes ? target.notes + ' | ' : ''}Ajuste aprovado (${current.reason})${
            options?.reviewNotes ? `: ${options.reviewNotes}` : ''
          }`,
        };
      } else {
        const finalEnd = end || undefined;
        const disc = options?.discountMinutes || 0;
        const newPonto: PontoRecord = {
          id: `ponto-adj-${Date.now()}`,
          colaboradorId: current.colaboradorId,
          colaboradorNome: current.colaboradorNome,
          date: current.date,
          tipo: 'manual',
          startTime: start,
          expectedEndTime: finalEnd || '18:00',
          realEndTime: finalEnd,
          durationMinutes: finalEnd ? calcDuration(start, finalEnd, disc) : 0,
          status: 'ajustado_gestor',
          discountMinutes: disc,
          adjustedBy: reviewerName,
          adjustedAt: nowIso,
          latitude: current.latitude,
          longitude: current.longitude,
          locationName: current.locationNote || 'Ajuste autorizado pelo Administrador',
          locationStatus: 'Escola Confirmada',
          notes: `Registro criado por solicitação aprovada: ${current.reason}`,
        };
        existingPontos.unshift(newPonto);
      }
      state.pontos = existingPontos;
      setStored('pontos', existingPontos);
    }

    this.addNotification({
      title: `Ajuste de Ponto ${decision}`,
      message: `Solicitação de ${current.colaboradorNome} (${current.date}) foi marcada como ${decision} por ${reviewerName}.`,
      type: decision === 'Aprovado' ? 'success' : 'info',
      link: '/ponto',
    });

    notify();
    return updatedReq;
  },
};

let localHydrationPromise: Promise<void> | null = null;

async function hydrateFromLocalFolderAndIndexedDB(): Promise<void> {
  if (typeof window === 'undefined' || demoSandboxActive) return;
  if (localHydrationPromise) return localHydrationPromise;
  localHydrationPromise = (async () => {
    try {
      const { pendingKeys, outbox } = readPendingFastOutbox();
      pendingKeys.forEach((k) => dirtyCollections.add(k));

      const [storedIdbMap, localFolderData] = await Promise.all([
        loadAllCollectionsFromIndexedDB(),
        readDatabaseSnapshotFromLocal(),
      ]);

      const folderSnapshot = localFolderData?.snapshot || {};
      const folderMeta = localFolderData?.meta;
      if (Array.isArray(folderMeta?.dirtyCollections)) {
        folderMeta.dirtyCollections.forEach((k) => dirtyCollections.add(k));
      }
      if (folderMeta?.deletedIds) {
        restoreDeletedIdsMap(folderMeta.deletedIds);
      }

      let updatedAny = false;
      for (const key of PERSISTED_COLLECTIONS) {
        if (liveWrittenKeys.has(key)) continue;

        // Prioridade local: 1) buffer rápido pendente, 2) IndexedDB, 3) Pasta Local database_root.json
        let candidate: any = undefined;
        if (outbox[key] !== undefined) {
          candidate = outbox[key];
        } else if (storedIdbMap[key] !== undefined && storedIdbMap[key] !== null) {
          candidate = storedIdbMap[key];
        } else if (folderSnapshot[key] !== undefined && folderSnapshot[key] !== null) {
          candidate = folderSnapshot[key];
        }

        if (candidate !== undefined && candidate !== null) {
          (state as any)[key] =
            key === 'contracts' ? compactContractsForStorage(candidate).contracts : candidate;
          if (outbox[key] !== undefined || storedIdbMap[key] === undefined) {
            void saveCollectionToIndexedDB(key, (state as any)[key]);
          }
          updatedAny = true;
        }
      }

      if (dirtyCollections.size > 0 || folderMeta?.pendingSync) {
        markDatabaseSyncDirty(true);
      }

      if (updatedAny) {
        const overdue = reconcileOverdueBilletsInMemory(state.billets);
        if (overdue.changed) {
          state.billets = overdue.billets;
          void saveCollectionToIndexedDB('billets', state.billets);
        }
        const teacherSync = syncTeachersFromColaboradoresInMemory(state.colaboradores, state.teachers);
        if (teacherSync.changed) {
          state.colaboradores = teacherSync.colaboradores;
          state.teachers = teacherSync.teachers;
          void saveCollectionToIndexedDB('colaboradores', state.colaboradores);
          void saveCollectionToIndexedDB('teachers', state.teachers);
        }
        notify();
      }
    } catch {
      // ignore local folder/IndexedDB read errors
    }
  })();
  return localHydrationPromise;
}

if (typeof window !== 'undefined') {
  registerOfflineSyncBridge({
    getSnapshot: () => SchoolStore.getFullDatabaseSnapshot(),
    pushSnapshot: () => SchoolStore.pushToCloud({ silent: false }),
    patchRecordMediaUrl: (target, fileUrl, downloadUrl, driveFileId) =>
      SchoolStore.patchRecordMediaUrl(target, fileUrl, downloadUrl, driveFileId),
  });
  initOfflineConnectivityWatcher();
  void hydrateFromLocalFolderAndIndexedDB();
}

export function useSchoolStore() {
  const [, setTick] = useState(0);

  useEffect(() => {
    return SchoolStore.subscribe(() => {
      setTick((t) => t + 1);
    });
  }, []);

  return {
    ...SchoolStore.state,
    classes: sortClassesByWeekday(SchoolStore.state.classes || []),
    isDemoMode: SchoolStore.isDemoSandbox(),
    enterDemoSandbox: (role?: UserProfile['role']) => SchoolStore.enterDemoSandbox(role),
    exitDemoSandbox: () => SchoolStore.exitDemoSandbox(),
    resetDefaults: () => SchoolStore.resetDefaults(),
    seedDemoData: (opts?: { syncCloud?: boolean }) => SchoolStore.seedDemoData(opts),
    clearAllData: (opts: {
      confirm: string;
      keepSchoolInfo?: boolean;
      wipeFiles?: boolean;
      wipeCheckpoints?: boolean;
      wipeBackups?: boolean;
      wipeUsers?: boolean;
    }) => SchoolStore.clearAllData(opts),
    setCurrentUser: (u: UserProfile) => SchoolStore.setCurrentUser(u),
    updateSchoolInfo: (i: Partial<SchoolInfo>) => SchoolStore.updateSchoolInfo(i),
    addStudent: (
      s: Omit<Student, 'id' | 'academicHistory'>,
      options?: {
        skipAutoContract?: boolean;
        skipAutoBillets?: boolean;
        installments?: number;
        enrollmentFee?: number;
        paymentMethod?: string;
        sellerName?: string;
        saleSplits?: SaleParticipantSplit[];
        leadId?: string;
        totalAmountOverride?: number;
      }
    ) => SchoolStore.addStudent(s, options),
    createOfficialContractForStudent: (
      student: Student,
      opts?: {
        installments?: number;
        enrollmentFee?: number;
        paymentMethod?: string;
        sellerName?: string;
        saleSplits?: SaleParticipantSplit[];
        leadId?: string;
        totalAmountOverride?: number;
        persist?: boolean;
      }
    ) => SchoolStore.createOfficialContractForStudent(student, opts),
    updateStudent: (id: string, s: Partial<Student>) => SchoolStore.updateStudent(id, s),
    deleteStudent: (id: string) => SchoolStore.deleteStudent(id),
    addClass: (c: Omit<ClassItem, 'id' | 'enrolledStudentIds'>) => SchoolStore.addClass(c),
    updateClass: (id: string, c: Partial<ClassItem>) => SchoolStore.updateClass(id, c),
    deleteClass: (id: string) => SchoolStore.deleteClass(id),
    addTeacher: (t: Omit<Teacher, 'id'>) => SchoolStore.addTeacher(t),
    updateTeacher: (id: string, t: Partial<Teacher>) => SchoolStore.updateTeacher(id, t),
    deleteTeacher: (id: string) => SchoolStore.deleteTeacher(id),
    addPreEnrollment: (p: Omit<PreEnrollment, 'id' | 'createdAt' | 'status'>) => SchoolStore.addPreEnrollment(p),
    updatePreEnrollmentStatus: (id: string, s: PreEnrollment['status']) => SchoolStore.updatePreEnrollmentStatus(id, s),
    convertPreEnrollmentToStudent: (preId: string, classId: string) => SchoolStore.convertPreEnrollmentToStudent(preId, classId),
    writeOffBillet: (
      bId: string,
      method: 'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro',
      amount?: number,
      contaId?: string
    ) => SchoolStore.writeOffBillet(bId, method, amount, contaId),
    addCourse: (c: Omit<Course, 'id'>) => SchoolStore.addCourse(c),
    updateCourse: (id: string, c: Partial<Course>) => SchoolStore.updateCourse(id, c),
    addCourseModule: (courseIdOrName: string, moduleName: string) =>
      SchoolStore.addCourseModule(courseIdOrName, moduleName),
    deleteCourse: (id: string) => SchoolStore.deleteCourse(id),
    addRoom: (r: Omit<Room, 'id'>) => SchoolStore.addRoom(r),
    updateRoom: (id: string, r: Partial<Room>) => SchoolStore.updateRoom(id, r),
    deleteRoom: (id: string) => SchoolStore.deleteRoom(id),
    addTransaction: (t: Omit<Transaction, 'id'>, options?: { skipBalanceUpdate?: boolean }) =>
      SchoolStore.addTransaction(t, options),
    postMonthlyPayrollToFinance: (
      monthRef: string,
      totalAmount: number,
      description: string,
      contaId?: string
    ) => SchoolStore.postMonthlyPayrollToFinance(monthRef, totalAmount, description, contaId),
    saveAttendance: (r: Omit<AttendanceRecord, 'id'>) => SchoolStore.saveAttendance(r),
    saveGrade: (g: Omit<GradeRecord, 'id' | 'finalAverage' | 'status'>) => SchoolStore.saveGrade(g),
    addLessonLog: (l: Omit<LessonLog, 'id'>) => SchoolStore.addLessonLog(l),
    addStudyMaterial: (m: Omit<StudyMaterial, 'id' | 'uploadDate'>) => SchoolStore.addStudyMaterial(m),
    deleteStudyMaterial: (id: string) => SchoolStore.deleteStudyMaterial(id),
    addAnnouncement: (a: Omit<SchoolAnnouncement, 'id' | 'date'>) => SchoolStore.addAnnouncement(a),
    deleteAnnouncement: (id: string) => SchoolStore.deleteAnnouncement(id),
    addNotification: (n: Omit<NotificationItem, 'id' | 'timestamp' | 'read'>) => SchoolStore.addNotification(n),
    markNotificationRead: (id: string) => SchoolStore.markNotificationRead(id),
    clearNotifications: () => SchoolStore.clearNotifications(),
    createDocumentRequest: (studentId: string, studentName: string, docType: string, pickupNotes?: string) =>
      SchoolStore.createDocumentRequest(studentId, studentName, docType, pickupNotes),
    updateDocumentRequestStatus: (id: string, status: DocumentRequest['status'], pickupNotes?: string) =>
      SchoolStore.updateDocumentRequestStatus(id, status, pickupNotes),
    sendAutomatedNotification: (channel: 'WhatsApp' | 'Email', recipientName: string, message: string) =>
      SchoolStore.sendAutomatedNotification(channel, recipientName, message),
    addLead: (l: Omit<Lead, 'id' | 'createdAt' | 'interactions'>) => SchoolStore.addLead(l),
    updateLead: (id: string, u: Partial<Lead>) => SchoolStore.updateLead(id, u),
    updateLeadStage: (id: string, s: LeadStage) => SchoolStore.updateLeadStage(id, s),
    addLeadInteraction: (leadId: string, i: Omit<LeadInteraction, 'id'>) => SchoolStore.addLeadInteraction(leadId, i),
    convertLeadToStudent: (
      leadId: string,
      classId: string,
      closingData?: {
        closedValue?: number;
        splits?: SaleParticipantSplit[];
        closedBy?: string;
      }
    ) => SchoolStore.convertLeadToStudent(leadId, classId, closingData),
    closeLeadAsWon: (
      leadId: string,
      closingData: {
        closedValue: number;
        splits: SaleParticipantSplit[];
        closedBy?: string;
        enrollNow?: boolean;
        classId?: string;
      }
    ) => SchoolStore.closeLeadAsWon(leadId, closingData),
    addCampaign: (c: Omit<MarketingCampaign, 'id'>) => SchoolStore.addCampaign(c),
    updateCampaign: (id: string, u: Partial<MarketingCampaign>) => SchoolStore.updateCampaign(id, u),
    addOccurrence: (o: Omit<PedagogicalOccurrence, 'id'>) => SchoolStore.addOccurrence(o),
    deleteOccurrence: (id: string) => SchoolStore.deleteOccurrence(id),
    addSubject: (s: Omit<CourseSubject, 'id'>) => SchoolStore.addSubject(s),
    updateSubject: (id: string, u: Partial<CourseSubject>) => SchoolStore.updateSubject(id, u),
    deleteSubject: (id: string) => SchoolStore.deleteSubject(id),
    addAssignment: (a: Omit<CourseAssignment, 'id' | 'createdAt'>) => SchoolStore.addAssignment(a),
    updateAssignment: (id: string, u: Partial<CourseAssignment>) => SchoolStore.updateAssignment(id, u),
    deleteAssignment: (id: string) => SchoolStore.deleteAssignment(id),
    submitAssignment: (s: Omit<StudentSubmission, 'id' | 'submittedAt' | 'status'>) => SchoolStore.submitAssignment(s),
    gradeSubmission: (id: string, score: number, feedback: string, evalBy: string) =>
      SchoolStore.gradeSubmission(id, score, feedback, evalBy),
    createContractDoc: (c: Omit<ContractDocument, 'id' | 'hashValidation'>) => SchoolStore.createContractDoc(c),
    signContractDoc: (id: string, sig: string, name: string) => SchoolStore.signContractDoc(id, sig, name),
    saveFinancialAccount: (account: FinancialAccount) => SchoolStore.saveFinancialAccount(account),
    removeFinancialAccount: (id: string) => SchoolStore.removeFinancialAccount(id),
    savePlanoConta: (item: PlanoContaItem) => SchoolStore.savePlanoConta(item),
    deletePlanoConta: (codigo: string) => SchoolStore.deletePlanoConta(codigo),
    saveContractTemplate: (template: ContractTemplate, summary?: string) => SchoolStore.saveContractTemplate(template, summary),
    setDefaultContractTemplate: (id: string) => SchoolStore.setDefaultContractTemplate(id),
    deleteContractTemplate: (id: string) => SchoolStore.deleteContractTemplate(id),
    restoreOfficialDefaultTemplate: () => SchoolStore.restoreOfficialDefaultTemplate(),
    saveSchoolRepresentative: (rep: SchoolRepresentative) => SchoolStore.saveSchoolRepresentative(rep),
    deleteSchoolRepresentative: (id: string) => SchoolStore.deleteSchoolRepresentative(id),
    saveDefaultWitness: (w: DefaultWitness) => SchoolStore.saveDefaultWitness(w),
    deleteDefaultWitness: (id: string) => SchoolStore.deleteDefaultWitness(id),
    randomizeDefaultWitnesses: () => SchoolStore.randomizeDefaultWitnesses(),
    saveContract: (contract: Contract) => SchoolStore.saveContract(contract),
    updateContractWitnesses: (
      contractId: string,
      selectedWitnessIds: string[],
      witnessSnapshots: Contract['witnessSnapshots']
    ) => SchoolStore.updateContractWitnesses(contractId, selectedWitnessIds, witnessSnapshots),
    createNewContractVersion: (contractId: string, createdBy?: string) =>
      SchoolStore.createNewContractVersion(contractId, createdBy),
    completeGuieSignContract: (
      contractId: string,
      record: GuieSignContractRecord,
      signatureDataUrl: string,
      options?: {
        sellerSignatureDataUrl?: string;
        schoolSignatureDataUrl?: string;
        schoolSignedByName?: string;
        witnessSnapshots?: Contract['witnessSnapshots'];
      }
    ) => SchoolStore.completeGuieSignContract(contractId, record, signatureDataUrl, options),
    updateGuieSignEmailLogs: (contractId: string, emailLogs: GuieSignEmailLog[]) =>
      SchoolStore.updateGuieSignEmailLogs(contractId, emailLogs),
    saveGuieSignAudit: (entry: GuieSignAuditEntry) => SchoolStore.saveGuieSignAudit(entry),
    signContractClient: (contractId: string, sig: string, name: string) => SchoolStore.signContractClient(contractId, sig, name),
    signContractSchool: (contractId: string, sig: string, name: string) => SchoolStore.signContractSchool(contractId, sig, name),
    cancelContract: (contractId: string) => SchoolStore.cancelContract(contractId),
    saveMetaFinanceira: (meta: MetaFinanceira) => SchoolStore.saveMetaFinanceira(meta),
    addEvent: (e: Omit<SchoolCalendarEvent, 'id'>) => SchoolStore.addEvent(e),
    updateEvent: (id: string, u: Partial<SchoolCalendarEvent>) => SchoolStore.updateEvent(id, u),
    deleteEvent: (id: string) => SchoolStore.deleteEvent(id),
    // RH & Colaboradores
    addColaborador: (c: Omit<Colaborador, 'id'>) => SchoolStore.addColaborador(c),
    updateColaborador: (id: string, u: Partial<Colaborador>) => SchoolStore.updateColaborador(id, u),
    deleteColaborador: (id: string) => SchoolStore.deleteColaborador(id),
    iniciarPontoTurma: (
      colabId: string,
      colabNome: string,
      classId: string,
      className: string,
      startTime: string,
      expectedEndTime: string
    ) => SchoolStore.iniciarPontoTurma(colabId, colabNome, classId, className, startTime, expectedEndTime),
    finalizarPontoTurma: (pontoId: string, realEndTime: string) =>
      SchoolStore.finalizarPontoTurma(pontoId, realEndTime),
    registrarPontoManual: (p: Omit<PontoRecord, 'id'>) => SchoolStore.registrarPontoManual(p),
    ajustarPontoGestor: (
      pontoId: string,
      adjustments: {
        realEndTime?: string;
        discountMinutes?: number;
        discountReason?: string;
        adjustedBy: string;
        notes?: string;
      }
    ) => SchoolStore.ajustarPontoGestor(pontoId, adjustments),
    addOcorrenciaRH: (o: Omit<OcorrenciaRH, 'id'>) => SchoolStore.addOcorrenciaRH(o),
    updateOcorrenciaRH: (id: string, u: Partial<OcorrenciaRH>) => SchoolStore.updateOcorrenciaRH(id, u),
    deleteOcorrenciaRH: (id: string) => SchoolStore.deleteOcorrenciaRH(id),
    addCargoRH: (c: Omit<CargoRH, 'id'>) => SchoolStore.addCargoRH(c),
    updateCargoRH: (id: string, u: Partial<CargoRH>) => SchoolStore.updateCargoRH(id, u),
    deleteCargoRH: (id: string) => SchoolStore.deleteCargoRH(id),
    restoreBasicCargosRH: () => SchoolStore.restoreBasicCargosRH(),
    iniciarPausaPonto: (pontoId: string, tipo: PontoPausa['tipo'], motivo?: string) => SchoolStore.iniciarPausaPonto(pontoId, tipo, motivo),
    finalizarPausaPonto: (pontoId: string, pausaId: string) => SchoolStore.finalizarPausaPonto(pontoId, pausaId),
    fecharPontoColaborador: (pontoId: string, realEndTime?: string, notes?: string) => SchoolStore.fecharPontoColaborador(pontoId, realEndTime, notes),
    submitPontoAdjustment: (req: Omit<PontoAdjustmentRequest, 'id' | 'status' | 'createdAt'>) =>
      SchoolStore.submitPontoAdjustment(req),
    reviewPontoAdjustment: (
      requestId: string,
      decision: 'Aprovado' | 'Recusado',
      reviewerName: string,
      options?: {
        reviewNotes?: string;
        approvedStartTime?: string;
        approvedEndTime?: string;
        discountMinutes?: number;
      }
    ) => SchoolStore.reviewPontoAdjustment(requestId, decision, reviewerName, options),
    cloudState: SchoolStore.getCloudState(),
    hydratePublicCatalog: () => SchoolStore.hydratePublicCatalog(),
    submitPublicPreEnrollment: (p: Omit<PreEnrollment, 'id' | 'createdAt' | 'status'>) =>
      SchoolStore.submitPublicPreEnrollment(p),
    startCloudLiveSync: (intervalMs?: number) => SchoolStore.startCloudLiveSync(intervalMs),
    stopCloudLiveSync: () => SchoolStore.stopCloudLiveSync(),
    resetBootstrapLock: () => SchoolStore.resetBootstrapLock(),
    reconcileOverdueBillets: () => SchoolStore.reconcileOverdueBillets(),
    saveRbacConfig: (cfg: Partial<RbacConfig>) => SchoolStore.saveRbacConfig(cfg),
    bootstrapFromCloud: () => SchoolStore.bootstrapFromCloud(),
    switchDatabaseConnection: (newUrl: string, options?: { mode?: 'pull' | 'auto' | 'keep_local' }) =>
      SchoolStore.switchDatabaseConnection(newUrl, options),
    pushToCloud: (options?: { silent?: boolean; skipPreMerge?: boolean }) =>
      SchoolStore.pushToCloud(options),
    pullFromCloud: (nocache?: boolean) => SchoolStore.pullFromCloud(nocache),
    listLocalBackups: () => SchoolStore.listLocalBackups(),
    createManualLocalBackup: (label?: string) => SchoolStore.createManualLocalBackup(label),
    restoreLocalBackup: (backupId: string, options?: { syncCloud?: boolean }) =>
      SchoolStore.restoreLocalBackup(backupId, options),
    deleteLocalBackup: (backupId: string) => SchoolStore.deleteLocalBackup(backupId),
    getFullDatabaseSnapshot: () => SchoolStore.getFullDatabaseSnapshot(),
    getDemoSnapshotForExport: () => SchoolStore.getDemoSnapshotForExport(),
    applyDatabaseSnapshot: (raw: Record<string, any>) => SchoolStore.applyDatabaseSnapshot(raw),
    setAuthCollections: (
      payload: { userAccounts?: UserAccount[]; inviteLinks?: InviteLinkRecord[] },
      skipCloudSync = true
    ) => SchoolStore.setAuthCollections(payload, skipCloudSync),
  };
}

