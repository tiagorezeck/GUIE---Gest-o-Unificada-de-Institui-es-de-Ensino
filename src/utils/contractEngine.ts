import { Contract, ContractTemplate, SchoolInfo, Student, ClassItem, Course, SchoolRepresentative } from '../types';

export interface PlaceholderInfo {
  tag: string;
  label: string;
  category: 'empresa' | 'contratante' | 'aluno' | 'curso' | 'contrato' | 'turma' | 'vendedor';
  example: string;
}

export const CONTRACT_PLACEHOLDERS: PlaceholderInfo[] = [
  { tag: '{{contrato.numero}}', label: 'Número do Contrato', category: 'contrato', example: 'CTR-2026-0042' },
  { tag: '{{empresa.nome}}', label: 'Nome / Razão Social da Escola', category: 'empresa', example: 'Escola de Idiomas & Tecnologia LearnUp' },
  { tag: '{{empresa.cnpj}}', label: 'CNPJ da Escola', category: 'empresa', example: '12.345.678/0001-90' },
  { tag: '{{contratante.nome}}', label: 'Nome do Contratante / Responsável', category: 'contratante', example: 'Maria Helena de Oliveira' },
  { tag: '{{contratante.cpf_cnpj}}', label: 'CPF/CNPJ do Contratante', category: 'contratante', example: '211.345.678-90' },
  { tag: '{{aluno.nome}}', label: 'Nome do Aluno', category: 'aluno', example: 'Lucas Gabriel Oliveira' },
  { tag: '{{curso.nome}}', label: 'Nome do Curso', category: 'curso', example: 'Inglês Básico A1/A2' },
  { tag: '{{plano.nome}}', label: 'Nome da Turma / Modalidade', category: 'turma', example: 'ING-A1-NOTURNO' },
  { tag: '{{contrato.valor_total}}', label: 'Valor Total Contratado', category: 'contrato', example: 'R$ 3.360,00' },
  { tag: '{{contrato.valor_matricula}}', label: 'Taxa de Matrícula', category: 'contrato', example: 'R$ 150,00' },
  { tag: '{{contrato.quantidade_parcelas}}', label: 'Quantidade de Parcelas', category: 'contrato', example: '12' },
  { tag: '{{contrato.valor_parcela}}', label: 'Valor da Parcela Mensal', category: 'contrato', example: 'R$ 280,00' },
  { tag: '{{contrato.dia_vencimento}}', label: 'Dia do Vencimento', category: 'contrato', example: '10' },
  { tag: '{{contrato.data_inicio}}', label: 'Data de Início do Contrato', category: 'contrato', example: '05/02/2026' },
  { tag: '{{contrato.data_termino}}', label: 'Data de Término do Contrato', category: 'contrato', example: '05/02/2027' },
  { tag: '{{turma.dias_semana}}', label: 'Dias das Aulas', category: 'turma', example: 'Segunda e Quarta' },
  { tag: '{{turma.horario_inicio}}', label: 'Horário de Início das Aulas', category: 'turma', example: '19:00' },
  { tag: '{{turma.horario_termino}}', label: 'Horário de Término das Aulas', category: 'turma', example: '20:30' },
  { tag: '{{vendedor.nome}}', label: 'Nome do Vendedor / Consultor', category: 'vendedor', example: 'Juliana Prado (Consultora Comercial)' },
  { tag: '{{representante_escola.nome}}', label: 'Representante Autorizado da Escola', category: 'empresa', example: 'Dr. Carlos Eduardo Guimarães' },
];

export function formatBRL(amount: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amount || 0);
}

export function formatDateBRL(dateStr?: string): string {
  if (!dateStr) return '';
  try {
    const cleanDate = dateStr.split('T')[0];
    const parts = cleanDate.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return new Date(dateStr).toLocaleDateString('pt-BR');
  } catch {
    return dateStr;
  }
}

