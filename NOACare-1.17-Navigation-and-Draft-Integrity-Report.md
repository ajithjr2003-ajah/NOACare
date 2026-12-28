# NOACare 1.17 — Navigation Coverage & Draft Integrity Report

## Global Logo Navigation Matrix
| Page / Surface | Logo Element | Behaviour | Status |
|---|---|---|---|
| Dashboard (`Home`) | `<button className="topbar-brand topbar-brand-button">` | Closes profile menu; skips redundant navigation & preserves filters | **PASS** |
| Patient List / Patient Profile | Same Dashboard topbar button | Navigates cleanly to `Home` via `openPage('Home')` | **PASS** |
| Reports / Settings / Help & Legal | Same Dashboard topbar button | Navigates cleanly to `Home` via `openPage('Home')` | **PASS** |
| Drug Interactions / Switching / Risk / Guidelines | Same Dashboard topbar button | Navigates cleanly to `Home` via `openPage('Home')` | **PASS** |
| Account Verification / Super Admin | Same Dashboard topbar button | Navigates cleanly to `Home` via `openPage('Home')` | **PASS** |
| Assessment Steps 1–5 (`AssessmentFrame`) | `<button className="nc-brand-button">` | Calls `goToDashboard()` → `decideDashboardExit()` (`WAIT_FOR_SAVE` / `SAVE_THEN_NAVIGATE` / `CONFIRM_OFFLINE_OR_UNREGISTERED` / `NAVIGATE_NOW`) | **PASS** |
| Unauthenticated pages (`Access`, `Login`, `Register`, `PasswordRecovery`) | Static logo | Does NOT bypass access confirmation or authentication | **PASS** |
| Offline Workspace (`OfflineWorkspacePanel`) | Modal dialog (light-only, 5 tabs) | Preserves encrypted IndexedDB drafts; no auth bypass | **PASS** |

## Save-Before-Navigation Safety Guarantees
- In-flight save: returns `WAIT_FOR_SAVE` (prevents duplicate requests & data loss).
- Dirty unsaved server draft: returns `SAVE_THEN_NAVIGATE` (saves first, navigates only after confirmation).
- Offline or unregistered draft: returns `CONFIRM_OFFLINE_OR_UNREGISTERED` (never silently discards).
- Clean draft: returns `NAVIGATE_CLEAN` (zero unnecessary API calls).
- Clinical release authorization remains **`NOT_ESTABLISHED`**.
