import * as XLSX from 'xlsx';

/**
 * Exact 53 sheet tab names mirrored by apps-script/Code.gs (SHEET_NAME_MAP).
 */
export const GOOGLE_SHEETS_TAB_MAP: Record<string, string> = {
  schoolInfo: 'Config_Escola',
  students: 'Alunos',
  leads: 'Leads_CRM',
  classes: 'Turmas',
  courses: 'Cursos',
  coursePackages: 'Pacotes_Cursos',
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
  teacherDiaryClosings: 'Fechamentos_Diario',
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
  workSchedules: 'Jornada_Escalas',
  authorizedDevices: 'Jornada_Dispositivos',
  deviceChangeRequests: 'Jornada_Trocas_Disp',
  teacherSubstitutions: 'Jornada_Substituicoes',
  pedagogicalExecutions: 'Jornada_Aulas_QR',
  pontoOccurrences: 'Jornada_Ocorrencias',
  pontoAuditLogs: 'Jornada_Auditoria',
  monthlyPontoClosings: 'Jornada_Fechamentos',
  userAccounts: 'Usuarios_Acesso',
  inviteLinks: 'Links_Cadastro',
  rbacConfig: 'Permissoes_RBAC',
  tasks: 'Tarefas_GUIE',
  taskTags: 'Tarefas_Tags',
  taskProjects: 'Tarefas_Projetos',
  taskSavedViews: 'Tarefas_Visoes',
  taskDepartments: 'Tarefas_Setores',
  rhSettings: 'RH_Config',
  rhProfiles: 'RH_Perfis',
  rhProactivityBonuses: 'RH_Proatividade',
  rhScoreOverrides: 'RH_Revisoes_Score',
  rhCompetencies: 'RH_Competencias',
  rhEvaluationCycles: 'RH_Ciclos_Avaliacao',
  rhEvaluations360: 'RH_Avaliacoes_360',
  rhPdis: 'RH_PDI',
  rhCargoDescriptors: 'RH_Cargos_Descritivo',
  rhSalaryHistory: 'RH_Historico_Salarial',
  rhVacations: 'RH_Ferias',
  rhJobs: 'RH_Vagas',
  rhCandidates: 'RH_Candidatos',
  rhAlertActions: 'RH_Acoes_Alertas',
  rhAccessAudit: 'RH_Auditoria_LGPD',
  pedagogicalPpis: 'Pedagogico_PPI',
  pedagogicalLessonPlans: 'Pedagogico_Planos_Aula',
  pedagogicalAlertAcks: 'Pedagogico_Acoes_Alertas',
};

export const OBJECT_COLLECTIONS = new Set<string>(['schoolInfo', 'rbacConfig', 'rhSettings']);

const MAX_CELL_LEN = 32000;
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const INDEX_SHEET_NAME = '00_Indice_Abas';

const REVERSE_TAB_TO_KEY: Record<string, string> = Object.entries(GOOGLE_SHEETS_TAB_MAP).reduce(
  (acc, [key, tab]) => {
    acc[tab.toLowerCase()] = key;
    acc[key.toLowerCase()] = key;
    return acc;
  },
  {} as Record<string, string>
);

function sanitizeExcelCell(val: unknown): string | number | boolean {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return Number.isFinite(val) ? val : '';
  if (typeof val === 'boolean') return val;

  let str = typeof val === 'string' ? val : JSON.stringify(val);
  if (
    str.length > 2500 &&
    (str.startsWith('data:image/') || str.startsWith('data:application/pdf'))
  ) {
    return `[MIDIA_EMBUTIDA_NO_JSON_DO_DRIVE:${str.length}_chars]`;
  }
  if (str.length > MAX_CELL_LEN) {
    str = `${str.slice(0, MAX_CELL_LEN - 48)}... [TRUNCADO:${str.length}]`;
  }
  if (FORMULA_PREFIX_RE.test(str)) {
    return `'${str}`;
  }
  return str;
}

function parseExcelCellValue(val: unknown): any {
  if (val === null || val === undefined) return undefined;
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  if (typeof val !== 'string') return val;

  let trimmed = val;
  if (/^'[=+\-@\t\r]/.test(trimmed)) {
    trimmed = trimmed.slice(1);
  }
  if (!trimmed) return '';
  if (trimmed.startsWith('[MIDIA_EMBUTIDA_NO_JSON_DO_DRIVE:')) {
    return '';
  }
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;

  const t = trimmed.trim();
  if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
    try {
      return JSON.parse(t);
    } catch {
      return trimmed;
    }
  }
  return trimmed;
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

