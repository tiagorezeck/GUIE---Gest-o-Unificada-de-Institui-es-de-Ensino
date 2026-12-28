import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import {
  applySameOriginCors,
  checkRateLimit,
  ensurePersistentSessionSigningKey,
  getClientIpAddress,
  verifyRequestSession,
} from '../_sessionUtils.js';
import {
  readServerVaultKey,
  VAULT_KEY_WHATSAPP_CONFIG,
  VAULT_KEY_WHATSAPP_PENDING,
  writeServerVaultKey,
} from '../_serverVault.js';

interface RecipientItem {
  name: string;
  contact: string;
}

interface PendingWhatsAppRecord {
  id: string;
  phone: string;
  leadName?: string;
  text: string;
  reason: string;
  idempotencyKey?: string;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

interface SendResultItem {
  name: string;
  contact: string;
  status: 'Enviado' | 'Na fila' | 'Falha';
  messageId?: string;
  error?: string;
}

const MAX_BATCH_RECIPIENTS = 50;

function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || '587');
  const secure = String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true';
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const from = (process.env.SMTP_FROM || user || '').trim();
  if (!host || !user || !pass) return null;
  return { host, port, secure, user, pass, from };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function normalizePhone(raw: string): string {
  let digits = String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length === 10 || digits.length === 11) {
    digits = `55${digits}`;
  }
  return digits;
}

function isBlockedPrivateHost(hostname: string, allowLocalDev: boolean): boolean {
  const host = hostname.toLowerCase();
  if (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host === 'metadata.goog' ||
    host.startsWith('169.254.')
  ) {
    return true;
  }
  if (allowLocalDev) return false;
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  );
}

async function resolveWhatsAppEngineUrl(): Promise<string> {
  const envUrl = (process.env.WHATSAPP_ENGINE_URL || '').trim();
  let candidate = envUrl;
  if (!candidate) {
    const stored = await readServerVaultKey<{ engineUrl?: string }>(VAULT_KEY_WHATSAPP_CONFIG);
    if (stored.ok && stored.found && stored.value?.engineUrl) {
      candidate = String(stored.value.engineUrl).trim();
    }
  }
  if (!candidate) return '';
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    const allowLocal =
      process.env.ALLOW_LOCAL_WHATSAPP_ENGINE === 'true' ||
      process.env.NODE_ENV !== 'production';
    if (isBlockedPrivateHost(parsed.hostname, allowLocal)) return '';
    return candidate.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

async function sendToWhatsAppEngine(params: {
  engineUrl: string;
  phone: string;
  text: string;
  leadName?: string;
  idempotencyKey?: string;
}): Promise<{ ok: boolean; offline?: boolean; messageId?: string; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  const secret = (process.env.WHATSAPP_ENGINE_SECRET || '').trim();
  try {
    const res = await fetch(`${params.engineUrl}/send`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(secret ? { 'x-whatsapp-secret': secret } : {}),
      },
      body: JSON.stringify({
        phone: params.phone,
        text: params.text,
        origin: 'automation',
        leadName: params.leadName,
        idempotencyKey: params.idempotencyKey,
      }),
    });
    clearTimeout(timer);
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (res.ok && data?.ok !== false) {
      return {
        ok: true,
        messageId: typeof data?.messageId === 'string' ? data.messageId : undefined,
      };
    }
    return {
      ok: false,
      offline: res.status === 502 || res.status === 503 || res.status === 504,
      error: String(data?.error || `Falha HTTP ${res.status} no motor WhatsApp.`),
    };
  } catch (err: any) {
    clearTimeout(timer);
    return {
      ok: false,
      offline: true,
      error: err?.name === 'AbortError' ? 'Tempo limite esgotado ao contactar motor WhatsApp.' : err?.message || 'Motor WhatsApp indisponível.',
    };
  }
}

async function enqueueWhatsAppBatch(items: PendingWhatsAppRecord[]): Promise<void> {
  if (items.length === 0) return;
  const current = await readServerVaultKey<PendingWhatsAppRecord[]>(VAULT_KEY_WHATSAPP_PENDING);
  const existing = Array.isArray(current.value) ? current.value : [];
  const merged = [...existing, ...items].slice(-200);
  await writeServerVaultKey(VAULT_KEY_WHATSAPP_PENDING, merged);
}

