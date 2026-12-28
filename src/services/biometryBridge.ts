import type { FingerprintBiometryCard } from '../types';

export const MANDATORY_BIOMETRY_LGPD_TEXT =
  'Autorizo livremente a coleta, o armazenamento seguro e o uso da minha imagem de impressão digital exclusivamente para fins de identificação e comprovação contratual/registro de ponto nesta instituição, nos termos do Art. 11 da Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018).';

const MAX_FINGERPRINT_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

export async function computeBiometrySha256(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface ReaderCaptureResult {
  ok: boolean;
  imageDataUrl?: string;
  readerModel?: string;
  error?: string;
}

/**
 * Conecta ao agente/bridge local do leitor biométrico USB da escola (quando instalado).
 * Nunca gera impressões digitais falsas ou simuladas caso nenhum aparelho responda.
 */
export async function captureFromLocalBiometryReader(
  bridgeUrl?: string
): Promise<ReaderCaptureResult> {
  const url = String(bridgeUrl || '').trim();
  if (!url) {
    return {
      ok: false,
      error:
        'Nenhum endereço de leitor biométrico configurado. Defina o endereço local em Controle de Jornada > Regras Gerais ou importe uma imagem real capturada pelo software do scanner.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('protocol');
    }
  } catch {
    return {
      ok: false,
      error: 'Endereço do leitor biométrico inválido. Utilize http://localhost:PORTA/capture ou https://...',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(parsed.toString(), {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ action: 'capture', format: 'png' }),
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        ok: false,
        error: `O leitor biométrico respondeu com erro HTTP ${res.status}.`,
      };
    }

    const data = await res.json().catch(() => null);
    const rawImg =
      typeof data?.imageDataUrl === 'string'
        ? data.imageDataUrl
        : typeof data?.imageBase64 === 'string'
        ? `data:image/png;base64,${data.imageBase64.replace(/^data:image\/[^;]+;base64,/, '')}`
        : '';

    if (!rawImg.startsWith('data:image/')) {
      return {
        ok: false,
        error: 'O aparelho não retornou uma imagem de impressão digital válida.',
      };
    }

    return {
      ok: true,
      imageDataUrl: rawImg,
      readerModel: typeof data?.model === 'string' ? data.model : 'Leitor Biométrico Local',
    };
  } catch (err: any) {
    clearTimeout(timer);
    return {
      ok: false,
      error:
        err?.name === 'AbortError'
          ? 'Tempo limite esgotado aguardando o dedo no leitor biométrico.'
          : 'Não foi possível comunicar com o leitor biométrico local. Verifique se o software do aparelho está em execução.',
    };
  }
}

/**
 * Normaliza uma imagem real de impressão digital (PNG/JPG/WEBP/BMP) para um PNG
 * limpo em fundo branco com proporção de carteira de identidade (300×380 px).
 */
export function normalizeFingerprintImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Selecione uma imagem válida (PNG, JPG, WEBP ou BMP).'));
      return;
    }
    if (file.size > MAX_FINGERPRINT_FILE_BYTES) {
      reject(new Error('A imagem da digital excede o limite de 2 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem corrompido ou incompatível.'));
      img.onload = () => {
        const targetW = 300;
        const targetH = 380;
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);

        const pad = 16;
        const maxW = targetW - pad * 2;
        const maxH = targetH - pad * 2;
        const scale = Math.min(maxW / img.width, maxH / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const dx = (targetW - drawW) / 2;
        const dy = (targetH - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function buildFingerprintBiometryCard(params: {
  fingerLabel: FingerprintBiometryCard['fingerLabel'];
  imageDataUrl: string;
  captureSource: FingerprintBiometryCard['captureSource'];
  readerModel?: string;
  capturedBy?: string;
}): Promise<FingerprintBiometryCard> {
  const nowIso = new Date().toISOString();
  const hash = await computeBiometrySha256(
    `${params.fingerLabel}|${params.imageDataUrl}|${nowIso}`
  );
  return {
    id: `bio-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    fingerLabel: params.fingerLabel,
    imageDataUrl: params.imageDataUrl,
    templateHashSha256: hash,
    captureSource: params.captureSource,
    readerModel: params.readerModel,
    capturedAt: nowIso,
    lgpdConsentAccepted: true,
    lgpdConsentText: MANDATORY_BIOMETRY_LGPD_TEXT,
    lgpdConsentAt: nowIso,
    capturedBy: params.capturedBy,
  };
}
