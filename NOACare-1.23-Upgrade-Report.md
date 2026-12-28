# NOACare 1.23 — Upgrade Report

**Baseline:** `8c8384ba2fdc6efb079ad3e4932d90760a4201e3` (NOACare 1.22)
**Branch:** `main` (uncommitted release candidate held at final production approval gate)
**Clinical Release Authorization:** `NOT_ESTABLISHED`
**Clinical Rule Changes:** `0`
**Neon DB Modifications:** `0`

## Scope Delivered in NOACare 1.23
1. **Phase H — Render Cold-Start & HTTP `429`/`502`/`503`/`504` Resilience (`frontend/src/utils/apiClient.js`):**
   - Added `parseRetryAfterMs(headerValue, maxMs)` supporting integer seconds and HTTP dates, safely clamped to `10,000 ms`.
   - Added `fetchWithSafeRetry` performing bounded retries (`MAX_SAFE_RETRIES = 2`) with exponential backoff + jitter (`600 ms` base) **exclusively for safe/idempotent `GET` and `HEAD` requests** returning HTTP `429`, `502`, `503`, or `504`.
   - Applied safe retry to `bootstrapCsrf` (`GET /api/auth/csrf`) to absorb transient Render free-tier wake-up (`HTTP 429 hibernate-rate-limited`).
   - Enforced **zero automatic retries** for unsafe mutations (`POST`, `PUT`, `PATCH`, `DELETE`).
   - Added clear production HTTP `429` messaging with zero `localhost`/proxy leaks.
   - Preserved memory-only CSRF token, `X-CSRF-Token`, `credentials: "include"`, `cache: "no-store"`, and `{ cause: error }` error chaining.
2. **Targeted Regression Tests (`frontend/src/utils/apiClient123.test.mjs`):**
   - 4 new tests covering `parseRetryAfterMs`, bounded safe `GET` retry with `Retry-After` + exponential backoff/jitter, zero retry for all 4 unsafe methods across all 4 retryable statuses (`16` combinations), and `bootstrapCsrf` transient HTTP `429` recovery.
3. **Chained Successor Manifest (`NOACare-1.23-Source-Manifest.json`):**
   - Chained onto `NOACare-1.22-Source-Manifest.json` (`1,035` entries: `2` changed, `1` added) via `frontend/scripts/abbott-successor-manifest.mjs`.
   - All historical manifests and byte-locks remain 100% untouched.

## Protected Assets Preserved
- `E:\NOACare_PRESERVED_EVIDENCE` (untouched)
- Untracked `clinical engine/` (`545` files, `34.46 MB`, untouched)
- All 4 Indian primary prescribing-information evidence gaps retained fail-closed
- Light-only design preserved (zero dark-mode drift)
