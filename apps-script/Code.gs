// =========================================================================
// MOTOR DE BANCO DE DADOS GOOGLE v2.5-CLOUD: GUIE - SISTEMA ESCOLAR
// Arquitetura Apps Script + Google Drive + Google Sheets (Multi-Dispositivo)
// =========================================================================
// Estrutura de Pastas Separadas no Google Drive:
//   SistemaEscolar_DB/
//     ├── AppDatabase_Data/   -> Somente JSONs internos (database_root.json, auth_credentials.json, guie_sign_store.json)
//     ├── Planilhas/          -> Planilha Mestre do Google Sheets (GUIE_ESCOLAR_DATABASE_SHEETS)
//     ├── Checkpoints/        -> Checkpoints manuais (checkpoint_YYYY-MM-DD_HH-mm-ss.json)
//     ├── Backups/            -> Backups automaticos noturnos (JSON + Copia da Planilha) e pre-restauracao
//     └── Arquivos/
//         ├── Imagens/        -> Fotos da equipe, alunos e logo da escola
//         ├── Documentos/     -> Declarações, atestados e históricos (privado)
//         ├── Contratos/      -> Contratos assinados e minutas PDF (privado)
//         ├── Boletos/        -> Carnês e boletos emitidos (privado)
//         ├── Apostilas/      -> Materiais de estudo para download direto do aluno
//         ├── Exercicios/     -> Tarefas e listas postadas pelo professor
//         └── Correcoes/      -> Entregas dos alunos e correções (privado)
// =========================================================================

var ROOT_FOLDER_NAME = "SistemaEscolar_DB";
var DATA_FOLDER_NAME = "AppDatabase_Data";
var PLANILHAS_FOLDER_NAME = "Planilhas";
var CHECKPOINTS_FOLDER_NAME = "Checkpoints";
var BACKUP_FOLDER_NAME = "Backups";
var ARQUIVOS_FOLDER_NAME = "Arquivos";
var CATEGORY_FOLDER_NAMES = {
  imagens: "Imagens",
  documentos: "Documentos",
  contratos: "Contratos",
  boletos: "Boletos",
  apostilas: "Apostilas",
  exercicios: "Exercicios",
  correcoes: "Correcoes"
};

var SPREADSHEET_BASE_NAME = "GUIE_ESCOLAR_DATABASE_SHEETS";
var ROOT_FILE_NAME = "database_root.json";
var AUTH_CREDENTIALS_FILE = "auth_credentials.json";
var GUIE_SIGN_CLOUD_FILE = "guie_sign_store.json";
var STORAGE_PREFIX = "sistema_escolar_v2_";
var MAX_SHEET_CELL_CHARS = 45000;

// CacheService chunking (80 KB por bloco para contornar limite de 100 KB/chave)
var CACHE_KEY_PREFIX = "SE_DB_ROOT_V23";
var CACHE_CHUNK_SIZE = 80000;
var CACHE_TTL_SECONDS = 21600; // 6 horas

var PROP_ROOT_FOLDER_ID = "SE_ROOT_FOLDER_ID";
var PROP_DATA_FOLDER_ID = "SE_DATA_FOLDER_ID";
var PROP_PLANILHAS_FOLDER_ID = "SE_PLANILHAS_FOLDER_ID";
var PROP_CHECKPOINTS_FOLDER_ID = "SE_CHECKPOINTS_FOLDER_ID";
var PROP_BACKUP_FOLDER_ID = "SE_BACKUP_FOLDER_ID";
var PROP_ARQUIVOS_FOLDER_ID = "SE_ARQUIVOS_FOLDER_ID";
var PROP_IMAGENS_FOLDER_ID = "SE_IMAGENS_FOLDER_ID";
var PROP_DOCUMENTOS_FOLDER_ID = "SE_DOCUMENTOS_FOLDER_ID";
var PROP_CONTRATOS_FOLDER_ID = "SE_CONTRATOS_FOLDER_ID";
var PROP_BOLETOS_FOLDER_ID = "SE_BOLETOS_FOLDER_ID";
var PROP_APOSTILAS_FOLDER_ID = "SE_APOSTILAS_FOLDER_ID";
var PROP_EXERCICIOS_FOLDER_ID = "SE_EXERCICIOS_FOLDER_ID";
var PROP_CORRECOES_FOLDER_ID = "SE_CORRECOES_FOLDER_ID";
var PROP_SPREADSHEET_ID = "SE_SPREADSHEET_ID";
var PROP_ROOT_JSON_ID = "SE_ROOT_JSON_ID";

var SHEET_NAME_MAP = {
  schoolInfo: "Config_Escola",
  students: "Alunos",
  leads: "Leads_CRM",
  classes: "Turmas",
  courses: "Cursos",
  coursePackages: "Pacotes_Cursos",
  teachers: "Professores",
  rooms: "Salas",
  preEnrollments: "Pre_Matriculas",
  billets: "Boletos",
  transactions: "Lancamentos_Caixa",
  contracts: "Contratos",
  contractDocs: "Contratos_Docs",
  contractTemplates: "Modelos_Contrato",
  contractTemplateVersions: "Versoes_Contrato",
  schoolRepresentatives: "Representantes",
  defaultWitnesses: "Testemunhas",
  guieSignAudits: "Auditorias_GuieSign",
  attendance: "Frequencia",
  grades: "Notas",
  lessonLogs: "Diario_Aulas",
  teacherDiaryClosings: "Fechamentos_Diario",
  studyMaterials: "Materiais_Estudo",
  announcements: "Comunicados",
  notifications: "Notificacoes",
  documentRequests: "Solicitacoes_Docs",
  notificationLogs: "Logs_Disparos",
  campaigns: "Campanhas_MKT",
  occurrences: "Ocorrencias_Ped",
  subjects: "Disciplinas",
  assignments: "Exercicios",
  submissions: "Entregas_Alunos",
  financialAccounts: "Contas_Bancarias",
  planoContas: "Plano_Contas",
  metasFinanceiras: "Metas_Financeiras",
  events: "Agenda_Eventos",
  colaboradores: "Time_Colaboradores",
  cargosRH: "Time_Cargos",
  pontos: "Time_Pontos",
  pontoAdjustments: "Ajustes_Ponto",
  ocorrenciasRH: "Time_Ocorrencias",
  rhDocuments: "Documentos_RH",
  workSchedules: "Jornada_Escalas",
  authorizedDevices: "Jornada_Dispositivos",
  deviceChangeRequests: "Jornada_Trocas_Disp",
  teacherSubstitutions: "Jornada_Substituicoes",
  pedagogicalExecutions: "Jornada_Aulas_QR",
  pontoOccurrences: "Jornada_Ocorrencias",
  pontoAuditLogs: "Jornada_Auditoria",
  monthlyPontoClosings: "Jornada_Fechamentos",
  userAccounts: "Usuarios_Acesso",
  inviteLinks: "Links_Cadastro",
  rbacConfig: "Permissoes_RBAC"
};

var SAFE_PROXY_CHUNK_CHARS = 1800000;
var DIRECT_GET_MAX_CHARS = 2200000;

var OBJECT_COLLECTIONS = {
  schoolInfo: true,
  rbacConfig: true
};

