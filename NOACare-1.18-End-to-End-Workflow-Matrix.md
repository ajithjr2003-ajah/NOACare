# NOACare 1.18 — End-to-End Workflow Matrix

| ID | Page | Workflow | Environment | Browser | Status | Evidence |
|---|---|---|---|---|---|---|
| E2E-01 | Access Confirmation (`/`) | 3-checkbox gating & Continue → Login | Local `dist/` CDP | Chrome & Edge | **PASS** | `disabledInitially: true`, `enabledAfterCheck: true`, `hasPassword: true` |
| E2E-02 | Landing (`/`) | SW auto-registration (`sw-bootstrap.js`) | Local `dist/` CDP | Chrome & Edge | **PASS** | `swAutoRegistered: true`, `swState: "ready"`, `noacare-static-v1.17` |
| E2E-03 | Landing (`/`) | Responsive layout (`1280×800` & `390×844`) | Local `dist/` CDP | Chrome & Edge | **PASS** | `overflowDesktop: false`, `overflowMobileLanding: false` |
| E2E-04 | Landing (`/`) | Sensitive `/api/*` cache exclusion | Local `dist/` CDP | Chrome & Edge | **PASS** | `apiCached: []`, `errors: []`, `pageExceptions: []` |
| E2E-05 | Offline Workspace | 5-tab UI, encrypted vault, offline reload, cold reopen (server stopped), reconnect | Local `dist/` CDP | Chrome & Edge | **PASS** | Verified on `03c436d` (`tabCount: 5`, `swControllerActive: true`, `vaultStillPresent: true`) |
| E2E-06 | Dashboard & Sub-pages | Clickable logo return to `Home`, skips redundant reload on `Home` | Unit / contract | Node test runner | **PASS** | `noacare117Nav.test.mjs` (`5 / 5`) |
| E2E-07 | Assessment Steps 1–5 | `onExit={goToDashboard}` → `decideDashboardExit()` | Unit / contract | Node test runner | **PASS** | `noacare117Nav.test.mjs` + `saveBeforeDashboard` tests |
| E2E-08 | Clinical Engine | `12,600` scenarios / `50,400` evaluations / 6 safety invariants | Local Node | Node test runner | **PASS** | `india-master-12600-validation.mjs` (`0` failures) |
| E2E-09 | Backend Auth/CSRF/Ownership/Brevo | API, session, CSRF, ownership, validation, Brevo mock tests | Local Node | Node test runner | **PASS** | `636 / 636` backend tests passed |
| E2E-10 | Live authenticated Neon DB writes | Real patient/draft CRUD with live Neon | Production | N/A | **NOT VERIFIED** | Intentionally excluded to protect production Neon DB |
| E2E-11 | Physical Android/iOS/macOS PWA | Airplane-mode install & reopen | Physical devices | N/A | **NOT VERIFIED** | Hardware unavailable |
