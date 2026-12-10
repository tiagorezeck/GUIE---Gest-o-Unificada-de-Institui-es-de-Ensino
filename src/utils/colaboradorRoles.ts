import {
  CargoRH,
  Colaborador,
  ColaboradorFuncao,
  Contract,
  Lead,
  PontoRecord,
  RemuneracaoTipo,
  UserProfile,
} from '../types';
import { mapColaboradorRoleToAuthRole } from './passwordHelper';
import { formatCurrencyBRL } from './masks';

export interface ColaboradorRoleCatalogItem {
  role: Colaborador['role'];
  label: string;
  shortLabel: string;
  defaultDepartment: Colaborador['department'];
  defaultContract: Colaborador['contractType'];
  defaultRemunerationType: RemuneracaoTipo;
  badgeClass: string;
  description: string;
  pontoExemptByDefault?: boolean;
}

export const COLABORADOR_ROLE_CATALOG: ColaboradorRoleCatalogItem[] = [
  {
    role: 'socio',
    label: 'Sócio(a) / Proprietário',
    shortLabel: 'Sócio(a)',
    defaultDepartment: 'Direção',
    defaultContract: 'PJ',
    defaultRemunerationType: 'pro_labore',
    badgeClass: 'bg-violet-100 text-violet-800 border-violet-200',
    description: 'Acesso total à escola (como Diretor) e dispensado de bater ponto.',
    pontoExemptByDefault: true,
  },
  {
    role: 'diretor',
    label: 'Diretor(a)',
    shortLabel: 'Diretor(a)',
    defaultDepartment: 'Direção',
    defaultContract: 'PJ',
    defaultRemunerationType: 'mensal',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    description: 'Acesso completo à escola (exceto Motor BD). Ponto opcional.',
  },
  {
    role: 'secretaria',
    label: 'Secretaria / Atendente',
    shortLabel: 'Secretaria',
    defaultDepartment: 'Secretaria',
    defaultContract: 'CLT',
    defaultRemunerationType: 'mensal',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    description: 'Atendimento, matrículas, turmas, contratos e documentos.',
  },
  {
    role: 'comercial',
    label: 'Comercial / Vendas',
    shortLabel: 'Comercial',
    defaultDepartment: 'Comercial',
    defaultContract: 'CLT',
    defaultRemunerationType: 'fixo_comissao',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    description: 'Leads, CRM, visitas, matrículas e metas de vendas.',
  },
  {
    role: 'marketing',
    label: 'Marketing',
    shortLabel: 'Marketing',
    defaultDepartment: 'Marketing',
    defaultContract: 'PJ',
    defaultRemunerationType: 'mensal',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    description: 'Campanhas, redes sociais, tráfego e eventos.',
  },
  {
    role: 'professor',
    label: 'Professor(a)',
    shortLabel: 'Professor(a)',
    defaultDepartment: 'Pedagógico',
    defaultContract: 'Horista',
    defaultRemunerationType: 'hora',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    description: 'Aulas, diário de classe, notas, frequência e hora-aula.',
  },
  {
    role: 'instrutor',
    label: 'Instrutor(a) / Monitor',
    shortLabel: 'Instrutor(a)',
    defaultDepartment: 'Pedagógico',
    defaultContract: 'Horista',
    defaultRemunerationType: 'hora',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
    description: 'Oficinas, laboratórios, reforço e aulas práticas.',
  },
  {
    role: 'freelancer',
    label: 'Freelancer / Avulso',
    shortLabel: 'Freelancer',
    defaultDepartment: 'Geral',
    defaultContract: 'Freelancer',
    defaultRemunerationType: 'diaria',
    badgeClass: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    description: 'Substituições, projetos, eventos e demandas avulsas.',
  },
  {
    role: 'coordenador',
    label: 'Coordenador(a) Pedagógico',
    shortLabel: 'Coordenador(a)',
    defaultDepartment: 'Pedagógico',
    defaultContract: 'CLT',
    defaultRemunerationType: 'mensal',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    description: 'Coordenação docente, planejamento e acompanhamento.',
  },
  {
    role: 'financeiro',
    label: 'Financeiro / Administrativo',
    shortLabel: 'Financeiro',
    defaultDepartment: 'Financeiro',
    defaultContract: 'CLT',
    defaultRemunerationType: 'mensal',
    badgeClass: 'bg-lime-100 text-lime-800 border-lime-200',
    description: 'Contas a pagar/receber, cobranças e conciliação.',
  },
  {
    role: 'limpeza',
    label: 'Limpeza / Serviços Gerais',
    shortLabel: 'Limpeza',
    defaultDepartment: 'Operacional & Manutenção',
    defaultContract: 'CLT',
    defaultRemunerationType: 'mensal',
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-200',
    description: 'Higienização, organização e conservação da escola.',
  },
  {
    role: 'operacional',
    label: 'Operacional / Manutenção',
    shortLabel: 'Operacional',
    defaultDepartment: 'Operacional & Manutenção',
    defaultContract: 'CLT',
    defaultRemunerationType: 'mensal',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    description: 'Suporte técnico, portaria e manutenção predial.',
  },
];

