import {
  AuthorizedDevice,
  CargoRH,
  ClassItem,
  Colaborador,
  ColaboradorFuncao,
  DayConsolidationResult,
  DevicePlatform,
  MonthlyPontoClosing,
  PedagogicalExecution,
  PedagogicalRequiredFieldsConfig,
  PontoAuditEntry,
  PontoImmutableOriginal,
  PontoModuleSettings,
  PontoOccurrenceRecord,
  PontoPausa,
  PontoRecord,
  PontoRegimeIsolation,
  PontoRuleSnapshot,
  Room,
  SchoolCalendarEvent,
  SchoolInfo,
  Teacher,
  TeacherSubstitution,
  WorkSchedule,
} from '../types';
import {
  computeExpectedDailyWorkloadMinutes,
  computePauseMinutes,
  parseHHMMToMinutes,
} from './pontoUtils';
import { getColaboradorFunctions, isColaboradorPontoEnabled } from './colaboradorRoles';

export const DEFAULT_PEDAGOGICAL_FIELDS_CONFIG: PedagogicalRequiredFieldsConfig = {
  requireLessonSummary: true,
  requireStudentAttendance: false,
  requireActivities: false,
  requireOccurrences: false,
  requireObservations: false,
};

export const DEFAULT_PONTO_SETTINGS: PontoModuleSettings = {
  requireAuthorizedDevice: false,
  requireGeoForGeneral: false,
  requireGeoForPedagogical: false,
  requireQrForGeneral: true,
  generalQrEnabled: true,
  generalQrVersion: 1,
  allowDynamicQrChallenge: true,
  defaultEntryToleranceMinutes: 10,
  defaultExitToleranceMinutes: 10,
  classQrEarlyMinutes: 30,
  classQrLateMinutes: 60,
  unclosedLessonGraceMinutes: 30,
  pedagogicalRequiredFields: DEFAULT_PEDAGOGICAL_FIELDS_CONFIG,
  units: ['Unidade Principal'],
};

export function getEffectivePontoSettings(schoolInfo?: Partial<SchoolInfo> | null): PontoModuleSettings {
  const s = schoolInfo?.pontoSettings;
  return {
    ...DEFAULT_PONTO_SETTINGS,
    ...(s || {}),
    pedagogicalRequiredFields: {
      ...DEFAULT_PEDAGOGICAL_FIELDS_CONFIG,
      ...(s?.pedagogicalRequiredFields || {}),
    },
    units: s?.units && s.units.length > 0 ? s.units : DEFAULT_PONTO_SETTINGS.units,
  };
}

export function normalizeTextKey(value?: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Deterministic fast hash for sequential audit/receipt chain (sync-safe across browser & Node).
 */
export function deterministicChainHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const combined = (BigInt(h2 >>> 0) << 32n) | BigInt(h1 >>> 0);
  return combined.toString(16).padStart(16, '0').toUpperCase();
}

export function generateReceiptCode(pontoId: string, date: string, startTime: string): string {
  const raw = `${pontoId}|${date}|${startTime}`;
  return `GUIE-${deterministicChainHash(raw).slice(0, 8)}`;
}

export function createAuditEntry(params: {
  existingLogs: PontoAuditEntry[];
  actorId: string;
  actorName: string;
  actorRole: string;
  action: PontoAuditEntry['action'];
  entityType: PontoAuditEntry['entityType'];
  entityId: string;
  colaboradorId?: string;
  colaboradorNome?: string;
  summary: string;
  beforeData?: unknown;
  afterData?: unknown;
  deviceId?: string;
  ipAddress?: string;
  timestamp?: string;
}): PontoAuditEntry {
  const sorted = [...(params.existingLogs || [])].sort((a, b) => a.sequence - b.sequence);
  const last = sorted[sorted.length - 1];
  const sequence = last ? last.sequence + 1 : 1;
  const previousHash = last?.entryHash || 'GENESIS_00000000';
  const timestamp = params.timestamp || new Date().toISOString();
  const payloadStr = JSON.stringify({
    sequence,
    timestamp,
    actorId: params.actorId,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    colaboradorId: params.colaboradorId || '',
    summary: params.summary,
    beforeData: params.beforeData ?? null,
    afterData: params.afterData ?? null,
    previousHash,
  });
  const entryHash = deterministicChainHash(payloadStr);

  return {
    id: `aud-${Date.now().toString(36)}-${sequence}-${entryHash.slice(0, 4)}`,
    sequence,
    timestamp,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    colaboradorId: params.colaboradorId,
    colaboradorNome: params.colaboradorNome,
    summary: params.summary,
    beforeData: params.beforeData,
    afterData: params.afterData,
    deviceId: params.deviceId,
    ipAddress: params.ipAddress,
    previousHash,
    entryHash,
  };
}

export function verifyAuditChain(logs: PontoAuditEntry[]): {
  valid: boolean;
  checkedCount: number;
  brokenSequences: number[];
} {
  const sorted = [...(logs || [])].sort((a, b) => a.sequence - b.sequence);
  const brokenSequences: number[] = [];
  let prevHash = 'GENESIS_00000000';

  for (const entry of sorted) {
    if (entry.previousHash !== prevHash) {
      brokenSequences.push(entry.sequence);
    } else {
      const payloadStr = JSON.stringify({
        sequence: entry.sequence,
        timestamp: entry.timestamp,
        actorId: entry.actorId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        colaboradorId: entry.colaboradorId || '',
        summary: entry.summary,
        beforeData: entry.beforeData ?? null,
        afterData: entry.afterData ?? null,
        previousHash: entry.previousHash,
      });
      const expected = deterministicChainHash(payloadStr);
      if (entry.entryHash !== expected) {
        brokenSequences.push(entry.sequence);
      }
    }
    prevHash = entry.entryHash;
  }

  return {
    valid: brokenSequences.length === 0,
    checkedCount: sorted.length,
    brokenSequences,
  };
}

export function resolveRegimeFromFuncao(fn: Pick<ColaboradorFuncao, 'contractType' | 'remunerationType'>): PontoRegimeIsolation {
  if (fn.contractType === 'Freelancer' || fn.remunerationType === 'diaria') {
    return 'freelancer';
  }
  if (fn.contractType === 'Horista' || fn.remunerationType === 'hora') {
    return fn.contractType === 'CLT' || fn.contractType === 'Horista' ? 'clt_horista' : 'freelancer';
  }
  if (fn.contractType === 'Estágio') {
    return 'estagio';
  }
  if (fn.contractType === 'PJ' || fn.remunerationType === 'pro_labore') {
    return 'pj_mensal';
  }
  return 'clt_mensalista';
}

export interface ResolvedFunctionWithRule {
  funcao: ColaboradorFuncao;
  schedule?: WorkSchedule;
  regime: PontoRegimeIsolation;
  expectedWorkloadMinutes: number;
  expectedBreakMinutes: number;
  toleranceEntryMinutes: number;
  toleranceExitMinutes: number;
  plannedStartTime?: string;
  plannedEndTime?: string;
}

