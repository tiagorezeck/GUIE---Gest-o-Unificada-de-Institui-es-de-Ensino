/**
 * Safely opens an external URL in a new tab without calling window.open,
 * preventing iframe sandbox/popup-blocker crashes while enforcing noopener/noreferrer.
 */
export function openExternalUrl(rawUrl: string): boolean {
  const url = String(rawUrl || '').trim();
  if (!url) return false;
  const lower = url.toLowerCase();
  if (
    !lower.startsWith('https://') &&
    !lower.startsWith('http://') &&
    !lower.startsWith('mailto:') &&
    !lower.startsWith('tel:')
  ) {
    return false;
  }
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    if (lower.startsWith('http://') || lower.startsWith('https://')) {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    }
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return true;
  } catch {
    return false;
  }
}

export function buildWhatsAppUrl(phone: string, message?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  const full = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
  const base = `https://wa.me/${full}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
