import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';
import { forwardToGoogleAppsScript, resolveEffectiveServerConfig } from '../_driveUtils.js';
import {
  applySameOriginCors,
  checkRateLimit,
  ensurePersistentSessionSigningKey,
  getClientIpAddress,
  verifyRequestSession,
  type VerifiedSessionClaims,
} from '../_sessionUtils.js';
import { isServerlessRuntime, type StorageMode } from '../_serverVault.js';

export const MANDATORY_CONSENT_TEXT =
  'Declaro que tive acesso ao conteúdo integral deste contrato, realizei sua leitura, compreendi suas condições e concordo livremente com todas as cláusulas, obrigações e disposições nele estabelecidas.';

export type GuieSignEmailStatus =
  | 'Aguardando envio'
  | 'Enviando'
  | 'Aceito pelo servidor'
  | 'Entregue'
  | 'Falha no envio'
  | 'Rejeitado';

export interface GuieSignEmailLog {
  id: string;
  recipientType: 'contratante' | 'escola';
  recipientName: string;
  recipientEmail: string;
  subject: string;
  status: GuieSignEmailStatus;
  attempts: number;
  lastAttemptAt?: string;
  serverMessageId?: string;
  serverResponse?: string;
  errorMessage?: string;
  deliveryConfirmedAt?: string;
}

interface StoredSession {
  token: string;
  operationId: string;
  contractId: string;
  contractNumber: string;
  documentVersion: number;
  contractSnapshot: Record<string, any>;
  status: 'pendente' | 'em_andamento' | 'cancelado' | 'expirado' | 'concluido';
  createdAt: string;
  expiresAt: string;
  stepReached: string;
  cancelledAt?: string;
  cancelReason?: string;
  hadPhotoBeforeCancel?: boolean;
  otp?: {
    codeHash: string;
    destinationMasked: string;
    sentAt: string;
    expiresAt: string;
    attempts: number;
    used: boolean;
    validatedAt?: string;
    messageId?: string;
  };
  result?: {
    verificationCode: string;
    certificateNumber: string;
    consentAccepted: boolean;
    consentAt: string;
    photoDataUrl?: string;
    photoCapturedAt?: string;
    photoAuthorizationText?: string;
    photoFailureReason?: string;
    signatureDataUrl: string;
    signatureCapturedAt: string;
    signerIp: string;
    signerDevice: string;
    completedAt: string;
    finalPdfHash?: string;
    emailLogs?: GuieSignEmailLog[];
    otpValidation?: {
      channel: 'email' | 'whatsapp' | 'admin_presencial';
      destinationMasked?: string;
      sentAt?: string;
      validatedAt?: string;
      valid: boolean;
      methodNote?: string;
    };
  };
}

interface StoredVerification {
  verificationCode: string;
  certificateNumber: string;
  operationId: string;
  contractId: string;
  contractNumber: string;
  documentVersion: number;
  signerName: string;
  signerCpfMasked: string;
  schoolName: string;
  schoolCnpj: string;
  signedAt: string;
  method: 'tablet' | 'qrcode';
  finalPdfHash: string;
  consentAt: string;
}

interface GuieSignDb {
  sessions: Record<string, StoredSession>;
  verifications: Record<string, StoredVerification>;
  audits: any[];
}

function getStorageFilePath(): string | null {
  if (isServerlessRuntime()) {
    return null;
  }
  const cwdBase = path.resolve(process.cwd(), '.data');
  const fileName = 'guie_sign_store.json';
  const candidate = path.resolve(cwdBase, fileName);
  if (!candidate.startsWith(cwdBase + path.sep)) {
    throw new Error('Invalid storage path.');
  }
  try {
    if (!fs.existsSync(cwdBase)) {
      fs.mkdirSync(cwdBase, { recursive: true });
    }
    return candidate;
  } catch {
    return null;
  }
}

let memoryFallbackDb: GuieSignDb | null = null;
const SESSION_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_EMAIL_ATTACHMENT_BASE64_LEN = 20 * 1024 * 1024; // ~15MB binary PDF

function loadLocalDb(): GuieSignDb {
  try {
    const file = getStorageFilePath();
    if (!file || !fs.existsSync(file)) {
      return memoryFallbackDb || { sessions: {}, verifications: {}, audits: [] };
    }
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      sessions: parsed.sessions || {},
      verifications: parsed.verifications || {},
      audits: Array.isArray(parsed.audits) ? parsed.audits : [],
    };
  } catch {
    return memoryFallbackDb || { sessions: {}, verifications: {}, audits: [] };
  }
}

