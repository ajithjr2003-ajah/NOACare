// CSP-safe external service worker bootstrap (no inline script, no dependencies).
// Registers /sw.js on secure origins (HTTPS or loopback) during app startup
// without requiring the user to enter an assessment step first.
(function bootstrapNoacareServiceWorker() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const root = document.documentElement;
  if (!('serviceWorker' in navigator)) {
    root.dataset.noacareSwState = 'unsupported';
    return;
  }

  const host = window.location.hostname;
  const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  if (window.location.protocol !== 'https:' && !isLoopback) {
    root.dataset.noacareSwState = 'unsupported';
    return;
  }

  root.dataset.noacareSwState = 'registering';

  const register = () => {
    navigator.serviceWorker
      .getRegistration('/')
      .then((existing) => existing || navigator.serviceWorker.register('/sw.js', { scope: '/' }))
      .then((registration) => {
        if (!registration) {
          root.dataset.noacareSwState = 'error';
          return;
        }
        const markReady = () => {
          root.dataset.noacareSwState = 'ready';
        };
        if (registration.active) {
          markReady();
        }
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'activated') {
              markReady();
            }
          });
        });
      })
      .catch(() => {
        root.dataset.noacareSwState = 'error';
      });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}());
