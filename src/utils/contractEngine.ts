import {
  ContractTemplate,
  SchoolInfo,
  Student,
  ClassItem,
  Course,
  SchoolRepresentative,
  Billet,
  Contract,
  ContractAddendum,
  StudentCourseEnrollment,
} from '../types';
import {
  getEffectiveContratanteFromStudent,
  isGenericSellerPlaceholder,
  summarizeContractedCourses,
} from './staffHelpers';

export interface PlaceholderInfo {
  tag: string;
  label: string;
  category: 'empresa' | 'contratante' | 'aluno' | 'curso' | 'contrato' | 'turma' | 'vendedor' | 'material';
  example: string;
}

export const CONTRACT_PLACEHOLDERS: PlaceholderInfo[] = [
  { tag: '{{contrato.numero}}', label: 'Número do Contrato', category: 'contrato', example: 'CTR-2026-0042' },
  { tag: '{{empresa.nome}}', label: 'Nome / Razão Social da Escola', category: 'empresa', example: 'GUIE Escola de Idiomas & Tecnologia Ltda' },
  { tag: '{{empresa.cnpj}}', label: 'CNPJ da Escola', category: 'empresa', example: '12.345.678/0001-90' },
  { tag: '{{contratante.nome}}', label: 'Nome do Contratante / Responsável', category: 'contratante', example: 'Maria Helena de Oliveira' },
  { tag: '{{contratante.cpf_cnpj}}', label: 'CPF/CNPJ do Contratante', category: 'contratante', example: '211.345.678-90' },
  { tag: '{{contratante.rg}}', label: 'RG do Contratante / Responsável', category: 'contratante', example: '12.345.678-9' },
  { tag: '{{contratante.profissao}}', label: 'Profissão do Contratante / Responsável', category: 'contratante', example: 'Comerciante' },
  { tag: '{{contratante.data_nascimento}}', label: 'Data de Nascimento do Contratante', category: 'contratante', example: '15/05/1980' },
  { tag: '{{aluno.nome}}', label: 'Nome do Aluno', category: 'aluno', example: 'Lucas Gabriel Oliveira' },
  { tag: '{{aluno.matricula}}', label: 'Número da Matrícula do Aluno', category: 'aluno', example: 'MAT-0145' },
  { tag: '{{curso.nome}}', label: 'Nome do(s) Curso(s)', category: 'curso', example: 'ADM + Informática' },
  { tag: '{{contrato.cursos_contratados}}', label: 'Cursos Contratados (Detalhado)', category: 'curso', example: 'ADM (Seg 19h) + Informática (Qua 19h)' },
  { tag: '{{plano.nome}}', label: 'Nome da Turma / Modalidade', category: 'turma', example: 'ING-A1-NOTURNO' },
  { tag: '{{contrato.valor_total}}', label: 'Valor Total Contratado', category: 'contrato', example: 'R$ 3.360,00' },
  { tag: '{{contrato.valor_curso}}', label: 'Valor do Curso (Soma das Parcelas)', category: 'contrato', example: 'R$ 3.000,00' },
  { tag: '{{contrato.valor_matricula}}', label: 'Valor da Matrícula', category: 'contrato', example: 'R$ 99,90' },
  { tag: '{{contrato.vencimento_matricula}}', label: 'Vencimento da Matrícula', category: 'contrato', example: '10/10/2026' },
  { tag: '{{contrato.quantidade_parcelas}}', label: 'Quantidade de Parcelas', category: 'contrato', example: '12' },
  { tag: '{{contrato.valor_parcela}}', label: 'Valor da Parcela Mensal', category: 'contrato', example: 'R$ 280,00' },
  { tag: '{{contrato.dia_vencimento}}', label: 'Dia do Vencimento (Boleto)', category: 'contrato', example: '10' },
  { tag: '{{contrato.data_inicio}}', label: 'Data de Início do Contrato', category: 'contrato', example: '05/02/2026' },
  { tag: '{{contrato.data_termino}}', label: 'Data de Término do Contrato', category: 'contrato', example: '05/02/2027' },
  { tag: '{{turma.dias_semana}}', label: 'Dias das Aulas', category: 'turma', example: 'Segunda e Quarta' },
  { tag: '{{turma.horario_inicio}}', label: 'Horário de Início das Aulas', category: 'turma', example: '19:00' },
  { tag: '{{turma.horario_termino}}', label: 'Horário de Término das Aulas', category: 'turma', example: '20:30' },
  { tag: '{{vendedor.nome}}', label: 'Nome do Vendedor / Consultor', category: 'vendedor', example: 'Juliana Prado (Consultora Comercial)' },
  { tag: '{{representante_escola.nome}}', label: 'Representante Autorizado da Escola', category: 'empresa', example: 'Dr. Carlos Eduardo Guimarães' },

  // Marcadores complementares para Unidade/Foro e Ficha de Matrícula
  { tag: '{{empresa.fantasia}}', label: 'Nome Fantasia / Unidade', category: 'empresa', example: 'GUIE Unidade Centro' },
  { tag: '{{empresa.endereco}}', label: 'Endereço da Unidade', category: 'empresa', example: 'R. Dr. Mário Ramos, 273 - Centro' },
  { tag: '{{empresa.cidade}}', label: 'Cidade / Comarca da Escola', category: 'empresa', example: 'Barra Mansa' },
  { tag: '{{empresa.estado}}', label: 'Estado (UF) da Escola', category: 'empresa', example: 'RJ' },
  { tag: '{{empresa.telefone}}', label: 'Telefone da Unidade', category: 'empresa', example: '(24) 3322-4676' },
  { tag: '{{empresa.email}}', label: 'E-mail Institucional da Escola', category: 'empresa', example: 'contato@escola.com.br' },
  { tag: '{{empresa.diretor}}', label: 'Diretor / Responsável Legal da Escola', category: 'empresa', example: 'Prof. Roberto Fernandes' },
  { tag: '{{aluno.data_nascimento}}', label: 'Data de Nascimento do Aluno', category: 'aluno', example: '25/03/1974' },
  { tag: '{{aluno.profissao}}', label: 'Profissão do Aluno', category: 'aluno', example: 'Auxiliar de Saúde Bucal' },
  { tag: '{{aluno.cpf}}', label: 'CPF do Aluno', category: 'aluno', example: '106.251.907-85' },
  { tag: '{{aluno.rg}}', label: 'RG do Aluno', category: 'aluno', example: '12.345.678-9' },
  { tag: '{{aluno.endereco}}', label: 'Endereço Completo do Aluno', category: 'aluno', example: 'Rua Miguel Gomes de Souza, N 870' },
  { tag: '{{aluno.cep}}', label: 'CEP do Aluno', category: 'aluno', example: '27336-410' },
  { tag: '{{aluno.telefone}}', label: 'Telefone do Aluno', category: 'aluno', example: '(24) 99947-7435' },
  { tag: '{{curso.duracao}}', label: 'Duração / Carga Horária do Curso', category: 'curso', example: '12 meses (120h)' },
  { tag: '{{turma.horario}}', label: 'Horário Completo das Aulas', category: 'turma', example: '18:00 às 20:00 horas' },
  { tag: '{{contrato.data_emissao}}', label: 'Data de Emissão da Ficha', category: 'contrato', example: '02/12/2026' },
  { tag: '{{contrato.data_entrada}}', label: 'Data do Pagamento da Entrada', category: 'contrato', example: '11/02/2026' },
  { tag: '{{contrato.forma_pagamento}}', label: 'Forma de Pagamento', category: 'contrato', example: 'PIX' },
  { tag: '{{contrato.taxa_administrativa}}', label: 'Taxa Administrativa por Boleto', category: 'contrato', example: 'R$ 0,00' },
  { tag: '{{contrato.desconto_pontualidade}}', label: 'Desconto de Pontualidade (%)', category: 'contrato', example: '10%' },
  { tag: '{{material.valor}}', label: 'Valor do Material Didático', category: 'material', example: 'R$ 350,00' },
  { tag: '{{material.apostilas}}', label: 'Quantidade de Apostilas', category: 'material', example: '4' },
  { tag: '{{material.forma_pagamento}}', label: 'Forma de Pagamento do Material', category: 'material', example: 'Isento' },
  { tag: '{{material.parcelas}}', label: 'Quantidade de Parcelas do Material', category: 'material', example: '0' },
];

