/**
 * NOACare 1.11 — Service Worker Lifecycle & Update Helper.
 * Safe in non-browser/test environments; registers only in production builds.
 */

export const SW_URL = '/sw.js';

export function registerNoacareServiceWorker({
  isProd = import.meta?.env?.PROD === true,
  onUpdateAvailable = null,
  onOfflineReady = null,
} = {}) {
  if (!isProd || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  return navigator.serviceWorker
    .getRegistration('/')
    .then((existing) => existing || navigator.serviceWorker.register(SW_URL, { scope: '/' }))
    .then((registration) => {
      if (registration.active) {
        onOfflineReady?.();
      }
      registration.addEventListener('updatefound', () => {
        const next = registration.installing;
        if (!next) return;
        next.addEventListener('statechange', () => {
          if (next.state === 'installed') {
            if (navigator.serviceWorker.controller) {
              onUpdateAvailable?.(registration);
            } else {
              onOfflineReady?.();
            }
          }
        });
      });
      return registration;
    })
    .catch(() => null);
}

export function applyPendingServiceWorkerUpdate(registration) {
  const waiting = registration?.waiting;
  if (!waiting) return false;
  waiting.postMessage({ type: 'SKIP_WAITING' });
  return true;
}

export async function clearNoacareStaticCaches() {
  if (typeof caches === 'undefined') return 0;
  const keys = await caches.keys();
  const targets = keys.filter((k) => k.startsWith('noacare-static-'));
  await Promise.all(targets.map((k) => caches.delete(k)));
  return targets.length;
}
