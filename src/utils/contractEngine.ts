import { ContractTemplate, SchoolInfo, Student, ClassItem, Course, SchoolRepresentative } from '../types';

export interface PlaceholderInfo {
  tag: string;
  label: string;
  category: 'empresa' | 'contratante' | 'aluno' | 'curso' | 'contrato' | 'turma' | 'vendedor' | 'material';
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

  // Marcadores complementares para Unidade/Foro e Ficha de Matrícula
  { tag: '{{empresa.fantasia}}', label: 'Nome Fantasia / Unidade', category: 'empresa', example: 'LearnUp Barra Mansa' },
  { tag: '{{empresa.endereco}}', label: 'Endereço da Unidade', category: 'empresa', example: 'R. Dr. Mário Ramos, 273 - Centro' },
  { tag: '{{empresa.cidade}}', label: 'Cidade / Comarca da Escola', category: 'empresa', example: 'Barra Mansa' },
  { tag: '{{empresa.estado}}', label: 'Estado (UF) da Escola', category: 'empresa', example: 'RJ' },
  { tag: '{{empresa.telefone}}', label: 'Telefone da Unidade', category: 'empresa', example: '(24) 3322-4676' },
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
  { tag: '{{material.apostilas}}', label: 'Quantidade de Apostilas', category: 'material', example: '4' },
  { tag: '{{material.forma_pagamento}}', label: 'Forma de Pagamento do Material', category: 'material', example: 'Isento' },
  { tag: '{{material.parcelas}}', label: 'Quantidade de Parcelas do Material', category: 'material', example: '0' },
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

export function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
  studentProfession?: string;
  paymentMethod?: string;
  entryPaymentDate?: string;
  administrativeFee?: number;
  punctualityDiscountPercent?: number;
  workbooksCount?: number;
  materialPaymentMethod?: string;
  materialInstallments?: number;
}

