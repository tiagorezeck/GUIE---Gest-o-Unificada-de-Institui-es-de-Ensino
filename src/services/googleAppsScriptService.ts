import { Lead, Student, Transaction } from '../types';
import {
  DriveFileEntry,
  DriveFolderCategory,
  DriveFoldersMap,
  executeDriveRequest,
  getEffectiveDriveUrl,
  listDriveFiles,
  saveDriveConfig,
  testDriveConnection,
  validateGasUrlClient,
} from './driveDatabase';
import { PatchRecordTarget, saveMediaOfflineFirst } from './offlineStorage';

export interface UploadFileResult {
  success: boolean;
  fileId?: string;
  mediaId?: string;
  fileName?: string;
  fileUrl?: string;
  downloadUrl?: string;
  previewUrl?: string;
  folder?: string;
  size?: number;
  isDriveWebhook?: boolean;
  queuedOffline?: boolean;
  error?: string;
}

export interface ConnectionTestResult {
  success: boolean;
  message: string;
  folders?: DriveFoldersMap;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  exportXlsxUrl?: string;
  error?: string;
}

export const googleAppsScriptService = {
  /**
   * Obtém a URL efetiva do Web App do Apps Script (localStorage ou runtime-config/env)
   */
  getUrl(): string {
    return getEffectiveDriveUrl();
  },

  /**
   * Salva uma nova URL de Webhook no localStorage e no motor unificado
   */
  setUrl(url: string): void {
    saveDriveConfig({ webappUrl: url ? url.trim() : '' });
  },

  /**
   * Verifica se o Webhook está configurado e válido
   */
  isConfigured(): boolean {
    const url = this.getUrl();
    if (!url) return false;
    return validateGasUrlClient(url).valid;
  },

  /**
   * Testa a conectividade com o Webhook do Apps Script via proxy unificado
   */
  async testConnection(customUrl?: string, customToken?: string): Promise<ConnectionTestResult> {
    const targetUrl = customUrl ? customUrl.trim() : this.getUrl();
    if (!targetUrl) {
      return {
        success: false,
        message: 'Nenhuma URL de Webhook do Google Apps Script configurada.',
      };
    }

    try {
      const data = await testDriveConnection(targetUrl, customToken);
      return {
        success: true,
        message: data.message || 'Conexão estabelecida com sucesso com o Google Apps Script!',
        folders: data.folders,
        spreadsheetName: data.spreadsheetName,
        spreadsheetUrl: data.spreadsheetUrl,
        exportXlsxUrl: data.exportXlsxUrl,
      };
    } catch (err: any) {
      return {
        success: false,
        message: 'Erro ao conectar ao Webhook do Google Apps Script.',
        error: err?.message || String(err),
      };
    }
  },

  /**
   * Faz upload de arquivo para pastas categorizadas do Google Drive
   * (imagens, documentos, contratos, boletos, apostilas, exercicios, correcoes).
   * Offline-First: grava na pasta local / cofre OPFS imediatamente e enfileira se estiver sem internet.
   */
  async uploadFileToDrive(
    fileOrOptions:
      | File
      | {
          file: File | string;
          folderType: DriveFolderCategory;
          customName?: string;
          patchTarget?: PatchRecordTarget;
        },
    folderTypeParam?: DriveFolderCategory,
    customNameParam?: string,
    patchTargetParam?: PatchRecordTarget
  ): Promise<UploadFileResult> {
    const isFileInput = fileOrOptions instanceof File;
    const input = isFileInput ? fileOrOptions : fileOrOptions.file;
    const folderType = isFileInput ? folderTypeParam || 'exercicios' : fileOrOptions.folderType;
    const customName = isFileInput ? customNameParam : fileOrOptions.customName;
    const patchTarget = isFileInput ? patchTargetParam : fileOrOptions.patchTarget;

    try {
      const saved = await saveMediaOfflineFirst(input, folderType, {
        customName,
        patchTarget,
      });

      return {
        success: true,
        fileId: saved.driveFileId || saved.mediaId,
        mediaId: saved.mediaId,
        fileName: saved.fileName,
        fileUrl: saved.url,
        downloadUrl: saved.downloadUrl,
        previewUrl: saved.previewUrl,
        folder: saved.category,
        size: saved.size,
        isDriveWebhook: saved.uploadedToDrive,
        queuedOffline: saved.queued,
      };
    } catch (err: any) {
      const fallbackUrl = input instanceof File ? URL.createObjectURL(input) : String(input);
      return {
        success: false,
        fileId: `fallback-${Date.now()}`,
        fileName: customName || (input instanceof File ? input.name : 'arquivo'),
        fileUrl: fallbackUrl,
        downloadUrl: fallbackUrl,
        folder: folderType,
        size: input instanceof File ? input.size : 0,
        isDriveWebhook: false,
        error: err?.message || 'Erro ao processar upload offline/Drive.',
      };
    }
  },

  /**
   * Lista arquivos publicados diretamente de uma pasta categorizada no Google Drive
   * (ex: 'apostilas', 'exercicios', 'documentos', 'contratos', 'boletos')
   */
  async listCategoryFiles(
    category: DriveFolderCategory | 'all'
  ): Promise<{ files: DriveFileEntry[]; folders?: DriveFoldersMap }> {
    if (!this.isConfigured() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { files: [] };
    }
    try {
      const res = await listDriveFiles(undefined, undefined, category);
      return {
        files: Array.isArray(res?.files) ? res.files : [],
        folders: res?.folders,
      };
    } catch {
      return { files: [] };
    }
  },

  /**
   * Sincroniza um Lead no Google Sheets via proxy
   */
  async syncLeadToSheets(lead: Lead): Promise<boolean> {
    if (!this.isConfigured()) return false;
    try {
      await executeDriveRequest({
        targetUrl: this.getUrl(),
        action: 'syncLead',
        extra: { lead },
      });
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Sincroniza um Aluno no Google Sheets via proxy
   */
  async syncStudentToSheets(student: Student): Promise<boolean> {
    if (!this.isConfigured()) return false;
    try {
      await executeDriveRequest({
        targetUrl: this.getUrl(),
        action: 'syncStudent',
        extra: { student },
      });
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Sincroniza um Lançamento de Caixa no Google Sheets via proxy
   */
  async syncCashFlowToSheets(transaction: Transaction): Promise<boolean> {
    if (!this.isConfigured()) return false;
    try {
      await executeDriveRequest({
        targetUrl: this.getUrl(),
        action: 'syncCashFlow',
        extra: { transaction },
      });
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Sincronização legada em massa (mantida por retrocompatibilidade)
   */
  async syncAllToSheets(payload: {
    leads?: Lead[];
    students?: Student[];
    transactions?: Transaction[];
  }): Promise<{ success: boolean; synced?: any; error?: string }> {
    if (!this.isConfigured()) {
      return {
        success: false,
        error: 'URL do Google Apps Script não configurada nas opções do sistema.',
      };
    }

    try {
      const data = await executeDriveRequest({
        targetUrl: this.getUrl(),
        action: 'syncAll',
        extra: payload,
      });
      return data;
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || String(err),
      };
    }
  },
};
