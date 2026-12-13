import * as XLSX from 'xlsx';

/**
 * Exact sheet tab names mirrored by apps-script/Code.gs (SHEET_NAME_MAP).
 */
export const GOOGLE_SHEETS_TAB_MAP: Record<string, string> = {
  schoolInfo: 'Config_Escola',
  students: 'Alunos',
  leads: 'Leads_CRM',
  classes: 'Turmas',
  courses: 'Cursos',
  teachers: 'Professores',
  rooms: 'Salas',
  preEnrollments: 'Pre_Matriculas',
  billets: 'Boletos',
  transactions: 'Lancamentos_Caixa',
  contracts: 'Contratos',
  contractDocs: 'Contratos_Docs',
  contractTemplates: 'Modelos_Contrato',
  contractTemplateVersions: 'Versoes_Contrato',
  schoolRepresentatives: 'Representantes',
  defaultWitnesses: 'Testemunhas',
  guieSignAudits: 'Auditorias_GuieSign',
  attendance: 'Frequencia',
  grades: 'Notas',
  lessonLogs: 'Diario_Aulas',
  studyMaterials: 'Materiais_Estudo',
  announcements: 'Comunicados',
  notifications: 'Notificacoes',
  documentRequests: 'Solicitacoes_Docs',
  notificationLogs: 'Logs_Disparos',
  campaigns: 'Campanhas_MKT',
  occurrences: 'Ocorrencias_Ped',
  subjects: 'Disciplinas',
  assignments: 'Exercicios',
  submissions: 'Entregas_Alunos',
  financialAccounts: 'Contas_Bancarias',
  planoContas: 'Plano_Contas',
  metasFinanceiras: 'Metas_Financeiras',
  events: 'Agenda_Eventos',
  colaboradores: 'Time_Colaboradores',
  cargosRH: 'Time_Cargos',
  pontos: 'Time_Pontos',
  pontoAdjustments: 'Ajustes_Ponto',
  ocorrenciasRH: 'Time_Ocorrencias',
  rhDocuments: 'Documentos_RH',
  userAccounts: 'Usuarios_Acesso',
  inviteLinks: 'Links_Cadastro',
  rbacConfig: 'Permissoes_RBAC',
};

const MAX_CELL_LEN = 32000;
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

function sanitizeExcelCell(val: unknown): string | number | boolean {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return Number.isFinite(val) ? val : '';
  if (typeof val === 'boolean') return val;

  let str = typeof val === 'string' ? val : JSON.stringify(val);
  if (str.length > 2500 && (str.startsWith('data:image/') || str.startsWith('data:application/pdf'))) {
    return `[MIDIA_EMBUTIDA_NO_JSON_DO_DRIVE:${str.length}_chars]`;
  }
  if (str.length > MAX_CELL_LEN) {
    str = `${str.slice(0, MAX_CELL_LEN - 48)}... [TRUNCADO:${str.length}]`;
  }
  // Prevent spreadsheet formula injection on string values
  if (FORMULA_PREFIX_RE.test(str)) {
    return `'${str}`;
  }
  return str;
}

function toSafeSheetName(raw: string, used: Set<string>): string {
  const cleaned = raw.replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || 'Aba';
  let candidate = cleaned;
  let n = 2;
  while (used.has(candidate)) {
    const suffix = `_${n++}`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
  }
  used.add(candidate);
  return candidate;
}

export function exportSnapshotToExcel(
  snapshot: Record<string, any>,
  options?: { headersOnly?: boolean; fileName?: string }
): { tabsExported: number; rowsExported: number } {
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>(['00_Indice_Abas']);
  const indexRows: Array<Record<string, string | number>> = [];
  const pendingSheets: Array<{ name: string; ws: XLSX.WorkSheet }> = [];

  let totalRows = 0;

  for (const [key, rawVal] of Object.entries(snapshot || {})) {
    if (key === '_meta' || key === 'currentUser') continue;
    const rawTab = GOOGLE_SHEETS_TAB_MAP[key] || key;
    const tabName = toSafeSheetName(rawTab, usedNames);

    const records: any[] = Array.isArray(rawVal)
      ? rawVal
      : rawVal && typeof rawVal === 'object'
      ? [rawVal]
      : [];

    const headerSet = new Set<string>();
    const headers: string[] = [];
    for (const rec of records) {
      if (rec && typeof rec === 'object') {
        for (const rk of Object.keys(rec)) {
          if (!headerSet.has(rk)) {
            headerSet.add(rk);
            headers.push(rk);
          }
        }
      }
    }

    const safeHeaders = headers.length > 0 ? headers : ['Sem registros'];
    const matrix: Array<Array<string | number | boolean>> = [safeHeaders];

    if (!options?.headersOnly && headers.length > 0) {
      for (const rec of records) {
        const obj = rec && typeof rec === 'object' ? rec : {};
        matrix.push(headers.map((h) => sanitizeExcelCell(obj[h])));
        totalRows++;
      }
    }

    const ws = XLSX.utils.aoa_to_sheet(matrix);
    ws['!cols'] = safeHeaders.map((h) => ({
      wch: Math.min(Math.max(h.length + 4, 14), 38),
    }));
    pendingSheets.push({ name: tabName, ws });

    indexRows.push({
      Aba_Google_Sheets: tabName,
      Chave_Sistema: key,
      Registros_Exemplo: headers.length > 0 ? (options?.headersOnly ? 0 : records.length) : 0,
      Qtd_Colunas: headers.length,
      Cabecalhos_Colunas: headers.join(', '),
    });
  }

  const indexWs = XLSX.utils.json_to_sheet(indexRows);
  indexWs['!cols'] = [
    { wch: 24 },
    { wch: 24 },
    { wch: 18 },
    { wch: 12 },
    { wch: 90 },
  ];
  XLSX.utils.book_append_sheet(wb, indexWs, '00_Indice_Abas');

  for (const s of pendingSheets) {
    XLSX.utils.book_append_sheet(wb, s.ws, s.name);
  }

  const stamp = new Date().toISOString().split('T')[0];
  const fileName =
    options?.fileName ||
    (options?.headersOnly
      ? `modelo_cabecalhos_sheets_${stamp}.xlsx`
      : `modelo_dados_demo_sheets_${stamp}.xlsx`);

  XLSX.writeFile(wb, fileName);
  return { tabsExported: pendingSheets.length, rowsExported: totalRows };
}
