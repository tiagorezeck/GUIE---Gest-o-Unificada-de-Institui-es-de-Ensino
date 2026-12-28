import fs from 'node:fs';
import path from 'node:path';
import {
  forwardToGoogleAppsScript,
  resolveEffectiveServerConfig,
} from '../_driveUtils.js';
import { applySameOriginCors, verifyRequestSession } from '../_sessionUtils.js';
import { isServerlessRuntime, type StorageMode } from '../_serverVault.js';

const IS_SERVERLESS = isServerlessRuntime();
const LOCAL_BACKUP_BASE = path.resolve(process.cwd(), 'local_backups', 'agenda_ativa');

function ensureBackupDirs(): boolean {
  if (IS_SERVERLESS) return false;
  try {
    for (const sub of ['root', 'checkpoints', 'planilhas']) {
      fs.mkdirSync(path.join(LOCAL_BACKUP_BASE, sub), { recursive: true });
    }
    return true;
  } catch {
    return false;
  }
}

function resolveConfinedPath(scope: 'root' | 'checkpoints' | 'planilhas', fileName: string): string | null {
  const cleanName = path.basename(String(fileName || '').trim()).replace(/[^A-Za-z0-9._-]/g, '_');
  if (!cleanName || cleanName.startsWith('.')) return null;
  const dir = path.join(LOCAL_BACKUP_BASE, scope);
  const full = path.resolve(dir, cleanName);
  if (!full.startsWith(path.resolve(dir) + path.sep)) return null;
  return full;
}

