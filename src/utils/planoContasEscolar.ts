import { PlanoContaItem, Transaction, Billet } from '../types';

export type DreMacroSectionKey =
  | 'receitaBruta'
  | 'deducoes'
  | 'csp'
  | 'cmv'
  | 'custosVariaveis'
  | 'despesasOperacionais'
  | 'depreciacao'
  | 'financeiro'
  | 'naoOperacional'
  | 'impostosLucro';

export const normalizeAccText = (val?: string): string =>
  String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/**
 * Plano de Contas completo padronizado (NBC TG / CPC 26 / Lei 6.404)
 * estruturado especificamente para Escolas de Cursos Profissionalizantes.
 * Alimenta diretamente o Balanço Patrimonial (1–3), a DRE Contábil (4–9) e a DRE Gerencial.
 */
export const PLANO_CONTAS_ESCOLAR_PADRAO: PlanoContaItem[] = [
  // =========================================================================
  // 1. ATIVO (BALANÇO PATRIMONIAL)
  // =========================================================================
  { codigo: '1', nome: 'ATIVO TOTAL', tipo: 'ativo', grupo: 'Ativo' },
  { codigo: '1.1', nome: 'Ativo Circulante', tipo: 'ativo', grupo: 'Circulante' },
  { codigo: '1.1.01', nome: 'Caixa Físico & Fundo Fixo da Secretaria', tipo: 'ativo', grupo: 'Disponibilidades' },
  { codigo: '1.1.02', nome: 'Bancos Conta Movimento', tipo: 'ativo', grupo: 'Disponibilidades' },
  { codigo: '1.1.03', nome: 'Aplicações Financeiras de Liquidez Diária', tipo: 'ativo', grupo: 'Disponibilidades' },
  { codigo: '1.1.04', nome: 'Mensalidades & Boletos a Receber', tipo: 'ativo', grupo: 'Contas a Receber' },
  { codigo: '1.1.05', nome: 'Recebíveis de Cartão de Crédito / Débito', tipo: 'ativo', grupo: 'Contas a Receber' },
  { codigo: '1.1.06', nome: '(-) Provisão para Devedores Duvidosos (PECLD)', tipo: 'ativo', grupo: 'Contas a Receber' },
  { codigo: '1.1.07', nome: 'Estoque de Apostilas, Livros e Kits Didáticos', tipo: 'ativo', grupo: 'Estoques' },
  { codigo: '1.1.08', nome: 'Estoque de Uniformes e Materiais de Consumo', tipo: 'ativo', grupo: 'Estoques' },
  { codigo: '1.1.09', nome: 'Adiantamentos a Fornecedores e Funcionários', tipo: 'ativo', grupo: 'Outros Créditos' },
  { codigo: '1.1.10', nome: 'Impostos a Recuperar / Compensar', tipo: 'ativo', grupo: 'Outros Créditos' },

  { codigo: '1.2', nome: 'Ativo Não Circulante', tipo: 'ativo', grupo: 'Não Circulante' },
  { codigo: '1.2.01', nome: 'Computadores, Notebooks e Servidores de Laboratório', tipo: 'ativo', grupo: 'Imobilizado' },
  { codigo: '1.2.02', nome: 'Projetores, TVs, Caixas de Som e Audiovisual', tipo: 'ativo', grupo: 'Imobilizado' },
  { codigo: '1.2.03', nome: 'Móveis, Carteiras Escolares, Mesas e Balcões', tipo: 'ativo', grupo: 'Imobilizado' },
  { codigo: '1.2.04', nome: 'Ar-Condicionado, Bebedouros e Equipamentos Prediais', tipo: 'ativo', grupo: 'Imobilizado' },
  { codigo: '1.2.05', nome: 'Benfeitorias em Imóveis de Terceiros (Reformas)', tipo: 'ativo', grupo: 'Imobilizado' },
  { codigo: '1.2.06', nome: '(-) Depreciação Acumulada do Imobilizado', tipo: 'ativo', grupo: 'Imobilizado' },
  { codigo: '1.2.07', nome: 'Softwares, Sistemas Educacionais e Marca (Intangível)', tipo: 'ativo', grupo: 'Intangível' },
  { codigo: '1.2.08', nome: '(-) Amortização Acumulada do Intangível', tipo: 'ativo', grupo: 'Intangível' },

  // =========================================================================
  // 2. PASSIVO (BALANÇO PATRIMONIAL)
  // =========================================================================
  { codigo: '2', nome: 'PASSIVO TOTAL', tipo: 'passivo', grupo: 'Passivo' },
  { codigo: '2.1', nome: 'Passivo Circulante', tipo: 'passivo', grupo: 'Circulante' },
  { codigo: '2.1.01', nome: 'Fornecedores de Material Didático & Editoras', tipo: 'passivo', grupo: 'Fornecedores' },
  { codigo: '2.1.02', nome: 'Fornecedores de Serviços e Consumo Geral', tipo: 'passivo', grupo: 'Fornecedores' },
  { codigo: '2.1.03', nome: 'Salários e Hora-Aula de Professores a Pagar', tipo: 'passivo', grupo: 'Obrigações Trabalhistas' },
  { codigo: '2.1.04', nome: 'Salários Administrativos e Pró-Labore a Pagar', tipo: 'passivo', grupo: 'Obrigações Trabalhistas' },
  { codigo: '2.1.05', nome: 'Encargos Sociais a Recolher (INSS / FGTS / IRRF)', tipo: 'passivo', grupo: 'Obrigações Trabalhistas' },
  { codigo: '2.1.06', nome: 'Provisão de Férias e 13º Salário', tipo: 'passivo', grupo: 'Obrigações Trabalhistas' },
  { codigo: '2.1.07', nome: 'Impostos s/ Faturamento a Recolher (ISS / DAS / PIS / COFINS)', tipo: 'passivo', grupo: 'Obrigações Tributárias' },
  { codigo: '2.1.08', nome: 'IRPJ e CSLL a Recolher', tipo: 'passivo', grupo: 'Obrigações Tributárias' },
  { codigo: '2.1.09', nome: 'Faturas de Cartão de Crédito Corporativo', tipo: 'passivo', grupo: 'Obrigações Financeiras' },
  { codigo: '2.1.10', nome: 'Aluguéis e Contas de Consumo a Pagar', tipo: 'passivo', grupo: 'Outras Obrigações' },
  { codigo: '2.1.11', nome: 'Mensalidades Antecipadas / Adiantamento de Alunos', tipo: 'passivo', grupo: 'Receitas Diferidas' },

  { codigo: '2.2', nome: 'Passivo Não Circulante', tipo: 'passivo', grupo: 'Não Circulante' },
  { codigo: '2.2.01', nome: 'Empréstimos e Financiamentos Bancários (Longo Prazo)', tipo: 'passivo', grupo: 'Empréstimos' },
  { codigo: '2.2.02', nome: 'Parcelamentos Tributários e Trabalhistas', tipo: 'passivo', grupo: 'Parcelamentos' },

  // =========================================================================
  // 3. PATRIMÔNIO LÍQUIDO (BALANÇO PATRIMONIAL)
  // =========================================================================
  { codigo: '3', nome: 'PATRIMÔNIO LÍQUIDO', tipo: 'patrimonio', grupo: 'Patrimônio Líquido' },
  { codigo: '3.1', nome: 'Capital Social', tipo: 'patrimonio', grupo: 'Capital' },
  { codigo: '3.1.01', nome: 'Capital Social Subscrito e Integralizado', tipo: 'patrimonio', grupo: 'Capital' },
  { codigo: '3.2', nome: 'Reservas e Lucros Acumulados', tipo: 'patrimonio', grupo: 'Reservas' },
  { codigo: '3.2.01', nome: 'Reserva Legal e de Investimento / Expansão', tipo: 'patrimonio', grupo: 'Reservas' },
  { codigo: '3.2.02', nome: 'Lucros ou Prejuízos Acumulados', tipo: 'patrimonio', grupo: 'Resultados' },
  { codigo: '3.2.03', nome: 'Resultado Líquido do Exercício (DRE)', tipo: 'patrimonio', grupo: 'Resultados' },

  // =========================================================================
  // 4. RECEITA OPERACIONAL BRUTA (DRE)
  // =========================================================================
  { codigo: '4', nome: 'RECEITA OPERACIONAL BRUTA', tipo: 'receita', grupo: 'Receita Bruta' },
  { codigo: '4.1', nome: 'Mensalidades e Matrículas de Cursos', tipo: 'receita', grupo: 'Educação' },
  { codigo: '4.1.01', nome: 'Mensalidades de Cursos Profissionalizantes e Livres', tipo: 'receita', grupo: 'Educação' },
  { codigo: '4.1.02', nome: 'Taxas de Matrícula e Rematrícula', tipo: 'receita', grupo: 'Educação' },
  { codigo: '4.1.03', nome: 'Cursos VIP, Aulas Particulares e In-Company', tipo: 'receita', grupo: 'Educação' },
  { codigo: '4.1.04', nome: 'Workshops, Imersões e Cursos de Férias', tipo: 'receita', grupo: 'Educação' },
  { codigo: '4.2', nome: 'Venda de Material Didático e Mercadorias', tipo: 'receita', grupo: 'Material Didático' },
  { codigo: '4.2.01', nome: 'Venda de Apostilas, Livros e Módulos Didáticos', tipo: 'receita', grupo: 'Material Didático' },
  { codigo: '4.2.02', nome: 'Venda de Kits Práticos, Uniformes e Acessórios', tipo: 'receita', grupo: 'Material Didático' },
  { codigo: '4.3', nome: 'Outras Receitas Operacionais', tipo: 'receita', grupo: 'Taxas & Serviços' },
  { codigo: '4.3.01', nome: 'Taxas de Certificados, 2ª Via e Declarações', tipo: 'receita', grupo: 'Taxas & Serviços' },
  { codigo: '4.3.02', nome: 'Provas de Proficiência, Reposição e Multa Contratual', tipo: 'receita', grupo: 'Taxas & Serviços' },
  { codigo: '4.3.03', nome: 'Locação de Salas / Auditório e Parcerias', tipo: 'receita', grupo: 'Taxas & Serviços' },

  // =========================================================================
  // 5. DEDUÇÕES DA RECEITA BRUTA (DRE)
  // =========================================================================
  { codigo: '5', nome: 'DEDUÇÕES DA RECEITA BRUTA', tipo: 'deducao', grupo: 'Deduções' },
  { codigo: '5.1', nome: 'Bolsas, Descontos e Cancelamentos', tipo: 'deducao', grupo: 'Descontos' },
  { codigo: '5.1.01', nome: 'Bolsas de Estudo e Convênios Empresariais', tipo: 'deducao', grupo: 'Descontos' },
  { codigo: '5.1.02', nome: 'Descontos Comerciais e de Pontualidade', tipo: 'deducao', grupo: 'Descontos' },
  { codigo: '5.1.03', nome: 'Cancelamentos, Devoluções e Estornos de Matrícula', tipo: 'deducao', grupo: 'Estornos' },
  { codigo: '5.2', nome: 'Tributos sobre o Faturamento', tipo: 'deducao', grupo: 'Tributos s/ Receita' },
  { codigo: '5.2.01', nome: 'Simples Nacional (DAS)', tipo: 'deducao', grupo: 'Tributos s/ Receita' },
  { codigo: '5.2.02', nome: 'ISS (Imposto sobre Serviços)', tipo: 'deducao', grupo: 'Tributos s/ Receita' },
  { codigo: '5.2.03', nome: 'PIS e COFINS sobre Faturamento', tipo: 'deducao', grupo: 'Tributos s/ Receita' },

  // =========================================================================
  // 6. CUSTOS DOS SERVIÇOS PRESTADOS & MERCADORIAS (CSP / CMV) (DRE)
  // =========================================================================
  { codigo: '6', nome: 'CUSTOS DOS SERVIÇOS PRESTADOS & MERCADORIAS (CSP / CMV)', tipo: 'custo', grupo: 'Custos Diretos' },
  { codigo: '6.1', nome: 'Corpo Docente e Instrução (CSP)', tipo: 'custo', grupo: 'Corpo Docente' },
  { codigo: '6.1.01', nome: 'Salários e Hora-Aula de Professores e Instrutores', tipo: 'custo', grupo: 'Corpo Docente' },
  { codigo: '6.1.02', nome: 'Encargos e Benefícios Docentes (FGTS, INSS, VT, Férias, 13º)', tipo: 'custo', grupo: 'Corpo Docente' },
  { codigo: '6.1.03', nome: 'Professores Horistas / PJ / Palestrantes Convidados', tipo: 'custo', grupo: 'Corpo Docente' },
  { codigo: '6.2', nome: 'Material Didático e Mercadorias (CMV)', tipo: 'custo', grupo: 'Material Didático' },
  { codigo: '6.2.01', nome: 'Aquisição de Livros, Apostilas e Kits de Editora', tipo: 'custo', grupo: 'Material Didático' },
  { codigo: '6.2.02', nome: 'Impressão, Encadernação e Reprodução de Apostilas', tipo: 'custo', grupo: 'Material Didático' },
  { codigo: '6.2.03', nome: 'Uniformes, Certificados Impressos e Pastas de Alunos', tipo: 'custo', grupo: 'Material Didático' },
  { codigo: '6.3', nome: 'Custos Variáveis e Insumos Diretos de Sala', tipo: 'custo', grupo: 'Laboratórios & Plataforma' },
  { codigo: '6.3.01', nome: 'Licenças de Softwares Educacionais, AVA e Plataformas EAD', tipo: 'custo', grupo: 'Laboratórios & Plataforma' },
  { codigo: '6.3.02', nome: 'Insumos Práticos de Laboratório e Salas de Aula', tipo: 'custo', grupo: 'Laboratórios & Plataforma' },
  { codigo: '6.3.03', nome: 'Royalties, Franquia e Taxas de Certificadora', tipo: 'custo', grupo: 'Laboratórios & Plataforma' },

  // =========================================================================
  // 7. DESPESAS OPERACIONAIS, ADMINISTRATIVAS, COMERCIAIS & D&A (DRE)
  // =========================================================================
  { codigo: '7', nome: 'DESPESAS OPERACIONAIS & ADMINISTRATIVAS (SG&A)', tipo: 'despesa', grupo: 'Despesas Operacionais' },
  { codigo: '7.1', nome: 'Pessoal Administrativo e Pró-Labore', tipo: 'despesa', grupo: 'Pessoal Adm' },
  { codigo: '7.1.01', nome: 'Salários da Secretaria, Recepção, Coordenação e Gestão', tipo: 'despesa', grupo: 'Pessoal Adm' },
  { codigo: '7.1.02', nome: 'Encargos Sociais e Benefícios Adm (INSS, FGTS, VT, VR)', tipo: 'despesa', grupo: 'Pessoal Adm' },
  { codigo: '7.1.03', nome: 'Pró-Labore da Diretoria / Sócios', tipo: 'despesa', grupo: 'Pessoal Adm' },
  { codigo: '7.1.04', nome: 'Treinamento, Recrutamento e Uniformes da Equipe', tipo: 'despesa', grupo: 'Pessoal Adm' },

  { codigo: '7.2', nome: 'Despesas Comerciais e Marketing', tipo: 'despesa', grupo: 'Comercial & Marketing' },
  { codigo: '7.2.01', nome: 'Tráfego Pago e Anúncios Digitais (Meta Ads / Google Ads)', tipo: 'despesa', grupo: 'Comercial & Marketing' },
  { codigo: '7.2.02', nome: 'Agência, Social Media, Design e Produção Audiovisual', tipo: 'despesa', grupo: 'Comercial & Marketing' },
  { codigo: '7.2.03', nome: 'Comissões Comerciais e Premiações de Matrícula', tipo: 'despesa', grupo: 'Comercial & Marketing' },
  { codigo: '7.2.04', nome: 'Material Gráfico, Panfletos, Outdoors, Brindes e Eventos', tipo: 'despesa', grupo: 'Comercial & Marketing' },
  { codigo: '7.2.05', nome: 'CRM, Automação de WhatsApp e Ferramentas Comerciais', tipo: 'despesa', grupo: 'Comercial & Marketing' },

  { codigo: '7.3', nome: 'Ocupação, Instalações e Utilidades', tipo: 'despesa', grupo: 'Instalações' },
  { codigo: '7.3.01', nome: 'Aluguel do Imóvel / Unidade Escolar', tipo: 'despesa', grupo: 'Instalações' },
  { codigo: '7.3.02', nome: 'Condomínio e Taxas Prediais', tipo: 'despesa', grupo: 'Instalações' },
  { codigo: '7.3.03', nome: 'IPTU e Taxas Municipais', tipo: 'despesa', grupo: 'Instalações' },
  { codigo: '7.3.04', nome: 'Energia Elétrica', tipo: 'despesa', grupo: 'Utilidades' },
  { codigo: '7.3.05', nome: 'Água e Esgoto', tipo: 'despesa', grupo: 'Utilidades' },
  { codigo: '7.3.06', nome: 'Internet Fibra, Telefonia e Celular Corporativo', tipo: 'despesa', grupo: 'Utilidades' },
  { codigo: '7.3.07', nome: 'Limpeza, Conservação, Higiene e Dedetização', tipo: 'despesa', grupo: 'Manutenção' },
  { codigo: '7.3.08', nome: 'Manutenção Predial, Elétrica, Ar-Condicionado e Informática', tipo: 'despesa', grupo: 'Manutenção' },
  { codigo: '7.3.09', nome: 'Segurança, Alarme, Monitoramento e Seguro Predial', tipo: 'despesa', grupo: 'Instalações' },

  { codigo: '7.4', nome: 'Despesas Administrativas e Gerais', tipo: 'despesa', grupo: 'Administrativas' },
  { codigo: '7.4.01', nome: 'Material de Escritório (Papel, Toner, Canetas, Pastas)', tipo: 'despesa', grupo: 'Administrativas' },
  { codigo: '7.4.02', nome: 'Copa, Cozinha, Café e Lanches da Equipe', tipo: 'despesa', grupo: 'Administrativas' },
  { codigo: '7.4.03', nome: 'Sistemas ERP, Softwares Administrativos e Nuvem (SaaS)', tipo: 'despesa', grupo: 'Tecnologia' },
  { codigo: '7.4.04', nome: 'Contabilidade, Jurídico e Consultorias Terceirizadas', tipo: 'despesa', grupo: 'Serviços Profissionais' },
  { codigo: '7.4.05', nome: 'Correios, Cartório, Fretes e Motoboy', tipo: 'despesa', grupo: 'Administrativas' },
  { codigo: '7.4.06', nome: 'Viagens, Estacionamento, Combustível e Transporte', tipo: 'despesa', grupo: 'Administrativas' },
  { codigo: '7.4.07', nome: 'Despesas Administrativas Diversas', tipo: 'despesa', grupo: 'Administrativas' },

  { codigo: '7.5', nome: 'Depreciação e Amortização (D&A)', tipo: 'despesa', grupo: 'D&A' },
  { codigo: '7.5.01', nome: 'Depreciação de Computadores e Equipamentos de Laboratório', tipo: 'despesa', grupo: 'D&A' },
  { codigo: '7.5.02', nome: 'Depreciação de Móveis, Carteiras e Instalações', tipo: 'despesa', grupo: 'D&A' },
  { codigo: '7.5.03', nome: 'Amortização de Softwares e Licenças Plurianuais', tipo: 'despesa', grupo: 'D&A' },

  // =========================================================================
  // 8. RESULTADO FINANCEIRO LÍQUIDO (DRE)
  // =========================================================================
  { codigo: '8', nome: 'RESULTADO FINANCEIRO LÍQUIDO', tipo: 'financeiro', grupo: 'Financeiro' },
  { codigo: '8.1', nome: 'Receitas Financeiras', tipo: 'financeiro', grupo: 'Receitas Financeiras' },
  { codigo: '8.1.01', nome: 'Juros e Multas Recebidas por Atraso de Mensalidades', tipo: 'financeiro', grupo: 'Receitas Financeiras' },
  { codigo: '8.1.02', nome: 'Rendimentos de Aplicações Financeiras e Poupança', tipo: 'financeiro', grupo: 'Receitas Financeiras' },
  { codigo: '8.1.03', nome: 'Descontos Obtidos de Fornecedores', tipo: 'financeiro', grupo: 'Receitas Financeiras' },

  { codigo: '8.2', nome: 'Despesas Financeiras', tipo: 'financeiro', grupo: 'Despesas Financeiras' },
  { codigo: '8.2.01', nome: 'Tarifas Bancárias, Manutenção de Conta e Pix', tipo: 'financeiro', grupo: 'Despesas Financeiras' },
  { codigo: '8.2.02', nome: 'Taxas de Emissão e Liquidação de Boletos', tipo: 'financeiro', grupo: 'Despesas Financeiras' },
  { codigo: '8.2.03', nome: 'Taxas de Cartão de Crédito, Débito e Antecipação', tipo: 'financeiro', grupo: 'Despesas Financeiras' },
  { codigo: '8.2.04', nome: 'Juros, Multas Pagas e IOF', tipo: 'financeiro', grupo: 'Despesas Financeiras' },
  { codigo: '8.2.05', nome: 'Encargos de Empréstimos e Financiamentos', tipo: 'financeiro', grupo: 'Despesas Financeiras' },

  // =========================================================================
  // 9. RESULTADOS NÃO OPERACIONAIS & IMPOSTOS SOBRE O LUCRO (DRE)
  // =========================================================================
  { codigo: '9', nome: 'RESULTADOS NÃO OPERACIONAIS & TRIBUTOS S/ LUCRO', tipo: 'nao_operacional', grupo: 'Não Operacional' },
  { codigo: '9.1', nome: 'Receitas Não Operacionais', tipo: 'nao_operacional', grupo: 'Extraordinário' },
  { codigo: '9.1.01', nome: 'Ganhos na Venda de Equipamentos / Bens do Ativo', tipo: 'nao_operacional', grupo: 'Extraordinário' },
  { codigo: '9.1.02', nome: 'Indenizações e Outras Receitas Extraordinárias', tipo: 'nao_operacional', grupo: 'Extraordinário' },
  { codigo: '9.2', nome: 'Despesas Não Operacionais', tipo: 'nao_operacional', grupo: 'Extraordinário' },
  { codigo: '9.2.01', nome: 'Perdas Extraordinárias, Sinistros e Baixa de Bens', tipo: 'nao_operacional', grupo: 'Extraordinário' },
  { codigo: '9.2.02', nome: 'Multas Fiscais e Outras Despesas Não Dedutíveis', tipo: 'nao_operacional', grupo: 'Extraordinário' },
  { codigo: '9.3', nome: 'Impostos sobre o Lucro (IRPJ / CSLL)', tipo: 'nao_operacional', grupo: 'Impostos s/ Lucro' },
  { codigo: '9.3.01', nome: 'Provisão para IRPJ', tipo: 'nao_operacional', grupo: 'Impostos s/ Lucro' },
  { codigo: '9.3.02', nome: 'Provisão para CSLL', tipo: 'nao_operacional', grupo: 'Impostos s/ Lucro' },
];