export function buildWorkbookFromSnapshot(
  snapshot: Record<string, any>,
  options?: { headersOnly?: boolean }
): {
  workbook: XLSX.WorkBook;
  tabsExported: number;
  rowsExported: number;
} {
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>([INDEX_SHEET_NAME]);
  const indexRows: Array<Record<string, string | number>> = [];
  const pendingSheets: Array<{ name: string; ws: XLSX.WorkSheet }> = [];

  let totalRows = 0;

  // Export mapped keys in canonical order first, then any extra keys
  const allKeys = new Set<string>([
    ...Object.keys(GOOGLE_SHEETS_TAB_MAP),
    ...Object.keys(snapshot || {}),
  ]);

  for (const key of allKeys) {
    if (key === '_meta' || key === 'currentUser') continue;
    const hasKeyInSnapshot = snapshot && Object.prototype.hasOwnProperty.call(snapshot, key);
    if (!hasKeyInSnapshot && !GOOGLE_SHEETS_TAB_MAP[key]) continue;

    const rawVal = snapshot ? snapshot[key] : undefined;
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
  XLSX.utils.book_append_sheet(wb, indexWs, INDEX_SHEET_NAME);

  for (const s of pendingSheets) {
    XLSX.utils.book_append_sheet(wb, s.ws, s.name);
  }

  return {
    workbook: wb,
    tabsExported: pendingSheets.length,
    rowsExported: totalRows,
  };
}

export function buildExcelBufferFromSnapshot(
  snapshot: Record<string, any>,
  options?: { headersOnly?: boolean }
): {
  buffer: Uint8Array;
  tabsExported: number;
  rowsExported: number;
} {
  const { workbook, tabsExported, rowsExported } = buildWorkbookFromSnapshot(snapshot, options);
  const arrayOut = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const buffer = arrayOut instanceof Uint8Array ? arrayOut : new Uint8Array(arrayOut);
  return { buffer, tabsExported, rowsExported };
}

export function parseSnapshotFromExcelBuffer(data: ArrayBuffer | Uint8Array): {
  snapshot: Record<string, any>;
  tabsImported: number;
  rowsImported: number;
} {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const wb = XLSX.read(bytes, { type: 'array' });

  const tabToSystemKey = new Map<string, string>();
  const indexWs = wb.Sheets[INDEX_SHEET_NAME];
  if (indexWs) {
    const indexRows = XLSX.utils.sheet_to_json<Record<string, any>>(indexWs, { defval: '' });
    for (const row of indexRows) {
      const tab = String(row.Aba_Google_Sheets || '').trim();
      const key = String(row.Chave_Sistema || '').trim();
      if (tab && key) {
        tabToSystemKey.set(tab, key);
        tabToSystemKey.set(tab.toLowerCase(), key);
      }
    }
  }

  const snapshot: Record<string, any> = {};
  let tabsImported = 0;
  let rowsImported = 0;

  for (const sheetName of wb.SheetNames) {
    if (sheetName === INDEX_SHEET_NAME) continue;
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;

    const systemKey =
      tabToSystemKey.get(sheetName) ||
      tabToSystemKey.get(sheetName.toLowerCase()) ||
      REVERSE_TAB_TO_KEY[sheetName.toLowerCase()] ||
      sheetName;

    const aoa = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' });
    if (!Array.isArray(aoa) || aoa.length === 0) {
      snapshot[systemKey] = OBJECT_COLLECTIONS.has(systemKey) ? {} : [];
      tabsImported++;
      continue;
    }

    const headers = (aoa[0] || []).map((h) => String(h ?? '').trim());
    if (headers.length === 0 || (headers.length === 1 && headers[0] === 'Sem registros')) {
      snapshot[systemKey] = OBJECT_COLLECTIONS.has(systemKey) ? {} : [];
      tabsImported++;
      continue;
    }

    const records: Record<string, any>[] = [];
    for (let r = 1; r < aoa.length; r++) {
      const row = aoa[r] || [];
      const rec: Record<string, any> = {};
      let hasAnyValue = false;
      for (let c = 0; c < headers.length; c++) {
        const colName = headers[c];
        if (!colName) continue;
        const parsedVal = parseExcelCellValue(row[c]);
        if (parsedVal !== undefined && parsedVal !== '') {
          hasAnyValue = true;
        }
        if (parsedVal !== undefined) {
          rec[colName] = parsedVal;
        }
      }
      if (hasAnyValue) {
        records.push(rec);
      }
    }

    if (OBJECT_COLLECTIONS.has(systemKey)) {
      snapshot[systemKey] = records[0] || {};
    } else {
      snapshot[systemKey] = records;
    }
    tabsImported++;
    rowsImported += records.length;
  }

  return {
    snapshot,
    tabsImported,
    rowsImported,
  };
}

export function exportSnapshotToExcel(
  snapshot: Record<string, any>,
  options?: { headersOnly?: boolean; fileName?: string }
): { tabsExported: number; rowsExported: number } {
  const { workbook, tabsExported, rowsExported } = buildWorkbookFromSnapshot(snapshot, options);
  const stamp = new Date().toISOString().split('T')[0];
  const fileName =
    options?.fileName ||
    (options?.headersOnly
      ? `modelo_cabecalhos_sheets_${stamp}.xlsx`
      : `modelo_dados_demo_sheets_${stamp}.xlsx`);

  XLSX.writeFile(workbook, fileName);
  return { tabsExported, rowsExported };
}