export function formatBRL(amount: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amount || 0);
}

export function parseNumericMaterialFallback(raw?: string): number {
  if (!raw) return 0;
  const cleaned = String(raw).trim().replace(/^R\$\s*/i, '');
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(cleaned)) {
    return 0;
  }
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  const num = Number(normalized);
  return Number.isFinite(num) && num > 0 ? Number(num.toFixed(2)) : 0;
}

export function formatDateBRL(dateStr?: string): string {
  if (!dateStr) return '';
  const trimmed = String(dateStr).trim();
  if (!trimmed) return '';
  try {
    const cleanDate = trimmed.split('T')[0];
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(cleanDate)) {
      return cleanDate;
    }
    const parts = cleanDate.split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return '';
    return parsed.toLocaleDateString('pt-BR');
  } catch {
    return '';
  }
}

export function formatSafeDateBRL(dateStr?: string, fallback = '—'): string {
  return formatDateBRL(dateStr) || fallback;
}

/**
 * Computes the contract end date from an entry/start ISO date (`YYYY-MM-DD`) and
 * installment count, preserving the entry calendar day (e.g. 02/01/2026 + 24x => 02/01/2028),
 * clamping only to each target month's last valid day.
 */
export function calculateInstallmentEndDate(
  baseDateIso?: string,
  installments = 12,
  _dueDay?: number
): string {
  if (!baseDateIso) return '';
  const clean = String(baseDateIso).trim().split('T')[0];
  let year = 0;
  let month = 0;
  let day = 1;

  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const [y, m, d] = clean.split('-').map(Number);
    year = y;
    month = m;
    day = d;
  } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) {
    const [d, m, y] = clean.split('/').map(Number);
    year = y;
    month = m;
    day = d;
  } else {
    return '';
  }

  if (!year || !month) return '';
  const count = Math.max(1, Math.round(Number(installments) || 1));
  const clampedDay = Math.max(1, Math.min(31, Math.round(Number(day || 1))));
  const totalMonthsIndex = year * 12 + (month - 1) + count;
  const targetYear = Math.floor(totalMonthsIndex / 12);
  const targetMonthZero = totalMonthsIndex % 12;
  const daysInTargetMonth = new Date(targetYear, targetMonthZero + 1, 0).getDate();
  const targetDay = Math.min(clampedDay, daysInTargetMonth);

  return `${String(targetYear).padStart(4, '0')}-${String(targetMonthZero + 1).padStart(
    2,
    '0'
  )}-${String(targetDay).padStart(2, '0')}`;
}

/**
 * Computes the first installment due date (following month after entry) and
 * the last installment due date using the billet due day (1..31).
 */
export function calculateInstallmentScheduleDates(
  entryDateIso?: string,
  installments = 12,
  dueDay = 10
): { firstInstallmentDueDate: string; lastInstallmentDueDate: string } {
  if (!entryDateIso) {
    return { firstInstallmentDueDate: '', lastInstallmentDueDate: '' };
  }
  const clean = String(entryDateIso).trim().split('T')[0];
  let year = 0;
  let month = 0;
  let day = 1;

  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const [y, m, d] = clean.split('-').map(Number);
    year = y;
    month = m;
    day = d;
  } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) {
    const [d, m, y] = clean.split('/').map(Number);
    year = y;
    month = m;
    day = d;
  } else {
    return { firstInstallmentDueDate: '', lastInstallmentDueDate: '' };
  }

  if (!year || !month) {
    return { firstInstallmentDueDate: '', lastInstallmentDueDate: '' };
  }

  const count = Math.max(1, Math.round(Number(installments) || 1));
  const clampedDue = Math.max(1, Math.min(31, Math.round(Number(dueDay || day || 10))));

  const formatMonthOffset = (offset: number) => {
    const totalMonthsIndex = year * 12 + (month - 1) + offset;
    const targetYear = Math.floor(totalMonthsIndex / 12);
    const targetMonthZero = totalMonthsIndex % 12;
    const daysInTargetMonth = new Date(targetYear, targetMonthZero + 1, 0).getDate();
    const targetDay = Math.min(clampedDue, daysInTargetMonth);
    return `${String(targetYear).padStart(4, '0')}-${String(targetMonthZero + 1).padStart(
      2,
      '0'
    )}-${String(targetDay).padStart(2, '0')}`;
  };

  return {
    firstInstallmentDueDate: formatMonthOffset(1),
    lastInstallmentDueDate: formatMonthOffset(count),
  };
}

export interface EnrollmentFeeStatusInfo {
  rawStatus: 'Pago' | 'Agendado';
  effectiveStatus: 'Pago' | 'Agendado' | 'Pendente';
  isOverdue: boolean;
  dueDate: string;
}

export function getEnrollmentFeeStatusInfo(params: {
  enrollmentPaymentStatus?: 'Pago' | 'Agendado';
  enrollmentDueDate?: string;
  enrollmentDate?: string;
  studentBillets?: Billet[];
  referenceDate?: string;
}): EnrollmentFeeStatusInfo {
  const todayStr = params.referenceDate || new Date().toISOString().split('T')[0];
  const matBillet = (params.studentBillets || []).find(
    (b) =>
      b.status !== 'Cancelado' &&
      (b.id.endsWith('-mat') || (b.referenceMonth || '').toLowerCase().includes('matr'))
  );

  const rawStatus: 'Pago' | 'Agendado' =
    params.enrollmentPaymentStatus ||
    (matBillet?.status === 'Pago' ? 'Pago' : 'Agendado');

  const dueDate = (
    params.enrollmentDueDate ||
    matBillet?.dueDate ||
    params.enrollmentDate ||
    ''
  )
    .trim()
    .split('T')[0];

  const isOverdue = rawStatus === 'Agendado' && Boolean(dueDate) && dueDate < todayStr;
  const effectiveStatus: 'Pago' | 'Agendado' | 'Pendente' =
    rawStatus === 'Pago' ? 'Pago' : isOverdue ? 'Pendente' : 'Agendado';

  return {
    rawStatus,
    effectiveStatus,
    isOverdue,
    dueDate,
  };
}

export interface CertificateReleaseStatus {
  canRelease: boolean;
  hasBillets: boolean;
  totalInstallments: number;
  paidCount: number;
  unpaidCount: number;
  lastInstallmentDueDate?: string;
  reason?: string;
}

