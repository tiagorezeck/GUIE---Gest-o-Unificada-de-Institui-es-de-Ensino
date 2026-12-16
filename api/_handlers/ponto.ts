import crypto from 'crypto';
import {
  applySameOriginCors,
  checkRateLimit,
  ensurePersistentSessionSigningKey,
  getClientIpAddress,
  resolveApiTokenFromRequest,
  resolveTargetUrlFromRequest,
  timingSafeEqualStr,
  verifyRequestSession,
} from '../_sessionUtils.js';

const consumedNonces = new Map<string, number>();

function pruneExpiredNonces(now: number) {
  if (consumedNonces.size < 500) return;
  for (const [key, exp] of consumedNonces.entries()) {
    if (exp <= now) consumedNonces.delete(key);
  }
}

function getBrazilDateAndTime(now: Date): { date: string; timeHHMM: string } {
  try {
    const fmtDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    const fmtTime = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    return { date: fmtDate, timeHHMM: fmtTime };
  } catch {
    return {
      date: now.toISOString().split('T')[0],
      timeHHMM: now.toISOString().slice(11, 16),
    };
  }
}

export default async function pontoHandler(req: any, res: any) {
  const originOk = applySameOriginCors(req, res, 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') {
    return res.status(originOk ? 204 : 403).end();
  }
  if (!originOk) {
    return res.status(403).json({ status: 'error', message: 'Origem não autorizada.' });
  }

  const clientIp = getClientIpAddress(req);
  const rl = checkRateLimit(`ponto:${clientIp}`, 120, 60_000);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return res.status(429).json({ status: 'error', message: 'Limite de requisições excedido.' });
  }

  const preTargetUrl = resolveTargetUrlFromRequest(req, req.body?.targetUrl || req.query?.targetUrl);
  const preApiToken = resolveApiTokenFromRequest(req, req.body?.apiToken || req.query?.apiToken);
  await ensurePersistentSessionSigningKey(preTargetUrl, preApiToken);

  const session = verifyRequestSession(req);
  if (!session) {
    return res.status(401).json({
      status: 'unauthorized',
      message: 'Autenticação necessária no GUIE para validar ações do Controle de Jornada.',
    });
  }

  const action = String(req.query?.action || req.body?.action || 'server_time').trim();

  if (req.method === 'GET' && action === 'server_time') {
    const now = new Date();
    const br = getBrazilDateAndTime(now);
    return res.status(200).json({
      status: 'success',
      iso: now.toISOString(),
      epochMs: now.getTime(),
      date: br.date,
      timeHHMM: br.timeHHMM,
      ipAddress: clientIp,
      userSub: session.sub,
      userRole: session.role,
    });
  }

  if (req.method === 'POST') {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const signingKey = await ensurePersistentSessionSigningKey(body.targetUrl);

    if (action === 'sign_qr') {
      const allowedRoles = ['master', 'socio', 'diretor', 'secretaria'];
      if (!allowedRoles.includes(String(session.role || ''))) {
        return res.status(403).json({
          status: 'forbidden',
          message: 'Somente gestão/secretaria pode assinar placas de QR Code de sala.',
        });
      }
      const roomId = String(body.roomId || '').trim();
      const token = String(body.token || '').trim();
      const version = Number(body.version || 1);
      if (!roomId || !token) {
        return res.status(400).json({ status: 'error', message: 'roomId e token são obrigatórios.' });
      }
      const sig = crypto
        .createHmac('sha256', signingKey)
        .update(`GUIE_ROOM_QR:v${version}:${roomId}:${token}`)
        .digest('base64url')
        .slice(0, 16);

      return res.status(200).json({
        status: 'success',
        roomId,
        version,
        token,
        signature: sig,
        payload: `GUIE_ROOM_QR:v${version}:${roomId}:${token}:${sig}`,
      });
    }

    if (action === 'verify_qr') {
      const roomId = String(body.roomId || '').trim();
      const token = String(body.token || '').trim();
      const version = Number(body.version || 1);
      const signature = String(body.signature || '').trim();
      const nonce = String(body.nonce || '').trim();

      if (!roomId || !token) {
        return res.status(400).json({ status: 'error', message: 'Payload QR incompleto.' });
      }

      if (signature) {
        const expectedSig = crypto
          .createHmac('sha256', signingKey)
          .update(`GUIE_ROOM_QR:v${version}:${roomId}:${token}`)
          .digest('base64url')
          .slice(0, 16);
        if (!timingSafeEqualStr(signature, expectedSig)) {
          return res.status(403).json({
            status: 'error',
            valid: false,
            message: 'Assinatura criptográfica do QR Code inválida.',
          });
        }
      }

      const nowMs = Date.now();
      pruneExpiredNonces(nowMs);
      if (nonce) {
        const nonceKey = `${session.sub}:${roomId}:${nonce}`;
        if (consumedNonces.has(nonceKey)) {
          return res.status(409).json({
            status: 'error',
            valid: false,
            message: 'Desafio QR já utilizado anteriormente (bloqueio anti-replay).',
          });
        }
        consumedNonces.set(nonceKey, nowMs + 10 * 60_000);
      }

      const now = new Date(nowMs);
      const br = getBrazilDateAndTime(now);
      return res.status(200).json({
        status: 'success',
        valid: true,
        verifiedAt: now.toISOString(),
        date: br.date,
        timeHHMM: br.timeHHMM,
        ipAddress: clientIp,
      });
    }
  }

  return res.status(400).json({ status: 'error', message: `Ação inválida em /api/ponto: ${action}` });
}