// =========================================================================
// 1. DO GET (PING, LEITURA RÁPIDA COM CACHE, CHECKPOINTS E ARQUIVOS)
// =========================================================================
function doGet(e) {
  try {
    var params = e && e.parameter ? e.parameter : {};
    var action = String(params.action || "get");

    var auth = validateSecurityToken(params, null);
    if (!auth.valid) {
      return jsonResponse({
        status: "unauthorized",
        statusCode: 401,
        message: auth.error
      });
    }

    var folders = getSchoolFolders();
    var dataFolder = folders.data;

    // A) PING / TESTE DE CONEXÃO
    if (action === "ping" || action === "test") {
      var ss = getOrCreateSpreadsheet(folders);
      migrateLegacyCheckpointsToFolder(folders);
      setupDailyBackupTrigger();
      var rootFile = findRootJsonFile(dataFolder);
      var scriptSecret = PropertiesService.getScriptProperties().getProperty("API_SECRET") || "";
      var exportUrl = "https://docs.google.com/spreadsheets/d/" + ss.getId() + "/export?format=xlsx";

      return jsonResponse({
        status: "success",
        success: true,
        statusCode: 200,
        hasDatabase: Boolean(rootFile) || hasPopulatedSheetsData(ss),
        securedWithToken: Boolean(scriptSecret),
        rootFolder: ROOT_FOLDER_NAME,
        folder: ROOT_FOLDER_NAME + "/" + DATA_FOLDER_NAME,
        folders: buildFoldersUrlMap(folders),
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        spreadsheetId: ss.getId(),
        exportXlsxUrl: exportUrl,
        cacheEnabled: true,
        lockEnabled: true,
        supportsFullReset: true,
        supportsChunkedTransfer: true,
        supportsAntiWipeGuard: true,
        supportsSheetsReconstruct: true,
        version: "2.5-Cloud",
        timestamp: new Date().getTime(),
        message: "Conexao ativa! Motor GUIE v2.5-Cloud pronto (" + ss.getName() + ")."
      });
    }

    // A2) FORCAR RECONSTRUCAO DIRETA DA PLANILHA GOOGLE SHEETS
    if (action === "reconstruct_from_sheets") {
      var ssRec = getOrCreateSpreadsheet(folders, true);
      var reconstructedResult = forceReconstructFromSpreadsheet(dataFolder, ssRec);
      var exportUrlRec = "https://docs.google.com/spreadsheets/d/" + ssRec.getId() + "/export?format=xlsx";
      var serializedRec = reconstructedResult.jsonString;

      if (serializedRec.length > DIRECT_GET_MAX_CHARS) {
        var reqRecChunkSize = Number(params.chunkSize || SAFE_PROXY_CHUNK_CHARS);
        if (!reqRecChunkSize || reqRecChunkSize < 200000 || reqRecChunkSize > DIRECT_GET_MAX_CHARS) {
          reqRecChunkSize = SAFE_PROXY_CHUNK_CHARS;
        }
        var totalRecChunks = Math.ceil(serializedRec.length / reqRecChunkSize) || 1;
        return jsonResponse({
          status: "chunked",
          source: reconstructedResult.source,
          hasDatabase: reconstructedResult.hasDatabase,
          rev: reconstructedResult.rev,
          totalLength: serializedRec.length,
          chunkSize: reqRecChunkSize,
          chunkIndex: 0,
          totalChunks: totalRecChunks,
          chunk: serializedRec.substring(0, reqRecChunkSize),
          spreadsheetName: ssRec.getName(),
          spreadsheetUrl: ssRec.getUrl(),
          spreadsheetId: ssRec.getId(),
          exportXlsxUrl: exportUrlRec,
          folders: buildFoldersUrlMap(folders),
          message: reconstructedResult.message
        });
      }

      return jsonResponse({
        status: "success",
        source: reconstructedResult.source,
        hasDatabase: reconstructedResult.hasDatabase,
        rev: reconstructedResult.rev,
        spreadsheetName: ssRec.getName(),
        spreadsheetUrl: ssRec.getUrl(),
        spreadsheetId: ssRec.getId(),
        exportXlsxUrl: exportUrlRec,
        folders: buildFoldersUrlMap(folders),
        data: reconstructedResult.parsed,
        message: reconstructedResult.message
      });
    }

    // B) LISTAR ARQUIVOS, PLANILHAS, CHECKPOINTS, BACKUPS E PASTAS CATEGORIZADAS NO DRIVE
    if (action === "list_files") {
      var list = [];
      var requestedCategory = String(params.folder || params.category || "").toLowerCase();

      if (requestedCategory === "database") {
        collectFolderFiles(dataFolder, "AppDatabase_Data", "database", list);
      } else if (requestedCategory === "planilhas") {
        collectFolderFiles(folders.planilhas, "Planilhas", "planilhas", list);
      } else if (requestedCategory === "checkpoints") {
        collectFolderFiles(folders.checkpoints, "Checkpoints", "checkpoints", list);
      } else if (requestedCategory === "backups" || requestedCategory === "backup") {
        collectFolderFiles(folders.backup, "Backups", "backups", list);
      } else if (requestedCategory && folders[requestedCategory]) {
        collectFolderFiles(folders[requestedCategory], CATEGORY_FOLDER_NAMES[requestedCategory] || requestedCategory, requestedCategory, list);
      } else {
        collectFolderFiles(dataFolder, "AppDatabase_Data", "database", list);
        collectFolderFiles(folders.planilhas, "Planilhas", "planilhas", list);
        collectFolderFiles(folders.checkpoints, "Checkpoints", "checkpoints", list);
        collectFolderFiles(folders.backup, "Backups", "backups", list);
        collectFolderFiles(folders.imagens, "Imagens", "imagens", list);
        collectFolderFiles(folders.documentos, "Documentos", "documentos", list);
        collectFolderFiles(folders.contratos, "Contratos", "contratos", list);
        collectFolderFiles(folders.boletos, "Boletos", "boletos", list);
        collectFolderFiles(folders.apostilas, "Apostilas", "apostilas", list);
        collectFolderFiles(folders.exercicios, "Exercicios", "exercicios", list);
        collectFolderFiles(folders.correcoes, "Correcoes", "correcoes", list);
      }

      list.sort(function(a, b) {
        if (a.isRoot && !b.isRoot) return -1;
        if (!a.isRoot && b.isRoot) return 1;
        return b.lastUpdated - a.lastUpdated;
      });

      return jsonResponse({
        status: "success",
        files: list,
        folders: buildFoldersUrlMap(folders)
      });
    }

    // C) BAIXAR CONTEÚDO DE UM CHECKPOINT / ARQUIVO ESPECÍFICO
    if (action === "get_file") {
      var targetFileName = String(params.fileName || ROOT_FILE_NAME);
      if (targetFileName === AUTH_CREDENTIALS_FILE || targetFileName === GUIE_SIGN_CLOUD_FILE) {
        return jsonResponse({ status: "unauthorized", statusCode: 403, message: "Arquivo restrito ao servidor." });
      }
      var targetFile =
        findJsonFileByName(folders.checkpoints, targetFileName) ||
        findJsonFileByName(folders.backup, targetFileName) ||
        findJsonFileByName(dataFolder, targetFileName);
      if (!targetFile) {
        return jsonResponse({
          status: "error",
          message: "Arquivo nao encontrado no Google Drive: " + targetFileName
        });
      }
      var content = targetFile.getBlob().getDataAsString("UTF-8");
      var parsedFile = JSON.parse(content || "{}");
      return jsonResponse({
        status: "success",
        fileName: targetFileName,
        data: parsedFile
      });
    }

    // C2) LEITURA RESTRITA DE CREDENCIAIS (USO EXCLUSIVO DO SERVIDOR /api/auth)
    if (action === "get_credentials") {
      var credFile = findJsonFileByName(dataFolder, AUTH_CREDENTIALS_FILE);
      if (!credFile) {
        return jsonResponse({ status: "success", credentials: {} });
      }
      var credRaw = credFile.getBlob().getDataAsString("UTF-8");
      var parsedCreds = JSON.parse(credRaw || "{}");
      return jsonResponse({ status: "success", credentials: parsedCreds });
    }

    // C3) LEITURA RESTRITA DO ARMAZENAMENTO DE SESSÕES & VERIFICAÇÕES GUIE SIGN
    if (action === "get_guie_sign") {
      var gsFile = findJsonFileByName(dataFolder, GUIE_SIGN_CLOUD_FILE);
      if (!gsFile) {
        return jsonResponse({ status: "success", store: { sessions: {}, verifications: {}, audits: [] } });
      }
      var gsRaw = gsFile.getBlob().getDataAsString("UTF-8");
      var parsedGs = JSON.parse(gsRaw || "{}");
      return jsonResponse({
        status: "success",
        store: {
          sessions: parsedGs.sessions || {},
          verifications: parsedGs.verifications || {},
          audits: Array.isArray(parsedGs.audits) ? parsedGs.audits : []
        }
      });
    }

    // D) LEITURA COMPLETA DO BANCO (GET / GET_DATABASE / GET_CHUNK DIRETO DO DRIVE)
    if (action === "get" || action === "GET_DATABASE" || action === "get_chunk") {
      var bypassCache = action === "get_chunk" || params.nocache === "1" || params.nocache === "true";
      var ssGet = getOrCreateSpreadsheet(folders);
      var exportUrlGet = "https://docs.google.com/spreadsheets/d/" + ssGet.getId() + "/export?format=xlsx";
      var reqChunkSize = Number(params.chunkSize || SAFE_PROXY_CHUNK_CHARS);
      if (!reqChunkSize || reqChunkSize < 200000 || reqChunkSize > DIRECT_GET_MAX_CHARS) {
        reqChunkSize = SAFE_PROXY_CHUNK_CHARS;
      }

      if (!bypassCache && action !== "get_chunk") {
        var cachedRaw = readChunkedCache();
        if (cachedRaw && cachedRaw.length <= DIRECT_GET_MAX_CHARS) {
          var cachedData = JSON.parse(cachedRaw);
          if (hasMeaningfulBusinessDataGS(cachedData)) {
            var cachedRev = Number((cachedData && cachedData._meta && cachedData._meta.rev) || 0);
            return jsonResponse({
              status: "success",
              source: "cache-fast",
              hasDatabase: true,
              rev: cachedRev,
              spreadsheetName: ssGet.getName(),
              spreadsheetUrl: ssGet.getUrl(),
              spreadsheetId: ssGet.getId(),
              exportXlsxUrl: exportUrlGet,
              folders: buildFoldersUrlMap(folders),
              data: cachedData
            });
          }
        }
      }

      var loadedState = loadRootJsonOrReconstruct(dataFolder, ssGet);
      var serializedFull = loadedState.jsonString;

      if (action === "get_chunk" || (loadedState.hasDatabase && serializedFull.length > DIRECT_GET_MAX_CHARS)) {
        var totalChunks = Math.ceil(serializedFull.length / reqChunkSize) || 1;
        var chunkIdx = Number(params.chunkIndex || 0);
        if (!isFinite(chunkIdx) || chunkIdx < 0) chunkIdx = 0;
        if (chunkIdx >= totalChunks) {
          return jsonResponse({
            status: "error",
            message: "Indice de bloco invalido (" + chunkIdx + "/" + totalChunks + ")."
          });
        }
        return jsonResponse({
          status: "chunked",
          source: loadedState.source,
          hasDatabase: loadedState.hasDatabase,
          rev: loadedState.rev,
          totalLength: serializedFull.length,
          chunkSize: reqChunkSize,
          chunkIndex: chunkIdx,
          totalChunks: totalChunks,
          chunk: serializedFull.substring(chunkIdx * reqChunkSize, (chunkIdx + 1) * reqChunkSize),
          spreadsheetName: ssGet.getName(),
          spreadsheetUrl: ssGet.getUrl(),
          spreadsheetId: ssGet.getId(),
          exportXlsxUrl: exportUrlGet,
          folders: buildFoldersUrlMap(folders)
        });
      }

      if (loadedState.hasDatabase && serializedFull.length <= 2000000) {
        writeChunkedCache(serializedFull);
      }

      return jsonResponse({
        status: "success",
        source: loadedState.source,
        hasDatabase: loadedState.hasDatabase,
        rev: loadedState.rev,
        spreadsheetName: ssGet.getName(),
        spreadsheetUrl: ssGet.getUrl(),
        spreadsheetId: ssGet.getId(),
        exportXlsxUrl: exportUrlGet,
        folders: buildFoldersUrlMap(folders),
        data: loadedState.parsed
      });
    }

    return jsonResponse({
      status: "error",
      message: "Acao GET desconhecida: " + action
    });
  } catch (err) {
    return jsonResponse({
      status: "error",
      message: "Erro interno no doGet: " + err.toString()
    });
  }
}

