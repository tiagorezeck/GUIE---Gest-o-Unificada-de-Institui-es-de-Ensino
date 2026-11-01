export interface DriveEngineConfig {
  webappUrl: string;
  apiToken?: string;
  autoSync: boolean;
  syncStatus?: 'connected' | 'syncing' | 'error' | 'disconnected';
  lastSyncTimestamp?: number;
  lastMessage?: string;
}

const CONFIG_KEY = 'guie_drive_engine_config_v2';

export function getDriveConfig(): DriveEngineConfig {
  try {
    const saved = localStorage.getItem(CONFIG_KEY);
    if (saved) return JSON.parse(saved);
  } catch {
    // ignore
  }
  return {
    webappUrl: '',
    apiToken: '',
    autoSync: false,
    syncStatus: 'disconnected',
  };
}

export function saveDriveConfig(config: Partial<DriveEngineConfig>): DriveEngineConfig {
  const current = getDriveConfig();
  const updated = { ...current, ...config };
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to save drive config', e);
  }
  return updated;
}

export const executeDriveRequest = async (payload: {
  targetUrl: string;
  action: string;
  data?: any;
  apiToken?: string;
  fileName?: string;
}) => {
  if (!payload.targetUrl || !payload.targetUrl.trim()) {
    throw new Error('URL do WebApp Google Apps Script não configurada.');
  }

  const res = await fetch('/api/drive-proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro na comunicação HTTP (${res.status}): ${errText}`);
  }

  const data = await res.json();
  if (data.status === 'error' || data.status === 'unauthorized') {
    throw new Error(data.message || 'Falha na comunicação com o Google Drive / Apps Script.');
  }
  return data;
};

// 1. Testar Conexão / Ping
export const testDriveConnection = async (url: string, token?: string) => {
  return executeDriveRequest({ targetUrl: url, action: 'ping', apiToken: token });
};

// 2. Sincronizar / Salvar no Google Drive e Sheets
export const pushToGoogleDrive = async (url: string, dbData: any, token?: string) => {
  return executeDriveRequest({ targetUrl: url, action: 'save', data: dbData, apiToken: token });
};

// 3. Puxar dados da Nuvem
export const fetchFromGoogleDrive = async (url: string, token?: string) => {
  return executeDriveRequest({ targetUrl: url, action: 'get', apiToken: token });
};

// 4. Listar arquivos e checkpoints do Drive
export const listDriveFiles = async (url: string, token?: string) => {
  return executeDriveRequest({ targetUrl: url, action: 'list_files', apiToken: token });
};

// 5. Criar Checkpoint Manual no Drive
export const createDriveCheckpoint = async (url: string, dbData: any, token?: string) => {
  return executeDriveRequest({ targetUrl: url, action: 'create_checkpoint', data: dbData, apiToken: token });
};

// 6. Restaurar Checkpoint como Root
export const restoreDriveCheckpoint = async (url: string, fileName: string, token?: string) => {
  return executeDriveRequest({ targetUrl: url, action: 'set_as_root', fileName, apiToken: token });
};
