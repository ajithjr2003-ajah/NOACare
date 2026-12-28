# NOACare 1.16 — Consolidated Upgrade Report (Stages D & E)

- **Repository:** `https://github.com/ajithjr2003-ajah/NOACare.git` (`main`)
- **Starting Commit:** `b4356cdbbbc659bda963b3b2ed39c7389f8dfbb9` (`b4356cd`)
- **Version:** `NOACare 1.16` (`noacare-static-v1.16`)
- **Source Manifest:** `NOACare-1.16-Source-Manifest.json` (`1,032 / 1,032` entries, `0` mismatches)
- **Clinical Engine Version:** `2.4.0-india-hybrid-stage7` (unchanged)
- **Clinical Release Authorization:** **`NOT_ESTABLISHED`**

## New Capabilities Added in 1.16
- **Descriptive Dashboard Analytics & Filters** (`frontend/src/utils/dashboardAnalytics116.mjs`):
  - `resolveDateRange` & `filterAssessments`: `7d`, `30d`, `90d`, `custom`, and `all` presets with boundary-date safety and combined filtering by drug, indication, status, and patient ID.
  - `computeDescriptiveAnalytics`: avoids double-counting patients vs. assessments and explicitly marks `metricBasis = DESCRIPTIVE_ASSESSMENT_COUNTS_NOT_CLINICAL_OUTCOMES`.
- **Secure Report Export & Historical Integrity** (`frontend/src/utils/dashboardAnalytics116.mjs` + `frontend/src/utils/offlineReportGenerator.mjs`):
  - `sanitizeReportFilename`: blocks path traversal (`..`), Windows reserved characters, and control characters.
  - `verifyHistoricalSnapshotIntegrity`: validates required immutable snapshot fields (`assessmentId`, `version`, `engineVersion`, `inputDigest`, `timestamp`).
  - Upgraded A4 print CSS (`@page { size: A4; margin: 12mm; }`, repeated `thead`, `tr { break-inside: avoid; }`, `h2 { break-after: avoid; }`).
- **Service Worker & Offline Parity:** Bumped to `noacare-static-v1.16` across `sw.js` and `offlineEngineVersion.mjs`.
- **Permanent Regression Tests:** Added 5 tests in `frontend/src/utils/noacare116.test.mjs`.

## Preserved Prior Stages
- **Stage A (UI/UX):** Light-only clinical design system (`#163665`, `#1769AA`, `#F5F7FA`, `#DCE4ED`, `Inter`), accessible focus & reduced-motion rules, 5-tab Offline Workspace.
- **Stage B (Clinical Safety):** `12,600` scenarios / `50,400` evaluations, `0` safety-invariant failures, 4 retained Indian evidence gaps unchanged.
- **Stage C (Clinical Workflows):** Missing-information `Go to fix`, Indian medication search & duplicate alerts, Follow-up & longitudinal timeline, XSS-escaped drug-specific counselling in reports.

## Remaining Limitations
- Physical mobile/macOS device checks (`Android`, `iOS`, `macOS`): **`NOT VERIFIED`**.
- Independent blinded human clinical validation: **`BLOCKED BY AUTHORIZATION`**.
- Four retained Indian primary evidence gaps: **`BLOCKED BY CLINICAL EVIDENCE`**.