// =========================================================================
// 2. DO POST (SALVAR BANCO, CHECKPOINTS, RESTAURAR ROOT, SECRET E UPLOAD)
// =========================================================================
function doPost(e) {
  var lock = LockService.getScriptLock();
  var hasLock = false;

  try {
    var rawBody = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    var payload = JSON.parse(rawBody);
    var action = String(payload.action || "save");
    var params = e && e.parameter ? e.parameter : {};

    // SET_API_SECRET possui validação própria (permite configurar quando vazio ou validar token atual)
    if (action === "SET_API_SECRET") {
      hasLock = lock.tryLock(30000);
      var props = PropertiesService.getScriptProperties();
      var currentSecret = props.getProperty("API_SECRET") || "";
      var providedCurrent = String(payload.token || payload.apiToken || payload.currentSecret || params.token || "");
      var nextSecret = String(payload.newSecret !== undefined ? payload.newSecret : (payload.secret !== undefined ? payload.secret : ""));

      if (currentSecret && providedCurrent !== currentSecret) {
        return jsonResponse({
          status: "unauthorized",
          statusCode: 401,
          message: "API_SECRET atual incorreto. Informe o token atual para alterar ou remover a protecao."
        });
      }

      if (nextSecret.trim()) {
        props.setProperty("API_SECRET", nextSecret.trim());
        return jsonResponse({
          status: "success",
          securedWithToken: true,
          message: "API_SECRET aplicado e salvo no Google Apps Script com sucesso!"
        });
      } else {
        props.deleteProperty("API_SECRET");
        return jsonResponse({
          status: "success",
          securedWithToken: false,
          message: "API_SECRET removido do Google Apps Script."
        });
      }
    }

    // Validação padrão de segurança
    var auth = validateSecurityToken(params, payload);
    if (!auth.valid) {
      return jsonResponse({
        status: "unauthorized",
        statusCode: 401,
        message: auth.error
      });
    }

    hasLock = lock.tryLock(30000);
    if (!hasLock) {
      return jsonResponse({
        status: "error",
        message: "Servidor ocupado processando outra escrita simultanea. Tente novamente em instantes."
      });
    }

    var folders = getSchoolFolders();
    var dataFolder = folders.data;
    var ss = getOrCreateSpreadsheet(folders);
    var exportUrl = "https://docs.google.com/spreadsheets/d/" + ss.getId() + "/export?format=xlsx";

    // A) SAVE COMPLETO (NO-SQL JSON + CONTROLE DE REVISÃO + PROTEÇÃO ANTI-WIPE + ESPELHAMENTO SEGURO NO SHEETS)
    if (action === "save") {
      return persistFullDatabaseSnapshot(folders, dataFolder, ss, exportUrl, payload.data || payload, {
        mergeOnly: payload.mergeOnly === true,
        allowEmptyOverwrite: payload.allowEmptyOverwrite === true
      });
    }

    // A1) FORCAR RECONSTRUCAO DA PLANILHA SHEETS PARA O DRIVE ROOT JSON
    if (action === "reconstruct_from_sheets") {
      var ssPostRec = getOrCreateSpreadsheet(folders, true);
      var postRecRes = forceReconstructFromSpreadsheet(dataFolder, ssPostRec);
      var postExportRec = "https://docs.google.com/spreadsheets/d/" + ssPostRec.getId() + "/export?format=xlsx";
      return jsonResponse({
        status: "success",
        source: postRecRes.source,
        hasDatabase: postRecRes.hasDatabase,
        rev: postRecRes.rev,
        spreadsheetName: ssPostRec.getName(),
        spreadsheetUrl: ssPostRec.getUrl(),
        spreadsheetId: ssPostRec.getId(),
        exportXlsxUrl: postExportRec,
        folders: buildFoldersUrlMap(folders),
        data: postRecRes.parsed,
        message: postRecRes.message
      });
    }

    // A2) SAVE EM BLOCOS (PARA BANCOS ACIMA DE 2 MB PASSANDO PELO PROXY DA VERCEL)
    if (action === "save_chunk") {
      var uploadId = sanitizeFilePart(String(payload.uploadId || "up"));
      var chunkIdx = Number(payload.chunkIndex || 0);
      var totalChunks = Number(payload.totalChunks || 1);
      var chunkData = String(payload.chunk || "");

      if (!uploadId || totalChunks < 1 || chunkIdx < 0 || chunkIdx >= totalChunks) {
        return jsonResponse({
          status: "error",
          message: "Parametros de bloco invalidos para save_chunk."
        });
      }

      if (chunkIdx === 0) {
        cleanupStaleChunkFiles(dataFolder);
      }

      var partFileName = "_chunk_" + uploadId + "_" + chunkIdx + ".part";
      var existingPart = findJsonFileByName(dataFolder, partFileName);
      if (existingPart) {
        existingPart.setContent(chunkData);
      } else {
        dataFolder.createFile(partFileName, chunkData, MimeType.PLAIN_TEXT);
      }

      if (chunkIdx < totalChunks - 1) {
        return jsonResponse({
          status: "chunk_received",
          success: true,
          uploadId: uploadId,
          chunkIndex: chunkIdx,
          totalChunks: totalChunks
        });
      }

      var partsBuffer = [];
      for (var pIdx = 0; pIdx < totalChunks; pIdx++) {
        var pName = "_chunk_" + uploadId + "_" + pIdx + ".part";
        var pFile = findJsonFileByName(dataFolder, pName);
        if (!pFile) {
          return jsonResponse({
            status: "error",
            message: "Bloco ausente durante montagem do banco (" + pName + ")."
          });
        }
        partsBuffer.push(pFile.getBlob().getDataAsString("UTF-8"));
      }

      for (var dIdx = 0; dIdx < totalChunks; dIdx++) {
        var dFile = findJsonFileByName(dataFolder, "_chunk_" + uploadId + "_" + dIdx + ".part");
        if (dFile) {
          try { dFile.setTrashed(true); } catch (eTrashPart) {}
        }
      }

      var parsedChunked = JSON.parse(partsBuffer.join("") || "{}");
      return persistFullDatabaseSnapshot(folders, dataFolder, ss, exportUrl, parsedChunked, {
        mergeOnly: payload.mergeOnly === true,
        allowEmptyOverwrite: payload.allowEmptyOverwrite === true
      });
    }

    // B) CRIAR CHECKPOINT IMUTÁVEL NA PASTA SEPARADA Checkpoints/
    if (action === "create_checkpoint") {
      var chkData = payload.data ? normalizeDatabasePayload(payload.data) : null;
      if (!chkData) {
        var existingRoot = findRootJsonFile(dataFolder);
        chkData = existingRoot
          ? normalizeDatabasePayload(JSON.parse(existingRoot.getBlob().getDataAsString("UTF-8") || "{}"))
          : {};
      }

      var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "America/Sao_Paulo", "yyyy-MM-dd_HH-mm-ss");
      var customLabel = payload.label ? "_" + sanitizeFilePart(String(payload.label)) : "";
      var chkName = "checkpoint_" + stamp + customLabel + ".json";
      var chkContent = JSON.stringify(chkData, null, 2);

      var createdFile = folders.checkpoints.createFile(chkName, chkContent, MimeType.PLAIN_TEXT);

      return jsonResponse({
        status: "success",
        fileId: createdFile.getId(),
        fileName: chkName,
        folder: CHECKPOINTS_FOLDER_NAME,
        url: createdFile.getUrl(),
        message: "Checkpoint criado em " + CHECKPOINTS_FOLDER_NAME + "/: " + chkName
      });
    }

    // C) PROMOVER CHECKPOINT A BANCO MESTRE (SET_AS_ROOT)
    if (action === "set_as_root") {
      var restoreName = String(payload.fileName || "");
      if (!restoreName) {
        return jsonResponse({ status: "error", message: "Nome do checkpoint ausente." });
      }
      var srcFile =
        findJsonFileByName(folders.checkpoints, restoreName) ||
        findJsonFileByName(folders.backup, restoreName) ||
        findJsonFileByName(dataFolder, restoreName);
      if (!srcFile) {
        return jsonResponse({ status: "error", message: "Checkpoint nao encontrado: " + restoreName });
      }

      var restoredData = normalizeDatabasePayload(JSON.parse(srcFile.getBlob().getDataAsString("UTF-8") || "{}"));
      var restoredProps = PropertiesService.getScriptProperties();
      var nextRestoredRev = Number(restoredProps.getProperty("SE_DB_REV") || "0") + 1;
      restoredData._meta = {
        rev: nextRestoredRev,
        updatedAt: new Date().toISOString(),
        engine: "GUIE-v2.3-Cloud"
      };
      var restoredStr = JSON.stringify(restoredData);

      // Salva backup de segurança antes de sobrescrever root
      var currentRoot = findRootJsonFile(dataFolder);
      if (currentRoot) {
        var preStamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "America/Sao_Paulo", "yyyy-MM-dd_HH-mm-ss");
        folders.backup.createFile("pre_restore_" + preStamp + ".json", currentRoot.getBlob().getDataAsString("UTF-8"), MimeType.PLAIN_TEXT);
      }

      upsertRootJsonFile(dataFolder, restoredStr);
      restoredProps.setProperty("SE_DB_REV", String(nextRestoredRev));
      writeChunkedCache(restoredStr);
      mirrorDatabaseToSheets(ss, restoredData);

      return jsonResponse({
        status: "success",
        fileName: restoreName,
        rev: nextRestoredRev,
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        spreadsheetId: ss.getId(),
        exportXlsxUrl: exportUrl,
        folders: buildFoldersUrlMap(folders),
        data: restoredData,
        message: "Checkpoint restaurado como Banco Mestre (database_root.json)!"
      });
    }

    // C2) RESET TOTAL DE FÁBRICA (APAGA TODAS AS ABAS DO SHEETS, ARQUIVOS DO DRIVE, CHECKPOINTS, BACKUPS E CACHE)
    if (action === "reset_all" || action === "wipe_all") {
      var confirmText = String(payload.confirm || "").trim().toUpperCase();
      if (confirmText !== "ZERAR TUDO") {
        return jsonResponse({
          status: "error",
          statusCode: 400,
          message: "Confirmacao invalida. Envie confirm='ZERAR TUDO' para executar o reset completo."
        });
      }

      var wipeFiles = payload.wipeFiles !== false;
      var wipeCheckpoints = payload.wipeCheckpoints !== false;
      var wipeBackups = payload.wipeBackups !== false;
      var wipeUsers = payload.wipeUsers === true;

      var filesTrashed = 0;
      var checkpointsTrashed = 0;
      var backupsTrashed = 0;

      if (wipeFiles) {
        filesTrashed += trashAllFilesInFolder(folders.imagens);
        filesTrashed += trashAllFilesInFolder(folders.documentos);
        filesTrashed += trashAllFilesInFolder(folders.contratos);
        filesTrashed += trashAllFilesInFolder(folders.boletos);
        filesTrashed += trashAllFilesInFolder(folders.apostilas);
        filesTrashed += trashAllFilesInFolder(folders.exercicios);
        filesTrashed += trashAllFilesInFolder(folders.correcoes);
        filesTrashed += trashAllFilesInFolder(folders.arquivos);
      }

      if (wipeCheckpoints) {
        checkpointsTrashed += trashAllFilesInFolder(folders.checkpoints);
        // Remove também checkpoints legados dentro de AppDatabase_Data
        var legacyFiles = dataFolder.getFiles();
        while (legacyFiles.hasNext()) {
          var lf = legacyFiles.next();
          var lname = lf.getName();
          if (lname.indexOf("checkpoint_") === 0 || lname.indexOf("pre_restore_") === 0) {
            try {
              lf.setTrashed(true);
              checkpointsTrashed++;
            } catch (eTrashLegacy) {}
          }
        }
      }

      if (wipeBackups) {
        backupsTrashed += trashAllFilesInFolder(folders.backup);
      }

      // Limpa sessões e verificações GUIE SIGN na nuvem
      var existingGs = findJsonFileByName(dataFolder, GUIE_SIGN_CLOUD_FILE);
      var emptyGsJson = JSON.stringify({ sessions: {}, verifications: {}, audits: [] });
      if (existingGs) {
        existingGs.setContent(emptyGsJson);
      }

      // Opcional: limpa credenciais de usuários para voltar ao login inicial admin/admin
      var credentialsCleared = false;
      if (wipeUsers) {
        var existingCred = findJsonFileByName(dataFolder, AUTH_CREDENTIALS_FILE);
        if (existingCred) {
          existingCred.setContent("{}");
          credentialsCleared = true;
        }
      }

      // Incrementa revisão global para que todos os PCs e celulares adotem o banco zerado
      var resetProps = PropertiesService.getScriptProperties();
      var nextResetRev = Number(resetProps.getProperty("SE_DB_REV") || "0") + 1;
      var resetIso = new Date().toISOString();

      var cleanSnapshot = payload.data && typeof payload.data === "object"
        ? normalizeDatabasePayload(payload.data)
        : {};
      if (wipeUsers) {
        cleanSnapshot.userAccounts = [];
        cleanSnapshot.inviteLinks = [];
      }
      cleanSnapshot._meta = {
        rev: nextResetRev,
        updatedAt: resetIso,
        resetAt: resetIso,
        engine: "GUIE-v2.3-Cloud"
      };

      clearChunkedCache();
      var cleanJsonStr = JSON.stringify(cleanSnapshot);
      upsertRootJsonFile(dataFolder, cleanJsonStr);
      resetProps.setProperty("SE_DB_REV", String(nextResetRev));
      writeChunkedCache(cleanJsonStr);

      var sheetsCleared = clearSpreadsheetAllTabs(ss, cleanSnapshot);

      return jsonResponse({
        status: "success",
        success: true,
        rev: nextResetRev,
        resetAt: resetIso,
        stats: {
          sheetsCleared: sheetsCleared,
          filesTrashed: filesTrashed,
          checkpointsTrashed: checkpointsTrashed,
          backupsTrashed: backupsTrashed,
          guieSignCleared: true,
          credentialsCleared: credentialsCleared
        },
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        spreadsheetId: ss.getId(),
        exportXlsxUrl: exportUrl,
        folders: buildFoldersUrlMap(folders),
        message: "Sistema zerado! " + sheetsCleared + " abas limpas no Sheets, " + filesTrashed + " arquivos, " + checkpointsTrashed + " checkpoints e " + backupsTrashed + " backups enviados para a lixeira do Drive."
      });
    }

    // D) UPLOAD DE ARQUIVOS E ANEXOS PARA O DRIVE (exercicios / correcoes / midia)
    if (action === "uploadFile") {
      return handleFileUpload(folders, payload);
    }

    // D2) SALVAR CREDENCIAIS ISOLADAS (USO EXCLUSIVO DO SERVIDOR /api/auth)
    if (action === "save_credentials") {
      var credsPayload = payload.data && typeof payload.data === "object" ? payload.data : {};
      var credsJson = JSON.stringify(credsPayload);
      var existingCredFile = findJsonFileByName(dataFolder, AUTH_CREDENTIALS_FILE);
      if (existingCredFile) {
        existingCredFile.setContent(credsJson);
      } else {
        dataFolder.createFile(AUTH_CREDENTIALS_FILE, credsJson, MimeType.PLAIN_TEXT);
      }
      return jsonResponse({
        status: "success",
        message: "Credenciais de autenticacao atualizadas com seguranca."
      });
    }

    // D3) SALVAR SESSÕES & VERIFICAÇÕES GUIE SIGN NA NUVEM (USO EXCLUSIVO DO SERVIDOR /api/guie-sign)
    if (action === "save_guie_sign") {
      var gsPayload = payload.data && typeof payload.data === "object" ? payload.data : { sessions: {}, verifications: {}, audits: [] };
      var gsJson = JSON.stringify(gsPayload);
      var existingGsFile = findJsonFileByName(dataFolder, GUIE_SIGN_CLOUD_FILE);
      if (existingGsFile) {
        existingGsFile.setContent(gsJson);
      } else {
        dataFolder.createFile(GUIE_SIGN_CLOUD_FILE, gsJson, MimeType.PLAIN_TEXT);
      }
      return jsonResponse({
        status: "success",
        message: "Estado GUIE SIGN sincronizado no Google Drive."
      });
    }

    // E) COMPATIBILIDADE COM SINCRONIZAÇÃO INCREMENTAL LEGADA
    if (action === "syncLead" && payload.lead) {
      upsertRowInSheet(ss, "Leads_CRM", payload.lead);
      return jsonResponse({ status: "success", success: true, message: "Lead sincronizado." });
    }
    if (action === "syncStudent" && payload.student) {
      upsertRowInSheet(ss, "Alunos", payload.student);
      return jsonResponse({ status: "success", success: true, message: "Aluno sincronizado." });
    }
    if (action === "syncCashFlow" && payload.transaction) {
      upsertRowInSheet(ss, "Lancamentos_Caixa", payload.transaction);
      return jsonResponse({ status: "success", success: true, message: "Transacao sincronizada." });
    }
    if (action === "syncAll") {
      var legacyStats = { leads: 0, students: 0, transactions: 0 };
      if (Array.isArray(payload.leads)) {
        writeCollectionSheet(ss, "Leads_CRM", payload.leads);
        legacyStats.leads = payload.leads.length;
      }
      if (Array.isArray(payload.students)) {
        writeCollectionSheet(ss, "Alunos", payload.students);
        legacyStats.students = payload.students.length;
      }
      if (Array.isArray(payload.transactions)) {
        writeCollectionSheet(ss, "Lancamentos_Caixa", payload.transactions);
        legacyStats.transactions = payload.transactions.length;
      }
      return jsonResponse({ status: "success", success: true, synced: legacyStats });
    }

    return jsonResponse({
      status: "error",
      message: "Acao POST desconhecida: " + action
    });
  } catch (err) {
    return jsonResponse({
      status: "error",
      message: "Erro interno no doPost: " + err.toString()
    });
  } finally {
    if (hasLock) {
      try {
        lock.releaseLock();
      } catch (eRelease) {}
    }
  }
}