export const REMUNERACAO_TIPO_LABELS: Record<RemuneracaoTipo, { label: string; short: string; unit: string }> = {
  mensal: { label: 'Salário Mensal Fixo', short: 'Mensal', unit: '/mês' },
  pro_labore: { label: 'Pró-Labore / Retirada', short: 'Pró-Labore', unit: '/mês' },
  hora: { label: 'Por Hora / Hora-Aula', short: 'Hora', unit: '/h' },
  diaria: { label: 'Por Diária / Evento', short: 'Diária', unit: '/dia' },
  comissao: { label: 'Somente Comissão / Bônus', short: 'Comissão', unit: '/mês' },
  fixo_comissao: { label: 'Fixo + Comissão (% sobre vendas)', short: 'Fixo + %', unit: '/mês' },
  fixo_fechamento: { label: 'Fixo + Fechamento (por matrícula)', short: 'Fixo + Matr.', unit: '/mês' },
};

const ROLE_PRIORITY: Record<UserProfile['role'], number> = {
  master: 100,
  socio: 90,
  diretor: 80,
  secretaria: 60,
  comercial: 50,
  marketing: 45,
  professor: 40,
  instrutor: 35,
  freelancer: 30,
  limpeza: 25,
  familia: 15,
  aluno: 10,
};

export function getCatalogItemForRole(role: Colaborador['role']): ColaboradorRoleCatalogItem {
  return (
    COLABORADOR_ROLE_CATALOG.find((item) => item.role === role) || {
      role,
      label: role === 'master' ? 'Admin do Sistema' : role,
      shortLabel: role === 'master' ? 'Admin' : role,
      defaultDepartment: 'Geral',
      defaultContract: 'CLT',
      defaultRemunerationType: 'mensal',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      description: '',
    }
  );
}

