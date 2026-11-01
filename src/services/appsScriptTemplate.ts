/**
 * Template e Código Fonte Completo do Google Apps Script (Código.gs)
 * Motor Universal v2.0 (Google Drive NoSQL + Google Sheets Batch Mirroring)
 */

export const APPS_SCRIPT_SOURCE_CODE = `// =========================================================================
// MOTOR UNIVERSAL ENTERPRISE v2.0: GOOGLE DRIVE + SHEETS + APPS SCRIPT
// =========================================================================
// Estrutura de Pastas e Arquivos:
//  - Pasta Principal no Drive: "SALEAD"
//  - Subpasta de Dados: "SALEAD/AppDatabase_Data"
//  - Subpasta de Backups: "SALEAD/Backups"
//  - Arquivo Mestre NoSQL: "database_root.json"
//  - Planilha de Espelhamento: "APP_DATABASE_SHEETS"
// =========================================================================

var ROOT_FOLDER_NAME = "SALEAD";
var DATA_FOLDER_NAME = "AppDatabase_Data";
var BACKUP_FOLDER_NAME = "Backups";
var SPREADSHEET_BASE_NAME = "APP_DATABASE_SHEETS";
var ROOT_FILE_NAME = "database_root.json";

var CACHE_KEY_ROOT = "SALEAD_DATABASE_ROOT_CACHE";
var CACHE_TTL_SECONDS = 1800; // 30 minutos em memória

// =========================================================================
// 1. DO GET (CONSULTAS, LEITURA RÁPIDA COM CACHE, PING E LISTAGEM)
// =========================================================================
function doGet(e) {
  try {
    var params = e ? e.parameter : {};
    var action = params.action || "get";

    // Validação de Token de Segurança (Se configurado)
    var auth = validateSecurityToken(e, null);
    if (!auth.valid) {
      return jsonResponse({
        status: "unauthorized",
        statusCode: 401,
        message: auth.error
      }, 401);
    }

    var folders = getSaleadFolders();
    var folder = folders.data;

    // A) TESTE DE CONEXÃO / PING
    if (action === "ping" || action === "test") {
      var ss = getOrCreateSpreadsheet(folder);
      setupDailyBackupTrigger();

      var exportUrl = "https://docs.google.com/spreadsheets/d/" + ss.getId() + "/export?format=xlsx";
      var scriptSecret = PropertiesService.getScriptProperties().getProperty("API_SECRET") || "";

      return jsonResponse({
        status: "success",
        statusCode: 200,
        hasDatabase: true,
        securedWithToken: Boolean(scriptSecret),
        rootFolder: ROOT_FOLDER_NAME,
        folder: ROOT_FOLDER_NAME + "/" + DATA_FOLDER_NAME,
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        spreadsheetId: ss.getId(),
        exportXlsxUrl: exportUrl,
        cacheEnabled: true,
        lockEnabled: true,
        version: "2.0-Enterprise",
        timestamp: new Date().getTime(),
        message: "Conexão ativa! Motor v2.0 pronto (" + ss.getName() + ")."
      });
    }

    // B) LISTAR ARQUIVOS E CHECKPOINTS NO DRIVE
    if (action === "list_files") {
      var files = folder.getFiles();
      var list = [];
      while (files.hasNext()) {
        var file = files.next();
        var fileName = file.getName();
        list.push({
          id: file.getId(),
          name: fileName,
          isRoot: fileName === ROOT_FILE_NAME,
          size: file.getSize(),
          lastUpdated: file.getLastUpdated().getTime(),
          url: file.getUrl()
        });
      }
      list.sort(function(a, b) {
        return b.lastUpdated - a.lastUpdated;
      });
      return jsonResponse({ status: "success", files: list });
    }

    // C) BUSCAR ARQUIVO ESPECÍFICO
    if (action === "get_file") {
      var targetFileName = params.fileName || ROOT_FILE_NAME;
      var targetFiles = folder.getFilesByName(targetFileName);
      if (targetFiles.hasNext()) {
        var tFile = targetFiles.next();
        return ContentService.createTextOutput(tFile.getBlob().getDataAsString("UTF-8"))
          .setMimeType(ContentService.MimeType.JSON);
      }
      return jsonResponse({ status: "error", statusCode: 404, message: "Arquivo não encontrado." }, 404);
    }

    // D) LEITURA COM CACHE EM MEMÓRIA
    if (!params.nocache) {
      var cachedRoot = getFromCache(CACHE_KEY_ROOT);
      if (cachedRoot) {
        return ContentService.createTextOutput(cachedRoot).setMimeType(ContentService.MimeType.JSON);
      }
    }

    // E) CARREGAR DO ARQUIVO MASTER JSON NO DRIVE
    var dbData = {};
    var rootFiles = folder.getFilesByName(ROOT_FILE_NAME);
    if (rootFiles.hasNext()) {
      try {
        dbData = JSON.parse(rootFiles.next().getBlob().getDataAsString("UTF-8")) || {};
      } catch (eDb) {
        dbData = {};
      }
    }

    var serializedData = JSON.stringify(dbData);
    putToCache(CACHE_KEY_ROOT, serializedData, CACHE_TTL_SECONDS);

    return ContentService.createTextOutput(serializedData).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return jsonResponse({ status: "error", statusCode: 500, message: err.toString() }, 500);
  }
}

// =========================================================================
// 2. DO POST (ESCRITA COM LOCK SERVICE + ESPELHAMENTO EM LOTE NO SHEETS)
// =========================================================================
function doPost(e) {
  var postData = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
  var payload = {};
  try {
    payload = JSON.parse(postData);
  } catch (eParse) {
    payload = {};
  }

  // Validação de Segurança
  var auth = validateSecurityToken(e, payload);
  if (!auth.valid) {
    return jsonResponse({ status: "unauthorized", statusCode: 401, message: auth.error }, 401);
  }

  // LockService Anti-Concorrência (aguarda até 30s)
  var lock = LockService.getScriptLock();
  var hasLock = false;
  try {
    hasLock = lock.tryLock(30000);
  } catch (eLock) {
    hasLock = false;
  }

  if (!hasLock) {
    return jsonResponse({
      status: "error",
      statusCode: 429,
      message: "Servidor ocupado. Tente novamente em instantes."
    }, 429);
  }

  try {
    var action = payload.action || "save";
    var folders = getSaleadFolders();
    var folder = folders.data;
    var spreadsheet = getOrCreateSpreadsheet(folder);

    // CONFIGURAR API SECRET NO SCRIPT
    if (action === "SET_API_SECRET") {
      var newSecret = String((payload.data && payload.data.newSecret) || payload.newSecret || "").trim();
      PropertiesService.getScriptProperties().setProperty("API_SECRET", newSecret);
      return jsonResponse({ status: "success", message: "API Secret configurada com sucesso!" });
    }

    // CRIAR CHECKPOINT IMUTÁVEL NO GOOGLE DRIVE
    if (action === "CREATE_CHECKPOINT") {
      var snapshotData = payload.data || {};
      var now = new Date();
      var dateStr = now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate());
      var timeStr = pad2(now.getHours()) + "-" + pad2(now.getMinutes()) + "-" + pad2(now.getSeconds());
      var cpFileName = "checkpoint_" + dateStr + "_" + timeStr + ".json";

      var cpFile = folder.createFile(
        cpFileName,
        JSON.stringify(snapshotData, null, 2),
        MimeType.PLAIN_TEXT
      );

      return jsonResponse({
        status: "success",
        statusCode: 200,
        message: "Checkpoint criado no Google Drive!",
        fileName: cpFileName,
        fileId: cpFile.getId(),
        fileUrl: cpFile.getUrl(),
        timestamp: now.getTime()
      });
    }

    // SALVAR ESTADO GLOBAL (DRIVE JSON + PLANILHA SHEETS)
    var dbObject = payload.data || payload;

    // 1. Gravar Arquivo Mestre JSON no Drive
    var rootFiles = folder.getFilesByName(ROOT_FILE_NAME);
    var rootFile = rootFiles.hasNext()
      ? rootFiles.next()
      : folder.createFile(ROOT_FILE_NAME, "{}", MimeType.PLAIN_TEXT);

    rootFile.setContent(JSON.stringify(dbObject, null, 2));

    // 2. Invalidar Cache de Leitura
    try {
      CacheService.getScriptCache().remove(CACHE_KEY_ROOT);
    } catch (eCache) {}

    // 3. Espelhar coleções em abas do Google Sheets (Batch Mode - Ultra Rápido)
    var syncedSheetsCount = syncObjectToSpreadsheetBatch(dbObject, spreadsheet);

    return jsonResponse({
      status: "success",
      statusCode: 200,
      message: "Dados salvos no Drive e espelhados no Google Sheets com sucesso!",
      spreadsheetName: spreadsheet.getName(),
      spreadsheetUrl: spreadsheet.getUrl(),
      spreadsheetId: spreadsheet.getId(),
      syncedSheetsCount: syncedSheetsCount,
      timestamp: new Date().getTime()
    });
  } catch (err) {
    return jsonResponse({ status: "error", statusCode: 500, message: err.toString() }, 500);
  } finally {
    lock.releaseLock();
  }
}

// =========================================================================
// 3. MOTOR DE ESPELHAMENTO EM LOTE NO GOOGLE SHEETS (BATCH PROCESSING)
// =========================================================================
// Esta função NÃO grava célula por célula (o que travaria a planilha).
// Ela monta uma matriz bidimensional (linhas x colunas) e utiliza
// sheet.getRange(...).setValues(rows) EM UM ÚNICO COMANDO por aba!
// =========================================================================
function syncObjectToSpreadsheetBatch(dbData, spreadsheet) {
  var count = 0;

  for (var collectionKey in dbData) {
    if (!dbData.hasOwnProperty(collectionKey)) continue;

    var rawItems = dbData[collectionKey];
    var parsedArray = [];

    if (typeof rawItems === "string") {
      try {
        parsedArray = JSON.parse(rawItems);
      } catch (e) {
        parsedArray = [];
      }
    } else if (Array.isArray(rawItems)) {
      parsedArray = rawItems;
    }

    // Só cria aba se for uma lista de registros
    if (!Array.isArray(parsedArray) || parsedArray.length === 0) continue;

    // Nome amigável para a aba (máximo 30 caracteres permitido pelo Sheets)
    var cleanName = collectionKey.replace("sistema_escolar_v2_", "");
    var sheetName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
    sheetName = sheetName.substring(0, 30);

    var sheet = spreadsheet.getSheetByName(sheetName);
    if (!sheet) {
      sheet = spreadsheet.insertSheet(sheetName);
    }

    // Coleta todos os cabeçalhos das propriedades dos objetos
    var headersMap = {};
    var headers = [];

    // Garantir que a coluna 'id' fique em primeiro lugar se existir
    headersMap["id"] = true;
    headers.push("id");

    for (var i = 0; i < parsedArray.length; i++) {
      var item = parsedArray[i] || {};
      for (var prop in item) {
        if (item.hasOwnProperty(prop) && !headersMap[prop]) {
          headersMap[prop] = true;
          headers.push(prop);
        }
      }
    }

    // Monta a matriz de linhas
    var rows = [headers]; // Linha 1 = Cabeçalho

    for (var j = 0; j < parsedArray.length; j++) {
      var record = parsedArray[j] || {};
      var row = [];

      for (var h = 0; h < headers.length; h++) {
        var colKey = headers[h];
        var cellVal = record[colKey];

        if (cellVal === undefined || cellVal === null) {
          row.push("");
        } else if (typeof cellVal === "object") {
          row.push(JSON.stringify(cellVal));
        } else {
          row.push(String(cellVal));
        }
      }

      rows.push(row);
    }

    // ESCRITA EM BLOCO ÚNICO (BATCH WRITE)
    sheet.clearContents();
    sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);

    // Formatação elegante do cabeçalho
    try {
      var headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange.setBackground("#0f172a"); // Slate 900
      headerRange.setFontColor("#ffffff");
      headerRange.setFontWeight("bold");
      sheet.setFrozenRows(1);
    } catch (eFmt) {}

    count++;
  }

  // Remove a aba padrão vazia "Página1" ou "Sheet1" se outras abas foram geradas
  try {
    var defaultSheet = spreadsheet.getSheetByName("Página1") || spreadsheet.getSheetByName("Sheet1");
    if (defaultSheet && spreadsheet.getSheets().length > 1) {
      spreadsheet.deleteSheet(defaultSheet);
    }
  } catch (eDel) {}

  return count;
}

// =========================================================================
// 4. ESTRUTURA DE PASTAS AUTOMÁTICA NO GOOGLE DRIVE
// =========================================================================
function getSaleadFolders() {
  var rootFolders = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
  var rootFolder = rootFolders.hasNext() ? rootFolders.next() : DriveApp.createFolder(ROOT_FOLDER_NAME);

  var dataFolders = rootFolder.getFoldersByName(DATA_FOLDER_NAME);
  var dataFolder = dataFolders.hasNext() ? dataFolders.next() : rootFolder.createFolder(DATA_FOLDER_NAME);

  var backupFolders = rootFolder.getFoldersByName(BACKUP_FOLDER_NAME);
  var backupFolder = backupFolders.hasNext() ? backupFolders.next() : rootFolder.createFolder(BACKUP_FOLDER_NAME);

  return { root: rootFolder, data: dataFolder, backups: backupFolder };
}

// =========================================================================
// 5. LOCALIZAR OU CRIAR PLANILHA SHEETS DENTRO DA PASTA SALEAD
// =========================================================================
function getOrCreateSpreadsheet(folder) {
  var files = folder.getFilesByName(SPREADSHEET_BASE_NAME);
  if (files.hasNext()) {
    return SpreadsheetApp.openById(files.next().getId());
  }

  var newSpreadsheet = SpreadsheetApp.create(SPREADSHEET_BASE_NAME);
  var ssFile = DriveApp.getFileById(newSpreadsheet.getId());

  // Move para a pasta correta no Drive
  folder.addFile(ssFile);
  DriveApp.getRootFolder().removeFile(ssFile);

  return newSpreadsheet;
}

// =========================================================================
// 6. BACKUP AUTOMÁTICO DIÁRIO (TRIGGER DE SEGURANÇA)
// =========================================================================
function setupDailyBackupTrigger() {
  try {
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === "executeNightlyBackupJob") {
        return; // Trigger já configurado
      }
    }

    ScriptApp.newTrigger("executeNightlyBackupJob")
      .timeBased()
      .everyDays(1)
      .atHour(3) // 03:00 da madrugada
      .create();
  } catch (e) {}
}

function executeNightlyBackupJob() {
  try {
    var folders = getSaleadFolders();
    var dataFolder = folders.data;
    var backupFolder = folders.backups;

    var rootFiles = dataFolder.getFilesByName(ROOT_FILE_NAME);
    if (rootFiles.hasNext()) {
      var sourceFile = rootFiles.next();
      var now = new Date();
      var backupName = "backup_auto_" + now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate()) + ".json";
      sourceFile.makeCopy(backupName, backupFolder);
    }
  } catch (err) {}
}

// =========================================================================
// 7. SEGURANÇA & UTILITÁRIOS
// =========================================================================
function validateSecurityToken(e, payload) {
  var expectedSecret = PropertiesService.getScriptProperties().getProperty("API_SECRET") || "";
  if (!expectedSecret) {
    return { valid: true }; // Sem chave configurada = aberto para o applet
  }

  var providedToken =
    (e && e.parameter && e.parameter.token) ||
    (payload && payload.token) ||
    "";

  if (providedToken === expectedSecret) {
    return { valid: true };
  }

  return {
    valid: false,
    error: "Token de autenticação inválido. Configure o API_SECRET correto no sistema."
  };
}

function jsonResponse(data, statusCode) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function getFromCache(key) {
  try {
    return CacheService.getScriptCache().get(key);
  } catch (e) {
    return null;
  }
}

function putToCache(key, val, ttl) {
  try {
    CacheService.getScriptCache().put(key, val, ttl);
  } catch (e) {}
}

function pad2(num) {
  return num < 10 ? "0" + num : String(num);
}
`;