// =========================================================================
// 3. BACKUP AUTOMÁTICO NOTURNO & UTILITÁRIOS DE PASTAS/PLANILHA
// =========================================================================
function runDailyBackup() {
  var folders = getSchoolFolders();
  var dataFolder = folders.data;
  var backupFolder = folders.backup;
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "America/Sao_Paulo", "yyyy-MM-dd");

  var rootFile = findRootJsonFile(dataFolder);
  if (rootFile) {
    var jsonBackupName = "backup_auto_" + stamp + ".json";
    if (!findJsonFileByName(backupFolder, jsonBackupName)) {
      rootFile.makeCopy(jsonBackupName, backupFolder);
    }
  }

  var ss = getOrCreateSpreadsheet(folders);
  var sheetBackupName = "SHEETS_BACKUP_" + stamp;
  var existingSheetBackups = backupFolder.getFilesByName(sheetBackupName);
  if (!existingSheetBackups.hasNext()) {
    DriveApp.getFileById(ss.getId()).makeCopy(sheetBackupName, backupFolder);
  }
}

function setupDailyBackupTrigger() {
  try {
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === "runDailyBackup") {
        return;
      }
    }
    ScriptApp.newTrigger("runDailyBackup")
      .timeBased()
      .everyDays(1)
      .atHour(3)
      .create();
  } catch (e) {
    // Ignora caso executado sem permissao de trigger no momento
  }
}

function inicializarPlanilha() {
  var folders = getSchoolFolders();
  var ss = getOrCreateSpreadsheet(folders);
  migrateLegacyCheckpointsToFolder(folders);
  setupDailyBackupTrigger();
  Logger.log("Planilha pronta: " + ss.getUrl());
  return ss.getUrl();
}

function testConnection() {
  var folders = getSchoolFolders();
  var ss = getOrCreateSpreadsheet(folders);
  Logger.log("Pasta raiz: " + folders.root.getUrl());
  Logger.log("Planilha: " + ss.getUrl());
  return { root: folders.root.getUrl(), spreadsheet: ss.getUrl() };
}

// =========================================================================
// 4. HELPERS DE SEGURANÇA, CACHE EM BLOCOS, DRIVE E SHEETS EM LOTE
// =========================================================================
function validateSecurityToken(params, payload) {
  var expected = PropertiesService.getScriptProperties().getProperty("API_SECRET") || "";
  if (!expected) {
    return { valid: true };
  }
  var provided = "";
  if (payload && (payload.token || payload.apiToken)) {
    provided = String(payload.token || payload.apiToken);
  } else if (params && (params.token || params.apiToken)) {
    provided = String(params.token || params.apiToken);
  }
  if (provided === expected) {
    return { valid: true };
  }
  return {
    valid: false,
    error: "Acesso negado: API_SECRET invalido ou nao informado."
  };
}