export function inferColaboradorRoleFromCargo(cargo: CargoRH): Colaborador['role'] {
  if (cargo.defaultRole) return cargo.defaultRole;
  const text = `${cargo.title} ${cargo.department}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (text.includes('socio') || text.includes('proprietario') || text.includes('dono')) return 'socio';
  if (text.includes('diretor')) return 'diretor';
  if (text.includes('coordenad')) return 'coordenador';
  if (text.includes('secretar') || text.includes('atendent') || text.includes('recepc')) return 'secretaria';
  if (text.includes('comercial') || text.includes('venda') || text.includes('consultor')) return 'comercial';
  if (text.includes('marketing') || text.includes('midia') || text.includes('social')) return 'marketing';
  if (text.includes('professor') || text.includes('docente')) return 'professor';
  if (text.includes('instrutor') || text.includes('monitor')) return 'instrutor';
  if (text.includes('freelanc') || text.includes('autonom')) return 'freelancer';
  if (text.includes('financ') || text.includes('contab')) return 'financeiro';
  if (text.includes('limpeza') || text.includes('faxin') || text.includes('servicos gerais')) return 'limpeza';
  if (text.includes('operacional') || text.includes('manutenc')) return 'operacional';
  return 'secretaria';
}

export function getAllUserRoles(
  user?: { role: UserProfile['role']; secondaryRoles?: UserProfile['role'][] } | null
): UserProfile['role'][] {
  if (!user) return [];
  const set = new Set<UserProfile['role']>([user.role]);
  for (const r of user.secondaryRoles || []) {
    if (r) set.add(r);
  }
  return Array.from(set);
}

export function userHasAnyRole(
  user: { role: UserProfile['role']; secondaryRoles?: UserProfile['role'][] } | null | undefined,
  allowed: readonly UserProfile['role'][]
): boolean {
  if (!user) return false;
  const roles = getAllUserRoles(user);
  return roles.some((r) => allowed.includes(r));
}

export function getAllColaboradorRoles(colab?: Pick<Colaborador, 'role' | 'secondaryRoles' | 'funcoes'> | null): Colaborador['role'][] {
  if (!colab) return [];
  const set = new Set<Colaborador['role']>();
  if (Array.isArray(colab.funcoes) && colab.funcoes.length > 0) {
    colab.funcoes.forEach((f) => {
      if (f?.role) set.add(f.role);
    });
  }
  if (colab.role) set.add(colab.role);
  (colab.secondaryRoles || []).forEach((r) => {
    if (r) set.add(r);
  });
  return Array.from(set);
}

export function colaboradorHasAnyRole(
  colab: Pick<Colaborador, 'role' | 'secondaryRoles' | 'funcoes'> | null | undefined,
  allowed: readonly Colaborador['role'][]
): boolean {
  if (!colab) return false;
  const roles = getAllColaboradorRoles(colab);
  return roles.some((r) => allowed.includes(r));
}

export function isColaboradorSocio(colab?: Pick<Colaborador, 'role' | 'secondaryRoles' | 'funcoes'> | null): boolean {
  return colaboradorHasAnyRole(colab, ['socio']);
}

export function isColaboradorPureSocio(colab?: Pick<Colaborador, 'role' | 'secondaryRoles' | 'funcoes'> | null): boolean {
  const roles = getAllColaboradorRoles(colab);
  return roles.length > 0 && roles.every((r) => r === 'socio');
}

export function isColaboradorPontoEnabled(
  colab?: Pick<Colaborador, 'role' | 'secondaryRoles' | 'funcoes' | 'pontoEnabled'> | null
): boolean {
  if (!colab) return true;
  // Pure Sócio never punches in
  if (isColaboradorPureSocio(colab)) return false;
  if (typeof colab.pontoEnabled === 'boolean') return colab.pontoEnabled;
  // Sócio accumulating another role defaults to exempt unless explicitly enabled
  if (isColaboradorSocio(colab)) return false;
  return true;
}

export function createDefaultFuncao(
  role: Colaborador['role'],
  overrides?: Partial<ColaboradorFuncao>
): ColaboradorFuncao {
  const cat = getCatalogItemForRole(role);
  return {
    id: `fn-${role}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    role,
    title: overrides?.title || cat.shortLabel,
    department: overrides?.department || cat.defaultDepartment,
    contractType: overrides?.contractType || cat.defaultContract,
    remunerationType: overrides?.remunerationType || cat.defaultRemunerationType,
    amount: typeof overrides?.amount === 'number' && Number.isFinite(overrides.amount) ? Math.max(0, overrides.amount) : 0,
    commissionPercent:
      overrides?.commissionPercent !== undefined && Number.isFinite(Number(overrides.commissionPercent))
        ? Math.max(0, Number(overrides.commissionPercent))
        : undefined,
    closingBonusPerEnrollment:
      overrides?.closingBonusPerEnrollment !== undefined &&
      Number.isFinite(Number(overrides.closingBonusPerEnrollment))
        ? Math.max(0, Number(overrides.closingBonusPerEnrollment))
        : undefined,
    expectedUnits: overrides?.expectedUnits,
    notes: overrides?.notes,
  };
}

/**
 * Returns the structured list of accumulated functions for a Colaborador,
 * gracefully synthesizing a backwards-compatible list for legacy single-role records.
 */
export function getColaboradorFunctions(colab: Colaborador): ColaboradorFuncao[] {
  if (Array.isArray(colab.funcoes) && colab.funcoes.length > 0) {
    return colab.funcoes.map((f, idx) => ({
      ...f,
      id: f.id || `fn-${colab.id}-${idx}`,
      amount: Number.isFinite(Number(f.amount)) ? Math.max(0, Number(f.amount)) : 0,
      commissionPercent:
        f.commissionPercent !== undefined && Number.isFinite(Number(f.commissionPercent))
          ? Math.max(0, Number(f.commissionPercent))
          : undefined,
      closingBonusPerEnrollment:
        f.closingBonusPerEnrollment !== undefined &&
        Number.isFinite(Number(f.closingBonusPerEnrollment))
          ? Math.max(0, Number(f.closingBonusPerEnrollment))
          : undefined,
      expectedUnits:
        f.expectedUnits !== undefined && Number.isFinite(Number(f.expectedUnits))
          ? Math.max(0, Number(f.expectedUnits))
          : undefined,
    }));
  }

  const isHourly =
    (colab.contractType === 'Horista' || colab.contractType === 'Freelancer' || colab.role === 'professor' || colab.role === 'instrutor') &&
    Boolean(colab.hourlyRate && colab.hourlyRate > 0) &&
    !(colab.baseSalary && colab.baseSalary > 0);

  const list: ColaboradorFuncao[] = [];

  if (colab.baseSalary && colab.baseSalary > 0 && colab.hourlyRate && colab.hourlyRate > 0) {
    // Legacy record that had both salary and hourly rate
    list.push({
      id: `fn-${colab.id}-base`,
      role: colab.role,
      title: colab.jobTitle || getCatalogItemForRole(colab.role).shortLabel,
      department: colab.department,
      contractType: colab.contractType === 'Horista' ? 'CLT' : colab.contractType,
      remunerationType: colab.role === 'socio' ? 'pro_labore' : 'mensal',
      amount: Number(colab.baseSalary),
    });
    list.push({
      id: `fn-${colab.id}-hora`,
      role: colab.role === 'instrutor' ? 'instrutor' : 'professor',
      title: 'Aulas / Hora-Aula',
      department: 'Pedagógico',
      contractType: 'Horista',
      remunerationType: 'hora',
      amount: Number(colab.hourlyRate),
    });
  } else {
    list.push({
      id: `fn-${colab.id}-0`,
      role: colab.role,
      title: colab.jobTitle || getCatalogItemForRole(colab.role).shortLabel,
      department: colab.department,
      contractType: colab.contractType,
      remunerationType:
        colab.role === 'socio'
          ? 'pro_labore'
          : isHourly
          ? 'hora'
          : colab.contractType === 'Freelancer' && !colab.baseSalary
          ? 'hora'
          : 'mensal',
      amount: isHourly ? Number(colab.hourlyRate || 0) : Number(colab.baseSalary || colab.hourlyRate || 0),
    });
  }

  // Append any secondaryRoles without duplicates
  const seen = new Set(list.map((f) => f.role));
  for (const sec of colab.secondaryRoles || []) {
    if (!seen.has(sec)) {
      seen.add(sec);
      const cat = getCatalogItemForRole(sec);
      list.push({
        id: `fn-${colab.id}-${sec}`,
        role: sec,
        title: cat.shortLabel,
        department: cat.defaultDepartment,
        contractType: cat.defaultContract,
        remunerationType: cat.defaultRemunerationType,
        amount: 0,
      });
    }
  }

  return list;
}

