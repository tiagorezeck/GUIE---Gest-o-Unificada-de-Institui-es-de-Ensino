export type SessionRole =
  | 'master'
  | 'socio'
  | 'diretor'
  | 'secretaria'
  | 'comercial'
  | 'marketing'
  | 'professor'
  | 'instrutor'
  | 'limpeza'
  | 'freelancer'
  | 'aluno'
  | 'familia';

export interface VerifiedSessionClaims {
  sub: string;
  email: string;
  role: SessionRole;
  exp: number;
}

export const SESSION_COOKIE_NAME: string;
export const SESSION_HEADER_NAME: string;
export const SESSION_SECRET_CRED_KEY: string;
export function getSessionSigningKey(): string;
export function resolveTargetUrlFromRequest(req: any, explicitCandidate?: string): string | undefined;
export function resolveApiTokenFromRequest(req: any, explicitCandidate?: string): string | undefined;
export function ensurePersistentSessionSigningKey(
  candidateTargetUrl?: string,
  candidateApiToken?: string
): Promise<string>;
export function timingSafeEqualStr(a: string, b: string): boolean;
export function parseCookieHeader(cookieHeader?: string): Record<string, string>;
export function extractAllSessionTokens(req: any): Array<{ token: string; viaCookie: boolean }>;
export function extractSessionToken(req: any): { token: string; viaCookie: boolean };
export function verifySignedSessionToken(token: string): VerifiedSessionClaims | null;
export function verifyRequestSession(req: any): VerifiedSessionClaims | null;
export function getRequestHost(req: any): string;
export function isSameOriginRequest(req: any): boolean;
export function applySameOriginCors(req: any, res: any, methods?: string): boolean;
export function getClientIpAddress(req: any): string;
export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number };