function getSchoolFolders() {
  var root = getOrCreateFolderCached(PROP_ROOT_FOLDER_ID, null, ROOT_FOLDER_NAME);
  var data = getOrCreateFolderCached(PROP_DATA_FOLDER_ID, root, DATA_FOLDER_NAME);
  var planilhas = getOrCreateFolderCached(PROP_PLANILHAS_FOLDER_ID, root, PLANILHAS_FOLDER_NAME);
  var checkpoints = getOrCreateFolderCached(PROP_CHECKPOINTS_FOLDER_ID, root, CHECKPOINTS_FOLDER_NAME);
  var backup = getOrCreateFolderCached(PROP_BACKUP_FOLDER_ID, root, BACKUP_FOLDER_NAME);
  var arquivos = getOrCreateFolderCached(PROP_ARQUIVOS_FOLDER_ID, root, ARQUIVOS_FOLDER_NAME);

  var imagens = getOrCreateFolderCached(PROP_IMAGENS_FOLDER_ID, arquivos, CATEGORY_FOLDER_NAMES.imagens);
  var documentos = getOrCreateFolderCached(PROP_DOCUMENTOS_FOLDER_ID, arquivos, CATEGORY_FOLDER_NAMES.documentos);
  var contratos = getOrCreateFolderCached(PROP_CONTRATOS_FOLDER_ID, arquivos, CATEGORY_FOLDER_NAMES.contratos);
  var boletos = getOrCreateFolderCached(PROP_BOLETOS_FOLDER_ID, arquivos, CATEGORY_FOLDER_NAMES.boletos);
  var apostilas = getOrCreateFolderCached(PROP_APOSTILAS_FOLDER_ID, arquivos, CATEGORY_FOLDER_NAMES.apostilas);
  var exercicios = getOrCreateFolderCached(PROP_EXERCICIOS_FOLDER_ID, arquivos, CATEGORY_FOLDER_NAMES.exercicios);
  var correcoes = getOrCreateFolderCached(PROP_CORRECOES_FOLDER_ID, arquivos, CATEGORY_FOLDER_NAMES.correcoes);

  return {
    root: root,
    data: data,
    planilhas: planilhas,
    checkpoints: checkpoints,
    backup: backup,
    arquivos: arquivos,
    media: arquivos,
    imagens: imagens,
    documentos: documentos,
    contratos: contratos,
    boletos: boletos,
    apostilas: apostilas,
    exercicios: exercicios,
    correcoes: correcoes
  };
}

function buildFoldersUrlMap(folders) {
  return {
    root: ROOT_FOLDER_NAME,
    rootUrl: folders.root.getUrl(),
    dataUrl: folders.data.getUrl(),
    planilhasUrl: folders.planilhas.getUrl(),
    checkpointsUrl: folders.checkpoints.getUrl(),
    backupUrl: folders.backup.getUrl(),
    arquivosUrl: folders.arquivos.getUrl(),
    imagensUrl: folders.imagens.getUrl(),
    documentosUrl: folders.documentos.getUrl(),
    contratosUrl: folders.contratos.getUrl(),
    boletosUrl: folders.boletos.getUrl(),
    apostilasUrl: folders.apostilas.getUrl(),
    exerciciosUrl: folders.exercicios.getUrl(),
    correcoesUrl: folders.correcoes.getUrl(),
    mediaUrl: folders.imagens.getUrl()
  };
}

function moveFileSafelyToFolder(file, destFolder) {
  try {
    if (typeof file.moveTo === "function") {
      file.moveTo(destFolder);
      return;
    }
  } catch (eMove) {}
  try {
    destFolder.addFile(file);
    var parents = file.getParents();
    while (parents.hasNext()) {
      var p = parents.next();
      if (p.getId() !== destFolder.getId()) {
        try { p.removeFile(file); } catch (eRem) {}
      }
    }
  } catch (eLegacy) {}
}

function migrateLegacyCheckpointsToFolder(folders) {
  try {
    var files = folders.data.getFiles();
    while (files.hasNext()) {
      var f = files.next();
      var name = f.getName();
      if (name.indexOf("checkpoint_") === 0 && name.indexOf(".json") > 0) {
        moveFileSafelyToFolder(f, folders.checkpoints);
      }
    }
  } catch (eMig) {}
}

var SEED_AND_AUTH_KEYS = {
  _meta: true,
  currentUser: true,
  cargosRH: true,
  contractTemplates: true,
  contractTemplateVersions: true,
  rbacConfig: true,
  userAccounts: true,
  inviteLinks: true
};

var SEED_AND_AUTH_SHEET_TABS = {
  "Sheet1": true,
  "Página1": true,
  "Pagina1": true,
  "Time_Cargos": true,
  "Modelos_Contrato": true,
  "Versoes_Contrato": true,
  "Permissoes_RBAC": true,
  "Usuarios_Acesso": true,
  "Links_Cadastro": true
};

function hasMeaningfulBusinessDataGS(dbObj) {
  if (!dbObj || typeof dbObj !== "object") return false;
  var keys = Object.keys(dbObj);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (SEED_AND_AUTH_KEYS[k]) continue;
    var val = dbObj[k];
    if (Array.isArray(val) && val.length > 0) {
      return true;
    }
    if (k === "schoolInfo" && val && typeof val === "object") {
      var nm = String(val.name || "").trim();
      var cnpj = String(val.cnpj || "").trim();
      if ((nm && nm !== "Minha Escola" && nm !== "GUIE — Nova Instituição") || cnpj.length > 0) {
        return true;
      }
    }
  }
  return false;
}

