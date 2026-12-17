# NOACare clinical-rule patch — 03 Dec 2026

## Files to replace
- `frontend/src/clinicalRules/apixabanRules.js`
- `frontend/src/clinicalRules/dabigatranRules.js`

## New focused regression tests
- `frontend/src/clinicalRules/test-apixaban-profile-attribution.mjs`
- `frontend/src/clinicalRules/test-dabigatran-eu-pgp-regression.mjs`

## Changes
1. Apixaban Child–Pugh A/B information is now attributed according to the selected product profile. The APIGY profile no longer displays wording belonging to the Dr. Reddy's PI.
2. Dabigatran EU interaction screening now separately classifies the strong P-gp inhibitors explicitly contraindicated in the supplied EU SmPC: dronedarone, systemic ketoconazole, itraconazole, cyclosporine/ciclosporin, and the fixed-dose glecaprevir/pibrentasvir combination.
3. Amiodarone, quinidine and verapamil remain review/precaution interactions, not contraindications under this EU classification. Tacrolimus remains not-recommended/review, not a contraindication. Topical ketoconazole is not classified as the systemic contraindication.
4. An isolated glecaprevir entry requires ingredient/product verification; it is not automatically treated as the fixed-dose combination.
5. EU adult NVAF and adult DVT/PE pathways now receive a manual-review flag until the final European Commission decision and current revised SmPC are verified. The supplied 2026 75 mg SmPC section 4.1 does not list those adult indications; the separate 17-Sep-2026 CHMP positive opinion describes a proposed indication update, which is not itself proof of final authorisation.

## Verification run in the working copy
- `node frontend/src/clinicalRules/test-apixaban-profile-attribution.mjs` — PASS (3 assertions)
- `node frontend/src/clinicalRules/test-dabigatran-eu-pgp-regression.mjs` — PASS (15 assertions)
- `node --check` on both modified rule modules — PASS

The full application build and complete existing suite were not run against the user's local E:\\NOACare project. These changes are software corrections and regression checks, not clinical validation or regulatory sign-off.

## Deliberately not changed
- Rule versions were not incremented just to satisfy a stale test expectation.
- The shared adapter, UI fields, state, API contracts, database schema, and dose-calculation logic were not modified.
- No database was accessed or changed.
