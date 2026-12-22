import { Billet, Contract, Student, Transaction } from '../types';
import { getEnrollmentFeeStatusInfo } from './contractEngine';

export type BilletBehaviorTag =
  | 'pago_adiantado'
  | 'pago_em_dia'
  | 'pago_atrasado'
  | 'atrasado'
  | 'a_vencer';

export type PaymentHabitSeverity = 'excelente' | 'atencao' | 'alerta' | 'critico';
export type AbcClass = 'A' | 'B' | 'C';

export interface AnalyzedBilletEntry {
  billet: Billet;
  isEnrollment: boolean;
  dueDateIso: string;
  paidDateIso?: string;
  /** Negativo = adiantado; 0 = em dia; Positivo = dias de atraso (pago ou em aberto) */
  diffDays: number;
  behavior: BilletBehaviorTag;
  behaviorLabel: string;
}

export interface StudentPaymentProfile {
  studentId: string;
  studentName: string;
  studentCpf: string;
  studentPhone?: string;
  courseName: string;
  className: string;
  studentStatus?: Student['status'];
  /** Status oficial da taxa de matrícula */
  enrollmentStatus: 'Pago' | 'Agendado' | 'Pendente';
  enrollmentIsOverdue: boolean;
  enrollmentDueDate?: string;
  enrollmentPaidDate?: string;
  enrollmentPaymentMethod?: string;
  enrollmentAmount?: number;
  /** Totais e contadores */
  totalActiveCount: number;
  overdueCount: number;
  overdueAmount: number;
  openFutureCount: number;
  openFutureAmount: number;
  paidCount: number;
  paidEarlyCount: number;
  paidOnTimeCount: number;
  paidLateCount: number;
  totalPaidAmount: number;
  totalContractedAmount: number;
  /** Hábito em dias */
  avgOffsetDays: number;
  avgDelayDaysPaidLate: number;
  avgEarlyDays: number;
  lateRatePercent: number;
  /** Alertas de hábito */
  hasRecurringLateHabit: boolean;
  habitSeverity: PaymentHabitSeverity;
  habitBadgeLabel: string;
  habitAlertTitle: string;
  habitAlertMessage: string;
  recommendedAdvanceDays: number;
  /** Pontuação de pontualidade (0-100) e valor ponderado para Curva ABC */
  punctualityScore: number;
  punctualityPointsBreakdown: {
    base: number;
    earlyBonus: number;
    onTimeBonus: number;
    zeroLateBonus: number;
    paidLatePenalty: number;
    overduePenalty: number;
    enrollmentPenalty: number;
  };
  punctualityMultiplier: number;
  abcWeightedValue: number;
  /** Boletos */
  currentBillet: Billet | null;
  entries: AnalyzedBilletEntry[];
}

export interface ClientAbcEntry extends StudentPaymentProfile {
  abcClass: AbcClass;
  sharePercent: number;
  cumulativePercent: number;
  rank: number;
}

export interface ProductAbcEntry {
  key: string;
  name: string;
  category: 'Curso' | 'Material / Produto';
  unitsSold: number;
  paidRevenue: number;
  pendingRevenue: number;
  overdueRevenue: number;
  totalRevenue: number;
  avgTicket: number;
  sharePercent: number;
  cumulativePercent: number;
  abcClass: AbcClass;
  rank: number;
}

function normalizeIsoDate(raw?: string): string {
  if (!raw) return '';
  const cleaned = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(cleaned)) return cleaned.slice(0, 10);
  const br = cleaned.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const d = new Date(cleaned);
  if (!Number.isNaN(d.getTime())) return d.toISOString().split('T')[0];
  return '';
}