function scoreSpreadsheetCandidate(ss) {
  if (!ss) return 0;
  var score = 0;
  try {
    var sheets = ss.getSheets();
    for (var i = 0; i < sheets.length; i++) {
      var sh = sheets[i];
      var tabName = sh.getName();
      if (SEED_AND_AUTH_SHEET_TABS[tabName]) continue;
      var lastRow = sh.getLastRow();
      if (lastRow <= 1) continue;
      var firstCell = "";
      try {
        firstCell = String(sh.getRange(1, 1).getValue() || "").trim();
      } catch (eCell) {}
      if (firstCell === "Sem registros") continue;
      if (tabName === "Config_Escola") {
        // Check if Config_Escola actually has customized schoolInfo
        try {
          var hdrs = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
          var rowVals = sh.getRange(2, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
          var nmIdx = hdrs.indexOf("name");
          var cnpjIdx = hdrs.indexOf("cnpj");
          var nmVal = nmIdx >= 0 ? String(rowVals[nmIdx] || "").trim() : "";
          var cnpjVal = cnpjIdx >= 0 ? String(rowVals[cnpjIdx] || "").trim() : "";
          if ((nmVal && nmVal !== "Minha Escola" && nmVal !== "GUIE — Nova Instituição") || cnpjVal) {
            score += 5;
          }
        } catch (eCfg) {}
      } else {
        score += (lastRow - 1) * 10;
      }
    }
  } catch (eScore) {
    return 0;
  }
  return score;
}

function hasPopulatedSheetsData(ss) {
  return scoreSpreadsheetCandidate(ss) > 0;
}

function scoreRootFolderCandidate(folder) {
  var score = 0;
  try {
    var dataSubs = folder.getFoldersByName(DATA_FOLDER_NAME);
    if (dataSubs.hasNext()) {
      var dSub = dataSubs.next();
      var rootFiles = dSub.getFilesByName(ROOT_FILE_NAME);
      if (rootFiles.hasNext()) {
        var rf = rootFiles.next();
        score += 50 + Math.min(500, Math.floor((rf.getSize() || 0) / 100));
      }
    }
    var planSubs = folder.getFoldersByName(PLANILHAS_FOLDER_NAME);
    if (planSubs.hasNext()) {
      var pSub = planSubs.next();
      var ssFiles = pSub.getFilesByName(SPREADSHEET_BASE_NAME);
      if (ssFiles.hasNext()) {
        var sf = ssFiles.next();
        if (!sf.isTrashed()) {
          try {
            score += scoreSpreadsheetCandidate(SpreadsheetApp.openById(sf.getId())) * 10;
          } catch (eOpen) {
            score += 20;
          }
        }
      }
    }
  } catch (eFold) {}
  return score;
}

function getOrCreateFolderCached(propKey, parentFolder, folderName) {
  var props = PropertiesService.getScriptProperties();
  var cachedId = props.getProperty(propKey);
  if (cachedId) {
    try {
      var existing = DriveApp.getFolderById(cachedId);
      if (existing && !existing.isTrashed()) {
        return existing;
      }
    } catch (e) {}
  }

  var search = parentFolder
    ? parentFolder.getFoldersByName(folderName)
    : DriveApp.getFoldersByName(folderName);

  var folder = null;
  if (!parentFolder && folderName === ROOT_FOLDER_NAME) {
    var bestScore = -1;
    var checked = 0;
    while (search.hasNext() && checked < 10) {
      var candidate = search.next();
      checked++;
      if (candidate.isTrashed()) continue;
      var sc = scoreRootFolderCandidate(candidate);
      if (!folder || sc > bestScore) {
        bestScore = sc;
        folder = candidate;
      }
    }
  } else if (search.hasNext()) {
    while (search.hasNext()) {
      var cand = search.next();
      if (!cand.isTrashed()) {
        folder = cand;
        break;
      }
    }
  }

  if (!folder) {
    folder = parentFolder ? parentFolder.createFolder(folderName) : DriveApp.createFolder(folderName);
  }

  props.setProperty(propKey, folder.getId());
  return folder;
}

function findBestPopulatedSpreadsheetCandidate(folders, currentSs) {
  var bestSs = currentSs || null;
  var bestScore = currentSs ? scoreSpreadsheetCandidate(currentSs) : 0;
  var seenIds = {};
  if (currentSs) {
    seenIds[currentSs.getId()] = true;
  }

  var inspectIterator = function(iter, maxItems) {
    if (!iter) return;
    var count = 0;
    while (iter.hasNext() && count < (maxItems || 10)) {
      var f = iter.next();
      count++;
      try {
        if (!f || f.isTrashed()) continue;
        var fid = f.getId();
        if (seenIds[fid]) continue;
        seenIds[fid] = true;
        var candSs = SpreadsheetApp.openById(fid);
        var sc = scoreSpreadsheetCandidate(candSs);
        if (sc > bestScore) {
          bestScore = sc;
          bestSs = candSs;
        }
      } catch (eCand) {}
    }
  };

  if (folders && folders.planilhas) inspectIterator(folders.planilhas.getFilesByName(SPREADSHEET_BASE_NAME), 8);
  if (folders && folders.root) inspectIterator(folders.root.getFilesByName(SPREADSHEET_BASE_NAME), 8);
  if (folders && folders.data) inspectIterator(folders.data.getFilesByName(SPREADSHEET_BASE_NAME), 8);
  if (bestScore === 0) {
    inspectIterator(DriveApp.getFilesByName(SPREADSHEET_BASE_NAME), 12);
  }

  return { ss: bestSs, score: bestScore };
}

function getOrCreateSpreadsheet(folders, forceBestSearch) {
  var planilhasFolder = folders.planilhas || folders;
  var dataFolder = folders.data || null;
  var props = PropertiesService.getScriptProperties();
  var cachedId = props.getProperty(PROP_SPREADSHEET_ID);
  var primarySs = null;

  if (cachedId) {
    try {
      var fileCheck = DriveApp.getFileById(cachedId);
      if (fileCheck && !fileCheck.isTrashed()) {
        primarySs = SpreadsheetApp.openById(cachedId);
      }
    } catch (e) {}
  }

  if (!primarySs) {
    var filesInPlanilhas = planilhasFolder.getFilesByName(SPREADSHEET_BASE_NAME);
    if (filesInPlanilhas.hasNext()) {
      var existingFile = filesInPlanilhas.next();
      if (!existingFile.isTrashed()) {
        primarySs = SpreadsheetApp.openById(existingFile.getId());
      }
    }
  }

  if (!primarySs && dataFolder) {
    var legacyFiles = dataFolder.getFilesByName(SPREADSHEET_BASE_NAME);
    if (legacyFiles.hasNext()) {
      var legacyFile = legacyFiles.next();
      if (!legacyFile.isTrashed()) {
        moveFileSafelyToFolder(legacyFile, planilhasFolder);
        primarySs = SpreadsheetApp.openById(legacyFile.getId());
      }
    }
  }

  // Se a planilha atual esta vazia ou foi solicitada busca da melhor planilha com dados,
  // procura outra copia GUIE_ESCOLAR_DATABASE_SHEETS populada no Drive antes de aceitar planilha vazia!
  if (!primarySs || forceBestSearch || scoreSpreadsheetCandidate(primarySs) === 0) {
    var bestFound = findBestPopulatedSpreadsheetCandidate(folders, primarySs);
    if (bestFound.ss && (!primarySs || bestFound.score > scoreSpreadsheetCandidate(primarySs))) {
      primarySs = bestFound.ss;
    }
  }

  if (primarySs) {
    try {
      var ssFileObj = DriveApp.getFileById(primarySs.getId());
      if (folders.planilhas) {
        var alreadyInPlanilhas = false;
        var ps = ssFileObj.getParents();
        while (ps.hasNext()) {
          if (ps.next().getId() === planilhasFolder.getId()) {
            alreadyInPlanilhas = true;
            break;
          }
        }
        if (!alreadyInPlanilhas) {
          moveFileSafelyToFolder(ssFileObj, planilhasFolder);
        }
      }
    } catch (eMoveSs) {}
    props.setProperty(PROP_SPREADSHEET_ID, primarySs.getId());
    return primarySs;
  }

  var ss = SpreadsheetApp.create(SPREADSHEET_BASE_NAME);
  var ssFile = DriveApp.getFileById(ss.getId());
  moveFileSafelyToFolder(ssFile, planilhasFolder);
  props.setProperty(PROP_SPREADSHEET_ID, ss.getId());
  return ss;
}

function trashAllFilesInFolder(folder) {
  var count = 0;
  try {
    var files = folder.getFiles();
    while (files.hasNext()) {
      var f = files.next();
      try {
        f.setTrashed(true);
        count++;
      } catch (eItem) {}
    }
  } catch (eFolder) {}
  return count;
}

function clearSpreadsheetAllTabs(ss, cleanDbObj) {
  var sheets = ss.getSheets();
  var cleared = 0;
  for (var i = 0; i < sheets.length; i++) {
    var sh = sheets[i];
    try {
      sh.clearContents();
      sh.clearFormats();
      sh.getRange(1, 1, 1, 1).setValues([["Sem registros"]]);
      formatHeaderRow(sh, 1);
      cleared++;
    } catch (eSh) {}
  }
  if (cleanDbObj && typeof cleanDbObj === "object") {
    try {
      mirrorDatabaseToSheets(ss, cleanDbObj);
    } catch (eMir) {}
  }
  return cleared;
}

function findRootJsonFile(dataFolder) {
  var props = PropertiesService.getScriptProperties();
  var cachedId = props.getProperty(PROP_ROOT_JSON_ID);
  if (cachedId) {
    try {
      var f = DriveApp.getFileById(cachedId);
      if (f && !f.isTrashed()) return f;
    } catch (e) {}
  }

  var found = findJsonFileByName(dataFolder, ROOT_FILE_NAME);
  if (found) {
    props.setProperty(PROP_ROOT_JSON_ID, found.getId());
  }
  return found;
}

function findJsonFileByName(folder, fileName) {
  var files = folder.getFilesByName(fileName);
  return files.hasNext() ? files.next() : null;
}

function upsertRootJsonFile(dataFolder, contentString) {
  var file = findRootJsonFile(dataFolder);
  if (file) {
    file.setContent(contentString);
    return file;
  }
  var created = dataFolder.createFile(ROOT_FILE_NAME, contentString, MimeType.PLAIN_TEXT);
  PropertiesService.getScriptProperties().setProperty(PROP_ROOT_JSON_ID, created.getId());
  return created;
}

function collectFolderFiles(folder, folderLabel, categoryKey, outList) {
  var files = folder.getFiles();
  while (files.hasNext()) {
    var f = files.next();
    var name = f.getName();
    if (
      name === AUTH_CREDENTIALS_FILE ||
      name === GUIE_SIGN_CLOUD_FILE ||
      (name.indexOf("_chunk_") === 0 && name.indexOf(".part") > 0)
    ) continue;
    var fileId = f.getId();
    outList.push({
      id: fileId,
      name: name,
      folder: folderLabel,
      category: categoryKey,
      isRoot: name === ROOT_FILE_NAME,
      isSpreadsheet: f.getMimeType() === MimeType.GOOGLE_SHEETS,
      mimeType: f.getMimeType(),
      size: f.getSize(),
      lastUpdated: f.getLastUpdated().getTime(),
      url: f.getUrl(),
      downloadUrl: "https://drive.google.com/uc?export=download&id=" + fileId
    });
  }
}

function readChunkedCache() {
  try {
    var cache = CacheService.getScriptCache();
    var metaStr = cache.get(CACHE_KEY_PREFIX + "_META");
    if (!metaStr) return null;
    var meta = JSON.parse(metaStr);
    if (!meta || !meta.chunks) return null;

    var keys = [];
    for (var i = 0; i < meta.chunks; i++) {
      keys.push(CACHE_KEY_PREFIX + "_P" + i);
    }
    var parts = cache.getAll(keys);
    var buffer = [];
    for (var j = 0; j < keys.length; j++) {
      if (parts[keys[j]] === undefined || parts[keys[j]] === null) {
        return null;
      }
      buffer.push(parts[keys[j]]);
    }
    return buffer.join("");
  } catch (e) {
    return null;
  }
}

function clearChunkedCache() {
  try {
    var cache = CacheService.getScriptCache();
    var metaStr = cache.get(CACHE_KEY_PREFIX + "_META");
    var keysToRemove = [CACHE_KEY_PREFIX + "_META", "SE_DB_ROOT_V22_META"];
    if (metaStr) {
      var meta = JSON.parse(metaStr);
      if (meta && meta.chunks) {
        for (var i = 0; i < meta.chunks; i++) {
          keysToRemove.push(CACHE_KEY_PREFIX + "_P" + i);
        }
      }
    }
    cache.removeAll(keysToRemove);
  } catch (e) {}
}

function writeChunkedCache(rawString) {
  try {
    var cache = CacheService.getScriptCache();
    var totalLen = rawString.length;
    var chunkCount = Math.ceil(totalLen / CACHE_CHUNK_SIZE) || 1;
    var payload = {};
    for (var i = 0; i < chunkCount; i++) {
      payload[CACHE_KEY_PREFIX + "_P" + i] = rawString.substring(i * CACHE_CHUNK_SIZE, (i + 1) * CACHE_CHUNK_SIZE);
    }
    payload[CACHE_KEY_PREFIX + "_META"] = JSON.stringify({
      chunks: chunkCount,
      bytes: totalLen,
      updatedAt: new Date().getTime()
    });
    cache.putAll(payload, CACHE_TTL_SECONDS);
  } catch (e) {
    // Cache e apenas aceleracao; falha nao bloqueia escrita no Drive
  }
}

function normalizeDatabasePayload(raw) {
  var result = {};
  if (!raw || typeof raw !== "object") return result;

  var keys = Object.keys(raw);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (k === "_meta" || k === "action" || k === "token" || k === "apiToken" || k === "targetUrl") {
      continue;
    }
    var cleanKey = k.indexOf(STORAGE_PREFIX) === 0 ? k.substring(STORAGE_PREFIX.length) : k;
    if (cleanKey === "currentUser") continue;

    var val = raw[k];
    if (typeof val === "string") {
      var trimmed = val.trim();
      if ((trimmed.indexOf("{") === 0 || trimmed.indexOf("[") === 0)) {
        try {
          val = JSON.parse(trimmed);
        } catch (eParse) {}
      }
    }
    result[cleanKey] = val;
  }
  return result;
}

function getSheetTabName(collectionKey) {
  if (SHEET_NAME_MAP[collectionKey]) {
    return SHEET_NAME_MAP[collectionKey];
  }
  return String(collectionKey).replace(/[^A-Za-z0-9_]/g, "_").substring(0, 90);
}

