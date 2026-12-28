/**
 * NOACare 1.11 — Security-Hardened Static Shell Service Worker.
 *
 * Strictly caches ONLY same-origin static application shell assets.
 * NEVER caches `/api/*` responses, Authorization headers, cookies,
 * authentication tokens, passwords, or patient records.
 */

const CACHE_VERSION = 'noacare-static-v1.16';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/theme-init.js',
  '/sw-bootstrap.js',
  '/assets/noacare-logo.png',
];

function isCacheableStaticRequest(request) {
  if (!request || request.method !== 'GET') return false;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return false;
  }
  if (url.origin !== self.location.origin) return false;
  // Strictly exclude all API, auth, health, export, and feedback paths.
  if (url.pathname.startsWith('/api/') || url.pathname === '/healthz') return false;
  // Never cache requests carrying explicit Authorization headers.
  if (request.headers.has('authorization')) return false;
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) =>
      Promise.allSettled(PRECACHE_URLS.map((path) => cache.add(path)))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('noacare-static-') && key !== CACHE_VERSION)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const type = event?.data?.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (type === 'GET_VERSION' && event.ports?.[0]) {
    event.ports[0].postMessage({ cacheVersion: CACHE_VERSION });
  } else if (type === 'CLEAR_STATIC_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('noacare-static-')).map((k) => caches.delete(k)))
      )
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!isCacheableStaticRequest(request)) return;

  // Navigation requests: network-first with cached shell fallback for offline launch.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put('/index.html', copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match('/index.html').then((cached) => cached || caches.match('/')))
    );
    return;
  }

  // Static assets: cache-first, populate cache only for clean 200 same-origin responses.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const ct = response.headers.get('content-type') || '';
          if (!/json/i.test(ct)) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
          }
        }
        return response;
      });
    })
  );
});