/**
 * Given a list of accumulated ColaboradorFuncao entries, picks the highest-privilege
 * primary auth role and deduplicated secondary auth roles for login/RBAC synchronization.
 */
export function resolveAuthRolesFromFunctions(
  funcoes: Pick<ColaboradorFuncao, 'role'>[]
): { primaryAuthRole: UserProfile['role']; secondaryAuthRoles: UserProfile['role'][] } {
  const mapped = Array.from(
    new Set(funcoes.map((f) => mapColaboradorRoleToAuthRole(f.role)))
  );
  if (mapped.length === 0) {
    return { primaryAuthRole: 'secretaria', secondaryAuthRoles: [] };
  }
  mapped.sort((a, b) => (ROLE_PRIORITY[b] || 0) - (ROLE_PRIORITY[a] || 0));
  return {
    primaryAuthRole: mapped[0],
    secondaryAuthRoles: mapped.slice(1),
  };
}

export function resolvePrimaryColaboradorRole(
  funcoes: Pick<ColaboradorFuncao, 'role'>[]
): { primaryRole: Colaborador['role']; secondaryRoles: Colaborador['role'][] } {
  const unique = Array.from(new Set(funcoes.map((f) => f.role)));
  if (unique.length === 0) {
    return { primaryRole: 'secretaria', secondaryRoles: [] };
  }
  unique.sort(
    (a, b) =>
      (ROLE_PRIORITY[mapColaboradorRoleToAuthRole(b)] || 0) -
      (ROLE_PRIORITY[mapColaboradorRoleToAuthRole(a)] || 0)
  );
  return {
    primaryRole: unique[0],
    secondaryRoles: unique.slice(1),
  };
}

export function formatCombinedJobTitle(funcoes: Pick<ColaboradorFuncao, 'title'>[]): string {
  const titles = Array.from(
    new Set(funcoes.map((f) => (f.title || '').trim()).filter(Boolean))
  );
  if (titles.length === 0) return 'Colaborador(a)';
  return titles.join(' • ');
}

export interface FuncaoRemuneracaoCalculada {
  funcao: ColaboradorFuncao;
  typeLabel: string;
  unitsLabel: string;
  pontosCount: number;
  minutosBrutos: number;
  minutosDesconto: number;
  minutosLiquidos: number;
  horasLiquidas: number;
  fixedPart: number;
  variablePart: number;
  gross: number;
  discount: number;
  net: number;
  estimatedMonthly: number;
  isVariable: boolean;
}

export interface ColaboradorRemuneracaoResumo {
  items: FuncaoRemuneracaoCalculada[];
  totalFixo: number; // parcelas fixas mensais (mensal + parte fixa de fixo_comissao / fixo_fechamento)
  totalProLabore: number; // pro_labore
  totalVariavel: number; // hora + diaria + comissoes + fechamento por matricula
  totalBruto: number;
  totalDescontos: number;
  totalUnificado: number; // exact total to pay in the period
  totalEstimadoMensal: number; // used inside editor preview / card when no pontos yet
  totalMinutosBrutos: number;
  totalMinutosDescontados: number;
  totalMinutosLiquidos: number;
  totalPontos: number;
  hasMultipleFunctions: boolean;
  hasHourlyOrDaily: boolean;
}