function findCollectionKeyBySheetName(sheetName) {
  var keys = Object.keys(SHEET_NAME_MAP);
  for (var i = 0; i < keys.length; i++) {
    if (SHEET_NAME_MAP[keys[i]] === sheetName) return keys[i];
  }
  return sheetName;
}

function sanitizeSheetCell(rawValue, counterRef) {
  if (rawValue === undefined || rawValue === null) {
    return "";
  }
  if (typeof rawValue === "boolean" || typeof rawValue === "number") {
    return rawValue;
  }
  var str = "";
  if (typeof rawValue === "object") {
    try {
      str = JSON.stringify(rawValue, function(k, v) {
        if (typeof v === "string") {
          if (v.length > 8000 && (v.indexOf("data:image/") === 0 || v.indexOf("data:application/pdf") === 0 || k.indexOf("Base64") >= 0 || k.indexOf("DataUrl") >= 0)) {
            return "[ARQUIVO_BINARIO_NO_DRIVE:" + v.length + "_chars]";
          }
        }
        return v;
      });
    } catch (eStr) {
      str = String(rawValue);
    }
  } else {
    str = String(rawValue);
    if (str.length > 12000 && (str.indexOf("data:image/") === 0 || str.indexOf("data:application/pdf") === 0)) {
      if (counterRef) counterRef.count++;
      return "[MIDIA_EMBUTIDA_NO_JSON_DO_DRIVE:" + str.length + "_chars]";
    }
  }
  if (str.length > MAX_SHEET_CELL_CHARS) {
    if (counterRef) counterRef.count++;
    return str.substring(0, MAX_SHEET_CELL_CHARS - 64) + "... [TRUNCADO_NO_SHEETS_COMPLETO_NO_DRIVE:" + str.length + "]";
  }
  return str;
}

function mirrorDatabaseToSheets(ss, dbObj) {
  var collectionsSynced = 0;
  var rowsWritten = 0;
  var counterRef = { count: 0 };
  var keys = Object.keys(dbObj);

  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    if (key === "_meta" || key === "currentUser") continue;
    var val = dbObj[key];
    var tabName = getSheetTabName(key);

    if (Array.isArray(val)) {
      rowsWritten += writeCollectionSheet(ss, tabName, val, counterRef);
      collectionsSynced++;
    } else if (val && typeof val === "object") {
      rowsWritten += writeCollectionSheet(ss, tabName, [val], counterRef);
      collectionsSynced++;
    }
  }

  // Remove aba padrao "Sheet1" / "Pagina1" se ja houver abas do sistema
  if (collectionsSynced > 0) {
    try {
      var defaultNames = ["Sheet1", "Página1", "Pagina1"];
      for (var d = 0; d < defaultNames.length; d++) {
        var defSheet = ss.getSheetByName(defaultNames[d]);
        if (defSheet && ss.getSheets().length > 1) {
          ss.deleteSheet(defSheet);
        }
      }
    } catch (eDel) {}
  }

  return { collectionsSynced: collectionsSynced, rowsWritten: rowsWritten, truncatedCells: counterRef.count };
}

function writeCollectionSheet(ss, tabName, records, counterRef) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
  }
  sheet.clearContents();

  if (!records || records.length === 0) {
    sheet.getRange(1, 1, 1, 1).setValues([["Sem registros"]]);
    formatHeaderRow(sheet, 1);
    return 0;
  }

  var headerSet = {};
  var headers = [];
  for (var i = 0; i < records.length; i++) {
    var rec = records[i];
    if (rec && typeof rec === "object") {
      var rKeys = Object.keys(rec);
      for (var j = 0; j < rKeys.length; j++) {
        var rk = rKeys[j];
        if (!headerSet[rk]) {
          headerSet[rk] = true;
          headers.push(rk);
        }
      }
    }
  }

  if (headers.length === 0) {
    sheet.getRange(1, 1, 1, 1).setValues([["valor"]]);
    formatHeaderRow(sheet, 1);
    return 0;
  }

  var matrix = [headers];
  for (var r = 0; r < records.length; r++) {
    var rowObj = records[r] || {};
    var row = [];
    for (var c = 0; c < headers.length; c++) {
      row.push(sanitizeSheetCell(rowObj[headers[c]], counterRef));
    }
    matrix.push(row);
  }

  sheet.getRange(1, 1, matrix.length, headers.length).setValues(matrix);
  formatHeaderRow(sheet, headers.length);
  return records.length;
}

function formatHeaderRow(sheet, colCount) {
  try {
    var headerRange = sheet.getRange(1, 1, 1, Math.max(1, colCount));
    headerRange.setBackground("#0F172A");
    headerRange.setFontColor("#FFFFFF");
    headerRange.setFontWeight("bold");
    sheet.setFrozenRows(1);
  } catch (eFmt) {}
}

function upsertRowInSheet(ss, tabName, record) {
  if (!record || typeof record !== "object") return;
  var sheet = ss.getSheetByName(tabName);
  if (!sheet || sheet.getLastRow() === 0) {
    writeCollectionSheet(ss, tabName, [record]);
    return;
  }

  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var idIdx = headers.indexOf("id");

  // Garante novas colunas caso o registro tenha campos extras
  var recKeys = Object.keys(record);
  for (var k = 0; k < recKeys.length; k++) {
    if (headers.indexOf(recKeys[k]) === -1) {
      headers.push(recKeys[k]);
      sheet.getRange(1, headers.length).setValue(recKeys[k]);
    }
  }
  formatHeaderRow(sheet, headers.length);

  var newRow = [];
  for (var c = 0; c < headers.length; c++) {
    newRow.push(sanitizeSheetCell(record[headers[c]], null));
  }

  if (idIdx >= 0 && record.id) {
    for (var r = 1; r < data.length; r++) {
      if (String(data[r][idIdx]) === String(record.id)) {
        sheet.getRange(r + 1, 1, 1, headers.length).setValues([newRow]);
        return;
      }
    }
  }

  sheet.appendRow(newRow);
}

function readDatabaseFromSheets(ss) {
  var db = {};
  var sheets = ss.getSheets();
  for (var s = 0; s < sheets.length; s++) {
    var sheet = sheets[s];
    var tabName = sheet.getName();
    if (tabName === "Sheet1" || tabName === "Página1" || tabName === "Pagina1") continue;

    var collectionKey = findCollectionKeyBySheetName(tabName);
    var values = sheet.getDataRange().getValues();
    if (values.length <= 1) {
      if (!OBJECT_COLLECTIONS[collectionKey]) {
        db[collectionKey] = [];
      }
      continue;
    }

    var headers = values[0];
    if (headers.length === 1 && headers[0] === "Sem registros") {
      db[collectionKey] = [];
      continue;
    }

    var rows = [];
    for (var r = 1; r < values.length; r++) {
      var obj = {};
      var hasAny = false;
      for (var c = 0; c < headers.length; c++) {
        var h = String(headers[c]);
        if (!h) continue;
        var rawVal = values[r][c];
        if (rawVal !== "" && rawVal !== null && rawVal !== undefined) {
          hasAny = true;
        }
        if (typeof rawVal === "string") {
          var trimmed = rawVal.trim();
          if ((trimmed.indexOf("{") === 0 || trimmed.indexOf("[") === 0)) {
            try {
              rawVal = JSON.parse(trimmed);
            } catch (eParseCell) {}
          }
        }
        obj[h] = rawVal;
      }
      if (hasAny) rows.push(obj);
    }

    if (OBJECT_COLLECTIONS[collectionKey]) {
      if (rows.length > 0) db[collectionKey] = rows[0];
    } else {
      db[collectionKey] = rows;
    }
  }
  return db;
}

