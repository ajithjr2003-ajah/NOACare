# NOACare 1.06 — Reports workspace

20 December 2026. Local release candidate. Clinical engine, clinical validation, evidence, database schema and dependency locks unchanged from 1.05.

## Changes

- Each draft or completed assessment has its own row, including the patient's historical assessments. The authenticated GET /api/patients/reports returns only owner-scoped active assessment metadata, with archived patients and archived assessments excluded.
- Counts, patient-code or assessment-ID search, status and selected NOAC filters, inclusive UTC update-date range, sort, clear, refresh and 20-row pagination.
- Completed rows open the saved version-specific individual PDF report and request signed JSON using the existing export route. Draft rows open the exact selected draft. The patient profile remains accessible. Report filters survive returning from a PDF or profile.
- Filtered CSV has formula-injection protection. Index printing includes all filtered rows in landscape A4 with no surrounding workspace. Individual PDF printing remains portrait A4. Report export content is confidential and completion does not establish clinical authorization.
- Signed export uses the existing server-side Ed25519 signing configuration. No keys or patient exports are packaged. If NOACARE_EXPORT_ED25519_PRIVATE_KEY is absent, a signed export cannot be produced. The page displays the backend error. Never generate a replacement production signing key without following the existing key-management process.

## Verification

- Full frontend regression: 3,085 passed, zero failed or skipped.
- Full backend regression: 620 passed, zero failed or skipped.
- Build and ESLint passed. After the print-only spacing adjustment, 52 targeted report, historic integrity and Settings tests passed, and the production frontend built again.
- Authenticated Chromium tests against the existing Express server and disposable PostgreSQL fixture data verified all four accessible assessment rows, exclusion of another owner and archived patient, search/status/NOAC/date/sort, invalid date handling, clear filters, CSV content, single-page landscape filtered index PDF and portrait individual report, accurate signed snapshot and Ed25519 signature with a temporary in-memory key, report-to-list and profile-to-list navigation, interrupted refresh and retry, draft resume, missing signing key error, notification dismissal, pagination (expanded response in memory) and narrow table scrollability. No new test files or registered accounts were created.
- An initial index print generated a trailing blank page. Scoped print CSS was corrected and the final browser print check confirmed one landscape page for the filtered single-row index.
- Existing standalone historical manifests remain unchanged. The current source manifest records the 1.05 baseline and new source digests. All unaffected clinical source files are preserved.

## Delivery

Install and deploy the frontend and backend together because the new index calls the new authenticated metadata endpoint. No database migration is required relative to 1.05. Production GitHub, Vercel, Render and Neon were not changed. Live login, production signing key configuration, multi-browser acceptance, large production dataset performance and independent clinical release authorization remain unverified.
