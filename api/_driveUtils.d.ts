export interface ServerDriveConfig {
  webappUrl: string;
  apiToken: string;
  autoSync: boolean;
  updatedAt?: string;
}

export interface GasUrlValidation {
  valid: boolean;
  normalizedUrl: string;
  deploymentId?: string;
  error?: string;
}

export function normalizeGasUrl(rawUrl: string): string;
export function validateGasUrl(rawUrl: string): GasUrlValidation;
export function readLocalServerConfig(): ServerDriveConfig;
export function writeLocalServerConfig(next: Partial<ServerDriveConfig>): {
  savedToFile: boolean;
  config: ServerDriveConfig;
};
export function resolveEffectiveServerConfig(): {
  webappUrl: string;
  apiToken: string;
  autoSync: boolean;
  source: 'env' | 'server-config' | 'none';
};
export function maskSecretUrl(url: string): string;
export function forwardToGoogleAppsScript(params: {
  targetUrl?: string;
  action?: string;
  data?: unknown;
  apiToken?: string;
  token?: string;
  fileName?: string;
  nocache?: boolean | string;
  extraBody?: Record<string, unknown>;
  authHeader?: string;
}): Promise<{ status: number; body: Record<string, unknown> }>;