export default async function agendaAtivaLocalBackupHandler(req: any, res: any, subpath: string) {
  const originAllowed = applySameOriginCors(req, res, 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') {
    return res.status(originAllowed ? 204 : 403).end();
  }
  if (!originAllowed) {
    return res.status(403).json({ status: 'error', message: 'Origem não autorizada.' });
  }

  const session = verifyRequestSession(req);
  if (!session) {
    return res.status(401).json({
      status: 'unauthorized',
      code: 'SESSION_EXPIRED',
      message: 'Autenticação necessária para gerenciar backups.',
    });
  }

  const route = String(subpath || '/').replace(/\/+$/, '') || '/';
  const effective = resolveEffectiveServerConfig();
  const driveUrl = effective.webappUrl || '';

  if (req.method === 'POST' && route === '/save') {
    try {
      const { checkpointName, database, spreadsheets } = req.body || {};
      if (!database || typeof database !== 'object') {
        return res.status(400).json({ status: 'error', message: 'Dados do banco ausentes para backup.' });
      }
      const rawCk =
        typeof checkpointName === 'string' && checkpointName.trim()
          ? checkpointName.trim()
          : `Checkpoint-${Date.now()}.json`;
      const safeCkName = path.basename(rawCk.endsWith('.json') ? rawCk : `${rawCk}.json`).replace(/[^A-Za-z0-9._-]/g, '_');
      if (!safeCkName || safeCkName.startsWith('.')) {
        return res.status(400).json({ status: 'error', message: 'Nome de backup inválido.' });
      }

      const files: string[] = [];
      let savedLocal = false;
      if (ensureBackupDirs()) {
        const safeCk = resolveConfinedPath('checkpoints', safeCkName);
        const safeRoot = resolveConfinedPath('root', 'agenda_ativa_root.json');
        if (safeCk && safeRoot) {
          const jsonContent = JSON.stringify(database, null, 2);
          fs.writeFileSync(safeRoot, jsonContent, 'utf-8');
          fs.writeFileSync(safeCk, jsonContent, 'utf-8');
          files.push('agenda_ativa_root.json', `checkpoints/${path.basename(safeCk)}`);

          if (spreadsheets && typeof spreadsheets === 'object') {
            for (const [sheetName, content] of Object.entries(spreadsheets)) {
              if (typeof content !== 'string') continue;
              const safeSheet = resolveConfinedPath('planilhas', sheetName);
              if (!safeSheet) continue;
              fs.writeFileSync(safeSheet, content, 'utf-8');
              files.push(`planilhas/${path.basename(safeSheet)}`);
            }
          }
          savedLocal = true;
        }
      }

      let persistedToCloud = false;
      let cloudFileName: string | undefined;
      let cloudError: string | undefined;
      if (driveUrl) {
        const cloudRes = await forwardToGoogleAppsScript({
          targetUrl: driveUrl,
          action: 'aa_create_checkpoint',
          data: database,
        });
        if (cloudRes.status === 200 && cloudRes.body?.status === 'success') {
          persistedToCloud = true;
          cloudFileName = String((cloudRes.body as any)?.fileName || safeCkName);
          files.push(`drive:${cloudFileName}`);
        } else {
          cloudError = String((cloudRes.body as any)?.message || 'Falha ao espelhar backup no Google Drive.');
        }
      }

      const storageMode: StorageMode = persistedToCloud
        ? 'cloud'
        : savedLocal
        ? 'local_disk'
        : 'memory_only';

      if (!savedLocal && !persistedToCloud) {
        return res.status(503).json({
          success: false,
          persistedToCloud: false,
          storageMode,
          status: 'error',
          message:
            cloudError ||
            'Este servidor não possui disco persistente e o Google Drive (GAS_WEBAPP_URL) não está configurado para gravar o backup.',
        });
      }

      return res.json({
        success: true,
        persistedToCloud,
        storageMode,
        backupDir: persistedToCloud ? 'Google Drive (Agenda Ativa)' : 'local_backups/agenda_ativa',
        checkpointName: cloudFileName || safeCkName,
        files,
        ...(cloudError && !persistedToCloud ? { warning: cloudError } : {}),
      });
    } catch (err: any) {
      return res.status(500).json({ status: 'error', message: err?.message || 'Erro ao gravar backup.' });
    }
  }

  if (req.method === 'GET' && route === '/list') {
    try {
      const checkpoints: Array<{
        name: string;
        isRoot: boolean;
        size: number;
        lastUpdated: number;
        downloadUrl: string;
        storage?: 'local_disk' | 'cloud';
      }> = [];

      const hasLocalDir = ensureBackupDirs();
      if (hasLocalDir) {
        const rootPath = resolveConfinedPath('root', 'agenda_ativa_root.json');
        if (rootPath && fs.existsSync(rootPath)) {
          const st = fs.statSync(rootPath);
          checkpoints.push({
            name: 'agenda_ativa_root.json',
            isRoot: true,
            size: st.size,
            lastUpdated: st.mtimeMs,
            downloadUrl: '/api/local-backup/download/root/agenda_ativa_root.json',
            storage: 'local_disk',
          });
        }
        const ckDir = path.join(LOCAL_BACKUP_BASE, 'checkpoints');
        if (fs.existsSync(ckDir)) {
          for (const entry of fs.readdirSync(ckDir)) {
            if (!entry.toLowerCase().endsWith('.json')) continue;
            const fp = resolveConfinedPath('checkpoints', entry);
            if (!fp || !fs.existsSync(fp)) continue;
            const st = fs.statSync(fp);
            if (st.isFile()) {
              checkpoints.push({
                name: entry,
                isRoot: false,
                size: st.size,
                lastUpdated: st.mtimeMs,
                downloadUrl: `/api/local-backup/download/checkpoints/${encodeURIComponent(entry)}`,
                storage: 'local_disk',
              });
            }
          }
        }
      }

      let cloudListed = false;
      if (driveUrl) {
        const cloudRes = await forwardToGoogleAppsScript({
          targetUrl: driveUrl,
          action: 'aa_list_files',
          nocache: true,
        });
        if (cloudRes.status === 200 && Array.isArray(cloudRes.body?.files)) {
          cloudListed = true;
          for (const f of cloudRes.body.files) {
            const fname = String(f?.name || '');
            if (!fname.toLowerCase().endsWith('.json')) continue;
            if (checkpoints.some((c) => c.name === fname)) continue;
            const updatedMs = f?.lastUpdated ? Date.parse(String(f.lastUpdated)) || Date.now() : Date.now();
            checkpoints.push({
              name: fname,
              isRoot: fname === 'agenda_ativa_root.json',
              size: Number(f?.size || 0),
              lastUpdated: updatedMs,
              downloadUrl: `/api/local-backup/restore/checkpoints/${encodeURIComponent(fname)}`,
              storage: 'cloud',
            });
          }
        }
      }

      checkpoints.sort((a, b) => b.lastUpdated - a.lastUpdated);
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        success: true,
        storageMode: cloudListed ? 'cloud' : hasLocalDir ? 'local_disk' : 'memory_only',
        backupDir: cloudListed ? 'Google Drive (Agenda Ativa)' : 'local_backups/agenda_ativa',
        ephemeralDisabled: IS_SERVERLESS,
        checkpoints,
      });
    } catch (err: any) {
      return res.status(500).json({ status: 'error', message: err?.message || 'Erro ao listar backups.' });
    }
  }

  const restoreMatch = route.match(/^\/restore\/(root|checkpoints)\/([^/]+)$/);
  if (req.method === 'GET' && restoreMatch) {
    const scope = restoreMatch[1] as 'root' | 'checkpoints';
    const fileName = decodeURIComponent(restoreMatch[2]);
    const cleanName = path.basename(fileName.trim()).replace(/[^A-Za-z0-9._-]/g, '_');

    if (!IS_SERVERLESS) {
      const fp = resolveConfinedPath(scope, cleanName);
      if (fp && fs.existsSync(fp)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8'));
          res.setHeader('Cache-Control', 'no-store');
          return res.json({
            success: true,
            source: 'local_disk',
            fileName: path.basename(fp),
            database: parsed?.data && parsed.data.eventos ? parsed.data : parsed,
          });
        } catch (err: any) {
          return res.status(500).json({ status: 'error', message: err?.message || 'Erro ao ler checkpoint.' });
        }
      }
    }

    if (driveUrl && cleanName) {
      const cloudRes = await forwardToGoogleAppsScript({
        targetUrl: driveUrl,
        action: 'aa_get_file',
        fileName: cleanName,
        nocache: true,
      });
      if (cloudRes.status === 200 && (cloudRes.body as any)?.data) {
        const parsed: any = (cloudRes.body as any).data;
        res.setHeader('Cache-Control', 'no-store');
        return res.json({
          success: true,
          source: 'cloud',
          fileName: cleanName,
          database: parsed?.data && parsed.data.eventos ? parsed.data : parsed,
        });
      }
    }

    return res.status(404).json({ status: 'error', message: 'Checkpoint não encontrado.' });
  }

  const dlMatch = route.match(/^\/download\/(root|checkpoints|planilhas)\/([^/]+)$/);
  if (req.method === 'GET' && dlMatch) {
    if (IS_SERVERLESS) {
      return res.status(404).json({
        status: 'error',
        message: 'Downloads de disco temporário estão desativados em ambiente serverless. Restaure pelo Google Drive.',
      });
    }
    const scope = dlMatch[1] as 'root' | 'checkpoints' | 'planilhas';
    const fileName = decodeURIComponent(dlMatch[2]);
    const fp = resolveConfinedPath(scope, fileName);
    if (!fp || !fs.existsSync(fp)) {
      return res.status(404).json({ status: 'error', message: 'Arquivo não encontrado.' });
    }
    return res.download(fp, path.basename(fp));
  }

  return res.status(404).json({ status: 'error', message: 'Rota de backup não encontrada.' });
}
