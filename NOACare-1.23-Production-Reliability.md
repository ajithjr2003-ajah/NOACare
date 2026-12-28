# NOACare 1.23 — Production Reliability Report

## Render Free-Tier Wake-Up & HTTP 429/5xx Resilience (Phase H)
- **Trigger Observed in 1.22 Live Verification:** Initial probe to `https://noacare.vercel.app/api/auth/csrf` returned `HTTP 429` with `X-Render-Routing: hibernate-rate-limited` during Render wake-up; immediate follow-up returned `HTTP 200 OK`.
- **1.23 Fix Implemented (`frontend/src/utils/apiClient.js`):**
  - Retryable statuses: `429`, `502`, `503`, `504`.
  - Allowed methods: **safe/idempotent `GET` and `HEAD` ONLY**.
  - Unsafe methods (`POST`, `PUT`, `PATCH`, `DELETE`): **zero automatic retries** (16/16 matrix verified in `apiClient123.test.mjs`).
  - Backoff policy: honors exact `Retry-After` (integer seconds or HTTP date). **If `Retry-After` exceeds `10,000 ms`, automatic retrying stops immediately and the response is returned (never retries earlier than server requested).** Otherwise exponential backoff (`600 ms * 2^attempt`) + jitter (`0–249 ms`).
  - Max retries: `2` (bounded, no infinite loops).
  - `bootstrapCsrf` deduplicates concurrent callers and recovers transparently from transient `429` wake-up responses.
  - Zero artificial keep-alive traffic or hosting-policy workarounds added.
