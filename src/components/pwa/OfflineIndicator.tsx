import React, { useEffect, useState } from 'react';
import {
  CloudUpload,
  DownloadCloud,
  ExternalLink,
  FileSpreadsheet,
  FolderKey,
  FolderOpen,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  flushOfflineQueue,
  reauthorizeDesktopFolder,
  useOfflineStorageStatus,
} from '../../services/offlineStorage';
import {
  DriveEngineConfig,
  getDriveConfig,
  subscribeDriveConfig,
} from '../../services/driveDatabase';
import { SchoolStore } from '../../services/store';
import { exportSnapshotToExcel } from '../../utils/sheetsTemplateExport';
import { applyAppUpdate, usePwaUpdate } from '../../utils/pwaUpdate';

export const OfflineIndicator: React.FC = () => {
  const status = useOfflineStorageStatus();
  const pwaUpdate = usePwaUpdate();
  const [driveConfig, setDriveConfig] = useState<DriveEngineConfig>(() => getDriveConfig());

  useEffect(() => {
    return subscribeDriveConfig(() => setDriveConfig(getDriveConfig()));
  }, []);

  const needsReauth = status.desktopFolderName && status.desktopPermissionState === 'prompt';
  const hasPending = status.pendingUploadsCount > 0 || status.pendingDatabaseSync;

  if (status.isOnline && !hasPending && !needsReauth && !status.isFlushing && !pwaUpdate.hasUpdate) {
    return null;
  }

  const sheetsHref =
    driveConfig.spreadsheetUrl ||
    'https://drive.google.com/drive/search?q=GUIE_ESCOLAR_DATABASE_SHEETS';
  const driveFolderHref =
    driveConfig.folders?.planilhasUrl ||
    driveConfig.folders?.rootUrl ||
    'https://drive.google.com/drive/search?q=SistemaEscolar_DB';

  const handleFlushNow = async () => {
    const res = await flushOfflineQueue();
    let pushedDb = false;
    if (status.pendingDatabaseSync && !res.syncedDatabase) {
      try {
        await SchoolStore.pushToCloud({ silent: false });
        pushedDb = true;
      } catch (err: any) {
        toast.error(err?.message || 'Erro ao enviar banco JSON pendente para o Drive.');
        return;
      }
    }
    if (res.uploadedCount > 0 || res.syncedDatabase || pushedDb) {
      toast.success(
        `Sincronizado com o Google Drive! ${res.uploadedCount} arquivo(s) enviado(s).`
      );
    } else if (res.remainingCount > 0) {
      toast.warning('Ainda há itens aguardando conexão estável ou configuração do Drive.');
    }
  };

  const handleReauth = async () => {
    const ok = await reauthorizeDesktopFolder();
    if (ok) {
      toast.success(`Pasta local "${status.desktopFolderName}" reativada para gravação offline!`);
    } else {
      toast.error('Permissão da pasta local não foi concedida.');
    }
  };

  return (
    <div className="no-print bg-slate-900 border-b border-slate-800 text-slate-100 px-3 sm:px-5 lg:px-6 py-2 text-xs">
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          {pwaUpdate.hasUpdate && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-300">
              <DownloadCloud className="w-3.5 h-3.5 shrink-0" />
              <span>Nova atualização do sistema pronta para uso.</span>
            </span>
          )}

          {!status.isOnline && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>
                Modo Offline ativo — alterações sendo gravadas em{' '}
                <strong className="text-white">
                  {status.storageMode === 'desktop-folder' && status.desktopFolderName
                    ? `${status.desktopFolderName}/SistemaEscolar_Offline`
                    : 'Cofre Interno Seguro (OPFS/IndexedDB)'}
                </strong>
              </span>
            </span>
          )}

          {status.isOnline && status.isFlushing && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>Conexão retomada — enviando fila offline para Google Drive & Sheets...</span>
            </span>
          )}

          {hasPending && !status.isFlushing && (
            <span className="inline-flex items-center gap-1.5 text-slate-200 tabular-nums">
              <CloudUpload className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span>
                Fila pendente: <strong>{status.pendingUploadsCount}</strong> arquivo(s)
                {status.pendingDatabaseSync ? ' + alterações do banco JSON' : ''} aguardando envio
              </span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {pwaUpdate.hasUpdate && (
            <button
              type="button"
              disabled={pwaUpdate.isUpdating}
              onClick={() => void applyAppUpdate()}
              className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold flex items-center gap-1.5 whitespace-nowrap shadow-xs transition"
            >
              <RefreshCw className={`w-3 h-3 ${pwaUpdate.isUpdating ? 'animate-spin' : ''}`} />
              <span>{pwaUpdate.isUpdating ? 'Atualizando...' : 'Atualizar App Agora'}</span>
            </button>
          )}

          {needsReauth && (
            <button
              type="button"
              onClick={handleReauth}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <FolderKey className="w-3.5 h-3.5" />
              <span>Reautorizar Pasta ({status.desktopFolderName})</span>
            </button>
          )}

          {(!status.isOnline || hasPending) && (
            <>
              <a
                href={sheetsHref}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 font-semibold flex items-center gap-1 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Planilha</span>
                <ExternalLink className="w-3 h-3" />
              </a>

              <a
                href={driveFolderHref}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold flex items-center gap-1 whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Drive</span>
                <ExternalLink className="w-3 h-3" />
              </a>

              <button
                type="button"
                onClick={() => {
                  try {
                    const snap = SchoolStore.getFullDatabaseSnapshot();
                    const { tabsExported, rowsExported } = exportSnapshotToExcel(snap);
                    toast.success(`Excel local gerado (${tabsExported} abas, ${rowsExported} linhas)!`);
                  } catch (err: any) {
                    toast.error(err?.message || 'Erro ao exportar Excel local.');
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 font-semibold flex items-center gap-1 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel Local</span>
              </button>
            </>
          )}

          {status.isOnline && hasPending && !status.isFlushing && (
            <button
              type="button"
              onClick={handleFlushNow}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Sincronizar Agora</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

