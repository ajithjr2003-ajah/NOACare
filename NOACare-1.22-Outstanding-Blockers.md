# NOACare 1.22 — Outstanding Blockers & Deferred Items

1. **`BLK-119-ISOLATED-DB` (F-02, P1 — `BLOCKED`):**
   - No local PostgreSQL server and no independently confirmed isolated Neon validation branch hostname are available.
   - Live authenticated DB E2E workflows (login/logout, registration, patient CRUD, drafts, autosave conflicts, analytics, PDF exports, password recovery, feedback submission) remain blocked until an authorized isolated database is confirmed.
2. **Four Indian Primary PI Evidence Gaps (F-01, P1 — `NOT_ESTABLISHED`):**
   - `EDOXABAN_INDIA_SUPEXA_OD_CONTROLLED_PI_PDF_UNAVAILABLE`
   - `RIVAROXABAN_INDIA_BAYER_VS_RIVAXA_ACUTE_PE_CONFLICT`
   - `ACENOCOUMAROL_ACITROM_NOAC_TRANSITION_TIMING_UNSPECIFIED_IN_INDIA_PI`
   - `FONDAPARINUX_ARIXTRA_NOAC_OVERLAP_WASHOUT_UNSPECIFIED_IN_INDIA_PI`
   - `clinicalReleaseAuthorization` must remain `NOT_ESTABLISHED` until formal independent clinical validation closes these gaps.
3. **F-06 (`src/App.jsx` explicit `type="text"`) — `DEFERRED_WITH_JUSTIFICATION`:**
   - Reverted to preserve frozen `update30` byte-lock on `src/App.jsx`; HTML5 `<input>` defaults to `type="text"`.
4. **F-07 (`backend/server.js` Helmet CSP `style-src 'unsafe-inline'`) — `DEFERRED_WITH_JUSTIFICATION`:**
   - Retained Helmet default for React inline-style compatibility; API responses return JSON with `Cache-Control: no-store`.
5. **F-09 (`clinical engine/` untracked folder) — Preserved:**
   - `545` files, `34.46 MB`, historical `backend/` + `frontend/` snapshot (`17–18 Dec 2026`), zero active imports. Retained untouched awaiting owner archival decision.
6. **Live Brevo Inbox Delivery — `NOT_EXECUTED`:**
   - Mocked Brevo v3 HTTPS tests pass in backend (`636 / 636`). Real inbox email delivery requires explicit approval to send to an authorized recipient.