export interface ClosingCommercialContext {
  contracts?: Contract[];
  leads?: Lead[];
  mesAno?: string;
}

function normalizeSellerCompare(value?: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function computeCommercialMetricsForColab(
  colabName: string,
  colabId: string | undefined,
  closingContext?: ClosingCommercialContext
): { salesTotal: number; closedEnrollments: number } {
  if (!closingContext) return { salesTotal: 0, closedEnrollments: 0 };
  const target = normalizeSellerCompare(colabName);
  if (!target && !colabId) return { salesTotal: 0, closedEnrollments: 0 };
  const mesAno = closingContext.mesAno || '';

  const splitMatchesColab = (split: { colaboradorId?: string; name?: string }) => {
    if (colabId && split.colaboradorId && split.colaboradorId === colabId) return true;
    return Boolean(target && normalizeSellerCompare(split.name) === target);
  };

  let salesTotalAcc = 0;
  const countedKeys = new Set<string>();
  const enrollmentWeights = new Map<string, number>();

  (closingContext.contracts || []).forEach((c) => {
    if (!c || c.status === 'Cancelado') return;
    if (mesAno && !(c.startDate || '').startsWith(mesAno)) return;

    const totalAmt = Number.isFinite(Number(c.totalAmount)) ? Number(c.totalAmount) : 0;
    const key = c.studentId ? `st:${c.studentId}` : `ctr:${c.id}`;

    if (c.saleSplits && c.saleSplits.length > 0) {
      const matchedSplits = c.saleSplits.filter(splitMatchesColab);
      if (matchedSplits.length === 0) return;

      let amtForColab = 0;
      let weightForColab = 0;
      matchedSplits.forEach((sp) => {
        const computedAmt =
          typeof sp.computedAmount === 'number'
            ? sp.computedAmount
            : sp.shareType === 'amount'
            ? Number(sp.value || 0)
            : (totalAmt * Number(sp.value || 0)) / 100;
        const computedPct =
          typeof sp.computedPercent === 'number'
            ? sp.computedPercent
            : sp.shareType === 'percent'
            ? Number(sp.value || 0)
            : totalAmt > 0
            ? (computedAmt / totalAmt) * 100
            : 100 / c.saleSplits!.length;

        amtForColab += Number.isFinite(computedAmt) ? computedAmt : 0;
        weightForColab += Number.isFinite(computedPct) ? computedPct / 100 : 0;
      });

      salesTotalAcc += amtForColab;
      countedKeys.add(key);
      if (c.leadId) countedKeys.add(`lead:${c.leadId}`);
      enrollmentWeights.set(key, Math.min(1, weightForColab));
    } else if (target && normalizeSellerCompare(c.sellerName) === target) {
      salesTotalAcc += totalAmt;
      countedKeys.add(key);
      if (c.leadId) countedKeys.add(`lead:${c.leadId}`);
      enrollmentWeights.set(key, 1);
    }
  });

  (closingContext.leads || []).forEach((l) => {
    if (!l) return;
    if (l.stage !== 'matriculado' && !l.convertedStudentId) return;
    const refDate = l.closedAt || l.createdAt || '';
    if (mesAno && !refDate.startsWith(mesAno)) return;

    const studentKey = l.convertedStudentId ? `st:${l.convertedStudentId}` : `lead:${l.id}`;
    if (countedKeys.has(studentKey) || countedKeys.has(`lead:${l.id}`)) return;

    const leadVal = Number.isFinite(Number(l.closedValue))
      ? Number(l.closedValue)
      : Number(l.estimatedValue || 0);

    if (l.closingSplits && l.closingSplits.length > 0) {
      const matchedSplits = l.closingSplits.filter(splitMatchesColab);
      if (matchedSplits.length === 0) return;

      let amtForColab = 0;
      let weightForColab = 0;
      matchedSplits.forEach((sp) => {
        const computedAmt =
          typeof sp.computedAmount === 'number'
            ? sp.computedAmount
            : sp.shareType === 'amount'
            ? Number(sp.value || 0)
            : (leadVal * Number(sp.value || 0)) / 100;
        const computedPct =
          typeof sp.computedPercent === 'number'
            ? sp.computedPercent
            : sp.shareType === 'percent'
            ? Number(sp.value || 0)
            : leadVal > 0
            ? (computedAmt / leadVal) * 100
            : 100 / l.closingSplits!.length;

        amtForColab += Number.isFinite(computedAmt) ? computedAmt : 0;
        weightForColab += Number.isFinite(computedPct) ? computedPct / 100 : 0;
      });

      salesTotalAcc += amtForColab;
      countedKeys.add(studentKey);
      enrollmentWeights.set(studentKey, Math.min(1, weightForColab));
    } else if (target && normalizeSellerCompare(l.assignedTo) === target) {
      salesTotalAcc += leadVal;
      countedKeys.add(studentKey);
      enrollmentWeights.set(studentKey, 1);
    }
  });

  const closedEnrollments = Number(
    Array.from(enrollmentWeights.values())
      .reduce((acc, w) => acc + w, 0)
      .toFixed(2)
  );

  return {
    salesTotal: Number(salesTotalAcc.toFixed(2)),
    closedEnrollments,
  };
}

/**
 * Computes separate monthly remuneration per accumulated function AND unified total,
 * ensuring each PontoRecord is counted AT MOST ONCE (never double-counted).
 */
export function computeColaboradorMonthlyRemuneration(
  colab: Colaborador,
  pontosDoMes: PontoRecord[],
  closingContext?: ClosingCommercialContext
): ColaboradorRemuneracaoResumo {
  const funcoes = getColaboradorFunctions(colab);
  const hourlyFns = funcoes.filter((f) => f.remunerationType === 'hora');
  const commercialMetrics = computeCommercialMetricsForColab(colab.name, colab.id, closingContext);

  // Assign each ponto record to a single hourly function (explicit funcaoId first,
  // then aula_turma -> professor/instrutor, otherwise first hourly function).
  const pontosByFuncaoId = new Map<string, PontoRecord[]>();
  funcoes.forEach((f) => pontosByFuncaoId.set(f.id, []));

  const defaultDocenteFn =
    hourlyFns.find((f) => f.role === 'professor' || f.role === 'instrutor') || hourlyFns[0];
  const defaultOtherHourlyFn =
    hourlyFns.find((f) => f.id !== defaultDocenteFn?.id) || defaultDocenteFn;

  for (const p of pontosDoMes) {
    if (p.funcaoId && pontosByFuncaoId.has(p.funcaoId)) {
      pontosByFuncaoId.get(p.funcaoId)!.push(p);
      continue;
    }
    if (hourlyFns.length === 1) {
      pontosByFuncaoId.get(hourlyFns[0].id)!.push(p);
    } else if (hourlyFns.length > 1) {
      const target = p.tipo === 'aula_turma' ? defaultDocenteFn : defaultOtherHourlyFn;
      if (target) pontosByFuncaoId.get(target.id)!.push(p);
    } else {
      // No hourly function: attach to first diaria function if any, for distinct-days display
      const diariaFn = funcoes.find((f) => f.remunerationType === 'diaria');
      if (diariaFn) pontosByFuncaoId.get(diariaFn.id)!.push(p);
    }
  }

  const items: FuncaoRemuneracaoCalculada[] = funcoes.map((fn) => {
    const typeMeta = REMUNERACAO_TIPO_LABELS[fn.remunerationType] || REMUNERACAO_TIPO_LABELS.mensal;
    const assigned = pontosByFuncaoId.get(fn.id) || [];
    const amount = Number.isFinite(Number(fn.amount)) ? Math.max(0, Number(fn.amount)) : 0;

    if (fn.remunerationType === 'mensal' || fn.remunerationType === 'pro_labore') {
      const val = Number(amount.toFixed(2));
      return {
        funcao: fn,
        typeLabel: typeMeta.short,
        unitsLabel: fn.remunerationType === 'pro_labore' ? 'Retirada mensal' : 'Fixo mensal',
        pontosCount: 0,
        minutosBrutos: 0,
        minutosDesconto: 0,
        minutosLiquidos: 0,
        horasLiquidas: 0,
        fixedPart: fn.remunerationType === 'mensal' ? val : 0,
        variablePart: 0,
        gross: val,
        discount: 0,
        net: val,
        estimatedMonthly: val,
        isVariable: false,
      };
    }

    if (fn.remunerationType === 'comissao') {
      const pct = Math.max(0, Number(fn.commissionPercent || 0));
      const salesCommission =
        pct > 0 && commercialMetrics.salesTotal > 0
          ? Number(((commercialMetrics.salesTotal * pct) / 100).toFixed(2))
          : 0;
      const val = Number((amount + salesCommission).toFixed(2));
      const expectedSales = fn.expectedUnits && fn.expectedUnits > 0 ? fn.expectedUnits : 0;
      const estimatedMonthly = Number(
        (
          amount +
          (salesCommission > 0 ? salesCommission : (expectedSales * pct) / 100)
        ).toFixed(2)
      );
      return {
        funcao: fn,
        typeLabel: typeMeta.short,
        unitsLabel:
          pct > 0
            ? commercialMetrics.salesTotal > 0
              ? `${pct}% s/ ${formatCurrencyBRL(commercialMetrics.salesTotal)}${amount > 0 ? ` + bônus ${formatCurrencyBRL(amount)}` : ''}`
              : `${pct}% sobre vendas${amount > 0 ? ` + bônus ${formatCurrencyBRL(amount)}` : ''}`
            : 'Comissão / bônus previsto',
        pontosCount: 0,
        minutosBrutos: 0,
        minutosDesconto: 0,
        minutosLiquidos: 0,
        horasLiquidas: 0,
        fixedPart: 0,
        variablePart: val,
        gross: val,
        discount: 0,
        net: val,
        estimatedMonthly,
        isVariable: true,
      };
    }

    if (fn.remunerationType === 'fixo_comissao') {
      const fixedVal = Number(amount.toFixed(2));
      const pct = Math.max(0, Number(fn.commissionPercent || 0));
      const salesTotal = commercialMetrics.salesTotal;
      const commissionVal =
        pct > 0 && salesTotal > 0 ? Number(((salesTotal * pct) / 100).toFixed(2)) : 0;
      const net = Number((fixedVal + commissionVal).toFixed(2));
      const expectedSales = fn.expectedUnits && fn.expectedUnits > 0 ? fn.expectedUnits : 0;
      const estimatedMonthly = Number(
        (
          fixedVal +
          (commissionVal > 0 ? commissionVal : (expectedSales * pct) / 100)
        ).toFixed(2)
      );

      return {
        funcao: fn,
        typeLabel: typeMeta.short,
        unitsLabel:
          salesTotal > 0
            ? `Fixo ${formatCurrencyBRL(fixedVal)} + ${pct}% s/ ${formatCurrencyBRL(salesTotal)} (${commercialMetrics.closedEnrollments} matr.)`
            : expectedSales > 0
            ? `Fixo ${formatCurrencyBRL(fixedVal)} + ${pct}% (prev. s/ ${formatCurrencyBRL(expectedSales)})`
            : `Fixo ${formatCurrencyBRL(fixedVal)} + ${pct}% de comissão`,
        pontosCount: 0,
        minutosBrutos: 0,
        minutosDesconto: 0,
        minutosLiquidos: 0,
        horasLiquidas: 0,
        fixedPart: fixedVal,
        variablePart: commissionVal,
        gross: net,
        discount: 0,
        net,
        estimatedMonthly,
        isVariable: true,
      };
    }

    if (fn.remunerationType === 'fixo_fechamento') {
      const fixedVal = Number(amount.toFixed(2));
      const bonusPerEnrollment = Math.max(0, Number(fn.closingBonusPerEnrollment || 0));
      const closedCount = closingContext ? commercialMetrics.closedEnrollments : 0;
      const closingEarnings = Number((closedCount * bonusPerEnrollment).toFixed(2));
      const net = Number((fixedVal + closingEarnings).toFixed(2));
      const expectedClosings = fn.expectedUnits && fn.expectedUnits > 0 ? fn.expectedUnits : 0;
      const estimatedMonthly = Number(
        (
          fixedVal +
          (closedCount > 0 ? closingEarnings : expectedClosings * bonusPerEnrollment)
        ).toFixed(2)
      );

      return {
        funcao: fn,
        typeLabel: typeMeta.short,
        unitsLabel:
          closedCount > 0
            ? `Fixo ${formatCurrencyBRL(fixedVal)} + ${closedCount} matr. × ${formatCurrencyBRL(bonusPerEnrollment)}`
            : expectedClosings > 0
            ? `Fixo ${formatCurrencyBRL(fixedVal)} + ${formatCurrencyBRL(bonusPerEnrollment)}/matr. (prev. ${expectedClosings})`
            : `Fixo ${formatCurrencyBRL(fixedVal)} + ${formatCurrencyBRL(bonusPerEnrollment)}/matrícula fechada`,
        pontosCount: 0,
        minutosBrutos: 0,
        minutosDesconto: 0,
        minutosLiquidos: 0,
        horasLiquidas: 0,
        fixedPart: fixedVal,
        variablePart: closingEarnings,
        gross: net,
        discount: 0,
        net,
        estimatedMonthly,
        isVariable: true,
      };
    }

    if (fn.remunerationType === 'diaria') {
      const distinctDays = new Set(assigned.map((p) => p.date)).size;
      const expected = fn.expectedUnits && fn.expectedUnits > 0 ? fn.expectedUnits : 0;
      // Use logged distinct days if explicitly tagged/present, else fall back to expectedUnits
      const billedDays = distinctDays > 0 ? distinctDays : expected;
      const net = Number((billedDays * amount).toFixed(2));
      const estimatedMonthly = Number(((expected || distinctDays) * amount).toFixed(2));
      return {
        funcao: fn,
        typeLabel: typeMeta.short,
        unitsLabel:
          billedDays > 0
            ? `${billedDays} ${billedDays === 1 ? 'diária' : 'diárias'} × R$ ${amount.toFixed(2)}`
            : `R$ ${amount.toFixed(2)}/dia (sem diárias)`,
        pontosCount: assigned.length,
        minutosBrutos: assigned.reduce((s, p) => s + p.durationMinutes + (p.discountMinutes || 0), 0),
        minutosDesconto: assigned.reduce((s, p) => s + (p.discountMinutes || 0), 0),
        minutosLiquidos: assigned.reduce((s, p) => s + p.durationMinutes, 0),
        horasLiquidas: Number(
          (assigned.reduce((s, p) => s + p.durationMinutes, 0) / 60).toFixed(2)
        ),
        fixedPart: 0,
        variablePart: net,
        gross: net,
        discount: 0,
        net,
        estimatedMonthly,
        isVariable: true,
      };
    }

    // 'hora'
    const minBrutos = assigned.reduce((s, p) => s + p.durationMinutes + (p.discountMinutes || 0), 0);
    const minDesc = assigned.reduce((s, p) => s + (p.discountMinutes || 0), 0);
    const minLiq = assigned.reduce((s, p) => s + p.durationMinutes, 0);
    const hrsLiq = Number((minLiq / 60).toFixed(2));
    const gross = Number(((minBrutos / 60) * amount).toFixed(2));
    const discount = Number(((minDesc / 60) * amount).toFixed(2));
    const net = Number((hrsLiq * amount).toFixed(2));
    const expectedHrs = fn.expectedUnits && fn.expectedUnits > 0 ? fn.expectedUnits : 0;
    const estimatedMonthly = Number(((expectedHrs > 0 ? expectedHrs : hrsLiq) * amount).toFixed(2));

    return {
      funcao: fn,
      typeLabel: typeMeta.short,
      unitsLabel:
        minLiq > 0
          ? `${hrsLiq}h × R$ ${amount.toFixed(2)}/h`
          : expectedHrs > 0
          ? `0h apuradas (prev. ${expectedHrs}h × R$ ${amount.toFixed(2)})`
          : `R$ ${amount.toFixed(2)}/h`,
      pontosCount: assigned.length,
      minutosBrutos: minBrutos,
      minutosDesconto: minDesc,
      minutosLiquidos: minLiq,
      horasLiquidas: hrsLiq,
      fixedPart: 0,
      variablePart: net,
      gross,
      discount,
      net,
      estimatedMonthly,
      isVariable: true,
    };
  });

  const totalFixo = Number(items.reduce((s, i) => s + i.fixedPart, 0).toFixed(2));
  const totalProLabore = Number(
    items
      .filter((i) => i.funcao.remunerationType === 'pro_labore')
      .reduce((s, i) => s + i.net, 0)
      .toFixed(2)
  );
  const totalVariavel = Number(items.reduce((s, i) => s + i.variablePart, 0).toFixed(2));
  const totalBruto = Number(items.reduce((s, i) => s + i.gross, 0).toFixed(2));
  const totalDescontos = Number(items.reduce((s, i) => s + i.discount, 0).toFixed(2));
  const totalUnificado = Number(items.reduce((s, i) => s + i.net, 0).toFixed(2));
  const totalEstimadoMensal = Number(
    items.reduce((s, i) => s + i.estimatedMonthly, 0).toFixed(2)
  );

  return {
    items,
    totalFixo,
    totalProLabore,
    totalVariavel,
    totalBruto,
    totalDescontos,
    totalUnificado,
    totalEstimadoMensal,
    totalMinutosBrutos: pontosDoMes.reduce(
      (s, p) => s + p.durationMinutes + (p.discountMinutes || 0),
      0
    ),
    totalMinutosDescontados: pontosDoMes.reduce((s, p) => s + (p.discountMinutes || 0), 0),
    totalMinutosLiquidos: pontosDoMes.reduce((s, p) => s + p.durationMinutes, 0),
    totalPontos: pontosDoMes.length,
    hasMultipleFunctions: funcoes.length > 1,
    hasHourlyOrDaily: funcoes.some(
      (f) => f.remunerationType === 'hora' || f.remunerationType === 'diaria'
    ),
  };
}
