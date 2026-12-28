# NOACare 1.16 — Performance Report

## Measured Build & Test Metrics (Clean LF Checkout)
- **Vite production build:** `1.71s` (`218` modules transformed)
  - `index.html`: `1.36 kB` (gzip `0.61 kB`)
  - Main CSS (`index-*.css`): `143.59 kB` (gzip `24.66 kB`)
  - Main JS (`index-*.js`): `816.37 kB` (gzip `234.54 kB`)
  - Route-level lazy chunks preserved (`Dashboard`, `PatientDetails`, `ClinicalInfo`, `LaboratoryVitals`, `MedicationDetails`, `AssessmentReviewResult`, `AssessmentFrame`)
- **Precached offline shell (`noacare-static-v1.16`):** `7` minimal static assets (`/` + `index.html` + `manifest.webmanifest` + `favicon.svg` + `theme-init.js` + `sw-bootstrap.js` + `noacare-logo.png`)
- **Test execution:**
  - Frontend full suite (`3,835` tests): `55.53s`
  - Backend full suite (`636` tests): `39.67s`
- **No unnecessary dependencies added** in `NOACare 1.16`.