export function getCertificateReleaseStatus(
  studentId: string,
  billets: Billet[],
  contract?: Contract | null
): CertificateReleaseStatus {
  const activeBillets = (billets || []).filter(
    (b) => b.studentId === studentId && b.status !== 'Cancelado'
  );
  const installmentBillets = activeBillets.filter(
    (b) => !b.id.endsWith('-mat') && !(b.referenceMonth || '').toLowerCase().includes('matr')
  );
  const relevantBillets = installmentBillets.length > 0 ? installmentBillets : activeBillets;
  const paidCount = relevantBillets.filter((b) => b.status === 'Pago').length;
  const unpaidBillets = relevantBillets.filter((b) => b.status !== 'Pago');

  const sortedByDue = [...relevantBillets].sort((a, b) =>
    String(a.dueDate || '').localeCompare(String(b.dueDate || ''))
  );
  const lastDueFromBillets = sortedByDue[sortedByDue.length - 1]?.dueDate;
  const lastDueFromContract = contract
    ? calculateInstallmentScheduleDates(
        contract.entryPaymentDate || contract.startDate,
        contract.installments,
        contract.dueDay
      ).lastInstallmentDueDate
    : undefined;

  if (relevantBillets.length === 0) {
    return {
      canRelease: true,
      hasBillets: false,
      totalInstallments: contract?.installments || 0,
      paidCount: 0,
      unpaidCount: 0,
      lastInstallmentDueDate: lastDueFromContract || contract?.endDate,
      reason: 'Sem boletos lançados no financeiro; confirme a quitação da última parcela antes de entregar.',
    };
  }

  const canRelease = unpaidBillets.length === 0;
  return {
    canRelease,
    hasBillets: true,
    totalInstallments: relevantBillets.length,
    paidCount,
    unpaidCount: unpaidBillets.length,
    lastInstallmentDueDate: lastDueFromBillets || lastDueFromContract || contract?.endDate,
    reason: canRelease
      ? undefined
      : `Certificado bloqueado: restam ${unpaidBillets.length} parcela(s) em aberto/vencida(s) até ${
          formatDateBRL(lastDueFromBillets || lastDueFromContract) || 'quitação final'
        }. Entrega permitida somente após o pagamento da última parcela.`,
  };
}

export function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const DEFAULT_FICHA_TEXTS = {
  headerSubtitle: 'Educação Profissional & Idiomas',
  fichaStudentSectionTitle: 'FICHA DE MATRÍCULA',
  fichaCourseSectionTitle: 'CURSO CONTRATADO',
  fichaPaymentSectionTitle: 'CONDIÇÕES DE PAGAMENTOS',
  paymentNotesText:
    'Pagamentos efetuados até a data do vencimento dos respectivos títulos terão um desconto adicional de {{contrato.desconto_pontualidade}}.\n' +
    'MULTA POR ATRASO: 2% (dois por cento) sobre o valor total devido  |  JUROS DE MORA: 1% (um por cento ao mês)\n' +
    '• Pagamentos efetuados por meio de cheque, dependerão de compensação bancária para a sua devida quitação, sendo certo que, caso haja a devolução de cheque no primeiro pagamento efetuado, considerar-se-á inexistente a matrícula efetuada pelo Aluno, perdendo o mesmo o direito de freqüentar as aulas.\n' +
    'O Aluno e/ou Responsável Legal aceitam as condições e formas de pagamento acima indicadas, as quais foram negociadas diretamente com a secretaria desta Unidade {{empresa.fantasia}}, bem como se comprometem a dar integral cumprimento ao quanto estabelecido nesta ficha de matrícula.\n' +
    'Declara ainda o Aluno e/ou Responsável serem verdadeiras as informações declinadas na presente, assim como, as assinaturas apostas ao final do instrumento, respondendo em caso de vício, fraude, inexatidão ou ilicitude, nas formas da lei.',
  closingNoteText: '',
};

export interface ContractDataMap {
  schoolInfo: SchoolInfo;
  student: Student;
  classItem?: ClassItem;
  course?: Course;
  contractNumber: string;
  totalAmount: number;
  courseAmount?: number;
  enrollmentFee?: number;
  enrollmentDueDate?: string;
  enrollmentDate?: string;
  installments: number;
  installmentValue: number;
  dueDay?: number;
  startDate: string;
  endDate: string;
  sellerName?: string;
  representative?: SchoolRepresentative;
  schoolRepresentativeName?: string;
  contractedCourses?: StudentCourseEnrollment[];
  courseDeliveryMode?: 'simultaneo' | 'sequencial' | 'misto';
  studentProfession?: string;
  paymentMethod?: string;
  entryPaymentDate?: string;
  administrativeFee?: number;
  punctualityDiscountPercent?: number;
  materialFee?: number;
  workbooksCount?: number;
  materialPaymentMethod?: string;
  materialInstallments?: number;
  customCourseName?: string;
  customClassName?: string;
  customScheduleTime?: string;
  customNotes?: string;
  resolvedLogoUrl?: string;
  packageId?: string;
  packageName?: string;
  originalInstallmentValue?: number;
  discountPercent?: number;
  discountAmount?: number;
  discountReason?: string;
}

