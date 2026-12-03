/**
 * Configuração global do motor Google Apps Script / Drive / Sheets (padrão Agenda-Ativa).
 * Em produção multi-dispositivo (Vercel), defina GAS_WEBAPP_URL e DRIVE_API_SECRET
 * nas variáveis de ambiente para hidratação automática via /api/runtime-config e /api/drive-proxy.
 */
export const GLOBAL_GAS_CONFIG = {
  WEBAPP_URL:
    (typeof import.meta !== 'undefined' &&
      ((import.meta as any).env?.VITE_GAS_WEBAPP_URL ||
        (import.meta as any).env?.VITE_APPS_SCRIPT_URL)) ||
    '',
  API_TOKEN: '',
  AUTO_SYNC: true,
};