export function buildDataReplacementMap(data: ContractDataMap): Record<string, string> {
  const isParentContract = data.student.parent && data.student.parent.isFinancialResponsible && data.student.parent.name;
  const contratanteName = isParentContract ? data.student.parent.name : data.student.name;
  const contratanteCpf = isParentContract ? data.student.parent.cpf : data.student.cpf;

  const scheduleDays = data.classItem?.scheduleDays?.join(' e ') || 'Dias letivos regulamentares';
  const times = data.classItem?.scheduleTime?.split('-') || ['19:00', '20:30'];
  const startTime = times[0]?.trim() || '19:00';
  const endTime = times[1]?.trim() || '20:30';

  const addr = data.student.address;
  const studentAddress = addr?.street
    ? `${addr.street}${addr.number ? `, Nº ${addr.number}` : ''}${addr.complement ? ` (${addr.complement})` : ''}${addr.neighborhood ? `, ${addr.neighborhood}` : ''}${addr.city ? ` / ${addr.city}` : ''}${addr.state ? ` - ${addr.state}` : ''}`
    : 'Não informado';

  const durationText = data.course?.durationMonths
    ? data.course.durationMonths === 12
      ? '1 ano'
      : `${data.course.durationMonths} meses`
    : data.course?.workloadHours
    ? `${data.course.workloadHours}h`
    : '1 ano';

  const punctuality = data.punctualityDiscountPercent ?? 10;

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

    // Novos marcadores complementares
    '{{empresa.fantasia}}': data.schoolInfo.name || data.schoolInfo.razaoSocial,
    '{{empresa.endereco}}': data.schoolInfo.address || 'Endereço da Unidade',
    '{{empresa.cidade}}': data.schoolInfo.city || 'Cidade',
    '{{empresa.estado}}': data.schoolInfo.state || 'UF',
    '{{empresa.telefone}}': data.schoolInfo.phone || '',
    '{{aluno.data_nascimento}}': formatDateBRL(data.student.birthDate) || 'Não informada',
    '{{aluno.profissao}}': data.studentProfession || data.student.profession || 'Estudante',
    '{{aluno.cpf}}': data.student.cpf || 'Não informado',
    '{{aluno.rg}}': data.student.rg || 'Não informado',
    '{{aluno.endereco}}': studentAddress,
    '{{aluno.cep}}': addr?.zip || 'Não informado',
    '{{aluno.telefone}}': data.student.phone || 'Não informado',
    '{{curso.duracao}}': durationText,
    '{{turma.horario}}': `${startTime} às ${endTime} horas`,
    '{{contrato.data_emissao}}': formatDateBRL(data.startDate || new Date().toISOString()),
    '{{contrato.data_entrada}}': formatDateBRL(data.entryPaymentDate || data.startDate),
    '{{contrato.forma_pagamento}}': data.paymentMethod || 'PIX / Boleto',
    '{{contrato.taxa_administrativa}}': formatBRL(data.administrativeFee ?? 0),
    '{{contrato.desconto_pontualidade}}': `${punctuality}%`,
    '{{material.apostilas}}': String(data.workbooksCount ?? 4),
    '{{material.forma_pagamento}}': data.materialPaymentMethod || 'Isento',
    '{{material.parcelas}}': String(data.materialInstallments ?? 0),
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

function isWeekdayActive(scheduleDays: string[], dayKey: 'SEG' | 'TER' | 'QUA' | 'QUI' | 'SEX' | 'SAB'): boolean {
  const normalized = (scheduleDays || []).map((d) =>
    d
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
  );
  const aliases: Record<typeof dayKey, string[]> = {
    SEG: ['seg', 'segunda', 'segunda-feira', 'mon'],
    TER: ['ter', 'terca', 'terca-feira', 'tue'],
    QUA: ['qua', 'quarta', 'quarta-feira', 'wed'],
    QUI: ['qui', 'quinta', 'quinta-feira', 'thu'],
    SEX: ['sex', 'sexta', 'sexta-feira', 'fri'],
    SAB: ['sab', 'sabado', 'sat'],
  };
  return normalized.some((d) => aliases[dayKey].some((alias) => d === alias || d.startsWith(alias)));
}

export function renderFichaMatriculaHtml(data: ContractDataMap, contractTitle?: string): string {
  const repMap = buildDataReplacementMap(data);
  const e = (tag: string) => escapeHtml(repMap[tag] || '');
  const scheduleDays = data.classItem?.scheduleDays || [];
  const weekDays: Array<'SEG' | 'TER' | 'QUA' | 'QUI' | 'SEX' | 'SAB'> = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'];
  const dayCheckboxes = weekDays
    .map((day) => {
      const checked = isWeekdayActive(scheduleDays, day);
      return `<span class="inline-flex items-center gap-1 mr-3 font-mono text-[11px]"><span class="inline-block w-3 h-3 border border-slate-700 text-center leading-[10px] text-[10px] font-bold ${
        checked ? 'bg-slate-900 text-white' : 'bg-white text-transparent'
      }">✓</span><span>${day}</span></span>`;
    })
    .join('');

  const isParentContract = !!(data.student.parent && data.student.parent.isFinancialResponsible && data.student.parent.name);
  const titleUpper = escapeHtml(contractTitle || 'CONTRATO DE PRESTAÇÃO DE SERVIÇOS EDUCACIONAIS');

  return `<div data-ficha-matricula="true" class="border border-slate-400 text-[11px] text-slate-900 mb-5 bg-white">
  <div class="text-center font-extrabold uppercase tracking-wide py-1.5 px-3 border-b border-slate-400 bg-slate-100 text-xs">${titleUpper}</div>
  <div class="grid grid-cols-1 sm:grid-cols-12 border-b border-slate-400 p-2.5 gap-2 items-center">
    <div class="sm:col-span-3 flex flex-col justify-center">
      <div class="font-extrabold text-sm tracking-tight text-slate-900 uppercase">${e('{{empresa.fantasia}}')}</div>
      <div class="text-[10px] text-slate-500">Educação Profissional &amp; Idiomas</div>
    </div>
    <div class="sm:col-span-6 text-[10.5px] leading-snug space-y-0.5">
      <div class="font-bold text-slate-900">${e('{{empresa.fantasia}}')}</div>
      <div>${e('{{empresa.nome}}')} &nbsp;&nbsp; <span class="font-mono tabular-nums">CNPJ: ${e('{{empresa.cnpj}}')}</span></div>
      <div>${e('{{empresa.endereco}}')} ${e('{{empresa.telefone}}') ? `— ${e('{{empresa.telefone}}')}` : ''}</div>
      <div>${e('{{empresa.cidade}}')} – ${e('{{empresa.estado}}')}</div>
    </div>
    <div class="sm:col-span-3 text-[10.5px] sm:text-right space-y-1 font-mono tabular-nums">
      <div><strong>Contrato Matrícula:</strong> ${e('{{contrato.numero}}')}</div>
      <div><strong>Data:</strong> ${e('{{contrato.data_emissao}}')}</div>
    </div>
  </div>

  <div class="text-center font-extrabold uppercase tracking-wide py-1 px-3 border-b border-slate-400 bg-slate-100">FICHA DE MATRÍCULA</div>
  <div class="p-2.5 border-b border-slate-400 leading-relaxed space-y-0.5">
    <div class="flex flex-wrap gap-x-6 gap-y-0.5">
      <span><strong>Aluno:</strong> ${e('{{aluno.nome}}')}</span>
      <span><strong>Data de Nascimento:</strong> <span class="font-mono tabular-nums">${e('{{aluno.data_nascimento}}')}</span></span>
    </div>
    <div class="flex flex-wrap gap-x-6 gap-y-0.5">
      <span><strong>Profissão:</strong> ${e('{{aluno.profissao}}')}</span>
      <span><strong>CPF:</strong> <span class="font-mono tabular-nums">${e('{{aluno.cpf}}')}</span></span>
      ${data.student.rg ? `<span><strong>RG:</strong> <span class="font-mono tabular-nums">${e('{{aluno.rg}}')}</span></span>` : ''}
    </div>
    <div><strong>Endereço:</strong> ${e('{{aluno.endereco}}')}</div>
    <div class="flex flex-wrap gap-x-6 gap-y-0.5">
      <span><strong>CEP:</strong> <span class="font-mono tabular-nums">${e('{{aluno.cep}}')}</span></span>
      <span><strong>Telefone:</strong> <span class="font-mono tabular-nums">${e('{{aluno.telefone}}')}</span></span>
    </div>
    ${
      isParentContract
        ? `<div class="pt-0.5 border-t border-slate-200 mt-1 flex flex-wrap gap-x-6 gap-y-0.5"><span><strong>Contratante / Responsável Legal:</strong> ${e('{{contratante.nome}}')}</span><span><strong>CPF/CNPJ:</strong> <span class="font-mono tabular-nums">${e('{{contratante.cpf_cnpj}}')}</span></span></div>`
        : ''
    }
  </div>

  <div class="text-center font-extrabold uppercase tracking-wide py-1 px-3 border-b border-slate-400 bg-slate-100">CURSO CONTRATADO</div>
  <div class="p-2.5 border-b border-slate-400 space-y-1.5">
    <div class="font-semibold">( X ) ${e('{{curso.nome}}')} (${e('{{curso.duracao}}')})</div>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div><strong>Dia:</strong> ${dayCheckboxes}</div>
      <div><strong>Horário:</strong> <span class="font-mono tabular-nums">${e('{{turma.horario}}')}</span></div>
    </div>
    <div><strong>Turma:</strong> ${e('{{plano.nome}}')}</div>
  </div>

  <div class="text-center font-extrabold uppercase tracking-wide py-1 px-3 border-b border-slate-400 bg-slate-100">CONDIÇÕES DE PAGAMENTOS</div>
  <div class="p-2.5 space-y-2 leading-relaxed">
    <div class="flex flex-wrap gap-x-5 gap-y-0.5 font-mono tabular-nums">
      <span><strong>Valor do Curso:</strong> ${e('{{contrato.valor_total}}')}</span>
      <span><strong>Valor de Parcelas:</strong> ${e('{{contrato.valor_parcela}}')}</span>
      <span><strong>Valor da matrícula:</strong> ${e('{{contrato.valor_matricula}}')}</span>
      <span><strong>Data do Pagamento da entrada:</strong> ${e('{{contrato.data_entrada}}')}</span>
    </div>
    <div class="flex flex-wrap gap-x-5 gap-y-0.5 font-mono tabular-nums">
      <span><strong>Quantidade de parcelas:</strong> ${e('{{contrato.quantidade_parcelas}}')}</span>
      <span><strong>Vencimento das parcelas:</strong> Dia ${e('{{contrato.dia_vencimento}}')}</span>
    </div>
    <div class="flex flex-wrap gap-x-6 gap-y-0.5">
      <span><strong>FORMA DE PAGTO:</strong> ${e('{{contrato.forma_pagamento}}')}</span>
      <span><strong>TX. ADMINISTRATIVA:</strong> <span class="font-mono tabular-nums">${e('{{contrato.taxa_administrativa}}')}</span> por boleto.</span>
    </div>
    <div class="font-bold">Pagamentos efetuados até a data do vencimento dos respectivos títulos terão um desconto adicional de ${e('{{contrato.desconto_pontualidade}}')}.</div>
    <div class="flex flex-wrap gap-x-6 gap-y-0.5">
      <span><strong>MULTA POR ATRASO:</strong> 2% (dois por cento) sobre o valor total devido</span>
      <span><strong>JUROS DE MORA:</strong> 1% (um por cento ao mês)</span>
    </div>
    <p class="pl-3 text-slate-800">• Pagamentos efetuados por meio de cheque, dependerão de compensação bancária para a sua devida quitação, sendo certo que, caso haja a devolução de cheque no primeiro pagamento efetuado, considerar-se-á inexistente a matrícula efetuada pelo Aluno, perdendo o mesmo o direito de freqüentar as aulas.</p>
    <p>O Aluno e/ou Responsável Legal aceitam as condições e formas de pagamento acima indicadas, as quais foram negociadas diretamente com a secretaria desta Unidade ${e('{{empresa.fantasia}}')}, bem como se comprometem a dar integral cumprimento ao quanto estabelecido nesta ficha de matrícula.</p>
    <p>Declara ainda o Aluno e/ou Responsável serem verdadeiras as informações declinadas na presente, assim como, as assinaturas apostas ao final do instrumento, respondendo em caso de vício, fraude, inexatidão ou ilicitude, nas formas da lei.</p>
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

  const fichaHtml = dataMap ? renderFichaMatriculaHtml(dataMap, template.title) : '';

  const renderedPresentation = replacePlaceholders(
    escapeHtml(template.presentationText),
    escapedReplacements
  ).replace(/\n/g, '<br/>');

  const renderedClauses = template.clauses
    .map((clause) => {
      const renderedTitle = replacePlaceholders(escapeHtml(clause.title), escapedReplacements);
      const renderedBody = replacePlaceholders(escapeHtml(clause.body), escapedReplacements).replace(/\n/g, '<br/>');
      const isDosPagamentos = clause.title.toUpperCase().includes('DOS PAGAMENTOS');
      const midPageVistos =
        dataMap && isDosPagamentos
          ? `<div class="my-4 py-2 border-y border-slate-300 flex flex-wrap justify-between gap-2 text-[10px] font-semibold text-slate-700">
              <span><strong>Vistos:</strong> Contratante / Responsável legal ________________</span>
              <span>Contratada: ____________</span>
              <span>Testemunhas: ____________</span>
              <span>Orientadora: ________</span>
            </div>`
          : '';
      return `<div class="mb-3 border border-slate-300 p-2.5 bg-white">
        <h4 class="font-bold text-slate-900 mb-1 text-center uppercase tracking-wide text-[11px] bg-slate-100 py-0.5 px-2 border-b border-slate-200">${renderedTitle}</h4>
        <div class="text-slate-800 leading-relaxed text-[11px] pt-1">${renderedBody}</div>
      </div>${midPageVistos}`;
    })
    .join('\n');

  return `<div class="space-y-3 text-slate-900">
    ${fichaHtml}
    <div class="border border-slate-300 p-2.5 bg-white text-[11px] leading-relaxed text-slate-800">${renderedPresentation}</div>
    ${renderedClauses}
  </div>`;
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

