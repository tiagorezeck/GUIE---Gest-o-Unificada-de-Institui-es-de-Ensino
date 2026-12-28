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
  ContractAddendum,
  ContractAddendumReason,
  FingerprintBiometryCard,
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
  ClassTransferRecord,
  StudentLifecycleEvent,
  TeacherDiaryClosingDocument,
  EmployeeDocumentRecord,
  StudentCourseEnrollment,
  CoursePackage,
  WorkSchedule,
  AuthorizedDevice,
  DeviceChangeRequest,
  TeacherSubstitution,
  PedagogicalExecution,
  PontoOccurrenceRecord,
  PontoAuditEntry,
  PontoModuleSettings,
  MonthlyPontoClosing,
  DevicePlatform,
  GuieTask,
  GuieSubtask,
  GuieTaskTag,
  GuieTaskProject,
  GuieTaskSavedView,
  GuieTaskFunnelColumn,
  GuieTaskComment,
  GuieTaskAttachment,
  SurveyDefinition,
  SurveyParticipation,
  SurveyResponse,
  SurveyParticipantType,
  SurveyAnswerValue,
  RhSettings,
  RhColaboradorProfile,
  RhProactivityBonus,
  RhScoreOverride,
  RhCompetencyItem,
  RhEvaluationCycle,
  RhEvaluationRecord,
  RhPdiItem,
  RhCargoDescriptor,
  RhSalaryHistoryEntry,
  RhVacationRecord,
  RhJobOpening,
  RhCandidate,
  RhAlertActionRecord,
  RhAccessAuditEntry,
  PedagogicalPpiDocument,
  PedagogicalLessonPlan,
  PedagogicalAlertAck,
  PedagogicalDocStatus,
} from '../types';
import { DEFAULT_COMPETENCIES, DEFAULT_RH_SETTINGS } from '../utils/rhEngine';
import {
  computeLeadTemperatureFromScore,
  doesParticipationMatchStudent,
} from '../utils/surveyEngine';
import {
  DEFAULT_TASK_TAGS,
  createDefaultSavedViews,
  normalizeTaskDepartment,
  updateSubtaskInTree,
  addSubtaskInTree,
  deleteSubtaskInTree,
  canCompleteMainTask,
  getTodayIsoDate,
  addDaysToIso,
} from '../utils/taskEngine';
import {
  getActiveClassEnrollments,
  getEffectiveContratanteFromStudent,
  getEligibleSchoolRepresentatives,
  isGenericSellerPlaceholder,
  normalizeCourseEnrollmentStatuses,
  resolveStudentEnrolledCourses,
  summarizeContractedCourses,
} from '../utils/staffHelpers';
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
  reconstructDatabaseFromSheets,
  resetGoogleDriveDatabase,
  saveDriveConfig,
  subscribeDriveConfig,
} from './driveDatabase';
import {
  clearAllOfflineStorage,
  deleteLocalBackupSnapshot,
  downloadLocalArtifactFile,
  flushDatabaseSnapshotMirrorNow,
  flushOfflineQueue,
  getLocalBackupSnapshot,
  getOfflineStorageStatus,
  initOfflineConnectivityWatcher,
  listLocalArtifactFiles,
  listLocalBackupSnapshots,
  loadAllCollectionsFromIndexedDB,
  loadAppMetadataFromIndexedDB,
  loadPendingSyncMetaFromIndexedDB,
  LocalArtifactFileEntry,
  LocalArtifactFolder,
  LocalBackupRecord,
  markDatabaseSyncDirty,
  PatchRecordTarget,
  readDatabaseSnapshotFromLocal,
  readLocalArtifactSnapshot,
  registerOfflineSyncBridge,
  saveAppMetadataToIndexedDB,
  saveCollectionToIndexedDB,
  saveLocalBackupSnapshot,
  saveMediaOfflineFirst,
  savePendingSyncMetaToIndexedDB,
  scheduleDatabaseSnapshotMirror,
  writeDatabaseSnapshotToLocal,
  writeLocalCheckpointFiles,
  writePlanilhasToLocal,
} from './offlineStorage';
import { parseSnapshotFromExcelBuffer } from '../utils/sheetsTemplateExport';
import {
  buildDataReplacementMap,
  calculateInstallmentEndDate,
  renderContractAddendumHtml,
  renderContractFromTemplate,
} from '../utils/contractEngine';
import { generateRandomWitnesses } from '../utils/witnessUtils';
import { formatRoomList, parseRoomList, sortClassesByWeekday, sortScheduleDays } from '../utils/classSorting';
import {
  computeFinalAverageFromScores,
  resolveEffectiveGradingConfig,
} from '../utils/gradingConfig';
import {
  computeExpectedDailyWorkloadMinutes,
  computePontoDurations,
  extractLunchTimesFromPonto,
  formatSignedMinutesHM,
} from '../utils/pontoUtils';
import {
  buildRuleSnapshot,
  calculateRecordMetrics,
  computeMonthlyApurationForColaborador,
  createAuditEntry,
  createImmutableOriginalSnapshot,
  detectForgottenClosings,
  detectTimeOverlaps,
  deterministicChainHash,
  ensureRoomQrToken,
  generateReceiptCode,
  getEffectivePontoSettings,
  getGeneralUnitQrConfig,
  isHolidayOrClosedDay,
  normalizeUnitQrKey,
  resolveColaboradorFunctionsAndRules,
  validateAuthorizedDevice,
  validateGeneralQrInput,
  validatePedagogicalQrScan,
} from '../utils/pontoEngine';

const PREFIX = 'sistema_escolar_v2_';

const PERSISTED_COLLECTIONS = [
  'schoolInfo',
  'courses',
  'coursePackages',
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
  'rhDocuments',
  'workSchedules',
  'authorizedDevices',
  'deviceChangeRequests',
  'teacherSubstitutions',
  'pedagogicalExecutions',
  'pontoOccurrences',
  'pontoAuditLogs',
  'monthlyPontoClosings',
  'userAccounts',
  'inviteLinks',
  'rbacConfig',
  'teacherDiaryClosings',
  'tasks',
  'taskTags',
  'taskProjects',
  'taskSavedViews',
  'taskDepartments',
  'taskFunnelColumns',
  'surveys',
  'surveyParticipations',
  'surveyResponses',
  'rhSettings',
  'rhProfiles',
  'rhProactivityBonuses',
  'rhScoreOverrides',
  'rhCompetencies',
  'rhEvaluationCycles',
  'rhEvaluations360',
  'rhPdis',
  'rhCargoDescriptors',
  'rhSalaryHistory',
  'rhVacations',
  'rhJobs',
  'rhCandidates',
  'rhAlertActions',
  'rhAccessAudit',
  'pedagogicalPpis',
  'pedagogicalLessonPlans',
  'pedagogicalAlertAcks',
] as const;

const OBJECT_COLLECTION_KEYS = new Set<string>(['schoolInfo', 'rbacConfig', 'taskFunnelColumns', 'rhSettings']);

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
let lastLocalMutationAt = 0;
let lastExitSaveCompletedAt = 0;
let inFlightSaveAllPromise: Promise<{ localSaved: boolean; cloudSaved: boolean }> | null = null;

let inFlightPushPromise: Promise<any> | null = null;
let queuedFollowUpPush = false;
let queuedFollowUpOptions: {
  silent?: boolean;
  skipPreMerge?: boolean;
  keepalive?: boolean;
  allowEmptyOverwrite?: boolean;
} | null = null;

const dirtyCollections = new Set<string>();
const deletedIdsByCollection = new Map<string, Set<string>>();
const liveWrittenKeys = new Set<string>();

const PENDING_KEYS_STORAGE_KEY = PREFIX + '_pending_keys_v1';
const FAST_OUTBOX_STORAGE_KEY = PREFIX + '_fast_outbox_v1';
const LAST_RESET_AT_STORAGE_KEY = PREFIX + '_last_reset_at_v1';
const LAST_CONNECTED_DB_URL_STORAGE_KEY = PREFIX + '_last_connected_db_url_v1';
const IDB_LAST_RESET_AT_KEY = 'last_reset_at_v1';
const IDB_LAST_CONNECTED_DB_URL_KEY = 'last_connected_db_url_v1';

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
  void savePendingSyncMetaToIndexedDB({
    dirtyCollections: Array.from(dirtyCollections),
    deletedIds: serializeDeletedIdsMap(),
    updatedAt: Date.now(),
  });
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
  void savePendingSyncMetaToIndexedDB({
    dirtyCollections: [],
    deletedIds: {},
    updatedAt: Date.now(),
  });
  markDatabaseSyncDirty(false);
}

function readPendingFastOutbox(): { pendingKeys: string[]; outbox: Record<string, any> } {
  return { pendingKeys: [], outbox: {} };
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

function getStored<T>(_key: string, fallback: T): T {
  // Modo Direto no Motor de Dados: nao le colecoes nem sessao de dados do localStorage
  return fallback;
}

function setStored<T>(key: string, value: T, skipAutoSync = false): void {
  if (demoSandboxActive) return;
  liveWrittenKeys.add(key);

  if (key === 'currentUser') {
    return;
  }

  if (!skipAutoSync && !isApplyingCloudSnapshot) {
    lastLocalMutationAt = Date.now();
    dirtyCollections.add(key);
    // Persiste imediatamente em IndexedDB e OPFS/Pasta Local mesmo quando online
    // para que nenhuma alteração nova seja perdida em quedas do Drive/Sheets ou reloads.
    void saveCollectionToIndexedDB(key, value);
    persistPendingSyncMetadata();
    markDatabaseSyncDirty(true);
    scheduleDatabaseSnapshotMirror(buildSnapshotFromState(), {
      dirtyCollections: Array.from(dirtyCollections),
      deletedIds: serializeDeletedIdsMap(),
    });
    scheduleCloudAutoSync();
  }
}

function buildSnapshotFromState(): Record<string, any> {
  const snapshot: Record<string, any> = {};
  if (typeof state === 'undefined') return snapshot;
  for (const key of PERSISTED_COLLECTIONS) {
    snapshot[key] = (state as any)[key];
  }
  return snapshot;
}

function persistSnapshotToIndexedDB(snapshot: Record<string, any>): void {
  for (const key of PERSISTED_COLLECTIONS) {
    if (snapshot[key] !== undefined) {
      void saveCollectionToIndexedDB(key, snapshot[key]);
    }
  }
}

function scheduleCloudAutoSync() {
  if (demoSandboxActive) return;
  if (!isCloudActive()) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    markDatabaseSyncDirty(true);
    return;
  }
  if (autoSyncTimer) clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(() => {
    autoSyncTimer = null;
    SchoolStore.pushToCloud({ silent: true }).catch(() => {
      markDatabaseSyncDirty(true);
    });
  }, 900);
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
    enrollmentDueDate: c.enrollmentDueDate || student.enrollmentDueDate || c.startDate,
    enrollmentDate: student.enrollmentDate || c.startDate,
    installments: c.installments,
    installmentValue: c.installmentValue,
    dueDay: c.dueDay || student.dueDay || 10,
    startDate: c.startDate,
    endDate: c.endDate,
    sellerName: isGenericSellerPlaceholder(c.sellerName) ? '' : (c.sellerName || ''),
    representative: defaultRep,
    schoolRepresentativeName: c.schoolRepresentativeName || defaultRep?.name || deps.schoolInfo.directorName,
    contractedCourses:
      c.contractedCourses && c.contractedCourses.length > 0
        ? c.contractedCourses
        : student.enrolledCourses,
    courseDeliveryMode: c.courseDeliveryMode,
    studentProfession: c.studentProfession || student.profession || 'Estudante',
    paymentMethod: c.paymentMethod || 'PIX / Boleto',
    entryPaymentDate: c.entryPaymentDate || c.startDate,
    administrativeFee: c.administrativeFee ?? 0,
    punctualityDiscountPercent: c.punctualityDiscountPercent ?? 10,
    materialFee: c.materialFee ?? student.materialFee ?? 0,
    workbooksCount: c.workbooksCount ?? student.workbooksCount ?? 4,
    materialPaymentMethod: c.materialPaymentMethod || student.materialPaymentMethod || 'Isento',
    materialInstallments: c.materialInstallments ?? student.materialInstallments ?? 0,
    customCourseName: c.courseName,
    customClassName: c.className,
    customScheduleTime: c.classScheduleOverride,
    customNotes: c.notes,
    resolvedLogoUrl: deps.resolvedLogoUrl,
    packageId: c.packageId || student.packageId,
    packageName: c.packageName || student.packageName,
    originalInstallmentValue: c.originalInstallmentValue ?? student.baseMonthlyFee,
    discountPercent: c.discountPercent ?? student.discountPercent,
    discountAmount: c.discountAmount,
    discountReason: c.discountReason || student.discountReason,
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
  avatar: '/guie-g.png',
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

let inMemoryLastResetAt = '';
let inMemoryLastConnectedDbUrl = '';

function getStoredLastResetAt(): string {
  if (inMemoryLastResetAt) return inMemoryLastResetAt;
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem(LAST_RESET_AT_STORAGE_KEY);
      if (saved) {
        inMemoryLastResetAt = saved;
        return saved;
      }
    } catch {
      // ignore
    }
  }
  return '';
}

