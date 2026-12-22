import {
  AttendanceRecord,
  Billet,
  ClassItem,
  Colaborador,
  Contract,
  CourseAssignment,
  DocumentRequest,
  FinancialAccount,
  GradeRecord,
  GuieTask,
  Lead,
  LessonLog,
  OcorrenciaRH,
  PedagogicalAlertAck,
  PedagogicalLessonPlan,
  PedagogicalOccurrence,
  PedagogicalPpiDocument,
  PontoAdjustmentRequest,
  PreEnrollment,
  SchoolCalendarEvent,
  SchoolInfo,
  Student,
  StudentSubmission,
  Transaction,
  UserAccount,
  UserProfile,
} from '../types';
import { formatBRL, formatDateBRL, getEnrollmentFeeStatusInfo } from './contractEngine';
import { resolveEffectiveGradingConfig } from './gradingConfig';
import { isTaskOverdue } from './taskEngine';
import { computePedagogicalCompliance } from './pedagogicalComplianceEngine';

export type DiagnosticDomain = 'financeiro' | 'pedagogico' | 'secretaria' | 'ouvidoria_rh';
export type DiagnosticSeverity = 'critico' | 'atencao' | 'info';

export type DeepNavEntityType =
  | 'student_details'
  | 'student_edit'
  | 'billet'
  | 'contract'
  | 'contract_addendum';

export interface DeepNavTarget {
  route: string;
  subTab?: string | number;
  entityType?: DeepNavEntityType;
  entityId?: string;
  entityName?: string;
  label?: string;
}

export interface OperationalDiagnosticItem {
  id: string;
  domain: DiagnosticDomain;
  severity: DiagnosticSeverity;
  title: string;
  summary: string;
  count: number;
  metricValue?: string;
  route: string;
  subTab?: string | number;
  entityTarget?: DeepNavTarget;
  actionLabel: string;
  suggestedAction: string;
  aiPrompt: string;
}