function diffDaysIso(fromIso: string, toIso: string): number {
  if (!fromIso || !toIso) return 0;
  const a = new Date(`${fromIso}T12:00:00`).getTime();
  const b = new Date(`${toIso}T12:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

export function isEnrollmentBillet(b: Billet): boolean {
  const idLower = (b.id || '').toLowerCase();
  const refLower = (b.referenceMonth || '').toLowerCase();
  return idLower.endsWith('-mat') || refLower.includes('matr');
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function analyzeStudentPaymentProfile(params: {
  studentId: string;
  student?: Student;
  allBillets: Billet[];
  contracts?: Contract[];
  referenceDate?: string;
}): StudentPaymentProfile {
  const todayStr = params.referenceDate || new Date().toISOString().split('T')[0];
  const student = params.student;
  const studentBillets = (params.allBillets || []).filter(
    (b) => b.studentId === params.studentId && b.status !== 'Cancelado'
  );
  const studentContract = (params.contracts || []).find(
    (c) => c.studentId === params.studentId && c.status !== 'Cancelado'
  );

  const enrollmentRaw = getEnrollmentFeeStatusInfo({
    enrollmentPaymentStatus: student?.enrollmentPaymentStatus || studentContract?.enrollmentPaymentStatus,
    enrollmentDueDate:
      student?.enrollmentDueDate || studentContract?.enrollmentDueDate || student?.enrollmentDate,
    enrollmentDate: student?.enrollmentDate,
    studentBillets,
    referenceDate: todayStr,
  });

  const matBillet = studentBillets.find((b) => isEnrollmentBillet(b));

  const entries: AnalyzedBilletEntry[] = studentBillets
    .map((b): AnalyzedBilletEntry => {
      const dueDateIso = normalizeIsoDate(b.dueDate);
      const paidDateIso = normalizeIsoDate(b.paidDate || b.paymentDate);
      const isMat = isEnrollmentBillet(b);

      if (b.status === 'Pago') {
        const offset = dueDateIso && paidDateIso ? diffDaysIso(dueDateIso, paidDateIso) : 0;
        if (offset < 0) {
          return {
            billet: b,
            isEnrollment: isMat,
            dueDateIso,
            paidDateIso: paidDateIso || undefined,
            diffDays: offset,
            behavior: 'pago_adiantado',
            behaviorLabel: `Adiantado (${Math.abs(offset)}d antes)`,
          };
        }
        if (offset === 0) {
          return {
            billet: b,
            isEnrollment: isMat,
            dueDateIso,
            paidDateIso: paidDateIso || undefined,
            diffDays: 0,
            behavior: 'pago_em_dia',
            behaviorLabel: 'Pago em dia',
          };
        }
        return {
          billet: b,
          isEnrollment: isMat,
          dueDateIso,
          paidDateIso: paidDateIso || undefined,
          diffDays: offset,
          behavior: 'pago_atrasado',
          behaviorLabel: `Pago com atraso (+${offset}d)`,
        };
      }

      const isLate = b.status === 'Vencido' || (Boolean(dueDateIso) && dueDateIso < todayStr);
      if (isLate) {
        const daysLate = dueDateIso ? Math.max(1, diffDaysIso(dueDateIso, todayStr)) : 1;
        return {
          billet: b,
          isEnrollment: isMat,
          dueDateIso,
          diffDays: daysLate,
          behavior: 'atrasado',
          behaviorLabel: `Em atraso (${daysLate}d)`,
        };
      }

      const daysUntil = dueDateIso ? diffDaysIso(todayStr, dueDateIso) : 0;
      return {
        billet: b,
        isEnrollment: isMat,
        dueDateIso,
        diffDays: -daysUntil,
        behavior: 'a_vencer',
        behaviorLabel: daysUntil === 0 ? 'Vence hoje' : `Vence em ${daysUntil}d`,
      };
    })
    .sort((a, b) => (a.dueDateIso || '').localeCompare(b.dueDateIso || ''));

  const overdueEntries = entries.filter((e) => e.behavior === 'atrasado');
  const openFutureEntries = entries.filter((e) => e.behavior === 'a_vencer');
  const paidEntries = entries.filter(
    (e) =>
      e.behavior === 'pago_adiantado' ||
      e.behavior === 'pago_em_dia' ||
      e.behavior === 'pago_atrasado'
  );
  const paidEarlyEntries = entries.filter((e) => e.behavior === 'pago_adiantado');
  const paidOnTimeEntries = entries.filter((e) => e.behavior === 'pago_em_dia');
  const paidLateEntries = entries.filter((e) => e.behavior === 'pago_atrasado');

  const overdueCount = overdueEntries.length;
  const overdueAmount = overdueEntries.reduce((s, e) => s + (e.billet.amount || 0), 0);
  const openFutureCount = openFutureEntries.length;
  const openFutureAmount = openFutureEntries.reduce((s, e) => s + (e.billet.amount || 0), 0);
  const paidCount = paidEntries.length;
  const paidEarlyCount = paidEarlyEntries.length;
  const paidOnTimeCount = paidOnTimeEntries.length;
  const paidLateCount = paidLateEntries.length;

  const totalPaidAmount = paidEntries.reduce(
    (s, e) => s + (e.billet.paidAmount || e.billet.amount || 0),
    0
  );
  const totalContractedAmount = entries.reduce((s, e) => s + (e.billet.amount || 0), 0);

  const avgOffsetDays =
    paidEntries.length > 0
      ? Math.round((paidEntries.reduce((s, e) => s + e.diffDays, 0) / paidEntries.length) * 10) / 10
      : 0;
  const avgDelayDaysPaidLate =
    paidLateEntries.length > 0
      ? Math.round(
          (paidLateEntries.reduce((s, e) => s + e.diffDays, 0) / paidLateEntries.length) * 10
        ) / 10
      : 0;
  const avgEarlyDays =
    paidEarlyEntries.length > 0
      ? Math.round(
          (paidEarlyEntries.reduce((s, e) => s + Math.abs(e.diffDays), 0) /
            paidEarlyEntries.length) *
            10
        ) / 10
      : 0;

  const denominator = paidCount + overdueCount;
  const lateRatePercent =
    denominator > 0 ? Math.round(((paidLateCount + overdueCount) / denominator) * 100) : 0;

  const hasRecurringLateHabit =
    paidLateCount >= 2 ||
    (paidCount >= 2 && paidLateCount / paidCount >= 0.5) ||
    (overdueCount >= 1 && paidLateCount >= 1);

  let habitSeverity: PaymentHabitSeverity = 'excelente';
  let habitBadgeLabel = 'Bom pagador';
  let habitAlertTitle = 'Pagamento regular';
  let habitAlertMessage = 'Sem histórico de atrasos até o momento.';
  let recommendedAdvanceDays = 3;

  if (overdueCount >= 2) {
    habitSeverity = 'critico';
    habitBadgeLabel = `${overdueCount} boletos atrasados`;
    habitAlertTitle = `Inadimplência ativa: ${overdueCount} boletos em aberto`;
    habitAlertMessage = hasRecurringLateHabit
      ? `Há ${overdueCount} mensalidades vencidas (R$ ${overdueAmount.toFixed(
          2
        )}) e padrão recorrente de pagamento após o vencimento (média +${avgDelayDaysPaidLate}d). Priorize contato imediato e cobrança preventiva.`
      : `Existem ${overdueCount} mensalidades vencidas totalizando R$ ${overdueAmount.toFixed(
          2
        )}. Entre em contato para negociar a regularização.`;
    recommendedAdvanceDays = 10;
  } else if (overdueCount === 1) {
    habitSeverity = hasRecurringLateHabit ? 'critico' : 'alerta';
    habitBadgeLabel = hasRecurringLateHabit ? '1 atraso · Recorrente' : '1 boleto atrasado';
    habitAlertTitle = hasRecurringLateHabit
      ? 'Atraso ativo com histórico recorrente'
      : '1 boleto vencido em aberto';
    habitAlertMessage = hasRecurringLateHabit
      ? `Além do boleto em aberto (R$ ${overdueAmount.toFixed(
          2
        )}), o cliente já pagou ${paidLateCount}x após o vencimento (média +${avgDelayDaysPaidLate}d). Vale cobrar com antecedência nos próximos meses.`
      : `Há 1 boleto vencido em aberto (R$ ${overdueAmount.toFixed(
          2
        )}). Envie um lembrete amigável para regularização.`;
    recommendedAdvanceDays = 7;
  } else if (hasRecurringLateHabit) {
    habitSeverity = 'alerta';
    habitBadgeLabel = 'Costuma pagar atrasado';
    habitAlertTitle = 'Alerta preventivo: hábito de atraso recorrente';
    habitAlertMessage = `Apesar de não ter boletos abertos hoje, este cliente pagou ${paidLateCount} de ${paidCount} mensalidades após o vencimento (média de +${avgDelayDaysPaidLate} dias). Recomenda-se cobrar com ${Math.max(
      5,
      Math.min(10, Math.ceil(avgDelayDaysPaidLate) + 2)
    )} dias de antecedência.`;
    recommendedAdvanceDays = Math.max(5, Math.min(10, Math.ceil(avgDelayDaysPaidLate) + 2));
  } else if (enrollmentRaw.isOverdue) {
    habitSeverity = 'alerta';
    habitBadgeLabel = 'Matrícula vencida';
    habitAlertTitle = 'Taxa de matrícula fora do prazo';
    habitAlertMessage =
      'A taxa de matrícula ainda consta como pendente após a data prevista de pagamento.';
    recommendedAdvanceDays = 5;
  } else if (paidLateCount === 1) {
    habitSeverity = 'atencao';
    habitBadgeLabel = '1 atraso pontual';
    habitAlertTitle = 'Atenção leve';
    habitAlertMessage = `Apenas 1 pagamento feito após o vencimento (+${avgDelayDaysPaidLate}d). Monitore o próximo vencimento.`;
    recommendedAdvanceDays = 4;
  } else if (paidEarlyCount > 0 && paidLateCount === 0) {
    habitSeverity = 'excelente';
    habitBadgeLabel =
      avgEarlyDays >= 1 ? `Adiantado (-${avgEarlyDays}d)` : 'Adiantado / Exemplar';
    habitAlertTitle = 'Cliente exemplar (soma pontos na Curva ABC)';
    habitAlertMessage = `Pagou ${paidEarlyCount} mensalidade(s) adiantada(s) e ${paidOnTimeCount} em dia, sem nenhum atraso.`;
    recommendedAdvanceDays = 0;
  } else if (paidOnTimeCount > 0) {
    habitSeverity = 'excelente';
    habitBadgeLabel = 'Em dia';
    habitAlertTitle = 'Pontualidade confirmada (soma pontos na Curva ABC)';
    habitAlertMessage = `${paidOnTimeCount} mensalidade(s) quitada(s) rigorosamente em dia.`;
    recommendedAdvanceDays = 2;
  } else {
    habitSeverity = 'excelente';
    habitBadgeLabel = 'Sem histórico';
    habitAlertTitle = 'Cliente novo / sem pagamentos liquidados';
    habitAlertMessage = 'Ainda não há pagamentos encerrados para formar padrão de comportamento.';
    recommendedAdvanceDays = 3;
  }

  // Pontuação de Pontualidade (0 a 100)
  const base = 65;
  const earlyBonus = Math.min(24, paidEarlyCount * 6);
  const onTimeBonus = Math.min(18, paidOnTimeCount * 3);
  const zeroLateBonus =
    paidCount >= 2 && paidLateCount === 0 && overdueCount === 0 ? 10 : 0;
  const paidLatePenalty =
    paidLateCount > 0
      ? Math.min(35, paidLateCount * 6 + Math.max(0, avgDelayDaysPaidLate - 3) * 0.6)
      : 0;
  const overduePenalty = Math.min(50, overdueCount * 16);
  const enrollmentPenalty = enrollmentRaw.isOverdue ? 10 : 0;

  const punctualityScore = Math.round(
    clamp(
      base +
        earlyBonus +
        onTimeBonus +
        zeroLateBonus -
        paidLatePenalty -
        overduePenalty -
        enrollmentPenalty,
      0,
      100
    )
  );

  // Multiplicador aplicado à receita para ranquear na Curva ABC de Clientes
  // Pagadores exemplares ganham até +35% de peso; inadimplentes recorrentes perdem até -35%
  const punctualityMultiplier =
    Math.round((0.65 + (punctualityScore / 100) * 0.7) * 100) / 100;

  const revenueBase =
    totalPaidAmount > 0 ? totalPaidAmount : totalContractedAmount * 0.45;
  const abcWeightedValue = Math.round(revenueBase * punctualityMultiplier * 100) / 100;

  // Boleto atual (prioriza mais antigo em atraso -> próximo a vencer -> último pago)
  const currentBillet =
    overdueEntries[0]?.billet ||
    openFutureEntries[0]?.billet ||
    entries[entries.length - 1]?.billet ||
    null;

  const refBillet = studentBillets[0];

  return {
    studentId: params.studentId,
    studentName: student?.name || refBillet?.studentName || 'Aluno',
    studentCpf: student?.cpf || refBillet?.studentCpf || '',
    studentPhone: student?.parent?.phone || student?.phone || '',
    courseName: student?.courseName || refBillet?.courseName || '',
    className: student?.className || refBillet?.className || '',
    studentStatus: student?.status,
    enrollmentStatus: enrollmentRaw.effectiveStatus,
    enrollmentIsOverdue: enrollmentRaw.isOverdue,
    enrollmentDueDate: enrollmentRaw.dueDate || undefined,
    enrollmentPaidDate:
      normalizeIsoDate(matBillet?.paidDate || matBillet?.paymentDate) ||
      student?.enrollmentPaidDate ||
      undefined,
    enrollmentPaymentMethod:
      student?.enrollmentPaymentMethod ||
      studentContract?.enrollmentPaymentMethod ||
      matBillet?.paymentMethod ||
      undefined,
    enrollmentAmount: matBillet?.amount ?? studentContract?.enrollmentFee ?? student?.enrollmentFee,
    totalActiveCount: entries.length,
    overdueCount,
    overdueAmount,
    openFutureCount,
    openFutureAmount,
    paidCount,
    paidEarlyCount,
    paidOnTimeCount,
    paidLateCount,
    totalPaidAmount,
    totalContractedAmount,
    avgOffsetDays,
    avgDelayDaysPaidLate,
    avgEarlyDays,
    lateRatePercent,
    hasRecurringLateHabit,
    habitSeverity,
    habitBadgeLabel,
    habitAlertTitle,
    habitAlertMessage,
    recommendedAdvanceDays,
    punctualityScore,
    punctualityPointsBreakdown: {
      base,
      earlyBonus,
      onTimeBonus,
      zeroLateBonus,
      paidLatePenalty: Math.round(paidLatePenalty),
      overduePenalty: Math.round(overduePenalty),
      enrollmentPenalty,
    },
    punctualityMultiplier,
    abcWeightedValue,
    currentBillet,
    entries,
  };
}

function classifyAbc(cumulativePercentBefore: number): AbcClass {
  if (cumulativePercentBefore < 80) return 'A';
  if (cumulativePercentBefore < 95) return 'B';
  return 'C';
}

export function computeClientsAbcCurve(params: {
  students: Student[];
  billets: Billet[];
  contracts: Contract[];
  referenceDate?: string;
}): {
  items: ClientAbcEntry[];
  summary: {
    totalClients: number;
    totalWeightedValue: number;
    totalPaidRevenue: number;
    totalOverdueAmount: number;
    totalOverdueBillets: number;
    recurringLateClientsCount: number;
    enrollmentOverdueCount: number;
    avgPunctualityScore: number;
    classA: { count: number; value: number; sharePct: number };
    classB: { count: number; value: number; sharePct: number };
    classC: { count: number; value: number; sharePct: number };
  };
} {
  const studentMap = new Map<string, Student>();
  (params.students || []).forEach((s) => studentMap.set(s.id, s));

  const idSet = new Set<string>();
  (params.billets || []).forEach((b) => {
    if (b.studentId && b.status !== 'Cancelado') idSet.add(b.studentId);
  });
  (params.students || []).forEach((s) => {
    if (s.status !== 'Cancelado') idSet.add(s.id);
  });

  const profiles = Array.from(idSet)
    .map((id) =>
      analyzeStudentPaymentProfile({
        studentId: id,
        student: studentMap.get(id),
        allBillets: params.billets || [],
        contracts: params.contracts || [],
        referenceDate: params.referenceDate,
      })
    )
    .filter((p) => p.totalActiveCount > 0 || p.studentStatus === 'Ativo')
    .sort((a, b) => b.abcWeightedValue - a.abcWeightedValue || b.punctualityScore - a.punctualityScore);

  const totalWeightedValue = profiles.reduce((s, p) => s + p.abcWeightedValue, 0);
  let cumulative = 0;

  const items: ClientAbcEntry[] = profiles.map((p, idx) => {
    const sharePercent =
      totalWeightedValue > 0
        ? Math.round((p.abcWeightedValue / totalWeightedValue) * 1000) / 10
        : 0;
    const abcClass = totalWeightedValue > 0 ? classifyAbc(cumulative) : 'C';
    cumulative = Math.min(100, cumulative + sharePercent);
    return {
      ...p,
      abcClass,
      sharePercent,
      cumulativePercent: Math.round(cumulative * 10) / 10,
      rank: idx + 1,
    };
  });

  const buildBucket = (cls: AbcClass) => {
    const subset = items.filter((i) => i.abcClass === cls);
    const value = subset.reduce((s, i) => s + i.abcWeightedValue, 0);
    return {
      count: subset.length,
      value,
      sharePct:
        totalWeightedValue > 0 ? Math.round((value / totalWeightedValue) * 1000) / 10 : 0,
    };
  };

  return {
    items,
    summary: {
      totalClients: items.length,
      totalWeightedValue,
      totalPaidRevenue: items.reduce((s, i) => s + i.totalPaidAmount, 0),
      totalOverdueAmount: items.reduce((s, i) => s + i.overdueAmount, 0),
      totalOverdueBillets: items.reduce((s, i) => s + i.overdueCount, 0),
      recurringLateClientsCount: items.filter((i) => i.hasRecurringLateHabit).length,
      enrollmentOverdueCount: items.filter((i) => i.enrollmentIsOverdue).length,
      avgPunctualityScore:
        items.length > 0
          ? Math.round(items.reduce((s, i) => s + i.punctualityScore, 0) / items.length)
          : 0,
      classA: buildBucket('A'),
      classB: buildBucket('B'),
      classC: buildBucket('C'),
    },
  };
}

export function computeProductsAbcCurve(params: {
  billets: Billet[];
  transactions: Transaction[];
  referenceDate?: string;
}): {
  items: ProductAbcEntry[];
  summary: {
    totalProducts: number;
    totalRevenue: number;
    totalPaidRevenue: number;
    coursesCount: number;
    materialsCount: number;
    classA: { count: number; value: number; sharePct: number };
    classB: { count: number; value: number; sharePct: number };
    classC: { count: number; value: number; sharePct: number };
  };
} {
  const todayStr = params.referenceDate || new Date().toISOString().split('T')[0];
  const map = new Map<
    string,
    {
      key: string;
      name: string;
      category: 'Curso' | 'Material / Produto';
      studentIds: Set<string>;
      txCount: number;
      paidRevenue: number;
      pendingRevenue: number;
      overdueRevenue: number;
    }
  >();

  // 1) Cursos via boletos ativos
  for (const b of params.billets || []) {
    if (b.status === 'Cancelado') continue;
    const courseName = (b.courseName || 'Curso não especificado').trim();
    const key = `curso:${courseName.toLowerCase()}`;
    const cur = map.get(key) || {
      key,
      name: courseName,
      category: 'Curso',
      studentIds: new Set<string>(),
      txCount: 0,
      paidRevenue: 0,
      pendingRevenue: 0,
      overdueRevenue: 0,
    };
    if (b.studentId) cur.studentIds.add(b.studentId);
    cur.txCount += 1;
    const dueIso = normalizeIsoDate(b.dueDate);
    if (b.status === 'Pago') {
      cur.paidRevenue += b.paidAmount || b.amount || 0;
    } else if (b.status === 'Vencido' || (Boolean(dueIso) && dueIso < todayStr)) {
      cur.overdueRevenue += b.amount || 0;
    } else {
      cur.pendingRevenue += b.amount || 0;
    }
    map.set(key, cur);
  }

  // 2) Materiais / Produtos vendidos via transações de receita (exceto Mensalidades que já estão nos boletos)
  for (const t of params.transactions || []) {
    if (t.type !== 'receita') continue;
    const cat = (t.category || '').trim();
    if (cat === 'Mensalidades') continue;
    const isMaterialOrSale =
      cat === 'Material Didático' ||
      cat === 'Venda de Material' ||
      (t.description || '').toLowerCase().includes('venda') ||
      (t.description || '').toLowerCase().includes('apostila') ||
      (t.description || '').toLowerCase().includes('livro') ||
      (t.description || '').toLowerCase().includes('uniforme') ||
      (t.description || '').toLowerCase().includes('camiseta') ||
      (t.description || '').toLowerCase().includes('kit');

    const label = isMaterialOrSale
      ? (t.description || cat || 'Material / Produto')
          .replace(/\s*-\s*[^-]+$/, '') // remove trailing " - Nome do Aluno"
          .trim() || cat || 'Material / Produto'
      : cat || 'Outras Receitas';

    const key = `prod:${label.toLowerCase()}`;
    const cur = map.get(key) || {
      key,
      name: label,
      category: 'Material / Produto',
      studentIds: new Set<string>(),
      txCount: 0,
      paidRevenue: 0,
      pendingRevenue: 0,
      overdueRevenue: 0,
    };
    cur.txCount += 1;
    if (t.status === 'Pendente') cur.pendingRevenue += t.amount || 0;
    else cur.paidRevenue += t.amount || 0;
    map.set(key, cur);
  }

  const rawList = Array.from(map.values())
    .map((entry) => {
      const totalRevenue = entry.paidRevenue + entry.pendingRevenue + entry.overdueRevenue;
      const unitsSold =
        entry.category === 'Curso' ? Math.max(1, entry.studentIds.size) : Math.max(1, entry.txCount);
      return {
        key: entry.key,
        name: entry.name,
        category: entry.category,
        unitsSold,
        paidRevenue: Math.round(entry.paidRevenue * 100) / 100,
        pendingRevenue: Math.round(entry.pendingRevenue * 100) / 100,
        overdueRevenue: Math.round(entry.overdueRevenue * 100) / 100,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        avgTicket: Math.round((totalRevenue / unitsSold) * 100) / 100,
      };
    })
    .filter((i) => i.totalRevenue > 0)
    .sort((a, b) => b.totalRevenue - a.totalRevenue);

  const totalRevenue = rawList.reduce((s, i) => s + i.totalRevenue, 0);
  let cumulative = 0;

  const items: ProductAbcEntry[] = rawList.map((entry, idx) => {
    const sharePercent =
      totalRevenue > 0 ? Math.round((entry.totalRevenue / totalRevenue) * 1000) / 10 : 0;
    const abcClass = totalRevenue > 0 ? classifyAbc(cumulative) : 'C';
    cumulative = Math.min(100, cumulative + sharePercent);
    return {
      ...entry,
      sharePercent,
      cumulativePercent: Math.round(cumulative * 10) / 10,
      abcClass,
      rank: idx + 1,
    };
  });

  const buildBucket = (cls: AbcClass) => {
    const subset = items.filter((i) => i.abcClass === cls);
    const value = subset.reduce((s, i) => s + i.totalRevenue, 0);
    return {
      count: subset.length,
      value,
      sharePct: totalRevenue > 0 ? Math.round((value / totalRevenue) * 1000) / 10 : 0,
    };
  };

  return {
    items,
    summary: {
      totalProducts: items.length,
      totalRevenue,
      totalPaidRevenue: items.reduce((s, i) => s + i.paidRevenue, 0),
      coursesCount: items.filter((i) => i.category === 'Curso').length,
      materialsCount: items.filter((i) => i.category === 'Material / Produto').length,
      classA: buildBucket('A'),
      classB: buildBucket('B'),
      classC: buildBucket('C'),
    },
  };
}

export function buildWhatsappCollectionUrl(params: {
  phone?: string;
  studentName: string;
  message: string;
}): string | null {
  const digits = String(params.phone || '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  const full = digits.startsWith('55') ? digits : `55${digits}`;
  return `https://wa.me/${full}?text=${encodeURIComponent(params.message)}`;
}
