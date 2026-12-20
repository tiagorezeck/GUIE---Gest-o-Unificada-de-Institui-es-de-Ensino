import fs from 'node:fs';
import path from 'node:path';
import { applySameOriginCors, verifyRequestSession } from '../_sessionUtils.js';

const LOCAL_BACKUP_BASE = path.resolve(
  process.env.VERCEL ? '/tmp' : process.cwd(),
  'local_backups',
  'agenda_ativa'
);

function ensureBackupDirs(): void {
  for (const sub of ['root', 'checkpoints', 'planilhas']) {
    fs.mkdirSync(path.join(LOCAL_BACKUP_BASE, sub), { recursive: true });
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
      message: 'Autenticação necessária para gerenciar backups locais.',
    });
  }

  const route = String(subpath || '/').replace(/\/+$/, '') || '/';

  if (req.method === 'POST' && route === '/save') {
    try {
      const { checkpointName, database, spreadsheets } = req.body || {};
      if (!database || typeof database !== 'object') {
        return res.status(400).json({ status: 'error', message: 'Dados do banco ausentes para backup local.' });
      }
      const rawCk =
        typeof checkpointName === 'string' && checkpointName.trim()
          ? checkpointName.trim()
          : `Checkpoint-${Date.now()}.json`;
      const safeCk = resolveConfinedPath('checkpoints', rawCk.endsWith('.json') ? rawCk : `${rawCk}.json`);
      const safeRoot = resolveConfinedPath('root', 'agenda_ativa_root.json');
      if (!safeCk || !safeRoot) {
        return res.status(400).json({ status: 'error', message: 'Nome de backup inválido.' });
      }
      ensureBackupDirs();
      const jsonContent = JSON.stringify(database, null, 2);
      fs.writeFileSync(safeRoot, jsonContent, 'utf-8');
      fs.writeFileSync(safeCk, jsonContent, 'utf-8');
      const files = ['agenda_ativa_root.json', `checkpoints/${path.basename(safeCk)}`];

      if (spreadsheets && typeof spreadsheets === 'object') {
        for (const [sheetName, content] of Object.entries(spreadsheets)) {
          if (typeof content !== 'string') continue;
          const safeSheet = resolveConfinedPath('planilhas', sheetName);
          if (!safeSheet) continue;
          fs.writeFileSync(safeSheet, content, 'utf-8');
          files.push(`planilhas/${path.basename(safeSheet)}`);
        }
      }

      return res.json({
        success: true,
        backupDir: 'local_backups/agenda_ativa',
        checkpointName: path.basename(safeCk),
        files,
      });
    } catch (err: any) {
      return res.status(500).json({ status: 'error', message: err?.message || 'Erro ao gravar backup local.' });
    }
  }

  if (req.method === 'GET' && route === '/list') {
    try {
      ensureBackupDirs();
      const checkpoints: Array<{
        name: string;
        isRoot: boolean;
        size: number;
        lastUpdated: number;
        downloadUrl: string;
      }> = [];
      const rootPath = resolveConfinedPath('root', 'agenda_ativa_root.json');
      if (rootPath && fs.existsSync(rootPath)) {
        const st = fs.statSync(rootPath);
        checkpoints.push({
          name: 'agenda_ativa_root.json',
          isRoot: true,
          size: st.size,
          lastUpdated: st.mtimeMs,
          downloadUrl: '/api/local-backup/download/root/agenda_ativa_root.json',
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
            });
          }
        }
      }
      checkpoints.sort((a, b) => b.lastUpdated - a.lastUpdated);
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ success: true, backupDir: 'local_backups/agenda_ativa', checkpoints });
    } catch (err: any) {
      return res.status(500).json({ status: 'error', message: err?.message || 'Erro ao listar backups.' });
    }
  }

  const restoreMatch = route.match(/^\/restore\/(root|checkpoints)\/([^/]+)$/);
  if (req.method === 'GET' && restoreMatch) {
    const scope = restoreMatch[1] as 'root' | 'checkpoints';
    const fileName = decodeURIComponent(restoreMatch[2]);
    const fp = resolveConfinedPath(scope, fileName);
    if (!fp || !fs.existsSync(fp)) {
      return res.status(404).json({ status: 'error', message: 'Checkpoint não encontrado.' });
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8'));
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        success: true,
        fileName: path.basename(fp),
        database: parsed?.data && parsed.data.eventos ? parsed.data : parsed,
      });
    } catch (err: any) {
      return res.status(500).json({ status: 'error', message: err?.message || 'Erro ao ler checkpoint.' });
    }
  }

  const dlMatch = route.match(/^\/download\/(root|checkpoints|planilhas)\/([^/]+)$/);
  if (req.method === 'GET' && dlMatch) {
    const scope = dlMatch[1] as 'root' | 'checkpoints' | 'planilhas';
    const fileName = decodeURIComponent(dlMatch[2]);
    const fp = resolveConfinedPath(scope, fileName);
    if (!fp || !fs.existsSync(fp)) {
      return res.status(404).json({ status: 'error', message: 'Arquivo não encontrado.' });
    }
    return res.download(fp, path.basename(fp));
  }

  return res.status(404).json({ status: 'error', message: 'Rota de backup local não encontrada.' });
}