export default async function handler(req: any, res: any) {
  const originAllowed = applySameOriginCors(req, res, 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') {
    return res.status(originAllowed ? 204 : 403).end();
  }
  if (!originAllowed) {
    return res.status(403).json({ ok: false, error: 'Origem não autorizada.' });
  }

  await ensurePersistentSessionSigningKey();
  const session = verifyRequestSession(req);
  if (!session) {
    return res.status(401).json({
      ok: false,
      code: 'SESSION_EXPIRED',
      error: 'Autenticação necessária para enviar comunicações.',
    });
  }

  const method = String(req.method || 'GET').toUpperCase();
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const action = String(req.query?.action || body?.action || (method === 'GET' ? 'status' : 'send')).trim();

  if (method === 'GET' && action === 'status') {
    const smtp = getSmtpConfig();
    const waUrl = await resolveWhatsAppEngineUrl();
    return res.status(200).json({
      ok: true,
      smtpConfigured: Boolean(smtp),
      whatsappConfigured: Boolean(waUrl),
    });
  }

  if (method === 'POST' && action === 'send') {
    const ip = getClientIpAddress(req);
    const rl = checkRateLimit(`notif-send:${session.sub || ip}`, 30, 5 * 60 * 1000);
    if (!rl.allowed) {
      return res.status(429).json({
        ok: false,
        error: `Muitos disparos em pouco tempo. Aguarde ${rl.retryAfterSec}s.`,
      });
    }

    const channel = body.channel === 'Email' ? 'Email' : body.channel === 'WhatsApp' ? 'WhatsApp' : null;
    const message = String(body.message || '').trim().slice(0, 4000);
    const subject = String(body.subject || 'Comunicado Escolar').trim().slice(0, 180);
    const schoolName = String(body.schoolName || 'GUIE').trim().slice(0, 120);
    const queueIfOffline = body.queueIfOffline !== false;

    if (!channel || !message) {
      return res.status(400).json({
        ok: false,
        error: 'Informe canal (WhatsApp ou Email) e texto da mensagem.',
      });
    }

    const rawList: RecipientItem[] = Array.isArray(body.recipients)
      ? body.recipients
      : body.recipientContact
      ? [{ name: String(body.recipientName || 'Destinatário'), contact: String(body.recipientContact) }]
      : [];

    const seen = new Set<string>();
    const recipients: RecipientItem[] = [];
    for (const r of rawList) {
      const contact = String(r?.contact || '').trim();
      const name = String(r?.name || 'Destinatário').trim().slice(0, 120);
      if (!contact) continue;
      const dedupeKey = channel === 'Email' ? contact.toLowerCase() : normalizePhone(contact);
      if (!dedupeKey || seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      recipients.push({ name, contact });
      if (recipients.length >= MAX_BATCH_RECIPIENTS) break;
    }

    if (recipients.length === 0) {
      return res.status(400).json({
        ok: false,
        error:
          channel === 'Email'
            ? 'Nenhum e-mail válido foi encontrado para os destinatários selecionados.'
            : 'Nenhum telefone/WhatsApp válido foi encontrado para os destinatários selecionados.',
      });
    }

    if (channel === 'Email') {
      const smtp = getSmtpConfig();
      if (!smtp) {
        return res.status(200).json({
          ok: false,
          requiresExternalConfig: true,
          channel: 'Email',
          sentCount: 0,
          queuedCount: 0,
          failedCount: recipients.length,
          results: recipients.map((r) => ({
            name: r.name,
            contact: r.contact,
            status: 'Falha' as const,
            error: 'Servidor SMTP não configurado (SMTP_HOST, SMTP_USER, SMTP_PASS).',
          })),
          error:
            'Servidor SMTP não configurado no ambiente. Adicione SMTP_HOST, SMTP_USER e SMTP_PASS para disparos reais por e-mail.',
        });
      }

      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        auth: { user: smtp.user, pass: smtp.pass },
      });

      const results: SendResultItem[] = [];
      let sentCount = 0;
      let failedCount = 0;

      for (const recipient of recipients) {
        if (!isValidEmail(recipient.contact)) {
          failedCount += 1;
          results.push({
            name: recipient.name,
            contact: recipient.contact,
            status: 'Falha',
            error: 'Endereço de e-mail inválido.',
          });
          continue;
        }
        try {
          const info = await transporter.sendMail({
            from: smtp.from,
            to: recipient.contact,
            subject,
            text: message,
            html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
              <h2 style="margin:0 0 12px;color:#0f172a;font-size:18px;">${escapeHtml(schoolName)}</h2>
              <p style="margin:0 0 12px;color:#334155;font-size:14px;">Olá, <strong>${escapeHtml(recipient.name)}</strong>,</p>
              <div style="color:#1e293b;font-size:14px;line-height:1.6;white-space:pre-wrap;">${escapeHtml(message)}</div>
              <hr style="margin:24px 0 12px;border:none;border-top:1px solid #e2e8f0;" />
              <p style="margin:0;color:#64748b;font-size:11px;">Enviado por ${escapeHtml(schoolName)}.</p>
            </div>`,
          });
          const rejected =
            Array.isArray(info.rejected) &&
            info.rejected.length > 0 &&
            (!info.accepted || info.accepted.length === 0);
          if (rejected) {
            failedCount += 1;
            results.push({
              name: recipient.name,
              contact: recipient.contact,
              status: 'Falha',
              error: 'Destinatário rejeitado pelo servidor SMTP.',
            });
          } else {
            sentCount += 1;
            results.push({
              name: recipient.name,
              contact: recipient.contact,
              status: 'Enviado',
              messageId: info.messageId,
            });
          }
        } catch (err: any) {
          failedCount += 1;
          results.push({
            name: recipient.name,
            contact: recipient.contact,
            status: 'Falha',
            error: err?.message || 'Erro ao enviar e-mail via SMTP.',
          });
        }
      }

      return res.status(200).json({
        ok: sentCount > 0,
        channel: 'Email',
        sentCount,
        queuedCount: 0,
        failedCount,
        results,
      });
    }

    // WhatsApp real via motor configurado
    const engineUrl = await resolveWhatsAppEngineUrl();
    if (!engineUrl) {
      return res.status(200).json({
        ok: false,
        requiresExternalConfig: true,
        channel: 'WhatsApp',
        sentCount: 0,
        queuedCount: 0,
        failedCount: recipients.length,
        results: recipients.map((r) => ({
          name: r.name,
          contact: r.contact,
          status: 'Falha' as const,
          error: 'Motor WhatsApp não configurado no servidor.',
        })),
        error:
          'Motor WhatsApp não configurado neste servidor. Configure WHATSAPP_ENGINE_URL (ou a URL na tela do Agenda Ativa WhatsApp) para disparos automáticos.',
      });
    }

    const results: SendResultItem[] = [];
    const toQueue: PendingWhatsAppRecord[] = [];
    let sentCount = 0;
    let queuedCount = 0;
    let failedCount = 0;

    for (const recipient of recipients) {
      const phone = normalizePhone(recipient.contact);
      if (phone.length < 10) {
        failedCount += 1;
        results.push({
          name: recipient.name,
          contact: recipient.contact,
          status: 'Falha',
          error: 'Número de telefone/WhatsApp inválido.',
        });
        continue;
      }

      const idempotencyKey = `notif_${crypto.createHash('sha256').update(`${phone}:${message}:${new Date().toISOString().slice(0, 13)}`).digest('hex').slice(0, 16)}`;
      const sendRes = await sendToWhatsAppEngine({
        engineUrl,
        phone,
        text: message,
        leadName: recipient.name,
        idempotencyKey,
      });

      if (sendRes.ok) {
        sentCount += 1;
        results.push({
          name: recipient.name,
          contact: phone,
          status: 'Enviado',
          messageId: sendRes.messageId,
        });
      } else if (sendRes.offline && queueIfOffline) {
        queuedCount += 1;
        toQueue.push({
          id: `pend_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          phone,
          leadName: recipient.name,
          text: message,
          reason: subject,
          idempotencyKey,
          createdAt: new Date().toISOString(),
          attempts: 0,
          lastError: sendRes.error,
        });
        results.push({
          name: recipient.name,
          contact: phone,
          status: 'Na fila',
          error: sendRes.error,
        });
      } else {
        failedCount += 1;
        results.push({
          name: recipient.name,
          contact: phone,
          status: 'Falha',
          error: sendRes.error,
        });
      }
    }

    if (toQueue.length > 0) {
      await enqueueWhatsAppBatch(toQueue);
    }

    return res.status(200).json({
      ok: sentCount > 0 || queuedCount > 0,
      channel: 'WhatsApp',
      sentCount,
      queuedCount,
      failedCount,
      results,
    });
  }

  return res.status(400).json({ ok: false, error: 'Ação de notificação inválida.' });
}
