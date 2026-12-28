# NOACare 1.23 — Security Verification

- **All NOACare 1.22 edge security headers preserved unchanged in `frontend/vercel.json`:**
  - `Content-Security-Policy` (`script-src 'self'` — zero `'unsafe-inline'` or `'unsafe-eval'`)
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: no-referrer`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`
  - HSTS preload preserved by Vercel.
- **API Client Security (`frontend/src/utils/apiClient.js`):**
  - Retry logic strictly restricted to safe `GET`/`HEAD` requests.
  - Zero automatic retries on `POST`, `PUT`, `PATCH`, `DELETE`.
  - CSRF token held in memory only; `X-CSRF-Token`, `credentials: "include"`, and `cache: "no-store"` preserved.
  - Production error messages disclose no `localhost` or proxy internals.
- **Dependencies:** Zero runtime dependency additions; `0` production vulnerabilities (FE & BE).
- **Clinical Governance:** `clinicalReleaseAuthorization` remains `NOT_ESTABLISHED`; all 4 Indian primary PI evidence gaps remain fail-closed.
