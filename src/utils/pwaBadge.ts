/**
 * Utilitário seguro para a Web App Badging API (número de notificação no ícone do PWA).
 * Funciona em PWAs instalados no Windows/macOS/Linux (Chrome/Edge), Android
 * e iOS/iPadOS 16.4+ (adicionados à Tela de Início com permissão de notificação).
 */

type NavigatorWithBadge = Navigator & {
  setAppBadge?: (contents?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

export function isAppBadgeSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as NavigatorWithBadge;
  return typeof nav.setAppBadge === 'function' && typeof nav.clearAppBadge === 'function';
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const iosStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return Boolean(mediaStandalone || iosStandalone);
}

export async function syncAppBadge(count: number): Promise<boolean> {
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;

  if (typeof navigator !== 'undefined') {
    const nav = navigator as NavigatorWithBadge;
    try {
      if (safeCount > 0 && typeof nav.setAppBadge === 'function') {
        await nav.setAppBadge(safeCount);
        return true;
      }
      if (safeCount === 0 && typeof nav.clearAppBadge === 'function') {
        await nav.clearAppBadge();
        return true;
      }
    } catch {
      // Silencioso: plataforma pode exigir PWA instalado ou permissão de notificação no iOS
    }
  }

  return false;
}

export async function requestBadgeNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission || 'default';
  }
}

/**
 * Atualiza suavemente o prefixo numérico do título da aba (fallback visual universal
 * no navegador do notebook/desktop quando a Badging API não está instalada).
 */
export function syncDocumentTitleBadge(count: number, baseTitle?: string): void {
  if (typeof document === 'undefined') return;
  const rawTitle = baseTitle ?? document.title.replace(/^\(\d+\+?\)\s*/, '');
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  document.title = safeCount > 0 ? `(${safeCount > 99 ? '99+' : safeCount}) ${rawTitle}` : rawTitle;
}
