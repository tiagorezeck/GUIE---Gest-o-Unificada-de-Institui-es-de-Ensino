import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export interface PwaUpdateState {
  hasUpdate: boolean;
  isChecking: boolean;
  isUpdating: boolean;
  offlineReady: boolean;
  latestBuildId: string | null;
}

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : '';
const RELOAD_GUARD_KEY = 'guie_pwa_last_auto_reload_at';
const AUTO_RELOAD_WINDOW_MS = 10_000;
const RELOAD_COOLDOWN_MS = 20_000;
const CHECK_THROTTLE_MS = 20_000;
const PERIODIC_CHECK_MS = 3 * 60 * 1000;

let swRegistration: ServiceWorkerRegistration | null = null;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let initialized = false;
let bootTime = Date.now();
let lastCheckAt = 0;
let reloadInProgress = false;

let currentState: PwaUpdateState = {
  hasUpdate: false,
  isChecking: false,
  isUpdating: false,
  offlineReady: false,
  latestBuildId: CURRENT_BUILD_ID || null,
};

const listeners = new Set<(state: PwaUpdateState) => void>();

function setState(patch: Partial<PwaUpdateState>) {
  currentState = { ...currentState, ...patch };
  listeners.forEach((cb) => cb(currentState));
}

function canAutoReloadNow(): boolean {
  if (reloadInProgress) return false;
  try {
    const raw = window.sessionStorage.getItem(RELOAD_GUARD_KEY);
    if (raw) {
      const elapsed = Date.now() - Number(raw);
      if (!Number.isNaN(elapsed) && elapsed < RELOAD_COOLDOWN_MS) {
        return false;
      }
    }
  } catch {
    // ignore storage errors
  }
  return Date.now() - bootTime <= AUTO_RELOAD_WINDOW_MS;
}

function markReloadTimestamp() {
  reloadInProgress = true;
  try {
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

async function clearAppAssetCaches(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.includes('workbox') || k.includes('precache') || k.includes('vite-pwa'))
        .map((k) => caches.delete(k))
    );
  } catch {
    // ignore cache cleanup failures
  }
}

export async function applyAppUpdate(): Promise<void> {
  if (typeof window === 'undefined' || reloadInProgress) return;
  setState({ isUpdating: true });
  markReloadTimestamp();

  try {
    if (swRegistration?.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    if (updateSWFn) {
      await Promise.race([
        updateSWFn(true),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    }
    await clearAppAssetCaches();
  } catch {
    // proceed to hard reload
  }

  window.location.reload();
}

function handleDetectedUpdate(reason: string, latestBuildId?: string) {
  if (latestBuildId) {
    setState({ latestBuildId });
  }
  if (canAutoReloadNow()) {
    console.info(`[PWA] Nova versão detectada (${reason}) — atualizando automaticamente...`);
    void applyAppUpdate();
  } else {
    console.info(`[PWA] Nova versão disponível (${reason}).`);
    setState({ hasUpdate: true });
  }
}

async function fetchRemoteBuildVersion(): Promise<string | null> {
  if (typeof window === 'undefined' || !navigator.onLine) return null;
  try {
    const res = await fetch(`/version.json?_ts=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    const data = (await res.json()) as { buildId?: string };
    return data?.buildId || null;
  } catch {
    return null;
  }
}

export async function checkForAppUpdate(options?: {
  force?: boolean;
}): Promise<'up-to-date' | 'update-found' | 'offline'> {
  if (typeof window === 'undefined') return 'up-to-date';
  if (!navigator.onLine) return 'offline';

  const force = Boolean(options?.force);
  const now = Date.now();
  if (!force && now - lastCheckAt < CHECK_THROTTLE_MS) {
    return currentState.hasUpdate ? 'update-found' : 'up-to-date';
  }
  lastCheckAt = now;
  setState({ isChecking: true });

  let foundUpdate = currentState.hasUpdate;

  try {
    if (swRegistration) {
      await swRegistration.update().catch(() => {});
      if (swRegistration.waiting || swRegistration.installing) {
        foundUpdate = true;
      }
    }

    const remoteBuildId = await fetchRemoteBuildVersion();
    if (remoteBuildId && CURRENT_BUILD_ID && remoteBuildId !== CURRENT_BUILD_ID) {
      foundUpdate = true;
      handleDetectedUpdate('version.json', remoteBuildId);
    } else if (foundUpdate) {
      handleDetectedUpdate('service-worker');
    }
  } finally {
    setState({ isChecking: false });
  }

  return foundUpdate ? 'update-found' : 'up-to-date';
}

export function initPwaUpdater(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  bootTime = Date.now();

  if (!('serviceWorker' in navigator)) return;

  const hadControllerOnBoot = Boolean(navigator.serviceWorker.controller);
  let controllerHandled = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadControllerOnBoot || controllerHandled) return;
    controllerHandled = true;
    handleDetectedUpdate('controllerchange');
  });

  updateSWFn = registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      swRegistration = registration;

      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            handleDetectedUpdate('sw-installed');
          }
        });
      });

      void checkForAppUpdate({ force: true });
    },
    onNeedRefresh() {
      handleDetectedUpdate('onNeedRefresh');
    },
    onOfflineReady() {
      setState({ offlineReady: true });
    },
  });

  const handleWakeCheck = () => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate();
    }
  };

  document.addEventListener('visibilitychange', handleWakeCheck);
  window.addEventListener('focus', () => {
    void checkForAppUpdate();
  });
  window.addEventListener('online', () => {
    void checkForAppUpdate({ force: true });
  });
  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate();
    }
  }, PERIODIC_CHECK_MS);
}

export function usePwaUpdate(): PwaUpdateState {
  const [state, setLocalState] = useState<PwaUpdateState>(currentState);

  useEffect(() => {
    const listener = (next: PwaUpdateState) => setLocalState(next);
    listeners.add(listener);
    setLocalState(currentState);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return state;
}