export function buildDataReplacementMap(data: ContractDataMap): Record<string, string> {
  const contratante = getEffectiveContratanteFromStudent(data.student);
  const contratanteName = contratante.name || data.student.name;
  const contratanteCpf = contratante.cpf || data.student.cpf;
  const contratanteBirthDate = contratante.birthDate || '';

  const effectiveCoursesList: StudentCourseEnrollment[] =
    data.contractedCourses && data.contractedCourses.length > 0
      ? data.contractedCourses
      : data.student.enrolledCourses && data.student.enrolledCourses.length > 0
      ? data.student.enrolledCourses
      : [];
  const hasMultiCourse = effectiveCoursesList.length > 1;
  const courseSummary =
    effectiveCoursesList.length > 0 ? summarizeContractedCourses(effectiveCoursesList) : null;

  const effectiveDays =
    data.student.customScheduleDays && data.student.customScheduleDays.length > 0
      ? data.student.customScheduleDays
      : data.classItem?.scheduleDays;
  const singleScheduleDays = effectiveDays?.join(' e ') || 'Conforme calendário da turma';
  const effectiveTimeStr = data.student.customScheduleTime || data.classItem?.scheduleTime || '19:00 - 20:30';
  const times = effectiveTimeStr.split('-');
  const startTime = times[0]?.trim() || '19:00';
  const endTime = times[1]?.trim() || '20:30';
  const singleScheduleDisplay =
    data.customScheduleTime?.trim() ||
    data.student.customScheduleTime?.trim() ||
    `${startTime} às ${endTime} horas`;

  const scheduleDays =
    hasMultiCourse && courseSummary
      ? effectiveCoursesList
          .filter((c) => c.status === 'Em andamento' || c.mode === 'simultaneo')
          .map((c) => `${c.courseName}: ${(c.scheduleDays || []).join('/') || 'A definir'}`)
          .join(' | ') || singleScheduleDays
      : singleScheduleDays;

  const scheduleDisplay =
    hasMultiCourse && courseSummary
      ? data.customScheduleTime?.trim() || courseSummary.combinedSchedulesSummary || singleScheduleDisplay
      : singleScheduleDisplay;

  const addr = data.student.address;
  const studentAddress = addr?.street
    ? `${addr.street}${addr.number ? `, Nº ${addr.number}` : ''}${addr.complement ? ` (${addr.complement})` : ''}${addr.neighborhood ? `, ${addr.neighborhood}` : ''}${addr.city ? ` / ${addr.city}` : ''}${addr.state ? ` - ${addr.state}` : ''}`
    : 'Não informado';

  const resolvedPackageName = (data.packageName || data.student.packageName || '').trim();
  const resolvedMonths =
    resolvedPackageName && data.installments > 0
      ? data.installments
      : courseSummary && effectiveCoursesList.length > 0
      ? courseSummary.totalDurationMonths
      : data.installments > 0
      ? data.installments
      : data.course?.durationMonths;

  const durationText = resolvedMonths
    ? resolvedMonths === 12
      ? '1 ano'
      : `${resolvedMonths} meses`
    : data.course?.workloadHours
    ? `${data.course.workloadHours}h`
    : '1 ano';

  const coursesDetailedText =
    effectiveCoursesList.length > 0
      ? effectiveCoursesList
          .map((c, idx) => {
            const modeTxt = c.mode === 'sequencial' ? 'Sequencial' : 'Simultâneo';
            const statusTxt =
              c.mode === 'sequencial'
                ? c.status === 'Em andamento'
                  ? 'Vigente'
                  : c.status === 'Concluído'
                  ? 'Concluído'
                  : `${idx + 1}º na fila`
                : 'Ativo';
            const daysTxt = (c.scheduleDays || []).join('/') || 'Dia a definir';
            const timeTxt = c.scheduleTime || 'Horário a definir';
            const classTxt = c.className || 'Turma a definir';
            return `${c.courseName} [${modeTxt} - ${statusTxt}] — Turma: ${classTxt} (${daysTxt} ${timeTxt})`;
          })
          .join('; ')
      : data.customCourseName || data.student.courseName || data.course?.name || 'Curso Regular';

  const punctuality = data.punctualityDiscountPercent ?? 10;
  const enrollmentFeeVal = Math.max(0, Number(data.enrollmentFee ?? data.student.enrollmentFee ?? 0));
  const explicitMaterialFee = data.materialFee ?? data.student.materialFee;
  const rawMatMethod = data.materialPaymentMethod || data.student.materialPaymentMethod;
  const legacyMaterialFee =
    explicitMaterialFee === undefined ? parseNumericMaterialFallback(rawMatMethod) : 0;
  const materialFeeVal = Math.max(0, Number(explicitMaterialFee ?? legacyMaterialFee ?? 0));
  const resolvedMatMethod =
    legacyMaterialFee > 0 && parseNumericMaterialFallback(rawMatMethod) > 0
      ? data.paymentMethod || 'Conforme Contrato'
      : rawMatMethod || 'Isento';
  const courseAmountVal =
    typeof data.courseAmount === 'number' && !Number.isNaN(data.courseAmount)
      ? Math.max(0, Number(data.courseAmount.toFixed(2)))
      : Number((Math.max(0, Number(data.installments || 0)) * Math.max(0, Number(data.installmentValue || 0))).toFixed(2));
  const enrollmentDueVal =
    data.enrollmentDueDate || data.student.enrollmentDueDate || data.enrollmentDate || data.student.enrollmentDate || data.startDate;
  const effectiveDueDay = Math.max(1, Math.min(31, Number(data.dueDay || data.student.dueDay || 10)));
  const cleanSeller = isGenericSellerPlaceholder(data.sellerName) ? '' : (data.sellerName || '').trim();
  const resolvedRepName =
    (data.schoolRepresentativeName || '').trim() ||
    data.representative?.name ||
    data.schoolInfo.directorName ||
    '';

  return {
    '{{contrato.numero}}': data.contractNumber,
    '{{empresa.nome}}': data.schoolInfo.razaoSocial || data.schoolInfo.name,
    '{{empresa.cnpj}}': data.schoolInfo.cnpj,
    '{{contratante.nome}}': contratanteName,
    '{{contratante.cpf_cnpj}}': contratanteCpf || 'Não informado',
    '{{contratante.rg}}': contratante.rg || 'Não informado',
    '{{contratante.profissao}}':
      contratante.profession ||
      (contratante.isSelfResponsible ? data.studentProfession || data.student.profession || 'Estudante' : 'Não informada'),
    '{{contratante.data_nascimento}}': formatDateBRL(contratanteBirthDate) || 'Não informada',
    '{{aluno.nome}}': data.student.name,
    '{{aluno.matricula}}': data.student.enrollmentNumber || data.student.id,
    '{{curso.nome}}':
      data.customCourseName ||
      (courseSummary?.combinedCourseNames ? courseSummary.combinedCourseNames : '') ||
      data.student.courseName ||
      data.course?.name ||
      'Curso Regular',
    '{{contrato.cursos_contratados}}': coursesDetailedText,
    '{{plano.nome}}':
      data.customClassName ||
      (courseSummary?.combinedActiveClassNames ? courseSummary.combinedActiveClassNames : '') ||
      data.student.className ||
      data.classItem?.name ||
      'Turma Regular',
    '{{contrato.valor_total}}': formatBRL(data.totalAmount),
    '{{contrato.valor_curso}}': formatBRL(courseAmountVal),
    '{{contrato.valor_matricula}}': formatBRL(enrollmentFeeVal),
    '{{contrato.vencimento_matricula}}': formatDateBRL(enrollmentDueVal) || 'Não informado',
    '{{contrato.quantidade_parcelas}}': String(data.installments || 12),
    '{{contrato.valor_parcela}}': formatBRL(data.installmentValue || 0),
    '{{contrato.dia_vencimento}}': String(effectiveDueDay),
    '{{contrato.data_inicio}}': formatDateBRL(data.startDate),
    '{{contrato.data_termino}}': formatDateBRL(data.endDate),
    '{{turma.dias_semana}}': scheduleDays,
    '{{turma.horario_inicio}}': startTime,
    '{{turma.horario_termino}}': endTime,
    '{{vendedor.nome}}': cleanSeller,
    '{{representante_escola.nome}}': resolvedRepName,

    // Marcadores complementares
    '{{empresa.fantasia}}': data.schoolInfo.name || data.schoolInfo.razaoSocial,
    '{{empresa.endereco}}': data.schoolInfo.address || 'Endereço da Unidade',
    '{{empresa.cidade}}': data.schoolInfo.city || 'Cidade',
    '{{empresa.estado}}': data.schoolInfo.state || 'UF',
    '{{empresa.telefone}}': data.schoolInfo.phone || '',
    '{{empresa.email}}': data.schoolInfo.email || '',
    '{{empresa.diretor}}': data.schoolInfo.directorName || '',
    '{{aluno.data_nascimento}}': formatDateBRL(data.student.birthDate) || 'Não informada',
    '{{aluno.profissao}}': data.studentProfession || data.student.profession || 'Estudante',
    '{{aluno.cpf}}': data.student.cpf || 'Não informado',
    '{{aluno.rg}}': data.student.rg || 'Não informado',
    '{{aluno.endereco}}': studentAddress,
    '{{aluno.cep}}': addr?.zip || 'Não informado',
    '{{aluno.telefone}}': data.student.phone || 'Não informado',
    '{{curso.duracao}}': durationText,
    '{{turma.horario}}': scheduleDisplay,
    '{{contrato.data_emissao}}': formatDateBRL(data.startDate || new Date().toISOString()),
    '{{contrato.data_entrada}}': formatDateBRL(data.entryPaymentDate || data.startDate),
    '{{contrato.forma_pagamento}}': data.paymentMethod || 'PIX / Boleto',
    '{{contrato.taxa_administrativa}}': formatBRL(data.administrativeFee ?? 0),
    '{{contrato.desconto_pontualidade}}': `${punctuality}%`,
    '{{contrato.valor_original_parcela}}': formatBRL(
      data.originalInstallmentValue ?? data.student.baseMonthlyFee ?? data.installmentValue ?? 0
    ),
    '{{contrato.desconto_comercial}}':
      (data.discountPercent ?? data.student.discountPercent ?? 0) > 0
        ? `${Number(data.discountPercent ?? data.student.discountPercent ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% (${formatBRL(
            data.discountAmount ??
              Math.max(
                0,
                (data.originalInstallmentValue ?? data.student.baseMonthlyFee ?? data.installmentValue ?? 0) -
                  (data.installmentValue || 0)
              )
          )}/mês)`
        : 'Sem desconto',
    '{{contrato.motivo_desconto}}': data.discountReason || data.student.discountReason || '',
    '{{pacote.nome}}': resolvedPackageName,
    '{{material.valor}}': formatBRL(materialFeeVal),
    '{{contrato.valor_material}}': formatBRL(materialFeeVal),
    '{{material.apostilas}}': String(data.workbooksCount ?? data.student.workbooksCount ?? 4),
    '{{material.forma_pagamento}}': resolvedMatMethod,
    '{{material.parcelas}}': String(data.materialInstallments ?? data.student.materialInstallments ?? 0),
  };
}

