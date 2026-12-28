import {
  forwardToGoogleAppsScript,
  resolveEffectiveServerConfig,
} from './_driveUtils.js';

export const VAULT_KEY_PASSKEYS = '__passkeys_v1';
export const VAULT_KEY_DEVICE_TOKENS = '__device_tokens_v1';
export const VAULT_KEY_SESSION_SECRET = '__session_signing_secret_v1';
export const VAULT_KEY_WHATSAPP_CONFIG = '__whatsapp_config_v1';
export const VAULT_KEY_WHATSAPP_PENDING = '__whatsapp_pending_queue_v1';

const AUTH_MANAGED_KEYS = new Set([
  VAULT_KEY_PASSKEYS,
  VAULT_KEY_DEVICE_TOKENS,
  VAULT_KEY_SESSION_SECRET,
]);

export type StorageMode = 'cloud' | 'local_disk' | 'memory_only';

export function isServerlessRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.NETLIFY
  );
}

/**
 * Extrai apenas chaves de servidor reservadas (prefixo "__") que não são gerenciadas
 * diretamente pelo módulo de autenticação, evitando que uma gravação de auth apague
 * configurações de outros módulos (ex.: WhatsApp, filas pendentes, biometria futura).
 */
export function extractExtraVaultKeys(
  rawCreds: Record<string, any> | null | undefined
): Record<string, any> {
  const out: Record<string, any> = {};
  if (!rawCreds || typeof rawCreds !== 'object') return out;
  for (const [k, v] of Object.entries(rawCreds)) {
    if (k.startsWith('__') && !AUTH_MANAGED_KEYS.has(k)) {
      out[k] = v;
    }
  }
  return out;
}

export async function readAllServerVaultEntries(options?: {
  targetUrl?: string;
  apiToken?: string;
}): Promise<{
  ok: boolean;
  cloudConfigured: boolean;
  driveUrl: string;
  entries: Record<string, any>;
}> {
  const effective = resolveEffectiveServerConfig();
  const driveUrl = String(options?.targetUrl || effective.webappUrl || '').trim();
  if (!driveUrl) {
    return { ok: false, cloudConfigured: false, driveUrl: '', entries: {} };
  }

  try {
    const res = await forwardToGoogleAppsScript({
      targetUrl: driveUrl,
      apiToken: options?.apiToken,
      action: 'get_credentials',
    });
    if (
      res.status === 200 &&
      res.body?.credentials &&
      typeof res.body.credentials === 'object'
    ) {
      return {
        ok: true,
        cloudConfigured: true,
        driveUrl,
        entries: { ...(res.body.credentials as Record<string, any>) },
      };
    }
    return { ok: false, cloudConfigured: true, driveUrl, entries: {} };
  } catch {
    return { ok: false, cloudConfigured: true, driveUrl, entries: {} };
  }
}

export async function readServerVaultKey<T>(
  key: string,
  options?: { targetUrl?: string; apiToken?: string }
): Promise<{
  ok: boolean;
  cloudConfigured: boolean;
  found: boolean;
  value: T | null;
}> {
  const res = await readAllServerVaultEntries(options);
  if (!res.ok) {
    return {
      ok: false,
      cloudConfigured: res.cloudConfigured,
      found: false,
      value: null,
    };
  }
  if (!Object.prototype.hasOwnProperty.call(res.entries, key)) {
    return {
      ok: true,
      cloudConfigured: true,
      found: false,
      value: null,
    };
  }
  return {
    ok: true,
    cloudConfigured: true,
    found: true,
    value: res.entries[key] as T,
  };
}

/**
 * Grava uma única chave no cofre privado do Google Drive (AUTH_CREDENTIALS_FILE)
 * realizando read-modify-write para nunca sobrescrever credenciais, passkeys,
 * tokens de sessão ou dados de outros módulos.
 */
export async function writeServerVaultKey<T>(
  key: string,
  value: T,
  options?: { targetUrl?: string; apiToken?: string }
): Promise<{
  persistedToCloud: boolean;
  cloudConfigured: boolean;
  error?: string;
}> {
  const effective = resolveEffectiveServerConfig();
  const driveUrl = String(options?.targetUrl || effective.webappUrl || '').trim();
  if (!driveUrl) {
    return {
      persistedToCloud: false,
      cloudConfigured: false,
      error: 'Google Drive (GAS_WEBAPP_URL) não configurado neste servidor.',
    };
  }

  try {
    const existing = await readAllServerVaultEntries({
      targetUrl: driveUrl,
      apiToken: options?.apiToken,
    });
    if (!existing.ok) {
      return {
        persistedToCloud: false,
        cloudConfigured: true,
        error: 'Não foi possível ler o cofre atual no Google Drive antes de atualizar.',
      };
    }

    const nextPayload: Record<string, any> = {
      ...existing.entries,
      [key]: value,
    };

    const saveRes = await forwardToGoogleAppsScript({
      targetUrl: driveUrl,
      apiToken: options?.apiToken,
      action: 'save_credentials',
      data: nextPayload,
    });

    const ok = saveRes.status === 200 && (saveRes.body as any)?.status === 'success';
    return {
      persistedToCloud: ok,
      cloudConfigured: true,
      ...(ok ? {} : { error: String((saveRes.body as any)?.message || 'Falha ao salvar no Google Drive.') }),
    };
  } catch (err: any) {
    return {
      persistedToCloud: false,
      cloudConfigured: true,
      error: err?.message || 'Erro de comunicação com o Google Drive.',
    };
  }
}
