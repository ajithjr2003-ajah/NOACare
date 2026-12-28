# NOACare 1.22 — Security Verification

- **API client error handling (`frontend/src/utils/apiClient.js`):**
  - Production builds never disclose `localhost`, local backend, or proxy internals.
  - Distinct messages for HTTP `502`/`503`/`504`, network failures, and timeouts (`AbortError`/`TimeoutError`).
  - CSRF token remains memory-only, `X-CSRF-Token` enforced on unsafe methods, `credentials: "include"`, `cache: "no-store"`, zero automatic mutation retries, zero login bypasses.
- **Vercel static edge headers (`frontend/vercel.json`):**
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: no-referrer`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`
  - `Content-Security-Policy`: `default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'; script-src 'self'; script-src-attr 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://noacare.onrender.com; worker-src 'self'; manifest-src 'self'; upgrade-insecure-requests`
  - Notice **no `'unsafe-inline'` or `'unsafe-eval'` in `script-src`**.
- **Backend API Helmet CSP (`backend/server.js`):**
  - `style-src 'self' https: 'unsafe-inline'` retained (F-07 `DEFERRED_WITH_JUSTIFICATION`) to avoid breaking React inline styles; API serves JSON and enforces `Cache-Control: no-store`.
- **Service Worker (`frontend/public/sw.js`):**
  - Cache `noacare-static-v1.17` verified live in both Windows Chrome & Edge CDP (`apiCached: []`, zero sensitive API/cookie/token caching).
- **Dependency Vulnerabilities:** `0` production vulnerabilities in both `frontend` and `backend`.
- **Light-only theme:** Zero dark-mode drift introduced.