export function resolveColaboradorFunctionsAndRules(params: {
  colaborador: Colaborador;
  cargosRH?: CargoRH[];
  workSchedules?: WorkSchedule[];
  settings?: PontoModuleSettings;
}): {
  pontoEnabled: boolean;
  functions: ResolvedFunctionWithRule[];
} {
  const { colaborador, workSchedules = [], settings = DEFAULT_PONTO_SETTINGS } = params;
  const pontoEnabled = isColaboradorPontoEnabled(colaborador);
  const rawFns = getColaboradorFunctions(colaborador);

  const functions: ResolvedFunctionWithRule[] = rawFns.map((fn) => {
    const schedule =
      (fn.scheduleId ? workSchedules.find((s) => s.id === fn.scheduleId && s.active) : undefined) ||
      (colaborador.defaultScheduleId
        ? workSchedules.find((s) => s.id === colaborador.defaultScheduleId && s.active)
        : undefined) ||
      workSchedules.find((s) => s.active && s.role === fn.role && (!s.contractType || s.contractType === fn.contractType));

    const expectedWorkloadMinutes =
      schedule?.dailyWorkloadMinutes ??
      (fn.dailyWorkloadHours !== undefined && fn.dailyWorkloadHours > 0
        ? Math.round(fn.dailyWorkloadHours * 60)
        : fn.weeklyHours && fn.weeklyHours > 0
        ? Math.round((fn.weeklyHours / 5) * 60)
        : computeExpectedDailyWorkloadMinutes(colaborador));

    return {
      funcao: fn,
      schedule,
      regime: resolveRegimeFromFuncao(fn),
      expectedWorkloadMinutes,
      expectedBreakMinutes: schedule?.expectedBreakMinutes ?? (expectedWorkloadMinutes >= 360 ? 60 : 0),
      toleranceEntryMinutes: schedule?.toleranceEntryMinutes ?? settings.defaultEntryToleranceMinutes,
      toleranceExitMinutes: schedule?.toleranceExitMinutes ?? settings.defaultExitToleranceMinutes,
      plannedStartTime: schedule?.entryTime,
      plannedEndTime: schedule?.exitTime,
    };
  });

  return { pontoEnabled, functions };
}

export function buildRuleSnapshot(params: {
  colaborador: Colaborador;
  resolvedFuncao: ResolvedFunctionWithRule;
  capturedAt?: string;
}): PontoRuleSnapshot {
  const { colaborador, resolvedFuncao } = params;
  const { funcao, schedule, regime } = resolvedFuncao;
  return {
    version: schedule?.version || 1,
    capturedAt: params.capturedAt || new Date().toISOString(),
    colaboradorId: colaborador.id,
    funcaoId: funcao.id,
    funcaoTitle: funcao.title,
    role: funcao.role,
    contractType: funcao.contractType,
    remunerationType: funcao.remunerationType,
    regime,
    unitAmount: Number(funcao.amount || 0),
    scheduleId: schedule?.id,
    scheduleName: schedule?.name,
    scheduleType: schedule?.type,
    plannedStartTime: resolvedFuncao.plannedStartTime,
    plannedEndTime: resolvedFuncao.plannedEndTime,
    expectedWorkloadMinutes: resolvedFuncao.expectedWorkloadMinutes,
    expectedBreakMinutes: resolvedFuncao.expectedBreakMinutes,
    toleranceEntryMinutes: resolvedFuncao.toleranceEntryMinutes,
    toleranceExitMinutes: resolvedFuncao.toleranceExitMinutes,
    allowAutoCompensation: schedule?.allowAutoCompensation ?? false,
    overtimePolicy:
      schedule?.overtimePolicy ??
      (regime === 'clt_mensalista'
        ? 'banco_horas'
        : regime === 'clt_horista' || regime === 'freelancer'
        ? 'hora_extra_autorizada'
        : 'somente_registro'),
  };
}

export function createImmutableOriginalSnapshot(ponto: {
  date: string;
  startTime: string;
  realEndTime?: string;
  lunchStart?: string;
  lunchEnd?: string;
  pausas?: PontoPausa[];
  durationMinutes: number;
  funcaoId?: string;
  funcaoTitle?: string;
  classId?: string;
  className?: string;
  roomId?: string;
  roomName?: string;
  deviceId?: string;
  ipAddress?: string;
  userAgent?: string;
}, recordedAt?: string): PontoImmutableOriginal {
  return {
    recordedAt: recordedAt || new Date().toISOString(),
    date: ponto.date,
    startTime: ponto.startTime,
    realEndTime: ponto.realEndTime,
    lunchStart: ponto.lunchStart,
    lunchEnd: ponto.lunchEnd,
    pausas: ponto.pausas ? ponto.pausas.map((p) => ({ ...p })) : undefined,
    durationMinutes: ponto.durationMinutes,
    funcaoId: ponto.funcaoId,
    funcaoTitle: ponto.funcaoTitle,
    classId: ponto.classId,
    className: ponto.className,
    roomId: ponto.roomId,
    roomName: ponto.roomName,
    deviceId: ponto.deviceId,
    ipAddress: ponto.ipAddress,
    userAgent: ponto.userAgent,
  };
}

export function isHolidayOrClosedDay(
  date: string,
  events: SchoolCalendarEvent[],
  classId?: string
): { isHoliday: boolean; event?: SchoolCalendarEvent } {
  for (const ev of events || []) {
    if (ev.type !== 'feriado' && ev.type !== 'fechamento' && !ev.suspendClasses) continue;
    if (classId && ev.classId && ev.classId !== classId) continue;
    const start = ev.date;
    const end = ev.endDate || ev.date;
    if (date >= start && date <= end) {
      return { isHoliday: true, event: ev };
    }
  }
  return { isHoliday: false };
}

export function getWeekdayFromIsoDate(dateStr: string): number {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return new Date().getDay();
  return new Date(parts[0], parts[1] - 1, parts[2]).getDay();
}

export interface RecordMetricsCalculation {
  registeredMinutes: number;
  pauseMinutes: number;
  workedMinutes: number;
  computableMinutes: number;
  remunerableMinutes: number;
  lateMinutes: number;
  earlyExitMinutes: number;
  deficitMinutes: number;
  surplusMinutes: number;
  incompleteBreakMinutes: number;
}