export interface ContractDataMap {
  schoolInfo: SchoolInfo;
  student: Student;
  classItem?: ClassItem;
  course?: Course;
  contractNumber: string;
  totalAmount: number;
  enrollmentFee?: number;
  installments: number;
  installmentValue: number;
  dueDay?: number;
  startDate: string;
  endDate: string;
  sellerName?: string;
  representative?: SchoolRepresentative;
}

export function buildDataReplacementMap(data: ContractDataMap): Record<string, string> {
  const isParentContract = data.student.parent && data.student.parent.isFinancialResponsible && data.student.parent.name;
  const contratanteName = isParentContract ? data.student.parent.name : data.student.name;
  const contratanteCpf = isParentContract ? data.student.parent.cpf : data.student.cpf;

  const scheduleDays = data.classItem?.scheduleDays?.join(' e ') || 'Dias letivos regulamentares';
  const times = data.classItem?.scheduleTime?.split('-') || ['19:00', '20:30'];
  const startTime = times[0]?.trim() || '19:00';
  const endTime = times[1]?.trim() || '20:30';

  return {
    '{{contrato.numero}}': data.contractNumber,
    '{{empresa.nome}}': data.schoolInfo.razaoSocial || data.schoolInfo.name,
    '{{empresa.cnpj}}': data.schoolInfo.cnpj,
    '{{contratante.nome}}': contratanteName,
    '{{contratante.cpf_cnpj}}': contratanteCpf || 'Não informado',
    '{{aluno.nome}}': data.student.name,
    '{{curso.nome}}': data.student.courseName || data.course?.name || 'Curso Regular',
    '{{plano.nome}}': data.student.className || data.classItem?.name || 'Turma Regular',
    '{{contrato.valor_total}}': formatBRL(data.totalAmount),
    '{{contrato.valor_matricula}}': formatBRL(data.enrollmentFee || 0),
    '{{contrato.quantidade_parcelas}}': String(data.installments || 12),
    '{{contrato.valor_parcela}}': formatBRL(data.installmentValue || 0),
    '{{contrato.dia_vencimento}}': String(data.dueDay || data.student.dueDay || 10),
    '{{contrato.data_inicio}}': formatDateBRL(data.startDate),
    '{{contrato.data_termino}}': formatDateBRL(data.endDate),
    '{{turma.dias_semana}}': scheduleDays,
    '{{turma.horario_inicio}}': startTime,
    '{{turma.horario_termino}}': endTime,
    '{{vendedor.nome}}': data.sellerName || 'Departamento Comercial',
    '{{representante_escola.nome}}': data.representative?.name || data.schoolInfo.directorName,
  };
}

export function replacePlaceholders(text: string, replacements: Record<string, string>): string {
  let result = text || '';
  Object.keys(replacements).forEach((tag) => {
    const val = replacements[tag] || '';
    result = result.replaceAll(tag, val);
  });
  return result;
}

export function renderContractFromTemplate(template: ContractTemplate, replacements: Record<string, string>): string {
  const renderedPresentation = replacePlaceholders(template.presentationText, replacements);
  
  const renderedClauses = template.clauses.map((clause) => {
    const renderedTitle = replacePlaceholders(clause.title, replacements);
    const renderedBody = replacePlaceholders(clause.body, replacements);
    return `<div class="mb-4"><h4 class="font-bold text-slate-900 mb-1">${renderedTitle}</h4><p class="text-slate-700 leading-relaxed">${renderedBody}</p></div>`;
  }).join('\n');

  return `<div class="space-y-4"><p className="text-slate-800 italic bg-slate-50 p-3 rounded-lg border border-slate-200">${renderedPresentation}</p>${renderedClauses}</div>`;
}

export interface MissingFieldAlert {
  field: string;
  message: string;
  source: string;
}

export function checkMissingContractData(dataMap: ContractDataMap): MissingFieldAlert[] {
  const alerts: MissingFieldAlert[] = [];

  if (!dataMap.student.cpf && (!dataMap.student.parent?.isFinancialResponsible || !dataMap.student.parent?.cpf)) {
    alerts.push({
      field: 'CPF/CNPJ do Contratante',
      message: 'O CPF do aluno ou do responsável financeiro não foi cadastrado.',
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