function handleFileUpload(folders, payload) {
  var rawFolder = String(payload.folder || "documentos").toLowerCase();
  var folderType = rawFolder === "midia" ? "imagens" : rawFolder;
  var targetFolder = folders.documentos;

  if (folderType === "imagens") targetFolder = folders.imagens;
  else if (folderType === "documentos") targetFolder = folders.documentos;
  else if (folderType === "contratos") targetFolder = folders.contratos;
  else if (folderType === "boletos") targetFolder = folders.boletos;
  else if (folderType === "apostilas") targetFolder = folders.apostilas;
  else if (folderType === "exercicios") targetFolder = folders.exercicios;
  else if (folderType === "correcoes") targetFolder = folders.correcoes;
  else targetFolder = folders.arquivos;

  var fileName = String(payload.fileName || ("arquivo_" + new Date().getTime()));
  var mimeType = String(payload.mimeType || "application/octet-stream");
  var base64Data = String(payload.base64Data || "");

  var decoded = Utilities.base64Decode(base64Data);
  var blob = Utilities.newBlob(decoded, mimeType, fileName);
  var created = targetFolder.createFile(blob);

  var isSensitiveFolder =
    folderType === "contratos" ||
    folderType === "documentos" ||
    folderType === "boletos" ||
    folderType === "correcoes";
  var shouldSharePublic = payload.publicAccess === true || (!isSensitiveFolder && folderType === "imagens");

  if (shouldSharePublic) {
    try {
      created.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (eShare) {}
  } else {
    try {
      created.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    } catch (ePriv) {}
  }

  var createdId = created.getId();
  return jsonResponse({
    status: "success",
    success: true,
    fileId: createdId,
    fileName: created.getName(),
    fileUrl: created.getUrl(),
    downloadUrl: "https://drive.google.com/uc?export=download&id=" + createdId,
    mimeType: created.getMimeType(),
    folder: folderType,
    category: folderType,
    isPrivate: !shouldSharePublic,
    size: created.getSize()
  });
}

function mergeSeedAndAuthKeysFromExisting(targetObj, existingObj) {
  if (!existingObj || typeof existingObj !== "object") return targetObj;
  var preserveKeys = ["userAccounts", "inviteLinks", "rbacConfig", "cargosRH", "contractTemplates", "contractTemplateVersions"];
  for (var i = 0; i < preserveKeys.length; i++) {
    var pk = preserveKeys[i];
    var cur = targetObj[pk];
    var old = existingObj[pk];
    var curEmpty = cur === undefined || cur === null || (Array.isArray(cur) && cur.length === 0);
    var oldHasData = Array.isArray(old) ? old.length > 0 : (old && typeof old === "object" && Object.keys(old).length > 0);
    if (curEmpty && oldHasData) {
      targetObj[pk] = old;
    }
  }
  return targetObj;
}

function forceReconstructFromSpreadsheet(dataFolder, ssRec) {
  var reconstructed = normalizeDatabasePayload(readDatabaseFromSheets(ssRec) || {});
  var existingParsed = {};
  var existingMeta = null;
  var rootJson = findRootJsonFile(dataFolder);
  if (rootJson) {
    try {
      var rawText = rootJson.getBlob().getDataAsString("UTF-8");
      var rawParsed = JSON.parse(rawText || "{}");
      if (rawParsed && rawParsed._meta) existingMeta = rawParsed._meta;
      existingParsed = normalizeDatabasePayload(rawParsed);
    } catch (eParseOld) {}
  }

  mergeSeedAndAuthKeysFromExisting(reconstructed, existingParsed);

  var hasSheetsBusiness = hasMeaningfulBusinessDataGS(reconstructed);
  var hasAnyKeys = Object.keys(reconstructed).length > 0;
  var propsRev = PropertiesService.getScriptProperties();
  var currentRev = Number(propsRev.getProperty("SE_DB_REV") || (existingMeta && existingMeta.rev) || "0");
  var nextRev = hasSheetsBusiness ? currentRev + 1 : currentRev;

  if (hasSheetsBusiness || (!existingMeta && hasAnyKeys)) {
    reconstructed._meta = {
      rev: nextRev,
      updatedAt: new Date().toISOString(),
      reconstructedFromSheetsAt: new Date().toISOString(),
      engine: "GUIE-v2.5-Cloud"
    };
    var serialized = JSON.stringify(reconstructed);
    clearChunkedCache();
    upsertRootJsonFile(dataFolder, serialized);
    propsRev.setProperty("SE_DB_REV", String(nextRev));
    if (serialized.length <= 2000000) {
      writeChunkedCache(serialized);
    }
    return {
      hasDatabase: true,
      source: "sheets-reconstructed",
      rev: nextRev,
      parsed: reconstructed,
      jsonString: serialized,
      message: "Banco reconstruido com sucesso diretamente da planilha " + ssRec.getName() + "!"
    };
  }

  // Se a planilha tambem nao tinha linhas, devolve o root existente sem apagar nada
  var fallbackObj = hasAnyKeys ? reconstructed : existingParsed;
  if (existingMeta) fallbackObj._meta = existingMeta;
  return {
    hasDatabase: Object.keys(fallbackObj).length > 0,
    source: "sheets-empty",
    rev: currentRev,
    parsed: fallbackObj,
    jsonString: JSON.stringify(fallbackObj),
    message: "A planilha " + ssRec.getName() + " nao possui registros de negocio para reconstrucao."
  };
}

function loadRootJsonOrReconstruct(dataFolder, ssGet) {
  var rootJson = findRootJsonFile(dataFolder);
  var parsedRoot = null;
  var rootMeta = null;

  if (rootJson) {
    try {
      var jsonText = rootJson.getBlob().getDataAsString("UTF-8");
      var rawParsedRoot = JSON.parse(jsonText || "{}");
      rootMeta = rawParsedRoot && rawParsedRoot._meta ? rawParsedRoot._meta : null;
      parsedRoot = normalizeDatabasePayload(rawParsedRoot);
      if (rootMeta) {
        parsedRoot._meta = rootMeta;
      }
    } catch (eRootParse) {
      parsedRoot = null;
    }
  }

  if (parsedRoot && hasMeaningfulBusinessDataGS(parsedRoot)) {
    return {
      hasDatabase: true,
      source: "drive-json",
      rev: Number((rootMeta && rootMeta.rev) || 0),
      parsed: parsedRoot,
      jsonString: JSON.stringify(parsedRoot)
    };
  }

  // Se database_root.json nao existe OU esta sem dados de negocio (ex: sobrescrito por payload vazio),
  // verifica imediatamente a planilha Google Sheets para recuperar dados automaticamente!
  var reconstructed = normalizeDatabasePayload(readDatabaseFromSheets(ssGet) || {});
  var sheetsHaveBusiness = hasMeaningfulBusinessDataGS(reconstructed);
  if (sheetsHaveBusiness) {
    if (parsedRoot) {
      mergeSeedAndAuthKeysFromExisting(reconstructed, parsedRoot);
    }
    var propsRev = PropertiesService.getScriptProperties();
    var nextRev = Math.max(
      Number(propsRev.getProperty("SE_DB_REV") || "0"),
      Number((rootMeta && rootMeta.rev) || 0)
    ) + 1;
    reconstructed._meta = {
      rev: nextRev,
      updatedAt: new Date().toISOString(),
      reconstructedFromSheetsAt: new Date().toISOString(),
      engine: "GUIE-v2.5-Cloud"
    };
    var serializedReconstructed = JSON.stringify(reconstructed);
    clearChunkedCache();
    upsertRootJsonFile(dataFolder, serializedReconstructed);
    propsRev.setProperty("SE_DB_REV", String(nextRev));
    if (serializedReconstructed.length <= 2000000) {
      writeChunkedCache(serializedReconstructed);
    }
    return {
      hasDatabase: true,
      source: "sheets-reconstructed",
      rev: nextRev,
      parsed: reconstructed,
      jsonString: serializedReconstructed
    };
  }

  if (parsedRoot && Object.keys(parsedRoot).length > 0) {
    return {
      hasDatabase: true,
      source: "drive-json",
      rev: Number((rootMeta && rootMeta.rev) || 0),
      parsed: parsedRoot,
      jsonString: JSON.stringify(parsedRoot)
    };
  }

  return {
    hasDatabase: false,
    source: "empty",
    rev: 0,
    parsed: {},
    jsonString: "{}"
  };
}

function persistFullDatabaseSnapshot(folders, dataFolder, ss, exportUrl, rawData, options) {
  var opts = options || {};
  var propsRev = PropertiesService.getScriptProperties();
  var currentRev = Number(propsRev.getProperty("SE_DB_REV") || "0");
  var nextRev = currentRev + 1;

  var normalized = normalizeDatabasePayload(rawData || {});
  var existingRootData = null;
  var existingRootFile = findRootJsonFile(dataFolder);
  if (existingRootFile) {
    try {
      existingRootData = normalizeDatabasePayload(
        JSON.parse(existingRootFile.getBlob().getDataAsString("UTF-8") || "{}")
      );
    } catch (eExisting) {
      existingRootData = null;
    }
  }

  // Modo mergeOnly (usado por auth/public-enroll): preserva TODAS as colecoes existentes no Drive
  if (opts.mergeOnly === true && existingRootData && typeof existingRootData === "object") {
    var merged = {};
    var eKeys = Object.keys(existingRootData);
    for (var ei = 0; ei < eKeys.length; ei++) {
      merged[eKeys[ei]] = existingRootData[eKeys[ei]];
    }
    var nKeys = Object.keys(normalized);
    for (var ni = 0; ni < nKeys.length; ni++) {
      merged[nKeys[ni]] = normalized[nKeys[ni]];
    }
    normalized = merged;
  }

  // PROTECAO ANTI-WIPE: jamais permite que um snapshot sem dados de negocio zere um Drive/Sheets que ja possui registros reais!
  var incomingHasBusiness = hasMeaningfulBusinessDataGS(normalized);
  if (!incomingHasBusiness && opts.allowEmptyOverwrite !== true) {
    var existingHasBusiness = existingRootData ? hasMeaningfulBusinessDataGS(existingRootData) : false;
    var sheetHasBusiness = hasPopulatedSheetsData(ss);
    if (existingHasBusiness || sheetHasBusiness) {
      return jsonResponse({
        status: "error",
        statusCode: 409,
        code: "PREVENTED_EMPTY_OVERWRITE",
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        spreadsheetId: ss.getId(),
        exportXlsxUrl: exportUrl,
        folders: buildFoldersUrlMap(folders),
        message: "Protecao anti-perda ativada: gravação bloqueada porque o payload está vazio enquanto o Google Drive/Sheets já possui dados reais."
      });
    }
  }

  var updatedAtIso = new Date().toISOString();
  normalized._meta = {
    rev: nextRev,
    updatedAt: updatedAtIso,
    engine: "GUIE-v2.5-Cloud"
  };

  var jsonString = JSON.stringify(normalized);
  upsertRootJsonFile(dataFolder, jsonString);
  propsRev.setProperty("SE_DB_REV", String(nextRev));
  if (jsonString.length <= 2000000) {
    writeChunkedCache(jsonString);
  } else {
    clearChunkedCache();
  }

  var mirrorStats = { collectionsSynced: 0, rowsWritten: 0, truncatedCells: 0 };
  var sheetWarning = null;
  try {
    mirrorStats = mirrorDatabaseToSheets(ss, normalized);
  } catch (eSheet) {
    sheetWarning = "JSON salvo no Drive com sucesso, mas houve aviso ao espelhar planilha: " + eSheet.toString();
  }

  return jsonResponse({
    status: "success",
    success: true,
    rev: nextRev,
    updatedAt: updatedAtIso,
    spreadsheetName: ss.getName(),
    spreadsheetUrl: ss.getUrl(),
    spreadsheetId: ss.getId(),
    exportXlsxUrl: exportUrl,
    folders: buildFoldersUrlMap(folders),
    collectionsSynced: mirrorStats.collectionsSynced,
    rowsWritten: mirrorStats.rowsWritten,
    truncatedCells: mirrorStats.truncatedCells || 0,
    warning: sheetWarning,
    timestamp: new Date().getTime(),
    message: sheetWarning || "Banco sincronizado no Drive e espelhado no Google Sheets."
  });
}

function cleanupStaleChunkFiles(dataFolder) {
  try {
    var cutoff = new Date().getTime() - 3600000;
    var files = dataFolder.getFiles();
    while (files.hasNext()) {
      var f = files.next();
      var name = f.getName();
      if (name.indexOf("_chunk_") === 0 && name.indexOf(".part") > 0) {
        if (f.getLastUpdated().getTime() < cutoff) {
          try { f.setTrashed(true); } catch (eOld) {}
        }
      }
    }
  } catch (eClean) {}
}

function sanitizeFilePart(str) {
  return str.replace(/[^A-Za-z0-9_-]/g, "_").substring(0, 40);
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
