# NOACare 1.14 — Stage C: Functional Verification Report

- **Verified Source Commit:** `978810e0346c72dc8143bd636b8e1e325fc31d35` (`978810e`)
- **Service Worker Cache Version:** `noacare-static-v1.15`
- **Clinical Release Authorization:** **`NOT_ESTABLISHED`**

## Automated Verification Summary (Clean LF Checkout on `978810e`)
| Verification Gate | Status | Result |
|---|---|---|
| Frontend full regression suite | **PASS** | `3,830 / 3,830` passed (`0` fail, `0` cancelled, `0` skipped, `0` todo; `40.75s`) |
| Backend full regression suite | **PASS** | `636 / 636` passed (`0` fail, `0` cancelled, `0` skipped, `0` todo; `28.12s`) |
| ESLint (`eslint . --max-warnings 0`) | **PASS** | `0` errors, `0` warnings (`1m11s`) |
| Production Vite build | **PASS** | `218` modules transformed (`995ms`) |
| Stage B 12,600-scenario clinical safety matrix | **PASS** | `50,400` drug-level evaluations, `0` failures across all 6 safety invariants |
| Windows Chrome CDP offline validation (`v1.15`) | **PASS** | `autoRegisteredOnLanding: true`, `tabCount: 5`, encrypted vault persisted, cold reopen OK, `0` errors |
| Windows Edge CDP offline validation (`v1.15`) | **PASS** | `autoRegisteredOnLanding: true`, `tabCount: 5`, encrypted vault persisted, cold reopen OK, `0` errors |
| Live Vercel (`noacare.vercel.app`) | **PASS** | HTTP `200`, `CACHE_VERSION = 'noacare-static-v1.15'`, `/sw-bootstrap.js` HTTP `200` |
| Live Render (`noacare.onrender.com`) | **PASS** | HTTP `200` on `/healthz` and `/api/health/ready` |
| Physical mobile / macOS devices | **NOT VERIFIED** | Hardware unavailable in automated Windows environment |

## Workflow-Specific Checks
- **Missing-information correction (`Go to fix`):** Verified in `noacare115.test.mjs` and `OfflineWorkspacePanel.jsx` (switches to `assessment` or `medications` tab while preserving entered values).
- **Indian medication search & duplicate alert:** Verified in `noacare113.test.mjs` (brand/generic, Levenshtein ≤ 2 typo tolerance, unknown fail-safe, duplicate active-ingredient warning).
- **Follow-up & longitudinal timeline:** Verified in `noacare113.test.mjs` and `noacare115.test.mjs` (`SCHEDULED` / `OVERDUE` / `COMPLETED`, rejects unit/methodology mismatches).
- **Offline clinical report with counselling:** Verified in `noacare115.test.mjs` (XSS-escaped, zero external URLs, backward-compatible when omitted, synthetic watermark retained).
