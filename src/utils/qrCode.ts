import QRCode from 'qrcode';

/**
 * Gera QR Code em Data URL com fallback automático para SVG caso Canvas falhe.
 */
export async function generateQrCodeDataUrl(
  text: string,
  options?: { width?: number; margin?: number }
): Promise<string> {
  const width = options?.width ?? 260;
  const margin = options?.margin ?? 2;

  try {
    const pngDataUrl = await QRCode.toDataURL(text, {
      width,
      margin,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    });
    if (pngDataUrl && pngDataUrl.startsWith('data:image/')) {
      return pngDataUrl;
    }
  } catch {
    // Fallback para SVG abaixo
  }

  const svg = await QRCode.toString(text, {
    type: 'svg',
    width,
    margin,
    errorCorrectionLevel: 'M',
    color: { dark: '#0f172a', light: '#ffffff' },
  });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
