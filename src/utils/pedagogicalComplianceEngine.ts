import type {
  AttendanceRecord,
  ClassItem,
  Colaborador,
  CourseAssignment,
  GradeRecord,
  LessonLog,
  NotificationItem,
  PedagogicalAlertAck,
  PedagogicalAlertItem,
  PedagogicalLessonPlan,
  PedagogicalOccurrence,
  PedagogicalPpiDocument,
  SchoolCalendarEvent,
  SchoolInfo,
  Student,
  StudentSubmission,
  Teacher,
  UserProfile,
} from '../types';
import { resolveEffectiveGradingConfig } from './gradingConfig';

export interface PedagogicalComplianceInput {
  schoolInfo?: SchoolInfo;
  classes: ClassItem[];
  students: Student[];
  teachers?: Teacher[];
  colaboradores?: Colaborador[];
  events?: SchoolCalendarEvent[];
  attendance: AttendanceRecord[];
  lessonLogs: LessonLog[];
  grades: GradeRecord[];
  assignments: CourseAssignment[];
  submissions: StudentSubmission[];
  occurrences: PedagogicalOccurrence[];
  ppiDocuments?: PedagogicalPpiDocument[];
  lessonPlans?: PedagogicalLessonPlan[];
  alertAcks?: PedagogicalAlertAck[];
  now?: Date;
}

const WEEKDAY_INDEX_TO_KEYS: Record<number, string[]> = {
  0: ['dom', 'domingo'],
  1: ['seg', 'segunda'],
  2: ['ter', 'terca', 'terça'],
  3: ['qua', 'quarta'],
  4: ['qui', 'quinta'],
  5: ['sex', 'sexta'],
  6: ['sab', 'sáb', 'sabado', 'sábado'],
};