export function calculateRecordMetrics(params: {
  startTime: string;
  realEndTime?: string;
  pausas?: PontoPausa[];
  lunchStart?: string;
  lunchEnd?: string;
  discountMinutes?: number;
  ruleSnapshot?: Partial<PontoRuleSnapshot>;
  regime?: PontoRegimeIsolation;
  modality?: 'geral' | 'pedagogico';
  authorizedOvertimeMinutes?: number;
  isHoliday?: boolean;
}): RecordMetricsCalculation {
  const startMin = parseHHMMToMinutes(params.startTime);
  const endMin = parseHHMMToMinutes(params.realEndTime);

  let registeredMinutes = 0;
  if (startMin !== null && endMin !== null) {
    registeredMinutes = endMin >= startMin ? endMin - startMin : 24 * 60 - startMin + endMin;
  }

  const pauseMinutes = computePauseMinutes(params.pausas, params.lunchStart, params.lunchEnd);
  const discount = Math.max(0, Number(params.discountMinutes) || 0);
  const workedMinutes = Math.max(0, registeredMinutes - pauseMinutes - discount);

  if (endMin === null || startMin === null) {
    return {
      registeredMinutes: 0,
      pauseMinutes,
      workedMinutes: 0,
      computableMinutes: 0,
      remunerableMinutes: 0,
      lateMinutes: 0,
      earlyExitMinutes: 0,
      deficitMinutes: 0,
      surplusMinutes: 0,
      incompleteBreakMinutes: 0,
    };
  }

  const snap = params.ruleSnapshot;
  const regime = params.regime || snap?.regime || 'clt_mensalista';
  const expectedWorkload = snap?.expectedWorkloadMinutes ?? 480;
  const tolEntry = snap?.toleranceEntryMinutes ?? 10;
  const tolExit = snap?.toleranceExitMinutes ?? 10;
  const plannedStart = parseHHMMToMinutes(snap?.plannedStartTime);
  const plannedEnd = parseHHMMToMinutes(snap?.plannedEndTime);
  const expectedBreak = snap?.expectedBreakMinutes ?? 0;

  let lateMinutes = 0;
  let earlyExitMinutes = 0;

  if (params.modality !== 'pedagogico' && !params.isHoliday && plannedStart !== null) {
    const rawLate = startMin - plannedStart;
    if (rawLate > tolEntry) {
      lateMinutes = rawLate;
    }
  }

  if (params.modality !== 'pedagogico' && !params.isHoliday && plannedEnd !== null) {
    const rawEarly = plannedEnd - endMin;
    if (rawEarly > tolExit) {
      earlyExitMinutes = rawEarly;
    }
  }

  const workloadDiff = workedMinutes - expectedWorkload;
  let deficitMinutes = lateMinutes + earlyExitMinutes;
  let surplusMinutes = 0;

  if (params.isHoliday) {
    deficitMinutes = 0;
    surplusMinutes = workedMinutes;
  } else if (regime === 'freelancer') {
    // Freelancer não gera déficit de jornada fixa nem banco de horas; computa execução realizada
    deficitMinutes = 0;
    surplusMinutes = 0;
  } else if (regime === 'clt_horista' && params.modality === 'pedagogico') {
    // Horista em aula: computa tempo efetivo de aula; atraso só se informado horário previsto
    surplusMinutes = workloadDiff > tolExit ? workloadDiff : 0;
  } else {
    if (deficitMinutes === 0 && workloadDiff < -(tolEntry + tolExit)) {
      deficitMinutes = Math.abs(workloadDiff);
    }
    if (workloadDiff > tolExit) {
      surplusMinutes = workloadDiff;
    }
  }

  // Separação rigorosa: quando allowAutoCompensation === false, atraso NÃO compensa automaticamente com excedente!
  const allowAutoComp = snap?.allowAutoCompensation ?? false;
  if (allowAutoComp && deficitMinutes > 0 && surplusMinutes > 0) {
    const comp = Math.min(deficitMinutes, surplusMinutes);
    deficitMinutes -= comp;
    surplusMinutes -= comp;
  }

  // Intervalo incompleto
  let incompleteBreakMinutes = 0;
  if (
    params.modality !== 'pedagogico' &&
    expectedBreak > 0 &&
    workedMinutes >= 360 &&
    pauseMinutes < expectedBreak - 5
  ) {
    incompleteBreakMinutes = expectedBreak - pauseMinutes;
  }

  let computableMinutes = workedMinutes;
  if (regime === 'clt_mensalista' && !params.isHoliday && expectedWorkload > 0) {
    // Tempo computável na jornada normal respeita teto previsto se excedente não autorizado
    const authExtra = Math.max(0, Number(params.authorizedOvertimeMinutes) || 0);
    if (snap?.overtimePolicy === 'somente_registro' || snap?.overtimePolicy === 'nao_aplicavel') {
      computableMinutes = Math.min(workedMinutes, expectedWorkload);
    } else if (authExtra > 0) {
      computableMinutes = Math.min(workedMinutes, expectedWorkload + authExtra);
    }
  }

  let remunerableMinutes = computableMinutes;
  if (regime === 'clt_mensalista' || regime === 'pj_mensal' || regime === 'estagio') {
    // Salário mensal fixo não paga por hora avulsa; remunerável extra somente se houver hora extra autorizada
    if (snap?.overtimePolicy === 'hora_extra_autorizada') {
      remunerableMinutes =
        params.authorizedOvertimeMinutes !== undefined
          ? expectedWorkload + Math.max(0, params.authorizedOvertimeMinutes)
          : workedMinutes;
    } else {
      remunerableMinutes = Math.min(workedMinutes, expectedWorkload);
    }
  } else if (regime === 'clt_horista' || regime === 'freelancer') {
    remunerableMinutes = workedMinutes;
  }

  return {
    registeredMinutes,
    pauseMinutes,
    workedMinutes,
    computableMinutes,
    remunerableMinutes,
    lateMinutes,
    earlyExitMinutes,
    deficitMinutes,
    surplusMinutes,
    incompleteBreakMinutes,
  };
}

function toIntervalRange(p: PontoRecord): { start: number; end: number } | null {
  const s = parseHHMMToMinutes(p.startTime);
  const e = parseHHMMToMinutes(p.realEndTime);
  if (s === null || e === null) return null;
  const end = e >= s ? e : e + 24 * 60;
  if (end <= s) return null;
  return { start: s, end };
}

