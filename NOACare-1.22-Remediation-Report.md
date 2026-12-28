# NOACare 1.22 — Remediation Report

**Release Candidate:** NOACare 1.22
**Branch:** `main` (uncommitted candidate held at production deployment approval gate)
**Audited Baseline Commit:** `8901d899d52f58aeeb205bd113ec6e588f0ccb34` (NOACare 1.21)
**Clinical Release Authorization:** `NOT_ESTABLISHED`
**Clinical Rule Changes:** `0`
**Production Database Modifications:** `0`

## Summary of Modified Source Files (3 total)
1. `frontend/src/utils/apiClient.js` (**F-03**)
   - Consolidated production-safe error messaging removing localhost/proxy wording from production builds.
   - Added distinct HTTP `502`/`503`/`504` recovery guidance and `requestNetworkErrorMessage(error)` for timeout (`AbortError`/`TimeoutError`) and network failures.
   - Preserved `{ cause: error }` to satisfy ESLint `preserve-caught-error`.
   - Preserved CSRF memory-only token, `X-CSRF-Token` header, `credentials: "include"`, `cache: "no-store"`, and single in-flight bootstrap deduplication. No automatic mutation retries added.
2. `frontend/vercel.json` (**F-04**)
   - Added static-response security headers for `/(.*)`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, and a scoped `Content-Security-Policy` aligned with React/Vite, external `theme-init.js` & `sw-bootstrap.js`, Google Fonts `Inter`, PDF/blob images, Render API, service worker, and PWA manifest.
   - Preserved existing `/api/(.*)` proxy rewrite to `https://noacare.onrender.com/api/$1` and existing Vercel HSTS preload behavior.
3. `frontend/vite.config.js` (**F-05**)
   - Added Rolldown-native `build.rolldownOptions.output.codeSplitting` separating `vendor-react` (`react`, `react-dom`, `scheduler`) from the main app chunk without breaking offline clinical-engine availability.

## Reverted / Deferred Changes
- **F-06 (`frontend/src/App.jsx` explicit `type="text"` on `#nc95-login-username`):** Reverted immediately after `tests/update30-unified-review.test.mjs` verified `src/App.jsx` is hash-locked in the frozen historical `update30` source lock. HTML5 `<input>` without `type` already defaults to `type="text"`. Status: `DEFERRED_WITH_JUSTIFICATION`.
- **F-07 (`backend/server.js` Helmet CSP `style-src 'self' https: 'unsafe-inline'`):** Retained Helmet default on API origin; React/Vite inline styles (`style={{...}}`) are used throughout the frontend. Status: `DEFERRED_WITH_JUSTIFICATION`.
- **F-09 (Untracked `clinical engine/` directory):** Read-only inventory completed (`545` files, `34.46 MB`, historical `backend/` + `frontend/` snapshot dated `17–18 Dec 2026`, zero active imports). Preserved untouched.