function setStoredLastResetAt(iso: string) {
  inMemoryLastResetAt = iso || '';
  if (typeof localStorage !== 'undefined') {
    try {
      if (inMemoryLastResetAt) localStorage.setItem(LAST_RESET_AT_STORAGE_KEY, inMemoryLastResetAt);
      else localStorage.removeItem(LAST_RESET_AT_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  void saveAppMetadataToIndexedDB(IDB_LAST_RESET_AT_KEY, inMemoryLastResetAt);
}

function getLastConnectedDbUrl(): string {
  if (inMemoryLastConnectedDbUrl) return inMemoryLastConnectedDbUrl;
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem(LAST_CONNECTED_DB_URL_STORAGE_KEY);
      if (saved) {
        inMemoryLastConnectedDbUrl = normalizeGasUrl(saved);
        return inMemoryLastConnectedDbUrl;
      }
    } catch {
      // ignore
    }
  }
  return '';
}

function setLastConnectedDbUrl(url: string) {
  inMemoryLastConnectedDbUrl = normalizeGasUrl(url);
  if (typeof localStorage !== 'undefined') {
    try {
      if (inMemoryLastConnectedDbUrl) {
        localStorage.setItem(LAST_CONNECTED_DB_URL_STORAGE_KEY, inMemoryLastConnectedDbUrl);
      } else {
        localStorage.removeItem(LAST_CONNECTED_DB_URL_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }
  void saveAppMetadataToIndexedDB(IDB_LAST_CONNECTED_DB_URL_KEY, inMemoryLastConnectedDbUrl);
}

const SEED_AND_AUTH_COLLECTION_KEYS = new Set<string>([
  'cargosRH',
  'contractTemplates',
  'contractTemplateVersions',
  'rbacConfig',
  'userAccounts',
  'inviteLinks',
  'taskTags',
  'taskSavedViews',
]);

export function hasMeaningfulCloudData(rawData: any): boolean {
  if (!rawData || typeof rawData !== 'object') return false;
  for (const key of PERSISTED_COLLECTIONS) {
    if (SEED_AND_AUTH_COLLECTION_KEYS.has(key)) continue;
    const candidate = rawData[key] !== undefined ? rawData[key] : rawData[PREFIX + key];
    if (Array.isArray(candidate) && candidate.length > 0) return true;
    if (key === 'schoolInfo' && candidate && typeof candidate === 'object') {
      const name = String(candidate.name || '').trim();
      const cnpj = String(candidate.cnpj || '').trim();
      if ((name && name !== 'Minha Escola' && name !== 'GUIE — Nova Instituição') || Boolean(cnpj)) {
        return true;
      }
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
    coursePackages: [] as CoursePackage[],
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
    rhDocuments: [] as EmployeeDocumentRecord[],
    workSchedules: [] as WorkSchedule[],
    authorizedDevices: [] as AuthorizedDevice[],
    deviceChangeRequests: [] as DeviceChangeRequest[],
    teacherSubstitutions: [] as TeacherSubstitution[],
    pedagogicalExecutions: [] as PedagogicalExecution[],
    pontoOccurrences: [] as PontoOccurrenceRecord[],
    pontoAuditLogs: [] as PontoAuditEntry[],
    monthlyPontoClosings: [] as MonthlyPontoClosing[],
    userAccounts: options?.keepUsers ? [...options.keepUsers] : ([] as UserAccount[]),
    inviteLinks: options?.keepInvites ? [...options.keepInvites] : ([] as InviteLinkRecord[]),
    rbacConfig: getDefaultRbacConfig(),
    teacherDiaryClosings: [] as TeacherDiaryClosingDocument[],
    tasks: [] as GuieTask[],
    taskTags: DEFAULT_TASK_TAGS.map((t) => ({ ...t })),
    taskProjects: [] as GuieTaskProject[],
    taskSavedViews: createDefaultSavedViews(),
    taskDepartments: [] as string[],
    taskFunnelColumns: {} as Record<string, GuieTaskFunnelColumn[]>,
    surveys: [] as SurveyDefinition[],
    surveyParticipations: [] as SurveyParticipation[],
    surveyResponses: [] as SurveyResponse[],
    rhSettings: { ...DEFAULT_RH_SETTINGS } as RhSettings,
    rhProfiles: [] as RhColaboradorProfile[],
    rhProactivityBonuses: [] as RhProactivityBonus[],
    rhScoreOverrides: [] as RhScoreOverride[],
    rhCompetencies: DEFAULT_COMPETENCIES.map((c) => ({ ...c })) as RhCompetencyItem[],
    rhEvaluationCycles: [] as RhEvaluationCycle[],
    rhEvaluations360: [] as RhEvaluationRecord[],
    rhPdis: [] as RhPdiItem[],
    rhCargoDescriptors: [] as RhCargoDescriptor[],
    rhSalaryHistory: [] as RhSalaryHistoryEntry[],
    rhVacations: [] as RhVacationRecord[],
    rhJobs: [] as RhJobOpening[],
    rhCandidates: [] as RhCandidate[],
    rhAlertActions: [] as RhAlertActionRecord[],
    rhAccessAudit: [] as RhAccessAuditEntry[],
    pedagogicalPpis: [] as PedagogicalPpiDocument[],
    pedagogicalLessonPlans: [] as PedagogicalLessonPlan[],
    pedagogicalAlertAcks: [] as PedagogicalAlertAck[],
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
  coursePackages: getStored<CoursePackage[]>('coursePackages', []),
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
  announcements: getStored<SchoolAnnouncement[]>(
    'announcements',
    JSON.parse(JSON.stringify(INITIAL_ANNOUNCEMENTS)) as SchoolAnnouncement[]
  ),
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
  rhDocuments: getStored<EmployeeDocumentRecord[]>('rhDocuments', []),
  workSchedules: getStored<WorkSchedule[]>('workSchedules', []),
  authorizedDevices: getStored<AuthorizedDevice[]>('authorizedDevices', []),
  deviceChangeRequests: getStored<DeviceChangeRequest[]>('deviceChangeRequests', []),
  teacherSubstitutions: getStored<TeacherSubstitution[]>('teacherSubstitutions', []),
  pedagogicalExecutions: getStored<PedagogicalExecution[]>('pedagogicalExecutions', []),
  pontoOccurrences: getStored<PontoOccurrenceRecord[]>('pontoOccurrences', []),
  pontoAuditLogs: getStored<PontoAuditEntry[]>('pontoAuditLogs', []),
  monthlyPontoClosings: getStored<MonthlyPontoClosing[]>('monthlyPontoClosings', []),
  userAccounts: getStored<UserAccount[]>('userAccounts', []),
  inviteLinks: getStored<InviteLinkRecord[]>('inviteLinks', []),
  rbacConfig: getDefaultRbacConfig(),
  teacherDiaryClosings: getStored<TeacherDiaryClosingDocument[]>('teacherDiaryClosings', []),
  tasks: getStored<GuieTask[]>('tasks', []),
  taskTags: getStored<GuieTaskTag[]>('taskTags', DEFAULT_TASK_TAGS.map((t) => ({ ...t }))),
  taskProjects: getStored<GuieTaskProject[]>('taskProjects', []),
  taskSavedViews: getStored<GuieTaskSavedView[]>('taskSavedViews', createDefaultSavedViews()),
  taskDepartments: getStored<string[]>('taskDepartments', []),
  taskFunnelColumns: getStored<Record<string, GuieTaskFunnelColumn[]>>('taskFunnelColumns', {}),
  surveys: getStored<SurveyDefinition[]>('surveys', []),
  surveyParticipations: getStored<SurveyParticipation[]>('surveyParticipations', []),
  surveyResponses: getStored<SurveyResponse[]>('surveyResponses', []),
  rhSettings: getStored<RhSettings>('rhSettings', { ...DEFAULT_RH_SETTINGS }),
  rhProfiles: getStored<RhColaboradorProfile[]>('rhProfiles', []),
  rhProactivityBonuses: getStored<RhProactivityBonus[]>('rhProactivityBonuses', []),
  rhScoreOverrides: getStored<RhScoreOverride[]>('rhScoreOverrides', []),
  rhCompetencies: getStored<RhCompetencyItem[]>('rhCompetencies', DEFAULT_COMPETENCIES.map((c) => ({ ...c }))),
  rhEvaluationCycles: getStored<RhEvaluationCycle[]>('rhEvaluationCycles', []),
  rhEvaluations360: getStored<RhEvaluationRecord[]>('rhEvaluations360', []),
  rhPdis: getStored<RhPdiItem[]>('rhPdis', []),
  rhCargoDescriptors: getStored<RhCargoDescriptor[]>('rhCargoDescriptors', []),
  rhSalaryHistory: getStored<RhSalaryHistoryEntry[]>('rhSalaryHistory', []),
  rhVacations: getStored<RhVacationRecord[]>('rhVacations', []),
  rhJobs: getStored<RhJobOpening[]>('rhJobs', []),
  rhCandidates: getStored<RhCandidate[]>('rhCandidates', []),
  rhAlertActions: getStored<RhAlertActionRecord[]>('rhAlertActions', []),
  rhAccessAudit: getStored<RhAccessAuditEntry[]>('rhAccessAudit', []),
  pedagogicalPpis: getStored<PedagogicalPpiDocument[]>('pedagogicalPpis', []),
  pedagogicalLessonPlans: getStored<PedagogicalLessonPlan[]>('pedagogicalLessonPlans', []),
  pedagogicalAlertAcks: getStored<PedagogicalAlertAck[]>('pedagogicalAlertAcks', []),
};
state.rbacConfig = getStored<RbacConfig>('rbacConfig', getDefaultRbacConfig());

// Garante o cargo basico "Socio" em memoria caso ainda nao exista (editavel/excluivel)
if (Array.isArray(state.cargosRH)) {
  const hasSocio = state.cargosRH.some(
    (c) =>
      c.id === 'cargo-basic-socio' ||
      c.defaultRole === 'socio' ||
      (c.title || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === 'socio'
  );
  if (!hasSocio) {
    const socioCargo = DEFAULT_BASIC_CARGOS_RH.find((c) => c.id === 'cargo-basic-socio');
    if (socioCargo) {
      state.cargosRH = [{ ...socioCargo, contractModels: [...socioCargo.contractModels] }, ...state.cargosRH];
    }
  }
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

function normalizeClassKey(value?: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const EXITED_STUDENT_STATUSES = new Set(['Cancelado', 'Trancado', 'Concluído']);

function resolveClassForStudent(student: Student, classes: ClassItem[]): ClassItem | undefined {
  if (!Array.isArray(classes) || classes.length === 0) return undefined;
  const rawId = String(student.classId || '').trim();
  const rawName = String(student.className || '').trim();
  const normId = normalizeClassKey(rawId);
  const normName = normalizeClassKey(rawName);

  if (rawId) {
    const exactById = classes.find((c) => c.id === rawId);
    if (exactById) return exactById;
    const ciById = classes.find((c) => normalizeClassKey(c.id) === normId);
    if (ciById) return ciById;
  }

  if (normName) {
    const byName = classes.find((c) => normalizeClassKey(c.name) === normName);
    if (byName) return byName;
  }

  if (normId) {
    const byIdAsName = classes.find((c) => normalizeClassKey(c.name) === normId);
    if (byIdAsName) return byIdAsName;
  }

  const candidateLabel = normName || normId;
  if (candidateLabel) {
    const prefixMatches = classes.filter((c) => {
      const cName = normalizeClassKey(c.name);
      return (
        cName.length >= 2 &&
        (candidateLabel.startsWith(`${cName} `) ||
          candidateLabel.startsWith(`${cName}-`) ||
          candidateLabel.startsWith(`${cName} (`) ||
          candidateLabel.startsWith(`${cName}/`))
      );
    });
    if (prefixMatches.length === 1) return prefixMatches[0];
  }

  if (!rawId && !rawName && student.id) {
    const byExistingList = classes.find(
      (c) => Array.isArray(c.enrolledStudentIds) && c.enrolledStudentIds.includes(student.id)
    );
    if (byExistingList) return byExistingList;
  }

  return undefined;
}

export function reconcileStudentClassEnrollmentsInMemory(
  students: Student[],
  classes: ClassItem[]
): { students: Student[]; classes: ClassItem[]; changed: boolean; studentsChanged: boolean; classesChanged: boolean } {
  const safeStudents = Array.isArray(students) ? students : [];
  const safeClasses = Array.isArray(classes) ? classes : [];
  if (safeClasses.length === 0) {
    return {
      students: safeStudents,
      classes: safeClasses,
      changed: false,
      studentsChanged: false,
      classesChanged: false,
    };
  }

  let studentsChanged = false;
  const studentById = new Map<string, Student>();
  const classToStudentIds = new Map<string, string[]>();
  safeClasses.forEach((c) => classToStudentIds.set(c.id, []));

  const nextStudents = safeStudents.map((s) => {
    if (!s || !s.id) return s;
    let updated = s;

    if (Array.isArray(s.enrolledCourses) && s.enrolledCourses.length > 0) {
      const normalizedCourses = normalizeCourseEnrollmentStatuses(s.enrolledCourses);
      const primaryCourse =
        normalizedCourses.find((ec) => ec.status === 'Em andamento' && ec.isPrimary) ||
        normalizedCourses.find((ec) => ec.status === 'Em andamento') ||
        normalizedCourses[0];
      const primaryClass =
        (primaryCourse?.classId && safeClasses.find((c) => c.id === primaryCourse.classId)) ||
        (primaryCourse?.className && safeClasses.find((c) => c.name === primaryCourse.className)) ||
        resolveClassForStudent(s, safeClasses);

      const patch: Partial<Student> = {};
      if (JSON.stringify(normalizedCourses) !== JSON.stringify(s.enrolledCourses)) {
        patch.enrolledCourses = normalizedCourses;
      }
      if (primaryClass) {
        if (s.classId !== primaryClass.id) patch.classId = primaryClass.id;
        if (s.className !== primaryClass.name) patch.className = primaryClass.name;
      }
      if (primaryCourse?.courseName && s.courseName !== primaryCourse.courseName) {
        patch.courseName = primaryCourse.courseName;
        patch.individualCourseName = primaryCourse.courseName;
      }
      if (primaryCourse?.courseId && s.courseId !== primaryCourse.courseId) {
        patch.courseId = primaryCourse.courseId;
      }
      if (Object.keys(patch).length > 0) {
        updated = { ...s, ...patch };
        studentsChanged = true;
      }
    } else {
      const matchedClass = resolveClassForStudent(s, safeClasses);
      if (matchedClass) {
        const patch: Partial<Student> = {};
        if (s.classId !== matchedClass.id) patch.classId = matchedClass.id;
        if (s.className !== matchedClass.name) patch.className = matchedClass.name;
        if (!s.courseId && matchedClass.courseId) patch.courseId = matchedClass.courseId;
        if (!s.courseName && matchedClass.courseName) patch.courseName = matchedClass.courseName;
        if (Object.keys(patch).length > 0) {
          updated = { ...s, ...patch };
          studentsChanged = true;
        }
      }
    }

    studentById.set(updated.id, updated);

    const status = String(updated.status || 'Ativo');
    if (!EXITED_STUDENT_STATUSES.has(status)) {
      const activeEnrollments = getActiveClassEnrollments(updated, safeClasses);
      activeEnrollments.forEach((enr) => {
        const matched =
          (enr.classId && safeClasses.find((c) => c.id === enr.classId)) ||
          (enr.className && safeClasses.find((c) => c.name === enr.className)) ||
          (enr.id === 'legacy-primary' ? resolveClassForStudent(updated, safeClasses) : undefined);
        if (matched) {
          const list = classToStudentIds.get(matched.id);
          if (list && !list.includes(updated.id)) {
            list.push(updated.id);
          }
        }
      });
    }
    return updated;
  });

  let classesChanged = false;
  const nextClasses = safeClasses.map((cls) => {
    const existingIds = Array.isArray(cls.enrolledStudentIds) ? cls.enrolledStudentIds : [];
    const targetIds = classToStudentIds.get(cls.id) || [];
    const targetSet = new Set(targetIds);

    // Preserve previous order for still-valid students, then append newly linked ones
    const mergedIds: string[] = [];
    const seen = new Set<string>();
    for (const id of existingIds) {
      if (targetSet.has(id) && !seen.has(id) && studentById.has(id)) {
        seen.add(id);
        mergedIds.push(id);
      }
    }
    for (const id of targetIds) {
      if (!seen.has(id)) {
        seen.add(id);
        mergedIds.push(id);
      }
    }

    const cap = Math.max(1, Number(cls.maxCapacity || 20));
    let nextStatus = cls.status;
    if (mergedIds.length >= cap && cls.status === 'Aberta') {
      nextStatus = 'Lotada';
    } else if (mergedIds.length < cap && cls.status === 'Lotada') {
      nextStatus = 'Aberta';
    }

    const idsDiffer =
      existingIds.length !== mergedIds.length ||
      existingIds.some((id, idx) => id !== mergedIds[idx]) ||
      !Array.isArray(cls.enrolledStudentIds);

    if (idsDiffer || nextStatus !== cls.status) {
      classesChanged = true;
      return {
        ...cls,
        enrolledStudentIds: mergedIds,
        status: nextStatus,
      };
    }
    return cls;
  });

  return {
    students: nextStudents,
    classes: nextClasses,
    changed: studentsChanged || classesChanged,
    studentsChanged,
    classesChanged,
  };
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
const initialClassSync = reconcileStudentClassEnrollmentsInMemory(state.students, state.classes);
if (initialClassSync.changed) {
  state.students = initialClassSync.students;
  state.classes = initialClassSync.classes;
  if (initialClassSync.studentsChanged) setStored('students', state.students, true);
  if (initialClassSync.classesChanged) setStored('classes', state.classes, true);
}

if (initialTemplatesMigration.changed) {
  setStored('contractTemplates', state.contractTemplates, true);
  setStored('contractTemplateVersions', state.contractTemplateVersions, true);
}
if (initialContractsCompaction.changed) {
  setStored('contracts', state.contracts, true);
}

// Limpa quaisquer chaves antigas de dados escolares do localStorage (modo direto no motor em nuvem)
if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
  try {
    const legacyKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX)) {
        legacyKeys.push(k);
      }
    }
    legacyKeys.forEach((k) => localStorage.removeItem(k));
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
      coursePackages: [] as CoursePackage[],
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
      teacherDiaryClosings: [] as TeacherDiaryClosingDocument[],
      rhDocuments: [] as EmployeeDocumentRecord[],
      workSchedules: [] as WorkSchedule[],
      authorizedDevices: [] as AuthorizedDevice[],
      deviceChangeRequests: [] as DeviceChangeRequest[],
      teacherSubstitutions: [] as TeacherSubstitution[],
      pedagogicalExecutions: [] as PedagogicalExecution[],
      pontoOccurrences: [] as PontoOccurrenceRecord[],
      pontoAuditLogs: [] as PontoAuditEntry[],
      monthlyPontoClosings: [] as MonthlyPontoClosing[],
      tasks: (() => {
        const todayIso = getTodayIsoDate();
        const col1 = colaboradores[0] || { id: 'col-demo-1', name: 'Carlos Alberto' };
        const col2 = colaboradores[1] || { id: 'col-demo-2', name: 'Ana Paula' };
        const col3 = colaboradores[2] || { id: 'col-demo-3', name: 'Mariana Souza' };
        const nowIso = new Date().toISOString();
        return [
          {
            id: 'tsk-demo-evento',
            code: 'TSK-101',
            title: 'Organizar o evento de encerramento do semestre',
            description:
              'Planejamento completo da cerimônia de encerramento com entrega de certificados, convidados e estrutura audiovisual.',
            status: 'em_andamento',
            priority: 'alta',
            assignmentMode: 'time',
            departments: ['Secretaria', 'Marketing', 'Eventos'],
            workGroupName: 'Time de Eventos',
            projectId: 'prj-demo-1',
            projectName: 'Encerramento & Formatura 2026',
            primaryAssigneeIds: [col1.id, col2.id],
            primaryAssigneeNames: [col1.name, col2.name],
            participantIds: [col3.id],
            participantNames: [col3.name],
            tagIds: ['tag-evento', 'tag-reuniao'],
            startDate: addDaysToIso(todayIso, -2),
            startTime: '09:00',
            dueDate: addDaysToIso(todayIso, 6),
            endTime: '18:00',
            estimatedMinutes: 600,
            dependencies: [],
            maxSubtaskDepth: 3,
            subtasks: [
              {
                id: 'sub-ev-1',
                title: 'Definir local do evento',
                assigneeIds: [col1.id],
                assigneeNames: [col1.name],
                department: 'Secretaria',
                priority: 'alta',
                tagIds: ['tag-evento'],
                startDate: addDaysToIso(todayIso, -2),
                startTime: '09:00',
                dueDate: addDaysToIso(todayIso, -1),
                endTime: '12:00',
                estimatedMinutes: 90,
                weight: 1,
                isRequired: true,
                status: 'concluida',
                completed: true,
                completedAt: nowIso,
                completedBy: col1.name,
                timeLogs: [
                  {
                    id: 'tl-1',
                    userId: col1.id,
                    userName: col1.name,
                    startedAt: nowIso,
                    endedAt: nowIso,
                    durationSeconds: 3600,
                  },
                ],
                activeTimers: {},
                comments: [],
                attachments: [],
                history: [],
                createdAt: nowIso,
              },
              {
                id: 'sub-ev-2',
                title: 'Elaborar lista de convidados',
                assigneeIds: [col2.id],
                assigneeNames: [col2.name],
                department: 'Secretaria',
                priority: 'media',
                tagIds: ['tag-documentacao'],
                startDate: addDaysToIso(todayIso, -1),
                startTime: '10:00',
                dueDate: todayIso,
                endTime: '16:00',
                estimatedMinutes: 120,
                weight: 1,
                isRequired: true,
                status: 'concluida',
                completed: true,
                completedAt: nowIso,
                completedBy: col2.name,
                timeLogs: [],
                activeTimers: {},
                comments: [],
                attachments: [],
                history: [],
                createdAt: nowIso,
              },
              {
                id: 'sub-ev-3',
                title: 'Preparar convites digitais e impressos',
                assigneeIds: [col2.id, col3.id],
                assigneeNames: [col2.name, col3.name],
                department: 'Marketing',
                priority: 'alta',
                tagIds: ['tag-evento'],
                startDate: todayIso,
                startTime: '09:00',
                dueDate: addDaysToIso(todayIso, 2),
                endTime: '17:00',
                estimatedMinutes: 150,
                weight: 1,
                isRequired: true,
                status: 'em_andamento',
                completed: false,
                timeLogs: [],
                activeTimers: {},
                comments: [],
                attachments: [],
                history: [],
                createdAt: nowIso,
              },
              {
                id: 'sub-ev-4',
                title: 'Confirmar fornecedores',
                assigneeIds: [col1.id],
                assigneeNames: [col1.name],
                department: 'Financeiro',
                priority: 'media',
                tagIds: ['tag-financeiro', 'tag-pendencia-externa'],
                startDate: addDaysToIso(todayIso, 1),
                startTime: '14:00',
                dueDate: addDaysToIso(todayIso, 3),
                endTime: '18:00',
                estimatedMinutes: 90,
                weight: 1,
                isRequired: true,
                status: 'a_fazer',
                completed: false,
                timeLogs: [],
                activeTimers: {},
                comments: [],
                attachments: [],
                history: [],
                createdAt: nowIso,
              },
              {
                id: 'sub-ev-5',
                title: 'Organizar decoração',
                assigneeIds: [col2.id, col3.id],
                assigneeNames: [col2.name, col3.name],
                department: 'Marketing',
                priority: 'media',
                tagIds: ['tag-evento'],
                startDate: addDaysToIso(todayIso, 3),
                startTime: '09:00',
                dueDate: addDaysToIso(todayIso, 5),
                endTime: '16:00',
                estimatedMinutes: 120,
                weight: 1,
                isRequired: true,
                status: 'a_fazer',
                completed: false,
                timeLogs: [],
                activeTimers: {},
                comments: [],
                attachments: [],
                history: [],
                createdAt: nowIso,
              },
              {
                id: 'sub-ev-6',
                title: 'Preparar estrutura audiovisual',
                assigneeIds: [col3.id],
                assigneeNames: [col3.name],
                department: 'Tecnologia',
                priority: 'alta',
                tagIds: ['tag-manutencao'],
                startDate: addDaysToIso(todayIso, 4),
                startTime: '10:00',
                dueDate: addDaysToIso(todayIso, 5),
                endTime: '17:00',
                estimatedMinutes: 90,
                weight: 1,
                isRequired: true,
                status: 'a_fazer',
                completed: false,
                timeLogs: [],
                activeTimers: {},
                comments: [],
                attachments: [],
                history: [],
                createdAt: nowIso,
              },
              {
                id: 'sub-ev-7',
                title: 'Realizar evento e avaliação pós-encerramento',
                assigneeIds: [col1.id, col2.id, col3.id],
                assigneeNames: [col1.name, col2.name, col3.name],
                department: 'Secretaria',
                priority: 'urgente',
                tagIds: ['tag-evento'],
                startDate: addDaysToIso(todayIso, 6),
                startTime: '18:00',
                dueDate: addDaysToIso(todayIso, 6),
                endTime: '21:30',
                estimatedMinutes: 210,
                weight: 1,
                isRequired: true,
                status: 'a_fazer',
                completed: false,
                timeLogs: [],
                activeTimers: {},
                comments: [],
                attachments: [],
                history: [],
                createdAt: nowIso,
              },
            ],
            timeLogs: [],
            activeTimers: {},
            comments: [
              {
                id: 'cmt-demo-1',
                authorId: col1.id,
                authorName: col1.name,
                authorRole: 'Direção',
                text: 'Local reservado! Próximo passo é fechar a arte dos convites.',
                createdAt: nowIso,
              },
            ],
            attachments: [],
            history: [
              {
                id: 'hst-demo-1',
                at: nowIso,
                actorId: col1.id,
                actorName: col1.name,
                action: 'Tarefa criada',
                details: 'Demanda coletiva criada para o Time de Eventos.',
              },
            ],
            createdById: col1.id,
            createdByName: col1.name,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          {
            id: 'tsk-demo-comercial',
            code: 'TSK-102',
            title: 'Mutirão Comercial — Aluno Nota 10 & Rematrículas',
            description:
              'Ação conjunta do Comercial com 3 responsáveis principais e etapas de captação, follow-up e fechamento.',
            status: 'em_andamento',
            priority: 'urgente',
            assignmentMode: 'multiplos',
            departments: ['Comercial', 'Marketing'],
            workGroupName: 'Squad Captação',
            projectId: 'prj-demo-2',
            projectName: 'Campanha Matrículas & Nota 10',
            primaryAssigneeIds: [col1.id, col2.id, col3.id],
            primaryAssigneeNames: [col1.name, col2.name, col3.name],
            participantIds: [],
            participantNames: [],
            tagIds: ['tag-urgente', 'tag-matricula'],
            startDate: addDaysToIso(todayIso, -1),
            startTime: '08:30',
            dueDate: addDaysToIso(todayIso, 3),
            endTime: '17:30',
            estimatedMinutes: 480,
            dependencies: [],
            maxSubtaskDepth: 3,
            subtasks: [
              {
                id: 'sub-cm-1',
                title: 'Segmentar lista de leads quentes da semana',
                assigneeIds: [col1.id],
                assigneeNames: [col1.name],
                department: 'Comercial',
                priority: 'alta',
                tagIds: ['tag-atendimento'],
                startDate: addDaysToIso(todayIso, -1),
                startTime: '08:30',
                dueDate: todayIso,
                endTime: '12:00',
                estimatedMinutes: 90,
                weight: 1,
                isRequired: true,
                status: 'concluida',
                completed: true,
                completedAt: nowIso,
                completedBy: col1.name,
                timeLogs: [],
                activeTimers: {},
                comments: [],
                attachments: [],
                history: [],
                createdAt: nowIso,
              },
              {
                id: 'sub-cm-2',
                title: 'Rodada de ligações e agendamentos com responsáveis',
                assigneeIds: [col2.id, col3.id],
                assigneeNames: [col2.name, col3.name],
                department: 'Comercial',
                priority: 'urgente',
                tagIds: ['tag-atendimento', 'tag-urgente'],
                startDate: todayIso,
                startTime: '13:30',
                dueDate: addDaysToIso(todayIso, 1),
                endTime: '18:00',
                estimatedMinutes: 180,
                weight: 2,
                isRequired: true,
                status: 'em_andamento',
                completed: false,
                timeLogs: [],
                activeTimers: {},
                comments: [],
                attachments: [],
                history: [],
                createdAt: nowIso,
              },
              {
                id: 'sub-cm-3',
                title: 'Revisar pacotes Aluno Nota 10 e bolsas promocionais',
                assigneeIds: [col2.id],
                assigneeNames: [col2.name],
                department: 'Marketing',
                priority: 'media',
                tagIds: ['tag-projeto-especial'],
                startDate: addDaysToIso(todayIso, 1),
                startTime: '09:00',
                dueDate: addDaysToIso(todayIso, 2),
                endTime: '12:00',
                estimatedMinutes: 90,
                weight: 1,
                isRequired: true,
                status: 'a_fazer',
                completed: false,
                timeLogs: [],
                activeTimers: {},
                comments: [],
                attachments: [],
                history: [],
                createdAt: nowIso,
              },
              {
                id: 'sub-cm-4',
                title: 'Emitir contratos e conferir documentação de entrada',
                assigneeIds: [col3.id],
                assigneeNames: [col3.name],
                department: 'Secretaria',
                priority: 'alta',
                tagIds: ['tag-documentacao', 'tag-matricula'],
                startDate: addDaysToIso(todayIso, 2),
                startTime: '10:00',
                dueDate: addDaysToIso(todayIso, 3),
                endTime: '16:00',
                estimatedMinutes: 120,
                weight: 1,
                isRequired: true,
                status: 'a_fazer',
                completed: false,
                timeLogs: [],
                activeTimers: {},
                comments: [],
                attachments: [],
                history: [],
                createdAt: nowIso,
              },
              {
                id: 'sub-cm-5',
                title: 'Apresentar balanço de metas à Direção',
                assigneeIds: [col1.id],
                assigneeNames: [col1.name],
                department: 'Direção',
                priority: 'alta',
                tagIds: ['tag-reuniao'],
                startDate: addDaysToIso(todayIso, 3),
                startTime: '16:00',
                dueDate: addDaysToIso(todayIso, 3),
                endTime: '17:30',
                estimatedMinutes: 60,
                weight: 1,
                isRequired: true,
                status: 'a_fazer',
                completed: false,
                timeLogs: [],
                activeTimers: {},
                comments: [],
                attachments: [],
                history: [],
                createdAt: nowIso,
              },
            ],
            timeLogs: [],
            activeTimers: {},
            comments: [],
            attachments: [],
            history: [
              {
                id: 'hst-demo-2',
                at: nowIso,
                actorId: col1.id,
                actorName: col1.name,
                action: 'Tarefa criada',
                details: 'Mutirão Comercial criado com 3 responsáveis principais e 5 subtarefas.',
              },
            ],
            createdById: col1.id,
            createdByName: col1.name,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        ] as GuieTask[];
      })(),
      taskTags: DEFAULT_TASK_TAGS.map((t) => ({ ...t })),
      taskProjects: [
        {
          id: 'prj-demo-1',
          name: 'Encerramento & Formatura 2026',
          description: 'Eventos acadêmicos e cerimônias de conclusão de semestre.',
          department: 'Secretaria',
          color: '#4f46e5',
          startDate: addDaysToIso(getTodayIsoDate(), -5),
          dueDate: addDaysToIso(getTodayIsoDate(), 15),
          status: 'ativo',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'prj-demo-2',
          name: 'Campanha Matrículas & Nota 10',
          description: 'Metas comerciais e campanhas de captação e rematrícula.',
          department: 'Comercial',
          color: '#059669',
          startDate: addDaysToIso(getTodayIsoDate(), -3),
          dueDate: addDaysToIso(getTodayIsoDate(), 20),
          status: 'ativo',
          createdAt: new Date().toISOString(),
        },
      ] as GuieTaskProject[],
      taskSavedViews: createDefaultSavedViews(),
      taskDepartments: ['Eventos'],
      taskFunnelColumns: {} as Record<string, GuieTaskFunnelColumn[]>,
      surveys: [] as SurveyDefinition[],
      surveyParticipations: [] as SurveyParticipation[],
      surveyResponses: [] as SurveyResponse[],
      rhSettings: { ...DEFAULT_RH_SETTINGS } as RhSettings,
      rhProfiles: [] as RhColaboradorProfile[],
      rhProactivityBonuses: [] as RhProactivityBonus[],
      rhScoreOverrides: [] as RhScoreOverride[],
      rhCompetencies: DEFAULT_COMPETENCIES.map((c) => ({ ...c })) as RhCompetencyItem[],
      rhEvaluationCycles: [] as RhEvaluationCycle[],
      rhEvaluations360: [] as RhEvaluationRecord[],
      rhPdis: [] as RhPdiItem[],
      rhCargoDescriptors: [] as RhCargoDescriptor[],
      rhSalaryHistory: [] as RhSalaryHistoryEntry[],
      rhVacations: [] as RhVacationRecord[],
      rhJobs: [] as RhJobOpening[],
      rhCandidates: [] as RhCandidate[],
      rhAlertActions: [] as RhAlertActionRecord[],
      rhAccessAudit: [] as RhAccessAuditEntry[],
      pedagogicalPpis: [] as PedagogicalPpiDocument[],
      pedagogicalLessonPlans: [] as PedagogicalLessonPlan[],
      pedagogicalAlertAcks: [] as PedagogicalAlertAck[],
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
        const preservedKeys = new Set<string>([
          'sistema_escolar_apps_script_url',
          'sistema_escolar_saved_drives_v1',
          LAST_CONNECTED_DB_URL_STORAGE_KEY,
        ]);
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || preservedKeys.has(k)) continue;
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
      const classSyncAfterSnapshot = reconcileStudentClassEnrollmentsInMemory(state.students, state.classes);
      if (classSyncAfterSnapshot.changed) {
        state.students = classSyncAfterSnapshot.students;
        state.classes = classSyncAfterSnapshot.classes;
        if (classSyncAfterSnapshot.studentsChanged) setStored('students', state.students, true);
        if (classSyncAfterSnapshot.classesChanged) setStored('classes', state.classes, true);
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
      const classSyncAfterMerge = reconcileStudentClassEnrollmentsInMemory(state.students, state.classes);
      if (classSyncAfterMerge.changed) {
        state.students = classSyncAfterMerge.students;
        state.classes = classSyncAfterMerge.classes;
        if (classSyncAfterMerge.studentsChanged) setStored('students', state.students, true);
        if (classSyncAfterMerge.classesChanged) setStored('classes', state.classes, true);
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
    localHydrationPromise = null;
    this.stopCloudLiveSync();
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
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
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
        saveDriveConfig({
          syncStatus: 'connected',
          lastSyncTimestamp: Date.now(),
          lastMessage: undefined,
        });
        const latestSnap = this.getFullDatabaseSnapshot();
        persistSnapshotToIndexedDB(latestSnap);
        void writeDatabaseSnapshotToLocal(latestSnap, {
          dirtyCollections: Array.from(dirtyCollections),
          deletedIds: serializeDeletedIdsMap(),
        });
        notify();
      } catch (err: any) {
        // Preserva o último erro informativo e links em cache; tenta ainda subir fila pendente local
        if (err?.message && !cloudState.lastError) {
          cloudState = { ...cloudState, lastError: err.message };
          saveDriveConfig({ syncStatus: 'error', lastMessage: err.message });
          notify();
        }
        if (hasPendingLocal && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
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
      // 1. Hidrata imediatamente o cofre local (IndexedDB + Pasta Local/OPFS + pendências)
      // antes de consultar a nuvem, evitando tela vazia e garantindo zero perda se a nuvem falhar.
      await hydrateRuntimeConfig();
      await hydrateFromLocalFolderAndIndexedDB();

      const online = typeof navigator === 'undefined' || navigator.onLine !== false;
      if (!isCloudActive() || !online) {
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
        const res = await fetchFromGoogleDrive(undefined, undefined, { nocache: true });
        const cloudData = res?.data;
        const remoteRev = extractCloudRev(res);
        const offlineStatus = getOfflineStorageStatus();
        const hasLocalPending = dirtyCollections.size > 0 || offlineStatus.pendingDatabaseSync;
        const hasMeaningfulLocal = hasMeaningfulCloudData(this.getFullDatabaseSnapshot());

        if (cloudData && typeof cloudData === 'object' && Object.keys(cloudData).length > 0) {
          const remoteResetAt = String(cloudData?._meta?.resetAt || '');
          const localResetAt = getStoredLastResetAt();
          const isNewRemoteReset = Boolean(remoteResetAt && remoteResetAt !== localResetAt);
          const isFirstConnectWithData =
            !prevUrl && !hasLocalPending && !hasMeaningfulLocal && hasMeaningfulCloudData(cloudData);

          if (switchedUrl || isNewRemoteReset || isFirstConnectWithData) {
            dirtyCollections.clear();
            deletedIdsByCollection.clear();
            clearPendingSyncMetadata();
            this.applyDatabaseSnapshot(cloudData);
            if (remoteResetAt) setStoredLastResetAt(remoteResetAt);
          } else if (hasLocalPending) {
            this.mergeRemoteSnapshot(cloudData);
            if (remoteRev > lastKnownCloudRev) lastKnownCloudRev = remoteRev;
            if (hasMeaningfulCloudData(this.getFullDatabaseSnapshot())) {
              await this.pushToCloud({ silent: true, skipPreMerge: true });
            }
          } else if (hasMeaningfulLocal && !hasMeaningfulCloudData(cloudData) && !remoteResetAt) {
            // Nuvem ainda vazia (sem resetAt), mas o navegador possui dados reais locais -> envia
            if (remoteRev > lastKnownCloudRev) lastKnownCloudRev = remoteRev;
            await this.pushToCloud({ silent: true, skipPreMerge: true });
          } else {
            this.applyDatabaseSnapshot(cloudData);
            clearPendingSyncMetadata();
          }
        } else if (hasLocalPending && hasMeaningfulLocal) {
          await this.pushToCloud({ silent: true, skipPreMerge: true });
        }

        if (activeUrl) setLastConnectedDbUrl(activeUrl);
        if (remoteRev > lastKnownCloudRev) lastKnownCloudRev = remoteRev;

        const hydratedSnapshot = this.getFullDatabaseSnapshot();
        persistSnapshotToIndexedDB(hydratedSnapshot);
        void writeDatabaseSnapshotToLocal(hydratedSnapshot, {
          dirtyCollections: Array.from(dirtyCollections),
          deletedIds: serializeDeletedIdsMap(),
        });

        cloudState = {
          bootstrapping: false,
          loadedFromCloud: true,
          syncing: false,
          lastSyncTimestamp: Date.now(),
          lastError: null,
          source: res?.source || 'drive-json',
          cloudRev: lastKnownCloudRev,
        };
        saveDriveConfig({
          syncStatus: 'connected',
          lastSyncTimestamp: Date.now(),
          lastMessage: undefined,
        });
        notify();
        return true;
      } catch (err: any) {
        bootstrapPromise = null;
        cloudState = {
          ...cloudState,
          bootstrapping: false,
          syncing: false,
          lastError: err?.message || 'Erro ao conectar direto ao banco de dados na nuvem.',
        };
        saveDriveConfig({ syncStatus: 'error', lastMessage: cloudState.lastError || undefined });
        notify();
        return false;
      }
    })();

    return bootstrapPromise;
  },

  async pushToCloud(options?: {
    silent?: boolean;
    skipPreMerge?: boolean;
    keepalive?: boolean;
    allowEmptyOverwrite?: boolean;
  }): Promise<any> {
    if (demoSandboxActive) {
      if (options?.silent) return null;
      throw new Error('Modo Demonstração ativo: as alterações de teste não são enviadas para a nuvem.');
    }
    if (!isCloudActive() && options?.silent) return null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      markDatabaseSyncDirty(true);
      if (options?.silent) return null;
      throw new Error('Sem conexão com a internet. Dados salvos localmente e marcados para envio automático.');
    }

    const preCheckSnapshot = this.getFullDatabaseSnapshot();
    const hasBusinessBeforePush = hasMeaningfulCloudData(preCheckSnapshot);
    if (!hasBusinessBeforePush && !options?.allowEmptyOverwrite) {
      if (options?.silent) {
        return null;
      }
      throw new Error(
        'Envio bloqueado para proteger sua planilha Google Sheets: este navegador não possui dados escolares reais carregados. Clique em "Puxar da Nuvem" ou "Recuperar da Planilha Sheets" primeiro.'
      );
    }

    if (inFlightPushPromise) {
      queuedFollowUpPush = true;
      queuedFollowUpOptions = {
        silent: queuedFollowUpOptions ? queuedFollowUpOptions.silent && options?.silent : options?.silent,
        skipPreMerge: Boolean(queuedFollowUpOptions?.skipPreMerge && options?.skipPreMerge),
        keepalive: Boolean(queuedFollowUpOptions?.keepalive || options?.keepalive),
        allowEmptyOverwrite: Boolean(queuedFollowUpOptions?.allowEmptyOverwrite || options?.allowEmptyOverwrite),
      };
      return inFlightPushPromise;
    }

    inFlightPushPromise = (async () => {
      const mutationStampAtStart = lastLocalMutationAt;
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
        if (!hasMeaningfulCloudData(snapshot) && !options?.allowEmptyOverwrite) {
          if (options?.silent) {
            cloudState = { ...cloudState, syncing: false };
            notify();
            return null;
          }
          throw new Error(
            'Envio bloqueado para proteger sua planilha Google Sheets contra apagamento acidental.'
          );
        }
        const res = await pushToGoogleDrive(undefined, snapshot, undefined, {
          keepalive: options?.keepalive,
          allowEmptyOverwrite: options?.allowEmptyOverwrite,
        });
        const nextRev = extractCloudRev(res);
        if (nextRev > 0) {
          lastKnownCloudRev = nextRev;
        } else {
          lastKnownCloudRev += 1;
        }

        // Só limpa os sinalizadores de pendência se nenhuma nova edição aconteceu durante o envio
        const editedDuringPush = lastLocalMutationAt > mutationStampAtStart;
        if (!editedDuringPush) {
          dirtyCollections.clear();
          deletedIdsByCollection.clear();
          clearPendingSyncMetadata();
          markDatabaseSyncDirty(false);
        } else {
          queuedFollowUpPush = true;
          markDatabaseSyncDirty(true);
        }

        persistSnapshotToIndexedDB(snapshot);
        await writeDatabaseSnapshotToLocal(snapshot, {
          dirtyCollections: editedDuringPush ? Array.from(dirtyCollections) : [],
          deletedIds: editedDuringPush ? serializeDeletedIdsMap() : {},
        });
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
        saveDriveConfig({
          syncStatus: 'connected',
          lastSyncTimestamp: Date.now(),
          lastMessage: undefined,
        });
        notify();
        return res;
      } catch (err: any) {
        const msg = err?.message || 'Erro ao enviar banco de dados para o Google Drive.';
        markDatabaseSyncDirty(true);
        persistPendingSyncMetadata();
        cloudState = { ...cloudState, syncing: false, lastError: msg };
        saveDriveConfig({ syncStatus: 'error', lastMessage: msg });
        notify();
        if (!options?.silent) throw err;
        return null;
      } finally {
        inFlightPushPromise = null;
        if (queuedFollowUpPush) {
          const followOpts = queuedFollowUpOptions || { silent: true };
          queuedFollowUpPush = false;
          queuedFollowUpOptions = null;
          setTimeout(() => {
            void SchoolStore.pushToCloud({ ...followOpts, silent: true }).catch(() => {});
          }, 250);
        }
      }
    })();

    return inFlightPushPromise;
  },

  async saveAllNow(options?: {
    reason?: 'exit' | 'hide' | 'logout' | 'manual';
    keepalive?: boolean;
    forceCloud?: boolean;
  }): Promise<{ localSaved: boolean; cloudSaved: boolean }> {
    if (demoSandboxActive) {
      return { localSaved: false, cloudSaved: false };
    }

    const reason = options?.reason || 'exit';
    const isInteractive = reason === 'logout' || reason === 'manual';

    if (inFlightSaveAllPromise) {
      return inFlightSaveAllPromise;
    }

    const now = Date.now();
    if (
      !isInteractive &&
      now - lastExitSaveCompletedAt < 2500 &&
      lastLocalMutationAt <= lastExitSaveCompletedAt
    ) {
      return { localSaved: true, cloudSaved: true };
    }

    const hadScheduledSync = Boolean(autoSyncTimer);
    if (autoSyncTimer) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = null;
    }

    inFlightSaveAllPromise = (async () => {
      let localSaved = false;
      let cloudSaved = false;

      // 1. Gravação local imediata (localStorage + IndexedDB + Pasta Local/OPFS + Backup local)
      try {
        persistPendingSyncMetadata();
        const snapshot = this.getFullDatabaseSnapshot();
        const keysToPersist =
          isInteractive || dirtyCollections.size === 0
            ? Array.from(PERSISTED_COLLECTIONS)
            : Array.from(dirtyCollections);

        await Promise.all([
          Promise.all(
            keysToPersist.map((k) => saveCollectionToIndexedDB(k, (state as any)[k]))
          ),
          flushDatabaseSnapshotMirrorNow(snapshot, {
            dirtyCollections: Array.from(dirtyCollections),
            deletedIds: serializeDeletedIdsMap(),
          }),
        ]);

        if (
          hasMeaningfulCloudData(snapshot) &&
          (isInteractive || dirtyCollections.size > 0 || hadScheduledSync)
        ) {
          void saveLocalBackupSnapshot(snapshot, {
            reason: 'cloud_pull',
            label:
              reason === 'logout'
                ? 'Backup automático ao sair da conta'
                : 'Backup automático ao sair do PWA',
            sourceUrl: getEffectiveDriveUrl() || undefined,
          });
        }
        localSaved = true;
      } catch {
        // segue para tentativa em nuvem mesmo se storage local oscilar
      }

      // 2. Sincronização automática com a nuvem (Google Drive & Sheets) somente quando há alterações locais reais
      const offlineStatus = getOfflineStorageStatus();
      const online = typeof navigator === 'undefined' || navigator.onLine !== false;
      const cloudReady = isCloudActive() && online;
      const currentSnapshot = this.getFullDatabaseSnapshot();
      const hasMeaningfulSnapshot = hasMeaningfulCloudData(currentSnapshot);
      const hasPendingChanges =
        hadScheduledSync ||
        dirtyCollections.size > 0 ||
        offlineStatus.pendingDatabaseSync ||
        offlineStatus.pendingUploadsCount > 0 ||
        (cloudState.lastSyncTimestamp ? lastLocalMutationAt > cloudState.lastSyncTimestamp : lastLocalMutationAt > 0);

      // NUNCA envia snapshot vazio na troca de aba, reload ou logout — evita zerar a planilha Google Sheets!
      if (cloudReady && hasPendingChanges && (hasMeaningfulSnapshot || dirtyCollections.size > 0)) {
        try {
          if (offlineStatus.pendingUploadsCount > 0) {
            await flushOfflineQueue().catch(() => {});
          }
          const stillNeedsPush =
            (dirtyCollections.size > 0 ||
              getOfflineStorageStatus().pendingDatabaseSync ||
              hadScheduledSync) &&
            hasMeaningfulSnapshot;

          if (stillNeedsPush) {
            const pushed = await this.pushToCloud({
              silent: true,
              skipPreMerge: false,
              keepalive: options?.keepalive,
            });
            cloudSaved = Boolean(pushed);
          } else {
            cloudSaved = offlineStatus.pendingUploadsCount === 0;
          }
        } catch {
          markDatabaseSyncDirty(true);
        }
      }

      lastExitSaveCompletedAt = Date.now();
      return { localSaved, cloudSaved };
    })().finally(() => {
      inFlightSaveAllPromise = null;
    });

    return inFlightSaveAllPromise;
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
      const offlineStatus = getOfflineStorageStatus();
      const hasLocalPending =
        !switchedUrl && (dirtyCollections.size > 0 || offlineStatus.pendingDatabaseSync);
      let appliedCount = 0;
      if (cloudData && typeof cloudData === 'object') {
        appliedCount = hasLocalPending
          ? this.mergeRemoteSnapshot(cloudData)
          : this.applyDatabaseSnapshot(cloudData);
      }
      if (activeUrl) setLastConnectedDbUrl(activeUrl);
      if (remoteRev > lastKnownCloudRev) lastKnownCloudRev = remoteRev;
      const postPullSnapshot = this.getFullDatabaseSnapshot();
      persistSnapshotToIndexedDB(postPullSnapshot);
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
      saveDriveConfig({
        syncStatus: 'connected',
        lastSyncTimestamp: Date.now(),
        lastMessage: undefined,
      });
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

  async pullFromSheetsRecovery(): Promise<any> {
    if (demoSandboxActive) {
      throw new Error('Saia do Modo Demonstração antes de recuperar dados da planilha Google Sheets.');
    }
    const activeUrl = getEffectiveDriveUrl();
    cloudState = { ...cloudState, syncing: true, lastError: null };
    notify();

    try {
      const res = await reconstructDatabaseFromSheets();
      const sheetData = res?.data;
      const remoteRev = extractCloudRev(res);
      let appliedCount = 0;

      if (sheetData && typeof sheetData === 'object' && hasMeaningfulCloudData(sheetData)) {
        dirtyCollections.clear();
        deletedIdsByCollection.clear();
        clearPendingSyncMetadata();
        markDatabaseSyncDirty(false);
        appliedCount = this.applyDatabaseSnapshot(sheetData);
        if (activeUrl) setLastConnectedDbUrl(activeUrl);
        if (remoteRev > lastKnownCloudRev) lastKnownCloudRev = remoteRev;
        const postRecSnap = this.getFullDatabaseSnapshot();
        persistSnapshotToIndexedDB(postRecSnap);
        await writeDatabaseSnapshotToLocal(postRecSnap, { dirtyCollections: [], deletedIds: {} });
        await saveLocalBackupSnapshot(postRecSnap, {
          reason: 'cloud_pull',
          label: 'Recuperação direta da Planilha Google Sheets',
          sourceUrl: activeUrl || undefined,
        });
      }

      cloudState = {
        bootstrapping: false,
        loadedFromCloud: true,
        syncing: false,
        lastSyncTimestamp: Date.now(),
        lastError: null,
        source: res?.source || 'sheets-reconstructed',
        cloudRev: lastKnownCloudRev,
      };
      saveDriveConfig({
        syncStatus: 'connected',
        lastSyncTimestamp: Date.now(),
        lastMessage: res?.message,
      });
      notify();
      return { ...res, appliedCount };
    } catch (err: any) {
      const msg = err?.message || 'Erro ao reconstruir banco diretamente da planilha Google Sheets.';
      cloudState = { ...cloudState, syncing: false, lastError: msg };
      saveDriveConfig({ syncStatus: 'error', lastMessage: msg });
      notify();
      throw err;
    }
  },

  async listLocalBackups(): Promise<LocalBackupRecord[]> {
    return listLocalBackupSnapshots();
  },

  async listLocalFolderArtifacts(): Promise<LocalArtifactFileEntry[]> {
    return listLocalArtifactFiles();
  },

  async syncLocalSheetsXlsxNow(): Promise<{
    ok: boolean;
    tabsExported: number;
    rowsExported: number;
  }> {
    const snapshot = this.getFullDatabaseSnapshot();
    await flushDatabaseSnapshotMirrorNow(snapshot, {
      dirtyCollections: Array.from(dirtyCollections),
      deletedIds: serializeDeletedIdsMap(),
    });
    return writePlanilhasToLocal(snapshot);
  },

  async createLocalCheckpointNow(label?: string): Promise<{
    backupRecord: LocalBackupRecord | null;
    checkpointResult: {
      ok: boolean;
      jsonFileName?: string;
      xlsxFileName?: string;
      tabsExported?: number;
      rowsExported?: number;
    };
  }> {
    const snapshot = this.getFullDatabaseSnapshot();
    await writeDatabaseSnapshotToLocal(snapshot, {
      dirtyCollections: Array.from(dirtyCollections),
      deletedIds: serializeDeletedIdsMap(),
      includeXlsxNow: true,
    });
    const backupRecord = await saveLocalBackupSnapshot(snapshot, {
      reason: 'manual',
      label: label?.trim() || 'Checkpoint & Planilha Local Manual',
      sourceUrl: getEffectiveDriveUrl() || undefined,
    });
    const checkpointResult = await writeLocalCheckpointFiles(snapshot, {
      reason: 'manual',
      label: label?.trim() || 'Checkpoint Local Manual',
      includeXlsx: true,
    });
    return { backupRecord, checkpointResult };
  },

  async downloadLocalArtifact(
    folder: LocalArtifactFolder,
    fileName: string
  ): Promise<boolean> {
    return downloadLocalArtifactFile(folder, fileName);
  },

  async restoreFromLocalArtifact(
    folder: LocalArtifactFolder,
    fileName: string,
    options?: { syncCloud?: boolean }
  ): Promise<{
    appliedCount: number;
    cloudSynced: boolean;
    warning?: string;
    tabsCount?: number;
  }> {
    if (demoSandboxActive) {
      throw new Error('Saia do Modo Demonstração antes de restaurar um arquivo local.');
    }
    const readRes = await readLocalArtifactSnapshot(folder, fileName);
    if (!readRes || !readRes.snapshot || typeof readRes.snapshot !== 'object') {
      throw new Error(`Não foi possível ler ou interpretar o arquivo "${fileName}".`);
    }

    if (autoSyncTimer) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = null;
    }

    dirtyCollections.clear();
    deletedIdsByCollection.clear();
    clearPendingSyncMetadata();
    setStoredLastResetAt('');

    const appliedCount = this.applyDatabaseSnapshot(readRes.snapshot);
    const snapshot = this.getFullDatabaseSnapshot();
    await flushDatabaseSnapshotMirrorNow(snapshot, { dirtyCollections: [], deletedIds: {} });

    let cloudSynced = false;
    let warning: string | undefined;
    const shouldSync =
      options?.syncCloud !== false &&
      isCloudActive() &&
      hasValidCloudUrl() &&
      (typeof navigator === 'undefined' || navigator.onLine !== false);

    if (shouldSync) {
      try {
        await this.pushToCloud({ silent: false, skipPreMerge: true });
        cloudSynced = true;
      } catch (err: any) {
        markDatabaseSyncDirty(true);
        warning =
          err?.message ||
          'Restaurado localmente, mas não foi possível enviar agora para a nuvem (ficou na fila).';
      }
    } else if (options?.syncCloud !== false && hasValidCloudUrl()) {
      markDatabaseSyncDirty(true);
      warning = 'Restaurado localmente. Será sincronizado assim que a internet voltar.';
    }

    notify();
    return { appliedCount, cloudSynced, warning, tabsCount: readRes.tabsCount };
  },

  async importSnapshotFromFile(
    file: File,
    options?: { syncCloud?: boolean }
  ): Promise<{
    appliedCount: number;
    cloudSynced: boolean;
    warning?: string;
    format: 'xlsx' | 'json';
    tabsCount?: number;
  }> {
    if (demoSandboxActive) {
      throw new Error('Saia do Modo Demonstração antes de importar um banco local.');
    }
    const lower = (file.name || '').toLowerCase();
    let parsedSnapshot: Record<string, any>;
    let format: 'xlsx' | 'json' = 'json';
    let tabsCount: number | undefined;

    if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      format = 'xlsx';
      const buf = await file.arrayBuffer();
      const parsed = parseSnapshotFromExcelBuffer(buf);
      parsedSnapshot = parsed.snapshot;
      tabsCount = parsed.tabsImported;
    } else {
      const text = await file.text();
      const raw = JSON.parse(text);
      if (!raw || typeof raw !== 'object') {
        throw new Error('Arquivo JSON inválido.');
      }
      const { _meta, _backupMeta, _checkpointMeta, ...rest } = raw;
      parsedSnapshot = rest;
    }

    if (autoSyncTimer) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = null;
    }

    dirtyCollections.clear();
    deletedIdsByCollection.clear();
    clearPendingSyncMetadata();
    setStoredLastResetAt('');

    const appliedCount = this.applyDatabaseSnapshot(parsedSnapshot);
    const snapshot = this.getFullDatabaseSnapshot();
    await flushDatabaseSnapshotMirrorNow(snapshot, { dirtyCollections: [], deletedIds: {} });

    let cloudSynced = false;
    let warning: string | undefined;
    const shouldSync =
      options?.syncCloud !== false &&
      isCloudActive() &&
      hasValidCloudUrl() &&
      (typeof navigator === 'undefined' || navigator.onLine !== false);

    if (shouldSync) {
      try {
        await this.pushToCloud({ silent: false, skipPreMerge: true });
        cloudSynced = true;
      } catch (err: any) {
        markDatabaseSyncDirty(true);
        warning =
          err?.message ||
          'Importado localmente, mas não foi possível enviar agora para a nuvem (ficou na fila).';
      }
    } else if (options?.syncCloud !== false && hasValidCloudUrl()) {
      markDatabaseSyncDirty(true);
      warning = 'Importado localmente. Será enviado para a nuvem assim que conectar.';
    }

    notify();
    return { appliedCount, cloudSynced, warning, format, tabsCount };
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
      (typeof navigator === 'undefined' || navigator.onLine !== false);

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
      installmentValueOverride?: number;
      originalInstallmentValue?: number;
      discountPercent?: number;
      discountAmount?: number;
      discountReason?: string;
      packageId?: string;
      packageName?: string;
      enrollmentFee?: number;
      enrollmentPaymentStatus?: 'Pago' | 'Agendado';
      materialFee?: number;
      workbooksCount?: number;
      materialPaymentMethod?: string;
      materialInstallments?: number;
      entryPaymentDate?: string;
      paymentMethod?: string;
      sellerName?: string;
      schoolRepresentativeName?: string;
      contractedCourses?: StudentCourseEnrollment[];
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

    const repPool = getEligibleSchoolRepresentatives({
      colaboradores: state.colaboradores,
      userAccounts: state.userAccounts,
      representatives: state.schoolRepresentatives,
      schoolInfo: state.schoolInfo,
    });
    const resolvedRepName =
      (opts?.schoolRepresentativeName || '').trim() ||
      repPool.defaultName ||
      state.schoolInfo.directorName ||
      '';
    const defaultRep =
      state.schoolRepresentatives.find((r) => r.name === resolvedRepName) ||
      state.schoolRepresentatives.find((r) => r.isDefault) ||
      state.schoolRepresentatives[0];

    const defaultWits = (state.defaultWitnesses || []).filter((w) => w.isDefault).slice(0, 2);
    const fallbackWits = defaultWits.length >= 2 ? defaultWits : (state.defaultWitnesses || []).slice(0, 2);

    const effectiveCourses =
      opts?.contractedCourses && opts.contractedCourses.length > 0
        ? normalizeCourseEnrollmentStatuses(opts.contractedCourses)
        : resolveStudentEnrolledCourses(student, state.classes, state.courses);
    const courseSummary =
      effectiveCourses.length > 0 ? summarizeContractedCourses(effectiveCourses) : null;

    const resolvedPackageId = opts?.packageId || student.packageId;
    const resolvedPackageName = (opts?.packageName || student.packageName || '').trim() || undefined;
    const installments = Math.max(
      1,
      Number(
        opts?.installments ||
          student.packageDurationMonths ||
          (effectiveCourses.length > 1 && courseSummary
            ? courseSummary.totalDurationMonths
            : course?.durationMonths || 12)
      )
    );
    const enrollmentFee = Math.max(0, Number(opts?.enrollmentFee ?? student.enrollmentFee ?? 0));
    const materialFee = Math.max(0, Number(opts?.materialFee ?? student.materialFee ?? 0));
    const workbooksCount = Math.max(0, Number(opts?.workbooksCount ?? student.workbooksCount ?? 4));
    const materialPaymentMethod = (opts?.materialPaymentMethod || student.materialPaymentMethod || 'Isento').trim();
    const materialInstallments = Math.max(0, Number(opts?.materialInstallments ?? student.materialInstallments ?? 0));
    const hasOverrideTotal =
      typeof opts?.totalAmountOverride === 'number' && opts.totalAmountOverride > 0;
    const hasOverrideInstallment =
      typeof opts?.installmentValueOverride === 'number' && opts.installmentValueOverride > 0;
    const isMulti = effectiveCourses.length > 1 && Boolean(courseSummary);

    const installmentValue = hasOverrideInstallment
      ? Number(opts!.installmentValueOverride!.toFixed(2))
      : hasOverrideTotal
      ? Number((Math.max(0, opts!.totalAmountOverride! - enrollmentFee - materialFee) / installments).toFixed(2))
      : resolvedPackageId || resolvedPackageName
      ? Number(student.monthlyFee || course?.monthlyFee || 0)
      : isMulti && courseSummary
      ? Number((courseSummary.totalTuitionAmount / installments).toFixed(2))
      : Number(student.monthlyFee || course?.monthlyFee || 0);
    const totalAmount = hasOverrideTotal
      ? Number(opts!.totalAmountOverride!.toFixed(2))
      : hasOverrideInstallment || resolvedPackageId || resolvedPackageName
      ? Number((installmentValue * installments + enrollmentFee + materialFee).toFixed(2))
      : isMulti && courseSummary
      ? Number((courseSummary.totalTuitionAmount + enrollmentFee + materialFee).toFixed(2))
      : Number((installmentValue * installments + enrollmentFee + materialFee).toFixed(2));

    const originalInstallmentValue =
      typeof opts?.originalInstallmentValue === 'number' && opts.originalInstallmentValue > 0
        ? Number(opts.originalInstallmentValue.toFixed(2))
        : typeof student.baseMonthlyFee === 'number' && student.baseMonthlyFee > 0
        ? Number(student.baseMonthlyFee.toFixed(2))
        : undefined;
    const computedDiscountAmount =
      typeof opts?.discountAmount === 'number'
        ? Number(Math.max(0, opts.discountAmount).toFixed(2))
        : originalInstallmentValue && originalInstallmentValue > installmentValue
        ? Number((originalInstallmentValue - installmentValue).toFixed(2))
        : 0;
    const computedDiscountPercent =
      typeof opts?.discountPercent === 'number'
        ? Number(Math.max(0, opts.discountPercent).toFixed(2))
        : typeof student.discountPercent === 'number'
        ? Number(Math.max(0, student.discountPercent).toFixed(2))
        : originalInstallmentValue && originalInstallmentValue > installmentValue
        ? Number((((originalInstallmentValue - installmentValue) / originalInstallmentValue) * 100).toFixed(2))
        : 0;
    const resolvedDiscountReason = (opts?.discountReason ?? student.discountReason ?? '').trim() || undefined;

    const effectiveEntry =
      (opts?.entryPaymentDate || student.enrollmentDate || new Date().toISOString().split('T')[0]).split('T')[0];
    const startDate = effectiveEntry;
    const clampedDueDay = Math.max(1, Math.min(31, Number(student.dueDay || 10)));
    const enrollmentDueDate = student.enrollmentDueDate || student.enrollmentDate || startDate;
    const enrollmentPaymentStatus =
      opts?.enrollmentPaymentStatus ?? student.enrollmentPaymentStatus;
    const endDate =
      calculateInstallmentEndDate(effectiveEntry, installments) || effectiveEntry;
    const contractNum =
      opts?.contractNumber?.trim() || this.allocateNextContractNumber();
    const splitsList = opts?.saleSplits && opts.saleSplits.length > 0 ? opts.saleSplits : undefined;
    const rawSeller =
      opts?.sellerName !== undefined
        ? opts.sellerName
        : splitsList
        ? splitsList.map((s) => s.name).join(' / ')
        : '';
    const sellerName = isGenericSellerPlaceholder(rawSeller) ? '' : rawSeller.trim();

    const combinedCourseName =
      (courseSummary?.combinedCourseNames ? courseSummary.combinedCourseNames : '') ||
      student.individualCourseName ||
      student.courseName ||
      course?.name ||
      '';
    const combinedClassName =
      (courseSummary?.combinedActiveClassNames ? courseSummary.combinedActiveClassNames : '') ||
      student.className ||
      cls?.name ||
      '';

    const dataMap = {
      schoolInfo: state.schoolInfo,
      student,
      classItem: cls,
      course,
      contractNumber: contractNum,
      totalAmount,
      enrollmentFee,
      enrollmentDueDate,
      enrollmentDate: student.enrollmentDate || startDate,
      installments,
      installmentValue,
      dueDay: clampedDueDay,
      startDate,
      endDate,
      sellerName,
      representative: defaultRep,
      schoolRepresentativeName: resolvedRepName,
      contractedCourses: effectiveCourses.length > 0 ? effectiveCourses : undefined,
      courseDeliveryMode: courseSummary?.deliveryMode,
      studentProfession: student.profession || 'Estudante',
      paymentMethod: opts?.paymentMethod || 'PIX / Boleto',
      entryPaymentDate: effectiveEntry,
      administrativeFee: 0,
      punctualityDiscountPercent: 10,
      materialFee,
      workbooksCount,
      materialPaymentMethod,
      materialInstallments,
      customCourseName: combinedCourseName,
      customClassName: combinedClassName,
      packageId: resolvedPackageId,
      packageName: resolvedPackageName,
      originalInstallmentValue,
      discountPercent: computedDiscountPercent > 0 ? computedDiscountPercent : undefined,
      discountAmount: computedDiscountAmount > 0 ? computedDiscountAmount : undefined,
      discountReason: resolvedDiscountReason,
    };
    const isManualSigned = Boolean(opts?.manualSigned);
    const repMap = buildDataReplacementMap(dataMap);
    const renderedText =
      !isManualSigned && template ? renderContractFromTemplate(template, repMap, dataMap) : undefined;

    const contratante = getEffectiveContratanteFromStudent(student);
    const newContract: Contract = {
      id: `ct-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      contractNumber: contractNum,
      studentId: student.id,
      studentName: student.name,
      studentCpf: student.cpf,
      responsibleName: contratante.name || student.name,
      responsibleCpf: contratante.cpf || student.cpf,
      courseName: combinedCourseName,
      className: combinedClassName,
      packageId: resolvedPackageId,
      packageName: resolvedPackageName,
      contractedCourses: effectiveCourses.length > 0 ? effectiveCourses : undefined,
      courseDeliveryMode: courseSummary?.deliveryMode,
      totalAmount,
      originalInstallmentValue,
      discountPercent: computedDiscountPercent > 0 ? computedDiscountPercent : undefined,
      discountAmount: computedDiscountAmount > 0 ? computedDiscountAmount : undefined,
      discountReason: resolvedDiscountReason,
      enrollmentFee,
      enrollmentDueDate,
      enrollmentPaymentStatus,
      materialFee,
      workbooksCount,
      materialPaymentMethod,
      materialInstallments,
      installments,
      installmentValue,
      dueDay: clampedDueDay,
      startDate,
      endDate,
      status: isManualSigned ? 'Assinado' : opts?.status || 'Pendente',
      manualSigned: isManualSigned || undefined,
      isLockedSigned: false,
      templateId: isManualSigned ? undefined : template?.id,
      templateVersion: isManualSigned ? undefined : template?.version || 2,
      documentVersion: 1,
      paymentMethod: opts?.paymentMethod || 'PIX / Boleto',
      entryPaymentDate: effectiveEntry,
      sellerName,
      saleSplits: splitsList,
      leadId: opts?.leadId,
      schoolRepresentativeName: resolvedRepName,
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
      signedByName: isManualSigned ? contratante.name || student.name : undefined,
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
      installmentValueOverride?: number;
      originalInstallmentValue?: number;
      discountPercent?: number;
      discountAmount?: number;
      discountReason?: string;
      packageId?: string;
      packageName?: string;
      enrollmentFee?: number;
      enrollmentPaymentStatus?: 'Pago' | 'Agendado';
      materialFee?: number;
      workbooksCount?: number;
      materialPaymentMethod?: string;
      materialInstallments?: number;
      entryPaymentDate?: string;
      paymentMethod?: string;
      sellerName?: string;
      schoolRepresentativeName?: string;
      contractedCourses?: StudentCourseEnrollment[];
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

    const rawEnrolledCourses =
      options?.contractedCourses && options.contractedCourses.length > 0
        ? options.contractedCourses
        : studentData.enrolledCourses;
    const normalizedEnrolledCourses =
      Array.isArray(rawEnrolledCourses) && rawEnrolledCourses.length > 0
        ? normalizeCourseEnrollmentStatuses(rawEnrolledCourses)
        : undefined;
    const primaryCourse =
      normalizedEnrolledCourses?.find((ec) => ec.status === 'Em andamento' && ec.isPrimary) ||
      normalizedEnrolledCourses?.find((ec) => ec.status === 'Em andamento') ||
      normalizedEnrolledCourses?.[0];

    const seededStudent = {
      ...studentData,
      id,
      academicHistory: [],
      ...(primaryCourse
        ? {
            classId: primaryCourse.classId || studentData.classId,
            className: primaryCourse.className || studentData.className,
            courseId: primaryCourse.courseId || studentData.courseId,
            courseName: primaryCourse.courseName || studentData.courseName,
            individualCourseName: primaryCourse.courseName || studentData.individualCourseName,
            currentModule: primaryCourse.currentModule || primaryCourse.initialModule || studentData.currentModule,
            customScheduleDays: primaryCourse.scheduleDays || studentData.customScheduleDays,
            customScheduleTime: primaryCourse.scheduleTime || studentData.customScheduleTime,
            customRoom: primaryCourse.room || studentData.customRoom,
          }
        : {}),
    } as Student;

    const resolvedClass = resolveClassForStudent(seededStudent, state.classes);
    const enrollmentPaymentStatus =
      options?.enrollmentPaymentStatus ?? studentData.enrollmentPaymentStatus;

    const courseSummary = normalizedEnrolledCourses
      ? summarizeContractedCourses(normalizedEnrolledCourses)
      : null;

    const newStudent: Student = {
      ...seededStudent,
      enrolledCourses: normalizedEnrolledCourses,
      enrollmentPaymentStatus,
      packageId: options?.packageId ?? studentData.packageId,
      packageName: options?.packageName ?? studentData.packageName,
      packageDurationMonths: options?.installments ?? studentData.packageDurationMonths,
      baseMonthlyFee: options?.originalInstallmentValue ?? studentData.baseMonthlyFee,
      discountPercent: options?.discountPercent ?? studentData.discountPercent,
      discountReason: options?.discountReason ?? studentData.discountReason,
      classId: resolvedClass?.id || seededStudent.classId,
      className: resolvedClass?.name || seededStudent.className,
      enrollmentNumber,
      id,
      academicHistory: [
        {
          semester,
          courseName: courseSummary?.combinedCourseNames || seededStudent.courseName,
          finalGrade: 0,
          attendancePercentage: 100,
          status: 'Em curso',
        },
      ],
    };

    state.students = [newStudent, ...state.students];
    setStored('students', state.students);

    const postAddSync = reconcileStudentClassEnrollmentsInMemory(state.students, state.classes);
    if (postAddSync.changed) {
      state.students = postAddSync.students;
      state.classes = postAddSync.classes;
      if (postAddSync.studentsChanged) setStored('students', state.students);
      if (postAddSync.classesChanged) setStored('classes', state.classes);
    }

    const course = state.courses.find(
      (cr) => cr.id === newStudent.courseId || cr.name === newStudent.courseName
    );
    const totalInstallments = Math.max(
      1,
      Math.min(
        72,
        Number(
          options?.installments ||
            newStudent.packageDurationMonths ||
            (normalizedEnrolledCourses && normalizedEnrolledCourses.length > 1 && courseSummary
              ? courseSummary.totalDurationMonths
              : course?.durationMonths || 12)
        )
      )
    );
    const enrollmentFee = Math.max(0, Number(options?.enrollmentFee ?? newStudent.enrollmentFee ?? 0));
    const materialFee = Math.max(0, Number(options?.materialFee ?? newStudent.materialFee ?? 0));

    if (!options?.skipAutoContract) {
      this.createOfficialContractForStudent(newStudent, {
        installments: totalInstallments,
        installmentValueOverride: options?.installmentValueOverride,
        originalInstallmentValue: options?.originalInstallmentValue,
        discountPercent: options?.discountPercent,
        discountAmount: options?.discountAmount,
        discountReason: options?.discountReason,
        packageId: newStudent.packageId,
        packageName: newStudent.packageName,
        enrollmentFee,
        enrollmentPaymentStatus,
        materialFee,
        workbooksCount: options?.workbooksCount ?? newStudent.workbooksCount,
        materialPaymentMethod: options?.materialPaymentMethod ?? newStudent.materialPaymentMethod,
        materialInstallments: options?.materialInstallments ?? newStudent.materialInstallments,
        entryPaymentDate: options?.entryPaymentDate || newStudent.enrollmentDate,
        paymentMethod: options?.paymentMethod,
        sellerName: options?.sellerName,
        schoolRepresentativeName: options?.schoolRepresentativeName,
        contractedCourses: normalizedEnrolledCourses,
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
        const matDue = (newStudent.enrollmentDueDate || newStudent.enrollmentDate || todayStr).split('T')[0];
        const isMatPaid = newStudent.enrollmentPaymentStatus === 'Pago';
        const matRefDate = matDue ? new Date(matDue + 'T12:00:00') : today;
        const matRefMonth = !Number.isNaN(matRefDate.getTime())
          ? `${String(matRefDate.getMonth() + 1).padStart(2, '0')}/${matRefDate.getFullYear()}`
          : `${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
        createdBillets.push({
          id: `billet-${baseId}-mat`,
          billetNumber: `23793.${Math.floor(10000 + Math.random() * 90000)} ${Math.floor(10000 + Math.random() * 90000)}.${Math.floor(100000 + Math.random() * 900000)} ${Math.floor(10000 + Math.random() * 90000)}.${Math.floor(100000 + Math.random() * 900000)} 1 ${feeCents}`,
          studentId: id,
          studentName: newStudent.name,
          studentCpf: newStudent.cpf,
          courseName: courseSummary?.combinedCourseNames || newStudent.courseName,
          className: courseSummary?.combinedActiveClassNames || newStudent.className,
          amount: enrollmentFee,
          dueDate: matDue,
          status: isMatPaid ? 'Pago' : matDue < todayStr ? 'Vencido' : 'Aberto',
          paidDate: isMatPaid ? newStudent.enrollmentPaidDate || todayStr : undefined,
          paymentDate: isMatPaid ? newStudent.enrollmentPaidDate || todayStr : undefined,
          paidAmount: isMatPaid ? enrollmentFee : undefined,
          paymentMethod: isMatPaid ? 'Pix' : undefined,
          barcode: `23791${Math.floor(1000000000 + Math.random() * 9000000000)}${Math.floor(1000000000 + Math.random() * 9000000000)}`,
          referenceMonth: `Matrícula (${matRefMonth})`,
        });
      }

      const installmentBilletAmount =
        typeof options?.installmentValueOverride === 'number' && options.installmentValueOverride > 0
          ? Number(options.installmentValueOverride.toFixed(2))
          : typeof options?.totalAmountOverride === 'number' && options.totalAmountOverride > 0
          ? Number((Math.max(0, options.totalAmountOverride - enrollmentFee - materialFee) / totalInstallments).toFixed(2))
          : newStudent.packageId || newStudent.packageName
          ? Number(newStudent.monthlyFee || 0)
          : normalizedEnrolledCourses && normalizedEnrolledCourses.length > 1 && courseSummary
          ? Number((courseSummary.totalTuitionAmount / totalInstallments).toFixed(2))
          : Number(newStudent.monthlyFee || 0);

      if (installmentBilletAmount > 0) {
        const dueDay = Math.max(1, Math.min(31, Number(newStudent.dueDay || 10)));
        const amountCents = String(Math.round(installmentBilletAmount * 100)).padStart(14, '0');
        const entryBase = (options?.entryPaymentDate || newStudent.enrollmentDate || todayStr).split('T')[0];
        const parsedMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(entryBase);
        const baseYear = parsedMatch ? Number(parsedMatch[1]) : today.getFullYear();
        const baseMonthZero = parsedMatch ? Number(parsedMatch[2]) - 1 : today.getMonth();

        // A 1ª parcela inicia sempre no mês seguinte à Data de Entrada (i = 1..totalInstallments)
        for (let i = 1; i <= totalInstallments; i++) {
          const totalMonthsIndex = baseYear * 12 + baseMonthZero + i;
          const targetYear = Math.floor(totalMonthsIndex / 12);
          const targetMonthZero = totalMonthsIndex % 12;
          const daysInMonth = new Date(targetYear, targetMonthZero + 1, 0).getDate();
          const targetDay = Math.min(dueDay, daysInMonth);
          const dueDateStr = `${String(targetYear).padStart(4, '0')}-${String(targetMonthZero + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
          const refMonth = `${String(targetMonthZero + 1).padStart(2, '0')}/${targetYear}`;
          createdBillets.push({
            id: `billet-${baseId}-${i}`,
            billetNumber: `23793.${Math.floor(10000 + Math.random() * 90000)} ${Math.floor(10000 + Math.random() * 90000)}.${Math.floor(100000 + Math.random() * 900000)} ${Math.floor(10000 + Math.random() * 90000)}.${Math.floor(100000 + Math.random() * 900000)} 1 ${amountCents}`,
            studentId: id,
            studentName: newStudent.name,
            studentCpf: newStudent.cpf,
            courseName: courseSummary?.combinedCourseNames || newStudent.courseName,
            className: courseSummary?.combinedActiveClassNames || newStudent.className,
            amount: installmentBilletAmount,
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
    const prev = state.students.find((s) => s.id === id);
    let finalUpdates: Partial<Student> = { ...updates };

    if (updates.enrolledCourses && updates.enrolledCourses.length > 0) {
      const normalized = normalizeCourseEnrollmentStatuses(updates.enrolledCourses);
      const primary =
        normalized.find((ec) => ec.status === 'Em andamento' && ec.isPrimary) ||
        normalized.find((ec) => ec.status === 'Em andamento') ||
        normalized[0];
      finalUpdates = {
        ...finalUpdates,
        enrolledCourses: normalized,
        ...(primary
          ? {
              classId: primary.classId || updates.classId || prev?.classId,
              className: primary.className || updates.className || prev?.className,
              courseId: primary.courseId || updates.courseId || prev?.courseId,
              courseName: primary.courseName || updates.courseName || prev?.courseName,
              individualCourseName:
                primary.courseName || updates.individualCourseName || prev?.individualCourseName,
              currentModule:
                primary.currentModule ||
                primary.initialModule ||
                updates.currentModule ||
                prev?.currentModule,
              customScheduleDays:
                primary.scheduleDays && primary.scheduleDays.length > 0
                  ? primary.scheduleDays
                  : updates.customScheduleDays,
              customScheduleTime: primary.scheduleTime || updates.customScheduleTime,
              customRoom: primary.room || updates.customRoom,
            }
          : {}),
      };
    }

    if (prev && finalUpdates.classId && finalUpdates.classId !== prev.classId && !finalUpdates.classTransferHistory) {
      const fromCls = state.classes.find((c) => c.id === prev.classId || c.name === prev.className);
      const toCls = state.classes.find((c) => c.id === finalUpdates.classId);
      if (toCls) {
        const nowIso = new Date().toISOString();
        const actor = state.currentUser?.name || 'Secretaria';
        const transferRec: ClassTransferRecord = {
          id: `trf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: nowIso,
          fromClassId: fromCls?.id || prev.classId,
          fromClassName: fromCls?.name || prev.className || 'Sem turma anterior',
          fromCourseName: prev.individualCourseName || prev.courseName,
          toClassId: toCls.id,
          toClassName: toCls.name,
          toCourseName: finalUpdates.individualCourseName || finalUpdates.courseName || toCls.courseName,
          reason: 'Alteração de turma / curso na ficha do aluno',
          transferredBy: actor,
        };
        const evt: StudentLifecycleEvent = {
          id: `evt-trf-${Date.now()}`,
          type: 'transferencia',
          date: nowIso,
          title: `Transferência: ${transferRec.fromClassName} ➔ ${transferRec.toClassName}`,
          details: `Curso: ${transferRec.toCourseName || toCls.courseName}`,
          reason: transferRec.reason,
          performedBy: actor,
        };
        finalUpdates = {
          ...finalUpdates,
          className: toCls.name,
          classTransferHistory: [transferRec, ...(prev.classTransferHistory || [])],
          lifecycleHistory: [evt, ...(prev.lifecycleHistory || [])],
        };
      }
    }

    state.students = state.students.map((s) => (s.id === id ? { ...s, ...finalUpdates } : s));
    const syncRes = reconcileStudentClassEnrollmentsInMemory(state.students, state.classes);
    state.students = syncRes.students;
    state.classes = syncRes.classes;
    setStored('students', state.students);
    if (syncRes.classesChanged) {
      setStored('classes', state.classes);
    }

    const updatedStudent = state.students.find((s) => s.id === id);
    if (updatedStudent) {
      const contratante = getEffectiveContratanteFromStudent(updatedStudent);
      const targetRespName = contratante.name || updatedStudent.name;
      const targetRespCpf = contratante.cpf || updatedStudent.cpf;
      const courseSummary =
        updatedStudent.enrolledCourses && updatedStudent.enrolledCourses.length > 0
          ? summarizeContractedCourses(updatedStudent.enrolledCourses)
          : null;

      const todayStr = new Date().toISOString().split('T')[0];
      let billetsChanged = false;
      state.billets = state.billets.map((b) => {
        if (b.studentId === id && b.status !== 'Cancelado') {
          const nextClass =
            (courseSummary?.combinedActiveClassNames ? courseSummary.combinedActiveClassNames : '') ||
            updatedStudent.className ||
            b.className;
          const nextCourse =
            (courseSummary?.combinedCourseNames ? courseSummary.combinedCourseNames : '') ||
            updatedStudent.individualCourseName ||
            updatedStudent.courseName ||
            b.courseName;
          const isMatBillet =
            b.id.endsWith('-mat') || (b.referenceMonth || '').toLowerCase().includes('matr');

          let nextBillet = b;
          let changedThis = false;

          if (
            isMatBillet &&
            (updates.enrollmentPaymentStatus !== undefined ||
              updates.enrollmentDueDate !== undefined ||
              updates.enrollmentFee !== undefined)
          ) {
            const nextDue = (
              updatedStudent.enrollmentDueDate ||
              updatedStudent.enrollmentDate ||
              b.dueDate
            ).split('T')[0];
            const effectiveStatus = updatedStudent.enrollmentPaymentStatus || (b.status === 'Pago' ? 'Pago' : 'Agendado');
            if (effectiveStatus === 'Pago') {
              const paidAmt =
                typeof updatedStudent.enrollmentFee === 'number' && updatedStudent.enrollmentFee > 0
                  ? updatedStudent.enrollmentFee
                  : b.amount;
              nextBillet = {
                ...nextBillet,
                dueDate: nextDue,
                amount: paidAmt,
                status: 'Pago',
                paidDate: b.paidDate || updatedStudent.enrollmentPaidDate || todayStr,
                paymentDate: b.paymentDate || updatedStudent.enrollmentPaidDate || todayStr,
                paidAmount: b.paidAmount ?? paidAmt,
                paymentMethod: b.paymentMethod || 'Pix',
              };
              changedThis = true;
            } else {
              const nextStatus = nextDue < todayStr ? 'Vencido' : 'Aberto';
              nextBillet = {
                ...nextBillet,
                dueDate: nextDue,
                amount:
                  typeof updatedStudent.enrollmentFee === 'number' && updatedStudent.enrollmentFee > 0
                    ? updatedStudent.enrollmentFee
                    : b.amount,
                status: nextStatus,
                paidDate: undefined,
                paymentDate: undefined,
                paidAmount: undefined,
              };
              changedThis = true;
            }
          }

          if (
            b.studentName !== updatedStudent.name ||
            b.studentCpf !== updatedStudent.cpf ||
            (nextBillet.status !== 'Pago' && (b.className !== nextClass || b.courseName !== nextCourse))
          ) {
            nextBillet = {
              ...nextBillet,
              studentName: updatedStudent.name,
              studentCpf: updatedStudent.cpf,
              className: nextBillet.status === 'Pago' ? nextBillet.className : nextClass,
              courseName: nextBillet.status === 'Pago' ? nextBillet.courseName : nextCourse,
            };
            changedThis = true;
          }

          if (changedThis) {
            billetsChanged = true;
            return nextBillet;
          }
        }
        return b;
      });
      if (billetsChanged) setStored('billets', state.billets);

      let contractsChanged = false;
      state.contracts = state.contracts.map((c) => {
        if (c.studentId === id && (!c.isLockedSigned || c.manualSigned)) {
          contractsChanged = true;
          return {
            ...c,
            studentName: updatedStudent.name,
            studentCpf: updatedStudent.cpf,
            responsibleName: targetRespName,
            responsibleCpf: targetRespCpf,
            className:
              (courseSummary?.combinedActiveClassNames ? courseSummary.combinedActiveClassNames : '') ||
              updatedStudent.className ||
              c.className,
            courseName:
              (courseSummary?.combinedCourseNames ? courseSummary.combinedCourseNames : '') ||
              updatedStudent.individualCourseName ||
              updatedStudent.courseName ||
              c.courseName,
            contractedCourses:
              updatedStudent.enrolledCourses && updatedStudent.enrolledCourses.length > 0
                ? updatedStudent.enrolledCourses
                : c.contractedCourses,
            courseDeliveryMode: courseSummary?.deliveryMode || c.courseDeliveryMode,
            studentProfession: updatedStudent.profession ?? c.studentProfession,
            dueDay: updatedStudent.dueDay ?? c.dueDay,
            enrollmentFee: updatedStudent.enrollmentFee ?? c.enrollmentFee,
            enrollmentDueDate: updatedStudent.enrollmentDueDate ?? c.enrollmentDueDate,
            enrollmentPaymentStatus:
              updatedStudent.enrollmentPaymentStatus ?? c.enrollmentPaymentStatus,
            materialFee: updatedStudent.materialFee ?? c.materialFee,
            workbooksCount: updatedStudent.workbooksCount ?? c.workbooksCount,
            materialPaymentMethod: updatedStudent.materialPaymentMethod ?? c.materialPaymentMethod,
            materialInstallments: updatedStudent.materialInstallments ?? c.materialInstallments,
          };
        }
        return c;
      });
      if (contractsChanged) setStored('contracts', state.contracts);
    }

    notify();
  },

  transferStudentClass(params: {
    studentId: string;
    toClassId: string;
    reason?: string;
    updateCourseFromClass?: boolean;
    updateOpenBillets?: boolean;
  }): Student {
    const student = state.students.find((s) => s.id === params.studentId);
    const toClass = state.classes.find((c) => c.id === params.toClassId);
    if (!student || !toClass) {
      throw new Error('Aluno ou turma de destino não encontrado.');
    }
    if (student.classId === toClass.id) {
      throw new Error('O aluno já está matriculado nesta turma.');
    }
    if (student.status === 'Cancelado') {
      throw new Error('Não é possível transferir um aluno com matrícula cancelada.');
    }

    const fromClass = state.classes.find(
      (c) => c.id === student.classId || c.name === student.className
    );
    const nowIso = new Date().toISOString();
    const actor = state.currentUser?.name || 'Secretaria';
    const cleanReason =
      String(params.reason || '').trim() || 'Solicitação de transferência de turma';

    const shouldUpdateCourse = Boolean(params.updateCourseFromClass);
    const nextCourseId = shouldUpdateCourse ? toClass.courseId : student.courseId || toClass.courseId;
    const nextCourseName = shouldUpdateCourse
      ? toClass.courseName
      : student.courseName || toClass.courseName;
    const nextIndividualCourse = shouldUpdateCourse
      ? toClass.courseName
      : student.individualCourseName || student.courseName || toClass.courseName;

    const transferRecord: ClassTransferRecord = {
      id: `trf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: nowIso,
      fromClassId: fromClass?.id || student.classId,
      fromClassName: fromClass?.name || student.className || 'Sem turma anterior',
      fromCourseName: student.individualCourseName || student.courseName,
      toClassId: toClass.id,
      toClassName: toClass.name,
      toCourseName: nextIndividualCourse,
      reason: cleanReason,
      transferredBy: actor,
    };

    const lifecycleEvt: StudentLifecycleEvent = {
      id: `evt-trf-${Date.now()}`,
      type: 'transferencia',
      date: nowIso,
      title: `Transferência de Turma: ${transferRecord.fromClassName} ➔ ${toClass.name}`,
      details: `Origem: ${transferRecord.fromClassName} (${transferRecord.fromCourseName || '-'}) • Destino: ${toClass.name} (${toClass.courseName})`,
      reason: cleanReason,
      performedBy: actor,
    };

    const updatedStudent: Student = {
      ...student,
      classId: toClass.id,
      className: toClass.name,
      courseId: nextCourseId,
      courseName: nextCourseName,
      individualCourseName: nextIndividualCourse,
      classTransferHistory: [transferRecord, ...(student.classTransferHistory || [])],
      lifecycleHistory: [lifecycleEvt, ...(student.lifecycleHistory || [])],
    };

    state.students = state.students.map((s) => (s.id === student.id ? updatedStudent : s));
    const syncRes = reconcileStudentClassEnrollmentsInMemory(state.students, state.classes);
    state.students = syncRes.students;
    state.classes = syncRes.classes;
    setStored('students', state.students);
    setStored('classes', state.classes);

    if (params.updateOpenBillets !== false) {
      let billetsChanged = false;
      state.billets = state.billets.map((b) => {
        if (b.studentId === student.id && (b.status === 'Aberto' || b.status === 'Vencido')) {
          billetsChanged = true;
          return {
            ...b,
            className: toClass.name,
            courseName: shouldUpdateCourse ? toClass.courseName : b.courseName,
          };
        }
        return b;
      });
      if (billetsChanged) setStored('billets', state.billets);
    }

    let contractsChanged = false;
    state.contracts = state.contracts.map((c) => {
      if (c.studentId === student.id && c.status !== 'Cancelado' && !c.isLockedSigned) {
        contractsChanged = true;
        return {
          ...c,
          className: toClass.name,
          courseName: shouldUpdateCourse ? toClass.courseName : c.courseName,
        };
      }
      return c;
    });
    if (contractsChanged) setStored('contracts', state.contracts);

    this.addNotification({
      title: 'Transferência de Turma',
      message: `${student.name} transferido(a) de ${transferRecord.fromClassName} para ${toClass.name}.`,
      type: 'info',
      link: '/secretaria',
    });

    notify();
    return updatedStudent;
  },

  suspendStudent(params: { studentId: string; reason?: string }): Student {
    const student = state.students.find((s) => s.id === params.studentId);
    if (!student) {
      throw new Error('Aluno não encontrado.');
    }
    if (student.status === 'Cancelado') {
      throw new Error('Não é possível suspender uma matrícula já cancelada.');
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const overdueList = state.billets.filter(
      (b) =>
        b.studentId === student.id &&
        (b.status === 'Vencido' || (b.status === 'Aberto' && b.dueDate < todayStr))
    );
    const overdueAmount = overdueList.reduce((acc, b) => acc + Number(b.amount || 0), 0);
    const nowIso = new Date().toISOString();
    const actor = state.currentUser?.name || 'Secretaria / Financeiro';
    const cleanReason =
      String(params.reason || '').trim() ||
      'Suspensão das aulas por falta de pagamento até regularização financeira';

    const lifecycleEvt: StudentLifecycleEvent = {
      id: `evt-susp-${Date.now()}`,
      type: 'suspensao',
      date: nowIso,
      title: 'Suspensão de Aulas (Financeiro)',
      details:
        overdueList.length > 0
          ? `${overdueList.length} parcela(s) em atraso • Total R$ ${overdueAmount.toFixed(2)}`
          : 'Suspensão preventiva aplicada até acerto financeiro',
      reason: cleanReason,
      performedBy: actor,
    };

    const updatedStudent: Student = {
      ...student,
      status: 'Suspenso',
      suspensionInfo: {
        suspendedAt: nowIso,
        reason: cleanReason,
        overdueCount: overdueList.length,
        overdueAmount,
        suspendedBy: actor,
      },
      lifecycleHistory: [lifecycleEvt, ...(student.lifecycleHistory || [])],
    };

    state.students = state.students.map((s) => (s.id === student.id ? updatedStudent : s));
    const syncRes = reconcileStudentClassEnrollmentsInMemory(state.students, state.classes);
    state.students = syncRes.students;
    state.classes = syncRes.classes;
    setStored('students', state.students);
    if (syncRes.classesChanged) setStored('classes', state.classes);

    this.addNotification({
      title: 'Aluno Suspenso por Pendência',
      message: `${student.name} está suspenso(a) das aulas até o acerto financeiro.`,
      type: 'warning',
      link: '/secretaria',
    });

    notify();
    return updatedStudent;
  },

  reactivateStudent(params: { studentId: string; reason?: string }): Student {
    const student = state.students.find((s) => s.id === params.studentId);
    if (!student) {
      throw new Error('Aluno não encontrado.');
    }

    const nowIso = new Date().toISOString();
    const actor = state.currentUser?.name || 'Secretaria / Financeiro';
    const cleanReason =
      String(params.reason || '').trim() || 'Acerto financeiro confirmado / Reativação da matrícula';

    const lifecycleEvt: StudentLifecycleEvent = {
      id: `evt-reat-${Date.now()}`,
      type: 'reativacao',
      date: nowIso,
      title: 'Matrícula Reativada',
      details: `Turma: ${student.className || 'Sem turma definida'}`,
      reason: cleanReason,
      performedBy: actor,
    };

    const updatedStudent: Student = {
      ...student,
      status: 'Ativo',
      suspensionInfo: student.suspensionInfo
        ? {
            ...student.suspensionInfo,
            reactivatedAt: nowIso,
            reactivatedBy: actor,
          }
        : undefined,
      lifecycleHistory: [lifecycleEvt, ...(student.lifecycleHistory || [])],
    };

    state.students = state.students.map((s) => (s.id === student.id ? updatedStudent : s));
    const syncRes = reconcileStudentClassEnrollmentsInMemory(state.students, state.classes);
    state.students = syncRes.students;
    state.classes = syncRes.classes;
    setStored('students', state.students);
    if (syncRes.classesChanged) setStored('classes', state.classes);

    this.addNotification({
      title: 'Aluno Reativado para as Aulas',
      message: `${student.name} voltou ao status Ativo na turma ${student.className || '-'}.`,
      type: 'success',
      link: '/secretaria',
    });

    notify();
    return updatedStudent;
  },

  cancelStudentEnrollment(params: {
    studentId: string;
    reason: string;
    notes?: string;
    billetAction?: 'cancel_all_open' | 'cancel_future_only' | 'keep_all';
    cancelContracts?: boolean;
  }): Student {
    const student = state.students.find((s) => s.id === params.studentId);
    if (!student) {
      throw new Error('Aluno não encontrado.');
    }

    const nowIso = new Date().toISOString();
    const todayStr = nowIso.split('T')[0];
    const actor = state.currentUser?.name || 'Secretaria';
    const cleanReason = String(params.reason || '').trim() || 'Cancelamento / Desistência do curso';
    const billetAction = params.billetAction || 'cancel_all_open';

    let canceledBilletsCount = 0;
    if (billetAction !== 'keep_all') {
      state.billets = state.billets.map((b) => {
        if (b.studentId !== student.id) return b;
        if (billetAction === 'cancel_all_open' && (b.status === 'Aberto' || b.status === 'Vencido')) {
          canceledBilletsCount++;
          return { ...b, status: 'Cancelado' as const };
        }
        if (
          billetAction === 'cancel_future_only' &&
          b.status === 'Aberto' &&
          (!b.dueDate || b.dueDate >= todayStr)
        ) {
          canceledBilletsCount++;
          return { ...b, status: 'Cancelado' as const };
        }
        return b;
      });
      if (canceledBilletsCount > 0) {
        setStored('billets', state.billets);
      }
    }

    let canceledContractsCount = 0;
    if (params.cancelContracts !== false) {
      state.contracts = state.contracts.map((c) => {
        if (c.studentId === student.id && c.status !== 'Cancelado') {
          canceledContractsCount++;
          return {
            ...c,
            status: 'Cancelado' as const,
            canceledAt: nowIso,
            cancellationReason: cleanReason,
            canceledBy: actor,
          };
        }
        return c;
      });
      if (canceledContractsCount > 0) {
        setStored('contracts', state.contracts);
      }
    }

    const lifecycleEvt: StudentLifecycleEvent = {
      id: `evt-canc-${Date.now()}`,
      type: 'cancelamento',
      date: nowIso,
      title: `Cancelamento de Matrícula (${student.className || 'Sem turma'})`,
      details: `${canceledContractsCount} contrato(s) rescindido(s) • ${canceledBilletsCount} boleto(s) cancelado(s) • Vaga liberada`,
      reason: cleanReason + (params.notes ? ` — ${params.notes}` : ''),
      performedBy: actor,
    };

    const updatedStudent: Student = {
      ...student,
      status: 'Cancelado',
      cancellationInfo: {
        canceledAt: nowIso,
        reason: cleanReason,
        notes: params.notes?.trim() || undefined,
        billetAction,
        canceledBilletsCount,
        canceledContractsCount,
        canceledBy: actor,
      },
      lifecycleHistory: [lifecycleEvt, ...(student.lifecycleHistory || [])],
    };

    state.students = state.students.map((s) => (s.id === student.id ? updatedStudent : s));
    const syncRes = reconcileStudentClassEnrollmentsInMemory(state.students, state.classes);
    state.students = syncRes.students;
    state.classes = syncRes.classes;
    setStored('students', state.students);
    setStored('classes', state.classes);

    this.addNotification({
      title: 'Matrícula e Contrato Cancelados',
      message: `${student.name} foi desligado(a) da turma ${student.className || '-'} e a vaga foi liberada.`,
      type: 'info',
      link: '/secretaria',
    });

    notify();
    return updatedStudent;
  },

  deleteStudent(id: string) {
    const student = state.students.find((s) => s.id === id);
    if (student && student.classId) {
      this.removeStudentFromClass(student.classId, id);
    }
    trackDeletedId('students', id);
    state.students = state.students.filter((s) => s.id !== id);
    const syncRes = reconcileStudentClassEnrollmentsInMemory(state.students, state.classes);
    state.students = syncRes.students;
    state.classes = syncRes.classes;
    setStored('students', state.students);
    if (syncRes.classesChanged) setStored('classes', state.classes);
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
      id: `class-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      enrolledStudentIds: [],
    };
    state.classes = sortClassesByWeekday([newClass, ...state.classes]);
    const syncAfterAddClass = reconcileStudentClassEnrollmentsInMemory(state.students, state.classes);
    state.students = syncAfterAddClass.students;
    state.classes = syncAfterAddClass.classes;
    if (syncAfterAddClass.studentsChanged) setStored('students', state.students);
    setStored('classes', state.classes);
    notify();
    return state.classes.find((c) => c.id === newClass.id) || newClass;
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
    const syncAfterUpdateClass = reconcileStudentClassEnrollmentsInMemory(state.students, state.classes);
    state.students = syncAfterUpdateClass.students;
    state.classes = syncAfterUpdateClass.classes;
    if (syncAfterUpdateClass.studentsChanged) setStored('students', state.students);
    setStored('classes', state.classes);
    notify();
  },

  deleteClass(id: string) {
    const targetClass = state.classes.find((c) => c.id === id);
    const remainingClasses = state.classes.filter((c) => c.id !== id);
    const hasSameNameSibling = targetClass?.name
      ? remainingClasses.some(
          (rc) => rc.name.trim().toLowerCase() === targetClass.name.trim().toLowerCase()
        )
      : false;

    const isTargetClassMatch = (cId?: string, cName?: string) => {
      if (cId && cId === id) return true;
      if (
        !cId &&
        targetClass?.name &&
        cName &&
        !hasSameNameSibling &&
        cName.trim().toLowerCase() === targetClass.name.trim().toLowerCase()
      ) {
        return true;
      }
      return false;
    };

    const enrolledSet = new Set(targetClass?.enrolledStudentIds || []);
    let studentsChanged = false;

    const nextStudents = state.students.map((s) => {
      const hasMainMatch =
        isTargetClassMatch(s.classId, s.className) ||
        (enrolledSet.has(s.id) && (!s.classId || s.classId === id));

      let coursesChanged = false;
      const nextEnrolledCourses = Array.isArray(s.enrolledCourses)
        ? s.enrolledCourses.map((ec) => {
            if (isTargetClassMatch(ec.classId, ec.className)) {
              coursesChanged = true;
              return {
                ...ec,
                classId: '',
                className: '',
              };
            }
            return ec;
          })
        : s.enrolledCourses;

      if (!hasMainMatch && !coursesChanged) return s;

      studentsChanged = true;
      const updatedStudent: Student = {
        ...s,
        ...(hasMainMatch ? { classId: '', className: '' } : {}),
        ...(coursesChanged ? { enrolledCourses: nextEnrolledCourses } : {}),
      };

      if (hasMainMatch && Array.isArray(nextEnrolledCourses)) {
        const anotherWithClass = nextEnrolledCourses.find(
          (ec) => ec.classId && ec.classId !== id && remainingClasses.some((rc) => rc.id === ec.classId)
        );
        if (anotherWithClass) {
          updatedStudent.classId = anotherWithClass.classId || '';
          updatedStudent.className = anotherWithClass.className || '';
        }
      }

      return updatedStudent;
    });

    trackDeletedId('classes', id);
    state.classes = remainingClasses;
    if (studentsChanged) {
      state.students = nextStudents;
      setStored('students', state.students);
    }
    setStored('classes', state.classes);
    notify();
  },

  addTeacher(teacherData: Omit<Teacher, 'id'>): Teacher {
    const newTeacher: Teacher = {
      ...teacherData,
      id: `teacher-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

    const isMatBillet =
      billet.id.endsWith('-mat') || (billet.referenceMonth || '').toLowerCase().includes('matr');
    if (isMatBillet && billet.studentId) {
      state.students = state.students.map((st) =>
        st.id === billet.studentId
          ? { ...st, enrollmentPaymentStatus: 'Pago', enrollmentPaidDate: paidDate }
          : st
      );
      setStored('students', state.students);

      state.contracts = state.contracts.map((ct) =>
        ct.studentId === billet.studentId && (!ct.isLockedSigned || ct.manualSigned)
          ? { ...ct, enrollmentPaymentStatus: 'Pago' }
          : ct
      );
      setStored('contracts', state.contracts);
    }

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

    // Se o aluno estava Suspenso por inadimplência e quitou todos os boletos vencidos, reativa automaticamente
    const suspendedStudent = state.students.find(
      (s) => s.id === billet.studentId && s.status === 'Suspenso'
    );
    if (suspendedStudent) {
      const todayCheck = new Date().toISOString().split('T')[0];
      const stillOverdue = state.billets.some(
        (b) =>
          b.studentId === suspendedStudent.id &&
          (b.status === 'Vencido' || (b.status === 'Aberto' && b.dueDate < todayCheck))
      );
      if (!stillOverdue) {
        this.reactivateStudent({
          studentId: suspendedStudent.id,
          reason: `Reativação automática após quitação do boleto ${billet.referenceMonth}`,
        });
        return;
      }
    }

    notify();
  },

  writeOffBilletsBatch(
    billetIds: string[],
    paymentMethod: 'Pix' | 'Boleto' | 'Cartão' | 'Débito' | 'Crédito' | 'Dinheiro',
    options?: {
      paidDateMode?: 'due_date' | 'today' | 'custom';
      customDate?: string;
      contaId?: string;
    }
  ): { count: number; totalAmount: number } {
    const idSet = new Set(billetIds);
    const targets = state.billets.filter((b) => idSet.has(b.id) && b.status !== 'Pago' && b.status !== 'Cancelado');
    if (targets.length === 0) return { count: 0, totalAmount: 0 };

    const todayStr = new Date().toISOString().split('T')[0];
    const mode = options?.paidDateMode || 'due_date';
    const targetAccount =
      (options?.contaId && (state.financialAccounts || []).find((a) => a.id === options.contaId)) ||
      (state.financialAccounts || []).find((a) => a.type !== 'cartao_credito') ||
      (state.financialAccounts || [])[0];

    const resolvePaidDate = (b: Billet) => {
      if (mode === 'today') return todayStr;
      if (mode === 'custom' && options?.customDate) return options.customDate.split('T')[0];
      return (b.dueDate || todayStr).split('T')[0];
    };

    let totalAmount = 0;
    const paidMap = new Map<string, string>();
    const matStudentIds = new Map<string, string>();
    const touchedStudentIds = new Set<string>();

    targets.forEach((b) => {
      const pDate = resolvePaidDate(b);
      paidMap.set(b.id, pDate);
      totalAmount += b.amount || 0;
      if (b.studentId) touchedStudentIds.add(b.studentId);
      const isMat =
        b.id.endsWith('-mat') || (b.referenceMonth || '').toLowerCase().includes('matr');
      if (isMat && b.studentId) {
        matStudentIds.set(b.studentId, pDate);
      }
    });

    state.billets = state.billets.map((b) => {
      const pDate = paidMap.get(b.id);
      if (!pDate) return b;
      return {
        ...b,
        status: 'Pago',
        paidDate: pDate,
        paymentDate: pDate,
        paidAmount: b.paidAmount || b.amount,
        paymentMethod,
      };
    });
    setStored('billets', state.billets);

    if (matStudentIds.size > 0) {
      state.students = state.students.map((st) => {
        const pDate = matStudentIds.get(st.id);
        if (!pDate) return st;
        return {
          ...st,
          enrollmentPaymentStatus: 'Pago',
          enrollmentPaidDate: pDate,
          enrollmentPaymentMethod:
            paymentMethod === 'Cartão' ? 'Crédito' : paymentMethod,
        };
      });
      setStored('students', state.students);

      state.contracts = state.contracts.map((ct) => {
        if (!matStudentIds.has(ct.studentId)) return ct;
        if (ct.isLockedSigned && !ct.manualSigned) return ct;
        return {
          ...ct,
          enrollmentPaymentStatus: 'Pago',
          enrollmentPaymentMethod:
            paymentMethod === 'Cartão' ? 'Crédito' : paymentMethod,
        };
      });
      setStored('contracts', state.contracts);
    }

    const stamp = Date.now();
    const newTxs: Transaction[] = targets.map((b, idx) => ({
      id: `tx-batch-${stamp}-${idx}`,
      type: 'receita',
      description: `Baixa em Lote (${b.referenceMonth}) - ${b.studentName}`,
      category: 'Mensalidades',
      amount: b.amount,
      date: paidMap.get(b.id) || todayStr,
      status: 'Confirmado',
      paymentMethod,
      contaId: targetAccount?.id,
    }));
    state.transactions = [...newTxs, ...state.transactions];
    setStored('transactions', state.transactions);

    if (targetAccount) {
      state.financialAccounts = (state.financialAccounts || []).map((acc) =>
        acc.id === targetAccount.id
          ? { ...acc, saldo: Number(((acc.saldo ?? 0) + totalAmount).toFixed(2)) }
          : acc
      );
      setStored('financialAccounts', state.financialAccounts);
    }

    this.addNotification({
      title: 'Baixa em Lote Registrada',
      message: `${targets.length} boleto(s) marcados como pagos (R$ ${totalAmount.toFixed(2)}) via ${paymentMethod}.`,
      type: 'success',
      link: '/adm',
    });

    // Reativa alunos suspensos caso não haja mais boletos em atraso
    for (const sId of touchedStudentIds) {
      const suspended = state.students.find((s) => s.id === sId && s.status === 'Suspenso');
      if (suspended) {
        const stillOverdue = state.billets.some(
          (b) =>
            b.studentId === sId &&
            (b.status === 'Vencido' || (b.status === 'Aberto' && b.dueDate < todayStr))
        );
        if (!stillOverdue) {
          this.reactivateStudent({
            studentId: sId,
            reason: 'Reativação automática após baixa em lote de boletos',
          });
        }
      }
    }

    notify();
    return { count: targets.length, totalAmount };
  },

  registerEnrollmentPayment(
    studentId: string,
    paymentMethod: 'Pix' | 'Débito' | 'Crédito' | 'Dinheiro' | 'Boleto',
    amount?: number,
    paidDateInput?: string,
    contaId?: string
  ) {
    const student = state.students.find((s) => s.id === studentId);
    const paidDate = (paidDateInput || new Date().toISOString().split('T')[0]).split('T')[0];

    const matBillet = state.billets.find(
      (b) =>
        b.studentId === studentId &&
        b.status !== 'Cancelado' &&
        (b.id.endsWith('-mat') || (b.referenceMonth || '').toLowerCase().includes('matr'))
    );

    const finalAmount =
      typeof amount === 'number' && amount >= 0
        ? amount
        : matBillet?.amount ?? student?.enrollmentFee ?? 0;

    const targetAccount =
      (contaId && (state.financialAccounts || []).find((a) => a.id === contaId)) ||
      (state.financialAccounts || []).find((a) => a.type !== 'cartao_credito') ||
      (state.financialAccounts || [])[0];

    if (matBillet) {
      state.billets = state.billets.map((b) =>
        b.id === matBillet.id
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
    }

    state.students = state.students.map((st) =>
      st.id === studentId
        ? {
            ...st,
            enrollmentPaymentStatus: 'Pago',
            enrollmentPaidDate: paidDate,
            enrollmentPaymentMethod: paymentMethod,
            enrollmentFee: st.enrollmentFee ?? finalAmount,
          }
        : st
    );
    setStored('students', state.students);

    state.contracts = state.contracts.map((ct) =>
      ct.studentId === studentId && (!ct.isLockedSigned || ct.manualSigned)
        ? {
            ...ct,
            enrollmentPaymentStatus: 'Pago',
            enrollmentPaymentMethod: paymentMethod,
          }
        : ct
    );
    setStored('contracts', state.contracts);

    if (finalAmount > 0) {
      const tx: Transaction = {
        id: 'tx-mat-' + Date.now(),
        type: 'receita',
        description: `Taxa de Matrícula (${paymentMethod}) - ${student?.name || matBillet?.studentName || 'Aluno'}`,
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
    }

    this.addNotification({
      title: 'Matrícula Paga',
      message: `Pagamento da matrícula de ${student?.name || 'aluno'} registrado via ${paymentMethod}${
        finalAmount > 0 ? ` (R$ ${finalAmount.toFixed(2)})` : ''
      }.`,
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

  addCoursePackage(pkgData: Omit<CoursePackage, 'id' | 'createdAt' | 'updatedAt'>): CoursePackage {
    const nowIso = new Date().toISOString();
    const newPkg: CoursePackage = {
      ...pkgData,
      id: `pkg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      active: pkgData.active !== false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.coursePackages = [newPkg, ...(state.coursePackages || [])];
    setStored('coursePackages', state.coursePackages);
    notify();
    return newPkg;
  },

  updateCoursePackage(id: string, updates: Partial<CoursePackage>) {
    const nowIso = new Date().toISOString();
    state.coursePackages = (state.coursePackages || []).map((p) =>
      p.id === id ? { ...p, ...updates, updatedAt: nowIso } : p
    );
    setStored('coursePackages', state.coursePackages);
    notify();
  },

  deleteCoursePackage(id: string) {
    trackDeletedId('coursePackages', id);
    state.coursePackages = (state.coursePackages || []).filter((p) => p.id !== id);
    setStored('coursePackages', state.coursePackages);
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
    const newRoom: Room = { ...roomData, id: `room-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` };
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
    const nowIso = new Date().toISOString();
    if (existingIndex >= 0) {
      const prev = state.attendance[existingIndex];
      state.attendance[existingIndex] = {
        ...prev,
        ...record,
        entries: record.entries,
        moduleName: record.moduleName !== undefined ? record.moduleName : prev.moduleName,
        lessonJustification:
          record.lessonJustification !== undefined ? record.lessonJustification : prev.lessonJustification,
        updatedAt: nowIso,
      };
    } else {
      state.attendance = [
        { ...record, id: 'att-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5), updatedAt: nowIso },
        ...state.attendance,
      ];
    }
    setStored('attendance', state.attendance);
    notify();
  },

  saveGrade(gradeData: Omit<GradeRecord, 'id' | 'finalAverage' | 'status'> & { id?: string }) {
    const targetClass = (state.classes || []).find((c) => c.id === gradeData.classId);
    const { config: gradingCfg } = resolveEffectiveGradingConfig(state.schoolInfo, targetClass);

    let avg = 0;
    let status: GradeRecord['status'] = 'Reprovado';
    let normalizedExam1 = Number(gradeData.exam1) || 0;
    let normalizedExam2 = Number(gradeData.exam2) || 0;
    let normalizedActivities = Number(gradeData.activities) || 0;

    if (Array.isArray(gradeData.assessments) && gradeData.assessments.length > 0) {
      const calc = computeFinalAverageFromScores(gradeData.assessments, gradingCfg);
      avg = calc.average;
      status = calc.status;
      normalizedExam1 = gradeData.assessments[0]?.score ?? normalizedExam1;
      normalizedExam2 = gradeData.assessments[1]?.score ?? normalizedExam2;
      normalizedActivities = gradeData.assessments[2]?.score ?? normalizedActivities;
    } else {
      const fallbackEntries = [
        { assessmentId: gradingCfg.assessments[0]?.id, score: normalizedExam1, weight: 40, maxScore: 10 },
        { assessmentId: gradingCfg.assessments[1]?.id, score: normalizedExam2, weight: 40, maxScore: 10 },
        { assessmentId: gradingCfg.assessments[2]?.id, score: normalizedActivities, weight: 20, maxScore: 10 },
      ];
      const calc = computeFinalAverageFromScores(fallbackEntries, gradingCfg);
      avg = calc.average;
      status = calc.status;
    }

    const targetModKey = normalizeClassKey(gradeData.moduleName || '');

    let existingIndex = -1;
    if (gradeData.id) {
      existingIndex = state.grades.findIndex((g) => g.id === gradeData.id);
    }
    if (existingIndex < 0) {
      existingIndex = state.grades.findIndex((g) => {
        if (g.classId !== gradeData.classId || g.studentId !== gradeData.studentId) return false;
        const gModKey = normalizeClassKey(g.moduleName || '');
        if (targetModKey) {
          return gModKey === targetModKey;
        }
        return !gModKey;
      });
    }

    const nowIso = new Date().toISOString();
    const { id: passedId, ...restGrade } = gradeData;
    const fullRecord: GradeRecord = {
      ...restGrade,
      exam1: normalizedExam1,
      exam2: normalizedExam2,
      activities: normalizedActivities,
      passingAverageApplied: gradingCfg.passingAverage,
      id:
        existingIndex >= 0
          ? state.grades[existingIndex].id
          : passedId || `grd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      finalAverage: avg,
      status,
      updatedAt: nowIso,
    };

    if (existingIndex >= 0) {
      const next = [...state.grades];
      next[existingIndex] = fullRecord;
      state.grades = next;
    } else {
      state.grades = [fullRecord, ...state.grades];
    }

    setStored('grades', state.grades);
    notify();
  },

  deleteGrade(id: string) {
    trackDeletedId('grades', id);
    state.grades = (state.grades || []).filter((g) => g.id !== id);
    setStored('grades', state.grades);
    notify();
  },

  addLessonLog(logData: Omit<LessonLog, 'id'>) {
    const newLog: LessonLog = {
      ...logData,
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      updatedAt: new Date().toISOString(),
    };
    state.lessonLogs = [newLog, ...state.lessonLogs];
    setStored('lessonLogs', state.lessonLogs);
    notify();
    return newLog;
  },

  updateLessonLog(id: string, updates: Partial<LessonLog>) {
    const next = (state.lessonLogs || []).map((l) =>
      l.id === id ? { ...l, ...updates, id: l.id, updatedAt: new Date().toISOString() } : l
    );
    state.lessonLogs = next;
    setStored('lessonLogs', next);
    notify();
  },

  deleteLessonLog(id: string) {
    trackDeletedId('lessonLogs', id);
    state.lessonLogs = (state.lessonLogs || []).filter((l) => l.id !== id);
    setStored('lessonLogs', state.lessonLogs);
    notify();
  },

  saveTeacherDiaryClosing(
    doc: Omit<TeacherDiaryClosingDocument, 'id'> & { id?: string }
  ): TeacherDiaryClosingDocument {
    const record: TeacherDiaryClosingDocument = {
      ...doc,
      id: doc.id || `diary-close-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    const list = [...(state.teacherDiaryClosings || [])];
    const idx = list.findIndex((item) => item.id === record.id);
    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.unshift(record);
    }
    state.teacherDiaryClosings = list;
    setStored('teacherDiaryClosings', list);
    notify();
    return record;
  },

  deleteTeacherDiaryClosing(id: string) {
    trackDeletedId('teacherDiaryClosings', id);
    state.teacherDiaryClosings = (state.teacherDiaryClosings || []).filter((d) => d.id !== id);
    setStored('teacherDiaryClosings', state.teacherDiaryClosings);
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

  addAnnouncement(annData: Omit<SchoolAnnouncement, 'id' | 'date'>): SchoolAnnouncement {
    const newAnn: SchoolAnnouncement = {
      ...annData,
      id: 'ann-' + Date.now(),
      date: new Date().toISOString().split('T')[0],
      active: annData.active !== false,
    };
    state.announcements = [newAnn, ...state.announcements];
    setStored('announcements', state.announcements);
    notify();
    return newAnn;
  },

  updateAnnouncement(id: string, patch: Partial<Omit<SchoolAnnouncement, 'id'>>) {
    state.announcements = state.announcements.map((a) =>
      a.id === id ? { ...a, ...patch } : a
    );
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

  sendAutomatedNotification(
    channel: 'WhatsApp' | 'Email',
    recipientName: string,
    message: string,
    meta?: {
      status?: NotificationLog['status'];
      recipientContact?: string;
      errorMessage?: string;
      serverMessageId?: string;
    }
  ): NotificationLog {
    const resolvedStatus: NotificationLog['status'] = meta?.status || 'Registrado (Manual)';
    const log: NotificationLog = {
      id: 'nlog-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      recipientName,
      recipientContact: meta?.recipientContact,
      channel,
      message,
      sentAt: new Date().toISOString(),
      status: resolvedStatus,
      errorMessage: meta?.errorMessage,
      serverMessageId: meta?.serverMessageId,
    };
    state.notificationLogs = [log, ...state.notificationLogs];
    setStored('notificationLogs', state.notificationLogs);
    const notifType =
      resolvedStatus === 'Enviado' || resolvedStatus === 'Entregue'
        ? 'success'
        : resolvedStatus === 'Falha'
        ? 'error'
        : 'warning';
    const notifTitle =
      resolvedStatus === 'Enviado' || resolvedStatus === 'Entregue'
        ? `Enviado via ${channel}`
        : resolvedStatus === 'Na fila'
        ? `Na fila (${channel})`
        : resolvedStatus === 'Falha'
        ? `Falha no envio (${channel})`
        : `Registrado manualmente (${channel})`;
    this.addNotification({
      title: notifTitle,
      message: `${recipientName}: "${message.slice(0, 60)}${message.length > 60 ? '...' : ''}"${meta?.errorMessage ? ` — ${meta.errorMessage}` : ''}`,
      type: notifType,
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

  replacePlanoContas(items: PlanoContaItem[]) {
    const sorted = [...items].sort((a, b) =>
      a.codigo.localeCompare(b.codigo, undefined, { numeric: true })
    );
    state.planoContas = sorted;
    setStored('planoContas', sorted);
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

  updateContractFingerprintCard(
    contractId: string,
    fingerprintCard: FingerprintBiometryCard | undefined
  ) {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx < 0) return;
    const current = existing[idx];
    existing[idx] = {
      ...current,
      fingerprintCard,
    };
    state.contracts = existing;
    setStored('contracts', existing);

    if (fingerprintCard && current.studentId) {
      state.students = (state.students || []).map((st) =>
        st.id === current.studentId ? { ...st, fingerprintCard } : st
      );
      setStored('students', state.students);
    }
    notify();
  },

  updateContractDetails(contractId: string, updates: Partial<Contract>): Contract | undefined {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx < 0) return undefined;
    const current = existing[idx];
    if (current.isLockedSigned && !current.manualSigned) {
      throw new Error(
        'Contrato assinado eletronicamente (GUIE SIGN) está bloqueado. Gere uma nova versão (V2) para editar.'
      );
    }
    const merged: Contract = {
      ...current,
      ...updates,
    };
    existing[idx] = merged;
    state.contracts = existing;
    setStored('contracts', existing);
    notify();
    return merged;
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

  cancelContract(contractId: string, options?: { allowRescindSigned?: boolean; reason?: string }) {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx >= 0) {
      if (existing[idx].isLockedSigned && !options?.allowRescindSigned) {
        throw new Error('Contrato já autenticado pelo GUIE SIGN. Use o Cancelamento de Matrícula/Rescisão no cadastro do aluno para encerrar este vínculo.');
      }
      existing[idx] = {
        ...existing[idx],
        status: 'Cancelado',
        canceledAt: new Date().toISOString(),
        cancellationReason: options?.reason || 'Rescisão / Cancelamento contratual',
        canceledBy: state.currentUser?.name || 'Secretaria',
      };
      state.contracts = existing;
      setStored('contracts', existing);
      notify();
    }
  },

  addContractAddendum(
    contractId: string,
    input: {
      title?: string;
      reason: ContractAddendumReason;
      effectiveDate: string;
      newEndDate?: string;
      additionalMonths?: number;
      newTotalAmount?: number;
      additionalInstallments?: number;
      newInstallmentValue?: number;
      newPaymentMethod?: string;
      newDueDay?: number;
      addedOrAdjustedServices?: string;
      newCourses?: StudentCourseEnrollment[];
      newRulesAndClauses: string;
      notes?: string;
    },
    options?: {
      generateExtraBillets?: boolean;
      extraStartBaseDate?: string;
      updateStudentTerms?: boolean;
    }
  ): ContractAddendum | undefined {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx < 0) return undefined;

    const current = existing[idx];
    const currentAddendums = Array.isArray(current.addendums) ? current.addendums : [];
    const sequence = currentAddendums.length + 1;
    const baseNum = current.contractNumber.replace(/-V\d+$/i, '');
    const addendumNumber = `AD-${String(sequence).padStart(2, '0')} / ${baseNum}`;

    const baseDraft: Omit<ContractAddendum, 'renderedHtml'> = {
      id: `add-${Date.now()}-${sequence}`,
      contractId: current.id,
      addendumNumber,
      sequence,
      title:
        (input.title || '').trim() ||
        `Termo Aditivo nº ${String(sequence).padStart(2, '0')} (${input.reason})`,
      reason: input.reason,
      effectiveDate: input.effectiveDate || new Date().toISOString().split('T')[0],
      previousEndDate: current.endDate,
      newEndDate: input.newEndDate || current.endDate,
      additionalMonths: input.additionalMonths,
      previousTotalAmount: current.totalAmount,
      newTotalAmount: input.newTotalAmount,
      additionalInstallments: input.additionalInstallments,
      newInstallmentValue: input.newInstallmentValue,
      previousPaymentMethod: current.paymentMethod,
      newPaymentMethod: input.newPaymentMethod,
      previousDueDay: current.dueDay,
      newDueDay: input.newDueDay,
      addedOrAdjustedServices: input.addedOrAdjustedServices,
      newCourses: input.newCourses && input.newCourses.length > 0 ? input.newCourses : undefined,
      newRulesAndClauses: input.newRulesAndClauses || '',
      notes: input.notes,
      status: 'Pendente',
      createdAt: new Date().toISOString(),
      createdBy: state.currentUser?.name || 'Administração',
    };

    const renderedHtml = renderContractAddendumHtml({
      contract: current,
      addendum: baseDraft,
      schoolInfo: state.schoolInfo,
    });

    const newAddendum: ContractAddendum = {
      ...baseDraft,
      renderedHtml,
    };

    // Preserva integralmente o contrato original, texto congelado e assinaturas originais!
    existing[idx] = {
      ...current,
      addendums: [...currentAddendums, newAddendum],
    };
    state.contracts = existing;
    setStored('contracts', existing);

    const extraCount = Math.max(0, Math.round(Number(input.additionalInstallments || 0)));
    const extraValue = Number(input.newInstallmentValue || current.installmentValue || 0);
    const targetStudent = (state.students || []).find((s) => s.id === current.studentId);

    if (options?.generateExtraBillets && extraCount > 0 && extraValue > 0 && targetStudent) {
      const today = new Date();
      const todayStr = today.toISOString().split('T')[0];
      const dueDay = Math.max(1, Math.min(31, Number(input.newDueDay || current.dueDay || targetStudent.dueDay || 10)));
      const studentBillets = (state.billets || [])
        .filter((b) => b.studentId === targetStudent.id && b.status !== 'Cancelado')
        .sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')));
      const lastExistingDue = studentBillets[studentBillets.length - 1]?.dueDate;
      const anchorDateStr =
        (options.extraStartBaseDate || lastExistingDue || current.endDate || input.effectiveDate || todayStr)
          .split('T')[0];
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(anchorDateStr);
      const baseYear = match ? Number(match[1]) : today.getFullYear();
      const baseMonthZero = match ? Number(match[2]) - 1 : today.getMonth();
      const amountCents = String(Math.round(extraValue * 100)).padStart(14, '0');
      const baseId = Date.now();
      const extraBillets: Billet[] = [];

      for (let i = 1; i <= extraCount; i++) {
        const totalMonthsIndex = baseYear * 12 + baseMonthZero + i;
        const targetYear = Math.floor(totalMonthsIndex / 12);
        const targetMonthZero = totalMonthsIndex % 12;
        const daysInMonth = new Date(targetYear, targetMonthZero + 1, 0).getDate();
        const targetDay = Math.min(dueDay, daysInMonth);
        const dueDateStr = `${String(targetYear).padStart(4, '0')}-${String(targetMonthZero + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
        const refMonth = `${String(targetMonthZero + 1).padStart(2, '0')}/${targetYear}`;
        extraBillets.push({
          id: `billet-${baseId}-ad${sequence}-${i}`,
          billetNumber: `23793.${Math.floor(10000 + Math.random() * 90000)} ${Math.floor(10000 + Math.random() * 90000)}.${Math.floor(100000 + Math.random() * 900000)} ${Math.floor(10000 + Math.random() * 90000)}.${Math.floor(100000 + Math.random() * 900000)} 1 ${amountCents}`,
          studentId: targetStudent.id,
          studentName: targetStudent.name,
          studentCpf: targetStudent.cpf,
          courseName:
            (input.newCourses && input.newCourses.length > 0
              ? input.newCourses.map((c) => c.courseName).join(' + ')
              : current.courseName) || targetStudent.courseName,
          className:
            (input.newCourses && input.newCourses.length > 0
              ? input.newCourses.map((c) => c.className || c.courseName).join(' + ')
              : current.className) || targetStudent.className,
          amount: extraValue,
          dueDate: dueDateStr,
          status: dueDateStr < todayStr ? 'Vencido' : 'Aberto',
          barcode: `23791${Math.floor(1000000000 + Math.random() * 9000000000)}${Math.floor(1000000000 + Math.random() * 9000000000)}`,
          referenceMonth: `Aditivo ${String(sequence).padStart(2, '0')} (${refMonth})`,
        });
      }

      if (extraBillets.length > 0) {
        state.billets = [...state.billets, ...extraBillets];
        setStored('billets', state.billets);
      }
    }

    if (options?.updateStudentTerms && targetStudent) {
      const studentUpdates: Partial<Student> = {};
      if (input.newDueDay) studentUpdates.dueDay = input.newDueDay;
      if (input.newInstallmentValue && input.newInstallmentValue > 0) {
        studentUpdates.monthlyFee = input.newInstallmentValue;
      }
      if (input.newCourses && input.newCourses.length > 0) {
        const currentCourses = Array.isArray(targetStudent.enrolledCourses)
          ? [...targetStudent.enrolledCourses]
          : [];
        const merged = normalizeCourseEnrollmentStatuses([
          ...currentCourses,
          ...input.newCourses.map((nc, i) => ({
            ...nc,
            sequenceOrder: currentCourses.length + i + 1,
          })),
        ]);
        studentUpdates.enrolledCourses = merged;
      }
      if (Object.keys(studentUpdates).length > 0) {
        this.updateStudent(targetStudent.id, studentUpdates);
      }
    }

    this.addNotification({
      title: `Aditivo Contratual ${addendumNumber}`,
      message: `Novo termo aditivo criado para ${current.studentName} preservando o contrato original.`,
      type: 'info',
      link: '/adm',
    });
    notify();
    return newAddendum;
  },

  signContractAddendum(
    contractId: string,
    addendumId: string,
    target: 'client' | 'school',
    signatureDataUrl: string,
    signerName: string
  ): ContractAddendum | undefined {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx < 0) return undefined;

    const current = existing[idx];
    const nowIso = new Date().toISOString();
    let updatedAddendum: ContractAddendum | undefined;

    const nextAddendums = (current.addendums || []).map((ad) => {
      if (ad.id !== addendumId) return ad;
      const next: ContractAddendum =
        target === 'client'
          ? {
              ...ad,
              clientSignatureDataUrl: signatureDataUrl,
              clientSignedAt: nowIso,
              clientSignedByName: signerName,
            }
          : {
              ...ad,
              schoolSignatureDataUrl: signatureDataUrl,
              schoolSignedAt: nowIso,
              schoolSignedByName: signerName,
            };
      const hasClient = Boolean(next.clientSignatureDataUrl);
      const hasSchool = Boolean(next.schoolSignatureDataUrl);
      next.status = hasClient && hasSchool ? 'Assinado' : ad.status === 'Cancelado' ? 'Cancelado' : 'Pendente';
      updatedAddendum = next;
      return next;
    });

    if (!updatedAddendum) return undefined;
    existing[idx] = {
      ...current,
      addendums: nextAddendums,
    };
    state.contracts = existing;
    setStored('contracts', existing);
    notify();
    return updatedAddendum;
  },

  cancelContractAddendum(contractId: string, addendumId: string) {
    const existing = [...(state.contracts || [])];
    const idx = existing.findIndex((c) => c.id === contractId);
    if (idx < 0) return;
    existing[idx] = {
      ...existing[idx],
      addendums: (existing[idx].addendums || []).map((ad) =>
        ad.id === addendumId ? { ...ad, status: 'Cancelado' } : ad
      ),
    };
    state.contracts = existing;
    setStored('contracts', existing);
    notify();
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
    const colabId = `colab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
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
      const colab = (state.colaboradores || []).find((c) => c.id === p.colaboradorId);
      const expectedMin =
        p.expectedWorkloadMinutes !== undefined
          ? p.expectedWorkloadMinutes
          : computeExpectedDailyWorkloadMinutes(colab);
      const lunch = extractLunchTimesFromPonto(p);
      const calc = computePontoDurations({
        startTime: p.startTime,
        endTime: realEndTime,
        pausas: p.pausas,
        lunchStart: lunch.lunchStart,
        lunchEnd: lunch.lunchEnd,
        discountMinutes: p.discountMinutes || 0,
        expectedWorkloadMinutes: expectedMin,
      });

      const prevOvertime = p.status === 'em_andamento' ? 0 : (p.overtimeMinutes ?? 0);
      const updated: PontoRecord = {
        ...p,
        realEndTime,
        durationMinutes: calc.netDurationMinutes,
        pauseDeductedMinutes: calc.pauseDeductedMinutes,
        expectedWorkloadMinutes: expectedMin,
        overtimeMinutes: calc.overtimeMinutes,
        status: p.status === 'ajustado_gestor' ? 'ajustado_gestor' : 'finalizado',
      };
      existing[idx] = updated;
      state.pontos = existing;
      setStored('pontos', existing);

      const delta = calc.overtimeMinutes - prevOvertime;
      if (colab && delta !== 0) {
        state.colaboradores = (state.colaboradores || []).map((c) =>
          c.id === colab.id
            ? {
                ...c,
                hourBankMinutes: (c.hourBankMinutes || 0) + delta,
                hourBankUpdatedAt: new Date().toISOString(),
              }
            : c
        );
        setStored('colaboradores', state.colaboradores);
      }

      notify();
      return updated;
    }
    return undefined;
  },

  registrarPontoManual(pontoData: Omit<PontoRecord, 'id'>): PontoRecord {
    const colab = (state.colaboradores || []).find((c) => c.id === pontoData.colaboradorId);
    const expectedMin =
      pontoData.expectedWorkloadMinutes !== undefined
        ? pontoData.expectedWorkloadMinutes
        : computeExpectedDailyWorkloadMinutes(colab);
    const isFinalized = pontoData.status !== 'em_andamento' && Boolean(pontoData.realEndTime);
    let computedDuration = pontoData.durationMinutes || 0;
    let pauseDeducted = pontoData.pauseDeductedMinutes || 0;
    let overtimeMin = pontoData.overtimeMinutes;

    if (isFinalized && pontoData.realEndTime) {
      const lunch = extractLunchTimesFromPonto(pontoData);
      const calc = computePontoDurations({
        startTime: pontoData.startTime,
        endTime: pontoData.realEndTime,
        pausas: pontoData.pausas,
        lunchStart: lunch.lunchStart,
        lunchEnd: lunch.lunchEnd,
        discountMinutes: pontoData.discountMinutes || 0,
        expectedWorkloadMinutes: expectedMin,
      });
      if (pontoData.durationMinutes === undefined || pontoData.durationMinutes === 0) {
        computedDuration = calc.netDurationMinutes;
      }
      pauseDeducted = calc.pauseDeductedMinutes;
      overtimeMin = computedDuration - expectedMin;
    }

    const newPonto: PontoRecord = {
      ...pontoData,
      id: `ponto-${Date.now()}`,
      durationMinutes: computedDuration,
      pauseDeductedMinutes: pauseDeducted,
      expectedWorkloadMinutes: expectedMin,
      ...(overtimeMin !== undefined ? { overtimeMinutes: overtimeMin } : {}),
    };
    state.pontos = [newPonto, ...(state.pontos || [])];
    setStored('pontos', state.pontos);

    if (colab && isFinalized && overtimeMin) {
      state.colaboradores = (state.colaboradores || []).map((c) =>
        c.id === colab.id
          ? {
              ...c,
              hourBankMinutes: (c.hourBankMinutes || 0) + overtimeMin!,
              hourBankUpdatedAt: new Date().toISOString(),
            }
          : c
      );
      setStored('colaboradores', state.colaboradores);
    }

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
      const colab = (state.colaboradores || []).find((c) => c.id === target.colaboradorId);
      const realEnd = adjustments.realEndTime || target.realEndTime || target.expectedEndTime || target.startTime;
      const discount = adjustments.discountMinutes ?? target.discountMinutes ?? 0;
      const expectedMin =
        target.expectedWorkloadMinutes !== undefined
          ? target.expectedWorkloadMinutes
          : computeExpectedDailyWorkloadMinutes(colab);
      const lunch = extractLunchTimesFromPonto(target);
      const calc = computePontoDurations({
        startTime: target.startTime,
        endTime: realEnd,
        pausas: target.pausas,
        lunchStart: lunch.lunchStart,
        lunchEnd: lunch.lunchEnd,
        discountMinutes: discount,
        expectedWorkloadMinutes: expectedMin,
      });

      const prevOvertime = target.status === 'em_andamento' ? 0 : (target.overtimeMinutes ?? 0);
      const originalData = target.originalData || createImmutableOriginalSnapshot(target);
      const updated: PontoRecord = {
        ...target,
        originalData,
        realEndTime: realEnd,
        durationMinutes: calc.netDurationMinutes,
        registeredMinutes: calc.grossMinutes,
        workedMinutes: calc.netDurationMinutes,
        pauseDeductedMinutes: calc.pauseDeductedMinutes,
        expectedWorkloadMinutes: expectedMin,
        overtimeMinutes: calc.overtimeMinutes,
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

      this.appendPontoAudit({
        actorId: state.currentUser?.id || 'gestor',
        actorName: adjustments.adjustedBy,
        actorRole: state.currentUser?.role || 'diretor',
        action: 'ponto_ajuste_manual',
        entityType: 'ponto',
        entityId: target.id,
        colaboradorId: target.colaboradorId,
        colaboradorNome: target.colaboradorNome,
        summary: `Ajuste de ponto pelo gestor (${adjustments.discountReason || 'Correção administrativa'}) mantendo registro original preservado.`,
        beforeData: { startTime: target.startTime, realEndTime: target.realEndTime, discountMinutes: target.discountMinutes },
        afterData: { startTime: updated.startTime, realEndTime: updated.realEndTime, discountMinutes: updated.discountMinutes },
      });

      const delta = calc.overtimeMinutes - prevOvertime;
      const usesBank = !target.ruleSnapshot || target.ruleSnapshot.overtimePolicy === 'banco_horas';
      if (colab && delta !== 0 && usesBank) {
        state.colaboradores = (state.colaboradores || []).map((c) =>
          c.id === colab.id
            ? {
                ...c,
                hourBankMinutes: (c.hourBankMinutes || 0) + delta,
                hourBankUpdatedAt: new Date().toISOString(),
              }
            : c
        );
        setStored('colaboradores', state.colaboradores);
      }

      this.addNotification({
        title: 'Ponto Ajustado pelo Gestor',
        message: `Ponto de ${target.colaboradorNome} ajustado por ${adjustments.adjustedBy}. Desconto: ${discount} min.`,
        type: 'warning',
        link: '/ponto',
      });
      notify();
    }
  },

  editPontoFullAdmin(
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
  ): PontoRecord | undefined {
    const existing = [...(state.pontos || [])];
    const idx = existing.findIndex((p) => p.id === pontoId);
    if (idx < 0) return undefined;

    const target = existing[idx];
    const colab = (state.colaboradores || []).find((c) => c.id === target.colaboradorId);
    const nextStart = updates.startTime || target.startTime;
    const nextLunchStart = updates.lunchStart !== undefined ? updates.lunchStart || undefined : target.lunchStart;
    const nextLunchEnd = updates.lunchEnd !== undefined ? updates.lunchEnd || undefined : target.lunchEnd;
    const nextEnd = updates.realEndTime !== undefined ? updates.realEndTime || undefined : target.realEndTime;
    const nextDiscount = updates.discountMinutes ?? target.discountMinutes ?? 0;
    const expectedMin =
      target.expectedWorkloadMinutes !== undefined
        ? target.expectedWorkloadMinutes
        : computeExpectedDailyWorkloadMinutes(colab);

    // Sync Almoço pause entry if lunchStart/lunchEnd was edited
    let nextPausas = [...(target.pausas || [])];
    const lunchIdx = nextPausas.findIndex((pa) => pa.tipo === 'Almoço');
    if (nextLunchStart || nextLunchEnd) {
      let lunchDur = 0;
      if (nextLunchStart && nextLunchEnd) {
        const calcLunch = computePontoDurations({
          startTime: nextLunchStart,
          endTime: nextLunchEnd,
          expectedWorkloadMinutes: 0,
        });
        lunchDur = calcLunch.grossMinutes;
      }
      const lunchObj: PontoPausa = {
        id: lunchIdx >= 0 ? nextPausas[lunchIdx].id : `pausa-almoco-${Date.now()}`,
        tipo: 'Almoço',
        startTime: nextLunchStart || nextPausas[lunchIdx]?.startTime || '12:00',
        endTime: nextLunchEnd,
        durationMinutes: nextLunchEnd ? lunchDur : undefined,
        motivo: lunchIdx >= 0 ? nextPausas[lunchIdx].motivo : 'Intervalo de almoço',
      };
      if (lunchIdx >= 0) nextPausas[lunchIdx] = lunchObj;
      else nextPausas.push(lunchObj);
    } else if (updates.lunchStart === '' && updates.lunchEnd === '' && lunchIdx >= 0) {
      nextPausas = nextPausas.filter((_, i) => i !== lunchIdx);
    }

    const calc = computePontoDurations({
      startTime: nextStart,
      endTime: nextEnd,
      pausas: nextPausas,
      lunchStart: nextLunchStart,
      lunchEnd: nextLunchEnd,
      discountMinutes: nextDiscount,
      expectedWorkloadMinutes: expectedMin,
    });

    const hasManualOverride =
      updates.manualDurationMinutes !== undefined &&
      updates.manualDurationMinutes !== null &&
      Number.isFinite(updates.manualDurationMinutes) &&
      updates.manualDurationMinutes >= 0;

    const finalDuration = nextEnd
      ? hasManualOverride
        ? Math.round(updates.manualDurationMinutes!)
        : calc.netDurationMinutes
      : 0;
    const finalOvertime = nextEnd ? finalDuration - expectedMin : 0;
    const prevOvertime = target.status === 'em_andamento' ? 0 : (target.overtimeMinutes ?? 0);

    const originalData = target.originalData || createImmutableOriginalSnapshot(target);
    const updated: PontoRecord = {
      ...target,
      originalData,
      date: updates.date || target.date,
      startTime: nextStart,
      lunchStart: nextLunchStart,
      lunchEnd: nextLunchEnd,
      realEndTime: nextEnd,
      locationName: updates.locationName !== undefined ? updates.locationName : target.locationName,
      pausas: nextPausas,
      durationMinutes: finalDuration,
      registeredMinutes: calc.grossMinutes,
      workedMinutes: finalDuration,
      pauseDeductedMinutes: calc.pauseDeductedMinutes,
      expectedWorkloadMinutes: expectedMin,
      overtimeMinutes: nextEnd ? finalOvertime : undefined,
      discountMinutes: nextDiscount,
      discountReason: updates.discountReason !== undefined ? updates.discountReason : target.discountReason,
      notes: updates.notes !== undefined ? updates.notes : target.notes,
      adjustedBy: updates.adjustedBy,
      adjustedAt: new Date().toISOString(),
      status: nextEnd ? 'ajustado_gestor' : 'em_andamento',
    };

    existing[idx] = updated;
    state.pontos = existing;
    setStored('pontos', existing);

    this.appendPontoAudit({
      actorId: state.currentUser?.id || 'gestor',
      actorName: updates.adjustedBy,
      actorRole: state.currentUser?.role || 'diretor',
      action: 'ponto_ajuste_manual',
      entityType: 'ponto',
      entityId: target.id,
      colaboradorId: target.colaboradorId,
      colaboradorNome: target.colaboradorNome,
      summary: `Edição administrativa de ponto preservando registro original (${target.startTime}–${target.realEndTime || 'aberto'} -> ${nextStart}–${nextEnd || 'aberto'}).`,
      beforeData: { startTime: target.startTime, realEndTime: target.realEndTime, durationMinutes: target.durationMinutes },
      afterData: { startTime: updated.startTime, realEndTime: updated.realEndTime, durationMinutes: updated.durationMinutes },
    });

    const delta = (nextEnd ? finalOvertime : 0) - prevOvertime;
    const usesBank = !target.ruleSnapshot || target.ruleSnapshot.overtimePolicy === 'banco_horas';
    if (colab && delta !== 0 && usesBank) {
      state.colaboradores = (state.colaboradores || []).map((c) =>
        c.id === colab.id
          ? {
              ...c,
              hourBankMinutes: (c.hourBankMinutes || 0) + delta,
              hourBankUpdatedAt: new Date().toISOString(),
            }
          : c
      );
      setStored('colaboradores', state.colaboradores);
    }

    notify();
    return updated;
  },

  deletePonto(pontoId: string) {
    const existing = state.pontos || [];
    const target = existing.find((p) => p.id === pontoId);
    if (!target) return;

    trackDeletedId('pontos', pontoId);
    state.pontos = existing.filter((p) => p.id !== pontoId);
    setStored('pontos', state.pontos);

    if (target.status !== 'em_andamento' && target.overtimeMinutes) {
      const colab = (state.colaboradores || []).find((c) => c.id === target.colaboradorId);
      if (colab) {
        state.colaboradores = (state.colaboradores || []).map((c) =>
          c.id === colab.id
            ? {
                ...c,
                hourBankMinutes: (c.hourBankMinutes || 0) - (target.overtimeMinutes || 0),
                hourBankUpdatedAt: new Date().toISOString(),
              }
            : c
        );
        setStored('colaboradores', state.colaboradores);
      }
    }

    notify();
  },

  updateColaboradorHourBank(
    colaboradorId: string,
    hourBankMinutes: number,
    options?: {
      dailyWorkloadHours?: number;
      notes?: string;
      updatedBy?: string;
    }
  ) {
    state.colaboradores = (state.colaboradores || []).map((c) =>
      c.id === colaboradorId
        ? {
            ...c,
            hourBankMinutes: Math.round(hourBankMinutes),
            ...(options?.dailyWorkloadHours !== undefined
              ? { dailyWorkloadHours: options.dailyWorkloadHours }
              : {}),
            hourBankUpdatedAt: new Date().toISOString(),
            hourBankNotes: options?.notes ?? c.hourBankNotes,
          }
        : c
    );
    setStored('colaboradores', state.colaboradores);
    const colab = state.colaboradores.find((c) => c.id === colaboradorId);
    if (colab) {
      this.addNotification({
        title: 'Banco de Horas Atualizado',
        message: `Saldo de Banco de Horas de ${colab.name} ajustado para ${formatSignedMinutesHM(
          hourBankMinutes
        )}${options?.updatedBy ? ` por ${options.updatedBy}` : ''}.`,
        type: 'info',
        link: '/rh',
      });
    }
    notify();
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
      existing[idx] = {
        ...p,
        pausas,
        ...(tipo === 'Almoço' ? { lunchStart: p.lunchStart || timeStr } : {}),
      };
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
      let closedLunchEnd: string | undefined;
      const pausas = (p.pausas || []).map((pausa) => {
        if (pausa.id === pausaId && !pausa.endTime) {
          const [sH, sM] = pausa.startTime.split(':').map(Number);
          const [eH, eM] = timeStr.split(':').map(Number);
          const startMin = sH * 60 + sM;
          const endMin = eH * 60 + eM;
          const dur = endMin >= startMin ? endMin - startMin : 24 * 60 - startMin + endMin;
          if (pausa.tipo === 'Almoço') closedLunchEnd = timeStr;
          return {
            ...pausa,
            endTime: timeStr,
            durationMinutes: dur,
          };
        }
        return pausa;
      });

      const updated: PontoRecord = {
        ...p,
        pausas,
        ...(closedLunchEnd ? { lunchEnd: closedLunchEnd } : {}),
      };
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
      const colab = (state.colaboradores || []).find((c) => c.id === p.colaboradorId);
      const now = new Date();
      const endTime =
        realEndTime || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const expectedMin =
        p.ruleSnapshot?.expectedWorkloadMinutes ??
        (p.expectedWorkloadMinutes !== undefined
          ? p.expectedWorkloadMinutes
          : computeExpectedDailyWorkloadMinutes(colab));
      const lunch = extractLunchTimesFromPonto(p);

      // Fecha eventual pausa deixada aberta no momento da saída
      let closedLunchEnd = lunch.lunchEnd;
      const closedPausas = (p.pausas || []).map((pa) => {
        if (!pa.endTime) {
          const dCalc = computePontoDurations({ startTime: pa.startTime, endTime, expectedWorkloadMinutes: 0 });
          if (pa.tipo === 'Almoço') closedLunchEnd = endTime;
          return { ...pa, endTime, durationMinutes: dCalc.grossMinutes };
        }
        return pa;
      });

      const holiday = isHolidayOrClosedDay(p.date, state.events || [], p.classId);
      const metrics = calculateRecordMetrics({
        startTime: p.startTime,
        realEndTime: endTime,
        pausas: closedPausas,
        lunchStart: lunch.lunchStart,
        lunchEnd: closedLunchEnd,
        discountMinutes: p.discountMinutes || 0,
        ruleSnapshot: p.ruleSnapshot,
        modality: p.modality || (p.tipo === 'aula_turma' ? 'pedagogico' : 'geral'),
        isHoliday: holiday.isHoliday,
      });

      const prevOvertime = p.status === 'em_andamento' ? 0 : (p.overtimeMinutes ?? 0);
      const nextOvertime = metrics.surplusMinutes - metrics.deficitMinutes;

      const updated: PontoRecord = {
        ...p,
        pausas: closedPausas,
        ...(lunch.lunchStart ? { lunchStart: lunch.lunchStart } : {}),
        ...(closedLunchEnd ? { lunchEnd: closedLunchEnd } : {}),
        realEndTime: endTime,
        durationMinutes: metrics.workedMinutes,
        registeredMinutes: metrics.registeredMinutes,
        workedMinutes: metrics.workedMinutes,
        computableMinutes: metrics.computableMinutes,
        remunerableMinutes: metrics.remunerableMinutes,
        pauseDeductedMinutes: metrics.pauseMinutes,
        expectedWorkloadMinutes: expectedMin,
        overtimeMinutes: nextOvertime,
        deficitMinutes: metrics.deficitMinutes,
        surplusMinutes: metrics.surplusMinutes,
        status: p.status === 'ajustado_gestor' ? 'ajustado_gestor' : 'finalizado',
        notes: notes !== undefined ? notes : p.notes,
      };
      existing[idx] = updated;
      state.pontos = existing;
      setStored('pontos', existing);

      // Gerar ocorrências automáticas auditáveis sem auto-compensar atraso com excedente
      const autoOccs: PontoOccurrenceRecord[] = [];
      const nowIso = now.toISOString();
      if (metrics.lateMinutes > 0) {
        autoOccs.push({
          id: `occ-lat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          colaboradorId: p.colaboradorId,
          colaboradorNome: p.colaboradorNome,
          pontoId: p.id,
          funcaoId: p.funcaoId,
          funcaoTitle: p.funcaoTitle,
          date: p.date,
          type: 'atraso',
          severity: 'alerta',
          minutesImpact: metrics.lateMinutes,
          description: `Atraso de ${metrics.lateMinutes} min na entrada (${p.startTime} vs previsto ${p.ruleSnapshot?.plannedStartTime || '-'}).`,
          status: 'Aberta',
          isAbonada: false,
          createdAt: nowIso,
          createdBy: 'Sistema (Apuração Automática)',
        });
      }
      if (metrics.earlyExitMinutes > 0) {
        autoOccs.push({
          id: `occ-eex-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          colaboradorId: p.colaboradorId,
          colaboradorNome: p.colaboradorNome,
          pontoId: p.id,
          funcaoId: p.funcaoId,
          funcaoTitle: p.funcaoTitle,
          date: p.date,
          type: 'saida_antecipada',
          severity: 'alerta',
          minutesImpact: metrics.earlyExitMinutes,
          description: `Saída antecipada de ${metrics.earlyExitMinutes} min (${endTime} vs previsto ${p.ruleSnapshot?.plannedEndTime || '-'}).`,
          status: 'Aberta',
          isAbonada: false,
          createdAt: nowIso,
          createdBy: 'Sistema (Apuração Automática)',
        });
      }
      if (metrics.incompleteBreakMinutes > 0) {
        autoOccs.push({
          id: `occ-brk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          colaboradorId: p.colaboradorId,
          colaboradorNome: p.colaboradorNome,
          pontoId: p.id,
          funcaoId: p.funcaoId,
          funcaoTitle: p.funcaoTitle,
          date: p.date,
          type: 'intervalo_incompleto',
          severity: 'alerta',
          minutesImpact: metrics.incompleteBreakMinutes,
          description: `Intervalo realizado (${metrics.pauseMinutes} min) inferior ao previsto (${p.ruleSnapshot?.expectedBreakMinutes || 0} min) — faltam ${metrics.incompleteBreakMinutes} min.`,
          status: 'Aberta',
          isAbonada: false,
          createdAt: nowIso,
          createdBy: 'Sistema (Apuração Automática)',
        });
      }
      if (metrics.surplusMinutes > 0 && p.ruleSnapshot?.overtimePolicy !== 'hora_extra_autorizada') {
        autoOccs.push({
          id: `occ-sur-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          colaboradorId: p.colaboradorId,
          colaboradorNome: p.colaboradorNome,
          pontoId: p.id,
          funcaoId: p.funcaoId,
          funcaoTitle: p.funcaoTitle,
          date: p.date,
          type: 'excedente_nao_autorizado',
          severity: 'info',
          minutesImpact: metrics.surplusMinutes,
          description: `Excedente de ${metrics.surplusMinutes} min registrado além da jornada prevista (separado de hora extra remunerável).`,
          status: 'Aberta',
          isAbonada: false,
          createdAt: nowIso,
          createdBy: 'Sistema (Apuração Automática)',
        });
      }

      if (autoOccs.length > 0) {
        state.pontoOccurrences = [...autoOccs, ...(state.pontoOccurrences || [])];
        setStored('pontoOccurrences', state.pontoOccurrences);
      }

      const delta = nextOvertime - prevOvertime;
      const usesBank = !p.ruleSnapshot || p.ruleSnapshot.overtimePolicy === 'banco_horas';
      if (colab && delta !== 0 && usesBank) {
        state.colaboradores = (state.colaboradores || []).map((c) =>
          c.id === colab.id
            ? {
                ...c,
                hourBankMinutes: (c.hourBankMinutes || 0) + delta,
                hourBankUpdatedAt: nowIso,
              }
            : c
        );
        setStored('colaboradores', state.colaboradores);
      }

      this.appendPontoAudit({
        actorId: colab?.userProfileId || p.colaboradorId,
        actorName: p.colaboradorNome,
        actorRole: p.ruleSnapshot?.role || 'colaborador',
        action: 'ponto_saida',
        entityType: 'ponto',
        entityId: p.id,
        colaboradorId: p.colaboradorId,
        colaboradorNome: p.colaboradorNome,
        summary: `Saída registrada às ${endTime}. Registrado: ${metrics.registeredMinutes}m | Trabalhado: ${metrics.workedMinutes}m | Computável: ${metrics.computableMinutes}m | Remunerável: ${metrics.remunerableMinutes}m.`,
        deviceId: p.deviceId,
        afterData: {
          realEndTime: endTime,
          registeredMinutes: metrics.registeredMinutes,
          workedMinutes: metrics.workedMinutes,
          computableMinutes: metrics.computableMinutes,
          remunerableMinutes: metrics.remunerableMinutes,
        },
      });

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

      const colab = (state.colaboradores || []).find((c) => c.id === current.colaboradorId);
      const expectedMin = computeExpectedDailyWorkloadMinutes(colab);
      let hourBankDelta = 0;

      if (targetIdx >= 0) {
        const target = existingPontos[targetIdx];
        const finalStart = options?.approvedStartTime || current.requestedStartTime || target.startTime;
        const finalEnd = end || target.realEndTime || target.expectedEndTime || finalStart;
        const disc = options?.discountMinutes ?? target.discountMinutes ?? 0;
        const lunch = extractLunchTimesFromPonto(target);
        const calc = computePontoDurations({
          startTime: finalStart,
          endTime: finalEnd,
          pausas: target.pausas,
          lunchStart: lunch.lunchStart,
          lunchEnd: lunch.lunchEnd,
          discountMinutes: disc,
          expectedWorkloadMinutes: expectedMin,
        });
        const prevOvertime = target.status === 'em_andamento' ? 0 : (target.overtimeMinutes ?? 0);
        hourBankDelta = calc.overtimeMinutes - prevOvertime;

        existingPontos[targetIdx] = {
          ...target,
          startTime: finalStart,
          realEndTime: finalEnd,
          durationMinutes: calc.netDurationMinutes,
          pauseDeductedMinutes: calc.pauseDeductedMinutes,
          expectedWorkloadMinutes: expectedMin,
          overtimeMinutes: calc.overtimeMinutes,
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
        const calc = finalEnd
          ? computePontoDurations({
              startTime: start,
              endTime: finalEnd,
              discountMinutes: disc,
              expectedWorkloadMinutes: expectedMin,
            })
          : null;
        hourBankDelta = calc ? calc.overtimeMinutes : 0;

        const newPonto: PontoRecord = {
          id: `ponto-adj-${Date.now()}`,
          colaboradorId: current.colaboradorId,
          colaboradorNome: current.colaboradorNome,
          date: current.date,
          tipo: 'manual',
          startTime: start,
          expectedEndTime: finalEnd || '18:00',
          realEndTime: finalEnd,
          durationMinutes: calc ? calc.netDurationMinutes : 0,
          pauseDeductedMinutes: calc ? calc.pauseDeductedMinutes : 0,
          expectedWorkloadMinutes: expectedMin,
          ...(calc ? { overtimeMinutes: calc.overtimeMinutes } : {}),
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

      if (colab && hourBankDelta !== 0) {
        state.colaboradores = (state.colaboradores || []).map((c) =>
          c.id === colab.id
            ? {
                ...c,
                hourBankMinutes: (c.hourBankMinutes || 0) + hourBankDelta,
                hourBankUpdatedAt: nowIso,
              }
            : c
        );
        setStored('colaboradores', state.colaboradores);
      }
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

  // Documentos / Holerites do Colaborador & Assinatura Digital em PDF
  addEmployeeDocument(docData: Omit<EmployeeDocumentRecord, 'id'>): EmployeeDocumentRecord {
    const newDoc: EmployeeDocumentRecord = {
      ...docData,
      id: `rhdoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    state.rhDocuments = [newDoc, ...(state.rhDocuments || [])];
    setStored('rhDocuments', state.rhDocuments);
    this.addNotification({
      title: 'Novo Documento / Holerite Disponível',
      message: `${docData.category} "${docData.title}" enviado para ${docData.colaboradorNome}.`,
      type: 'info',
      link: '/ponto',
    });
    notify();
    return newDoc;
  },

  markEmployeeDocumentViewed(docId: string) {
    const nowIso = new Date().toISOString();
    let changed = false;
    state.rhDocuments = (state.rhDocuments || []).map((doc) => {
      if (doc.id !== docId) return doc;
      if (doc.status === 'Pendente') {
        changed = true;
        return {
          ...doc,
          status: 'Visualizado',
          viewedAt: doc.viewedAt || nowIso,
        };
      }
      return doc;
    });
    if (changed) {
      setStored('rhDocuments', state.rhDocuments);
      notify();
    }
  },

  signEmployeeDocument(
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
  ): EmployeeDocumentRecord | undefined {
    const nowIso = payload.signedAt || new Date().toISOString();
    let updatedDoc: EmployeeDocumentRecord | undefined;
    state.rhDocuments = (state.rhDocuments || []).map((doc) => {
      if (doc.id !== docId) return doc;
      updatedDoc = {
        ...doc,
        status: 'Assinado',
        viewedAt: doc.viewedAt || nowIso,
        signedAt: nowIso,
        signedByName: payload.signedByName,
        signedFileName: payload.signedFileName,
        signedFileUrl: payload.signedFileUrl,
        signedDownloadUrl: payload.signedDownloadUrl,
        signedDriveFileId: payload.signedDriveFileId,
        signatureDataUrl: payload.signatureDataUrl,
        signatureHash: payload.signatureHash,
      };
      return updatedDoc;
    });
    if (updatedDoc) {
      setStored('rhDocuments', state.rhDocuments);
      this.addNotification({
        title: 'Documento Assinado pelo Colaborador',
        message: `${payload.signedByName} assinou digitalmente "${updatedDoc.title}".`,
        type: 'success',
        link: '/rh',
      });
      notify();
    }
    return updatedDoc;
  },

  deleteEmployeeDocument(docId: string) {
    trackDeletedId('rhDocuments', docId);
    state.rhDocuments = (state.rhDocuments || []).filter((d) => d.id !== docId);
    setStored('rhDocuments', state.rhDocuments);
    notify();
  },

  // =========================================================================
  // MÓDULO CONTROLE DE JORNADA E EXECUÇÃO PROFISSIONAL
  // =========================================================================

  appendPontoAudit(params: Omit<Parameters<typeof createAuditEntry>[0], 'existingLogs'>): PontoAuditEntry {
    const entry = createAuditEntry({
      ...params,
      existingLogs: state.pontoAuditLogs || [],
    });
    state.pontoAuditLogs = [...(state.pontoAuditLogs || []), entry];
    setStored('pontoAuditLogs', state.pontoAuditLogs);
    return entry;
  },

  addWorkSchedule(scheduleData: Omit<WorkSchedule, 'id' | 'version' | 'createdAt'>): WorkSchedule {
    const nowIso = new Date().toISOString();
    const newSchedule: WorkSchedule = {
      ...scheduleData,
      id: `sched-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.workSchedules = [newSchedule, ...(state.workSchedules || [])];
    setStored('workSchedules', state.workSchedules);
    this.appendPontoAudit({
      actorId: state.currentUser?.id || 'admin',
      actorName: state.currentUser?.name || 'Administração',
      actorRole: state.currentUser?.role || 'diretor',
      action: 'escala_alterada',
      entityType: 'escala',
      entityId: newSchedule.id,
      summary: `Escala "${newSchedule.name}" (${newSchedule.type}) criada.`,
      afterData: newSchedule,
    });
    notify();
    return newSchedule;
  },

  updateWorkSchedule(id: string, updates: Partial<WorkSchedule>): WorkSchedule | undefined {
    let updated: WorkSchedule | undefined;
    state.workSchedules = (state.workSchedules || []).map((s) => {
      if (s.id !== id) return s;
      updated = {
        ...s,
        ...updates,
        version: (s.version || 1) + 1,
        updatedAt: new Date().toISOString(),
      };
      return updated;
    });
    if (updated) {
      setStored('workSchedules', state.workSchedules);
      this.appendPontoAudit({
        actorId: state.currentUser?.id || 'admin',
        actorName: state.currentUser?.name || 'Administração',
        actorRole: state.currentUser?.role || 'diretor',
        action: 'escala_alterada',
        entityType: 'escala',
        entityId: id,
        summary: `Escala "${updated.name}" atualizada para versão v${updated.version} (histórico anterior preservado nos pontos gravados).`,
        afterData: updated,
      });
      notify();
    }
    return updated;
  },

  deleteWorkSchedule(id: string) {
    trackDeletedId('workSchedules', id);
    state.workSchedules = (state.workSchedules || []).filter((s) => s.id !== id);
    setStored('workSchedules', state.workSchedules);
    notify();
  },

  authorizeDeviceForColaborador(params: {
    colaboradorId: string;
    colaboradorNome: string;
    userId?: string;
    deviceFingerprint: string;
    deviceLabel: string;
    platform: DevicePlatform;
    browser?: string;
    userAgent?: string;
    ipAddress?: string;
    authorizedBy: string;
    revokePrevious?: boolean;
  }): AuthorizedDevice {
    const nowIso = new Date().toISOString();
    if (params.revokePrevious) {
      state.authorizedDevices = (state.authorizedDevices || []).map((d) =>
        d.colaboradorId === params.colaboradorId &&
        d.status === 'ativo' &&
        d.deviceFingerprint !== params.deviceFingerprint
          ? {
              ...d,
              status: 'revogado',
              revokedAt: nowIso,
              revokedBy: params.authorizedBy,
              revokeReason: 'Substituído por novo dispositivo autorizado',
            }
          : d
      );
    }

    const existing = (state.authorizedDevices || []).find(
      (d) =>
        d.colaboradorId === params.colaboradorId &&
        d.deviceFingerprint === params.deviceFingerprint &&
        d.status === 'ativo'
    );
    if (existing) {
      const refreshed: AuthorizedDevice = {
        ...existing,
        lastUsedAt: nowIso,
        lastIp: params.ipAddress || existing.lastIp,
      };
      state.authorizedDevices = state.authorizedDevices.map((d) => (d.id === existing.id ? refreshed : d));
      setStored('authorizedDevices', state.authorizedDevices);
      notify();
      return refreshed;
    }

    const newDevice: AuthorizedDevice = {
      id: `dev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      colaboradorId: params.colaboradorId,
      colaboradorNome: params.colaboradorNome,
      userId: params.userId,
      deviceFingerprint: params.deviceFingerprint,
      deviceLabel: params.deviceLabel,
      platform: params.platform,
      browser: params.browser,
      userAgent: params.userAgent,
      lastIp: params.ipAddress,
      status: 'ativo',
      authorizedAt: nowIso,
      authorizedBy: params.authorizedBy,
      lastUsedAt: nowIso,
    };
    state.authorizedDevices = [newDevice, ...(state.authorizedDevices || [])];
    setStored('authorizedDevices', state.authorizedDevices);

    this.appendPontoAudit({
      actorId: params.userId || params.authorizedBy,
      actorName: params.authorizedBy,
      actorRole: state.currentUser?.role || 'diretor',
      action: 'dispositivo_autorizado',
      entityType: 'dispositivo',
      entityId: newDevice.id,
      colaboradorId: params.colaboradorId,
      colaboradorNome: params.colaboradorNome,
      summary: `Dispositivo autorizado: ${params.deviceLabel} [${params.deviceFingerprint}].`,
      deviceId: newDevice.id,
      ipAddress: params.ipAddress,
      afterData: newDevice,
    });
    notify();
    return newDevice;
  },

  revokeAuthorizedDevice(deviceId: string, revokedBy: string, reason?: string): AuthorizedDevice | undefined {
    const nowIso = new Date().toISOString();
    let updated: AuthorizedDevice | undefined;
    state.authorizedDevices = (state.authorizedDevices || []).map((d) => {
      if (d.id !== deviceId) return d;
      updated = {
        ...d,
        status: 'revogado',
        revokedAt: nowIso,
        revokedBy,
        revokeReason: reason || 'Revogado pela administração',
      };
      return updated;
    });
    if (updated) {
      setStored('authorizedDevices', state.authorizedDevices);
      this.appendPontoAudit({
        actorId: state.currentUser?.id || revokedBy,
        actorName: revokedBy,
        actorRole: state.currentUser?.role || 'diretor',
        action: 'dispositivo_revogado',
        entityType: 'dispositivo',
        entityId: deviceId,
        colaboradorId: updated.colaboradorId,
        colaboradorNome: updated.colaboradorNome,
        summary: `Dispositivo "${updated.deviceLabel}" revogado por ${revokedBy}. Motivo: ${updated.revokeReason}`,
        deviceId,
      });
      notify();
    }
    return updated;
  },

  submitDeviceChangeRequest(
    req: Omit<DeviceChangeRequest, 'id' | 'status' | 'createdAt'>
  ): DeviceChangeRequest {
    const nowIso = new Date().toISOString();
    const newReq: DeviceChangeRequest = {
      ...req,
      id: `dreq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'Pendente',
      createdAt: nowIso,
    };
    state.deviceChangeRequests = [newReq, ...(state.deviceChangeRequests || [])];
    setStored('deviceChangeRequests', state.deviceChangeRequests);
    this.appendPontoAudit({
      actorId: req.userId || req.colaboradorId,
      actorName: req.colaboradorNome,
      actorRole: state.currentUser?.role || 'colaborador',
      action: 'dispositivo_troca_solicitada',
      entityType: 'dispositivo',
      entityId: newReq.id,
      colaboradorId: req.colaboradorId,
      colaboradorNome: req.colaboradorNome,
      summary: `Solicitação de troca de dispositivo para "${req.newDeviceLabel}" [${req.newDeviceFingerprint}]. Motivo: ${req.reason}`,
      ipAddress: req.ipAddress,
    });
    this.addNotification({
      title: 'Solicitação de Troca de Dispositivo',
      message: `${req.colaboradorNome} solicitou autorização para o dispositivo ${req.newDeviceLabel}.`,
      type: 'warning',
      link: '/ponto',
    });
    notify();
    return newReq;
  },

  reviewDeviceChangeRequest(
    requestId: string,
    decision: 'Aprovado' | 'Recusado',
    reviewerName: string,
    reviewNotes?: string
  ): DeviceChangeRequest | undefined {
    const nowIso = new Date().toISOString();
    let updatedReq: DeviceChangeRequest | undefined;
    state.deviceChangeRequests = (state.deviceChangeRequests || []).map((r) => {
      if (r.id !== requestId) return r;
      updatedReq = {
        ...r,
        status: decision,
        reviewedBy: reviewerName,
        reviewedAt: nowIso,
        reviewNotes,
      };
      return updatedReq;
    });
    if (!updatedReq) return undefined;
    setStored('deviceChangeRequests', state.deviceChangeRequests);

    if (decision === 'Aprovado') {
      this.authorizeDeviceForColaborador({
        colaboradorId: updatedReq.colaboradorId,
        colaboradorNome: updatedReq.colaboradorNome,
        userId: updatedReq.userId,
        deviceFingerprint: updatedReq.newDeviceFingerprint,
        deviceLabel: updatedReq.newDeviceLabel,
        platform: updatedReq.platform,
        userAgent: updatedReq.userAgent,
        ipAddress: updatedReq.ipAddress,
        authorizedBy: reviewerName,
        revokePrevious: true,
      });
      this.appendPontoAudit({
        actorId: state.currentUser?.id || reviewerName,
        actorName: reviewerName,
        actorRole: state.currentUser?.role || 'diretor',
        action: 'dispositivo_troca_aprovada',
        entityType: 'dispositivo',
        entityId: updatedReq.id,
        colaboradorId: updatedReq.colaboradorId,
        colaboradorNome: updatedReq.colaboradorNome,
        summary: `Troca de dispositivo aprovada por ${reviewerName}. Dispositivo anterior revogado.`,
      });
    } else {
      notify();
    }
    return updatedReq;
  },

  logUnauthorizedDeviceAttempt(params: {
    colaboradorId: string;
    colaboradorNome: string;
    userId?: string;
    deviceFingerprint: string;
    deviceLabel: string;
    ipAddress?: string;
    reason: string;
  }) {
    const today = new Date().toISOString().split('T')[0];
    this.appendPontoAudit({
      actorId: params.userId || params.colaboradorId,
      actorName: params.colaboradorNome,
      actorRole: state.currentUser?.role || 'colaborador',
      action: 'dispositivo_bloqueado_tentativa',
      entityType: 'dispositivo',
      entityId: params.deviceFingerprint,
      colaboradorId: params.colaboradorId,
      colaboradorNome: params.colaboradorNome,
      summary: `Tentativa de registro bloqueada em dispositivo não autorizado (${params.deviceLabel}): ${params.reason}`,
      ipAddress: params.ipAddress,
    });
    const newOcc: PontoOccurrenceRecord = {
      id: `occ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      colaboradorId: params.colaboradorId,
      colaboradorNome: params.colaboradorNome,
      date: today,
      type: 'dispositivo_nao_autorizado',
      severity: 'critica',
      minutesImpact: 0,
      description: `Tentativa bloqueada no dispositivo ${params.deviceLabel}: ${params.reason}`,
      status: 'Aberta',
      isAbonada: false,
      createdAt: new Date().toISOString(),
      createdBy: 'Sistema (Controle de Dispositivos)',
    };
    state.pontoOccurrences = [newOcc, ...(state.pontoOccurrences || [])];
    setStored('pontoOccurrences', state.pontoOccurrences);
    notify();
  },

  iniciarPontoGeral(params: {
    colaboradorId: string;
    funcaoId?: string;
    date?: string;
    startTime?: string;
    latitude?: number;
    longitude?: number;
    locationName?: string;
    locationStatus?: PontoRecord['locationStatus'];
    deviceFingerprint?: string;
    deviceLabel?: string;
    ipAddress?: string;
    userAgent?: string;
    notes?: string;
    bypassDeviceCheck?: boolean;
    qrInput?: string;
    enforceQr?: boolean;
    bypassQrCheck?: boolean;
    isContingency?: boolean;
    contingencyReason?: string;
    isOffline?: boolean;
    offlineClientId?: string;
  }): { ok: boolean; error?: string; ponto?: PontoRecord; overlapAlert?: string } {
    const colab = (state.colaboradores || []).find((c) => c.id === params.colaboradorId);
    if (!colab) return { ok: false, error: 'Colaborador não encontrado no cadastro do GUIE.' };

    const settings = getEffectivePontoSettings(state.schoolInfo);
    const { pontoEnabled, functions } = resolveColaboradorFunctionsAndRules({
      colaborador: colab,
      cargosRH: state.cargosRH,
      workSchedules: state.workSchedules,
      settings,
    });
    if (!pontoEnabled) {
      return { ok: false, error: 'Este perfil está configurado como dispensado de marcação de ponto.' };
    }

    const devCheck = validateAuthorizedDevice({
      colaboradorId: colab.id,
      deviceFingerprint: params.deviceFingerprint || 'unknown',
      authorizedDevices: state.authorizedDevices || [],
      requireAuthorizedDevice: !params.bypassDeviceCheck && settings.requireAuthorizedDevice,
    });
    if (!devCheck.authorized) {
      this.logUnauthorizedDeviceAttempt({
        colaboradorId: colab.id,
        colaboradorNome: colab.name,
        userId: colab.userProfileId,
        deviceFingerprint: params.deviceFingerprint || 'unknown',
        deviceLabel: params.deviceLabel || 'Dispositivo desconhecido',
        ipAddress: params.ipAddress,
        reason: devCheck.reason || 'Dispositivo não autorizado.',
      });
      return { ok: false, error: devCheck.reason || 'Dispositivo não autorizado.' };
    }

    const activeOpenSameColab = (state.pontos || []).find(
      (p) =>
        p.colaboradorId === colab.id &&
        p.status === 'em_andamento' &&
        (p.modality || (p.tipo === 'aula_turma' ? 'pedagogico' : 'geral')) === 'geral'
    );
    if (activeOpenSameColab) {
      return {
        ok: false,
        error: `Já existe um turno em andamento para "${activeOpenSameColab.funcaoTitle || 'atividade atual'}" iniciado às ${activeOpenSameColab.startTime}. Encerre o turno atual ou realize correção formal para trocar de atividade.`,
      };
    }

    const resolvedFn =
      (params.funcaoId ? functions.find((f) => f.funcao.id === params.funcaoId) : undefined) || functions[0];
    if (!resolvedFn) {
      return { ok: false, error: 'Nenhuma função habilitada encontrada para este colaborador.' };
    }

    // Validação de contingência manual (quando QR/câmera/internet falhar)
    const isContingency = Boolean(params.isContingency);
    const cleanContingencyReason = String(params.contingencyReason || '').trim();
    if (isContingency && cleanContingencyReason.length < 5) {
      return {
        ok: false,
        error: 'Informe a justificativa (mínimo 5 caracteres) para registrar ponto em contingência manual.',
      };
    }

    // Validação do QR Code oficial do Ponto Geral (padrão unificado com o Pedagógico)
    let validatedQrUnit: string | undefined;
    let validatedQrNonce: string | undefined;
    let validatedQrAt: string | undefined;
    if (!isContingency && !params.bypassQrCheck && (params.enforceQr || params.qrInput !== undefined)) {
      const qrCheck = validateGeneralQrInput({
        qrInput: params.qrInput || '',
        settings,
        schoolName: state.schoolInfo?.name,
        availableUnits: settings.units,
      });
      if (!qrCheck.valid) {
        this.appendPontoAudit({
          actorId: colab.userProfileId || colab.id,
          actorName: colab.name,
          actorRole: colab.jobTitle,
          action: 'qr_tentativa_invalida',
          entityType: 'ponto',
          entityId: colab.id,
          summary: `Tentativa inválida de QR Code no Ponto Geral: ${qrCheck.reason}`,
          afterData: { qrInput: params.qrInput, errorCode: qrCheck.errorCode },
        });
        return { ok: false, error: qrCheck.reason || 'QR Code inválido para o Ponto Geral.' };
      }
      validatedQrUnit = qrCheck.unit?.unitName;
      validatedQrNonce = qrCheck.unit?.token;
      validatedQrAt = new Date().toISOString();
    }

    const now = new Date();
    const date = params.date || now.toISOString().split('T')[0];
    const startTime =
      params.startTime ||
      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const ruleSnapshot = buildRuleSnapshot({
      colaborador: colab,
      resolvedFuncao: resolvedFn,
    });

    // Detectar atividade pedagógica/geral aberta ou concluída no mesmo horário
    const sameDayRecords = (state.pontos || []).filter(
      (p) => p.colaboradorId === colab.id && p.date === date
    );
    const openPedagogical = sameDayRecords.find((p) => p.status === 'em_andamento');
    const overlapCheck = detectTimeOverlaps([
      ...sameDayRecords,
      {
        id: '__candidate__',
        colaboradorId: colab.id,
        colaboradorNome: colab.name,
        date,
        tipo: 'escola_presencial',
        startTime,
        realEndTime: ruleSnapshot.plannedEndTime || startTime,
        durationMinutes: 1,
        status: 'em_andamento',
        discountMinutes: 0,
      },
    ]);

    const pontoId = `ponto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const prevHash = (state.pontoAuditLogs || []).slice(-1)[0]?.entryHash || 'GENESIS_00000000';
    const receiptCode = generateReceiptCode(pontoId, date, startTime);

    const newPonto: PontoRecord = {
      id: pontoId,
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      userId: colab.userProfileId,
      date,
      modality: 'geral',
      tipo: 'escola_presencial',
      unitName: validatedQrUnit || resolvedFn.funcao.unitName || colab.unitName || 'Unidade Principal',
      startTime,
      expectedEndTime: ruleSnapshot.plannedEndTime || '18:00',
      durationMinutes: 0,
      registeredMinutes: 0,
      workedMinutes: 0,
      computableMinutes: 0,
      remunerableMinutes: 0,
      expectedWorkloadMinutes: ruleSnapshot.expectedWorkloadMinutes,
      status: 'em_andamento',
      discountMinutes: 0,
      latitude: params.latitude,
      longitude: params.longitude,
      locationName: validatedQrUnit || params.locationName || 'Sede da Instituição',
      locationStatus: validatedQrUnit ? 'Escola Confirmada' : params.locationStatus || 'Sem Localização',
      funcaoId: resolvedFn.funcao.id,
      funcaoTitle: resolvedFn.funcao.title,
      scheduleId: ruleSnapshot.scheduleId,
      deviceId: devCheck.device?.id || params.deviceFingerprint,
      deviceLabel: devCheck.device?.deviceLabel || params.deviceLabel,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      qrNonce: validatedQrNonce,
      qrValidatedAt: validatedQrAt,
      overlapDetected: Boolean(openPedagogical) || overlapCheck.overlapDetected,
      ruleSnapshot,
      receiptCode,
      previousRecordHash: prevHash,
      notes: isContingency
        ? `[CONTINGÊNCIA MANUAL] ${cleanContingencyReason}${params.notes ? ` • ${params.notes}` : ''}`
        : params.notes,
      registrationOrigin: isContingency
        ? params.isOffline
          ? 'offline_manual'
          : 'contingencia_manual'
        : params.isOffline
          ? 'offline_qr'
          : 'qr_code',
      contingencyReason: isContingency ? cleanContingencyReason : undefined,
      pendingApproval: isContingency ? true : undefined,
      syncStatus: params.isOffline ? 'pendente_sync' : 'sincronizado',
      offlineClientId: params.offlineClientId,
      capturedOfflineAt: params.isOffline ? now.toISOString() : undefined,
      syncedAt: params.isOffline ? undefined : now.toISOString(),
      originalData: createImmutableOriginalSnapshot({
        date,
        startTime,
        durationMinutes: 0,
        funcaoId: resolvedFn.funcao.id,
        funcaoTitle: resolvedFn.funcao.title,
        deviceId: devCheck.device?.id || params.deviceFingerprint,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      }),
    };

    state.pontos = [newPonto, ...(state.pontos || [])];
    setStored('pontos', state.pontos);

    if (isContingency) {
      const adjReq: PontoAdjustmentRequest = {
        id: `adj-cont-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pontoId: newPonto.id,
        colaboradorId: colab.id,
        colaboradorNome: colab.name,
        userId: colab.userProfileId,
        date,
        requestType: 'abertura',
        requestedStartTime: startTime,
        reason: `[Contingência Manual • Ponto Geral${params.isOffline ? ' • Offline' : ''}] ${cleanContingencyReason}`,
        locationNote: newPonto.unitName,
        status: 'Pendente',
        createdAt: now.toISOString(),
      };
      state.pontoAdjustments = [adjReq, ...(state.pontoAdjustments || [])];
      setStored('pontoAdjustments', state.pontoAdjustments);

      this.appendPontoAudit({
        actorId: colab.userProfileId || colab.id,
        actorName: colab.name,
        actorRole: resolvedFn.funcao.role || colab.role,
        action: 'contingencia_manual',
        entityType: 'ponto',
        entityId: newPonto.id,
        colaboradorId: colab.id,
        colaboradorNome: colab.name,
        summary: `Abertura em contingência manual (Ponto Geral) às ${startTime}${params.isOffline ? ' [OFFLINE]' : ''}: ${cleanContingencyReason}`,
        deviceId: newPonto.deviceId,
        ipAddress: params.ipAddress,
        afterData: {
          pontoId: newPonto.id,
          funcaoTitle: newPonto.funcaoTitle,
          reason: cleanContingencyReason,
          isOffline: Boolean(params.isOffline),
        },
      });
    }

    if (devCheck.device) {
      state.authorizedDevices = (state.authorizedDevices || []).map((d) =>
        d.id === devCheck.device!.id
          ? { ...d, lastUsedAt: new Date().toISOString(), lastIp: params.ipAddress || d.lastIp }
          : d
      );
      setStored('authorizedDevices', state.authorizedDevices);
    }

    let overlapAlert: string | undefined;
    if (openPedagogical) {
      overlapAlert = `Atenção: existe outra atividade em aberto (${openPedagogical.funcaoTitle || openPedagogical.className}) às ${openPedagogical.startTime}. Períodos simultâneos não serão somados em duplicidade.`;
      const occ: PontoOccurrenceRecord = {
        id: `occ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        colaboradorId: colab.id,
        colaboradorNome: colab.name,
        pontoId: newPonto.id,
        funcaoId: resolvedFn.funcao.id,
        funcaoTitle: resolvedFn.funcao.title,
        date,
        type: 'sobreposicao_atividades',
        severity: 'alerta',
        minutesImpact: 0,
        description: overlapAlert,
        status: 'Aberta',
        isAbonada: false,
        createdAt: new Date().toISOString(),
        createdBy: 'Sistema (Consolidação)',
      };
      state.pontoOccurrences = [occ, ...(state.pontoOccurrences || [])];
      setStored('pontoOccurrences', state.pontoOccurrences);
    }

    this.appendPontoAudit({
      actorId: colab.userProfileId || colab.id,
      actorName: colab.name,
      actorRole: resolvedFn.funcao.role,
      action: 'ponto_entrada',
      entityType: 'ponto',
      entityId: newPonto.id,
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      summary: `Entrada Ponto Geral na função "${resolvedFn.funcao.title}" (${ruleSnapshot.regime}) às ${startTime}. Comprovante ${receiptCode}.`,
      deviceId: newPonto.deviceId,
      ipAddress: params.ipAddress,
      afterData: { date, startTime, funcaoId: resolvedFn.funcao.id, regime: ruleSnapshot.regime },
    });

    notify();
    return { ok: true, ponto: newPonto, overlapAlert };
  },

  trocarFuncaoPontoComCorrecao(params: {
    pontoId: string;
    newFuncaoId: string;
    reason: string;
    actorName: string;
  }): { ok: boolean; error?: string; ponto?: PontoRecord } {
    if (!params.reason || params.reason.trim().length < 5) {
      return { ok: false, error: 'Justificativa formal obrigatória (mínimo 5 caracteres) para trocar a função de um registro já iniciado.' };
    }
    const existing = [...(state.pontos || [])];
    const idx = existing.findIndex((p) => p.id === params.pontoId);
    if (idx < 0) return { ok: false, error: 'Registro de ponto não encontrado.' };

    const target = existing[idx];
    const colab = (state.colaboradores || []).find((c) => c.id === target.colaboradorId);
    if (!colab) return { ok: false, error: 'Colaborador não encontrado.' };

    const settings = getEffectivePontoSettings(state.schoolInfo);
    const { functions } = resolveColaboradorFunctionsAndRules({
      colaborador: colab,
      cargosRH: state.cargosRH,
      workSchedules: state.workSchedules,
      settings,
    });
    const nextFn = functions.find((f) => f.funcao.id === params.newFuncaoId);
    if (!nextFn) return { ok: false, error: 'A função informada não está habilitada para este colaborador.' };

    const nextSnap = buildRuleSnapshot({ colaborador: colab, resolvedFuncao: nextFn });
    const originalData = target.originalData || createImmutableOriginalSnapshot(target);
    const updated: PontoRecord = {
      ...target,
      originalData,
      funcaoId: nextFn.funcao.id,
      funcaoTitle: nextFn.funcao.title,
      scheduleId: nextSnap.scheduleId,
      expectedWorkloadMinutes: nextSnap.expectedWorkloadMinutes,
      ruleSnapshot: nextSnap,
      adjustedBy: params.actorName,
      adjustedAt: new Date().toISOString(),
      adjustmentReason: params.reason.trim(),
      status: target.status === 'em_andamento' ? 'em_andamento' : 'ajustado_gestor',
      notes: `${target.notes ? target.notes + ' | ' : ''}Troca formal de função (${target.funcaoTitle} -> ${nextFn.funcao.title}): ${params.reason.trim()}`,
    };
    existing[idx] = updated;
    state.pontos = existing;
    setStored('pontos', existing);

    const occ: PontoOccurrenceRecord = {
      id: `occ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      pontoId: target.id,
      funcaoId: nextFn.funcao.id,
      funcaoTitle: nextFn.funcao.title,
      date: target.date,
      type: 'troca_funcao',
      severity: 'info',
      minutesImpact: 0,
      description: `Troca formal de atividade: "${target.funcaoTitle || '-'}" -> "${nextFn.funcao.title}". Motivo: ${params.reason.trim()}`,
      status: 'Resolvida',
      isAbonada: true,
      createdAt: new Date().toISOString(),
      createdBy: params.actorName,
    };
    state.pontoOccurrences = [occ, ...(state.pontoOccurrences || [])];
    setStored('pontoOccurrences', state.pontoOccurrences);

    this.appendPontoAudit({
      actorId: state.currentUser?.id || params.actorName,
      actorName: params.actorName,
      actorRole: state.currentUser?.role || 'diretor',
      action: 'ponto_troca_funcao',
      entityType: 'ponto',
      entityId: target.id,
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      summary: `Troca formal de função no ponto ${target.id}: "${target.funcaoTitle}" -> "${nextFn.funcao.title}".`,
      beforeData: { funcaoId: target.funcaoId, funcaoTitle: target.funcaoTitle },
      afterData: { funcaoId: nextFn.funcao.id, funcaoTitle: nextFn.funcao.title, reason: params.reason.trim() },
    });

    notify();
    return { ok: true, ponto: updated };
  },

  generateGeneralQrToken(
    unitName?: string,
    options?: { rotateVersion?: boolean; enabled?: boolean }
  ): { unitName: string; unitKey: string; token: string; version: number; enabled: boolean } {
    const settings = getEffectivePontoSettings(state.schoolInfo);
    const targetUnit = String(unitName || settings.units?.[0] || 'Unidade Principal').trim() || 'Unidade Principal';
    const unitKey = normalizeUnitQrKey(targetUnit);
    const current = getGeneralUnitQrConfig({
      settings,
      schoolName: state.schoolInfo?.name,
      unitName: targetUnit,
    });
    const nextVersion = options?.rotateVersion ? current.version + 1 : current.version;
    const nextEnabled = options?.enabled !== undefined ? options.enabled : true;
    const nextToken = options?.rotateVersion
      ? deterministicChainHash(
          `GENERAL_QR|${state.schoolInfo?.name || 'GUIE'}|${unitKey}|${nextVersion}|${Date.now()}`
        ).slice(0, 12)
      : current.token;
    const updatedAt = new Date().toISOString();
    const isDefaultUnit = unitKey === normalizeUnitQrKey(settings.units?.[0] || 'Unidade Principal');

    const nextSettings: PontoModuleSettings = {
      ...settings,
      ...(isDefaultUnit
        ? {
            generalQrToken: nextToken,
            generalQrVersion: nextVersion,
            generalQrEnabled: nextEnabled,
          }
        : {}),
      generalUnitQrs: {
        ...(settings.generalUnitQrs || {}),
        [unitKey]: {
          token: nextToken,
          version: nextVersion,
          enabled: nextEnabled,
          updatedAt,
        },
      },
    };

    state.schoolInfo = {
      ...state.schoolInfo,
      pontoSettings: nextSettings,
    };
    setStored('schoolInfo', state.schoolInfo);

    this.appendPontoAudit({
      actorId: state.currentUser?.id || 'admin',
      actorName: state.currentUser?.name || 'Administração',
      actorRole: state.currentUser?.role || 'diretor',
      action: 'qr_geral_gerado',
      entityType: 'ponto',
      entityId: unitKey,
      summary: `QR Code do Ponto Geral atualizado para "${targetUnit}" (v${nextVersion}${nextEnabled ? ', ativo' : ', desativado'}).`,
      afterData: { unitName: targetUnit, unitKey, version: nextVersion, token: nextToken, enabled: nextEnabled },
    });
    notify();

    return {
      unitName: targetUnit,
      unitKey,
      token: nextToken,
      version: nextVersion,
      enabled: nextEnabled,
    };
  },

  generateRoomQrToken(roomId: string, options?: { rotateVersion?: boolean }): Room | undefined {
    let updatedRoom: Room | undefined;
    state.rooms = (state.rooms || []).map((r) => {
      if (r.id !== roomId) return r;
      const nextVersion = options?.rotateVersion ? (r.qrVersion || 1) + 1 : (r.qrVersion || 1);
      const base: Room = {
        ...r,
        qrVersion: nextVersion,
        qrToken: options?.rotateVersion ? undefined : r.qrToken,
        qrEnabled: true,
        active: r.active !== false,
        qrUpdatedAt: new Date().toISOString(),
      };
      updatedRoom = ensureRoomQrToken(base);
      return updatedRoom;
    });
    if (updatedRoom) {
      setStored('rooms', state.rooms);
      this.appendPontoAudit({
        actorId: state.currentUser?.id || 'admin',
        actorName: state.currentUser?.name || 'Administração',
        actorRole: state.currentUser?.role || 'diretor',
        action: 'qr_sala_gerado',
        entityType: 'sala',
        entityId: updatedRoom.id,
        summary: `QR Code pedagógico gerado para a sala "${updatedRoom.name}" (v${updatedRoom.qrVersion}).`,
        afterData: { roomId: updatedRoom.id, qrVersion: updatedRoom.qrVersion, qrToken: updatedRoom.qrToken },
      });
      notify();
    }
    return updatedRoom;
  },

  openPedagogicalClassWithQr(params: {
    qrInput: string;
    colaboradorId: string;
    date?: string;
    currentHHMM?: string;
    classIdOverride?: string;
    deviceFingerprint?: string;
    deviceLabel?: string;
    ipAddress?: string;
    userAgent?: string;
    latitude?: number;
    longitude?: number;
    locationName?: string;
    qrNonce?: string;
    bypassDeviceCheck?: boolean;
  }): {
    ok: boolean;
    error?: string;
    errorCode?: string;
    ponto?: PontoRecord;
    execution?: PedagogicalExecution;
  } {
    const colab = (state.colaboradores || []).find((c) => c.id === params.colaboradorId);
    if (!colab) return { ok: false, error: 'Colaborador não localizado.' };

    const settings = getEffectivePontoSettings(state.schoolInfo);
    const devCheck = validateAuthorizedDevice({
      colaboradorId: colab.id,
      deviceFingerprint: params.deviceFingerprint || 'unknown',
      authorizedDevices: state.authorizedDevices || [],
      requireAuthorizedDevice: !params.bypassDeviceCheck && settings.requireAuthorizedDevice,
    });
    if (!devCheck.authorized) {
      this.logUnauthorizedDeviceAttempt({
        colaboradorId: colab.id,
        colaboradorNome: colab.name,
        userId: colab.userProfileId,
        deviceFingerprint: params.deviceFingerprint || 'unknown',
        deviceLabel: params.deviceLabel || 'Dispositivo desconhecido',
        ipAddress: params.ipAddress,
        reason: devCheck.reason || 'Dispositivo não autorizado.',
      });
      return { ok: false, error: devCheck.reason || 'Dispositivo não autorizado.', errorCode: 'DISPOSITIVO_NAO_AUTORIZADO' };
    }

    const now = new Date();
    const date = params.date || now.toISOString().split('T')[0];
    const currentHHMM =
      params.currentHHMM ||
      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const qrRes = validatePedagogicalQrScan({
      qrInput: params.qrInput,
      colaborador: colab,
      rooms: state.rooms || [],
      classes: state.classes || [],
      teachers: state.teachers || [],
      substitutions: state.teacherSubstitutions || [],
      existingPontos: state.pontos || [],
      existingExecutions: state.pedagogicalExecutions || [],
      workSchedules: state.workSchedules || [],
      events: state.events || [],
      date,
      currentHHMM,
      classIdOverride: params.classIdOverride,
      settings,
    });

    if (!qrRes.allowed || !qrRes.room || !qrRes.classItem) {
      this.appendPontoAudit({
        actorId: colab.userProfileId || colab.id,
        actorName: colab.name,
        actorRole: colab.role,
        action: 'qr_tentativa_invalida',
        entityType: 'pedagogico',
        entityId: qrRes.room?.id || 'qr-desconhecido',
        colaboradorId: colab.id,
        colaboradorNome: colab.name,
        summary: `Leitura QR rejeitada (${qrRes.errorCode || 'ERRO'}): ${qrRes.reason}`,
        deviceId: devCheck.device?.id || params.deviceFingerprint,
        ipAddress: params.ipAddress,
      });
      return { ok: false, error: qrRes.reason || 'QR Code inválido para esta aula.', errorCode: qrRes.errorCode };
    }

    const resolvedFn = qrRes.funcaoForAula;
    const ruleSnapshot = resolvedFn
      ? buildRuleSnapshot({ colaborador: colab, resolvedFuncao: resolvedFn })
      : undefined;

    const pontoId = `ponto-ped-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const execId = `pedex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const receiptCode = generateReceiptCode(pontoId, date, currentHHMM);

    const newExecution: PedagogicalExecution = {
      id: execId,
      pontoId,
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      funcaoId: resolvedFn?.funcao.id,
      funcaoTitle: resolvedFn?.funcao.title || 'Professor(a)',
      isSubstitute: qrRes.isSubstitute,
      substitutionId: qrRes.substitution?.id,
      expectedTeacherName: qrRes.classItem.teacherName,
      unitName: qrRes.room.unitName || colab.unitName || 'Unidade Principal',
      roomId: qrRes.room.id,
      roomName: qrRes.room.name,
      classId: qrRes.classItem.id,
      className: qrRes.classItem.name,
      courseName: qrRes.classItem.courseName,
      date,
      scheduledStartTime: qrRes.scheduledStartTime,
      scheduledEndTime: qrRes.scheduledEndTime,
      openedAt: currentHHMM,
      durationMinutes: 0,
      qrTokenUsed: qrRes.room.qrToken || params.qrInput,
      qrNonce: params.qrNonce,
      qrValidatedAt: nowIso,
      deviceId: devCheck.device?.id || params.deviceFingerprint,
      status: 'aberta',
      createdAt: nowIso,
    };

    const newPonto: PontoRecord = {
      id: pontoId,
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      userId: colab.userProfileId,
      date,
      modality: 'pedagogico',
      tipo: 'aula_turma',
      classId: qrRes.classItem.id,
      className: qrRes.classItem.name,
      roomId: qrRes.room.id,
      roomName: qrRes.room.name,
      unitName: qrRes.room.unitName || colab.unitName || 'Unidade Principal',
      startTime: currentHHMM,
      expectedEndTime: qrRes.scheduledEndTime || currentHHMM,
      durationMinutes: 0,
      registeredMinutes: 0,
      workedMinutes: 0,
      computableMinutes: 0,
      remunerableMinutes: 0,
      expectedWorkloadMinutes: ruleSnapshot?.expectedWorkloadMinutes ?? 100,
      status: 'em_andamento',
      discountMinutes: 0,
      latitude: params.latitude,
      longitude: params.longitude,
      locationName: `${qrRes.room.name}${qrRes.room.unitName ? ` • ${qrRes.room.unitName}` : ''}`,
      locationStatus: params.latitude ? 'Escola Confirmada' : 'Escola Confirmada',
      funcaoId: resolvedFn?.funcao.id,
      funcaoTitle: resolvedFn?.funcao.title || 'Professor(a)',
      scheduleId: ruleSnapshot?.scheduleId,
      deviceId: devCheck.device?.id || params.deviceFingerprint,
      deviceLabel: devCheck.device?.deviceLabel || params.deviceLabel,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      qrNonce: params.qrNonce,
      qrValidatedAt: nowIso,
      pedagogicalExecutionId: execId,
      substitutionId: qrRes.substitution?.id,
      ruleSnapshot,
      receiptCode,
      originalData: createImmutableOriginalSnapshot({
        date,
        startTime: currentHHMM,
        durationMinutes: 0,
        funcaoId: resolvedFn?.funcao.id,
        funcaoTitle: resolvedFn?.funcao.title,
        classId: qrRes.classItem.id,
        className: qrRes.classItem.name,
        roomId: qrRes.room.id,
        roomName: qrRes.room.name,
        deviceId: devCheck.device?.id || params.deviceFingerprint,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      }),
      notes: qrRes.isSubstitute
        ? `Aula em substituição (${qrRes.classItem.teacherName})`
        : undefined,
    };

    state.pedagogicalExecutions = [newExecution, ...(state.pedagogicalExecutions || [])];
    state.pontos = [newPonto, ...(state.pontos || [])];
    setStored('pedagogicalExecutions', state.pedagogicalExecutions);
    setStored('pontos', state.pontos);

    this.appendPontoAudit({
      actorId: colab.userProfileId || colab.id,
      actorName: colab.name,
      actorRole: resolvedFn?.funcao.role || colab.role,
      action: 'ponto_pedagogico_abertura',
      entityType: 'pedagogico',
      entityId: execId,
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      summary: `Abertura de aula via QR na ${qrRes.room.name} (${qrRes.classItem.name}) às ${currentHHMM}${qrRes.isSubstitute ? ' [SUBSTITUIÇÃO]' : ''}.`,
      deviceId: newPonto.deviceId,
      ipAddress: params.ipAddress,
      afterData: { roomId: qrRes.room.id, classId: qrRes.classItem.id, openedAt: currentHHMM, isSubstitute: qrRes.isSubstitute },
    });

    notify();
    return { ok: true, ponto: newPonto, execution: newExecution };
  },

  openPedagogicalClassWithContingency(params: {
    colaboradorId: string;
    roomId: string;
    classIdOverride?: string;
    reason: string;
    date?: string;
    currentHHMM?: string;
    deviceFingerprint?: string;
    deviceLabel?: string;
    isOffline?: boolean;
    offlineClientId?: string;
  }): {
    ok: boolean;
    error?: string;
    ponto?: PontoRecord;
    execution?: PedagogicalExecution;
  } {
    const cleanReason = String(params.reason || '').trim();
    if (cleanReason.length < 5) {
      return {
        ok: false,
        error: 'Informe a justificativa (mínimo 5 caracteres) para abrir a aula em contingência manual.',
      };
    }

    const colab = (state.colaboradores || []).find((c) => c.id === params.colaboradorId);
    if (!colab) return { ok: false, error: 'Colaborador não localizado.' };

    const room = (state.rooms || []).find((r) => r.id === params.roomId);
    if (!room) return { ok: false, error: 'Selecione uma sala válida para o registro em contingência.' };

    const classItem =
      (params.classIdOverride
        ? (state.classes || []).find((c) => c.id === params.classIdOverride)
        : undefined) ||
      (state.classes || []).find((c) => c.room === room.name || c.room === room.id);

    const settings = getEffectivePontoSettings(state.schoolInfo);
    const resolved = resolveColaboradorFunctionsAndRules({
      colaborador: colab,
      cargosRH: state.cargosRH,
      workSchedules: state.workSchedules,
      settings,
    });
    const resolvedFn =
      resolved.functions.find(
        (f) => f.funcao.department === 'Pedagógico' || f.funcao.role === 'professor'
      ) || resolved.functions[0];
    const ruleSnapshot = resolvedFn
      ? buildRuleSnapshot({ colaborador: colab, resolvedFuncao: resolvedFn })
      : undefined;

    const now = new Date();
    const nowIso = now.toISOString();
    const date = params.date || nowIso.split('T')[0];
    const currentHHMM =
      params.currentHHMM ||
      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const pontoId = `ponto-ped-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const execId = `pedex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const receiptCode = generateReceiptCode(pontoId, date, currentHHMM);
    const origin: PontoRecord['registrationOrigin'] = params.isOffline
      ? 'offline_manual'
      : 'contingencia_manual';

    const newExecution: PedagogicalExecution = {
      id: execId,
      pontoId,
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      funcaoId: resolvedFn?.funcao.id,
      funcaoTitle: resolvedFn?.funcao.title || 'Professor(a)',
      isSubstitute: false,
      expectedTeacherName: classItem?.teacherName,
      unitName: room.unitName || colab.unitName || 'Unidade Principal',
      roomId: room.id,
      roomName: room.name,
      classId: classItem?.id || 'contingencia-sem-turma',
      className: classItem?.name || `Aula em ${room.name} (Contingência)`,
      courseName: classItem?.courseName,
      date,
      openedAt: currentHHMM,
      durationMinutes: 0,
      qrTokenUsed: 'CONTINGENCIA_MANUAL',
      qrValidatedAt: nowIso,
      deviceId: params.deviceFingerprint,
      status: 'aberta',
      createdAt: nowIso,
      registrationOrigin: origin,
      contingencyReason: cleanReason,
      pendingApproval: true,
      syncStatus: params.isOffline ? 'pendente_sync' : 'sincronizado',
      offlineClientId: params.offlineClientId,
      capturedOfflineAt: params.isOffline ? nowIso : undefined,
      syncedAt: params.isOffline ? undefined : nowIso,
    };

    const newPonto: PontoRecord = {
      id: pontoId,
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      userId: colab.userProfileId,
      date,
      modality: 'pedagogico',
      tipo: 'aula_turma',
      classId: newExecution.classId,
      className: newExecution.className,
      roomId: room.id,
      roomName: room.name,
      unitName: newExecution.unitName,
      startTime: currentHHMM,
      expectedEndTime: currentHHMM,
      durationMinutes: 0,
      registeredMinutes: 0,
      workedMinutes: 0,
      computableMinutes: 0,
      remunerableMinutes: 0,
      expectedWorkloadMinutes: ruleSnapshot?.expectedWorkloadMinutes ?? 100,
      status: 'em_andamento',
      discountMinutes: 0,
      locationName: `${room.name}${room.unitName ? ` • ${room.unitName}` : ''}`,
      locationStatus: 'Escola Confirmada',
      funcaoId: resolvedFn?.funcao.id,
      funcaoTitle: resolvedFn?.funcao.title || 'Professor(a)',
      scheduleId: ruleSnapshot?.scheduleId,
      deviceId: params.deviceFingerprint,
      deviceLabel: params.deviceLabel,
      pedagogicalExecutionId: execId,
      ruleSnapshot,
      receiptCode,
      notes: `[CONTINGÊNCIA MANUAL] ${cleanReason}`,
      registrationOrigin: origin,
      contingencyReason: cleanReason,
      pendingApproval: true,
      syncStatus: params.isOffline ? 'pendente_sync' : 'sincronizado',
      offlineClientId: params.offlineClientId,
      capturedOfflineAt: params.isOffline ? nowIso : undefined,
      syncedAt: params.isOffline ? undefined : nowIso,
      originalData: createImmutableOriginalSnapshot({
        date,
        startTime: currentHHMM,
        durationMinutes: 0,
        funcaoId: resolvedFn?.funcao.id,
        funcaoTitle: resolvedFn?.funcao.title,
        classId: newExecution.classId,
        className: newExecution.className,
        roomId: room.id,
        roomName: room.name,
        deviceId: params.deviceFingerprint,
      }),
    };

    const adjReq: PontoAdjustmentRequest = {
      id: `adj-ped-cont-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      pontoId: newPonto.id,
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      userId: colab.userProfileId,
      date,
      requestType: 'abertura',
      requestedStartTime: currentHHMM,
      reason: `[Contingência Manual • Ponto Pedagógico${params.isOffline ? ' • Offline' : ''}] Sala ${room.name} (${newExecution.className}): ${cleanReason}`,
      locationNote: newExecution.unitName,
      status: 'Pendente',
      createdAt: nowIso,
    };

    state.pedagogicalExecutions = [newExecution, ...(state.pedagogicalExecutions || [])];
    state.pontos = [newPonto, ...(state.pontos || [])];
    state.pontoAdjustments = [adjReq, ...(state.pontoAdjustments || [])];
    setStored('pedagogicalExecutions', state.pedagogicalExecutions);
    setStored('pontos', state.pontos);
    setStored('pontoAdjustments', state.pontoAdjustments);

    this.appendPontoAudit({
      actorId: colab.userProfileId || colab.id,
      actorName: colab.name,
      actorRole: resolvedFn?.funcao.role || colab.role,
      action: 'contingencia_manual',
      entityType: 'pedagogico',
      entityId: execId,
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      summary: `Abertura em contingência manual na ${room.name} (${newExecution.className}) às ${currentHHMM}${params.isOffline ? ' [OFFLINE]' : ''}: ${cleanReason}`,
      deviceId: params.deviceFingerprint,
      afterData: { roomId: room.id, classId: newExecution.classId, reason: cleanReason, isOffline: Boolean(params.isOffline) },
    });

    notify();
    return { ok: true, ponto: newPonto, execution: newExecution };
  },

  markPontoOfflineSynced(
    items: Array<{ entityId: string; syncedAt?: string; kind?: string }>
  ): number {
    if (!items || items.length === 0) return 0;
    const byId = new Map(items.map((i) => [i.entityId, i.syncedAt || new Date().toISOString()]));
    let updatedCount = 0;

    state.pontos = (state.pontos || []).map((p) => {
      const syncedAt = byId.get(p.id) || (p.offlineClientId ? byId.get(p.offlineClientId) : undefined);
      if (!syncedAt || p.syncStatus === 'sincronizado') return p;
      updatedCount += 1;
      return { ...p, syncStatus: 'sincronizado', syncedAt };
    });

    state.pedagogicalExecutions = (state.pedagogicalExecutions || []).map((ex) => {
      const syncedAt =
        byId.get(ex.id) ||
        byId.get(ex.pontoId) ||
        (ex.offlineClientId ? byId.get(ex.offlineClientId) : undefined);
      if (!syncedAt || ex.syncStatus === 'sincronizado') return ex;
      updatedCount += 1;
      return { ...ex, syncStatus: 'sincronizado', syncedAt };
    });

    if (updatedCount > 0) {
      setStored('pontos', state.pontos);
      setStored('pedagogicalExecutions', state.pedagogicalExecutions);
      this.appendPontoAudit({
        actorId: state.currentUser?.id || 'sistema',
        actorName: state.currentUser?.name || 'Sincronização Automática',
        actorRole: state.currentUser?.role || 'sistema',
        action: 'sincronizacao_offline',
        entityType: 'ponto',
        entityId: items[0].entityId,
        summary: `${updatedCount} registro(s) salvo(s) offline sincronizado(s) com sucesso após retorno da conexão.`,
        afterData: { count: updatedCount, entityIds: Array.from(byId.keys()) },
      });
      notify();
    }
    return updatedCount;
  },

  closePedagogicalClass(params: {
    executionId: string;
    closedAt?: string;
    lessonTopic?: string;
    activitiesPerformed?: string;
    pedagogicalOccurrences?: string;
    observations?: string;
    presentStudentsCount?: number;
    absentStudentsCount?: number;
    syncToLessonLog?: boolean;
  }): { ok: boolean; error?: string; execution?: PedagogicalExecution; ponto?: PontoRecord } {
    const exec = (state.pedagogicalExecutions || []).find((e) => e.id === params.executionId);
    if (!exec) return { ok: false, error: 'Execução pedagógica não encontrada.' };
    if (exec.status === 'encerrada') {
      return { ok: false, error: 'Esta aula já foi encerrada.' };
    }

    const settings = getEffectivePontoSettings(state.schoolInfo);
    const reqCfg = settings.pedagogicalRequiredFields;
    if (reqCfg.requireLessonSummary && !(params.lessonTopic || '').trim()) {
      return { ok: false, error: 'Campo obrigatório: informe o conteúdo / tema ministrado na aula.' };
    }
    if (reqCfg.requireActivities && !(params.activitiesPerformed || '').trim()) {
      return { ok: false, error: 'Campo obrigatório: descreva as atividades realizadas em sala.' };
    }
    if (reqCfg.requireStudentAttendance && params.presentStudentsCount === undefined) {
      return { ok: false, error: 'Campo obrigatório: informe a quantidade de alunos presentes.' };
    }
    if (reqCfg.requireOccurrences && !(params.pedagogicalOccurrences || '').trim()) {
      return { ok: false, error: 'Campo obrigatório: informe as ocorrências da aula (ou "Sem ocorrências").' };
    }
    if (reqCfg.requireObservations && !(params.observations || '').trim()) {
      return { ok: false, error: 'Campo obrigatório: informe as observações pedagógicas.' };
    }

    const now = new Date();
    const closedAt =
      params.closedAt ||
      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const ponto = (state.pontos || []).find((p) => p.id === exec.pontoId);
    const metrics = calculateRecordMetrics({
      startTime: exec.openedAt,
      realEndTime: closedAt,
      ruleSnapshot: ponto?.ruleSnapshot,
      modality: 'pedagogico',
    });

    const nowIso = new Date().toISOString();
    let linkedLessonLogId = exec.linkedLessonLogId;
    if (params.syncToLessonLog && (params.lessonTopic || '').trim()) {
      const log = this.addLessonLog({
        classId: exec.classId,
        date: exec.date,
        topic: (params.lessonTopic || '').trim(),
        summary: (params.activitiesPerformed || params.observations || params.lessonTopic || '').trim(),
        homework: '',
        teacherName: exec.colaboradorNome,
      });
      linkedLessonLogId = log.id;
    }

    const updatedExec: PedagogicalExecution = {
      ...exec,
      closedAt,
      durationMinutes: metrics.workedMinutes,
      lessonTopic: params.lessonTopic?.trim() || exec.lessonTopic,
      activitiesPerformed: params.activitiesPerformed?.trim() || exec.activitiesPerformed,
      pedagogicalOccurrences: params.pedagogicalOccurrences?.trim() || exec.pedagogicalOccurrences,
      observations: params.observations?.trim() || exec.observations,
      presentStudentsCount: params.presentStudentsCount ?? exec.presentStudentsCount,
      absentStudentsCount: params.absentStudentsCount ?? exec.absentStudentsCount,
      linkedLessonLogId,
      status: 'encerrada',
      updatedAt: nowIso,
    };

    state.pedagogicalExecutions = (state.pedagogicalExecutions || []).map((e) =>
      e.id === exec.id ? updatedExec : e
    );
    setStored('pedagogicalExecutions', state.pedagogicalExecutions);

    let updatedPonto: PontoRecord | undefined;
    if (ponto) {
      updatedPonto = {
        ...ponto,
        realEndTime: closedAt,
        durationMinutes: metrics.workedMinutes,
        registeredMinutes: metrics.registeredMinutes,
        workedMinutes: metrics.workedMinutes,
        computableMinutes: metrics.computableMinutes,
        remunerableMinutes: metrics.remunerableMinutes,
        deficitMinutes: metrics.deficitMinutes,
        surplusMinutes: metrics.surplusMinutes,
        overtimeMinutes: metrics.surplusMinutes - metrics.deficitMinutes,
        status: 'finalizado',
        notes: params.lessonTopic ? `Aula: ${params.lessonTopic.trim()}` : ponto.notes,
      };
      state.pontos = (state.pontos || []).map((p) => (p.id === ponto.id ? updatedPonto! : p));
      setStored('pontos', state.pontos);
    }

    this.appendPontoAudit({
      actorId: exec.colaboradorId,
      actorName: exec.colaboradorNome,
      actorRole: 'professor',
      action: 'ponto_pedagogico_fechamento',
      entityType: 'pedagogico',
      entityId: exec.id,
      colaboradorId: exec.colaboradorId,
      colaboradorNome: exec.colaboradorNome,
      summary: `Encerramento de aula na ${exec.roomName} (${exec.className}) às ${closedAt} — duração ${metrics.workedMinutes} min.`,
      afterData: { closedAt, durationMinutes: metrics.workedMinutes, lessonTopic: updatedExec.lessonTopic },
    });

    notify();
    return { ok: true, execution: updatedExec, ponto: updatedPonto };
  },

  markForgottenClosingsPending(nowDate?: string, nowHHMM?: string): {
    markedPontoIds: string[];
    markedExecutionIds: string[];
  } {
    const now = new Date();
    const refDate = nowDate || now.toISOString().split('T')[0];
    const refTime =
      nowHHMM ||
      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const settings = getEffectivePontoSettings(state.schoolInfo);

    const { pendingPontoIds, pendingExecutionIds } = detectForgottenClosings({
      pontos: state.pontos || [],
      executions: state.pedagogicalExecutions || [],
      nowDate: refDate,
      nowHHMM: refTime,
      graceMinutes: settings.unclosedLessonGraceMinutes,
    });

    const newlyCreatedOccs: PontoOccurrenceRecord[] = [];
    const nowIso = now.toISOString();

    if (pendingPontoIds.length > 0) {
      state.pontos = (state.pontos || []).map((p) => {
        if (!pendingPontoIds.includes(p.id)) return p;
        // NUNCA inventar horário de saída: realEndTime permanece undefined e status muda para pendente_fechamento
        const alreadyHasOcc = (state.pontoOccurrences || []).some(
          (o) => o.pontoId === p.id && o.type === 'esquecimento_fechamento'
        );
        if (!alreadyHasOcc) {
          newlyCreatedOccs.push({
            id: `occ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            colaboradorId: p.colaboradorId,
            colaboradorNome: p.colaboradorNome,
            pontoId: p.id,
            pedagogicalExecutionId: p.pedagogicalExecutionId,
            funcaoId: p.funcaoId,
            funcaoTitle: p.funcaoTitle,
            date: p.date,
            type: 'esquecimento_fechamento',
            severity: 'alerta',
            minutesImpact: 0,
            description: `Registro aberto em ${p.date} às ${p.startTime} sem marcação de saída/encerramento. Aguardando correção formal sem saída inventada.`,
            status: 'Aberta',
            isAbonada: false,
            createdAt: nowIso,
            createdBy: 'Sistema (Auditoria de Fechamento)',
          });
        }
        return { ...p, status: 'pendente_fechamento' };
      });
      setStored('pontos', state.pontos);
    }

    if (pendingExecutionIds.length > 0) {
      state.pedagogicalExecutions = (state.pedagogicalExecutions || []).map((ex) =>
        pendingExecutionIds.includes(ex.id)
          ? { ...ex, status: 'pendente_fechamento', updatedAt: nowIso }
          : ex
      );
      setStored('pedagogicalExecutions', state.pedagogicalExecutions);
    }

    if (newlyCreatedOccs.length > 0) {
      state.pontoOccurrences = [...newlyCreatedOccs, ...(state.pontoOccurrences || [])];
      setStored('pontoOccurrences', state.pontoOccurrences);
    }

    if (pendingPontoIds.length > 0 || pendingExecutionIds.length > 0) {
      notify();
    }
    return { markedPontoIds: pendingPontoIds, markedExecutionIds: pendingExecutionIds };
  },

  createTeacherSubstitution(
    sub: Omit<TeacherSubstitution, 'id' | 'createdAt'>
  ): TeacherSubstitution {
    const newSub: TeacherSubstitution = {
      ...sub,
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    state.teacherSubstitutions = [newSub, ...(state.teacherSubstitutions || [])];
    setStored('teacherSubstitutions', state.teacherSubstitutions);
    this.appendPontoAudit({
      actorId: state.currentUser?.id || sub.createdBy,
      actorName: sub.createdBy,
      actorRole: state.currentUser?.role || 'diretor',
      action: 'substituicao_criada',
      entityType: 'substituicao',
      entityId: newSub.id,
      colaboradorId: sub.substituteColaboradorId,
      colaboradorNome: sub.substituteTeacherName,
      summary: `Substituição (${sub.scope}) registrada para turma ${sub.className}: ${sub.originalTeacherName} -> ${sub.substituteTeacherName} (${sub.startDate} a ${sub.endDate}).`,
      afterData: newSub,
    });
    notify();
    return newSub;
  },

  reviewTeacherSubstitution(
    subId: string,
    decision: 'Aprovada' | 'Recusada' | 'Cancelada',
    reviewerName: string,
    notes?: string
  ): TeacherSubstitution | undefined {
    const nowIso = new Date().toISOString();
    let updated: TeacherSubstitution | undefined;
    state.teacherSubstitutions = (state.teacherSubstitutions || []).map((s) => {
      if (s.id !== subId) return s;
      updated = {
        ...s,
        status: decision,
        approvedBy: reviewerName,
        approvedAt: nowIso,
        notes: notes !== undefined ? notes : s.notes,
      };
      return updated;
    });
    if (updated) {
      setStored('teacherSubstitutions', state.teacherSubstitutions);
      this.appendPontoAudit({
        actorId: state.currentUser?.id || reviewerName,
        actorName: reviewerName,
        actorRole: state.currentUser?.role || 'diretor',
        action: 'substituicao_aprovada',
        entityType: 'substituicao',
        entityId: subId,
        colaboradorId: updated.substituteColaboradorId,
        colaboradorNome: updated.substituteTeacherName,
        summary: `Substituição da turma ${updated.className} marcada como ${decision} por ${reviewerName}.`,
      });
      notify();
    }
    return updated;
  },

  addPontoOccurrence(
    occ: Omit<PontoOccurrenceRecord, 'id' | 'createdAt'>
  ): PontoOccurrenceRecord {
    const newOcc: PontoOccurrenceRecord = {
      ...occ,
      id: `occ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    state.pontoOccurrences = [newOcc, ...(state.pontoOccurrences || [])];
    setStored('pontoOccurrences', state.pontoOccurrences);
    this.appendPontoAudit({
      actorId: state.currentUser?.id || occ.createdBy,
      actorName: occ.createdBy,
      actorRole: state.currentUser?.role || 'sistema',
      action: 'ocorrencia_gerada',
      entityType: 'ocorrencia',
      entityId: newOcc.id,
      colaboradorId: occ.colaboradorId,
      colaboradorNome: occ.colaboradorNome,
      summary: `Ocorrência (${occ.type}) registrada em ${occ.date}: ${occ.description}`,
    });
    notify();
    return newOcc;
  },

  justifyPontoOccurrence(
    occId: string,
    justification: string,
    attachmentName?: string,
    attachmentUrl?: string
  ): PontoOccurrenceRecord | undefined {
    let updated: PontoOccurrenceRecord | undefined;
    state.pontoOccurrences = (state.pontoOccurrences || []).map((o) => {
      if (o.id !== occId) return o;
      updated = {
        ...o,
        justification,
        attachmentName: attachmentName ?? o.attachmentName,
        attachmentUrl: attachmentUrl ?? o.attachmentUrl,
        status: 'Justificada',
      };
      return updated;
    });
    if (updated) {
      setStored('pontoOccurrences', state.pontoOccurrences);
      notify();
    }
    return updated;
  },

  reviewPontoOccurrence(
    occId: string,
    decision: 'Aprovada' | 'Recusada' | 'Resolvida',
    reviewerName: string,
    options?: { isAbonada?: boolean; reviewNotes?: string }
  ): PontoOccurrenceRecord | undefined {
    const nowIso = new Date().toISOString();
    let updated: PontoOccurrenceRecord | undefined;
    state.pontoOccurrences = (state.pontoOccurrences || []).map((o) => {
      if (o.id !== occId) return o;
      updated = {
        ...o,
        status: decision,
        isAbonada: options?.isAbonada ?? (decision === 'Aprovada' ? true : o.isAbonada),
        reviewedBy: reviewerName,
        reviewedAt: nowIso,
        reviewNotes: options?.reviewNotes,
      };
      return updated;
    });
    if (updated) {
      setStored('pontoOccurrences', state.pontoOccurrences);
      this.appendPontoAudit({
        actorId: state.currentUser?.id || reviewerName,
        actorName: reviewerName,
        actorRole: state.currentUser?.role || 'diretor',
        action: 'ocorrencia_revisada',
        entityType: 'ocorrencia',
        entityId: occId,
        colaboradorId: updated.colaboradorId,
        colaboradorNome: updated.colaboradorNome,
        summary: `Ocorrência ${updated.type} revisada como ${decision}${updated.isAbonada ? ' (Abonada)' : ''} por ${reviewerName}.`,
      });
      notify();
    }
    return updated;
  },

  closeMonthlyPontoForColaborador(
    referenceMonth: string,
    colaboradorId: string,
    closedBy: string,
    notes?: string
  ): MonthlyPontoClosing | undefined {
    const colab = (state.colaboradores || []).find((c) => c.id === colaboradorId);
    if (!colab) return undefined;
    const settings = getEffectivePontoSettings(state.schoolInfo);
    const computed = computeMonthlyApurationForColaborador({
      referenceMonth,
      colaborador: colab,
      pontos: state.pontos || [],
      executions: state.pedagogicalExecutions || [],
      occurrences: state.pontoOccurrences || [],
      workSchedules: state.workSchedules || [],
      events: state.events || [],
      settings,
    });
    const nowIso = new Date().toISOString();
    const closing: MonthlyPontoClosing = {
      ...computed,
      status: 'fechado',
      closedAt: nowIso,
      closedBy,
      notes,
      closingHash: generateReceiptCode(computed.id, referenceMonth, String(computed.workedMinutes)),
    };
    const existing = state.monthlyPontoClosings || [];
    const idx = existing.findIndex((c) => c.id === closing.id);
    if (idx >= 0) existing[idx] = closing;
    else existing.unshift(closing);
    state.monthlyPontoClosings = [...existing];
    setStored('monthlyPontoClosings', state.monthlyPontoClosings);

    this.appendPontoAudit({
      actorId: state.currentUser?.id || closedBy,
      actorName: closedBy,
      actorRole: state.currentUser?.role || 'diretor',
      action: 'fechamento_mensal',
      entityType: 'fechamento',
      entityId: closing.id,
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      summary: `Fechamento mensal ${referenceMonth} consolidado (${closing.regime}) por ${closedBy}. Hash: ${closing.closingHash}.`,
      afterData: closing,
    });
    notify();
    return closing;
  },

  // =========================================================================
  // MÓDULO GUIE TASKS — TAREFAS, SUBTAREFAS, TIMES, PROJETOS E CRONÔMETRO
  // =========================================================================
  addTask(
    data: Omit<GuieTask, 'id' | 'createdAt' | 'updatedAt' | 'history' | 'timeLogs' | 'activeTimers'> & {
      history?: GuieTask['history'];
    }
  ): GuieTask {
    const nowIso = new Date().toISOString();
    const actor = state.currentUser;
    const seq = (state.tasks || []).length + 101;
    const newTask: GuieTask = {
      ...data,
      id: `tsk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code: data.code || `TSK-${seq}`,
      departments: data.departments?.length ? data.departments : ['Geral'],
      primaryAssigneeIds: data.primaryAssigneeIds || [],
      primaryAssigneeNames: data.primaryAssigneeNames || [],
      participantIds: data.participantIds || [],
      participantNames: data.participantNames || [],
      tagIds: data.tagIds || [],
      dependencies: data.dependencies || [],
      subtasks: data.subtasks || [],
      comments: data.comments || [],
      attachments: data.attachments || [],
      timeLogs: [],
      activeTimers: {},
      history: data.history || [
        {
          id: `hst-${Date.now()}`,
          at: nowIso,
          actorId: actor?.id || 'system',
          actorName: actor?.name || 'Sistema',
          action: 'Tarefa criada',
          details: `Modo ${data.assignmentMode} · Setores: ${(data.departments || []).join(', ')}`,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    state.tasks = [newTask, ...(state.tasks || [])];
    setStored('tasks', state.tasks);

    if (newTask.primaryAssigneeNames.length > 0) {
      this.addNotification({
        title: `Nova tarefa atribuída (${newTask.code})`,
        message: `"${newTask.title}" para ${newTask.primaryAssigneeNames.join(', ')} · Prazo ${newTask.dueDate || 'a definir'}.`,
        type: newTask.priority === 'urgente' ? 'warning' : 'info',
        link: '/tarefas',
      });
    }
    notify();
    return newTask;
  },

  updateTask(
    taskId: string,
    updates: Partial<GuieTask>,
    options?: { managerOverride?: boolean; historyNote?: string }
  ): { ok: boolean; task?: GuieTask; error?: string } {
    const existing = (state.tasks || []).find((t) => t.id === taskId);
    if (!existing) return { ok: false, error: 'Tarefa não encontrada.' };

    // Integrity check: main task cannot be completed if required subtasks are pending unless authorized override
    if (updates.status === 'concluida' && existing.status !== 'concluida') {
      const check = canCompleteMainTask(existing, state.currentUser?.role);
      if (!check.allowedWithoutOverride) {
        if (!options?.managerOverride || !check.canManagerOverride) {
          return {
            ok: false,
            error: `Existem ${check.pendingRequiredCount} subtarefa(s) obrigatória(s) pendente(s). Conclua-as antes de finalizar a tarefa principal.`,
          };
        }
      }
    }

    const nowIso = new Date().toISOString();
    const actor = state.currentUser;
    const historyEntries = [...(existing.history || [])];

    if (updates.status && updates.status !== existing.status) {
      historyEntries.unshift({
        id: `hst-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        at: nowIso,
        actorId: actor?.id || 'system',
        actorName: actor?.name || 'Sistema',
        action: `Status alterado para "${updates.status}"`,
        details: options?.managerOverride
          ? 'Conclusão autorizada pelo gestor com pendências opcionais/override.'
          : options?.historyNote,
      });
    } else if (options?.historyNote) {
      historyEntries.unshift({
        id: `hst-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        at: nowIso,
        actorId: actor?.id || 'system',
        actorName: actor?.name || 'Sistema',
        action: 'Tarefa atualizada',
        details: options.historyNote,
      });
    }

    const merged: GuieTask = {
      ...existing,
      ...updates,
      completedAt:
        updates.status === 'concluida'
          ? updates.completedAt || existing.completedAt || nowIso
          : updates.status
          ? undefined
          : existing.completedAt,
      completedBy:
        updates.status === 'concluida'
          ? updates.completedBy || existing.completedBy || actor?.name || 'Sistema'
          : updates.status
          ? undefined
          : existing.completedBy,
      managerOverrideCompleted:
        updates.status === 'concluida' && options?.managerOverride
          ? true
          : existing.managerOverrideCompleted,
      history: historyEntries.slice(0, 60),
      updatedAt: nowIso,
    };

    state.tasks = (state.tasks || []).map((t) => (t.id === taskId ? merged : t));
    setStored('tasks', state.tasks);
    notify();
    return { ok: true, task: merged };
  },

  deleteTask(taskId: string) {
    state.tasks = (state.tasks || [])
      .filter((t) => t.id !== taskId)
      .map((t) => ({
        ...t,
        dependencies: (t.dependencies || []).filter((depId) => depId !== taskId),
      }));
    setStored('tasks', state.tasks);
    notify();
  },

  batchUpdateTasks(
    taskIds: string[],
    patch: {
      status?: GuieTask['status'];
      priority?: GuieTask['priority'];
      addDepartment?: string;
      addTagId?: string;
      assignUser?: { id: string; name: string };
    }
  ): { updated: number; skippedForSubtasks: number } {
    const targetSet = new Set(taskIds);
    const nowIso = new Date().toISOString();
    const actor = state.currentUser;
    let updated = 0;
    let skippedForSubtasks = 0;

    state.tasks = (state.tasks || []).map((t) => {
      if (!targetSet.has(t.id)) return t;
      let nextStatus = t.status;
      if (patch.status && patch.status !== t.status) {
        if (patch.status === 'concluida') {
          const check = canCompleteMainTask(t, actor?.role);
          if (!check.allowedWithoutOverride && !check.canManagerOverride) {
            skippedForSubtasks += 1;
          } else {
            nextStatus = 'concluida';
          }
        } else {
          nextStatus = patch.status;
        }
      }

      const nextDeps = patch.addDepartment
        ? Array.from(new Set([...(t.departments || []), patch.addDepartment]))
        : t.departments;
      const nextTags = patch.addTagId
        ? Array.from(new Set([...(t.tagIds || []), patch.addTagId]))
        : t.tagIds;
      const nextAssigneeIds = patch.assignUser
        ? Array.from(new Set([...(t.primaryAssigneeIds || []), patch.assignUser.id]))
        : t.primaryAssigneeIds;
      const nextAssigneeNames = patch.assignUser
        ? Array.from(new Set([...(t.primaryAssigneeNames || []), patch.assignUser.name]))
        : t.primaryAssigneeNames;

      updated += 1;
      return {
        ...t,
        status: nextStatus,
        priority: patch.priority || t.priority,
        departments: nextDeps,
        tagIds: nextTags,
        primaryAssigneeIds: nextAssigneeIds,
        primaryAssigneeNames: nextAssigneeNames,
        history: [
          {
            id: `hst-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            at: nowIso,
            actorId: actor?.id || 'system',
            actorName: actor?.name || 'Sistema',
            action: 'Edição em lote',
          },
          ...(t.history || []),
        ].slice(0, 60),
        updatedAt: nowIso,
      };
    });

    setStored('tasks', state.tasks);
    notify();
    return { updated, skippedForSubtasks };
  },

  addSubtask(
    taskId: string,
    subtaskData: Omit<
      GuieSubtask,
      'id' | 'createdAt' | 'timeLogs' | 'activeTimers' | 'comments' | 'attachments' | 'history'
    >,
    parentSubtaskId?: string
  ): { ok: boolean; subtask?: GuieSubtask; error?: string } {
    const task = (state.tasks || []).find((t) => t.id === taskId);
    if (!task) return { ok: false, error: 'Tarefa principal não encontrada.' };

    const nowIso = new Date().toISOString();
    const actor = state.currentUser;
    const newSub: GuieSubtask = {
      ...subtaskData,
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timeLogs: [],
      activeTimers: {},
      comments: [],
      attachments: [],
      history: [
        {
          id: `hst-${Date.now()}`,
          at: nowIso,
          actorId: actor?.id || 'system',
          actorName: actor?.name || 'Sistema',
          action: 'Subtarefa criada',
        },
      ],
      subtasks: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const res = addSubtaskInTree(
      task.subtasks || [],
      newSub,
      parentSubtaskId,
      task.maxSubtaskDepth || 3
    );
    if (!res.added) {
      return {
        ok: false,
        error: `Profundidade máxima de subtarefas (${task.maxSubtaskDepth || 3} níveis) atingida.`,
      };
    }

    const updatedTask: GuieTask = {
      ...task,
      subtasks: res.subtasks,
      history: [
        {
          id: `hst-${Date.now()}-p`,
          at: nowIso,
          actorId: actor?.id || 'system',
          actorName: actor?.name || 'Sistema',
          action: `Subtarefa adicionada: ${newSub.title}`,
        },
        ...(task.history || []),
      ].slice(0, 60),
      updatedAt: nowIso,
    };

    state.tasks = (state.tasks || []).map((t) => (t.id === taskId ? updatedTask : t));
    setStored('tasks', state.tasks);

    if (newSub.assigneeNames.length > 0) {
      this.addNotification({
        title: `Subtarefa delegada em ${task.code || task.title}`,
        message: `"${newSub.title}" atribuída a ${newSub.assigneeNames.join(', ')}.`,
        type: 'info',
        link: '/tarefas',
      });
    }
    notify();
    return { ok: true, subtask: newSub };
  },

  updateSubtask(taskId: string, subtaskId: string, updates: Partial<GuieSubtask>) {
    const nowIso = new Date().toISOString();
    const actor = state.currentUser;
    state.tasks = (state.tasks || []).map((task) => {
      if (task.id !== taskId) return task;
      const nextSubtasks = updateSubtaskInTree(task.subtasks || [], subtaskId, (sub) => {
        const nextCompleted =
          updates.completed !== undefined
            ? updates.completed
            : updates.status !== undefined
            ? updates.status === 'concluida'
            : sub.completed;
        const nextStatus =
          updates.status !== undefined
            ? updates.status
            : updates.completed !== undefined
            ? updates.completed
              ? 'concluida'
              : sub.status === 'concluida'
              ? 'a_fazer'
              : sub.status
            : sub.status;

        return {
          ...sub,
          ...updates,
          completed: nextCompleted,
          status: nextStatus,
          completedAt: nextCompleted ? sub.completedAt || nowIso : undefined,
          completedBy: nextCompleted ? sub.completedBy || actor?.name || 'Sistema' : undefined,
          history: [
            {
              id: `hst-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              at: nowIso,
              actorId: actor?.id || 'system',
              actorName: actor?.name || 'Sistema',
              action:
                updates.completed !== undefined
                  ? updates.completed
                    ? 'Subtarefa concluída'
                    : 'Subtarefa reaberta'
                  : 'Subtarefa atualizada',
            },
            ...(sub.history || []),
          ].slice(0, 40),
          updatedAt: nowIso,
        };
      });

      // Completing a subtask NEVER auto-completes the parent task
      return {
        ...task,
        subtasks: nextSubtasks,
        updatedAt: nowIso,
      };
    });
    setStored('tasks', state.tasks);
    notify();
  },

  deleteSubtask(taskId: string, subtaskId: string) {
    const nowIso = new Date().toISOString();
    state.tasks = (state.tasks || []).map((t) =>
      t.id === taskId
        ? { ...t, subtasks: deleteSubtaskInTree(t.subtasks || [], subtaskId), updatedAt: nowIso }
        : t
    );
    setStored('tasks', state.tasks);
    notify();
  },

  toggleTaskTimer(
    taskId: string,
    userId: string,
    userName: string,
    subtaskId?: string
  ): { running: boolean; durationAddedSeconds: number } {
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    let running = false;
    let durationAddedSeconds = 0;

    state.tasks = (state.tasks || []).map((task) => {
      if (task.id !== taskId) return task;

      if (!subtaskId) {
        const currentTimers = { ...(task.activeTimers || {}) };
        const existing = currentTimers[userId];
        if (existing) {
          const secs = Math.max(1, Math.floor((nowMs - new Date(existing.startedAt).getTime()) / 1000));
          delete currentTimers[userId];
          durationAddedSeconds = secs;
          running = false;
          return {
            ...task,
            activeTimers: currentTimers,
            timeLogs: [
              ...(task.timeLogs || []),
              {
                id: `tl-${nowMs}-${Math.random().toString(36).slice(2, 5)}`,
                userId,
                userName,
                startedAt: existing.startedAt,
                endedAt: nowIso,
                durationSeconds: secs,
              },
            ],
            updatedAt: nowIso,
          };
        } else {
          currentTimers[userId] = { userId, userName, startedAt: nowIso };
          running = true;
          return {
            ...task,
            status: task.status === 'a_fazer' ? 'em_andamento' : task.status,
            activeTimers: currentTimers,
            updatedAt: nowIso,
          };
        }
      } else {
        const nextSubtasks = updateSubtaskInTree(task.subtasks || [], subtaskId, (sub) => {
          const currentTimers = { ...(sub.activeTimers || {}) };
          const existing = currentTimers[userId];
          if (existing) {
            const secs = Math.max(
              1,
              Math.floor((nowMs - new Date(existing.startedAt).getTime()) / 1000)
            );
            delete currentTimers[userId];
            durationAddedSeconds = secs;
            running = false;
            return {
              ...sub,
              activeTimers: currentTimers,
              timeLogs: [
                ...(sub.timeLogs || []),
                {
                  id: `tl-${nowMs}-${Math.random().toString(36).slice(2, 5)}`,
                  userId,
                  userName,
                  startedAt: existing.startedAt,
                  endedAt: nowIso,
                  durationSeconds: secs,
                },
              ],
              updatedAt: nowIso,
            };
          } else {
            currentTimers[userId] = { userId, userName, startedAt: nowIso };
            running = true;
            return {
              ...sub,
              status: sub.status === 'a_fazer' ? 'em_andamento' : sub.status,
              activeTimers: currentTimers,
              updatedAt: nowIso,
            };
          }
        });
        return {
          ...task,
          subtasks: nextSubtasks,
          updatedAt: nowIso,
        };
      }
    });

    setStored('tasks', state.tasks);
    notify();
    return { running, durationAddedSeconds };
  },

  addTaskComment(
    taskId: string,
    text: string,
    subtaskId?: string,
    meta?: { mentions?: string[]; mentionedTaskIds?: string[] }
  ): GuieTaskComment | undefined {
    const clean = text.trim();
    if (!clean) return undefined;
    const nowIso = new Date().toISOString();
    const actor = state.currentUser;
    const uniqueMentions = Array.from(new Set((meta?.mentions || []).filter(Boolean)));
    const uniqueTaskRefs = Array.from(new Set((meta?.mentionedTaskIds || []).filter(Boolean)));
    const comment: GuieTaskComment = {
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      authorId: actor?.id || 'system',
      authorName: actor?.name || 'Usuário',
      authorRole: actor?.role,
      text: clean,
      mentions: uniqueMentions.length > 0 ? uniqueMentions : undefined,
      mentionedTaskIds: uniqueTaskRefs.length > 0 ? uniqueTaskRefs : undefined,
      createdAt: nowIso,
    };

    let targetTitle = '';
    let targetCode = '';
    state.tasks = (state.tasks || []).map((task) => {
      if (task.id !== taskId) return task;
      targetTitle = task.title;
      targetCode = task.code || '';
      if (!subtaskId) {
        return {
          ...task,
          comments: [...(task.comments || []), comment],
          updatedAt: nowIso,
        };
      }
      return {
        ...task,
        subtasks: updateSubtaskInTree(task.subtasks || [], subtaskId, (sub) => ({
          ...sub,
          comments: [...(sub.comments || []), comment],
          updatedAt: nowIso,
        })),
        updatedAt: nowIso,
      };
    });

    const mentionedNames = uniqueMentions
      .map((id) => (state.colaboradores || []).find((c) => c.id === id)?.name)
      .filter(Boolean) as string[];

    setStored('tasks', state.tasks);
    if (mentionedNames.length > 0) {
      this.addNotification({
        title: `Menção no chat da tarefa ${targetCode ? `#${targetCode}` : ''}`.trim(),
        message: `${comment.authorName} marcou ${mentionedNames.join(', ')} em "${targetTitle || 'Tarefa'}": ${clean.slice(0, 90)}`,
        type: 'warning',
        link: '/tarefas',
      });
    } else {
      this.addNotification({
        title: `Nova mensagem no chat da tarefa ${targetCode ? `#${targetCode}` : ''}`.trim(),
        message: `${comment.authorName} escreveu em "${targetTitle || 'Tarefa'}": ${clean.slice(0, 90)}`,
        type: 'info',
        link: '/tarefas',
      });
    }
    notify();
    return comment;
  },

  addTaskAttachment(
    taskId: string,
    attachment: Omit<GuieTaskAttachment, 'id' | 'addedAt'>,
    subtaskId?: string
  ) {
    const nowIso = new Date().toISOString();
    const entry: GuieTaskAttachment = {
      ...attachment,
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      addedAt: nowIso,
    };

    state.tasks = (state.tasks || []).map((task) => {
      if (task.id !== taskId) return task;
      if (!subtaskId) {
        return { ...task, attachments: [...(task.attachments || []), entry], updatedAt: nowIso };
      }
      return {
        ...task,
        subtasks: updateSubtaskInTree(task.subtasks || [], subtaskId, (sub) => ({
          ...sub,
          attachments: [...(sub.attachments || []), entry],
          updatedAt: nowIso,
        })),
        updatedAt: nowIso,
      };
    });
    setStored('tasks', state.tasks);
    notify();
  },

  addTaskTag(tag: Omit<GuieTaskTag, 'id' | 'createdAt'>): GuieTaskTag {
    const created: GuieTaskTag = {
      ...tag,
      id: `tag-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: new Date().toISOString(),
    };
    state.taskTags = [...(state.taskTags || []), created];
    setStored('taskTags', state.taskTags);
    notify();
    return created;
  },

  deleteTaskTag(tagId: string) {
    state.taskTags = (state.taskTags || []).filter((t) => t.id !== tagId);
    state.tasks = (state.tasks || []).map((t) => ({
      ...t,
      tagIds: (t.tagIds || []).filter((id) => id !== tagId),
    }));
    setStored('taskTags', state.taskTags);
    setStored('tasks', state.tasks);
    notify();
  },

  addTaskProject(proj: Omit<GuieTaskProject, 'id' | 'createdAt'>): GuieTaskProject {
    const created: GuieTaskProject = {
      ...proj,
      id: `prj-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: new Date().toISOString(),
    };
    state.taskProjects = [created, ...(state.taskProjects || [])];
    setStored('taskProjects', state.taskProjects);
    notify();
    return created;
  },

  updateTaskProject(projectId: string, updates: Partial<GuieTaskProject>) {
    state.taskProjects = (state.taskProjects || []).map((p) =>
      p.id === projectId ? { ...p, ...updates } : p
    );
    setStored('taskProjects', state.taskProjects);
    notify();
  },

  deleteTaskProject(projectId: string) {
    state.taskProjects = (state.taskProjects || []).filter((p) => p.id !== projectId);
    state.tasks = (state.tasks || []).map((t) =>
      t.projectId === projectId ? { ...t, projectId: undefined, projectName: undefined } : t
    );
    setStored('taskProjects', state.taskProjects);
    setStored('tasks', state.tasks);
    notify();
  },

  addTaskSavedView(view: Omit<GuieTaskSavedView, 'id' | 'createdAt'>): GuieTaskSavedView {
    const created: GuieTaskSavedView = {
      ...view,
      id: `view-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: new Date().toISOString(),
    };
    state.taskSavedViews = [...(state.taskSavedViews || []), created];
    setStored('taskSavedViews', state.taskSavedViews);
    notify();
    return created;
  },

  deleteTaskSavedView(viewId: string) {
    state.taskSavedViews = (state.taskSavedViews || []).filter((v) => v.id !== viewId);
    setStored('taskSavedViews', state.taskSavedViews);
    notify();
  },

  addTaskDepartment(name: string) {
    const clean = name.trim();
    if (!clean) return;
    const set = new Set([...(state.taskDepartments || []), clean]);
    state.taskDepartments = Array.from(set);
    setStored('taskDepartments', state.taskDepartments);
    notify();
  },

  deleteTaskDepartment(name: string) {
    state.taskDepartments = (state.taskDepartments || []).filter((d) => d !== name);
    setStored('taskDepartments', state.taskDepartments);
    notify();
  },

  saveTaskFunnelColumns(funnelKey: string, columns: GuieTaskFunnelColumn[]) {
    if (!funnelKey || columns.length === 0) return;
    state.taskFunnelColumns = {
      ...(state.taskFunnelColumns || {}),
      [funnelKey]: columns.map((c) => ({ ...c })),
    };
    setStored('taskFunnelColumns', state.taskFunnelColumns);
    notify();
  },

  resetTaskFunnelColumns(funnelKey: string) {
    if (!funnelKey || !state.taskFunnelColumns?.[funnelKey]) return;
    const next = { ...(state.taskFunnelColumns || {}) };
    delete next[funnelKey];
    state.taskFunnelColumns = next;
    setStored('taskFunnelColumns', state.taskFunnelColumns);
    notify();
  },

  deleteTaskFunnelColumnAndMigrate(
    funnelKey: string,
    removeKey: string,
    moveToKey: string,
    nextColumns: GuieTaskFunnelColumn[]
  ) {
    if (!funnelKey || nextColumns.length === 0) return;
    const nowIso = new Date().toISOString();
    state.tasks = (state.tasks || []).map((task) => {
      if (task.status !== removeKey) return task;
      const inFunnel =
        funnelKey === '__all__' ||
        (task.departments || []).some(
          (d) => normalizeTaskDepartment(d).toLowerCase() === funnelKey.toLowerCase()
        ) ||
        (task.departments || []).length === 0;
      if (!inFunnel) return task;
      return {
        ...task,
        status: moveToKey,
        updatedAt: nowIso,
      };
    });
    setStored('tasks', state.tasks);
    state.taskFunnelColumns = {
      ...(state.taskFunnelColumns || {}),
      [funnelKey]: nextColumns.map((c) => ({ ...c })),
    };
    setStored('taskFunnelColumns', state.taskFunnelColumns);
    notify();
  },

  addSurvey(
    data: Omit<SurveyDefinition, 'id' | 'createdAt' | 'updatedAt'>
  ): SurveyDefinition {
    const nowIso = new Date().toISOString();
    const created: SurveyDefinition = {
      ...data,
      id: `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: nowIso,
      updatedAt: nowIso,
      publishedAt: data.status === 'ativa' ? nowIso : undefined,
    };
    state.surveys = [created, ...(state.surveys || [])];
    setStored('surveys', state.surveys);
    notify();
    return created;
  },

  updateSurvey(id: string, updates: Partial<SurveyDefinition>): SurveyDefinition | undefined {
    const nowIso = new Date().toISOString();
    let updated: SurveyDefinition | undefined;
    state.surveys = (state.surveys || []).map((s) => {
      if (s.id !== id) return s;
      updated = {
        ...s,
        ...updates,
        updatedAt: nowIso,
        publishedAt:
          updates.status === 'ativa' && !s.publishedAt ? nowIso : s.publishedAt,
        closedAt:
          updates.status === 'encerrada' ? nowIso : s.closedAt,
      };
      return updated;
    });
    setStored('surveys', state.surveys);
    notify();
    return updated;
  },

  deleteSurvey(id: string) {
    state.surveys = (state.surveys || []).filter((s) => s.id !== id);
    state.surveyParticipations = (state.surveyParticipations || []).filter(
      (p) => p.surveyId !== id
    );
    state.surveyResponses = (state.surveyResponses || []).filter((r) => r.surveyId !== id);
    setStored('surveys', state.surveys);
    setStored('surveyParticipations', state.surveyParticipations);
    setStored('surveyResponses', state.surveyResponses);
    notify();
  },

  submitLocalSurveyResponse(payload: {
    surveyId: string;
    respondentType: SurveyParticipantType;
    respondentName?: string;
    respondentPhone?: string;
    respondentEmail?: string;
    courseOfInterest?: string;
    linkedEntityId?: string;
    isNewLead?: boolean;
    answers: Record<string, SurveyAnswerValue>;
    computedScorePercent?: number;
    npsScore?: number;
  }): { ok: boolean; error?: string; leadId?: string } {
    const survey = (state.surveys || []).find((s) => s.id === payload.surveyId);
    if (!survey) return { ok: false, error: 'Pesquisa não encontrada.' };
    if (survey.status === 'encerrada') {
      return { ok: false, error: 'Esta pesquisa já foi encerrada.' };
    }

    const nowIso = new Date().toISOString();
    const cleanName = (payload.respondentName || '').trim();
    const cleanPhone = (payload.respondentPhone || '').trim();
    const cleanDigits = cleanPhone.replace(/\D/g, '');
    const isAnonymous =
      survey.privacyMode === 'anonima_com_controle' ||
      (!cleanName && survey.privacyMode === 'geral_aberto');

    if (survey.privacyMode === 'anonima_com_controle' && (cleanName || cleanDigits)) {
      const duplicate = (state.surveyParticipations || []).some((p) => {
        if (p.surveyId !== survey.id) return false;
        const pDigits = (p.participantPhone || '').replace(/\D/g, '');
        if (cleanDigits && pDigits && pDigits === cleanDigits) return true;
        if (cleanName && p.participantName.trim().toLowerCase() === cleanName.toLowerCase()) {
          return true;
        }
        return false;
      });
      if (duplicate) {
        return {
          ok: false,
          error: 'Sua participação nesta pesquisa já foi registrada anteriormente.',
        };
      }
    }

    let createdLeadId: string | undefined;
    const computedLeadTemp = computeLeadTemperatureFromScore(payload.computedScorePercent);
    if (
      payload.isNewLead &&
      cleanName &&
      cleanPhone &&
      (survey.allowNewLeads || survey.privacyMode === 'geral_aberto')
    ) {
      const lead = this.addLead({
        name: cleanName,
        phone: cleanPhone,
        email: (payload.respondentEmail || '').trim(),
        courseOfInterest: (payload.courseOfInterest || '').trim() || 'Interesse Geral',
        preferredShift: 'Tarde',
        stage: 'novo',
        source: `Pesquisa: ${survey.title}`.slice(0, 80),
        estimatedValue: 0,
        assignedTo: 'Equipe Comercial',
        notes: `Lead captado automaticamente ao responder à pesquisa "${survey.title}".${
          typeof payload.computedScorePercent === 'number'
            ? ` Score de qualificação: ${payload.computedScorePercent.toFixed(0)}% (${computedLeadTemp}).`
            : ''
        }`,
        noFunil: true,
        statusLead: 'ativo',
        classificacao: computedLeadTemp,
      });
      createdLeadId = lead.id;
    }

    // Match internal student automatically when audience is alunos or evaluation is internal
    let resolvedLinkedEntityId = payload.linkedEntityId;
    if (
      !resolvedLinkedEntityId &&
      (survey.audience === 'alunos' || survey.scope === 'interna' || survey.kind === 'avaliacao') &&
      (cleanName || cleanPhone || payload.respondentEmail)
    ) {
      const matchedStudent = (state.students || []).find((st) =>
        doesParticipationMatchStudent(
          {
            participantName: cleanName,
            participantPhone: cleanPhone,
            participantEmail: payload.respondentEmail,
          },
          st
        )
      );
      if (matchedStudent) resolvedLinkedEntityId = matchedStudent.id;
    }

    const evalYear = survey.evaluationYear || new Date(nowIso).getFullYear();
    const rewardDelivered = Boolean(survey.reward?.enabled);

    let participationId: string | undefined;
    if (cleanName || cleanPhone || resolvedLinkedEntityId) {
      participationId = `spart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const entry: SurveyParticipation = {
        id: participationId,
        surveyId: survey.id,
        participantType: payload.isNewLead ? 'novo_lead' : payload.respondentType,
        participantName: cleanName || 'Participante',
        participantPhone: cleanPhone || undefined,
        participantEmail: (payload.respondentEmail || '').trim() || undefined,
        linkedEntityId: resolvedLinkedEntityId,
        leadId: createdLeadId,
        evaluationYear: evalYear,
        rewardDelivered,
        respondedAt: nowIso,
      };
      state.surveyParticipations = [entry, ...(state.surveyParticipations || [])];
      setStored('surveyParticipations', state.surveyParticipations);
    }

    const roundedDate = new Date(nowIso);
    roundedDate.setMinutes(0, 0, 0);

    const response: SurveyResponse = isAnonymous
      ? {
          id: `sresp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          surveyId: survey.id,
          anonymous: true,
          respondentType: 'anonimo',
          evaluationYear: evalYear,
          rewardDelivered,
          answers: payload.answers,
          computedScorePercent: payload.computedScorePercent,
          npsScore: payload.npsScore,
          submittedAt: roundedDate.toISOString(),
        }
      : {
          id: `sresp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          surveyId: survey.id,
          anonymous: false,
          participationId,
          respondentType: payload.isNewLead ? 'novo_lead' : payload.respondentType,
          respondentName: cleanName || undefined,
          respondentPhone: cleanPhone || undefined,
          respondentEmail: (payload.respondentEmail || '').trim() || undefined,
          linkedEntityId: resolvedLinkedEntityId,
          leadId: createdLeadId,
          evaluationYear: evalYear,
          leadTemperature: payload.isNewLead ? computedLeadTemp : undefined,
          rewardDelivered,
          answers: payload.answers,
          computedScorePercent: payload.computedScorePercent,
          npsScore: payload.npsScore,
          submittedAt: nowIso,
        };

    state.surveyResponses = [response, ...(state.surveyResponses || [])];
    setStored('surveyResponses', state.surveyResponses);
    this.addNotification({
      title: payload.isNewLead ? 'Novo Lead via Pesquisa' : 'Nova Resposta de Pesquisa',
      message: isAnonymous
        ? `Nova resposta anônima em "${survey.title}".`
        : `${cleanName || 'Visitante'} respondeu à pesquisa "${survey.title}".`,
      type: payload.isNewLead ? 'warning' : 'info',
      link: payload.isNewLead ? '/comercial' : '/marketing',
    });
    notify();
    return { ok: true, leadId: createdLeadId };
  },

  // =========================================================================
  // MÓDULO GUIE RH — GESTÃO DE PESSOAS, DESEMPENHO, PDI, CARREIRA & RECRUTAMENTO
  // =========================================================================
  updateRhSettings(updates: Partial<RhSettings>) {
    const next: RhSettings = {
      ...(state.rhSettings || DEFAULT_RH_SETTINGS),
      ...updates,
      defaultWeights: {
        ...DEFAULT_RH_SETTINGS.defaultWeights,
        ...(state.rhSettings?.defaultWeights || {}),
        ...(updates.defaultWeights || {}),
      },
      taskPriorityPoints: {
        ...DEFAULT_RH_SETTINGS.taskPriorityPoints,
        ...(state.rhSettings?.taskPriorityPoints || {}),
        ...(updates.taskPriorityPoints || {}),
      },
      updatedAt: new Date().toISOString(),
      updatedBy: state.currentUser?.name || 'Gestor',
    };
    state.rhSettings = next;
    setStored('rhSettings', next);
    notify();
    return next;
  },

  upsertRhProfile(
    colaboradorId: string,
    updates: Partial<Omit<RhColaboradorProfile, 'id' | 'colaboradorId' | 'updatedAt'>>
  ) {
    const nowIso = new Date().toISOString();
    const list = state.rhProfiles || [];
    const existing = list.find((p) => p.colaboradorId === colaboradorId);
    let saved: RhColaboradorProfile;
    if (existing) {
      saved = {
        ...existing,
        ...updates,
        updatedAt: nowIso,
        updatedBy: state.currentUser?.name || 'Gestor',
      };
      state.rhProfiles = list.map((p) => (p.colaboradorId === colaboradorId ? saved : p));
    } else {
      saved = {
        id: `rhprof-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        colaboradorId,
        ...updates,
        updatedAt: nowIso,
        updatedBy: state.currentUser?.name || 'Gestor',
      };
      state.rhProfiles = [saved, ...list];
    }
    setStored('rhProfiles', state.rhProfiles);
    notify();
    return saved;
  },

  addRhProactivityBonus(data: Omit<RhProactivityBonus, 'id' | 'createdAt'>) {
    const item: RhProactivityBonus = {
      ...data,
      id: `rhpro-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    state.rhProactivityBonuses = [item, ...(state.rhProactivityBonuses || [])];
    setStored('rhProactivityBonuses', state.rhProactivityBonuses);
    notify();
    return item;
  },

  reviewRhProactivityBonus(id: string, status: 'aprovado' | 'recusado', reviewNotes?: string) {
    state.rhProactivityBonuses = (state.rhProactivityBonuses || []).map((b) =>
      b.id === id
        ? {
            ...b,
            status,
            reviewedBy: state.currentUser?.name || 'Gestor',
            reviewedAt: new Date().toISOString(),
            reviewNotes: reviewNotes || b.reviewNotes,
          }
        : b
    );
    setStored('rhProactivityBonuses', state.rhProactivityBonuses);
    notify();
  },

  addRhScoreOverride(data: Omit<RhScoreOverride, 'id' | 'createdAt' | 'actorId' | 'actorName'>) {
    const item: RhScoreOverride = {
      ...data,
      id: `rhovr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: state.currentUser?.id || 'system',
      actorName: state.currentUser?.name || 'Gestor',
      createdAt: new Date().toISOString(),
    };
    state.rhScoreOverrides = [item, ...(state.rhScoreOverrides || [])];
    setStored('rhScoreOverrides', state.rhScoreOverrides);
    notify();
    return item;
  },

  saveRhCompetency(item: Omit<RhCompetencyItem, 'id'> & { id?: string }) {
    const list = state.rhCompetencies || [];
    if (item.id && list.some((c) => c.id === item.id)) {
      state.rhCompetencies = list.map((c) => (c.id === item.id ? { ...c, ...item } : c));
    } else {
      const created: RhCompetencyItem = {
        ...item,
        id: item.id || `comp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      state.rhCompetencies = [...list, created];
    }
    setStored('rhCompetencies', state.rhCompetencies);
    notify();
  },

  deleteRhCompetency(id: string) {
    trackDeletedId('rhCompetencies', id);
    state.rhCompetencies = (state.rhCompetencies || []).filter((c) => c.id !== id);
    setStored('rhCompetencies', state.rhCompetencies);
    notify();
  },

  addRhEvaluationCycle(data: Omit<RhEvaluationCycle, 'id' | 'createdAt'>) {
    const item: RhEvaluationCycle = {
      ...data,
      id: `rhcyc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    state.rhEvaluationCycles = [item, ...(state.rhEvaluationCycles || [])];
    setStored('rhEvaluationCycles', state.rhEvaluationCycles);
    notify();
    return item;
  },

  updateRhEvaluationCycle(id: string, updates: Partial<RhEvaluationCycle>) {
    state.rhEvaluationCycles = (state.rhEvaluationCycles || []).map((c) =>
      c.id === id ? { ...c, ...updates } : c
    );
    setStored('rhEvaluationCycles', state.rhEvaluationCycles);
    notify();
  },

  submitRhEvaluation(data: Omit<RhEvaluationRecord, 'id' | 'submittedAt'>) {
    const clean: RhEvaluationRecord = {
      ...data,
      // Protect evaluator identity when configured as anonymous
      evaluatorId: data.anonymous ? undefined : data.evaluatorId,
      evaluatorName: data.anonymous ? undefined : data.evaluatorName,
      id: `rheval-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      submittedAt: new Date().toISOString(),
    };
    state.rhEvaluations360 = [clean, ...(state.rhEvaluations360 || [])];
    setStored('rhEvaluations360', state.rhEvaluations360);
    notify();
    return clean;
  },

  addRhPdi(data: Omit<RhPdiItem, 'id' | 'createdAt' | 'updatedAt'>) {
    const nowIso = new Date().toISOString();
    const item: RhPdiItem = {
      ...data,
      id: `rhpdi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.rhPdis = [item, ...(state.rhPdis || [])];
    setStored('rhPdis', state.rhPdis);
    notify();
    return item;
  },

  updateRhPdi(id: string, updates: Partial<RhPdiItem>) {
    state.rhPdis = (state.rhPdis || []).map((p) =>
      p.id === id ? { ...p, ...updates, updatedAt: new Date().toISOString() } : p
    );
    setStored('rhPdis', state.rhPdis);
    notify();
  },

  deleteRhPdi(id: string) {
    trackDeletedId('rhPdis', id);
    state.rhPdis = (state.rhPdis || []).filter((p) => p.id !== id);
    setStored('rhPdis', state.rhPdis);
    notify();
  },

  upsertRhCargoDescriptor(data: Omit<RhCargoDescriptor, 'id' | 'updatedAt'> & { id?: string }) {
    const nowIso = new Date().toISOString();
    const list = state.rhCargoDescriptors || [];
    let saved: RhCargoDescriptor;
    if (data.id && list.some((d) => d.id === data.id)) {
      saved = { ...data, id: data.id, updatedAt: nowIso };
      state.rhCargoDescriptors = list.map((d) => (d.id === data.id ? saved : d));
    } else if (data.cargoId && list.some((d) => d.cargoId === data.cargoId)) {
      const existing = list.find((d) => d.cargoId === data.cargoId)!;
      saved = { ...existing, ...data, id: existing.id, updatedAt: nowIso };
      state.rhCargoDescriptors = list.map((d) => (d.id === existing.id ? saved : d));
    } else {
      saved = {
        ...data,
        id: data.id || `rhdesc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        updatedAt: nowIso,
      };
      state.rhCargoDescriptors = [saved, ...list];
    }
    setStored('rhCargoDescriptors', state.rhCargoDescriptors);
    notify();
    return saved;
  },

  addRhSalaryHistory(data: Omit<RhSalaryHistoryEntry, 'id' | 'createdAt'>) {
    const item: RhSalaryHistoryEntry = {
      ...data,
      id: `rhsal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    state.rhSalaryHistory = [item, ...(state.rhSalaryHistory || [])];
    setStored('rhSalaryHistory', state.rhSalaryHistory);
    notify();
    return item;
  },

  addRhVacation(data: Omit<RhVacationRecord, 'id' | 'createdAt'>) {
    const item: RhVacationRecord = {
      ...data,
      id: `rhvac-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    state.rhVacations = [item, ...(state.rhVacations || [])];
    setStored('rhVacations', state.rhVacations);
    notify();
    return item;
  },

  updateRhVacation(id: string, updates: Partial<RhVacationRecord>) {
    state.rhVacations = (state.rhVacations || []).map((v) =>
      v.id === id ? { ...v, ...updates } : v
    );
    setStored('rhVacations', state.rhVacations);
    notify();
  },

  deleteRhVacation(id: string) {
    trackDeletedId('rhVacations', id);
    state.rhVacations = (state.rhVacations || []).filter((v) => v.id !== id);
    setStored('rhVacations', state.rhVacations);
    notify();
  },

  addRhJob(data: Omit<RhJobOpening, 'id' | 'openedAt'>) {
    const item: RhJobOpening = {
      ...data,
      id: `rhjob-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      openedAt: new Date().toISOString(),
    };
    state.rhJobs = [item, ...(state.rhJobs || [])];
    setStored('rhJobs', state.rhJobs);
    notify();
    return item;
  },

  updateRhJob(id: string, updates: Partial<RhJobOpening>) {
    state.rhJobs = (state.rhJobs || []).map((j) => (j.id === id ? { ...j, ...updates } : j));
    setStored('rhJobs', state.rhJobs);
    notify();
  },

  addRhCandidate(data: Omit<RhCandidate, 'id' | 'createdAt' | 'updatedAt'>) {
    const nowIso = new Date().toISOString();
    const item: RhCandidate = {
      ...data,
      id: `rhcand-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.rhCandidates = [item, ...(state.rhCandidates || [])];
    setStored('rhCandidates', state.rhCandidates);
    notify();
    return item;
  },

  updateRhCandidate(id: string, updates: Partial<RhCandidate>) {
    state.rhCandidates = (state.rhCandidates || []).map((c) =>
      c.id === id ? { ...c, ...updates, updatedAt: new Date().toISOString() } : c
    );
    setStored('rhCandidates', state.rhCandidates);
    notify();
  },

  addRhAlertAction(data: Omit<RhAlertActionRecord, 'id' | 'createdAt'>) {
    const item: RhAlertActionRecord = {
      ...data,
      id: `rhact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    state.rhAlertActions = [item, ...(state.rhAlertActions || [])];
    setStored('rhAlertActions', state.rhAlertActions);
    notify();
    return item;
  },

  logRhAccess(
    action: RhAccessAuditEntry['action'],
    targetId?: string,
    targetName?: string,
    details?: string
  ) {
    const entry: RhAccessAuditEntry = {
      id: `rhaud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp: new Date().toISOString(),
      actorId: state.currentUser?.id || 'system',
      actorName: state.currentUser?.name || 'Usuário',
      actorRole: state.currentUser?.role || 'diretor',
      action,
      targetId,
      targetName,
      details,
    };
    // Cap at 300 recent audit entries to avoid bloating snapshots
    state.rhAccessAudit = [entry, ...(state.rhAccessAudit || [])].slice(0, 300);
    setStored('rhAccessAudit', state.rhAccessAudit);
  },

  // --- Pedagogical Compliance: PPI, Planos de Aula e Ações de Alertas ---
  savePedagogicalPpi(
    data: Omit<PedagogicalPpiDocument, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): PedagogicalPpiDocument {
    const now = new Date().toISOString();
    const list = state.pedagogicalPpis || [];
    const existingIdx = data.id ? list.findIndex((p) => p.id === data.id) : -1;
    let saved: PedagogicalPpiDocument;
    if (existingIdx >= 0) {
      saved = {
        ...list[existingIdx],
        ...data,
        id: list[existingIdx].id,
        createdAt: list[existingIdx].createdAt,
        updatedAt: now,
      };
      state.pedagogicalPpis = list.map((p, i) => (i === existingIdx ? saved : p));
    } else {
      saved = {
        ...data,
        id: data.id || `ppi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      state.pedagogicalPpis = [saved, ...list];
    }
    setStored('pedagogicalPpis', state.pedagogicalPpis);
    notify();
    return saved;
  },

  deletePedagogicalPpi(id: string) {
    state.pedagogicalPpis = (state.pedagogicalPpis || []).filter((p) => p.id !== id);
    trackDeletedId('pedagogicalPpis', id);
    setStored('pedagogicalPpis', state.pedagogicalPpis);
    notify();
  },

  reviewPedagogicalPpi(
    id: string,
    status: PedagogicalDocStatus,
    feedback?: string,
    reviewerName?: string
  ) {
    const now = new Date().toISOString();
    state.pedagogicalPpis = (state.pedagogicalPpis || []).map((p) =>
      p.id === id
        ? {
            ...p,
            status,
            coordinatorFeedback: feedback !== undefined ? feedback : p.coordinatorFeedback,
            reviewedBy: reviewerName || state.currentUser?.name || 'Coordenação',
            reviewedAt: now,
            updatedAt: now,
          }
        : p
    );
    setStored('pedagogicalPpis', state.pedagogicalPpis);
    notify();
  },

  savePedagogicalLessonPlan(
    data: Omit<PedagogicalLessonPlan, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): PedagogicalLessonPlan {
    const now = new Date().toISOString();
    const list = state.pedagogicalLessonPlans || [];
    const existingIdx = data.id ? list.findIndex((p) => p.id === data.id) : -1;
    let saved: PedagogicalLessonPlan;
    if (existingIdx >= 0) {
      saved = {
        ...list[existingIdx],
        ...data,
        id: list[existingIdx].id,
        createdAt: list[existingIdx].createdAt,
        updatedAt: now,
      };
      state.pedagogicalLessonPlans = list.map((p, i) => (i === existingIdx ? saved : p));
    } else {
      saved = {
        ...data,
        id: data.id || `plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      state.pedagogicalLessonPlans = [saved, ...list];
    }
    setStored('pedagogicalLessonPlans', state.pedagogicalLessonPlans);
    notify();
    return saved;
  },

  deletePedagogicalLessonPlan(id: string) {
    state.pedagogicalLessonPlans = (state.pedagogicalLessonPlans || []).filter((p) => p.id !== id);
    trackDeletedId('pedagogicalLessonPlans', id);
    setStored('pedagogicalLessonPlans', state.pedagogicalLessonPlans);
    notify();
  },

  reviewPedagogicalLessonPlan(
    id: string,
    status: PedagogicalDocStatus,
    feedback?: string,
    reviewerName?: string
  ) {
    const now = new Date().toISOString();
    state.pedagogicalLessonPlans = (state.pedagogicalLessonPlans || []).map((p) =>
      p.id === id
        ? {
            ...p,
            status,
            coordinatorFeedback: feedback !== undefined ? feedback : p.coordinatorFeedback,
            reviewedBy: reviewerName || state.currentUser?.name || 'Coordenação',
            reviewedAt: now,
            updatedAt: now,
          }
        : p
    );
    setStored('pedagogicalLessonPlans', state.pedagogicalLessonPlans);
    notify();
  },

  addPedagogicalAlertAck(data: Omit<PedagogicalAlertAck, 'id' | 'createdAt'>): PedagogicalAlertAck {
    const item: PedagogicalAlertAck = {
      ...data,
      id: `pedack-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    state.pedagogicalAlertAcks = [item, ...(state.pedagogicalAlertAcks || [])].slice(0, 500);
    setStored('pedagogicalAlertAcks', state.pedagogicalAlertAcks);
    notify();
    return item;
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

      const [storedIdbMap, localFolderData, idbPendingMeta, idbLastUrl, idbLastReset] =
        await Promise.all([
          loadAllCollectionsFromIndexedDB(),
          readDatabaseSnapshotFromLocal(),
          loadPendingSyncMetaFromIndexedDB(),
          loadAppMetadataFromIndexedDB<string>(IDB_LAST_CONNECTED_DB_URL_KEY),
          loadAppMetadataFromIndexedDB<string>(IDB_LAST_RESET_AT_KEY),
        ]);

      if (!inMemoryLastConnectedDbUrl && typeof idbLastUrl === 'string' && idbLastUrl) {
        inMemoryLastConnectedDbUrl = normalizeGasUrl(idbLastUrl);
      }
      if (!inMemoryLastResetAt && typeof idbLastReset === 'string' && idbLastReset) {
        inMemoryLastResetAt = idbLastReset;
      }

      if (Array.isArray(idbPendingMeta?.dirtyCollections)) {
        idbPendingMeta.dirtyCollections.forEach((k) => dirtyCollections.add(k));
      }
      if (idbPendingMeta?.deletedIds) {
        restoreDeletedIdsMap(idbPendingMeta.deletedIds);
      }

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
        const classSync = reconcileStudentClassEnrollmentsInMemory(state.students, state.classes);
        if (classSync.changed) {
          state.students = classSync.students;
          state.classes = classSync.classes;
          if (classSync.studentsChanged) void saveCollectionToIndexedDB('students', state.students);
          if (classSync.classesChanged) void saveCollectionToIndexedDB('classes', state.classes);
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
      options?: Parameters<typeof SchoolStore.addStudent>[1]
    ) => SchoolStore.addStudent(s, options),
    createOfficialContractForStudent: (
      student: Student,
      opts?: Parameters<typeof SchoolStore.createOfficialContractForStudent>[1]
    ) => SchoolStore.createOfficialContractForStudent(student, opts),
    updateStudent: (id: string, s: Partial<Student>) => SchoolStore.updateStudent(id, s),
    transferStudentClass: (params: {
      studentId: string;
      toClassId: string;
      reason?: string;
      updateCourseFromClass?: boolean;
      updateOpenBillets?: boolean;
    }) => SchoolStore.transferStudentClass(params),
    suspendStudent: (params: { studentId: string; reason?: string }) =>
      SchoolStore.suspendStudent(params),
    reactivateStudent: (params: { studentId: string; reason?: string }) =>
      SchoolStore.reactivateStudent(params),
    cancelStudentEnrollment: (params: {
      studentId: string;
      reason: string;
      notes?: string;
      billetAction?: 'cancel_all_open' | 'cancel_future_only' | 'keep_all';
      cancelContracts?: boolean;
    }) => SchoolStore.cancelStudentEnrollment(params),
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
    writeOffBilletsBatch: (
      bIds: string[],
      method: 'Pix' | 'Boleto' | 'Cartão' | 'Débito' | 'Crédito' | 'Dinheiro',
      options?: { paidDateMode?: 'due_date' | 'today' | 'custom'; customDate?: string; contaId?: string }
    ) => SchoolStore.writeOffBilletsBatch(bIds, method, options),
    registerEnrollmentPayment: (
      studentId: string,
      method: 'Pix' | 'Débito' | 'Crédito' | 'Dinheiro' | 'Boleto',
      amount?: number,
      paidDate?: string,
      contaId?: string
    ) => SchoolStore.registerEnrollmentPayment(studentId, method, amount, paidDate, contaId),
    addCourse: (c: Omit<Course, 'id'>) => SchoolStore.addCourse(c),
    updateCourse: (id: string, c: Partial<Course>) => SchoolStore.updateCourse(id, c),
    addCourseModule: (courseIdOrName: string, moduleName: string) =>
      SchoolStore.addCourseModule(courseIdOrName, moduleName),
    deleteCourse: (id: string) => SchoolStore.deleteCourse(id),
    addCoursePackage: (pkg: Omit<CoursePackage, 'id' | 'createdAt' | 'updatedAt'>) =>
      SchoolStore.addCoursePackage(pkg),
    updateCoursePackage: (id: string, u: Partial<CoursePackage>) =>
      SchoolStore.updateCoursePackage(id, u),
    deleteCoursePackage: (id: string) => SchoolStore.deleteCoursePackage(id),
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
    saveGrade: (g: Omit<GradeRecord, 'id' | 'finalAverage' | 'status'> & { id?: string }) =>
      SchoolStore.saveGrade(g),
    deleteGrade: (id: string) => SchoolStore.deleteGrade(id),
    addLessonLog: (l: Omit<LessonLog, 'id'>) => SchoolStore.addLessonLog(l),
    updateLessonLog: (id: string, u: Partial<LessonLog>) => SchoolStore.updateLessonLog(id, u),
    deleteLessonLog: (id: string) => SchoolStore.deleteLessonLog(id),
    saveTeacherDiaryClosing: (doc: Omit<TeacherDiaryClosingDocument, 'id'> & { id?: string }) =>
      SchoolStore.saveTeacherDiaryClosing(doc),
    deleteTeacherDiaryClosing: (id: string) => SchoolStore.deleteTeacherDiaryClosing(id),
    addStudyMaterial: (m: Omit<StudyMaterial, 'id' | 'uploadDate'>) => SchoolStore.addStudyMaterial(m),
    deleteStudyMaterial: (id: string) => SchoolStore.deleteStudyMaterial(id),
    addAnnouncement: (a: Omit<SchoolAnnouncement, 'id' | 'date'>) => SchoolStore.addAnnouncement(a),
    updateAnnouncement: (id: string, patch: Partial<Omit<SchoolAnnouncement, 'id'>>) =>
      SchoolStore.updateAnnouncement(id, patch),
    deleteAnnouncement: (id: string) => SchoolStore.deleteAnnouncement(id),
    addNotification: (n: Omit<NotificationItem, 'id' | 'timestamp' | 'read'>) => SchoolStore.addNotification(n),
    markNotificationRead: (id: string) => SchoolStore.markNotificationRead(id),
    clearNotifications: () => SchoolStore.clearNotifications(),
    createDocumentRequest: (studentId: string, studentName: string, docType: string, pickupNotes?: string) =>
      SchoolStore.createDocumentRequest(studentId, studentName, docType, pickupNotes),
    updateDocumentRequestStatus: (id: string, status: DocumentRequest['status'], pickupNotes?: string) =>
      SchoolStore.updateDocumentRequestStatus(id, status, pickupNotes),
    sendAutomatedNotification: (
      channel: 'WhatsApp' | 'Email',
      recipientName: string,
      message: string,
      meta?: {
        status?: NotificationLog['status'];
        recipientContact?: string;
        errorMessage?: string;
        serverMessageId?: string;
      }
    ) => SchoolStore.sendAutomatedNotification(channel, recipientName, message, meta),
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
    replacePlanoContas: (items: PlanoContaItem[]) => SchoolStore.replacePlanoContas(items),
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
    updateContractDetails: (contractId: string, updates: Partial<Contract>) =>
      SchoolStore.updateContractDetails(contractId, updates),
    updateContractWitnesses: (
      contractId: string,
      selectedWitnessIds: string[],
      witnessSnapshots: Contract['witnessSnapshots']
    ) => SchoolStore.updateContractWitnesses(contractId, selectedWitnessIds, witnessSnapshots),
    updateContractFingerprintCard: (
      contractId: string,
      fingerprintCard: FingerprintBiometryCard | undefined
    ) => SchoolStore.updateContractFingerprintCard(contractId, fingerprintCard),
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
    cancelContract: (contractId: string, options?: { allowRescindSigned?: boolean; reason?: string }) =>
      SchoolStore.cancelContract(contractId, options),
    addContractAddendum: (
      contractId: string,
      input: Parameters<typeof SchoolStore.addContractAddendum>[1],
      options?: Parameters<typeof SchoolStore.addContractAddendum>[2]
    ) => SchoolStore.addContractAddendum(contractId, input, options),
    signContractAddendum: (
      contractId: string,
      addendumId: string,
      target: 'client' | 'school',
      signatureDataUrl: string,
      signerName: string
    ) => SchoolStore.signContractAddendum(contractId, addendumId, target, signatureDataUrl, signerName),
    cancelContractAddendum: (contractId: string, addendumId: string) =>
      SchoolStore.cancelContractAddendum(contractId, addendumId),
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
    editPontoFullAdmin: (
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
    ) => SchoolStore.editPontoFullAdmin(pontoId, updates),
    deletePonto: (pontoId: string) => SchoolStore.deletePonto(pontoId),
    updateColaboradorHourBank: (
      colaboradorId: string,
      hourBankMinutes: number,
      options?: { dailyWorkloadHours?: number; notes?: string; updatedBy?: string }
    ) => SchoolStore.updateColaboradorHourBank(colaboradorId, hourBankMinutes, options),
    addEmployeeDocument: (docData: Omit<EmployeeDocumentRecord, 'id'>) =>
      SchoolStore.addEmployeeDocument(docData),
    markEmployeeDocumentViewed: (docId: string) => SchoolStore.markEmployeeDocumentViewed(docId),
    signEmployeeDocument: (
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
    ) => SchoolStore.signEmployeeDocument(docId, payload),
    deleteEmployeeDocument: (docId: string) => SchoolStore.deleteEmployeeDocument(docId),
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
    // Controle de Jornada e Execução Profissional
    addWorkSchedule: (s: Omit<WorkSchedule, 'id' | 'version' | 'createdAt'>) => SchoolStore.addWorkSchedule(s),
    updateWorkSchedule: (id: string, u: Partial<WorkSchedule>) => SchoolStore.updateWorkSchedule(id, u),
    deleteWorkSchedule: (id: string) => SchoolStore.deleteWorkSchedule(id),
    authorizeDeviceForColaborador: (p: Parameters<typeof SchoolStore.authorizeDeviceForColaborador>[0]) =>
      SchoolStore.authorizeDeviceForColaborador(p),
    revokeAuthorizedDevice: (id: string, by: string, reason?: string) =>
      SchoolStore.revokeAuthorizedDevice(id, by, reason),
    submitDeviceChangeRequest: (req: Omit<DeviceChangeRequest, 'id' | 'status' | 'createdAt'>) =>
      SchoolStore.submitDeviceChangeRequest(req),
    reviewDeviceChangeRequest: (id: string, decision: 'Aprovado' | 'Recusado', reviewer: string, notes?: string) =>
      SchoolStore.reviewDeviceChangeRequest(id, decision, reviewer, notes),
    iniciarPontoGeral: (p: Parameters<typeof SchoolStore.iniciarPontoGeral>[0]) => SchoolStore.iniciarPontoGeral(p),
    trocarFuncaoPontoComCorrecao: (p: Parameters<typeof SchoolStore.trocarFuncaoPontoComCorrecao>[0]) =>
      SchoolStore.trocarFuncaoPontoComCorrecao(p),
    generateGeneralQrToken: (unitName?: string, opts?: { rotateVersion?: boolean; enabled?: boolean }) =>
      SchoolStore.generateGeneralQrToken(unitName, opts),
    generateRoomQrToken: (roomId: string, opts?: { rotateVersion?: boolean }) =>
      SchoolStore.generateRoomQrToken(roomId, opts),
    openPedagogicalClassWithQr: (p: Parameters<typeof SchoolStore.openPedagogicalClassWithQr>[0]) =>
      SchoolStore.openPedagogicalClassWithQr(p),
    openPedagogicalClassWithContingency: (
      p: Parameters<typeof SchoolStore.openPedagogicalClassWithContingency>[0]
    ) => SchoolStore.openPedagogicalClassWithContingency(p),
    markPontoOfflineSynced: (
      items: Parameters<typeof SchoolStore.markPontoOfflineSynced>[0]
    ) => SchoolStore.markPontoOfflineSynced(items),
    closePedagogicalClass: (p: Parameters<typeof SchoolStore.closePedagogicalClass>[0]) =>
      SchoolStore.closePedagogicalClass(p),
    markForgottenClosingsPending: (d?: string, t?: string) => SchoolStore.markForgottenClosingsPending(d, t),
    createTeacherSubstitution: (s: Omit<TeacherSubstitution, 'id' | 'createdAt'>) =>
      SchoolStore.createTeacherSubstitution(s),
    reviewTeacherSubstitution: (
      id: string,
      decision: 'Aprovada' | 'Recusada' | 'Cancelada',
      reviewer: string,
      notes?: string
    ) => SchoolStore.reviewTeacherSubstitution(id, decision, reviewer, notes),
    addPontoOccurrence: (o: Omit<PontoOccurrenceRecord, 'id' | 'createdAt'>) => SchoolStore.addPontoOccurrence(o),
    justifyPontoOccurrence: (id: string, j: string, name?: string, url?: string) =>
      SchoolStore.justifyPontoOccurrence(id, j, name, url),
    reviewPontoOccurrence: (
      id: string,
      decision: 'Aprovada' | 'Recusada' | 'Resolvida',
      reviewer: string,
      opts?: { isAbonada?: boolean; reviewNotes?: string }
    ) => SchoolStore.reviewPontoOccurrence(id, decision, reviewer, opts),
    closeMonthlyPontoForColaborador: (month: string, colabId: string, by: string, notes?: string) =>
      SchoolStore.closeMonthlyPontoForColaborador(month, colabId, by, notes),
    addTask: (data: Parameters<typeof SchoolStore.addTask>[0]) => SchoolStore.addTask(data),
    updateTask: (
      id: string,
      updates: Partial<GuieTask>,
      opts?: { managerOverride?: boolean; historyNote?: string }
    ) => SchoolStore.updateTask(id, updates, opts),
    deleteTask: (id: string) => SchoolStore.deleteTask(id),
    batchUpdateTasks: (
      ids: string[],
      patch: Parameters<typeof SchoolStore.batchUpdateTasks>[1]
    ) => SchoolStore.batchUpdateTasks(ids, patch),
    addSubtask: (
      taskId: string,
      sub: Parameters<typeof SchoolStore.addSubtask>[1],
      parentSubtaskId?: string
    ) => SchoolStore.addSubtask(taskId, sub, parentSubtaskId),
    updateSubtask: (taskId: string, subId: string, u: Partial<GuieSubtask>) =>
      SchoolStore.updateSubtask(taskId, subId, u),
    deleteSubtask: (taskId: string, subId: string) => SchoolStore.deleteSubtask(taskId, subId),
    toggleTaskTimer: (taskId: string, userId: string, userName: string, subId?: string) =>
      SchoolStore.toggleTaskTimer(taskId, userId, userName, subId),
    addTaskComment: (
      taskId: string,
      text: string,
      subId?: string,
      meta?: { mentions?: string[]; mentionedTaskIds?: string[] }
    ) => SchoolStore.addTaskComment(taskId, text, subId, meta),
    addTaskAttachment: (
      taskId: string,
      att: Parameters<typeof SchoolStore.addTaskAttachment>[1],
      subId?: string
    ) => SchoolStore.addTaskAttachment(taskId, att, subId),
    addTaskTag: (tag: Omit<GuieTaskTag, 'id' | 'createdAt'>) => SchoolStore.addTaskTag(tag),
    deleteTaskTag: (id: string) => SchoolStore.deleteTaskTag(id),
    addTaskProject: (p: Omit<GuieTaskProject, 'id' | 'createdAt'>) => SchoolStore.addTaskProject(p),
    updateTaskProject: (id: string, u: Partial<GuieTaskProject>) =>
      SchoolStore.updateTaskProject(id, u),
    deleteTaskProject: (id: string) => SchoolStore.deleteTaskProject(id),
    addTaskSavedView: (v: Omit<GuieTaskSavedView, 'id' | 'createdAt'>) =>
      SchoolStore.addTaskSavedView(v),
    deleteTaskSavedView: (id: string) => SchoolStore.deleteTaskSavedView(id),
    addTaskDepartment: (name: string) => SchoolStore.addTaskDepartment(name),
    deleteTaskDepartment: (name: string) => SchoolStore.deleteTaskDepartment(name),
    saveTaskFunnelColumns: (funnelKey: string, columns: GuieTaskFunnelColumn[]) =>
      SchoolStore.saveTaskFunnelColumns(funnelKey, columns),
    resetTaskFunnelColumns: (funnelKey: string) =>
      SchoolStore.resetTaskFunnelColumns(funnelKey),
    deleteTaskFunnelColumnAndMigrate: (
      funnelKey: string,
      removeKey: string,
      moveToKey: string,
      nextColumns: GuieTaskFunnelColumn[]
    ) =>
      SchoolStore.deleteTaskFunnelColumnAndMigrate(
        funnelKey,
        removeKey,
        moveToKey,
        nextColumns
      ),
    addSurvey: (d: Omit<SurveyDefinition, 'id' | 'createdAt' | 'updatedAt'>) =>
      SchoolStore.addSurvey(d),
    updateSurvey: (id: string, u: Partial<SurveyDefinition>) =>
      SchoolStore.updateSurvey(id, u),
    deleteSurvey: (id: string) => SchoolStore.deleteSurvey(id),
    submitLocalSurveyResponse: (p: Parameters<typeof SchoolStore.submitLocalSurveyResponse>[0]) =>
      SchoolStore.submitLocalSurveyResponse(p),
    updateRhSettings: (u: Partial<RhSettings>) => SchoolStore.updateRhSettings(u),
    upsertRhProfile: (
      colaboradorId: string,
      u: Partial<Omit<RhColaboradorProfile, 'id' | 'colaboradorId' | 'updatedAt'>>
    ) => SchoolStore.upsertRhProfile(colaboradorId, u),
    addRhProactivityBonus: (d: Omit<RhProactivityBonus, 'id' | 'createdAt'>) =>
      SchoolStore.addRhProactivityBonus(d),
    reviewRhProactivityBonus: (id: string, s: 'aprovado' | 'recusado', notes?: string) =>
      SchoolStore.reviewRhProactivityBonus(id, s, notes),
    addRhScoreOverride: (
      d: Omit<RhScoreOverride, 'id' | 'createdAt' | 'actorId' | 'actorName'>
    ) => SchoolStore.addRhScoreOverride(d),
    saveRhCompetency: (d: Omit<RhCompetencyItem, 'id'> & { id?: string }) =>
      SchoolStore.saveRhCompetency(d),
    deleteRhCompetency: (id: string) => SchoolStore.deleteRhCompetency(id),
    addRhEvaluationCycle: (d: Omit<RhEvaluationCycle, 'id' | 'createdAt'>) =>
      SchoolStore.addRhEvaluationCycle(d),
    updateRhEvaluationCycle: (id: string, u: Partial<RhEvaluationCycle>) =>
      SchoolStore.updateRhEvaluationCycle(id, u),
    submitRhEvaluation: (d: Omit<RhEvaluationRecord, 'id' | 'submittedAt'>) =>
      SchoolStore.submitRhEvaluation(d),
    addRhPdi: (d: Omit<RhPdiItem, 'id' | 'createdAt' | 'updatedAt'>) => SchoolStore.addRhPdi(d),
    updateRhPdi: (id: string, u: Partial<RhPdiItem>) => SchoolStore.updateRhPdi(id, u),
    deleteRhPdi: (id: string) => SchoolStore.deleteRhPdi(id),
    upsertRhCargoDescriptor: (d: Omit<RhCargoDescriptor, 'id' | 'updatedAt'> & { id?: string }) =>
      SchoolStore.upsertRhCargoDescriptor(d),
    addRhSalaryHistory: (d: Omit<RhSalaryHistoryEntry, 'id' | 'createdAt'>) =>
      SchoolStore.addRhSalaryHistory(d),
    addRhVacation: (d: Omit<RhVacationRecord, 'id' | 'createdAt'>) =>
      SchoolStore.addRhVacation(d),
    updateRhVacation: (id: string, u: Partial<RhVacationRecord>) =>
      SchoolStore.updateRhVacation(id, u),
    deleteRhVacation: (id: string) => SchoolStore.deleteRhVacation(id),
    addRhJob: (d: Omit<RhJobOpening, 'id' | 'openedAt'>) => SchoolStore.addRhJob(d),
    updateRhJob: (id: string, u: Partial<RhJobOpening>) => SchoolStore.updateRhJob(id, u),
    addRhCandidate: (d: Omit<RhCandidate, 'id' | 'createdAt' | 'updatedAt'>) =>
      SchoolStore.addRhCandidate(d),
    updateRhCandidate: (id: string, u: Partial<RhCandidate>) =>
      SchoolStore.updateRhCandidate(id, u),
    addRhAlertAction: (d: Omit<RhAlertActionRecord, 'id' | 'createdAt'>) =>
      SchoolStore.addRhAlertAction(d),
    logRhAccess: (
      action: RhAccessAuditEntry['action'],
      targetId?: string,
      targetName?: string,
      details?: string
    ) => SchoolStore.logRhAccess(action, targetId, targetName, details),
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
    pushToCloud: (options?: {
      silent?: boolean;
      skipPreMerge?: boolean;
      keepalive?: boolean;
      allowEmptyOverwrite?: boolean;
    }) => SchoolStore.pushToCloud(options),
    saveAllNow: (options?: {
      reason?: 'exit' | 'hide' | 'logout' | 'manual';
      keepalive?: boolean;
      forceCloud?: boolean;
    }) => SchoolStore.saveAllNow(options),
    pullFromCloud: (nocache?: boolean) => SchoolStore.pullFromCloud(nocache),
    pullFromSheetsRecovery: () => SchoolStore.pullFromSheetsRecovery(),
    listLocalBackups: () => SchoolStore.listLocalBackups(),
    listLocalFolderArtifacts: () => SchoolStore.listLocalFolderArtifacts(),
    syncLocalSheetsXlsxNow: () => SchoolStore.syncLocalSheetsXlsxNow(),
    createLocalCheckpointNow: (label?: string) => SchoolStore.createLocalCheckpointNow(label),
    downloadLocalArtifact: (folder: LocalArtifactFolder, fileName: string) =>
      SchoolStore.downloadLocalArtifact(folder, fileName),
    restoreFromLocalArtifact: (
      folder: LocalArtifactFolder,
      fileName: string,
      options?: { syncCloud?: boolean }
    ) => SchoolStore.restoreFromLocalArtifact(folder, fileName, options),
    importSnapshotFromFile: (file: File, options?: { syncCloud?: boolean }) =>
      SchoolStore.importSnapshotFromFile(file, options),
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
    savePedagogicalPpi: (
      data: Omit<PedagogicalPpiDocument, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
    ) => SchoolStore.savePedagogicalPpi(data),
    deletePedagogicalPpi: (id: string) => SchoolStore.deletePedagogicalPpi(id),
    reviewPedagogicalPpi: (
      id: string,
      status: PedagogicalDocStatus,
      feedback?: string,
      reviewerName?: string
    ) => SchoolStore.reviewPedagogicalPpi(id, status, feedback, reviewerName),
    savePedagogicalLessonPlan: (
      data: Omit<PedagogicalLessonPlan, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
    ) => SchoolStore.savePedagogicalLessonPlan(data),
    deletePedagogicalLessonPlan: (id: string) => SchoolStore.deletePedagogicalLessonPlan(id),
    reviewPedagogicalLessonPlan: (
      id: string,
      status: PedagogicalDocStatus,
      feedback?: string,
      reviewerName?: string
    ) => SchoolStore.reviewPedagogicalLessonPlan(id, status, feedback, reviewerName),
    addPedagogicalAlertAck: (data: Omit<PedagogicalAlertAck, 'id' | 'createdAt'>) =>
      SchoolStore.addPedagogicalAlertAck(data),
  };
}