export function replacePlaceholders(text: string, replacements: Record<string, string>, escapeValues = false): string {
  let result = text || '';
  Object.keys(replacements).forEach((tag) => {
    const rawVal = replacements[tag] || '';
    const val = escapeValues ? escapeHtml(rawVal) : rawVal;
    result = result.replaceAll(tag, val);
  });
  return result;
}

export function renderFichaMatriculaHtml(
  data: ContractDataMap,
  contractTitle?: string,
  template?: Partial<ContractTemplate>
): string {
  const repMap = buildDataReplacementMap(data);
  const escapedReplacements: Record<string, string> = {};
  Object.keys(repMap).forEach((tag) => {
    escapedReplacements[tag] = escapeHtml(repMap[tag] || '');
  });

  const e = (tag: string) => escapeHtml(repMap[tag] || '');
  const titleUpper = escapeHtml(contractTitle || template?.title || 'CONTRATO DE PRESTAÇÃO DE SERVIÇOS EDUCACIONAIS');
  const subtitle = replacePlaceholders(
    escapeHtml(template?.headerSubtitle ?? DEFAULT_FICHA_TEXTS.headerSubtitle),
    escapedReplacements
  );
  const studentTitle = replacePlaceholders(
    escapeHtml(template?.fichaStudentSectionTitle ?? DEFAULT_FICHA_TEXTS.fichaStudentSectionTitle),
    escapedReplacements
  );
  const courseTitle = replacePlaceholders(
    escapeHtml(template?.fichaCourseSectionTitle ?? DEFAULT_FICHA_TEXTS.fichaCourseSectionTitle),
    escapedReplacements
  );
  const paymentTitle = replacePlaceholders(
    escapeHtml(template?.fichaPaymentSectionTitle ?? DEFAULT_FICHA_TEXTS.fichaPaymentSectionTitle),
    escapedReplacements
  );
  const paymentNotesRaw = template?.paymentNotesText !== undefined ? template.paymentNotesText : DEFAULT_FICHA_TEXTS.paymentNotesText;
  const paymentNotesHtml = replacePlaceholders(escapeHtml(paymentNotesRaw), escapedReplacements).replace(/\n/g, '<br/>');

  const safeLogoUrl =
    data.resolvedLogoUrl ||
    (data.schoolInfo.logoUrl && !data.schoolInfo.logoUrl.startsWith('offline-media://') ? data.schoolInfo.logoUrl : '');
  const initials = (data.schoolInfo.name || data.schoolInfo.razaoSocial || 'IE')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const contratanteInfo = getEffectiveContratanteFromStudent(data.student);
  const fichaCourses: StudentCourseEnrollment[] =
    data.contractedCourses && data.contractedCourses.length > 0
      ? data.contractedCourses
      : data.student.enrolledCourses && data.student.enrolledCourses.length > 0
      ? data.student.enrolledCourses
      : [];
  const courseHeaderLabel =
    fichaCourses.length > 1 && courseTitle === 'CURSO CONTRATADO' ? 'CURSOS CONTRATADOS' : courseTitle;

  const coursesHtmlBlock =
    fichaCourses.length > 0
      ? fichaCourses
          .map((item, idx) => {
            const modeTag =
              item.mode === 'sequencial'
                ? item.status === 'Em andamento'
                  ? 'Sequencial • Turma Vigente'
                  : item.status === 'Concluído'
                  ? 'Sequencial • Concluído'
                  : `Sequencial • ${idx + 1}º (Aguardando)`
                : 'Simultâneo';
            const durTxt = item.durationMonths
              ? item.durationMonths === 12
                ? '1 ano'
                : `${item.durationMonths} meses`
              : '';
            const feeTxt =
              item.monthlyFee && item.monthlyFee > 0 ? ` • ${formatBRL(item.monthlyFee)}/mês` : '';
            const daysTxt = (item.scheduleDays || []).join(' e ') || 'A definir';
            const timeTxt = item.scheduleTime || 'A definir';
            const roomTxt = item.room ? ` • Sala: ${escapeHtml(item.room)}` : '';
            const modTxt =
              item.initialModule || item.currentModule
                ? ` • Módulo Inicial: ${escapeHtml(item.initialModule || item.currentModule || '')}`
                : '';

            return `<div class="rounded border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 space-y-0.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-semibold">( X ) ${escapeHtml(item.courseName)}${durTxt ? ` (${escapeHtml(durTxt)}${escapeHtml(feeTxt)})` : ''}</span>
                <span class="text-[9.5px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border border-slate-300 bg-white text-slate-700">${escapeHtml(modeTag)}</span>
              </div>
              <div class="flex flex-wrap items-center gap-x-5 gap-y-0.5 text-[10.5px] text-slate-700">
                <span><strong>Turma:</strong> ${escapeHtml(item.className || 'A definir')}</span>
                <span><strong>Dias:</strong> ${escapeHtml(daysTxt)}</span>
                <span><strong>Horário:</strong> <span class="font-mono tabular-nums">${escapeHtml(timeTxt)}</span>${roomTxt}${modTxt}</span>
              </div>
            </div>`;
          })
          .join('\n')
      : `<div class="font-semibold">( X ) ${e('{{curso.nome}}')} (${e('{{curso.duracao}}')})</div>
        <div class="flex flex-wrap items-center gap-x-8 gap-y-1">
          <div><strong>Turma:</strong> ${e('{{plano.nome}}')}</div>
          <div><strong>Horário:</strong> <span class="font-mono tabular-nums">${e('{{turma.horario}}')}</span></div>
        </div>`;

  return `<div data-ficha-matricula="true" data-contract-header="v2" class="border border-slate-400 text-[11px] text-slate-900 mb-5 bg-white">
  <div class="text-center font-extrabold uppercase tracking-wide py-2 px-3 border-b border-slate-400 bg-slate-900 text-white text-xs">${titleUpper}</div>
  <div class="grid grid-cols-1 sm:grid-cols-12 border-b border-slate-400 p-3.5 gap-3 items-center bg-gradient-to-r from-slate-50 via-white to-slate-50">
    <div class="sm:col-span-2 flex items-center justify-center">
      ${
        safeLogoUrl
          ? `<div class="w-20 h-20 rounded-xl border border-slate-200 bg-white p-1.5 flex items-center justify-center shadow-2xs"><img data-school-logo="true" src="${escapeHtml(safeLogoUrl)}" alt="${e('{{empresa.fantasia}}')}" class="max-h-full max-w-full object-contain" /></div>`
          : `<div class="w-16 h-16 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 flex items-center justify-center font-black text-lg tracking-tight">${escapeHtml(initials || 'IE')}</div>`
      }
    </div>
    <div class="sm:col-span-7 text-[10.5px] leading-snug space-y-0.5">
      <div class="text-[9px] font-black uppercase tracking-widest text-indigo-700">Contratada • Instituição de Ensino</div>
      <div class="font-black text-sm text-slate-900 uppercase tracking-tight">${e('{{empresa.fantasia}}')}</div>
      ${subtitle ? `<div class="text-[10px] font-medium text-slate-500">${subtitle}</div>` : ''}
      <div><strong>Razão Social:</strong> ${e('{{empresa.nome}}')} &nbsp;•&nbsp; <strong>CNPJ:</strong> <span class="font-mono tabular-nums">${e('{{empresa.cnpj}}')}</span></div>
      <div><strong>Endereço:</strong> ${e('{{empresa.endereco}}')} — ${e('{{empresa.cidade}}')}/${e('{{empresa.estado}}')}</div>
      <div class="flex flex-wrap gap-x-4 gap-y-0.5">
        ${e('{{empresa.telefone}}') ? `<span><strong>Telefone:</strong> <span class="font-mono tabular-nums">${e('{{empresa.telefone}}')}</span></span>` : ''}
        ${e('{{empresa.email}}') ? `<span><strong>E-mail:</strong> ${e('{{empresa.email}}')}</span>` : ''}
        ${e('{{empresa.diretor}}') ? `<span><strong>Direção:</strong> ${e('{{empresa.diretor}}')}</span>` : ''}
      </div>
    </div>
    <div class="sm:col-span-3 bg-white border border-slate-300 rounded-xl p-2.5 text-[10.5px] sm:text-right space-y-1 font-mono tabular-nums">
      <div class="text-[9px] font-sans font-bold uppercase tracking-wider text-slate-400">Identificação do Contrato</div>
      <div><strong>Nº:</strong> ${e('{{contrato.numero}}')}</div>
      ${data.student.enrollmentNumber ? `<div><strong>Matrícula:</strong> ${e('{{aluno.matricula}}')}</div>` : ''}
      <div><strong>Emissão:</strong> ${e('{{contrato.data_emissao}}')}</div>
    </div>
  </div>

  <div class="text-center font-extrabold uppercase tracking-wide py-1 px-3 border-b border-slate-400 bg-slate-100">${studentTitle}</div>
  <div class="p-2.5 border-b border-slate-400 leading-relaxed space-y-0.5">
    <div class="flex flex-wrap gap-x-6 gap-y-0.5">
      <span><strong>Contratante / Responsável Legal:</strong> ${e('{{contratante.nome}}')}${contratanteInfo.isSelfResponsible ? ' <span class="text-[9.5px] font-semibold text-indigo-700">(Próprio Aluno +18)</span>' : ''}</span>
      <span><strong>CPF/CNPJ do Contratante:</strong> <span class="font-mono tabular-nums">${e('{{contratante.cpf_cnpj}}')}</span></span>
      ${contratanteInfo.rg ? `<span><strong>RG do Contratante:</strong> <span class="font-mono tabular-nums">${e('{{contratante.rg}}')}</span></span>` : ''}
      <span><strong>Data de Nasc. Contratante:</strong> <span class="font-mono tabular-nums">${e('{{contratante.data_nascimento}}')}</span></span>
      ${contratanteInfo.profession ? `<span><strong>Profissão do Contratante:</strong> ${e('{{contratante.profissao}}')}</span>` : ''}
    </div>
    <div class="flex flex-wrap gap-x-6 gap-y-0.5">
      <span><strong>Aluno:</strong> ${e('{{aluno.nome}}')}</span>
      <span><strong>CPF do Aluno:</strong> <span class="font-mono tabular-nums">${e('{{aluno.cpf}}')}</span></span>
      <span><strong>Data de Nascimento:</strong> <span class="font-mono tabular-nums">${e('{{aluno.data_nascimento}}')}</span></span>
    </div>
    <div class="flex flex-wrap gap-x-6 gap-y-0.5">
      <span><strong>Profissão:</strong> ${e('{{aluno.profissao}}')}</span>
      ${data.student.rg ? `<span><strong>RG:</strong> <span class="font-mono tabular-nums">${e('{{aluno.rg}}')}</span></span>` : ''}
      <span><strong>Telefone:</strong> <span class="font-mono tabular-nums">${e('{{aluno.telefone}}')}</span></span>
      ${contratanteInfo.email ? `<span><strong>E-mail:</strong> ${escapeHtml(contratanteInfo.email)}</span>` : ''}
    </div>
    <div class="flex flex-wrap gap-x-6 gap-y-0.5">
      <span><strong>Endereço:</strong> ${e('{{aluno.endereco}}')}</span>
      <span><strong>CEP:</strong> <span class="font-mono tabular-nums">${e('{{aluno.cep}}')}</span></span>
    </div>
  </div>

  <div class="text-center font-extrabold uppercase tracking-wide py-1 px-3 border-b border-slate-400 bg-slate-100">${courseHeaderLabel}</div>
  <div class="p-2.5 border-b border-slate-400 space-y-1.5">
    ${
      repMap['{{pacote.nome}}']
        ? `<div class="rounded border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
            <span><strong class="text-indigo-900">Pacote Contratado:</strong> <span class="font-bold text-indigo-800">${e('{{pacote.nome}}')}</span></span>
            <span class="font-mono font-bold text-indigo-800">Vigência do Projeto: ${e('{{curso.duracao}}')} (${e('{{contrato.quantidade_parcelas}}')} meses)</span>
          </div>`
        : ''
    }
    ${coursesHtmlBlock}
    ${
      fichaCourses.length > 1
        ? `<div class="text-[10px] font-semibold text-slate-600 pt-0.5">Carga/Duração Total Contratada: <span class="text-slate-900">${e('{{curso.duracao}}')}</span> • Turmas Ativas: <span class="text-slate-900">${e('{{plano.nome}}')}</span></div>`
        : ''
    }
    ${data.customNotes ? `<div class="text-[10.5px] text-slate-700 pt-0.5"><strong>Pormenores / Observações:</strong> ${escapeHtml(data.customNotes)}</div>` : ''}
  </div>

  <div class="text-center font-extrabold uppercase tracking-wide py-1 px-3 border-b border-slate-400 bg-slate-100">${paymentTitle}</div>
  <div class="p-2.5 space-y-2 leading-relaxed">
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded border border-slate-300 bg-slate-50/80 p-2 font-mono tabular-nums">
      <div>
        <div class="text-[9px] font-sans font-bold uppercase tracking-wider text-slate-500">Matrícula</div>
        <div class="font-bold text-slate-900">${e('{{contrato.valor_matricula}}')}</div>
      </div>
      <div>
        <div class="text-[9px] font-sans font-bold uppercase tracking-wider text-slate-500">Valor do Curso</div>
        <div class="font-bold text-slate-900">${e('{{contrato.valor_curso}}')}</div>
      </div>
      <div>
        <div class="text-[9px] font-sans font-bold uppercase tracking-wider text-slate-500">Valor de Material</div>
        <div class="font-bold text-slate-900">${e('{{material.valor}}')}</div>
      </div>
      <div class="sm:text-right">
        <div class="text-[9px] font-sans font-bold uppercase tracking-wider text-indigo-700">Valor Total</div>
        <div class="font-black text-slate-950">${e('{{contrato.valor_total}}')}</div>
      </div>
    </div>
    <div class="flex flex-wrap gap-x-5 gap-y-0.5 font-mono tabular-nums">
      <span><strong>Vencimento da Matrícula:</strong> ${e('{{contrato.vencimento_matricula}}')}</span>
      <span><strong>Material Didático:</strong> ${e('{{material.apostilas}}')} apostila(s) (${e('{{material.forma_pagamento}}')}${Number(data.materialInstallments ?? data.student.materialInstallments ?? 0) > 0 ? ` • ${Number(data.materialInstallments ?? data.student.materialInstallments ?? 0)}x` : ''})</span>
    </div>
    <div class="flex flex-wrap gap-x-5 gap-y-0.5 font-mono tabular-nums">
      <span><strong>Mensalidade / Parcela:</strong> ${e('{{contrato.valor_parcela}}')}</span>
      <span><strong>Quantidade de parcelas:</strong> ${e('{{contrato.quantidade_parcelas}}')}</span>
      <span><strong>Data Entrada (Início):</strong> ${e('{{contrato.data_entrada}}')}</span>
      <span><strong>Data de Término:</strong> ${e('{{contrato.data_termino}}')}</span>
      <span><strong>Vencimento (Boleto):</strong> Dia ${e('{{contrato.dia_vencimento}}')}</span>
    </div>
    ${
      (data.discountPercent ?? data.student.discountPercent ?? 0) > 0 ||
      ((data.originalInstallmentValue ?? data.student.baseMonthlyFee ?? 0) > (data.installmentValue || 0) &&
        (data.originalInstallmentValue ?? data.student.baseMonthlyFee ?? 0) > 0)
        ? `<div class="flex flex-wrap gap-x-4 gap-y-0.5 rounded border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-[10.5px] text-emerald-950 font-mono tabular-nums">
            <span><strong>Valor de Tabela:</strong> ${e('{{contrato.valor_original_parcela}}')}</span>
            <span><strong>Desconto Aplicado:</strong> ${e('{{contrato.desconto_comercial}}')}</span>
            ${e('{{contrato.motivo_desconto}}') ? `<span class="font-sans"><strong>Campanha / Condição:</strong> ${e('{{contrato.motivo_desconto}}')}</span>` : ''}
          </div>`
        : ''
    }
    <div class="flex flex-wrap gap-x-6 gap-y-0.5">
      <span><strong>FORMA DE PAGTO:</strong> ${e('{{contrato.forma_pagamento}}')}</span>
      <span><strong>TX. ADMINISTRATIVA:</strong> <span class="font-mono tabular-nums">${e('{{contrato.taxa_administrativa}}')}</span> por boleto.</span>
    </div>
    <div class="text-[10.5px] font-semibold text-slate-800 bg-slate-100 px-2 py-1 rounded border border-slate-300">
      Certificado de conclusão: a emissão e entrega do certificado serão realizadas somente após a quitação integral da última parcela prevista neste contrato.
    </div>
    ${paymentNotesHtml ? `<div class="space-y-1.5 text-slate-800 pt-0.5">${paymentNotesHtml}</div>` : ''}
  </div>
</div>`;
}