function formatMinToHHMM(min: number): string {
  const wrapped = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function detectTimeOverlaps(records: PontoRecord[]): {
  overlapDetected: boolean;
  overlapMinutes: number;
  pairs: Array<{ pontoAId: string; pontoBId: string; minutes: number; startHHMM: string; endHHMM: string }>;
  mergedElapsedMinutes: number;
} {
  const withRanges = records
    .map((p) => ({ p, range: toIntervalRange(p) }))
    .filter((item): item is { p: PontoRecord; range: { start: number; end: number } } => Boolean(item.range));

  const pairs: Array<{ pontoAId: string; pontoBId: string; minutes: number; startHHMM: string; endHHMM: string }> = [];
  let overlapRawMinutes = 0;

  for (let i = 0; i < withRanges.length; i++) {
    for (let j = i + 1; j < withRanges.length; j++) {
      const a = withRanges[i];
      const b = withRanges[j];
      const overlapStart = Math.max(a.range.start, b.range.start);
      const overlapEnd = Math.min(a.range.end, b.range.end);
      if (overlapEnd > overlapStart) {
        const mins = overlapEnd - overlapStart;
        overlapRawMinutes += mins;
        pairs.push({
          pontoAId: a.p.id,
          pontoBId: b.p.id,
          minutes: mins,
          startHHMM: formatMinToHHMM(overlapStart),
          endHHMM: formatMinToHHMM(overlapEnd),
        });
      }
    }
  }

  // Merge union intervals so same wall-clock period is NEVER counted twice!
  const sortedIntervals = withRanges
    .map((item) => ({ ...item.range }))
    .sort((a, b) => a.start - b.start);

  const merged: Array<{ start: number; end: number }> = [];
  for (const iv of sortedIntervals) {
    if (merged.length === 0 || iv.start >= merged[merged.length - 1].end) {
      merged.push({ ...iv });
    } else {
      merged[merged.length - 1].end = Math.max(merged[merged.length - 1].end, iv.end);
    }
  }

  const mergedElapsedMinutes = merged.reduce((sum, iv) => sum + (iv.end - iv.start), 0);

  return {
    overlapDetected: pairs.length > 0,
    overlapMinutes: overlapRawMinutes,
    pairs,
    mergedElapsedMinutes,
  };
}

export function consolidateMultiActivityDay(params: {
  date: string;
  colaborador: Colaborador;
  records: PontoRecord[];
  workSchedules?: WorkSchedule[];
  events?: SchoolCalendarEvent[];
  settings?: PontoModuleSettings;
}): DayConsolidationResult {
  const { date, colaborador, records, workSchedules = [], events = [], settings = DEFAULT_PONTO_SETTINGS } = params;
  const dayRecords = records.filter((r) => r.colaboradorId === colaborador.id && r.date === date);
  const { functions } = resolveColaboradorFunctionsAndRules({ colaborador, workSchedules, settings });
  const holidayCheck = isHolidayOrClosedDay(date, events);

  const overlaps = detectTimeOverlaps(dayRecords);
  const totalPauseMinutes = dayRecords.reduce(
    (sum, p) => sum + computePauseMinutes(p.pausas, p.lunchStart, p.lunchEnd),
    0
  );
  const totalDiscountMinutes = dayRecords.reduce((sum, p) => sum + (p.discountMinutes || 0), 0);

  // Deduplicated real worked minutes across day (never double counts concurrent activities!)
  const totalWorkedMinutes =
    dayRecords.length > 0
      ? Math.max(0, overlaps.mergedElapsedMinutes - totalPauseMinutes - totalDiscountMinutes)
      : 0;

  const perFuncMap = new Map<
    string,
    {
      funcao: ColaboradorFuncao;
      regime: PontoRegimeIsolation;
      registeredMinutes: number;
      workedMinutes: number;
      computableMinutes: number;
      remunerableMinutes: number;
      deficitMinutes: number;
      surplusMinutes: number;
    }
  >();

  for (const p of dayRecords) {
    const matchedFn =
      functions.find((f) => f.funcao.id === p.funcaoId)?.funcao ||
      (p.modality === 'pedagogico' || p.tipo === 'aula_turma'
        ? functions.find((f) => f.funcao.role === 'professor' || f.funcao.role === 'instrutor')?.funcao
        : undefined) ||
      functions[0]?.funcao;

    const resolvedRule = functions.find((f) => f.funcao.id === matchedFn?.id);
    const snap = p.ruleSnapshot || (resolvedRule ? buildRuleSnapshot({ colaborador, resolvedFuncao: resolvedRule }) : undefined);
    const regime = snap?.regime || (matchedFn ? resolveRegimeFromFuncao(matchedFn) : 'clt_mensalista');

    const metrics = calculateRecordMetrics({
      startTime: p.startTime,
      realEndTime: p.realEndTime,
      pausas: p.pausas,
      lunchStart: p.lunchStart,
      lunchEnd: p.lunchEnd,
      discountMinutes: p.discountMinutes,
      ruleSnapshot: snap,
      regime,
      modality: p.modality || (p.tipo === 'aula_turma' ? 'pedagogico' : 'geral'),
      isHoliday: holidayCheck.isHoliday,
    });

    const fnId = matchedFn?.id || p.funcaoId || 'default';
    const current = perFuncMap.get(fnId) || {
      funcao:
        matchedFn ||
        ({
          id: fnId,
          role: colaborador.role,
          title: p.funcaoTitle || colaborador.jobTitle,
          department: colaborador.department,
          contractType: colaborador.contractType,
          remunerationType: 'mensal',
          amount: colaborador.baseSalary || 0,
        } as ColaboradorFuncao),
      regime,
      registeredMinutes: 0,
      workedMinutes: 0,
      computableMinutes: 0,
      remunerableMinutes: 0,
      deficitMinutes: 0,
      surplusMinutes: 0,
    };

    current.registeredMinutes += metrics.registeredMinutes;
    current.workedMinutes += metrics.workedMinutes;
    current.computableMinutes += metrics.computableMinutes;
    current.remunerableMinutes += metrics.remunerableMinutes;
    current.deficitMinutes += metrics.deficitMinutes;
    current.surplusMinutes += metrics.surplusMinutes;
    perFuncMap.set(fnId, current);
  }

  // Deduplicate computable / remunerable proportionally if overlap occurred
  const rawWorkedSum = Array.from(perFuncMap.values()).reduce((s, v) => s + v.workedMinutes, 0);
  const perFunction = Array.from(perFuncMap.values()).map((item) => {
    const unitAmt = Number(item.funcao.amount || 0);
    let estimatedValue = 0;
    if (item.regime === 'clt_horista' || item.funcao.remunerationType === 'hora') {
      estimatedValue = Number(((item.remunerableMinutes / 60) * unitAmt).toFixed(2));
    } else if (item.funcao.remunerationType === 'diaria') {
      estimatedValue = item.workedMinutes > 0 ? Number(unitAmt.toFixed(2)) : 0;
    }
    return {
      funcaoId: item.funcao.id,
      funcaoTitle: item.funcao.title,
      role: item.funcao.role,
      contractType: item.funcao.contractType,
      remunerationType: item.funcao.remunerationType,
      regime: item.regime,
      registeredMinutes: item.registeredMinutes,
      workedMinutes: item.workedMinutes,
      computableMinutes: item.computableMinutes,
      remunerableMinutes: item.remunerableMinutes,
      deficitMinutes: item.deficitMinutes,
      surplusMinutes: item.surplusMinutes,
      estimatedValue,
    };
  });

  const totalRegisteredMinutes = overlaps.mergedElapsedMinutes;
  const dedupRatio = rawWorkedSum > 0 && overlaps.overlapDetected ? totalWorkedMinutes / rawWorkedSum : 1;
  const totalComputableMinutes = Math.round(
    perFunction.reduce((s, f) => s + f.computableMinutes, 0) * dedupRatio
  );
  const totalRemunerableMinutes = Math.round(
    perFunction.reduce((s, f) => s + f.remunerableMinutes, 0) * dedupRatio
  );

  return {
    date,
    colaboradorId: colaborador.id,
    recordsCount: dayRecords.length,
    overlapDetected: overlaps.overlapDetected,
    overlapMinutes: overlaps.overlapMinutes,
    overlapPairs: overlaps.pairs,
    totalRegisteredMinutes,
    totalPauseMinutes,
    totalWorkedMinutes,
    totalComputableMinutes,
    totalRemunerableMinutes,
    totalDeficitMinutes: perFunction.reduce((s, f) => s + f.deficitMinutes, 0),
    totalSurplusMinutes: perFunction.reduce((s, f) => s + f.surplusMinutes, 0),
    perFunction,
  };
}

// =========================================================================
// QR CODE DO PONTO GERAL POR UNIDADE (PADRÃO UNIFICADO COM O PEDAGÓGICO)
// =========================================================================

export function normalizeUnitQrKey(unitName?: string): string {
  const base = normalizeTextKey(unitName || 'Unidade Principal')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'unidade-principal';
}

export interface GeneralQrDescriptor {
  unitName: string;
  unitKey: string;
  token: string;
  version: number;
  enabled: boolean;
  updatedAt?: string;
}

export function getGeneralUnitQrConfig(params: {
  settings?: PontoModuleSettings;
  schoolName?: string;
  unitName?: string;
}): GeneralQrDescriptor {
  const settings = params.settings || DEFAULT_PONTO_SETTINGS;
  const unitName = String(params.unitName || settings.units?.[0] || 'Unidade Principal').trim() || 'Unidade Principal';
  const unitKey = normalizeUnitQrKey(unitName);
  const storedUnit = settings.generalUnitQrs?.[unitKey];

  const isDefaultUnit = unitKey === normalizeUnitQrKey(settings.units?.[0] || 'Unidade Principal');
  const version = storedUnit?.version || (isDefaultUnit ? settings.generalQrVersion || 1 : 1);
  const enabled =
    storedUnit?.enabled !== undefined
      ? storedUnit.enabled
      : isDefaultUnit
        ? settings.generalQrEnabled !== false
        : true;
  const token =
    storedUnit?.token ||
    (isDefaultUnit && settings.generalQrToken) ||
    deterministicChainHash(
      `GENERAL_QR|${params.schoolName || 'GUIE'}|${unitKey}|${version}`
    ).slice(0, 12);

  return {
    unitName,
    unitKey,
    token,
    version,
    enabled,
    updatedAt: storedUnit?.updatedAt,
  };
}

export function buildGeneralQrPayload(params: {
  settings?: PontoModuleSettings;
  schoolName?: string;
  unitName?: string;
  token?: string;
  version?: number;
}): string {
  const cfg = getGeneralUnitQrConfig(params);
  const version = params.version || cfg.version;
  const token = params.token || cfg.token;
  return `GUIE_PONTO_QR:v${version}:${cfg.unitKey}:${token}`;
}

export interface ParsedGeneralQr {
  validFormat: boolean;
  isRoomQr?: boolean;
  version: number;
  unitKey: string;
  token: string;
}

export function parseGeneralQrPayload(rawText: string): ParsedGeneralQr {
  const clean = String(rawText || '').trim();
  if (!clean) {
    return { validFormat: false, version: 0, unitKey: '', token: '' };
  }
  if (clean.startsWith('GUIE_ROOM_QR:')) {
    return { validFormat: false, isRoomQr: true, version: 0, unitKey: '', token: '' };
  }
  if (clean.startsWith('GUIE_PONTO_QR:')) {
    const parts = clean.split(':');
    if (parts.length < 4) {
      return { validFormat: false, version: 0, unitKey: '', token: '' };
    }
    const versionStr = parts[1].replace(/^v/i, '');
    return {
      validFormat: true,
      version: Number(versionStr) || 1,
      unitKey: normalizeUnitQrKey(parts[2]),
      token: parts[3] || '',
    };
  }
  if (clean.startsWith('{')) {
    try {
      const obj = JSON.parse(clean);
      if (obj.roomId) {
        return { validFormat: false, isRoomQr: true, version: 0, unitKey: '', token: '' };
      }
      if (obj.token && (obj.type === 'geral' || obj.unitKey)) {
        return {
          validFormat: true,
          version: Number(obj.version || 1),
          unitKey: normalizeUnitQrKey(obj.unitKey || obj.unitName || 'Unidade Principal'),
          token: String(obj.token),
        };
      }
    } catch {
      // invalid json
    }
  }
  return { validFormat: false, version: 0, unitKey: '', token: '' };
}

export function validateGeneralQrInput(params: {
  qrInput: string;
  settings?: PontoModuleSettings;
  schoolName?: string;
  availableUnits?: string[];
}): {
  valid: boolean;
  errorCode?: 'qr_invalido' | 'qr_sala_errado' | 'qr_desativado' | 'qr_versao_antiga';
  reason?: string;
  unit?: GeneralQrDescriptor;
  payload?: string;
} {
  const cleanInput = String(params.qrInput || '').trim();
  if (!cleanInput) {
    return {
      valid: false,
      errorCode: 'qr_invalido',
      reason: 'Leia ou informe o QR Code oficial do Ponto Geral da unidade.',
    };
  }

  const settings = params.settings || DEFAULT_PONTO_SETTINGS;
  const units =
    params.availableUnits && params.availableUnits.length > 0
      ? params.availableUnits
      : settings.units && settings.units.length > 0
        ? settings.units
        : ['Unidade Principal'];
  const descriptors = units.map((u) =>
    getGeneralUnitQrConfig({ settings, schoolName: params.schoolName, unitName: u })
  );

  const parsed = parseGeneralQrPayload(cleanInput);
  if (parsed.isRoomQr) {
    return {
      valid: false,
      errorCode: 'qr_sala_errado',
      reason:
        'Este QR Code pertence a uma sala de aula (Ponto Pedagógico). Escaneie a placa oficial do Ponto Geral da unidade.',
    };
  }

  if (parsed.validFormat) {
    const matched = descriptors.find((d) => d.unitKey === parsed.unitKey);
    if (!matched) {
      return {
        valid: false,
        errorCode: 'qr_invalido',
        reason: 'QR Code não pertence a nenhuma unidade cadastrada no GUIE.',
      };
    }
    if (!matched.enabled) {
      return {
        valid: false,
        errorCode: 'qr_desativado',
        reason: `O QR Code do Ponto Geral da unidade "${matched.unitName}" está desativado.`,
      };
    }
    if (matched.version !== parsed.version || matched.token !== parsed.token) {
      return {
        valid: false,
        errorCode: 'qr_versao_antiga',
        reason: `QR Code antigo ou inválido para "${matched.unitName}". Solicite a placa atualizada (v${matched.version}).`,
      };
    }
    return {
      valid: true,
      unit: matched,
      payload: buildGeneralQrPayload({
        settings,
        schoolName: params.schoolName,
        unitName: matched.unitName,
      }),
    };
  }

  // Fallback por token curto
  const matchedByToken = descriptors.find((d) => d.token === cleanInput);
  if (matchedByToken) {
    if (!matchedByToken.enabled) {
      return {
        valid: false,
        errorCode: 'qr_desativado',
        reason: `O QR Code do Ponto Geral da unidade "${matchedByToken.unitName}" está desativado.`,
      };
    }
    return {
      valid: true,
      unit: matchedByToken,
      payload: buildGeneralQrPayload({
        settings,
        schoolName: params.schoolName,
        unitName: matchedByToken.unitName,
      }),
    };
  }

  return {
    valid: false,
    errorCode: 'qr_invalido',
    reason: 'QR Code inválido para o Ponto Geral. Escaneie a placa oficial exibida na recepção/entrada da unidade.',
  };
}

// =========================================================================
// QR CODE PEDAGÓGICO POR SALA & VALIDAÇÃO DE AULA / SUBSTITUIÇÃO
// =========================================================================

export function buildClassroomQrPayload(room: Room, serverSignature?: string): string {
  const version = room.qrVersion || 1;
  const token = room.qrToken || ensureRoomQrToken(room).qrToken!;
  return serverSignature
    ? `GUIE_ROOM_QR:v${version}:${room.id}:${token}:${serverSignature}`
    : `GUIE_ROOM_QR:v${version}:${room.id}:${token}`;
}

export function ensureRoomQrToken(room: Room): Room {
  if (room.qrToken) return room;
  const qrToken = deterministicChainHash(`ROOM_QR|${room.id}|${room.name}|${room.qrVersion || 1}`).slice(0, 12);
  return {
    ...room,
    qrToken,
    qrVersion: room.qrVersion || 1,
    qrEnabled: room.qrEnabled !== false,
    active: room.active !== false,
    qrUpdatedAt: room.qrUpdatedAt || new Date().toISOString(),
  };
}

export interface ParsedClassroomQr {
  validFormat: boolean;
  version: number;
  roomId: string;
  token: string;
  serverSignature?: string;
}

export function parseClassroomQrPayload(rawText: string): ParsedClassroomQr {
  const clean = String(rawText || '').trim();
  if (!clean.startsWith('GUIE_ROOM_QR:')) {
    // Também aceita JSON se lido de integrador externo
    if (clean.startsWith('{')) {
      try {
        const obj = JSON.parse(clean);
        if (obj.roomId && obj.token) {
          return {
            validFormat: true,
            version: Number(obj.version || 1),
            roomId: String(obj.roomId),
            token: String(obj.token),
            serverSignature: obj.sig ? String(obj.sig) : undefined,
          };
        }
      } catch {
        // invalid json
      }
    }
    return { validFormat: false, version: 0, roomId: '', token: '' };
  }

  const parts = clean.split(':');
  if (parts.length < 4) {
    return { validFormat: false, version: 0, roomId: '', token: '' };
  }
  const versionStr = parts[1].replace(/^v/i, '');
  return {
    validFormat: true,
    version: Number(versionStr) || 1,
    roomId: parts[2] || '',
    token: parts[3] || '',
    serverSignature: parts[4] || undefined,
  };
}

const WEEKDAY_NAMES_MAP: Record<number, string[]> = {
  0: ['dom', 'domingo', 'sun'],
  1: ['seg', 'segunda', 'segunda-feira', 'mon'],
  2: ['ter', 'terca', 'terca-feira', 'tue'],
  3: ['qua', 'quarta', 'quarta-feira', 'wed'],
  4: ['qui', 'quinta', 'quinta-feira', 'thu'],
  5: ['sex', 'sexta', 'sexta-feira', 'fri'],
  6: ['sab', 'sabado', 'sat'],
};

export function classRunsOnDate(classItem: ClassItem, dateStr: string): boolean {
  if (classItem.status === 'Encerrada') return false;
  if (classItem.startDate && dateStr < classItem.startDate) return false;
  if (classItem.endDate && dateStr > classItem.endDate) return false;

  const days = classItem.scheduleDays || [];
  if (days.length === 0) return true;
  const wd = getWeekdayFromIsoDate(dateStr);
  const aliases = WEEKDAY_NAMES_MAP[wd] || [];
  return days.some((d) => {
    const norm = normalizeTextKey(d);
    return aliases.some((a) => norm === a || norm.startsWith(a));
  });
}

export function parseClassTimeWindow(scheduleTime?: string): {
  startMinutes: number | null;
  endMinutes: number | null;
  startHHMM?: string;
  endHHMM?: string;
} {
  if (!scheduleTime) return { startMinutes: null, endMinutes: null };
  const matches = scheduleTime.match(/(\d{1,2}:\d{2})/g);
  if (!matches || matches.length === 0) return { startMinutes: null, endMinutes: null };
  const startHHMM = matches[0].padStart(5, '0');
  const startMinutes = parseHHMMToMinutes(startHHMM);
  const endHHMM = matches[1] ? matches[1].padStart(5, '0') : undefined;
  const endMinutes = endHHMM ? parseHHMMToMinutes(endHHMM) : startMinutes !== null ? startMinutes + 90 : null;
  return { startMinutes, endMinutes, startHHMM, endHHMM };
}

export function classMatchesRoom(classItem: ClassItem, room: Room): boolean {
  const roomNorm = normalizeTextKey(room.name);
  const roomIdNorm = normalizeTextKey(room.id);
  const candidates = [classItem.room, ...(classItem.rooms || [])].filter(Boolean);
  return candidates.some((c) => {
    const cn = normalizeTextKey(c);
    return cn === roomNorm || cn === roomIdNorm || cn.includes(roomNorm) || roomNorm.includes(cn);
  });
}

export function findActiveSubstitution(params: {
  substitutions: TeacherSubstitution[];
  classId: string;
  date: string;
  colaboradorId: string;
  teacherId?: string;
  currentHHMM?: string;
}): TeacherSubstitution | undefined {
  const curMin = parseHHMMToMinutes(params.currentHHMM);
  return (params.substitutions || []).find((sub) => {
    if (sub.status !== 'Aprovada') return false;
    if (sub.classId !== params.classId) return false;
    if (params.date < sub.startDate || params.date > sub.endDate) return false;
    const matchesSubColab = sub.substituteColaboradorId === params.colaboradorId;
    const matchesSubTeacher = Boolean(params.teacherId && sub.substituteTeacherId === params.teacherId);
    if (!matchesSubColab && !matchesSubTeacher) return false;
    if (sub.scope === 'aula_unica' && sub.startTime && curMin !== null) {
      const subStart = parseHHMMToMinutes(sub.startTime);
      const subEnd = parseHHMMToMinutes(sub.endTime) ?? (subStart !== null ? subStart + 120 : null);
      if (subStart !== null && subEnd !== null) {
        if (curMin < subStart - 45 || curMin > subEnd + 60) return false;
      }
    }
    return true;
  });
}

export interface PedagogicalQrValidationResult {
  allowed: boolean;
  reason?: string;
  errorCode?:
    | 'QR_INVALIDO'
    | 'SALA_NAO_ENCONTRADA'
    | 'SALA_DESATIVADA'
    | 'SEM_AULA_PROGRAMADA'
    | 'HORARIO_FORA_JANELA'
    | 'PROFESSOR_NAO_AUTORIZADO'
    | 'FERIADO_SUSPENSAO'
    | 'AULA_JA_ABERTA';
  room?: Room;
  classItem?: ClassItem;
  scheduledStartTime?: string;
  scheduledEndTime?: string;
  isSubstitute: boolean;
  substitution?: TeacherSubstitution;
  funcaoForAula?: ResolvedFunctionWithRule;
}

export function validatePedagogicalQrScan(params: {
  qrInput: string;
  colaborador: Colaborador;
  rooms: Room[];
  classes: ClassItem[];
  teachers: Teacher[];
  substitutions: TeacherSubstitution[];
  existingPontos: PontoRecord[];
  existingExecutions: PedagogicalExecution[];
  workSchedules?: WorkSchedule[];
  events?: SchoolCalendarEvent[];
  date: string;
  currentHHMM: string;
  classIdOverride?: string;
  settings?: PontoModuleSettings;
}): PedagogicalQrValidationResult {
  const settings = params.settings || DEFAULT_PONTO_SETTINGS;
  const parsed = parseClassroomQrPayload(params.qrInput);

  let room: Room | undefined;
  if (parsed.validFormat) {
    room = (params.rooms || []).find((r) => r.id === parsed.roomId);
    if (!room) {
      return {
        allowed: false,
        errorCode: 'SALA_NAO_ENCONTRADA',
        reason: 'Sala vinculada ao QR Code não existe no cadastro do GUIE.',
        isSubstitute: false,
      };
    }
    const normalizedRoom = ensureRoomQrToken(room);
    if (normalizedRoom.qrToken !== parsed.token) {
      return {
        allowed: false,
        errorCode: 'QR_INVALIDO',
        reason: 'Token do QR Code da sala inválido ou expirado (reemita a placa da sala).',
        room: normalizedRoom,
        isSubstitute: false,
      };
    }
    if (normalizedRoom.qrEnabled === false || normalizedRoom.active === false) {
      return {
        allowed: false,
        errorCode: 'SALA_DESATIVADA',
        reason: `A sala "${normalizedRoom.name}" está com QR Code pedagógico desativado.`,
        room: normalizedRoom,
        isSubstitute: false,
      };
    }
    room = normalizedRoom;
  } else {
    // Permite código curto direto se o token exato da sala foi digitado manualmente
    const cleanInput = String(params.qrInput || '').trim();
    room = (params.rooms || []).find((r) => ensureRoomQrToken(r).qrToken === cleanInput);
    if (!room) {
      return {
        allowed: false,
        errorCode: 'QR_INVALIDO',
        reason: 'QR Code não reconhecido como identificador oficial de sala do GUIE.',
        isSubstitute: false,
      };
    }
    room = ensureRoomQrToken(room);
    if (room.qrEnabled === false || room.active === false) {
      return {
        allowed: false,
        errorCode: 'SALA_DESATIVADA',
        reason: `A sala "${room.name}" está desativada para registro por QR Code.`,
        room,
        isSubstitute: false,
      };
    }
  }

  // Feriado / suspensão global
  const hol = isHolidayOrClosedDay(params.date, params.events || []);
  if (hol.isHoliday && hol.event?.suspendClasses) {
    return {
      allowed: false,
      errorCode: 'FERIADO_SUSPENSAO',
      reason: `Aulas suspensas na data (${hol.event.title}).`,
      room,
      isSubstitute: false,
    };
  }

  // Verificar funções habilitadas de docência ou substituição
  const resolved = resolveColaboradorFunctionsAndRules({
    colaborador: params.colaborador,
    workSchedules: params.workSchedules,
    settings,
  });
  const docFunctions = resolved.functions.filter((f) =>
    ['professor', 'instrutor', 'freelancer', 'coordenador', 'diretor'].includes(f.funcao.role)
  );
  const funcaoForAula = docFunctions[0] || resolved.functions[0];

  // Localizar turmas programadas para esta sala hoje
  const roomClassesToday = (params.classes || []).filter(
    (c) => classMatchesRoom(c, room!) && classRunsOnDate(c, params.date)
  );

  if (roomClassesToday.length === 0) {
    return {
      allowed: false,
      errorCode: 'SEM_AULA_PROGRAMADA',
      reason: `Nenhuma turma com aula programada hoje na ${room.name}.`,
      room,
      isSubstitute: false,
    };
  }

  const curMin = parseHHMMToMinutes(params.currentHHMM);
  const candidateClasses = params.classIdOverride
    ? roomClassesToday.filter((c) => c.id === params.classIdOverride)
    : roomClassesToday;

  if (candidateClasses.length === 0) {
    return {
      allowed: false,
      errorCode: 'SEM_AULA_PROGRAMADA',
      reason: `A turma selecionada não está programada na ${room.name} hoje.`,
      room,
      isSubstitute: false,
    };
  }

  // Avaliar janela horária e vínculo docente/substituto
  let timeMatchedButUnauthorized = false;
  let teacherMatchedButWrongTime = false;

  for (const cls of candidateClasses) {
    const win = parseClassTimeWindow(cls.scheduleTime);
    let withinWindow = true;
    if (curMin !== null && win.startMinutes !== null && win.endMinutes !== null) {
      const earlyLimit = win.startMinutes - settings.classQrEarlyMinutes;
      const lateLimit = win.endMinutes + settings.classQrLateMinutes;
      withinWindow = curMin >= earlyLimit && curMin <= lateLimit;
    }

    const teacherNameNorm = normalizeTextKey(params.colaborador.name);
    const linkedTeacher = (params.teachers || []).find(
      (t) => t.id === params.colaborador.teacherId || normalizeTextKey(t.name) === teacherNameNorm
    );
    const isRegularTeacher =
      (Boolean(params.colaborador.teacherId) && cls.teacherId === params.colaborador.teacherId) ||
      (Boolean(linkedTeacher) && cls.teacherId === linkedTeacher!.id) ||
      normalizeTextKey(cls.teacherName) === teacherNameNorm;

    const approvedSub = findActiveSubstitution({
      substitutions: params.substitutions || [],
      classId: cls.id,
      date: params.date,
      colaboradorId: params.colaborador.id,
      teacherId: linkedTeacher?.id || params.colaborador.teacherId,
      currentHHMM: params.currentHHMM,
    });

    if (!withinWindow) {
      if (isRegularTeacher || approvedSub) {
        teacherMatchedButWrongTime = true;
      }
      continue;
    }

    if (!isRegularTeacher && !approvedSub) {
      timeMatchedButUnauthorized = true;
      continue;
    }

    // Bloqueia abertura duplicada para a mesma turma hoje por qualquer execução aberta
    const alreadyOpenSameClass =
      (params.existingExecutions || []).some(
        (ex) => ex.classId === cls.id && ex.date === params.date && ex.status === 'aberta'
      ) ||
      (params.existingPontos || []).some(
        (p) =>
          p.classId === cls.id &&
          p.date === params.date &&
          p.status === 'em_andamento' &&
          (p.modality === 'pedagogico' || p.tipo === 'aula_turma')
      );

    if (alreadyOpenSameClass) {
      return {
        allowed: false,
        errorCode: 'AULA_JA_ABERTA',
        reason: `A turma "${cls.name}" já possui uma aula em andamento aberta hoje.`,
        room,
        classItem: cls,
        isSubstitute: Boolean(approvedSub),
        substitution: approvedSub,
      };
    }

    // Bloqueia professor tentando abrir duas aulas simultâneas
    const teacherAlreadyInClass = (params.existingExecutions || []).some(
      (ex) => ex.colaboradorId === params.colaborador.id && ex.date === params.date && ex.status === 'aberta'
    );
    if (teacherAlreadyInClass) {
      return {
        allowed: false,
        errorCode: 'AULA_JA_ABERTA',
        reason: 'Você já possui uma aula aberta em andamento. Encerre a aula anterior antes de abrir outra.',
        room,
        classItem: cls,
        isSubstitute: Boolean(approvedSub),
      };
    }

    return {
      allowed: true,
      room,
      classItem: cls,
      scheduledStartTime: win.startHHMM,
      scheduledEndTime: win.endHHMM,
      isSubstitute: Boolean(approvedSub && !isRegularTeacher),
      substitution: approvedSub,
      funcaoForAula,
    };
  }

  if (teacherMatchedButWrongTime) {
    return {
      allowed: false,
      errorCode: 'HORARIO_FORA_JANELA',
      reason: `Fora da janela permitida para abertura na ${room.name} (tolerância: ${settings.classQrEarlyMinutes}m antes / ${settings.classQrLateMinutes}m após).`,
      room,
      isSubstitute: false,
    };
  }

  if (timeMatchedButUnauthorized) {
    return {
      allowed: false,
      errorCode: 'PROFESSOR_NAO_AUTORIZADO',
      reason: `Você não é o professor titular nem possui substituição aprovada para a aula na ${room.name} neste horário.`,
      room,
      isSubstitute: false,
    };
  }

  return {
    allowed: false,
    errorCode: 'SEM_AULA_PROGRAMADA',
    reason: `Nenhuma aula compatível localizada na ${room.name} às ${params.currentHHMM}.`,
    room,
    isSubstitute: false,
  };
}

export function detectForgottenClosings(params: {
  pontos: PontoRecord[];
  executions: PedagogicalExecution[];
  nowDate: string;
  nowHHMM: string;
  graceMinutes?: number;
}): {
  pendingPontoIds: string[];
  pendingExecutionIds: string[];
} {
  const grace = params.graceMinutes ?? 30;
  const nowMin = parseHHMMToMinutes(params.nowHHMM);
  const pendingPontoIds: string[] = [];
  const pendingExecutionIds: string[] = [];

  for (const p of params.pontos || []) {
    if (p.status !== 'em_andamento') continue;
    if (p.date < params.nowDate) {
      pendingPontoIds.push(p.id);
      continue;
    }
    if (p.date === params.nowDate && p.expectedEndTime && nowMin !== null) {
      const expEnd = parseHHMMToMinutes(p.expectedEndTime);
      if (expEnd !== null && nowMin > expEnd + grace) {
        pendingPontoIds.push(p.id);
      }
    }
  }

  for (const ex of params.executions || []) {
    if (ex.status !== 'aberta') continue;
    if (ex.date < params.nowDate) {
      pendingExecutionIds.push(ex.id);
      continue;
    }
    if (ex.date === params.nowDate && ex.scheduledEndTime && nowMin !== null) {
      const expEnd = parseHHMMToMinutes(ex.scheduledEndTime);
      if (expEnd !== null && nowMin > expEnd + grace) {
        pendingExecutionIds.push(ex.id);
      }
    }
  }

  return { pendingPontoIds, pendingExecutionIds };
}

// =========================================================================
// DISPOSITIVOS AUTORIZADOS
// =========================================================================

export function detectClientDeviceMetadata(): {
  deviceFingerprint: string;
  deviceLabel: string;
  platform: DevicePlatform;
  browser: string;
  userAgent: string;
} {
  if (typeof navigator === 'undefined') {
    return {
      deviceFingerprint: 'node-test-device',
      deviceLabel: 'Ambiente Teste / Servidor',
      platform: 'linux',
      browser: 'Node/TSX',
      userAgent: 'Node',
    };
  }
  const ua = navigator.userAgent || '';
  const platformRaw = (navigator.platform || '').toLowerCase();
  let platform: DevicePlatform = 'web';
  if (/android/i.test(ua)) platform = 'android';
  else if (/iphone|ipad|ipod/i.test(ua)) platform = 'ios';
  else if (/win/i.test(platformRaw) || /windows/i.test(ua)) platform = 'windows';
  else if (/mac/i.test(platformRaw) || /macintosh/i.test(ua)) platform = 'macos';
  else if (/linux/i.test(platformRaw) || /linux/i.test(ua)) platform = 'linux';

  let browser = 'Navegador';
  if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (/safari/i.test(ua)) browser = 'Safari';

  const screenInfo =
    typeof window !== 'undefined' && window.screen
      ? `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}`
      : '0x0';
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const lang = navigator.language || '';
  const cores = (navigator as any).hardwareConcurrency || 0;

  let persistentDeviceSeed = '';
  try {
    const key = 'guie_ponto_device_seed_v1';
    persistentDeviceSeed = localStorage.getItem(key) || '';
    if (!persistentDeviceSeed) {
      persistentDeviceSeed = `DEV-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(key, persistentDeviceSeed);
    }
  } catch {
    persistentDeviceSeed = 'ephemeral';
  }

  const deviceFingerprint = deterministicChainHash(
    `${persistentDeviceSeed}|${platform}|${screenInfo}|${tz}|${lang}|${cores}`
  );

  return {
    deviceFingerprint,
    deviceLabel: `${browser} (${platform.toUpperCase()})`,
    platform,
    browser,
    userAgent: ua.slice(0, 240),
  };
}

export function validateAuthorizedDevice(params: {
  colaboradorId: string;
  deviceFingerprint: string;
  authorizedDevices: AuthorizedDevice[];
  requireAuthorizedDevice: boolean;
}): {
  authorized: boolean;
  device?: AuthorizedDevice;
  reason?: string;
} {
  const devicesForColab = (params.authorizedDevices || []).filter(
    (d) => d.colaboradorId === params.colaboradorId
  );
  const matchingActive = devicesForColab.find(
    (d) => d.deviceFingerprint === params.deviceFingerprint && d.status === 'ativo'
  );
  if (matchingActive) {
    return { authorized: true, device: matchingActive };
  }

  const matchingBlocked = devicesForColab.find(
    (d) => d.deviceFingerprint === params.deviceFingerprint && (d.status === 'bloqueado' || d.status === 'revogado')
  );
  if (matchingBlocked) {
    return {
      authorized: false,
      device: matchingBlocked,
      reason: `Este dispositivo (${matchingBlocked.deviceLabel}) foi ${
        matchingBlocked.status === 'revogado' ? 'revogado' : 'bloqueado'
      } pela administração.`,
    };
  }

  if (!params.requireAuthorizedDevice) {
    return { authorized: true };
  }

  return {
    authorized: false,
    reason:
      devicesForColab.some((d) => d.status === 'ativo')
        ? 'Você já possui outro dispositivo autorizado cadastrado. Solicite a troca de dispositivo ao gestor para usar este aparelho.'
        : 'Dispositivo não autorizado para marcação de ponto. Solicite o vínculo deste aparelho.',
  };
}

// =========================================================================
// APURAÇÃO MENSAL ISOLADA POR REGIME CONTRATUAL
// =========================================================================

export function computeMonthlyApurationForColaborador(params: {
  referenceMonth: string; // YYYY-MM
  colaborador: Colaborador;
  pontos: PontoRecord[];
  executions: PedagogicalExecution[];
  occurrences: PontoOccurrenceRecord[];
  workSchedules?: WorkSchedule[];
  events?: SchoolCalendarEvent[];
  settings?: PontoModuleSettings;
}): MonthlyPontoClosing {
  const {
    referenceMonth,
    colaborador,
    pontos,
    executions,
    occurrences,
    workSchedules = [],
    events = [],
    settings = DEFAULT_PONTO_SETTINGS,
  } = params;

  const colabPontos = (pontos || []).filter(
    (p) => p.colaboradorId === colaborador.id && String(p.date || '').startsWith(referenceMonth)
  );
  const distinctDates = Array.from(new Set(colabPontos.map((p) => p.date))).sort();

  const { functions } = resolveColaboradorFunctionsAndRules({
    colaborador,
    workSchedules,
    settings,
  });

  const isMulti = functions.length > 1;
  const primaryRegime: PontoRegimeIsolation = isMulti
    ? 'multi_funcao'
    : functions[0]?.regime || 'clt_mensalista';

  let registeredMinutes = 0;
  let workedMinutes = 0;
  let computableMinutes = 0;
  let remunerableMinutes = 0;
  let deficitMinutes = 0;
  let surplusMinutes = 0;
  let variableEstimatedAmount = 0;

  const remunerableByFnId = new Map<string, number>();
  const workedDaysByFnId = new Map<string, Set<string>>();

  for (const date of distinctDates) {
    const dayRes = consolidateMultiActivityDay({
      date,
      colaborador,
      records: colabPontos,
      workSchedules,
      events,
      settings,
    });
    registeredMinutes += dayRes.totalRegisteredMinutes;
    workedMinutes += dayRes.totalWorkedMinutes;
    computableMinutes += dayRes.totalComputableMinutes;
    remunerableMinutes += dayRes.totalRemunerableMinutes;
    deficitMinutes += dayRes.totalDeficitMinutes;
    surplusMinutes += dayRes.totalSurplusMinutes;

    for (const pf of dayRes.perFunction) {
      remunerableByFnId.set(pf.funcaoId, (remunerableByFnId.get(pf.funcaoId) || 0) + pf.remunerableMinutes);
      if (pf.workedMinutes > 0) {
        if (!workedDaysByFnId.has(pf.funcaoId)) workedDaysByFnId.set(pf.funcaoId, new Set());
        workedDaysByFnId.get(pf.funcaoId)!.add(date);
      }
    }
  }

  let fixedMensalAmount = 0;
  for (const f of functions) {
    const amt = Number(f.funcao.amount || 0);
    if (f.funcao.remunerationType === 'mensal' || f.funcao.remunerationType === 'pro_labore' || f.funcao.remunerationType === 'fixo_comissao' || f.funcao.remunerationType === 'fixo_fechamento') {
      fixedMensalAmount += amt;
    } else if (f.funcao.remunerationType === 'hora') {
      const remMins = remunerableByFnId.get(f.funcao.id) || 0;
      variableEstimatedAmount += (remMins / 60) * amt;
    } else if (f.funcao.remunerationType === 'diaria') {
      const daysCount = workedDaysByFnId.get(f.funcao.id)?.size || 0;
      variableEstimatedAmount += daysCount * amt;
    }
  }

  const pedagogicalClassesCount = (executions || []).filter(
    (ex) => ex.colaboradorId === colaborador.id && ex.date.startsWith(referenceMonth)
  ).length;

  const colabOccs = (occurrences || []).filter(
    (o) => o.colaboradorId === colaborador.id && o.date.startsWith(referenceMonth)
  );
  const authorizedOvertimeMinutes = colabOccs
    .filter((o) => o.type === 'hora_extra' && o.status === 'Aprovada')
    .reduce((sum, o) => sum + (o.minutesImpact || 0), 0);

  const pendingCount =
    colabPontos.filter((p) => p.status === 'em_andamento' || p.status === 'pendente_fechamento').length +
    colabOccs.filter((o) => o.status === 'Aberta' || o.status === 'Justificada').length;

  return {
    id: `cls-${referenceMonth}-${colaborador.id}`,
    referenceMonth,
    colaboradorId: colaborador.id,
    colaboradorNome: colaborador.name,
    regime: primaryRegime,
    registeredMinutes,
    workedMinutes,
    computableMinutes,
    remunerableMinutes,
    deficitMinutes,
    surplusMinutes,
    authorizedOvertimeMinutes,
    pedagogicalClassesCount,
    estimatedAmount: Number((fixedMensalAmount + variableEstimatedAmount).toFixed(2)),
    occurrencesCount: colabOccs.length,
    pendingCount,
    status: 'aberto',
  };
}
