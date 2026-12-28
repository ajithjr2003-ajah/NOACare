# NOACare 1.17 — Global Navigation & Progress-Saving Upgrade Report

- **Repository:** `https://github.com/ajithjr2003-ajah/NOACare.git` (`main`)
- **Starting Commit:** `9688e619c1933784db9d946d5d19d325acd116d5` (`9688e61`)
- **Version:** `NOACare 1.17` (`noacare-static-v1.17`)
- **Source Manifest:** `NOACare-1.17-Source-Manifest.json` (`1,033 / 1,033` entries, `0` mismatches)
- **Clinical Engine Version:** `2.4.0-india-hybrid-stage7` (unchanged)
- **Clinical Release Authorization:** **`NOT_ESTABLISHED`**

## Root Cause Found & Fixed
- **Defect:** In `frontend/src/Dashboard.jsx`, the authenticated topbar logo (`<div className="topbar-brand">`) was a non-clickable `<div>`. Clicking the NOACare logo from **Patient List, Patient Profile, Reports, Settings, Drug Interactions, Anticoagulant Switching, Bleeding Risk, Guidelines, Account Verification, Super Admin, Help & Legal** did nothing.
- **Fix:**
  - Converted `<div className="topbar-brand">` in `frontend/src/Dashboard.jsx` into an accessible `<button type="button" className="topbar-brand topbar-brand-button" aria-label="Go to NOACare dashboard">`.
  - Clicking closes the profile dropdown if open and calls `openPage('Home')` **only when `activePage !== 'Home'`** (zero redundant reloads, filter resets, or duplicate API calls when already on the dashboard).
  - Added `.topbar-brand-button` hover and `:focus-visible` ring styling in `frontend/src/Dashboard.css`.
  - Preserved `AssessmentFrame.jsx` + `App.jsx` safe save-before-exit (`onExit={goToDashboard}` across all 5 assessment steps) using `decideDashboardExit()`.
  - Bumped `CACHE_VERSION` / `OFFLINE_CACHE_VERSION` to `noacare-static-v1.17`.
  - Added 5 permanent navigation & exit-decision tests in `frontend/src/utils/noacare117Nav.test.mjs`.

## Preserved Safeguards
- Zero clinical rule modifications; all 4 retained Indian primary evidence gaps preserved.
- Zero production Neon database writes, migrations, or seeds.
- Untracked `clinical engine/` directory untouched.