/**
 * Mescla o Plano de Contas atual com o padrão escolar completo sem remover
 * nenhuma conta personalizada criada pelo usuário.
 */
export function mergePlanoContasWithStandard(existing: PlanoContaItem[]): PlanoContaItem[] {
  const byCode = new Map<string, PlanoContaItem>();
  PLANO_CONTAS_ESCOLAR_PADRAO.forEach((item) => byCode.set(item.codigo, { ...item }));
  (existing || []).forEach((item) => {
    if (!byCode.has(item.codigo)) {
      byCode.set(item.codigo, { ...item });
    }
  });
  return Array.from(byCode.values()).sort((a, b) =>
    a.codigo.localeCompare(b.codigo, undefined, { numeric: true })
  );
}

export function getDreSectionFromAccountCode(code: string): DreMacroSectionKey {
  if (code.startsWith('4')) return 'receitaBruta';
  if (code.startsWith('5')) return 'deducoes';
  if (code.startsWith('6.1')) return 'csp';
  if (code.startsWith('6.2')) return 'cmv';
  if (code.startsWith('6')) return 'custosVariaveis';
  if (code.startsWith('7.5')) return 'depreciacao';
  if (code.startsWith('7')) return 'despesasOperacionais';
  if (code.startsWith('8')) return 'financeiro';
  if (code.startsWith('9.3')) return 'impostosLucro';
  if (code.startsWith('9')) return 'naoOperacional';
  return 'despesasOperacionais';
}

