import {
  ClassItem,
  Colaborador,
  Course,
  CourseStudyMode,
  SchoolInfo,
  SchoolRepresentative,
  Student,
  StudentCourseEnrollment,
  UserAccount,
} from '../types';

export interface StaffOption {
  id: string;
  name: string;
  roleLabel: string;
  isDirector: boolean;
  isComercial: boolean;
  isSecretaria: boolean;
  isDefaultRepresentative: boolean;
  signatureDataUrl?: string;
  signatureEnabled?: boolean;
  source: 'colaborador' | 'userAccount' | 'representative';
  representativeRef?: SchoolRepresentative;
}

function normalizeText(value?: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const GENERIC_SELLER_PLACEHOLDERS = new Set([
  'secretaria',
  'secretaria / atendimento presencial',
  'departamento comercial',
  'cadastro legado / contrato fisico',
]);

export function isGenericSellerPlaceholder(name?: string): boolean {
  const norm = normalizeText(name);
  return !norm || GENERIC_SELLER_PLACEHOLDERS.has(norm);
}

function classifyStaffRoles(params: {
  role?: string;
  secondaryRoles?: string[];
  funcoes?: Colaborador['funcoes'];
  department?: string;
  jobTitle?: string;
}) {
  const roles = new Set<string>();
  if (params.role) roles.add(normalizeText(params.role));
  (params.secondaryRoles || []).forEach((r) => roles.add(normalizeText(r)));
  (params.funcoes || []).forEach((f) => {
    if (f?.role) roles.add(normalizeText(f.role));
    if (f?.department) roles.add(normalizeText(f.department));
    if (f?.title) roles.add(normalizeText(f.title));
  });

  const dept = normalizeText(params.department);
  const title = normalizeText(params.jobTitle);

  const isDirector =
    roles.has('diretor') ||
    title.includes('diretor') ||
    (dept === 'direcao' && (roles.has('diretor') || title.includes('diretor')));

  const isComercial =
    roles.has('comercial') ||
    dept === 'comercial' ||
    title.includes('comercial') ||
    title.includes('vendedor') ||
    title.includes('consultor');

  const isSecretaria =
    roles.has('secretaria') ||
    dept === 'secretaria' ||
    title.includes('secretaria') ||
    title.includes('secretario');

  return { isDirector, isComercial, isSecretaria };
}

function buildUnifiedStaffPool(params: {
  colaboradores?: Colaborador[];
  userAccounts?: UserAccount[];
  representatives?: SchoolRepresentative[];
  schoolInfo?: SchoolInfo;
}): StaffOption[] {
  const map = new Map<string, StaffOption>();

  const upsert = (opt: StaffOption) => {
    const key = normalizeText(opt.name);
    if (!key) return;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, opt);
      return;
    }
    map.set(key, {
      ...prev,
      isDirector: prev.isDirector || opt.isDirector,
      isComercial: prev.isComercial || opt.isComercial,
      isSecretaria: prev.isSecretaria || opt.isSecretaria,
      isDefaultRepresentative: prev.isDefaultRepresentative || opt.isDefaultRepresentative,
      signatureDataUrl: prev.signatureDataUrl || opt.signatureDataUrl,
      signatureEnabled: prev.signatureEnabled || opt.signatureEnabled,
      representativeRef: prev.representativeRef || opt.representativeRef,
      roleLabel: prev.roleLabel || opt.roleLabel,
    });
  };

  (params.colaboradores || []).forEach((col) => {
    if (!col || !col.name?.trim() || col.status === 'Desligado') return;
    const flags = classifyStaffRoles({
      role: col.role,
      secondaryRoles: col.secondaryRoles,
      funcoes: col.funcoes,
      department: col.department,
      jobTitle: col.jobTitle,
    });
    if (!flags.isDirector && !flags.isComercial && !flags.isSecretaria) return;

    const tags: string[] = [];
    if (flags.isDirector) tags.push('Diretor(a)');
    if (flags.isComercial) tags.push('Comercial');
    if (flags.isSecretaria) tags.push('Secretaria');

    upsert({
      id: col.id,
      name: col.name.trim(),
      roleLabel: col.jobTitle?.trim() || tags.join(' / '),
      ...flags,
      isDefaultRepresentative: flags.isDirector,
      signatureDataUrl: col.signatureDataUrl,
      signatureEnabled: col.signatureEnabled,
      source: 'colaborador',
    });
  });

  (params.userAccounts || []).forEach((acc) => {
    if (!acc || !acc.name?.trim() || acc.status === 'bloqueado' || acc.status === 'rejeitado') {
      return;
    }
    const flags = classifyStaffRoles({
      role: acc.role,
      secondaryRoles: acc.secondaryRoles,
      department: acc.pendingColaboradorData?.department,
      jobTitle: acc.pendingColaboradorData?.jobTitle,
    });
    if (!flags.isDirector && !flags.isComercial && !flags.isSecretaria) return;

    const tags: string[] = [];
    if (flags.isDirector) tags.push('Diretor(a)');
    if (flags.isComercial) tags.push('Comercial');
    if (flags.isSecretaria) tags.push('Secretaria');

    upsert({
      id: acc.id,
      name: acc.name.trim(),
      roleLabel: tags.join(' / '),
      ...flags,
      isDefaultRepresentative: flags.isDirector,
      signatureDataUrl: acc.pendingColaboradorData?.signatureDataUrl,
      source: 'userAccount',
    });
  });

  (params.representatives || []).forEach((rep) => {
    if (!rep || !rep.name?.trim()) return;
    const flags = classifyStaffRoles({
      jobTitle: rep.title,
    });
    const isRepDir = flags.isDirector || Boolean(rep.isDefault && !flags.isComercial && !flags.isSecretaria);
    if (!isRepDir && !flags.isComercial && !flags.isSecretaria) return;

    upsert({
      id: rep.id,
      name: rep.name.trim(),
      roleLabel: rep.title?.trim() || 'Representante Legal',
      isDirector: isRepDir,
      isComercial: flags.isComercial,
      isSecretaria: flags.isSecretaria,
      isDefaultRepresentative: Boolean(rep.isDefault || isRepDir),
      signatureDataUrl: rep.signatureDataUrl,
      signatureEnabled: Boolean(rep.signatureDataUrl),
      source: 'representative',
      representativeRef: rep,
    });
  });

  if (params.schoolInfo?.directorName?.trim()) {
    const dirName = params.schoolInfo.directorName.trim();
    const existing = map.get(normalizeText(dirName));
    if (existing) {
      upsert({
        ...existing,
        isDirector: true,
        isDefaultRepresentative: true,
      });
    } else if (!Array.from(map.values()).some((m) => m.isDirector)) {
      upsert({
        id: 'school-director-default',
        name: dirName,
        roleLabel: 'Diretor(a) Escolar',
        isDirector: true,
        isComercial: false,
        isSecretaria: false,
        isDefaultRepresentative: true,
        source: 'representative',
      });
    }
  }

  return Array.from(map.values());
}