export function renderContractFromTemplate(
  template: ContractTemplate,
  replacements: Record<string, string>,
  dataMap?: ContractDataMap
): string {
  const escapedReplacements: Record<string, string> = {};
  Object.keys(replacements).forEach((tag) => {
    escapedReplacements[tag] = escapeHtml(replacements[tag] || '');
  });

  const shouldRenderFicha = template.includeFichaMatricula !== false;
  const fichaHtml = dataMap && shouldRenderFicha ? renderFichaMatriculaHtml(dataMap, template.title, template) : '';

  const renderedPresentation = template.presentationText?.trim()
    ? `<div class="border border-slate-300 p-2.5 bg-white text-[11px] leading-relaxed text-slate-800">${replacePlaceholders(
        escapeHtml(template.presentationText),
        escapedReplacements
      ).replace(/\n/g, '<br/>')}</div>`
    : '';

  const renderedClauses = (template.clauses || [])
    .map((clause) => {
      const renderedTitle = replacePlaceholders(escapeHtml(clause.title), escapedReplacements);
      const renderedBody = replacePlaceholders(escapeHtml(clause.body), escapedReplacements).replace(/\n/g, '<br/>');
      return `<div class="mb-3 border border-slate-300 p-2.5 bg-white">
        <h4 class="font-bold text-slate-900 mb-1 text-center uppercase tracking-wide text-[11px] bg-slate-100 py-0.5 px-2 border-b border-slate-200">${renderedTitle}</h4>
        <div class="text-slate-800 leading-relaxed text-[11px] pt-1">${renderedBody}</div>
      </div>`;
    })
    .join('\n');

  const renderedClosing = template.closingNoteText?.trim()
    ? `<div class="border border-slate-300 p-2.5 bg-slate-50/70 text-[11px] leading-relaxed text-slate-800">${replacePlaceholders(
        escapeHtml(template.closingNoteText),
        escapedReplacements
      ).replace(/\n/g, '<br/>')}</div>`
    : '';

  return `<div class="space-y-3 text-slate-900">
    ${fichaHtml}
    ${renderedPresentation}
    ${renderedClauses}
    ${renderedClosing}
  </div>`;
}