export function getParentAccountCodes(code: string): { root: string; primary: string; secondary: string } {
  const parts = code.split('.');
  const root = parts[0] || '7';
  const primary = parts.length >= 2 ? `${parts[0]}.${parts[1]}` : `${root}.1`;
  const secondary = parts.length >= 3 ? `${parts[0]}.${parts[1]}.${parts[2]}` : primary;
  return { root, primary, secondary };
}

/**
 * Classifica automaticamente uma transação ou boleto na conta analítica exata
 * do Plano de Contas Escolar (priorizando vínculo direto por código ou nome exato,
 * depois palavras-chave em categoria e descrição como "toner", "papel", "meta ads", etc.).
 */
export function classifyTransactionToAccountCode(
  t: Pick<Transaction, 'type' | 'category' | 'description'>,
  planoContas: PlanoContaItem[]
): string {
  const catRaw = String(t.category || '').trim();
  const catNorm = normalizeAccText(catRaw);
  const descNorm = normalizeAccText(t.description);
  const combined = `${catNorm} ${descNorm}`;

  // 1. Match exato por código no início da categoria (ex: "7.4.01 Material...")
  const codePrefixMatch = catRaw.match(/^([4-9](?:\.\d+)+)/);
  if (codePrefixMatch) {
    const matched = codePrefixMatch[1];
    if (planoContas.some((p) => p.codigo === matched)) {
      return matched;
    }
  }

  // 2. Match exato por nome de conta DRE (grupos 4 a 9)
  const dreAccounts = planoContas.filter(
    (p) => /^[4-9]\.\d+\.\d+/.test(p.codigo) || (/^[4-9]\.\d+$/.test(p.codigo) && !planoContas.some((c) => c.codigo.startsWith(p.codigo + '.')))
  );
  const exactByName = dreAccounts.find((p) => normalizeAccText(p.nome) === catNorm);
  if (exactByName) return exactByName.codigo;

  // 3. Receitas
  if (t.type === 'receita') {
    if (/juro|multa receb|rendimento|aplicac|cdb|poupanc|receita financeira/.test(combined)) {
      if (/rendimento|aplicac|cdb|poupanc/.test(combined)) return '8.1.02';
      if (/desconto obtido/.test(combined)) return '8.1.03';
      return '8.1.01';
    }
    if (/nao operacional|alienac|venda de equipamento|venda de computador|indenizac|ganho de capital/.test(combined)) {
      if (/indenizac/.test(combined)) return '9.1.02';
      return '9.1.01';
    }
    if (/apostila|livro|material didatico|kit|uniforme/.test(combined)) {
      if (/kit|uniforme|acessorio/.test(combined)) return '4.2.02';
      return '4.2.01';
    }
    if (/certificad|2.*via|segunda via|declarac|diploma/.test(combined)) return '4.3.01';
    if (/proficienc|reposic|prova|multa contratual/.test(combined)) return '4.3.02';
    if (/locac|auditorio|parceria|aluguel de sala/.test(combined)) return '4.3.03';
    if (/matricula|rematricula|inscric/.test(combined)) return '4.1.02';
    if (/vip|particular|in-company|in company/.test(combined)) return '4.1.03';
    if (/workshop|imersao|curso de ferias|palestra/.test(combined)) return '4.1.04';
    if (/mensalidade|boleto|curso/.test(combined)) return '4.1.01';
    return '4.3.03';
  }

  // 4. Despesas / Custos / Deduções / Impostos
  // 9.3 IRPJ / CSLL
  if (/irpj/.test(combined)) return '9.3.01';
  if (/csll/.test(combined)) return '9.3.02';
  if (/imposto sobre lucro|impostos sobre o lucro|imposto de renda pessoa juridica/.test(combined)) return '9.3.01';

  // 7.5 Depreciação e Amortização
  if (/amortizac/.test(combined)) return '7.5.03';
  if (/depreciac/.test(combined)) {
    if (/movel|moveis|carteira|instalac/.test(combined)) return '7.5.02';
    return '7.5.01';
  }

  // 9.2 Não Operacional
  if (/nao operacional|sinistro|perda extraordinaria|baixa de bem/.test(combined)) return '9.2.01';
  if (/multa fiscal|nao dedutivel/.test(combined)) return '9.2.02';

  // 8.2 Despesas Financeiras
  if (/taxa.*boleto|emissao de boleto|liquidacao de boleto|cobranca bancaria/.test(combined)) return '8.2.02';
  if (/maquininha|cartao|cielo|stone|pagseguro|mercado pago|antecipac|taxa cartao|adquirente/.test(combined)) return '8.2.03';
  if (/iof|juro.*pago|multa.*paga|encargo.*atraso/.test(combined)) return '8.2.04';
  if (/emprestimo|financiamento|amortizacao divida/.test(combined)) return '8.2.05';
  if (/tarifa|banco|bancaria|pix|ted|doc|manutencao conta|anuidade|despesa financeira|fatura de cartao/.test(combined)) return '8.2.01';

  // 5. Deduções da Receita
  if (/bolsa|convenio/.test(combined)) return '5.1.01';
  if (/desconto comercial|desconto pontualidade|abatimento/.test(combined)) return '5.1.02';
  if (/cancelamento|estorno|devoluc|reembolso/.test(combined)) return '5.1.03';
  if (/simples|das\b/.test(combined)) return '5.2.01';
  if (/\biss\b|issqn/.test(combined)) return '5.2.02';
  if (/\bpis\b|cofins/.test(combined)) return '5.2.03';
  if (/imposto|tributo/.test(combined)) return '5.2.01';

  // 6. Custos dos Serviços Prestados & Mercadorias (CSP / CMV)
  if (/professor|docente|instrutor|hora-aula|hora aula|palestrante/.test(combined)) {
    if (/fgts|inss|encargo|ferias|13|beneficio/.test(combined)) return '6.1.02';
    if (/\bpj\b|mei|honorario|palestrante|convidado/.test(combined)) return '6.1.03';
    return '6.1.01';
  }
  if (/grafica|impressao|encadernac|xerox apostila|reproducao/.test(combined)) return '6.2.02';
  if (/uniforme aluno|pasta aluno|certificado impresso|diploma impresso/.test(combined)) return '6.2.03';
  if (/apostila|livro|editora|material didatico|kit didatico/.test(combined)) return '6.2.01';
  if (/\bava\b|\bead\b|moodle|software educacional|licenca.*aluno|plataforma.*curso/.test(combined)) return '6.3.01';
  if (/royalt|franquia|certificadora/.test(combined)) return '6.3.03';
  if (/insumo.*lab|laboratorio|sala de aula/.test(combined)) return '6.3.02';

  // 7.1 Pessoal Administrativo & Pró-Labore
  if (/pro-labore|prolabore|retirada socio/.test(combined)) return '7.1.03';
  if (/treinamento|recrutamento|rh|selecao|uniforme equipe/.test(combined)) return '7.1.04';
  if (/vale transporte|vale refeicao|vt\b|vr\b|va\b|plano de saude|fgts|inss|ferias|13|encargo/.test(combined)) return '7.1.02';
  if (/folha|salario|secretaria|recepcao|coordenac|comercial salario|funcionario|colaborador|pagamento equipe/.test(combined)) return '7.1.01';

  // 7.2 Comercial & Marketing
  if (/meta ads|google ads|facebook ads|instagram ads|trafego|impulsion|anuncio|tiktok ads/.test(combined)) return '7.2.01';
  if (/agencia|social media|designer|design|video|foto|audiovisual|marketing|publicidade/.test(combined)) return '7.2.02';
  if (/comissao|premiacao|bonus venda|meta batida/.test(combined)) return '7.2.03';
  if (/panfleto|outdoor|banner|faixa|brinde|camiseta|feira|evento|flyer|folder/.test(combined)) return '7.2.04';
  if (/crm|rd station|kommo|whatsapp api|automacao|manychat|lead/.test(combined)) return '7.2.05';

  // 7.3 Ocupação, Instalações & Utilidades
  if (/aluguel|locacao imovel|arrendamento/.test(combined)) return '7.3.01';
  if (/condominio/.test(combined)) return '7.3.02';
  if (/iptu|taxa lixo|alvara/.test(combined)) return '7.3.03';
  if (/energia|luz|enel|light|cemig|copel|cpfl|celesc|equatorial/.test(combined)) return '7.3.04';
  if (/agua|esgoto|sabesp|cedae|sanepar|copasa/.test(combined)) return '7.3.05';
  if (/internet|fibra|vivo|claro|tim|oi|telefon|celular|wifi/.test(combined)) return '7.3.06';
  if (/limpeza|faxina|dedetizac|higiene|descartavel|sabao|detergente|alcool|papel higienico/.test(combined)) return '7.3.07';
  if (/manutencao|reforma|eletric|hidraulic|pintura|ar-condicionado|ar condicionado|tecnico informatica|conserto/.test(combined)) return '7.3.08';
  if (/seguranca|alarme|monitoramento|camera|cftv|seguro predial|vigilanc/.test(combined)) return '7.3.09';

  // 7.4 Despesas Administrativas & Gerais (inclui o exemplo do usuário: material de escritório, toner...)
  if (/toner|tonner|cartucho|tinta impressora|papel a4|sulfite|caneta|lapis|pasta|grampeador|clip|post-it|caderno|bloco|escritorio|papelaria|suprimento/.test(combined)) {
    return '7.4.01';
  }
  if (/cafe|acucar|agua mineral|galao|copa|cozinha|lanche|biscoito|supermercado|mercado/.test(combined)) return '7.4.02';
  if (/erp|saas|nuvem|cloud|google workspace|microsoft|adobe|canva|sistema|assinatura|hospedagem|dominio|software/.test(combined)) return '7.4.03';
  if (/contabil|contador|advogad|juridic|consultoria|auditoria/.test(combined)) return '7.4.04';
  if (/correio|cartorio|frete|sedex|motoboy|envio/.test(combined)) return '7.4.05';
  if (/uber|viagem|estacionamento|combustivel|gasolina|pedagio|passagem|onibus/.test(combined)) return '7.4.06';

  return '7.4.07';
}

export function classifyBilletToAccountCode(b: Billet): string {
  const desc = normalizeAccText(`${b.courseName || ''} ${b.referenceMonth || ''} ${b.billetNumber || ''}`);
  if (/matricula|rematricula/.test(desc)) return '4.1.02';
  if (/apostila|livro|material/.test(desc)) return '4.2.01';
  if (/certificado|2.*via/.test(desc)) return '4.3.01';
  return '4.1.01';
}