export interface DiagnosticStoreInput {
  schoolInfo: SchoolInfo;
  students: Student[];
  classes: ClassItem[];
  preEnrollments: PreEnrollment[];
  billets: Billet[];
  transactions: Transaction[];
  financialAccounts: FinancialAccount[];
  contracts: Contract[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  documentRequests: DocumentRequest[];
  leads: Lead[];
  occurrences: PedagogicalOccurrence[];
  submissions: StudentSubmission[];
  colaboradores: Colaborador[];
  ocorrenciasRH: OcorrenciaRH[];
  pontoAdjustments: PontoAdjustmentRequest[];
  userAccounts: UserAccount[];
  events: SchoolCalendarEvent[];
  tasks?: GuieTask[];
  lessonLogs?: LessonLog[];
  assignments?: CourseAssignment[];
  ppiDocuments?: PedagogicalPpiDocument[];
  lessonPlans?: PedagogicalLessonPlan[];
  pedagogicalAlertAcks?: PedagogicalAlertAck[];
}

const DOMAIN_LABELS: Record<DiagnosticDomain, string> = {
  financeiro: 'Financeiro',
  pedagogico: 'Pedagógico',
  secretaria: 'Secretaria',
  ouvidoria_rh: 'Ouvidoria & RH',
};

export function getDiagnosticDomainLabel(domain: DiagnosticDomain): string {
  return DOMAIN_LABELS[domain];
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function normalizeIsoDate(raw?: string): string {
  return String(raw || '').trim().slice(0, 10);
}

export function buildSchoolDiagnostics(
  data: DiagnosticStoreInput,
  currentUser: UserProfile,
  allowedRoutes: string[]
): OperationalDiagnosticItem[] {
  const items: OperationalDiagnosticItem[] = [];
  const todayIso = getTodayIso();
  const plus5DaysIso = addDaysIso(todayIso, 5);
  const canAccess = (route: string) => allowedRoutes.includes(route);

  const activeStudents = (data.students || []).filter(
    (s) => s.status === 'Ativo' || s.status === 'Suspenso'
  );
  const billetsByStudentId = new Map<string, Billet[]>();
  (data.billets || []).forEach((b) => {
    const arr = billetsByStudentId.get(b.studentId) || [];
    arr.push(b);
    billetsByStudentId.set(b.studentId, arr);
  });

  // ============================================================================
  // 1. FINANCEIRO
  // ============================================================================
  if (canAccess('/adm') || canAccess('/financeiro')) {
    const overdueBillets = (data.billets || []).filter((b) => {
      if (b.status === 'Cancelado' || b.status === 'Pago') return false;
      const due = normalizeIsoDate(b.dueDate);
      return b.status === 'Vencido' || (b.status === 'Aberto' && Boolean(due) && due < todayIso);
    });

    if (overdueBillets.length > 0) {
      const totalOverdue = overdueBillets.reduce((acc, b) => acc + Number(b.amount || 0), 0);
      const uniqueStudents = Array.from(new Set(overdueBillets.map((b) => b.studentName))).slice(0, 3);
      items.push({
        id: 'diag-fin-overdue-billets',
        domain: 'financeiro',
        severity: 'critico',
        title: `${overdueBillets.length} boleto(s) em atraso (Inadimplência)`,
        summary: `Total vencido de ${formatBRL(totalOverdue)}. Alunos: ${uniqueStudents.join(', ')}${
          overdueBillets.length > 3 ? ' e outros' : ''
        }.`,
        count: overdueBillets.length,
        metricValue: formatBRL(totalOverdue),
        route: '/adm',
        subTab: 4,
        entityTarget:
          overdueBillets.length === 1
            ? {
                route: '/adm',
                subTab: 4,
                entityType: 'billet',
                entityId: overdueBillets[0].id,
                entityName: overdueBillets[0].studentName,
              }
            : { route: '/adm', subTab: 4 },
        actionLabel: 'Cobrar / Baixar Boletos',
        suggestedAction:
          'Revisar boletos vencidos, enviar lembrete de cobrança ou registrar baixa de pagamento recebido.',
        aiPrompt:
          'Liste os boletos vencidos com valores e alunos, e sugira quem devo cobrar ou dar baixa primeiro.',
      });
    }

    const upcomingBillets = (data.billets || []).filter((b) => {
      if (b.status !== 'Aberto') return false;
      const due = normalizeIsoDate(b.dueDate);
      return Boolean(due) && due >= todayIso && due <= plus5DaysIso;
    });

    if (upcomingBillets.length > 0) {
      const totalUpcoming = upcomingBillets.reduce((acc, b) => acc + Number(b.amount || 0), 0);
      items.push({
        id: 'diag-fin-upcoming-billets',
        domain: 'financeiro',
        severity: 'info',
        title: `${upcomingBillets.length} boleto(s) vencendo nos próximos 5 dias`,
        summary: `Montante previsto de ${formatBRL(totalUpcoming)} até ${formatDateBRL(plus5DaysIso)}.`,
        count: upcomingBillets.length,
        metricValue: formatBRL(totalUpcoming),
        route: '/adm',
        subTab: 4,
        actionLabel: 'Ver Vencimentos',
        suggestedAction: 'Acompanhar compensação bancária ou enviar lembrete preventivo de pontualidade.',
        aiPrompt: 'Quais boletos vencem nos próximos 5 dias?',
      });
    }

    const overdueEnrollments = activeStudents.filter((st) => {
      const info = getEnrollmentFeeStatusInfo({
        enrollmentPaymentStatus: st.enrollmentPaymentStatus,
        enrollmentDueDate: st.enrollmentDueDate || st.enrollmentDate,
        enrollmentDate: st.enrollmentDate,
        studentBillets: billetsByStudentId.get(st.id) || [],
      });
      return info.isOverdue;
    });

    if (overdueEnrollments.length > 0) {
      const totalMat = overdueEnrollments.reduce((acc, s) => acc + Number(s.enrollmentFee || 0), 0);
      items.push({
        id: 'diag-fin-overdue-enrollments',
        domain: 'financeiro',
        severity: 'critico',
        title: `${overdueEnrollments.length} matrícula(s) agendada(s) com prazo vencido`,
        summary: `Taxa agendada expirou para ${overdueEnrollments
          .slice(0, 3)
          .map((s) => s.name)
          .join(', ')}.`,
        count: overdueEnrollments.length,
        metricValue: totalMat > 0 ? formatBRL(totalMat) : undefined,
        route: '/secretaria',
        subTab: 1,
        entityTarget:
          overdueEnrollments.length === 1
            ? {
                route: '/secretaria',
                subTab: 1,
                entityType: 'student_edit',
                entityId: overdueEnrollments[0].id,
                entityName: overdueEnrollments[0].name,
              }
            : undefined,
        actionLabel: 'Regularizar Matrículas',
        suggestedAction:
          'Confirmar se a taxa de matrícula foi paga na ficha do aluno (aba Contratual) ou reagendar o vencimento.',
        aiPrompt:
          'Mostre os alunos com matrícula agendada vencida e me ajude a regularizar a situação.',
      });
    }

    const pendingExpenses = (data.transactions || []).filter(
      (t) => t.type === 'despesa' && t.status === 'Pendente'
    );
    const overdueExpenses = pendingExpenses.filter((t) => {
      const dt = normalizeIsoDate(t.date);
      return Boolean(dt) && dt <= todayIso;
    });

    if (overdueExpenses.length > 0) {
      const totalExp = overdueExpenses.reduce((acc, t) => acc + Number(t.amount || 0), 0);
      items.push({
        id: 'diag-fin-overdue-payables',
        domain: 'financeiro',
        severity: 'critico',
        title: `${overdueExpenses.length} conta(s) a pagar vencida(s) ou vencendo hoje`,
        summary: `Total de ${formatBRL(totalExp)} em despesas pendentes (${overdueExpenses
          .slice(0, 2)
          .map((e) => e.description)
          .join(', ')}).`,
        count: overdueExpenses.length,
        metricValue: formatBRL(totalExp),
        route: '/adm',
        subTab: 3,
        actionLabel: 'Abrir Fluxo Financeiro',
        suggestedAction: 'Confirmar pagamentos no Fluxo Financeiro ou verificar disponibilidade de caixa.',
        aiPrompt: 'Quais contas a pagar ou despesas estão vencidas ou pendentes hoje?',
      });
    } else if (pendingExpenses.length > 0) {
      const totalExp = pendingExpenses.reduce((acc, t) => acc + Number(t.amount || 0), 0);
      items.push({
        id: 'diag-fin-pending-payables',
        domain: 'financeiro',
        severity: 'atencao',
        title: `${pendingExpenses.length} despesa(s) programada(s) em aberto`,
        summary: `Compromissos financeiros pendentes somando ${formatBRL(totalExp)}.`,
        count: pendingExpenses.length,
        metricValue: formatBRL(totalExp),
        route: '/adm',
        subTab: 3,
        actionLabel: 'Ver Contas a Pagar',
        suggestedAction: 'Programar liquidação conforme vencimentos no caixa.',
        aiPrompt: 'Resuma todas as despesas pendentes no fluxo financeiro.',
      });
    }

    const negativeAccounts = (data.financialAccounts || []).filter(
      (a) => a.type !== 'cartao_credito' && Number(a.saldo ?? a.initialBalance ?? 0) < 0
    );
    if (negativeAccounts.length > 0) {
      const lowestBal = Math.min(
        ...negativeAccounts.map((a) => Number(a.saldo ?? a.initialBalance ?? 0))
      );
      items.push({
        id: 'diag-fin-negative-accounts',
        domain: 'financeiro',
        severity: 'critico',
        title: `${negativeAccounts.length} conta(s) bancária(s) com saldo negativo`,
        summary: `Conta(s): ${negativeAccounts
          .map((a) => a.label || a.name || a.nome || 'Conta')
          .join(', ')}.`,
        count: negativeAccounts.length,
        metricValue: formatBRL(lowestBal),
        route: '/adm',
        subTab: 6,
        actionLabel: 'Verificar Contas',
        suggestedAction: 'Conciliar extratos bancários e cobrir saldo devedor para evitar encargos.',
        aiPrompt: 'Qual conta bancária está negativa e qual é a liquidez atual da escola?',
      });
    }

    const unsignedContracts = (data.contracts || []).filter(
      (c) => c.status === 'Pendente' && !c.manualSigned
    );
    if (unsignedContracts.length > 0) {
      items.push({
        id: 'diag-fin-pending-contracts',
        domain: 'financeiro',
        severity: 'atencao',
        title: `${unsignedContracts.length} contrato(s) aguardando assinatura`,
        summary: `Contratos pendentes de assinatura eletrônica ou presencial (${unsignedContracts
          .slice(0, 3)
          .map((c) => c.studentName)
          .join(', ')}).`,
        count: unsignedContracts.length,
        route: '/adm',
        subTab: 2,
        entityTarget:
          unsignedContracts.length === 1
            ? {
                route: '/adm',
                subTab: 2,
                entityType: 'contract',
                entityId: unsignedContracts[0].id,
                entityName: unsignedContracts[0].studentName,
              }
            : undefined,
        actionLabel: 'Gerenciar Contratos',
        suggestedAction: 'Enviar link de assinatura GUIE SIGN ou registrar assinatura presencial.',
        aiPrompt: 'Quais contratos ainda estão pendentes de assinatura?',
      });
    }
  }

  // ============================================================================
  // 2. PEDAGÓGICO
  // ============================================================================
  if (canAccess('/professores') || canAccess('/secretaria')) {
    const classMap = new Map((data.classes || []).map((c) => [c.id, c]));
    const lowGradeStudentsMap = new Map<
      string,
      { studentId: string; studentName: string; detail: string; avg: number }
    >();

    (data.grades || []).forEach((g) => {
      const cls = classMap.get(g.classId);
      const passing = resolveEffectiveGradingConfig(cls, data.schoolInfo).config.passingAverage;
      if (
        g.status === 'Recuperação' ||
        g.status === 'Reprovado' ||
        Number(g.finalAverage || 0) < passing
      ) {
        const existing = lowGradeStudentsMap.get(g.studentId);
        if (!existing || g.finalAverage < existing.avg) {
          lowGradeStudentsMap.set(g.studentId, {
            studentId: g.studentId,
            studentName: g.studentName,
            detail: `${g.moduleName || g.courseName || 'Módulo'} (${Number(g.finalAverage || 0).toFixed(1)})`,
            avg: Number(g.finalAverage || 0),
          });
        }
      }
    });

    activeStudents.forEach((st) => {
      (st.enrolledModules || []).forEach((m) => {
        if (m.status === 'Recuperação' || m.status === 'Reprovado') {
          if (!lowGradeStudentsMap.has(st.id)) {
            lowGradeStudentsMap.set(st.id, {
              studentId: st.id,
              studentName: st.name,
              detail: `${m.moduleName} (${m.status})`,
              avg: Number(m.finalGrade ?? 0),
            });
          }
        }
      });
    });

    if (lowGradeStudentsMap.size > 0) {
      const list = Array.from(lowGradeStudentsMap.values());
      items.push({
        id: 'diag-ped-low-grades',
        domain: 'pedagogico',
        severity: 'atencao',
        title: `${list.length} aluno(s) com baixo desempenho ou em recuperação`,
        summary: `${list
          .slice(0, 3)
          .map((x) => `${x.studentName}: ${x.detail}`)
          .join(' • ')}.`,
        count: list.length,
        metricValue: `${list.length} aluno(s)`,
        route: canAccess('/professores') ? '/professores' : '/secretaria',
        subTab: canAccess('/professores') ? 1 : 1,
        actionLabel: 'Analisar Notas',
        suggestedAction:
          'Agendar reforço pedagógico, notificar responsáveis e registrar acompanhamento no diário.',
        aiPrompt:
          'Quais alunos estão com notas baixas, em recuperação ou reprovados e o que devo fazer?',
      });
    }

    // Attendance < 75%
    const attendanceStats = new Map<
      string,
      { studentName: string; present: number; total: number }
    >();
    (data.attendance || []).forEach((rec) => {
      (rec.entries || []).forEach((entry) => {
        const cur = attendanceStats.get(entry.studentId) || {
          studentName: entry.studentName,
          present: 0,
          total: 0,
        };
        cur.total += 1;
        if (entry.status === 'P' || entry.status === 'FJ') cur.present += 1;
        attendanceStats.set(entry.studentId, cur);
      });
    });

    const activeIdSet = new Set(activeStudents.map((s) => s.id));
    const lowAttendanceList: Array<{ studentId: string; studentName: string; pct: number }> = [];
    attendanceStats.forEach((stat, studentId) => {
      if (!activeIdSet.has(studentId) || stat.total < 2) return;
      const pct = Math.round((stat.present / stat.total) * 100);
      if (pct < 75) {
        lowAttendanceList.push({ studentId, studentName: stat.studentName, pct });
      }
    });

    if (lowAttendanceList.length > 0) {
      lowAttendanceList.sort((a, b) => a.pct - b.pct);
      items.push({
        id: 'diag-ped-low-attendance',
        domain: 'pedagogico',
        severity: 'critico',
        title: `${lowAttendanceList.length} aluno(s) com frequência abaixo de 75%`,
        summary: `Risco de evasão/reprovação: ${lowAttendanceList
          .slice(0, 3)
          .map((x) => `${x.studentName} (${x.pct}%)`)
          .join(', ')}.`,
        count: lowAttendanceList.length,
        metricValue: `${lowAttendanceList[0].pct}% mín.`,
        route: canAccess('/professores') ? '/professores' : '/secretaria',
        subTab: 1,
        actionLabel: 'Verificar Frequência',
        suggestedAction:
          'Contatar aluno ou responsável para entender faltas e evitar evasão ou trancamento.',
        aiPrompt:
          'Liste os alunos com frequência abaixo de 75% para eu entrar em contato com a família.',
      });
    }

    const pendingSubmissions = (data.submissions || []).filter((s) => s.status === 'Pendente');
    if (pendingSubmissions.length > 0 && canAccess('/professores')) {
      items.push({
        id: 'diag-ped-pending-submissions',
        domain: 'pedagogico',
        severity: 'info',
        title: `${pendingSubmissions.length} atividade(s) aguardando correção docente`,
        summary: `Entregas pendentes na Central de Correções (${pendingSubmissions
          .slice(0, 2)
          .map((s) => s.studentName)
          .join(', ')}).`,
        count: pendingSubmissions.length,
        route: '/professores',
        subTab: 3,
        actionLabel: 'Corrigir Entregas',
        suggestedAction: 'Avaliar entregas dos alunos para atualizar notas e feedback no Portal.',
        aiPrompt: 'Quais atividades dos alunos estão aguardando correção dos professores?',
      });
    }

    // Conformidade pedagógica (chamada no mesmo dia, diário, notas +7d, exercícios vencidos, PPI/Planos)
    const comp = computePedagogicalCompliance({
      schoolInfo: data.schoolInfo,
      classes: data.classes || [],
      students: data.students || [],
      events: data.events || [],
      attendance: data.attendance || [],
      lessonLogs: data.lessonLogs || [],
      grades: data.grades || [],
      assignments: data.assignments || [],
      submissions: data.submissions || [],
      occurrences: data.occurrences || [],
      ppiDocuments: data.ppiDocuments || [],
      lessonPlans: data.lessonPlans || [],
      alertAcks: data.pedagogicalAlertAcks || [],
    });

    const missingAttAlerts = comp.teacherAlerts.filter((a) => a.category === 'chamada');
    if (missingAttAlerts.length > 0 && canAccess('/professores')) {
      items.push({
        id: 'diag-ped-missing-attendance',
        domain: 'pedagogico',
        severity: 'critico',
        title: `${missingAttAlerts.length} turma(s) com chamada não marcada`,
        summary: missingAttAlerts
          .slice(0, 3)
          .map((a) => a.className || a.title)
          .join(', '),
        count: missingAttAlerts.length,
        metricValue: `${comp.summary.missingAttendanceCount} aula(s)`,
        route: '/professores',
        subTab: 6,
        actionLabel: 'Abrir Pendências',
        suggestedAction: 'Lançar chamada no mesmo dia da aula (feriados e fechamentos já são ignorados).',
        aiPrompt: 'Quais turmas estão com chamada em atraso?',
      });
    }

    const incompleteDiaryAlerts = comp.complianceAlerts.filter((a) => a.category === 'diario');
    if (incompleteDiaryAlerts.length > 0 && canAccess('/professores')) {
      items.push({
        id: 'diag-ped-incomplete-diary',
        domain: 'pedagogico',
        severity: 'atencao',
        title: `${incompleteDiaryAlerts.length} turma(s) com diário de classe incompleto`,
        summary: `${comp.summary.incompleteDiaryCount} aula(s) com chamada lançada sem tema ou resumo.`,
        count: incompleteDiaryAlerts.length,
        route: '/professores',
        subTab: 6,
        actionLabel: 'Ver Diários',
        suggestedAction: 'Completar tema ministrado e resumo pedagógico no diário de classe.',
        aiPrompt: 'Quais diários de classe estão incompletos?',
      });
    }

    const overdueGradeAlerts = comp.teacherAlerts.filter((a) => a.category === 'notas');
    if (overdueGradeAlerts.length > 0 && canAccess('/professores')) {
      items.push({
        id: 'diag-ped-overdue-grades',
        domain: 'pedagogico',
        severity: 'critico',
        title: `${overdueGradeAlerts.length} atividade(s) com notas vencidas (+7 dias)`,
        summary: overdueGradeAlerts
          .slice(0, 2)
          .map((a) => a.title)
          .join(' · '),
        count: overdueGradeAlerts.length,
        route: '/professores',
        subTab: 6,
        actionLabel: 'Cobrar Notas',
        suggestedAction: 'Corrigir entregas e lançar notas no boletim dentro do prazo de 7 dias.',
        aiPrompt: 'Quais atividades estão com notas atrasadas há mais de 7 dias?',
      });
    }

    const overdueExerciseAlerts = comp.studentAlerts.filter((a) => a.category === 'exercicio_aluno');
    if (overdueExerciseAlerts.length > 0 && canAccess('/professores')) {
      items.push({
        id: 'diag-ped-overdue-student-ex',
        domain: 'pedagogico',
        severity: 'atencao',
        title: `${overdueExerciseAlerts.length} exercício(s) de aluno em atraso`,
        summary: overdueExerciseAlerts
          .slice(0, 2)
          .map((a) => `${a.studentName || 'Aluno'} (${a.metaLabel || 'atraso'})`)
          .join(', '),
        count: overdueExerciseAlerts.length,
        route: '/professores',
        subTab: 6,
        actionLabel: 'Avisar Alunos',
        suggestedAction: 'Notificar os alunos/responsáveis via WhatsApp direto pela Central de Pendências.',
        aiPrompt: 'Quais alunos estão com exercícios atrasados?',
      });
    }

    const docComplianceCount =
      comp.summary.nonCompliantDocsCount + comp.summary.awaitingReviewDocsCount;
    if (docComplianceCount > 0 && canAccess('/professores')) {
      items.push({
        id: 'diag-ped-docs-compliance',
        domain: 'pedagogico',
        severity: comp.summary.nonCompliantDocsCount > 0 ? 'atencao' : 'info',
        title: `${docComplianceCount} documento(s) pedagógico(s) para revisão ou ajuste`,
        summary: `${comp.summary.nonCompliantDocsCount} inconforme(s) · ${comp.summary.awaitingReviewDocsCount} aguardando aprovação (PPI, planos e exercícios).`,
        count: docComplianceCount,
        route: '/professores',
        subTab: 7,
        actionLabel: 'Revisar Docs',
        suggestedAction: 'Conferir checklist de conformidade dos PPIs, planos de aula e exercícios.',
        aiPrompt: 'Quais documentos pedagógicos estão fora de conformidade ou aguardando aprovação?',
      });
    }
  }

  // ============================================================================
  // 3. SECRETARIA & COMERCIAL
  // ============================================================================
  if (canAccess('/secretaria')) {
    const pendingDocs = (data.documentRequests || []).filter(
      (d) => d.status === 'Pendente' || d.status === 'Processando'
    );
    if (pendingDocs.length > 0) {
      items.push({
        id: 'diag-sec-document-requests',
        domain: 'secretaria',
        severity: 'atencao',
        title: `${pendingDocs.length} pedido(s) de documento por alunos`,
        summary: `Solicitações em aberto: ${pendingDocs
          .slice(0, 3)
          .map((d) => `${d.studentName} (${d.docType})`)
          .join(', ')}.`,
        count: pendingDocs.length,
        route: '/secretaria',
        subTab: 7,
        actionLabel: 'Emitir Documentos',
        suggestedAction:
          'Gerar declaração/histórico na Secretaria Digital e marcar como Disponível ou Entregue.',
        aiPrompt: 'Quais documentos os alunos solicitaram e estão pendentes na Secretaria?',
      });
    }

    const pendingPre = (data.preEnrollments || []).filter((p) => p.status === 'Pendente');
    if (pendingPre.length > 0) {
      items.push({
        id: 'diag-sec-pre-enrollments',
        domain: 'secretaria',
        severity: 'atencao',
        title: `${pendingPre.length} pré-matrícula(s) aguardando efetivação`,
        summary: `Interessados recentes: ${pendingPre
          .slice(0, 3)
          .map((p) => `${p.studentName} (${p.courseName})`)
          .join(', ')}.`,
        count: pendingPre.length,
        route: '/secretaria',
        subTab: 3,
        actionLabel: 'Converter Matrículas',
        suggestedAction:
          'Entrar em contato e converter o cadastro em matrícula definitiva em uma turma.',
        aiPrompt: 'Mostre as pré-matrículas pendentes e me leve para atendê-las.',
      });
    }

    const incompleteStudents = activeStudents.filter((s) => {
      const cpfDigits = String(s.cpf || '').replace(/\D/g, '');
      const phoneDigits = String(s.phone || '').replace(/\D/g, '');
      return cpfDigits.length !== 11 || phoneDigits.length < 10;
    });
    if (incompleteStudents.length > 0) {
      items.push({
        id: 'diag-sec-incomplete-students',
        domain: 'secretaria',
        severity: 'info',
        title: `${incompleteStudents.length} ficha(s) com CPF ou telefone incompleto`,
        summary: `Necessário para contrato e boletos: ${incompleteStudents
          .slice(0, 3)
          .map((s) => s.name)
          .join(', ')}.`,
        count: incompleteStudents.length,
        route: '/secretaria',
        subTab: 1,
        actionLabel: 'Atualizar Fichas',
        suggestedAction: 'Completar CPF, telefone e endereço na ficha do aluno.',
        aiPrompt: 'Quais alunos estão com cadastro incompleto (CPF ou telefone faltando)?',
      });
    }
  }

  if (canAccess('/comercial')) {
    const overdueLeads = (data.leads || []).filter(
      (l) =>
        l.statusLead !== 'excluido' &&
        l.stage !== 'matriculado' &&
        l.stage !== 'perdido' &&
        Boolean(l.nextFollowUpDate) &&
        normalizeIsoDate(l.nextFollowUpDate) <= todayIso
    );
    if (overdueLeads.length > 0) {
      items.push({
        id: 'diag-com-followup-leads',
        domain: 'secretaria',
        severity: 'atencao',
        title: `${overdueLeads.length} lead(s) com follow-up vencido no CRM`,
        summary: `Retornos agendados pendentes para ${overdueLeads
          .slice(0, 3)
          .map((l) => l.name)
          .join(', ')}.`,
        count: overdueLeads.length,
        route: '/comercial',
        actionLabel: 'Abrir Funil Comercial',
        suggestedAction: 'Fazer contato comercial hoje e atualizar o estágio no funil.',
        aiPrompt: 'Quais leads comerciais têm retorno agendado para hoje ou em atraso?',
      });
    }
  }

  // ============================================================================
  // 4. OUVIDORIA, OCORRÊNCIAS & RH
  // ============================================================================
  if (canAccess('/professores') || canAccess('/secretaria')) {
    const alertOccurrences = (data.occurrences || []).filter(
      (o) =>
        o.severity === 'alta' ||
        o.severity === 'média' ||
        o.type === 'Advertência' ||
        o.type === 'Dificuldade de Aprendizagem' ||
        o.type === 'Atendimento aos Pais'
    );
    if (alertOccurrences.length > 0) {
      const hasHigh = alertOccurrences.some((o) => o.severity === 'alta');
      items.push({
        id: 'diag-ouv-pedagogical-occurrences',
        domain: 'ouvidoria_rh',
        severity: hasHigh ? 'critico' : 'atencao',
        title: `${alertOccurrences.length} ocorrência(s) / relato(s) pedagógico(s)`,
        summary: `Último registro: ${alertOccurrences[0].studentName} — ${alertOccurrences[0].title} (${alertOccurrences[0].type}).`,
        count: alertOccurrences.length,
        route: canAccess('/professores') ? '/professores' : '/secretaria',
        subTab: canAccess('/professores') ? 5 : 0,
        actionLabel: 'Ver Ocorrências',
        suggestedAction:
          'Avaliar reclamações ou atendimentos aos pais, alinhar com o docente e registrar retorno.',
        aiPrompt:
          'Quais reclamações, atendimentos aos pais ou ocorrências pedagógicas precisam da minha atenção?',
      });
    }
  }

  if (canAccess('/rh')) {
    const pendingRhOcc = (data.ocorrenciasRH || []).filter((o) => o.status === 'Pendente');
    if (pendingRhOcc.length > 0) {
      items.push({
        id: 'diag-rh-pending-occurrences',
        domain: 'ouvidoria_rh',
        severity: 'atencao',
        title: `${pendingRhOcc.length} ocorrência(s) de RH / equipe pendente(s)`,
        summary: `${pendingRhOcc
          .slice(0, 3)
          .map((o) => `${o.colaboradorNome} (${o.type})`)
          .join(', ')}.`,
        count: pendingRhOcc.length,
        route: '/rh',
        subTab: 'ocorrencias',
        actionLabel: 'Tratar no RH',
        suggestedAction: 'Analisar justificativas/atestados ou faltas e aprovar ou recusar no RH.',
        aiPrompt: 'Quais ocorrências da equipe e professores estão pendentes no RH?',
      });
    }

    const pendingPontos = (data.pontoAdjustments || []).filter((p) => p.status === 'Pendente');
    if (pendingPontos.length > 0) {
      items.push({
        id: 'diag-rh-ponto-adjustments',
        domain: 'ouvidoria_rh',
        severity: 'atencao',
        title: `${pendingPontos.length} ajuste(s) de ponto aguardando revisão`,
        summary: `Solicitado por: ${pendingPontos
          .slice(0, 3)
          .map((p) => p.colaboradorNome)
          .join(', ')}.`,
        count: pendingPontos.length,
        route: '/rh',
        subTab: 'pontos',
        actionLabel: 'Revisar Pontos',
        suggestedAction: 'Conferir horários e aprovar/recusar ajustes no Espelho de Ponto.',
        aiPrompt: 'Mostre os pedidos de ajuste de ponto pendentes dos colaboradores.',
      });
    }
  }

  if (
    (currentUser.role === 'master' || currentUser.role === 'socio' || currentUser.role === 'diretor') &&
    canAccess('/configuracoes')
  ) {
    const pendingUsers = (data.userAccounts || []).filter((u) => u.status === 'pendente');
    if (pendingUsers.length > 0) {
      items.push({
        id: 'diag-rh-pending-users',
        domain: 'ouvidoria_rh',
        severity: 'atencao',
        title: `${pendingUsers.length} acesso(s) de usuário aguardando aprovação`,
        summary: `Solicitações de primeiro acesso: ${pendingUsers
          .slice(0, 3)
          .map((u) => u.name)
          .join(', ')}.`,
        count: pendingUsers.length,
        route: '/configuracoes',
        subTab: 'acessos',
        actionLabel: 'Aprovar Acessos',
        suggestedAction: 'Revisar cargo/permissões e aprovar ou recusar os novos cadastros.',
        aiPrompt: 'Quem pediu acesso ao sistema e está aguardando aprovação?',
      });
    }
  }

  if (canAccess('/tarefas') && Array.isArray(data.tasks) && data.tasks.length > 0) {
    const overdueTasks = data.tasks.filter((t) => isTaskOverdue(t));
    if (overdueTasks.length > 0) {
      items.push({
        id: 'diag-tasks-overdue',
        domain: 'secretaria',
        severity: 'atencao',
        title: `${overdueTasks.length} tarefa(s) em atraso no GUIE Tasks`,
        summary: `Entregas vencidas: ${overdueTasks
          .slice(0, 3)
          .map((t) => `${t.code ? `${t.code} ` : ''}${t.title}`)
          .join(', ')}.`,
        count: overdueTasks.length,
        route: '/tarefas',
        actionLabel: 'Abrir GUIE Tasks',
        suggestedAction: 'Revisar responsáveis, subtarefas pendentes e replanejar prazos no Kanban ou Gantt.',
        aiPrompt: 'Quais tarefas do GUIE Tasks estão atrasadas e de quais departamentos são?',
      });
    }
  }

  const severityOrder: Record<DiagnosticSeverity, number> = { critico: 0, atencao: 1, info: 2 };
  return items.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
}

export function buildAiAgentContextSnapshot(
  data: DiagnosticStoreInput,
  diagnostics: OperationalDiagnosticItem[],
  currentUser: UserProfile,
  allowedRoutes: string[],
  currentRoute: string
) {
  const todayIso = getTodayIso();
  const activeStudents = (data.students || []).filter(
    (s) => s.status === 'Ativo' || s.status === 'Suspenso'
  );

  const overdueBillets = (data.billets || [])
    .filter((b) => b.status === 'Vencido' || (b.status === 'Aberto' && normalizeIsoDate(b.dueDate) < todayIso))
    .slice(0, 25);

  const openBillets = (data.billets || [])
    .filter((b) => b.status === 'Aberto')
    .slice(0, 20);

  const pendingPayables = (data.transactions || [])
    .filter((t) => t.type === 'despesa' && t.status === 'Pendente')
    .slice(0, 20);

  const pendingDocs = (data.documentRequests || [])
    .filter((d) => d.status === 'Pendente' || d.status === 'Processando')
    .slice(0, 20);

  const pendingPre = (data.preEnrollments || [])
    .filter((p) => p.status === 'Pendente' || p.status === 'Em Contato')
    .slice(0, 15);

  const classMap = new Map((data.classes || []).map((c) => [c.id, c]));
  const lowGrades = (data.grades || [])
    .filter((g) => {
      const cls = classMap.get(g.classId);
      const passing = resolveEffectiveGradingConfig(cls, data.schoolInfo).config.passingAverage;
      return (
        g.status === 'Recuperação' ||
        g.status === 'Reprovado' ||
        Number(g.finalAverage || 0) < passing
      );
    })
    .slice(0, 20)
    .map((g) => ({
      studentId: g.studentId,
      studentName: g.studentName,
      moduleName: g.moduleName || g.courseName,
      finalAverage: g.finalAverage,
      status: g.status,
    }));

  const attendanceMap = new Map<string, { studentName: string; present: number; total: number }>();
  (data.attendance || []).forEach((rec) => {
    (rec.entries || []).forEach((e) => {
      const cur = attendanceMap.get(e.studentId) || {
        studentName: e.studentName,
        present: 0,
        total: 0,
      };
      cur.total += 1;
      if (e.status === 'P' || e.status === 'FJ') cur.present += 1;
      attendanceMap.set(e.studentId, cur);
    });
  });
  const lowAttendance: Array<{ studentId: string; studentName: string; attendancePct: number }> = [];
  attendanceMap.forEach((v, k) => {
    if (v.total >= 2) {
      const pct = Math.round((v.present / v.total) * 100);
      if (pct < 75) lowAttendance.push({ studentId: k, studentName: v.studentName, attendancePct: pct });
    }
  });

  return {
    todayIso,
    currentRoute,
    user: {
      name: currentUser.name,
      role: currentUser.role,
      allowedRoutes,
    },
    school: {
      name: data.schoolInfo?.name,
      city: data.schoolInfo?.city,
      directorName: data.schoolInfo?.directorName,
    },
    summary: {
      activeStudents: activeStudents.length,
      totalClasses: (data.classes || []).length,
      overdueBilletsCount: overdueBillets.length,
      overdueBilletsAmount: overdueBillets.reduce((s, b) => s + Number(b.amount || 0), 0),
      openBilletsCount: (data.billets || []).filter((b) => b.status === 'Aberto').length,
      pendingPayablesCount: pendingPayables.length,
      pendingDocumentsCount: pendingDocs.length,
      pendingPreEnrollmentsCount: pendingPre.length,
      lowGradesCount: lowGrades.length,
      lowAttendanceCount: lowAttendance.length,
      pedagogicalOccurrencesCount: (data.occurrences || []).length,
      pendingRhOccurrencesCount: (data.ocorrenciasRH || []).filter((o) => o.status === 'Pendente').length,
      pendingPontoAdjustmentsCount: (data.pontoAdjustments || []).filter((p) => p.status === 'Pendente').length,
      openTasksCount: (data.tasks || []).filter((t) => t.status !== 'concluida').length,
      overdueTasksCount: (data.tasks || []).filter((t) => isTaskOverdue(t)).length,
    },
    diagnostics: diagnostics.slice(0, 15).map((d) => ({
      id: d.id,
      domain: d.domain,
      severity: d.severity,
      title: d.title,
      summary: d.summary,
      route: d.route,
      subTab: d.subTab,
      suggestedAction: d.suggestedAction,
    })),
    students: activeStudents.slice(0, 60).map((s) => ({
      id: s.id,
      name: s.name,
      className: s.className,
      courseName: s.courseName,
      status: s.status,
      monthlyFee: s.monthlyFee,
      enrollmentPaymentStatus: s.enrollmentPaymentStatus,
      enrollmentDueDate: s.enrollmentDueDate,
      phone: s.phone,
      parentName: s.parent?.name,
    })),
    overdueBillets: overdueBillets.map((b) => ({
      id: b.id,
      billetNumber: b.billetNumber,
      studentId: b.studentId,
      studentName: b.studentName,
      amount: b.amount,
      dueDate: b.dueDate,
      referenceMonth: b.referenceMonth,
      status: b.status,
    })),
    upcomingOpenBillets: openBillets.map((b) => ({
      id: b.id,
      billetNumber: b.billetNumber,
      studentId: b.studentId,
      studentName: b.studentName,
      amount: b.amount,
      dueDate: b.dueDate,
      referenceMonth: b.referenceMonth,
    })),
    pendingPayables: pendingPayables.map((t) => ({
      id: t.id,
      description: t.description,
      category: t.category,
      amount: t.amount,
      date: t.date,
    })),
    financialAccounts: (data.financialAccounts || []).map((a) => ({
      id: a.id,
      name: a.label || a.name || a.nome,
      type: a.type,
      balance: a.saldo ?? a.initialBalance ?? 0,
    })),
    pendingDocuments: pendingDocs,
    pendingPreEnrollments: pendingPre,
    lowGrades,
    lowAttendance: lowAttendance.slice(0, 20),
    occurrences: (data.occurrences || []).slice(0, 15).map((o) => ({
      id: o.id,
      studentId: o.studentId,
      studentName: o.studentName,
      classId: o.classId,
      className: o.className,
      date: o.date,
      type: o.type,
      severity: o.severity,
      title: o.title,
      description: o.description,
    })),
    pendingRhOccurrences: (data.ocorrenciasRH || [])
      .filter((o) => o.status === 'Pendente')
      .slice(0, 12),
    pendingPontoAdjustments: (data.pontoAdjustments || [])
      .filter((p) => p.status === 'Pendente')
      .slice(0, 12),
    contracts: (data.contracts || []).slice(0, 35).map((c) => ({
      id: c.id,
      contractNumber: c.contractNumber,
      studentId: c.studentId,
      studentName: c.studentName,
      status: c.status,
      endDate: c.endDate,
      totalAmount: c.totalAmount,
      installments: c.installments,
      addendumsCount: c.addendums?.length || 0,
    })),
    activeClasses: (data.classes || []).slice(0, 25).map((c) => ({
      id: c.id,
      name: c.name,
      courseName: c.courseName,
      teacherName: c.teacherName,
      scheduleDays: c.scheduleDays,
      scheduleTime: c.scheduleTime,
      enrolledCount: c.enrolledStudentIds?.length || 0,
      maxCapacity: c.maxCapacity,
    })),
  };
}