export interface MissingFieldAlert {
  field: string;
  message: string;
  source: string;
}

export function checkMissingContractData(dataMap: ContractDataMap): MissingFieldAlert[] {
  const alerts: MissingFieldAlert[] = [];
  const contratante = getEffectiveContratanteFromStudent(dataMap.student);

  if (!contratante.cpf) {
    alerts.push({
      field: 'CPF/CNPJ do Contratante',
      message: 'O CPF do contratante (aluno ou responsável financeiro) não foi cadastrado.',
      source: `Cadastro do Aluno #${dataMap.student.name}`,
    });
  }

  if (!dataMap.student.address?.street) {
    alerts.push({
      field: 'Endereço Completo',
      message: 'Endereço residencial do contratante está incompleto.',
      source: `Cadastro de Endereço do Aluno #${dataMap.student.name}`,
    });
  }

  if (!dataMap.totalAmount || dataMap.totalAmount <= 0) {
    alerts.push({
      field: 'Valor Total do Contrato',
      message: 'O valor total do curso/contrato não foi definido.',
      source: 'Financeiro da Matrícula',
    });
  }

  return alerts;
}

export function renderContractAddendumHtml(params: {
  contract: Contract;
  addendum: Omit<ContractAddendum, 'renderedHtml'>;
  schoolInfo: SchoolInfo;
}): string {
  const { contract, addendum, schoolInfo } = params;
  const schoolName = schoolInfo.razaoSocial || schoolInfo.name;
  const contratanteName = contract.responsibleName || contract.studentName;
  const contratanteCpf = contract.responsibleCpf || contract.studentCpf || 'Não informado';
  const rows: string[] = [];

  if (addendum.newEndDate || (addendum.additionalMonths && addendum.additionalMonths > 0)) {
    const prevEnd = formatDateBRL(addendum.previousEndDate || contract.endDate) || '—';
    const nextEnd = formatDateBRL(addendum.newEndDate) || prevEnd;
    const monthsTxt =
      addendum.additionalMonths && addendum.additionalMonths > 0
        ? ` (+${addendum.additionalMonths} ${addendum.additionalMonths === 1 ? 'mês' : 'meses'})`
        : '';
    rows.push(
      `<div><strong>1. Vigência / Prorrogação de Prazo:</strong> Prazo anterior em <span class="font-mono tabular-nums">${escapeHtml(prevEnd)}</span> alterado/prorrogado para <strong class="font-mono tabular-nums">${escapeHtml(nextEnd)}</strong>${escapeHtml(monthsTxt)}.</div>`
    );
  }

  if (
    addendum.newTotalAmount !== undefined ||
    addendum.newInstallmentValue !== undefined ||
    (addendum.additionalInstallments && addendum.additionalInstallments > 0)
  ) {
    const prevTot = formatBRL(addendum.previousTotalAmount ?? contract.totalAmount);
    const nextTot =
      addendum.newTotalAmount !== undefined ? formatBRL(addendum.newTotalAmount) : prevTot;
    const parcelDetails: string[] = [];
    if (addendum.additionalInstallments && addendum.additionalInstallments > 0) {
      parcelDetails.push(`${addendum.additionalInstallments} parcela(s) adicional(is)`);
    }
    if (addendum.newInstallmentValue !== undefined && addendum.newInstallmentValue > 0) {
      parcelDetails.push(`valor da parcela ajustado para ${formatBRL(addendum.newInstallmentValue)}`);
    }
    rows.push(
      `<div><strong>${rows.length + 1}. Valores e Parcelamento:</strong> Valor total anterior de <span class="font-mono tabular-nums">${escapeHtml(prevTot)}</span> ajustado para <strong class="font-mono tabular-nums">${escapeHtml(nextTot)}</strong>${parcelDetails.length > 0 ? ` (${escapeHtml(parcelDetails.join(' • '))})` : ''}.</div>`
    );
  }

  if (addendum.newPaymentMethod || addendum.newDueDay) {
    const prevMethod = addendum.previousPaymentMethod || contract.paymentMethod || 'PIX / Boleto';
    const nextMethod = addendum.newPaymentMethod || prevMethod;
    const duePart = addendum.newDueDay
      ? ` • Vencimento alterado para todo dia ${addendum.newDueDay}`
      : '';
    rows.push(
      `<div><strong>${rows.length + 1}. Forma de Pagamento e Vencimento:</strong> De "${escapeHtml(prevMethod)}" para <strong>"${escapeHtml(nextMethod)}"</strong>${escapeHtml(duePart)}.</div>`
    );
  }

  if (addendum.addedOrAdjustedServices?.trim() || (addendum.newCourses && addendum.newCourses.length > 0)) {
    const courseLines = (addendum.newCourses || []).map((c) => {
      const days = (c.scheduleDays || []).join('/') || 'Dias a definir';
      const time = c.scheduleTime || 'Horário a definir';
      const modeLabel = c.mode === 'sequencial' ? 'Sequencial' : 'Simultâneo';
      return `${c.courseName} [${modeLabel}] — Turma: ${c.className || 'A definir'} (${days} ${time})`;
    });
    const combinedServices = [addendum.addedOrAdjustedServices?.trim(), ...courseLines]
      .filter(Boolean)
      .join(' | ');
    rows.push(
      `<div><strong>${rows.length + 1}. Cursos e Serviços Contratados neste Aditivo:</strong> ${escapeHtml(combinedServices)}</div>`
    );
  }

  const rulesHtml = escapeHtml(addendum.newRulesAndClauses || '').replace(/\n/g, '<br/>');

  return `<div data-contract-addendum="true" class="border border-slate-400 bg-white text-[11px] text-slate-900">
  <div class="bg-slate-900 text-white px-3 py-2 flex flex-wrap items-center justify-between gap-2">
    <span class="font-extrabold uppercase tracking-wide text-xs">${escapeHtml(addendum.title || `TERMO ADITIVO Nº ${addendum.addendumNumber}`)}</span>
    <span class="font-mono text-[10.5px] text-indigo-200 tabular-nums">Ref. Contrato ${escapeHtml(contract.contractNumber)} • Vigência: ${escapeHtml(formatDateBRL(addendum.effectiveDate) || addendum.effectiveDate)}</span>
  </div>
  <div class="p-3 space-y-2.5 leading-relaxed">
    <div class="bg-slate-50 border border-slate-200 p-2.5 rounded text-[10.5px]">
      <strong>PARTES SIGNATÁRIAS:</strong> De um lado, <strong>${escapeHtml(schoolName)}</strong> (CNPJ ${escapeHtml(schoolInfo.cnpj)}), denominada CONTRATADA; e de outro, <strong>${escapeHtml(contratanteName)}</strong> (CPF/CNPJ <span class="font-mono tabular-nums">${escapeHtml(contratanteCpf)}</span>), responsável legal/contratante pelo aluno <strong>${escapeHtml(contract.studentName)}</strong>, denominada CONTRATANTE.
    </div>
    <p class="text-slate-800">
      <strong>FINALIDADE (${escapeHtml(addendum.reason)}):</strong> As partes resolvem firmar o presente Termo Aditivo ao Contrato Educacional nº <strong class="font-mono">${escapeHtml(contract.contractNumber)}</strong>, preservando-se integralmente todas as cláusulas e assinaturas originais não conflitantes, passando a vigorar o novo acordo abaixo pactuado:
    </p>
    ${rows.length > 0 ? `<div class="space-y-1.5 border border-slate-200 bg-slate-50/70 p-2.5 rounded">${rows.join('')}</div>` : ''}
    ${
      rulesHtml
        ? `<div class="border border-slate-300 p-2.5 rounded bg-white"><div class="font-bold uppercase text-[10px] text-slate-700 mb-1">Cláusulas e Novas Regras do Aditivo</div><div>${rulesHtml}</div></div>`
        : ''
    }
    ${
      addendum.notes?.trim()
        ? `<div class="text-[10.5px] text-slate-600"><strong>Observações:</strong> ${escapeHtml(addendum.notes)}</div>`
        : ''
    }
    <p class="text-[10px] text-slate-600 border-t border-slate-200 pt-2">
      Ratificam-se integralmente o contrato principal e suas assinaturas originais, aplicando-se as disposições deste Termo Aditivo exclusivamente aos itens aqui ajustados a partir de <span class="font-mono font-bold tabular-nums">${escapeHtml(formatDateBRL(addendum.effectiveDate) || addendum.effectiveDate)}</span>.
    </p>
  </div>
</div>`;
}