const isClosureEvent = (ev: SchoolCalendarEvent) =>
  ev.type === 'feriado' || ev.type === 'fechamento' || ev.type === 'cancelado';

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatBrDate(iso?: string): string {
  if (!iso) return '—';
  const clean = iso.slice(0, 10);
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function diffDays(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso.slice(0, 10)}T12:00:00`).getTime();
  const b = new Date(`${toIso.slice(0, 10)}T12:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

function extractEndMinutes(scheduleTime?: string): number | null {
  if (!scheduleTime) return null;
  const matches = String(scheduleTime).match(/(\d{1,2})[:h](\d{2})?/g);
  if (!matches || matches.length === 0) return null;
  const target = matches.length >= 2 ? matches[matches.length - 1] : matches[0];
  const parts = target.split(/[:h]/);
  const hh = Number(parts[0]);
  const mm = Number(parts[1] || 0);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  return hh * 60 + mm;
}

function classMeetsOnDate(cls: ClassItem, dateObj: Date, iso: string): boolean {
  if (cls.status === 'Encerrada') return false;
  if (cls.startDate && iso < cls.startDate.slice(0, 10)) return false;
  if (cls.endDate && iso > cls.endDate.slice(0, 10)) return false;
  const keys = WEEKDAY_INDEX_TO_KEYS[dateObj.getDay()] || [];
  return (cls.scheduleDays || []).some((day) => {
    const norm = String(day || '').toLowerCase().trim();
    return keys.some((k) => norm.includes(k));
  });
}

function isClassCancelledOnDate(
  cls: ClassItem,
  iso: string,
  events: SchoolCalendarEvent[]
): boolean {
  return events.some((ev) => {
    if (!isClosureEvent(ev)) return false;
    const matchesDate =
      ev.date.slice(0, 10) === iso ||
      (ev.endDate && ev.date.slice(0, 10) <= iso && iso <= ev.endDate.slice(0, 10));
    if (!matchesDate) return false;
    if (!ev.classId) return ev.suspendClasses !== false;
    return ev.classId === cls.id;
  });
}

export function normalizePhoneForWhatsApp(raw?: string): string | null {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

export function buildPedagogicalWhatsAppUrl(phone?: string, message?: string): string | null {
  const normalized = normalizePhoneForWhatsApp(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message || '')}`;
}

export function evaluatePpiCompliance(doc: Partial<PedagogicalPpiDocument>): {
  missing: string[];
  isComplete: boolean;
} {
  const missing: string[] = [];
  if (!doc.studentId?.trim()) missing.push('Aluno vinculado');
  if (!doc.classId?.trim()) missing.push('Turma vinculada');
  if (!doc.objectives?.trim() || doc.objectives.trim().length < 10) {
    missing.push('Objetivos pedagógicos');
  }
  if (!doc.needsAndAdaptations?.trim()) missing.push('Necessidades / adaptações');
  if (!doc.strategies?.trim() || doc.strategies.trim().length < 10) {
    missing.push('Estratégias de apoio');
  }
  if (!doc.evaluationCriteria?.trim()) missing.push('Critérios de avaliação');
  if (!doc.reviewDate?.trim()) missing.push('Data de revisão');
  return { missing, isComplete: missing.length === 0 };
}

export function evaluateLessonPlanCompliance(plan: Partial<PedagogicalLessonPlan>): {
  missing: string[];
  isComplete: boolean;
} {
  const missing: string[] = [];
  if (!plan.classId?.trim()) missing.push('Turma vinculada');
  if (!plan.lessonDate?.trim()) missing.push('Data da aula');
  if (!plan.topic?.trim()) missing.push('Tema da aula');
  if (!plan.objectives?.trim() || plan.objectives.trim().length < 10) {
    missing.push('Objetivos de aprendizagem');
  }
  if (!plan.methodology?.trim() || plan.methodology.trim().length < 10) {
    missing.push('Metodologia / desenvolvimento');
  }
  if (!plan.resources?.trim()) missing.push('Recursos didáticos');
  if (!plan.assessmentMethod?.trim()) missing.push('Avaliação / verificação');
  return { missing, isComplete: missing.length === 0 };
}

export function evaluateAssignmentCompliance(asg: CourseAssignment): {
  missing: string[];
  isComplete: boolean;
} {
  const missing: string[] = [];
  if (!asg.title?.trim()) missing.push('Título');
  if (!asg.description?.trim() || asg.description.trim().length < 8) {
    missing.push('Enunciado / descrição');
  }
  if (!asg.dueDate?.trim()) missing.push('Prazo de entrega');
  if (!Number.isFinite(Number(asg.maxScore)) || Number(asg.maxScore) <= 0) {
    missing.push('Nota máxima válida');
  }
  return { missing, isComplete: missing.length === 0 };
}

export function computePedagogicalCompliance(input: PedagogicalComplianceInput): {
  alerts: PedagogicalAlertItem[];
  teacherAlerts: PedagogicalAlertItem[];
  studentAlerts: PedagogicalAlertItem[];
  complianceAlerts: PedagogicalAlertItem[];
  summary: {
    total: number;
    critical: number;
    missingAttendanceCount: number;
    incompleteDiaryCount: number;
    overdueGradesCount: number;
    pendingCorrectionsCount: number;
    overdueStudentExercisesCount: number;
    lowAttendanceCount: number;
    lowGradesCount: number;
    nonCompliantDocsCount: number;
    awaitingReviewDocsCount: number;
  };
} {
  const now = input.now || new Date();
  const todayIso = toIsoDate(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const schoolName = input.schoolInfo?.name || 'nossa escola';
  const events = input.events || [];
  const ppiDocuments = input.ppiDocuments || [];
  const lessonPlans = input.lessonPlans || [];
  const alertAcks = input.alertAcks || [];
  const resolvedKeys = new Set(
    alertAcks.filter((a) => a.action === 'resolvido').map((a) => a.alertKey)
  );

  const alerts: PedagogicalAlertItem[] = [];
  const activeClasses = (input.classes || []).filter(
    (c) => c.status !== 'Encerrada'
  );
  const activeStudents = (input.students || []).filter(
    (s) => s.status === 'Ativo' || s.status === 'Suspenso'
  );
  const activeStudentMap = new Map(activeStudents.map((s) => [s.id, s]));
  const classMap = new Map((input.classes || []).map((c) => [c.id, c]));

  const attendanceIndex = new Set(
    (input.attendance || []).map((r) => `${r.classId}__${String(r.date || '').slice(0, 10)}`)
  );
  const lessonLogByKey = new Map(
    (input.lessonLogs || []).map((l) => [`${l.classId}__${String(l.date || '').slice(0, 10)}`, l])
  );

  let missingAttendanceCount = 0;
  let incompleteDiaryCount = 0;
  let overdueGradesCount = 0;
  let pendingCorrectionsCount = 0;
  let overdueStudentExercisesCount = 0;
  let lowAttendanceCount = 0;
  let lowGradesCount = 0;
  let nonCompliantDocsCount = 0;
  let awaitingReviewDocsCount = 0;

  // 1) PROFESSOR: Chamada no mesmo dia (últimos 14 dias até hoje, respeitando feriados/cancelamentos)
  activeClasses.forEach((cls) => {
    const enrolledCount = activeStudents.filter(
      (s) => s.classId === cls.id || (cls.enrolledStudentIds || []).includes(s.id)
    ).length;
    if (enrolledCount === 0) return;

    const missingDates: string[] = [];
    for (let offset = 0; offset <= 13; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const iso = toIsoDate(d);
      if (!classMeetsOnDate(cls, d, iso)) continue;
      if (isClassCancelledOnDate(cls, iso, events)) continue;

      if (offset === 0) {
        const endMin = extractEndMinutes(cls.scheduleTime);
        if (endMin !== null && nowMinutes < endMin) continue; // aula ainda não terminou hoje
      }

      const key = `${cls.id}__${iso}`;
      if (!attendanceIndex.has(key)) {
        missingDates.push(iso);
      }
    }

    if (missingDates.length > 0) {
      missingAttendanceCount += missingDates.length;
      const includesToday = missingDates.includes(todayIso);
      const latest = missingDates[0];
      const alertKey = `chamada:${cls.id}:${latest}`;
      if (!resolvedKeys.has(alertKey)) {
        alerts.push({
          key: alertKey,
          audience: 'professor',
          category: 'chamada',
          severity: includesToday || missingDates.length >= 2 ? 'critico' : 'atencao',
          title: `Chamada não lançada — ${cls.name}`,
          description:
            missingDates.length === 1
              ? `Falta registrar a frequência do dia ${formatBrDate(latest)} (prazo: mesmo dia da aula).`
              : `${missingDates.length} aula(s) sem chamada nos últimos 14 dias: ${missingDates
                  .slice(0, 4)
                  .map(formatBrDate)
                  .join(', ')}.`,
          classId: cls.id,
          className: cls.name,
          teacherName: cls.teacherName,
          dueDate: latest,
          daysOverdue: diffDays(latest, todayIso),
          targetTab: 1,
          actionLabel: 'Lançar Chamada',
          metaLabel: `${missingDates.length} dia(s)`,
        });
      }
    }
  });

  // 2) PROFESSOR: Diário de classe incompleto (chamada lançada sem tema/resumo)
  const incompleteDiaries = (input.attendance || []).filter((rec) => {
    const cls = classMap.get(rec.classId);
    if (!cls || cls.status === 'Encerrada') return false;
    const dateIso = String(rec.date || '').slice(0, 10);
    if (!dateIso || diffDays(dateIso, todayIso) > 30 || diffDays(dateIso, todayIso) < 0) {
      return false;
    }
    const log = lessonLogByKey.get(`${rec.classId}__${dateIso}`);
    return !log || !log.topic?.trim() || !log.summary?.trim();
  });

  const diariesByClass = new Map<string, string[]>();
  incompleteDiaries.forEach((r) => {
    const arr = diariesByClass.get(r.classId) || [];
    arr.push(String(r.date || '').slice(0, 10));
    diariesByClass.set(r.classId, arr);
  });

  diariesByClass.forEach((dates, classId) => {
    const cls = classMap.get(classId);
    if (!cls) return;
    const sorted = Array.from(new Set(dates)).sort().reverse();
    incompleteDiaryCount += sorted.length;
    const alertKey = `diario:${classId}:${sorted[0]}`;
    if (!resolvedKeys.has(alertKey)) {
      alerts.push({
        key: alertKey,
        audience: 'conformidade',
        category: 'diario',
        severity: sorted.length >= 3 ? 'critico' : 'atencao',
        title: `Diário de classe incompleto — ${cls.name}`,
        description: `${sorted.length} aula(s) com chamada registrada mas sem tema ou resumo preenchido (${sorted
          .slice(0, 3)
          .map(formatBrDate)
          .join(', ')}).`,
        classId: cls.id,
        className: cls.name,
        teacherName: cls.teacherName,
        dueDate: sorted[0],
        targetTab: 1,
        actionLabel: 'Completar Diário',
        metaLabel: `${sorted.length} registro(s)`,
      });
    }
  });

  // 3) PROFESSOR: Notas não lançadas em até 7 dias (após prazo do exercício/entrega corrigida ou turma ativa sem boletim recente)
  const gradeByClassStudent = new Set(
    (input.grades || []).map((g) => `${g.classId}__${g.studentId}`)
  );

  (input.assignments || []).forEach((asg) => {
    const dueIso = String(asg.dueDate || '').slice(0, 10);
    if (!dueIso) return;
    const elapsed = diffDays(dueIso, todayIso);
    if (elapsed < 7) return;
    const cls = classMap.get(asg.classId);
    if (!cls || cls.status === 'Encerrada') return;

    const classStudents = activeStudents.filter(
      (s) => s.classId === cls.id || (cls.enrolledStudentIds || []).includes(s.id)
    );
    const missingGradeStudents = classStudents.filter(
      (s) => !gradeByClassStudent.has(`${cls.id}__${s.id}`)
    );
    const ungradedSubmissions = (input.submissions || []).filter(
      (sub) => sub.assignmentId === asg.id && sub.status === 'Pendente'
    );

    if (missingGradeStudents.length > 0 || ungradedSubmissions.length > 0) {
      overdueGradesCount += 1;
      const alertKey = `notas:asg:${asg.id}`;
      if (!resolvedKeys.has(alertKey)) {
        alerts.push({
          key: alertKey,
          audience: 'professor',
          category: 'notas',
          severity: elapsed >= 14 ? 'critico' : 'atencao',
          title: `Notas vencidas (+7 dias) — ${asg.title}`,
          description: `Prazo da atividade encerrou em ${formatBrDate(dueIso)} (${elapsed} dia(s) atrás). ${
            ungradedSubmissions.length > 0
              ? `${ungradedSubmissions.length} entrega(s) aguardando correção. `
              : ''
          }${
            missingGradeStudents.length > 0
              ? `${missingGradeStudents.length} aluno(s) ainda sem nota lançada no boletim.`
              : ''
          }`.trim(),
          classId: cls.id,
          className: cls.name,
          teacherName: asg.teacherName || cls.teacherName,
          dueDate: dueIso,
          daysOverdue: elapsed - 7,
          targetTab: ungradedSubmissions.length > 0 ? 3 : 1,
          actionLabel: ungradedSubmissions.length > 0 ? 'Corrigir / Lançar' : 'Lançar Notas',
          metaLabel: `${elapsed}d após prazo`,
        });
      }
    }
  });

  // 4) PROFESSOR: Entregas aguardando correção
  const pendingSubsByClass = new Map<string, StudentSubmission[]>();
  (input.submissions || [])
    .filter((s) => s.status === 'Pendente')
    .forEach((s) => {
      const arr = pendingSubsByClass.get(s.classId) || [];
      arr.push(s);
      pendingSubsByClass.set(s.classId, arr);
    });

  pendingSubsByClass.forEach((subs, classId) => {
    const cls = classMap.get(classId);
    pendingCorrectionsCount += subs.length;
    const oldest = subs
      .map((s) => String(s.submittedAt || '').slice(0, 10))
      .filter(Boolean)
      .sort()[0];
    const ageDays = oldest ? diffDays(oldest, todayIso) : 0;
    const alertKey = `correcao:${classId}:${subs.length}`;
    if (!resolvedKeys.has(alertKey)) {
      alerts.push({
        key: alertKey,
        audience: 'professor',
        category: 'correcao',
        severity: ageDays >= 7 ? 'critico' : 'atencao',
        title: `${subs.length} atividade(s) para corrigir — ${cls?.name || 'Turma'}`,
        description: `Entregas pendentes de ${subs
          .slice(0, 3)
          .map((s) => s.studentName)
          .join(', ')}${subs.length > 3 ? ' e outros' : ''}${
          ageDays >= 7 ? ` (mais antiga há ${ageDays} dia(s))` : ''
        }.`,
        classId,
        className: cls?.name,
        teacherName: cls?.teacherName,
        dueDate: oldest,
        daysOverdue: ageDays >= 7 ? ageDays - 7 : 0,
        targetTab: 3,
        actionLabel: 'Central de Correções',
        metaLabel: `${subs.length} pendente(s)`,
      });
    }
  });

  // 5) ALUNOS: Exercícios vencidos sem entrega
  const submissionsByAsgStudent = new Set(
    (input.submissions || []).map((s) => `${s.assignmentId}__${s.studentId}`)
  );

  (input.assignments || []).forEach((asg) => {
    const dueIso = String(asg.dueDate || '').slice(0, 10);
    if (!dueIso) return;
    const overdueDays = diffDays(dueIso, todayIso);
    if (overdueDays <= 0) return; // ainda não venceu

    const cls = classMap.get(asg.classId);
    if (!cls || cls.status === 'Encerrada') return;

    const classStudents = activeStudents.filter(
      (s) => s.classId === cls.id || (cls.enrolledStudentIds || []).includes(s.id)
    );
    classStudents.forEach((st) => {
      if (submissionsByAsgStudent.has(`${asg.id}__${st.id}`)) return;
      overdueStudentExercisesCount += 1;
      const alertKey = `exercicio_aluno:${asg.id}:${st.id}`;
      if (!resolvedKeys.has(alertKey)) {
        const contactName = st.parent?.name || st.name;
        alerts.push({
          key: alertKey,
          audience: 'aluno',
          category: 'exercicio_aluno',
          severity: overdueDays >= 5 ? 'critico' : 'atencao',
          title: `Exercício em atraso — ${st.name}`,
          description: `"${asg.title}" (${cls.name}) venceu em ${formatBrDate(
            dueIso
          )} (${overdueDays} dia(s) de atraso) sem entrega registrada.`,
          classId: cls.id,
          className: cls.name,
          teacherName: asg.teacherName || cls.teacherName,
          studentId: st.id,
          studentName: st.name,
          phone: st.phone,
          parentPhone: st.parent?.phone,
          parentName: st.parent?.name,
          dueDate: dueIso,
          daysOverdue: overdueDays,
          targetTab: 2,
          actionLabel: 'Ver Exercícios',
          metaLabel: `${overdueDays}d atraso`,
          whatsappMessage: `Olá, ${contactName}! Tudo bem? Aqui é da ${schoolName}. Identificamos que a atividade "${asg.title}" da turma ${cls.name} (prazo ${formatBrDate(
            dueIso
          )}) ainda está pendente de entrega para ${st.name}. Ela pode ser enviada direto pelo Portal do Aluno. Qualquer dúvida, estamos à disposição!`,
        });
      }
    });
  });

  // 6) ALUNOS: Frequência abaixo de 75%
  const attStats = new Map<string, { present: number; total: number; classId: string }>();
  (input.attendance || []).forEach((rec) => {
    (rec.entries || []).forEach((entry) => {
      const cur = attStats.get(entry.studentId) || {
        present: 0,
        total: 0,
        classId: rec.classId,
      };
      cur.total += 1;
      if (entry.status === 'P' || entry.status === 'FJ') cur.present += 1;
      attStats.set(entry.studentId, cur);
    });
  });

  attStats.forEach((stat, studentId) => {
    const st = activeStudentMap.get(studentId);
    if (!st || stat.total < 2) return;
    const pct = Math.round((stat.present / stat.total) * 100);
    if (pct >= 75) return;
    lowAttendanceCount += 1;
    const cls = classMap.get(st.classId || stat.classId);
    const absences = stat.total - stat.present;
    const alertKey = `freq_aluno:${studentId}`;
    if (!resolvedKeys.has(alertKey)) {
      const contactName = st.parent?.name || st.name;
      alerts.push({
        key: alertKey,
        audience: 'aluno',
        category: 'frequencia_aluno',
        severity: 'critico',
        title: `Frequência baixa (${pct}%) — ${st.name}`,
        description: `${absences} falta(s) em ${stat.total} aula(s) registrada(s) na turma ${
          cls?.name || st.className || '—'
        }. Risco de evasão ou reprovação por falta.`,
        classId: cls?.id || st.classId,
        className: cls?.name || st.className,
        teacherName: cls?.teacherName,
        studentId: st.id,
        studentName: st.name,
        phone: st.phone,
        parentPhone: st.parent?.phone,
        parentName: st.parent?.name,
        targetTab: 1,
        actionLabel: 'Abrir Diário',
        metaLabel: `${pct}% pres.`,
        whatsappMessage: `Olá, ${contactName}! Aqui é da coordenação pedagógica da ${schoolName}. Notamos que ${st.name} está com ${pct}% de presença (${absences} falta(s) em ${stat.total} aulas) na turma ${
          cls?.name || st.className || ''
        }. Gostaríamos de saber se está tudo bem e como podemos ajudar para manter a frequência em dia.`,
      });
    }
  });

  // 7) ALUNOS: Notas abaixo da média / Recuperação / Reprovado
  const lowGradeStudents = new Map<
    string,
    { student: Student; cls?: ClassItem; detail: string; avg: number; status: string }
  >();
  (input.grades || []).forEach((g) => {
    const st = activeStudentMap.get(g.studentId);
    if (!st) return;
    const cls = classMap.get(g.classId);
    const passing = resolveEffectiveGradingConfig(cls, input.schoolInfo).config.passingAverage;
    if (
      g.status === 'Recuperação' ||
      g.status === 'Reprovado' ||
      Number(g.finalAverage || 0) < passing
    ) {
      const existing = lowGradeStudents.get(st.id);
      if (!existing || g.finalAverage < existing.avg) {
        lowGradeStudents.set(st.id, {
          student: st,
          cls,
          detail: `${g.moduleName || g.courseName || 'Módulo'} (${Number(
            g.finalAverage || 0
          ).toFixed(1)})`,
          avg: Number(g.finalAverage || 0),
          status: g.status,
        });
      }
    }
  });

  lowGradeStudents.forEach(({ student: st, cls, detail, avg, status }) => {
    lowGradesCount += 1;
    const alertKey = `nota_aluno:${st.id}`;
    if (!resolvedKeys.has(alertKey)) {
      const contactName = st.parent?.name || st.name;
      alerts.push({
        key: alertKey,
        audience: 'aluno',
        category: 'nota_aluno',
        severity: status === 'Reprovado' || avg < 5 ? 'critico' : 'atencao',
        title: `Desempenho em atenção — ${st.name}`,
        description: `${detail} na turma ${cls?.name || st.className || '—'} (${status}). Avaliar reforço ou PPI.`,
        classId: cls?.id || st.classId,
        className: cls?.name || st.className,
        teacherName: cls?.teacherName,
        studentId: st.id,
        studentName: st.name,
        phone: st.phone,
        parentPhone: st.parent?.phone,
        parentName: st.parent?.name,
        targetTab: 1,
        actionLabel: 'Analisar Boletim',
        metaLabel: `Média ${avg.toFixed(1)}`,
        whatsappMessage: `Olá, ${contactName}! Aqui é da ${schoolName}. Gostaríamos de conversar sobre o desempenho pedagógico de ${st.name} em ${detail} na turma ${
          cls?.name || st.className || ''
        }. Estamos à disposição para alinhar um plano de reforço e acompanhamento.`,
      });
    }
  });

  // 8) CONFORMIDADE: Exercícios e atividades postadas
  (input.assignments || []).forEach((asg) => {
    const check = evaluateAssignmentCompliance(asg);
    if (!check.isComplete) {
      nonCompliantDocsCount += 1;
      const alertKey = `doc_exercicio:${asg.id}`;
      if (!resolvedKeys.has(alertKey)) {
        alerts.push({
          key: alertKey,
          audience: 'conformidade',
          category: 'exercicio_doc',
          severity: 'atencao',
          title: `Exercício fora de conformidade — ${asg.title || 'Sem título'}`,
          description: `Campos obrigatórios ausentes/incompletos: ${check.missing.join(', ')}.`,
          classId: asg.classId,
          className: asg.className,
          teacherName: asg.teacherName,
          targetTab: 2,
          actionLabel: 'Revisar Exercício',
          metaLabel: `${check.missing.length} item(ns)`,
          sourceDocId: asg.id,
        });
      }
    }
  });

  // 9) CONFORMIDADE: PPI (Plano Pedagógico Individual)
  const ppiByStudentId = new Set(ppiDocuments.map((d) => d.studentId));
  ppiDocuments.forEach((doc) => {
    const check = evaluatePpiCompliance(doc);
    const reviewOverdue = Boolean(doc.reviewDate) && diffDays(doc.reviewDate, todayIso) > 0;
    if (!check.isComplete || doc.status === 'ajuste_solicitado' || reviewOverdue) {
      nonCompliantDocsCount += 1;
      const alertKey = `ppi:${doc.id}`;
      if (!resolvedKeys.has(alertKey)) {
        const reasons: string[] = [];
        if (!check.isComplete) reasons.push(`faltam: ${check.missing.join(', ')}`);
        if (doc.status === 'ajuste_solicitado') {
          reasons.push(
            `ajuste solicitado pela coordenação${
              doc.coordinatorFeedback ? ` (${doc.coordinatorFeedback})` : ''
            }`
          );
        }
        if (reviewOverdue) reasons.push(`revisão vencida em ${formatBrDate(doc.reviewDate)}`);

        alerts.push({
          key: alertKey,
          audience: 'conformidade',
          category: 'ppi',
          severity: doc.status === 'ajuste_solicitado' || reviewOverdue ? 'critico' : 'atencao',
          title: `PPI pendente — ${doc.studentName}`,
          description: reasons.join(' · '),
          classId: doc.classId,
          className: doc.className,
          teacherName: doc.teacherName,
          studentId: doc.studentId,
          studentName: doc.studentName,
          dueDate: doc.reviewDate,
          targetTab: 7,
          actionLabel: 'Abrir PPI',
          metaLabel: doc.status === 'ajuste_solicitado' ? 'Ajuste' : reviewOverdue ? 'Vencido' : 'Incompleto',
          sourceDocId: doc.id,
        });
      }
    } else if (doc.status === 'em_revisao') {
      awaitingReviewDocsCount += 1;
      const alertKey = `ppi_rev:${doc.id}`;
      if (!resolvedKeys.has(alertKey)) {
        alerts.push({
          key: alertKey,
          audience: 'conformidade',
          category: 'ppi',
          severity: 'info',
          title: `PPI aguardando aprovação — ${doc.studentName}`,
          description: `Enviado por ${doc.teacherName} (${doc.className}). Revisar e aprovar ou solicitar ajustes.`,
          classId: doc.classId,
          className: doc.className,
          teacherName: doc.teacherName,
          studentId: doc.studentId,
          studentName: doc.studentName,
          targetTab: 7,
          actionLabel: 'Aprovar PPI',
          metaLabel: 'Em revisão',
          sourceDocId: doc.id,
        });
      }
    }
  });

  // Sugere PPI para alunos com ocorrência de dificuldade ou em recuperação/reprovação sem PPI ativo
  const needsPpiIds = new Set<string>();
  lowGradeStudents.forEach((v, id) => {
    if (!ppiByStudentId.has(id) && (v.status === 'Recuperação' || v.status === 'Reprovado')) {
      needsPpiIds.add(id);
    }
  });
  (input.occurrences || []).forEach((o) => {
    if (o.type === 'Dificuldade de Aprendizagem' && !ppiByStudentId.has(o.studentId)) {
      if (activeStudentMap.has(o.studentId)) needsPpiIds.add(o.studentId);
    }
  });
  needsPpiIds.forEach((studentId) => {
    const st = activeStudentMap.get(studentId);
    if (!st) return;
    const cls = classMap.get(st.classId);
    const alertKey = `ppi_sug:${studentId}`;
    if (!resolvedKeys.has(alertKey)) {
      alerts.push({
        key: alertKey,
        audience: 'conformidade',
        category: 'ppi',
        severity: 'info',
        title: `PPI recomendado — ${st.name}`,
        description: `Aluno apresenta dificuldade de aprendizagem ou está em recuperação/reprovação e ainda não possui PPI cadastrado.`,
        classId: cls?.id || st.classId,
        className: cls?.name || st.className,
        teacherName: cls?.teacherName,
        studentId: st.id,
        studentName: st.name,
        targetTab: 7,
        actionLabel: 'Criar PPI',
        metaLabel: 'Sem PPI',
      });
    }
  });

  // 10) CONFORMIDADE: Planos de Aula
  lessonPlans.forEach((plan) => {
    const check = evaluateLessonPlanCompliance(plan);
    if (!check.isComplete || plan.status === 'ajuste_solicitado') {
      nonCompliantDocsCount += 1;
      const alertKey = `plano:${plan.id}`;
      if (!resolvedKeys.has(alertKey)) {
        const reasons: string[] = [];
        if (!check.isComplete) reasons.push(`faltam: ${check.missing.join(', ')}`);
        if (plan.status === 'ajuste_solicitado') {
          reasons.push(
            `ajuste solicitado${plan.coordinatorFeedback ? ` (${plan.coordinatorFeedback})` : ''}`
          );
        }
        alerts.push({
          key: alertKey,
          audience: 'conformidade',
          category: 'plano_aula',
          severity: plan.status === 'ajuste_solicitado' ? 'critico' : 'atencao',
          title: `Plano de aula pendente — ${plan.topic || plan.className}`,
          description: reasons.join(' · '),
          classId: plan.classId,
          className: plan.className,
          teacherName: plan.teacherName,
          dueDate: plan.lessonDate,
          targetTab: 7,
          actionLabel: 'Abrir Plano',
          metaLabel: plan.status === 'ajuste_solicitado' ? 'Ajuste' : 'Incompleto',
          sourceDocId: plan.id,
        });
      }
    } else if (plan.status === 'em_revisao') {
      awaitingReviewDocsCount += 1;
      const alertKey = `plano_rev:${plan.id}`;
      if (!resolvedKeys.has(alertKey)) {
        alerts.push({
          key: alertKey,
          audience: 'conformidade',
          category: 'plano_aula',
          severity: 'info',
          title: `Plano de aula aguardando aprovação — ${plan.topic}`,
          description: `${plan.className} · ${formatBrDate(plan.lessonDate)} · Prof. ${plan.teacherName}.`,
          classId: plan.classId,
          className: plan.className,
          teacherName: plan.teacherName,
          dueDate: plan.lessonDate,
          targetTab: 7,
          actionLabel: 'Aprovar Plano',
          metaLabel: 'Em revisão',
          sourceDocId: plan.id,
        });
      }
    }
  });

  const severityOrder = { critico: 0, atencao: 1, info: 2 };
  alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  const teacherAlerts = alerts.filter((a) => a.audience === 'professor');
  const studentAlerts = alerts.filter((a) => a.audience === 'aluno');
  const complianceAlerts = alerts.filter((a) => a.audience === 'conformidade');

  return {
    alerts,
    teacherAlerts,
    studentAlerts,
    complianceAlerts,
    summary: {
      total: alerts.length,
      critical: alerts.filter((a) => a.severity === 'critico').length,
      missingAttendanceCount,
      incompleteDiaryCount,
      overdueGradesCount,
      pendingCorrectionsCount,
      overdueStudentExercisesCount,
      lowAttendanceCount,
      lowGradesCount,
      nonCompliantDocsCount,
      awaitingReviewDocsCount,
    },
  };
}

export function buildStudentPersonalPendingItems(params: {
  student: Student;
  classes: ClassItem[];
  schoolInfo?: SchoolInfo;
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  assignments: CourseAssignment[];
  submissions: StudentSubmission[];
  now?: Date;
}): Array<{
  id: string;
  severity: 'critico' | 'atencao' | 'info';
  title: string;
  description: string;
  targetTab: 'exercicios' | 'presenca' | 'boletim';
  actionLabel: string;
}> {
  const now = params.now || new Date();
  const todayIso = toIsoDate(now);
  const items: Array<{
    id: string;
    severity: 'critico' | 'atencao' | 'info';
    title: string;
    description: string;
    targetTab: 'exercicios' | 'presenca' | 'boletim';
    actionLabel: string;
  }> = [];

  const studentClassIds = new Set<string>();
  if (params.student.classId) studentClassIds.add(params.student.classId);
  params.classes.forEach((c) => {
    if ((c.enrolledStudentIds || []).includes(params.student.id)) studentClassIds.add(c.id);
  });

  const submittedIds = new Set(
    params.submissions
      .filter((s) => s.studentId === params.student.id)
      .map((s) => s.assignmentId)
  );

  // Exercícios atrasados ou vencendo nos próximos 3 dias
  params.assignments
    .filter((a) => studentClassIds.has(a.classId) && !submittedIds.has(a.id))
    .forEach((a) => {
      const dueIso = String(a.dueDate || '').slice(0, 10);
      if (!dueIso) return;
      const elapsed = diffDays(dueIso, todayIso);
      if (elapsed > 0) {
        items.push({
          id: `stu-asg-late-${a.id}`,
          severity: 'critico',
          title: `Exercício em atraso: ${a.title}`,
          description: `Prazo encerrou em ${formatBrDate(dueIso)} (${elapsed} dia(s) atrás). Envie sua entrega assim que possível.`,
          targetTab: 'exercicios',
          actionLabel: 'Enviar Exercício',
        });
      } else if (elapsed >= -3) {
        const left = Math.abs(elapsed);
        items.push({
          id: `stu-asg-soon-${a.id}`,
          severity: 'atencao',
          title: `Exercício próximo do prazo: ${a.title}`,
          description: left === 0 ? 'Vence hoje! Envie até o final do dia.' : `Vence em ${left} dia(s) (${formatBrDate(dueIso)}).`,
          targetTab: 'exercicios',
          actionLabel: 'Ver Atividade',
        });
      }
    });

  // Frequência < 75%
  let present = 0;
  let total = 0;
  params.attendance.forEach((rec) => {
    rec.entries.forEach((e) => {
      if (e.studentId === params.student.id) {
        total += 1;
        if (e.status === 'P' || e.status === 'FJ') present += 1;
      }
    });
  });
  if (total >= 2) {
    const pct = Math.round((present / total) * 100);
    if (pct < 75) {
      items.push({
        id: 'stu-low-att',
        severity: 'critico',
        title: `Atenção à frequência: ${pct}%`,
        description: `Você possui ${total - present} falta(s) em ${total} aulas. Converse com a coordenação para evitar prejuízos.`,
        targetTab: 'presenca',
        actionLabel: 'Ver Presenças',
      });
    }
  }

  // Notas baixas ou recuperação
  const classMap = new Map(params.classes.map((c) => [c.id, c]));
  params.grades
    .filter((g) => g.studentId === params.student.id)
    .forEach((g) => {
      const cls = classMap.get(g.classId);
      const passing = resolveEffectiveGradingConfig(cls, params.schoolInfo).config.passingAverage;
      if (g.status === 'Recuperação' || g.status === 'Reprovado' || g.finalAverage < passing) {
        items.push({
          id: `stu-low-grade-${g.id}`,
          severity: g.status === 'Reprovado' ? 'critico' : 'atencao',
          title: `Nota em atenção: ${g.moduleName || g.courseName || 'Disciplina'}`,
          description: `Média atual ${Number(g.finalAverage || 0).toFixed(1)} (${g.status}). Consulte seu professor para orientação de estudo.`,
          targetTab: 'boletim',
          actionLabel: 'Abrir Boletim',
        });
      }
    });

  return items;
}

export function buildPedagogicalBellNotifications(
  alerts: PedagogicalAlertItem[],
  currentUser: UserProfile,
  existingNotifications: NotificationItem[]
): NotificationItem[] {
  const existingIds = new Set(existingNotifications.map((n) => n.id));
  const groups: Array<{
    id: string;
    category: 'chamada' | 'notas' | 'alunos' | 'docs';
    items: PedagogicalAlertItem[];
    title: (count: number) => string;
    type: NotificationItem['type'];
    link: string;
  }> = [
    {
      id: 'ped-bell-chamada',
      category: 'chamada',
      items: alerts.filter((a) => a.category === 'chamada' || a.category === 'diario'),
      title: (n) => `${n} pendência(s) de chamada ou diário`,
      type: 'error',
      link: '/professores',
    },
    {
      id: 'ped-bell-notas',
      category: 'notas',
      items: alerts.filter((a) => a.category === 'notas' || a.category === 'correcao'),
      title: (n) => `${n} pendência(s) de notas ou correções`,
      type: 'warning',
      link: '/professores',
    },
    {
      id: 'ped-bell-alunos',
      category: 'alunos',
      items: alerts.filter(
        (a) =>
          a.category === 'exercicio_aluno' ||
          a.category === 'frequencia_aluno' ||
          a.category === 'nota_aluno'
      ),
      title: (n) => `${n} alerta(s) de alunos (atrasos, faltas ou notas)`,
      type: 'warning',
      link: '/professores',
    },
    {
      id: 'ped-bell-docs',
      category: 'docs',
      items: alerts.filter(
        (a) => a.category === 'ppi' || a.category === 'plano_aula' || a.category === 'exercicio_doc'
      ),
      title: (n) => `${n} documento(s) pedagógico(s) para revisão`,
      type: 'info',
      link: '/professores',
    },
  ];

  // Somente perfis ligados ao pedagógico ou gestão veem o sino pedagógico
  const allowed =
    currentUser.role === 'master' ||
    currentUser.role === 'socio' ||
    currentUser.role === 'diretor' ||
    currentUser.role === 'secretaria' ||
    currentUser.role === 'professor' ||
    currentUser.role === 'instrutor';
  if (!allowed) return [];

  const result: NotificationItem[] = [];
  const todayStr = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' }).format(
    new Date()
  );

  groups.forEach((g) => {
    if (g.items.length === 0) return;
    const signature = g.items
      .slice(0, 5)
      .map((i) => i.key)
      .join('|');
    const id = `${g.id}:${signature.length}:${g.items.length}`;
    if (existingIds.has(id)) return;
    result.push({
      id,
      title: g.title(g.items.length),
      message: g.items
        .slice(0, 2)
        .map((i) => i.title)
        .join(' · '),
      timestamp: `Hoje ${todayStr}`,
      read: false,
      type: g.type,
      link: g.link,
    });
  });

  return result;
}