function saveLocalDb(db: GuieSignDb): boolean {
  memoryFallbackDb = db;
  try {
    const file = getStorageFilePath();
    if (!file) return false;
    fs.writeFileSync(file, JSON.stringify(db, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

function mergeGuieSignDbs(local: GuieSignDb, cloud: GuieSignDb | null): GuieSignDb {
  if (!cloud) return local;
  const sessions: Record<string, StoredSession> = { ...(local.sessions || {}) };
  for (const [token, s] of Object.entries(cloud.sessions || {})) {
    const cur = sessions[token];
    if (!cur) {
      sessions[token] = s;
    } else {
      // Concluido/cancelado sempre vence pendente
      const rank = (st: string) =>
        st === 'concluido' ? 4 : st === 'cancelado' ? 3 : st === 'expirado' ? 2 : 1;
      if (rank(s.status) >= rank(cur.status)) {
        sessions[token] = s;
      }
    }
  }
  const verifications: Record<string, StoredVerification> = {
    ...(local.verifications || {}),
    ...(cloud.verifications || {}),
  };
  const auditMap = new Map<string, any>();
  for (const a of [...(local.audits || []), ...(cloud.audits || [])]) {
    if (a?.operationId) auditMap.set(a.operationId, a);
    else if (a?.id) auditMap.set(a.id, a);
  }
  const audits = Array.from(auditMap.values())
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')))
    .slice(0, 300);

  return { sessions, verifications, audits };
}

function pruneOldSessions(db: GuieSignDb): GuieSignDb {
  const cutoff = Date.now() - SESSION_RETENTION_MS;
  const prunedSessions: Record<string, StoredSession> = {};
  for (const [token, s] of Object.entries(db.sessions || {})) {
    const refTs = Date.parse(s.expiresAt || s.createdAt || '') || Date.now();
    if (s.status === 'concluido') {
      // Keep concluded session without giant duplicated photoDataUrl after 24h to keep cloud JSON lightweight
      const completedTs = Date.parse(s.result?.completedAt || s.createdAt || '') || Date.now();
      if (Date.now() - completedTs > 24 * 60 * 60 * 1000 && s.result?.photoDataUrl) {
        prunedSessions[token] = {
          ...s,
          result: { ...s.result, photoDataUrl: undefined },
        };
      } else if (refTs > cutoff) {
        prunedSessions[token] = s;
      }
    } else if (refTs > cutoff) {
      prunedSessions[token] = s;
    }
  }
  return {
    sessions: prunedSessions,
    verifications: db.verifications || {},
    audits: (db.audits || []).slice(0, 300),
  };
}

async function loadDbWithCloud(): Promise<{ db: GuieSignDb; cloudUrl: string }> {
  const local = loadLocalDb();
  const effective = resolveEffectiveServerConfig();
  const cloudUrl = effective.webappUrl || '';
  if (!cloudUrl) {
    return { db: local, cloudUrl: '' };
  }
  try {
    const res = await forwardToGoogleAppsScript({
      targetUrl: cloudUrl,
      action: 'get_guie_sign',
    });
    if (res.status === 200 && res.body?.store && typeof res.body.store === 'object') {
      const merged = mergeGuieSignDbs(local, res.body.store as GuieSignDb);
      saveLocalDb(merged);
      return { db: merged, cloudUrl };
    }
  } catch {
    // Graceful fallback to local/memory cache if Drive temporarily unreachable
  }
  return { db: local, cloudUrl };
}

async function persistDbWithCloud(
  db: GuieSignDb,
  cloudUrl: string
): Promise<{ cloudSynced: boolean; storageMode: StorageMode }> {
  const cleaned = pruneOldSessions(db);
  const savedLocal = saveLocalDb(cleaned);
  if (!cloudUrl) {
    return {
      cloudSynced: false,
      storageMode: savedLocal ? 'local_disk' : 'memory_only',
    };
  }
  try {
    const res = await forwardToGoogleAppsScript({
      targetUrl: cloudUrl,
      action: 'save_guie_sign',
      data: cleaned,
    });
    const ok = res.status === 200 && res.body?.status === 'success';
    return {
      cloudSynced: ok,
      storageMode: ok ? 'cloud' : savedLocal ? 'local_disk' : 'memory_only',
    };
  } catch {
    return {
      cloudSynced: false,
      storageMode: savedLocal ? 'local_disk' : 'memory_only',
    };
  }
}

export function escapeHtmlServer(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function maskCpfForPublic(cpf: string): string {
  const digits = String(cpf || '').replace(/\D/g, '');
  if (digits.length === 11) {
    return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
  }
  if (digits.length > 6) {
    return `${digits.slice(0, 2)}****${digits.slice(-2)}`;
  }
  return '***.***.***-**';
}

function maskEmail(email: string): string {
  const clean = String(email || '').trim();
  const [user, domain] = clean.split('@');
  if (!user || !domain) return '***';
  const visible = user.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(2, user.length - 2))}@${domain}`;
}

export function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || '587');
  const secure = String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true';
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const from = (process.env.SMTP_FROM || user || '').trim();

  if (!host || !user || !pass) {
    return null;
  }
  return { host, port, secure, user, pass, from };
}

function hashOtpCode(code: string, token: string): string {
  return crypto.createHash('sha256').update(`${token}:${code}`).digest('hex');
}

export function generateVerificationCode(): string {
  const hex = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `GUIE-SIGN-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

export function generateCertificateNumber(): string {
  const year = new Date().getFullYear();
  const hex = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CERT-${year}-${hex}`;
}

function getClientIp(req: any): string {
  const xff = req?.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req?.socket?.remoteAddress || req?.ip || '127.0.0.1';
}

export async function handleGuieSignRequest(
  action: string,
  payload: any,
  meta: { ip: string; userAgent: string; session?: VerifiedSessionClaims | null }
): Promise<{ status: number; body: any }> {
  const nowIso = new Date().toISOString();

  if (action === 'health') {
    const smtp = getSmtpConfig();
    const effective = resolveEffectiveServerConfig();
    return {
      status: 200,
      body: {
        ok: true,
        service: 'guie-sign',
        smtpConfigured: Boolean(smtp),
        cloudPersistenceConfigured: Boolean(effective.webappUrl),
        whatsappConfigured: false,
        clientIp: meta.ip,
        timestamp: nowIso,
      },
    };
  }

  // Ações que exigem sessão autenticada da equipe escolar
  if (['create_session', 'register_verification', 'send_emails'].includes(action)) {
    if (!meta.session) {
      return {
        status: 401,
        body: {
          ok: false,
          code: 'SESSION_EXPIRED',
          error: 'Sua sessão expirou. Faça login novamente para executar esta operação GUIE SIGN.',
        },
      };
    }
  }

  // Limite de taxa para ações públicas / sensíveis
  if (action === 'send_otp') {
    const rl = checkRateLimit(`gs-otp:${meta.ip}`, 10, 10 * 60 * 1000);
    if (!rl.allowed) {
      return { status: 429, body: { ok: false, error: `Muitos envios de código. Aguarde ${rl.retryAfterSec}s.` } };
    }
  } else if (action === 'verify_otp') {
    const rl = checkRateLimit(`gs-votp:${meta.ip}`, 20, 10 * 60 * 1000);
    if (!rl.allowed) {
      return { status: 429, body: { ok: false, error: `Muitas tentativas. Aguarde ${rl.retryAfterSec}s.` } };
    }
  } else if (action === 'verify_code') {
    const rl = checkRateLimit(`gs-vcode:${meta.ip}`, 40, 5 * 60 * 1000);
    if (!rl.allowed) {
      return { status: 429, body: { ok: false, error: `Muitas consultas. Aguarde ${rl.retryAfterSec}s.` } };
    }
  }

  const { db, cloudUrl } = await loadDbWithCloud();
  const saveDb = async (next: GuieSignDb) => persistDbWithCloud(next, cloudUrl);

  if (action === 'create_session') {
    const snap = payload?.contractSnapshot;
    if (!snap || !snap.id || !snap.contractNumber) {
      return { status: 400, body: { ok: false, error: 'Snapshot do contrato inválido.' } };
    }
    if (snap.isLockedSigned) {
      return {
        status: 409,
        body: { ok: false, error: 'Este contrato já foi assinado de forma definitiva e não aceita nova assinatura.' },
      };
    }

    // Cancela sessões pendentes anteriores do mesmo contrato para garantir uso único da nova sessão
    Object.values(db.sessions).forEach((s) => {
      if (s.contractId === snap.id && (s.status === 'pendente' || s.status === 'em_andamento')) {
        s.status = 'cancelado';
        s.cancelledAt = nowIso;
        s.cancelReason = 'Substituída por nova operação de assinatura iniciada no sistema.';
      }
    });

    const token = crypto.randomBytes(24).toString('hex');
    const operationId = payload?.operationId || `GS-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const ttlMinutes = Math.max(1, Math.min(60, Number(payload?.ttlMinutes || 15)));
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();

    const session: StoredSession = {
      token,
      operationId,
      contractId: snap.id,
      contractNumber: snap.contractNumber,
      documentVersion: Number(snap.documentVersion || 1),
      contractSnapshot: snap,
      status: 'pendente',
      createdAt: nowIso,
      expiresAt,
      stepReached: 'qr_gerado',
    };

    const sessionMethod: 'tablet' | 'qrcode' = payload?.method === 'tablet' ? 'tablet' : 'qrcode';
    db.sessions[token] = session;
    db.audits.unshift({
      id: `audit-${operationId}`,
      operationId,
      contractId: snap.id,
      contractNumber: snap.contractNumber,
      documentVersion: session.documentVersion,
      signerName: snap.signerName || snap.responsibleName || snap.studentName || '',
      signerCpf: snap.signerCpf || snap.responsibleCpf || snap.studentCpf || '',
      method: sessionMethod,
      status: 'iniciado',
      stepReached: sessionMethod === 'tablet' ? 'tablet_iniciado' : 'qr_gerado',
      signerIp: meta.ip,
      signerDevice: meta.userAgent,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    const persistence = await saveDb(db);

    return {
      status: 201,
      body: {
        ok: true,
        token,
        operationId,
        expiresAt,
        smtpConfigured: Boolean(getSmtpConfig()),
        persistence,
      },
    };
  }

  if (action === 'get_session') {
    const token = String(payload?.token || '').trim();
    if (!token || !db.sessions[token]) {
      return { status: 404, body: { ok: false, error: 'Sessão de assinatura não encontrada ou inválida.' } };
    }
    const session = db.sessions[token];
    if (session.status !== 'concluido' && session.status !== 'cancelado' && Date.now() > Date.parse(session.expiresAt)) {
      session.status = 'expirado';
      await saveDb(db);
    }

    return {
      status: 200,
      body: {
        ok: true,
        session: {
          token: session.token,
          operationId: session.operationId,
          contractId: session.contractId,
          contractNumber: session.contractNumber,
          documentVersion: session.documentVersion,
          status: session.status,
          createdAt: session.createdAt,
          expiresAt: session.expiresAt,
          stepReached: session.stepReached,
          contractSnapshot: session.contractSnapshot,
          otpValidated: Boolean(session.otp?.validatedAt),
          smtpConfigured: Boolean(getSmtpConfig()),
          clientIp: meta.ip,
        },
      },
    };
  }

  if (action === 'session_status') {
    const token = String(payload?.token || '').trim();
    const session = db.sessions[token];
    if (!session) {
      return { status: 404, body: { ok: false, error: 'Operação não encontrada.' } };
    }
    if (session.status !== 'concluido' && session.status !== 'cancelado' && Date.now() > Date.parse(session.expiresAt)) {
      session.status = 'expirado';
      await saveDb(db);
    }
    return {
      status: 200,
      body: {
        ok: true,
        status: session.status,
        stepReached: session.stepReached,
        cancelReason: session.cancelReason,
        result: session.status === 'concluido' ? session.result : undefined,
      },
    };
  }

  if (action === 'send_otp') {
    const token = String(payload?.token || '').trim();
    const session = db.sessions[token];
    if (!session) {
      return { status: 404, body: { ok: false, error: 'Operação não encontrada.' } };
    }
    if (session.status === 'concluido' || session.status === 'cancelado' || Date.now() > Date.parse(session.expiresAt)) {
      return { status: 409, body: { ok: false, error: 'Sessão encerrada ou expirada.' } };
    }

    const smtp = getSmtpConfig();
    if (!smtp) {
      return {
        status: 503,
        body: {
          ok: false,
          requiresExternalConfig: true,
          error:
            'Serviço real de envio (SMTP) não configurado no servidor. Não é permitido simular o envio do código OTP.',
        },
      };
    }

    const email = String(session.contractSnapshot?.signerEmail || payload?.email || '').trim();
    if (!email || !email.includes('@')) {
      return { status: 400, body: { ok: false, error: 'Contratante não possui e-mail válido cadastrado para envio do código.' } };
    }

    const rawCode = String(crypto.randomInt(100000, 1000000));
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.pass },
    });

    try {
      const info = await transporter.sendMail({
        from: smtp.from,
        to: email,
        subject: `Código de Verificação GUIE SIGN — Contrato ${session.contractNumber}`,
        html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="margin:0 0 8px;color:#0f172a;">GUIE SIGN — Confirmação de Identidade</h2>
          <p style="color:#475569;font-size:14px;">Olá, <strong>${escapeHtmlServer(session.contractSnapshot?.signerName || 'Contratante')}</strong>.</p>
          <p style="color:#475569;font-size:14px;">Use o código de uso único abaixo para validar a assinatura do contrato <strong>${escapeHtmlServer(session.contractNumber)}</strong>:</p>
          <div style="margin:18px 0;padding:16px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px;font-family:monospace;color:#0f172a;">${rawCode}</div>
          <p style="color:#64748b;font-size:12px;">Válido por 10 minutos • Operação ${escapeHtmlServer(session.operationId)}</p>
        </div>`,
      });

      session.otp = {
        codeHash: hashOtpCode(rawCode, token),
        destinationMasked: maskEmail(email),
        sentAt: nowIso,
        expiresAt: otpExpiresAt,
        attempts: 0,
        used: false,
        messageId: info.messageId,
      };
      session.stepReached = 'otp_enviado';
      await saveDb(db);

      return {
        status: 200,
        body: {
          ok: true,
          channel: 'email',
          destinationMasked: session.otp.destinationMasked,
          sentAt: nowIso,
          expiresAt: otpExpiresAt,
          messageId: info.messageId,
        },
      };
    } catch (err: any) {
      return {
        status: 502,
        body: {
          ok: false,
          error: `Falha ao enviar código por e-mail via SMTP: ${err?.message || 'Erro de comunicação'}`,
        },
      };
    }
  }

  if (action === 'verify_otp') {
    const token = String(payload?.token || '').trim();
    const code = String(payload?.code || '').trim();
    const session = db.sessions[token];
    if (!session || !session.otp) {
      return { status: 400, body: { ok: false, valid: false, error: 'Nenhum código OTP emitido para esta operação.' } };
    }
    if (session.otp.used) {
      return { status: 409, body: { ok: false, valid: false, error: 'Este código já foi utilizado anteriormente.' } };
    }
    if (Date.now() > Date.parse(session.otp.expiresAt)) {
      return { status: 410, body: { ok: false, valid: false, error: 'Código OTP expirado. Solicite um novo código.' } };
    }
    if (session.otp.attempts >= 5) {
      return { status: 429, body: { ok: false, valid: false, error: 'Limite de tentativas excedido.' } };
    }

    session.otp.attempts += 1;
    const expected = Buffer.from(session.otp.codeHash, 'hex');
    const provided = Buffer.from(hashOtpCode(code, token), 'hex');
    const match = expected.length === provided.length && crypto.timingSafeEqual(expected, provided);

    if (!match) {
      await saveDb(db);
      return { status: 400, body: { ok: false, valid: false, error: 'Código OTP inválido.' } };
    }

    session.otp.used = true;
    session.otp.validatedAt = nowIso;
    session.stepReached = 'otp_validado';
    await saveDb(db);

    return {
      status: 200,
      body: {
        ok: true,
        valid: true,
        validatedAt: nowIso,
        destinationMasked: session.otp.destinationMasked,
      },
    };
  }

  if (action === 'cancel_session') {
    const token = String(payload?.token || '').trim();
    const session = db.sessions[token];
    if (!session) {
      return { status: 404, body: { ok: false, error: 'Sessão não encontrada.' } };
    }
    if (session.status === 'concluido') {
      return { status: 409, body: { ok: false, error: 'Operação já concluída não pode ser cancelada.' } };
    }

    session.status = 'cancelado';
    session.cancelledAt = nowIso;
    session.cancelReason = String(payload?.reason || 'Operação cancelada pelo usuário antes da conclusão.');
    session.stepReached = String(payload?.stepReached || session.stepReached);
    session.hadPhotoBeforeCancel = Boolean(payload?.hadPhoto);

    const aIdx = db.audits.findIndex((a) => a.operationId === session.operationId);
    if (aIdx >= 0) {
      db.audits[aIdx] = {
        ...db.audits[aIdx],
        status: 'cancelado',
        stepReached: session.stepReached,
        failureOrCancelReason: session.cancelReason,
        photoCapturedAt: payload?.photoCapturedAt || db.audits[aIdx].photoCapturedAt,
        updatedAt: nowIso,
      };
    }
    await saveDb(db);

    return { status: 200, body: { ok: true, status: 'cancelado', cancelledAt: nowIso } };
  }

  if (action === 'complete_session') {
    const token = String(payload?.token || '').trim();
    const session = db.sessions[token];
    if (!session) {
      return { status: 404, body: { ok: false, error: 'Token de assinatura inválido ou inexistente.' } };
    }
    if (session.status === 'concluido') {
      return {
        status: 409,
        body: { ok: false, error: 'Este link/QR Code de uso único já foi utilizado para assinar o contrato.' },
      };
    }
    if (session.status === 'cancelado') {
      return { status: 409, body: { ok: false, error: 'Esta operação foi cancelada.' } };
    }
    if (Date.now() > Date.parse(session.expiresAt)) {
      session.status = 'expirado';
      await saveDb(db);
      return { status: 410, body: { ok: false, error: 'QR Code expirado. Gere um novo QR Code no computador.' } };
    }

    // Impede assinatura simultânea caso o mesmo contrato já tenha sido concluído por outro token
    const alreadySignedOther = Object.values(db.sessions).some(
      (s) => s.contractId === session.contractId && s.status === 'concluido' && s.token !== token
    );
    if (alreadySignedOther) {
      return {
        status: 409,
        body: { ok: false, error: 'Este contrato já possui assinatura concluída em outra operação.' },
      };
    }

    if (payload?.consentAccepted !== true || String(payload?.consentText || '').trim() !== MANDATORY_CONSENT_TEXT) {
      return {
        status: 400,
        body: { ok: false, error: 'A declaração obrigatória de concordância deve ser aceita integralmente.' },
      };
    }

    const hasPhoto = Boolean(payload?.photoDataUrl);
    const hasPhotoException = Boolean(String(payload?.photoFailureReason || '').trim());
    if (!hasPhoto && !hasPhotoException) {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'É obrigatório capturar a selfie pela câmera frontal ou registrar o motivo técnico da indisponibilidade.',
        },
      };
    }

    if (!payload?.signatureDataUrl || !String(payload.signatureDataUrl).startsWith('data:image/')) {
      return {
        status: 400,
        body: { ok: false, error: 'Assinatura manuscrita obrigatória não informada.' },
      };
    }

    const verificationCode = payload?.verificationCode || generateVerificationCode();
    const certificateNumber = payload?.certificateNumber || generateCertificateNumber();
    const completedAt = nowIso;

    const completedResult: NonNullable<StoredSession['result']> = {
      verificationCode,
      certificateNumber,
      consentAccepted: true,
      consentAt: payload?.consentAt || nowIso,
      photoDataUrl: payload?.photoDataUrl || undefined,
      photoCapturedAt: payload?.photoCapturedAt || (hasPhoto ? nowIso : undefined),
      photoAuthorizationText: payload?.photoAuthorizationText || undefined,
      photoFailureReason: payload?.photoFailureReason || undefined,
      signatureDataUrl: payload.signatureDataUrl,
      signatureCapturedAt: payload?.signatureCapturedAt || nowIso,
      signerIp: meta.ip,
      signerDevice: String(payload?.signerDevice || meta.userAgent),
      completedAt,
      finalPdfHash: payload?.finalPdfHash,
      otpValidation: session.otp?.validatedAt
        ? {
            channel: 'email',
            destinationMasked: session.otp.destinationMasked,
            sentAt: session.otp.sentAt,
            validatedAt: session.otp.validatedAt,
            valid: true,
          }
        : undefined,
    };

    session.status = 'concluido';
    session.stepReached = 'concluido';
    session.result = completedResult;

    const snap = session.contractSnapshot;
    db.verifications[verificationCode] = {
      verificationCode,
      certificateNumber,
      operationId: session.operationId,
      contractId: session.contractId,
      contractNumber: session.contractNumber,
      documentVersion: session.documentVersion,
      signerName: snap?.signerName || snap?.studentName || 'Contratante',
      signerCpfMasked: maskCpfForPublic(snap?.signerCpf || snap?.studentCpf || ''),
      schoolName: snap?.schoolInfo?.name || 'Instituição de Ensino',
      schoolCnpj: snap?.schoolInfo?.cnpj || '',
      signedAt: completedAt,
      method: payload?.method === 'tablet' ? 'tablet' : 'qrcode',
      finalPdfHash: String(payload?.finalPdfHash || ''),
      consentAt: completedResult.consentAt,
    };

    const aIdx = db.audits.findIndex((a) => a.operationId === session.operationId);
    if (aIdx >= 0) {
      db.audits[aIdx] = {
        ...db.audits[aIdx],
        status: 'concluido',
        stepReached: 'concluido',
        consentAt: completedResult.consentAt,
        otpValidatedAt: session.otp?.validatedAt,
        photoCapturedAt: completedResult.photoCapturedAt,
        signatureCapturedAt: completedResult.signatureCapturedAt,
        signerIp: meta.ip,
        signerDevice: completedResult.signerDevice,
        verificationCode,
        certificateNumber,
        finalPdfHash: payload?.finalPdfHash,
        updatedAt: completedAt,
      };
    }

    const persistence = await saveDb(db);
    return {
      status: 200,
      body: {
        ok: true,
        status: 'concluido',
        operationId: session.operationId,
        result: completedResult,
        persistence,
      },
    };
  }

  if (action === 'register_verification') {
    const vCode = String(payload?.verificationCode || '').trim();
    if (!vCode || !payload?.contractId || !payload?.finalPdfHash) {
      return { status: 400, body: { ok: false, error: 'Dados insuficientes para registrar comprovação.' } };
    }

    const record: StoredVerification = {
      verificationCode: vCode,
      certificateNumber: String(payload?.certificateNumber || generateCertificateNumber()),
      operationId: String(payload?.operationId || `GS-${Date.now()}`),
      contractId: String(payload.contractId),
      contractNumber: String(payload?.contractNumber || ''),
      documentVersion: Number(payload?.documentVersion || 1),
      signerName: String(payload?.signerName || ''),
      signerCpfMasked: maskCpfForPublic(String(payload?.signerCpf || '')),
      schoolName: String(payload?.schoolName || ''),
      schoolCnpj: String(payload?.schoolCnpj || ''),
      signedAt: String(payload?.signedAt || nowIso),
      method: payload?.method === 'qrcode' ? 'qrcode' : 'tablet',
      finalPdfHash: String(payload.finalPdfHash),
      consentAt: String(payload?.consentAt || nowIso),
    };

    db.verifications[vCode] = record;

    // Atualiza hash na sessão QR correspondente se existir
    if (payload?.token && db.sessions[payload.token]?.result) {
      db.sessions[payload.token].result!.finalPdfHash = record.finalPdfHash;
      db.sessions[payload.token].result!.verificationCode = vCode;
      db.sessions[payload.token].result!.certificateNumber = record.certificateNumber;
    }

    const persistence = await saveDb(db);
    return { status: 200, body: { ok: true, verification: record, persistence } };
  }

  if (action === 'verify_code') {
    const code = String(payload?.code || '').trim().toUpperCase();
    if (!code) {
      return { status: 400, body: { ok: false, valid: false, error: 'Informe o código de verificação GUIE SIGN.' } };
    }
    const found = db.verifications[code];
    if (!found) {
      return { status: 404, body: { ok: false, valid: false, error: 'Código de verificação não localizado.' } };
    }

    return {
      status: 200,
      body: {
        ok: true,
        valid: true,
        verification: found,
        disclaimer:
          'Autenticação técnica emitida pelo módulo GUIE SIGN. Comprova integridade do PDF (SHA-256) e registros da operação de assinatura eletrônica; não substitui certificado ICP-Brasil quando exigido por lei específica.',
      },
    };
  }

  if (action === 'send_emails') {
    const contractNumber = String(payload?.contractNumber || '');
    const verificationCode = String(payload?.verificationCode || '');
    const certificateNumber = String(payload?.certificateNumber || '');
    const signerName = String(payload?.signerName || 'Contratante');
    const signerEmail = String(payload?.signerEmail || '').trim();
    const schoolName = String(payload?.schoolName || 'Instituição de Ensino');
    const schoolEmail = String(payload?.schoolEmail || '').trim();
    const finalPdfHash = String(payload?.finalPdfHash || '');
    const contractPdfBase64 = String(payload?.contractPdfBase64 || '');
    const certificatePdfBase64 = String(payload?.certificatePdfBase64 || '');
    const prevAttemptsMap: Record<string, number> = payload?.previousAttempts || {};

    const targets: Array<{ type: 'contratante' | 'escola'; name: string; email: string }> = [
      { type: 'contratante', name: signerName, email: signerEmail },
      { type: 'escola', name: schoolName, email: schoolEmail },
    ];

    const smtp = getSmtpConfig();
    const subject = `Contrato Assinado ${contractNumber} — Cópia & Certificado GUIE SIGN (${verificationCode})`;

    const attachments: Array<{ filename: string; content: Buffer; contentType: string }> = [];
    if (contractPdfBase64) {
      if (contractPdfBase64.length > MAX_EMAIL_ATTACHMENT_BASE64_LEN) {
        return { status: 413, body: { ok: false, error: 'PDF do contrato excede o limite máximo de 15 MB para envio por e-mail.' } };
      }
      attachments.push({
        filename: `Contrato_${contractNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}_Assinado.pdf`,
        content: Buffer.from(contractPdfBase64, 'base64'),
        contentType: 'application/pdf',
      });
    }
    if (certificatePdfBase64) {
      if (certificatePdfBase64.length > MAX_EMAIL_ATTACHMENT_BASE64_LEN) {
        return { status: 413, body: { ok: false, error: 'PDF do certificado excede o limite máximo de 15 MB para envio por e-mail.' } };
      }
      attachments.push({
        filename: `Certificado_GUIE_SIGN_${verificationCode}.pdf`,
        content: Buffer.from(certificatePdfBase64, 'base64'),
        contentType: 'application/pdf',
      });
    }

    if (!smtp) {
      const emailLogs: GuieSignEmailLog[] = targets.map((t) => ({
        id: `mail-${t.type}-${Date.now()}`,
        recipientType: t.type,
        recipientName: t.name,
        recipientEmail: t.email || 'Não informado',
        subject,
        status: 'Falha no envio',
        attempts: (prevAttemptsMap[t.type] || 0) + 1,
        lastAttemptAt: nowIso,
        errorMessage: t.email
          ? 'Servidor SMTP não configurado (SMTP_HOST, SMTP_USER, SMTP_PASS ausentes no ambiente). Nenhum e-mail simulado foi gerado.'
          : 'Endereço de e-mail do destinatário não cadastrado.',
      }));
      return {
        status: 200,
        body: {
          ok: false,
          requiresExternalConfig: true,
          emailLogs,
        },
      };
    }

    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.pass },
    });

    const emailLogs: GuieSignEmailLog[] = [];
    for (const target of targets) {
      const attemptCount = (prevAttemptsMap[target.type] || 0) + 1;
      if (!target.email || !target.email.includes('@')) {
        emailLogs.push({
          id: `mail-${target.type}-${Date.now()}`,
          recipientType: target.type,
          recipientName: target.name,
          recipientEmail: target.email || 'Não informado',
          subject,
          status: 'Falha no envio',
          attempts: attemptCount,
          lastAttemptAt: nowIso,
          errorMessage: 'E-mail do destinatário não cadastrado ou inválido.',
        });
        continue;
      }

      try {
        const info = await transporter.sendMail({
          from: smtp.from,
          to: target.email,
          subject,
          attachments,
          html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
            <h2 style="margin:0 0 8px;color:#0f172a;">Documento Assinado Eletronicamente — GUIE SIGN</h2>
            <p style="color:#334155;font-size:14px;">Prezado(a) <strong>${escapeHtmlServer(target.name)}</strong>,</p>
            <p style="color:#334155;font-size:14px;">Seguem anexos o <strong>Contrato ${escapeHtmlServer(contractNumber)}</strong> assinado e o respectivo <strong>Certificado de Comprovação (${escapeHtmlServer(certificateNumber)})</strong>.</p>
            <div style="margin:16px 0;padding:14px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;color:#0f172a;">
              <div><strong>Código de Verificação:</strong> <span style="font-family:monospace;">${escapeHtmlServer(verificationCode)}</span></div>
              <div style="margin-top:4px;"><strong>Hash SHA-256 do PDF Final:</strong> <span style="font-family:monospace;word-break:break-all;">${escapeHtmlServer(finalPdfHash)}</span></div>
              <div style="margin-top:4px;"><strong>Instituição:</strong> ${escapeHtmlServer(schoolName)}</div>
            </div>
            <p style="color:#64748b;font-size:11px;">Este envio preserva o código de verificação original da assinatura.</p>
          </div>`,
        });

        const isRejected = Array.isArray(info.rejected) && info.rejected.length > 0 && (!info.accepted || info.accepted.length === 0);
        emailLogs.push({
          id: `mail-${target.type}-${Date.now()}`,
          recipientType: target.type,
          recipientName: target.name,
          recipientEmail: target.email,
          subject,
          status: isRejected ? 'Rejeitado' : 'Aceito pelo servidor',
          attempts: attemptCount,
          lastAttemptAt: nowIso,
          serverMessageId: info.messageId,
          serverResponse: typeof info.response === 'string' ? info.response : undefined,
          errorMessage: isRejected ? `Destinatário rejeitado pelo servidor SMTP: ${info.rejected.join(', ')}` : undefined,
        });
      } catch (err: any) {
        emailLogs.push({
          id: `mail-${target.type}-${Date.now()}`,
          recipientType: target.type,
          recipientName: target.name,
          recipientEmail: target.email,
          subject,
          status: 'Falha no envio',
          attempts: attemptCount,
          lastAttemptAt: nowIso,
          errorMessage: err?.message || 'Falha no transporte SMTP.',
        });
      }
    }

    return {
      status: 200,
      body: {
        ok: emailLogs.every((l) => l.status === 'Aceito pelo servidor'),
        emailLogs,
      },
    };
  }

  return { status: 400, body: { ok: false, error: `Ação desconhecida: ${action}` } };
}

export default async function handler(req: any, res: any) {
  const originAllowed = applySameOriginCors(req, res, 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') {
    return res.status(originAllowed ? 204 : 403).end();
  }
  if (!originAllowed) {
    return res.status(403).json({ ok: false, error: 'Origem não autorizada.' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const action = String(req.query?.action || body?.action || '').trim();
  const payload = req.method === 'GET' ? req.query : body;
  await ensurePersistentSessionSigningKey();
  const session = verifyRequestSession(req);

  try {
    const result = await handleGuieSignRequest(action, payload, {
      ip: getClientIpAddress(req) || getClientIp(req),
      userAgent: String(req.headers?.['user-agent'] || 'Desconhecido'),
      session,
    });
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Erro interno no módulo GUIE SIGN.',
    });
  }
}