/**
 * Consultor / Vendedor Responsável:
 * Puxa exclusivamente colaboradores/cadastros com função Comercial ou Diretor.
 */
export function getEligibleConsultores(params: {
  colaboradores?: Colaborador[];
  userAccounts?: UserAccount[];
  representatives?: SchoolRepresentative[];
  schoolInfo?: SchoolInfo;
}): StaffOption[] {
  return buildUnifiedStaffPool(params)
    .filter((item) => item.isComercial || item.isDirector)
    .sort((a, b) => {
      if (a.isComercial !== b.isComercial) return a.isComercial ? -1 : 1;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
}

/**
 * Representante Autorizado da Escola:
 * Padrão = Diretor cadastrado, podendo ser Diretor, Comercial ou Secretária.
 */
export function getEligibleSchoolRepresentatives(params: {
  colaboradores?: Colaborador[];
  userAccounts?: UserAccount[];
  representatives?: SchoolRepresentative[];
  schoolInfo?: SchoolInfo;
}): { options: StaffOption[]; defaultName: string } {
  const options = buildUnifiedStaffPool(params)
    .filter((item) => item.isDirector || item.isComercial || item.isSecretaria)
    .sort((a, b) => {
      if (a.isDirector !== b.isDirector) return a.isDirector ? -1 : 1;
      if (a.isDefaultRepresentative !== b.isDefaultRepresentative) {
        return a.isDefaultRepresentative ? -1 : 1;
      }
      return a.name.localeCompare(b.name, 'pt-BR');
    });

  const defaultOpt =
    options.find((o) => o.isDirector && o.isDefaultRepresentative) ||
    options.find((o) => o.isDirector) ||
    options[0];

  return {
    options,
    defaultName: defaultOpt?.name || params.schoolInfo?.directorName || '',
  };
}

export function isStudentSelfResponsible(parent?: Student['parent'], student?: Partial<Student>): boolean {
  if (!parent) return false;
  if (parent.isSelfResponsible) return true;
  if (normalizeText(parent.relationship) === 'proprio') return true;
  if (
    !parent.isFinancialResponsible &&
    (!parent.name?.trim() ||
      normalizeText(parent.name) === normalizeText(student?.name) ||
      (Boolean(student?.cpf) && normalizeText(parent.cpf) === normalizeText(student?.cpf)))
  ) {
    return true;
  }
  return false;
}

export function getEffectiveContratanteFromStudent(student: Partial<Student>): {
  isSelfResponsible: boolean;
  name: string;
  cpf: string;
  rg: string;
  profession: string;
  birthDate: string;
  phone: string;
  email: string;
  relationship: string;
} {
  const selfResp = isStudentSelfResponsible(student.parent, student);
  if (selfResp || !student.parent?.isFinancialResponsible || !student.parent?.name?.trim()) {
    return {
      isSelfResponsible: true,
      name: (student.name || '').trim(),
      cpf: (student.cpf || '').trim(),
      rg: (student.rg || '').trim(),
      profession: (student.profession || '').trim(),
      birthDate: student.birthDate || '',
      phone: (student.phone || '').trim(),
      email: (student.email || '').trim(),
      relationship: 'Próprio',
    };
  }

  return {
    isSelfResponsible: false,
    name: (student.parent.name || '').trim(),
    cpf: (student.parent.cpf || student.cpf || '').trim(),
    rg: (student.parent.rg || '').trim(),
    profession: (student.parent.profession || '').trim(),
    birthDate: student.parent.birthDate || '',
    phone: (student.parent.phone || student.phone || '').trim(),
    email: (student.parent.email || student.email || '').trim(),
    relationship: student.parent.relationship || 'Responsável Legal',
  };
}

/**
 * Normalizes a student's enrolled courses list (supporting legacy single-course records seamlessly).
 */
export function resolveStudentEnrolledCourses(
  student: Partial<Student>,
  classes: ClassItem[],
  courses: Course[]
): StudentCourseEnrollment[] {
  if (Array.isArray(student.enrolledCourses) && student.enrolledCourses.length > 0) {
    return normalizeCourseEnrollmentStatuses(student.enrolledCourses);
  }

  const cls = classes.find((c) => c.id === student.classId || c.name === student.className);
  const courseName = (student.individualCourseName || student.courseName || cls?.courseName || '').trim();
  if (!courseName && !cls) return [];

  const matchedCourse = courses.find(
    (cr) =>
      cr.id === student.courseId ||
      cr.id === cls?.courseId ||
      normalizeText(cr.name) === normalizeText(courseName)
  );
  const durationMonths = Math.max(1, Number(matchedCourse?.durationMonths || 12));
  const monthlyFee = Number(student.monthlyFee ?? matchedCourse?.monthlyFee ?? 0);

  return [
    {
      id: `enr-${student.id || 'draft'}-1`,
      courseId: matchedCourse?.id || student.courseId || cls?.courseId,
      courseName: courseName || matchedCourse?.name || 'Curso Regular',
      classId: cls?.id || student.classId,
      className: cls?.name || student.className,
      initialModule: student.currentModule || '',
      currentModule: student.currentModule || '',
      mode: 'simultaneo',
      sequenceOrder: 1,
      status: student.status === 'Concluído' ? 'Concluído' : 'Em andamento',
      scheduleDays:
        student.customScheduleDays && student.customScheduleDays.length > 0
          ? student.customScheduleDays
          : cls?.scheduleDays || [],
      scheduleTime: student.customScheduleTime || cls?.scheduleTime || '',
      room: student.customRoom || cls?.room || '',
      durationMonths,
      monthlyFee,
      totalCourseAmount: Number((durationMonths * monthlyFee).toFixed(2)),
      isPrimary: true,
    },
  ];
}

/**
 * Guarantees sequential vs simultaneous active statuses:
 * - 'simultaneo': non-concluded items remain 'Em andamento'.
 * - 'sequencial': at most ONE sequential course stays 'Em andamento'; later non-concluded ones are 'Aguardando'.
 */
export function normalizeCourseEnrollmentStatuses(
  items: StudentCourseEnrollment[]
): StudentCourseEnrollment[] {
  const ordered = [...items].map((item, idx) => ({
    ...item,
    sequenceOrder: item.sequenceOrder || idx + 1,
    mode: (item.mode || 'simultaneo') as CourseStudyMode,
  }));

  const hasActiveSequential = ordered.some(
    (i) => i.mode === 'sequencial' && i.status === 'Em andamento'
  );
  let assignedSequentialActive = hasActiveSequential;

  return ordered.map((item) => {
    if (item.status === 'Concluído') return item;
    if (item.mode === 'simultaneo') {
      return item.status === 'Aguardando' ? { ...item, status: 'Em andamento' } : item;
    }
    // sequencial
    if (item.status === 'Em andamento') {
      return item;
    }
    if (!assignedSequentialActive) {
      assignedSequentialActive = true;
      return { ...item, status: 'Em andamento' };
    }
    return { ...item, status: 'Aguardando' };
  });
}

export function getActiveClassEnrollments(
  student: Partial<Student>,
  classes: ClassItem[]
): StudentCourseEnrollment[] {
  if (Array.isArray(student.enrolledCourses) && student.enrolledCourses.length > 0) {
    const active = student.enrolledCourses.filter((ec) => ec.status === 'Em andamento');
    if (active.length > 0) return active;
    const fallback = student.enrolledCourses.find((ec) => ec.status !== 'Concluído');
    return fallback ? [fallback] : [];
  }
  if (!student.classId && !student.className) return [];
  const cls = classes.find((c) => c.id === student.classId || c.name === student.className);
  return [
    {
      id: 'legacy-primary',
      courseId: student.courseId || cls?.courseId,
      courseName: student.individualCourseName || student.courseName || cls?.courseName || '',
      classId: cls?.id || student.classId,
      className: cls?.name || student.className,
      mode: 'simultaneo',
      sequenceOrder: 1,
      status: 'Em andamento',
      scheduleDays: student.customScheduleDays?.length ? student.customScheduleDays : cls?.scheduleDays,
      scheduleTime: student.customScheduleTime || cls?.scheduleTime,
      room: student.customRoom || cls?.room,
    },
  ];
}

export function summarizeContractedCourses(items: StudentCourseEnrollment[]): {
  courseCount: number;
  totalDurationMonths: number;
  totalTuitionAmount: number;
  equivalentMonthlyFee: number;
  simultaneousMonthlyFee: number;
  maxParallelMonths: number;
  deliveryMode: 'simultaneo' | 'sequencial' | 'misto';
  combinedCourseNames: string;
  combinedActiveClassNames: string;
  combinedSchedulesSummary: string;
} {
  if (!items || items.length === 0) {
    return {
      courseCount: 0,
      totalDurationMonths: 12,
      totalTuitionAmount: 0,
      equivalentMonthlyFee: 0,
      simultaneousMonthlyFee: 0,
      maxParallelMonths: 12,
      deliveryMode: 'simultaneo',
      combinedCourseNames: '',
      combinedActiveClassNames: '',
      combinedSchedulesSummary: '',
    };
  }

  let totalDurationMonths = 0;
  let totalTuitionAmount = 0;
  let maxParallelMonths = 0;
  let simultaneousMonthlyFee = 0;
  let hasSim = false;
  let hasSeq = false;

  items.forEach((c) => {
    const months = Math.max(1, Number(c.durationMonths || 12));
    const fee = Math.max(0, Number(c.monthlyFee || 0));
    const sub =
      c.totalCourseAmount !== undefined && c.totalCourseAmount >= 0
        ? Number(c.totalCourseAmount)
        : Number((months * fee).toFixed(2));
    totalDurationMonths += months;
    totalTuitionAmount += sub;
    if (months > maxParallelMonths) maxParallelMonths = months;
    if (c.mode === 'sequencial') {
      hasSeq = true;
    } else {
      hasSim = true;
      simultaneousMonthlyFee += fee;
    }
  });

  if (items.length === 1) {
    simultaneousMonthlyFee = Math.max(0, Number(items[0].monthlyFee || 0));
  } else if (hasSeq && !hasSim) {
    const active = items.find((i) => i.status === 'Em andamento') || items[0];
    simultaneousMonthlyFee = Math.max(0, Number(active?.monthlyFee || 0));
  }

  const deliveryMode: 'simultaneo' | 'sequencial' | 'misto' =
    hasSim && hasSeq ? 'misto' : hasSeq ? 'sequencial' : 'simultaneo';

  const activeItems = items.filter((i) => i.status === 'Em andamento');
  const activeOrAll = activeItems.length > 0 ? activeItems : [items[0]];

  const combinedCourseNames = items.map((c) => c.courseName).filter(Boolean).join(' + ');
  const combinedActiveClassNames = activeOrAll
    .map((c) => c.className)
    .filter(Boolean)
    .join(' / ');

  const combinedSchedulesSummary = activeOrAll
    .map((c) => {
      const days = (c.scheduleDays || []).join('/');
      const time = c.scheduleTime || '';
      const clsLabel = c.className ? `${c.className}` : c.courseName;
      return `${c.courseName}${clsLabel && clsLabel !== c.courseName ? ` (${clsLabel})` : ''}: ${[days, time]
        .filter(Boolean)
        .join(' ')}`.trim();
    })
    .filter(Boolean)
    .join(' | ');

  return {
    courseCount: items.length,
    totalDurationMonths: Math.max(1, totalDurationMonths),
    totalTuitionAmount: Number(totalTuitionAmount.toFixed(2)),
    equivalentMonthlyFee:
      totalDurationMonths > 0
        ? Number((totalTuitionAmount / totalDurationMonths).toFixed(2))
        : 0,
    simultaneousMonthlyFee: Number(simultaneousMonthlyFee.toFixed(2)),
    maxParallelMonths: Math.max(1, maxParallelMonths),
    deliveryMode,
    combinedCourseNames,
    combinedActiveClassNames,
    combinedSchedulesSummary,
  };
}
