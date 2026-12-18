# NOACare India — Hybrid Evidence-Based Adaptive Clinical Engine Master

> [!IMPORTANT]
> Status: **`CLINICAL_RELEASE_REVIEW_PENDING` / `NOT_AUTHORIZED_FOR_AUTONOMOUS_PRESCRIBING`**.
> This implementation runs behind an opt-in feature flag (`VITE_NOACARE_HYBRID_ENGINE === "true"`), **disabled by default in production**, preserving the existing validated engine untouched as the active default and immediate rollback baseline.

## 1. Release Baseline & Rollback References

- **Repository root:** `E:\NOACare` (`origin`: `https://github.com/ajithjr2003-ajah/NOACare.git`, active branch `main`).
- **Pre-hybrid baseline & rollback commit SHA:** `5b7821369de11f0d25ceb70ad7fdee270cd83aac` (live production baseline prior to `0b30ab6`: `e7aa4cbad09cd2548be30a8ecb44e87d52ab7367`).
- **Local pre-hybrid backup bundle:** `E:\NOACare_Backups\NOACare_main_backup_hybrid_20261218\noacare_main_5b78213.bundle`.
- **Database schema baseline:** [000_baseline_current_schema.sql](../../../backend/migrations/000_baseline_current_schema.sql) and [001_schema_migrations.sql](../../../backend/migrations/001_schema_migrations.sql) (`6` core tables; no production DDL changes required).

## 2. Clinical Rule Change Report & Centralized Evidence Registry

Source module: [indiaHybridEvidenceRegistry.mjs](../../src/clinicalRules/indiaHybridEvidenceRegistry.mjs) & [indiaIngredientEngines.mjs](../../src/clinicalRules/indiaIngredientEngines.mjs).

| Active Ingredient | Primary Reference Product | Document Provenance Verified | Verification Status | Hybrid Behavior |
| --- | --- | --- | --- | --- |
| **Apixaban** | Pfizer India `Eliquis` (`PFIZER_INDIA_PI`) | `India_Eliquis_Pfizer_April_2025.pdf` (`LPDELI042025`) | `VERIFIED_INDIAN_PI_PROTOTYPE` | Executable for NVAF (2-of-3 criteria), Acute DVT/PE (`10 mg` BID d1–7, `5 mg` BID d8+), Extended VTE (`2.5 mg` BID). `Sanoxaban` renal wording remains isolated; verified generics may inherit ingredient rules. |
| **Rivaroxaban** | Bayer `Xarelto` India (`BAYER_XARELTO_INDIA`) / Abbott `Rivaxa` (`RIVAXA`) | `15/20 mg` (`2024_02` SHA-256 `e7b01d72...`), `10 mg` (`30b6781c...`), `2.5 mg` (`2026_01` SHA-256 `314ea800...`); mislabeled US FDA PDF (`4299056`) excluded | `VERIFIED_INDIAN_INSERT_ALIGNED_WITH_FDA` (NVAF & DVT); `CONFLICT_REQUIRES_REVIEW` (Acute PE & Extended VTE) | Executable for adult NVAF (`20 mg` OD CrCl ≥50, `15 mg` OD CrCl 30–49) and DVT (`15 mg` BID d1–21, `20 mg` OD d22+ at CrCl ≥50). Acute `PE` and `Rivaxa` vs `Bayer` DVT continuation CrCl 15–49 difference remain held/conditional. |
| **Dabigatran etexilate** | Boehringer Ingelheim `Pradaxa` India (`PRADAXA_INDIA_PI`) | `India_Pradaxa_PI_Revision_03-Jan-2020.pdf` (37 pp.); mislabeled US FDA PDF (`5309425`) excluded | `HISTORICAL_INDIAN_PI_REVERIFY_CURRENCY` (`Dablexa`/`Afogatran`: `CONFLICT_REQUIRES_REVIEW`) | CrCl `<30 mL/min` is strictly `CONTRAINDICATED_OR_NOT_RECOMMENDED` (US FDA `75 mg` BID is never imported). Adult eligible assessments render `CONDITIONAL_DOSING` (`150 mg` vs `110 mg` BID) pending current insert verification & individualized bleeding risk check. |
| **Edoxaban** | Zuventus `Supexa OD` / CDSCO Feb 2025 Reference (`SUPEXA_OD_INDIA_PI`) | CDSCO 2025 New Drug List (p. 1 row 5, `2025-02-20`) & Zuventus public page/PIL (`EDOXABAN-IN-GAP`) | `EVIDENCE_GAP_MANUAL_REVIEW_ONLY` | Strictly `REFERENCE_ONLY` (or `CONTRAINDICATED_OR_NOT_RECOMMENDED` when CrCl `<15`/hard stop triggers). Never leaks patient-specific dosing or imports US Savaysa/EU Lixiana rules. |

## 3. Existing vs New Adaptive Engine Comparison (`validation-matrix-report.json`)

Evaluated across `15` synthetic clinical reference scenarios (`60` individual NOAC evaluations across Apixaban, Rivaroxaban, Dabigatran, Edoxaban) covering NVAF, DVT, PE, LVT, unit conversions (`lb`, `ft_in`, `µmol/L`), renal boundaries (`14.9`, `29.9`, `49.9`), pediatric (`age 17`), hepatic Child-Pugh `C`, unknown active bleeding, dual DDI (`ketoconazole + aspirin`), verified generic inheritance, and unconfirmed custom brands:

- **Existing Legacy Baseline (`Apixaban` single-drug check without Step 4 interactive confirmations):** `0/15` definitive candidates (`MANUAL_REVIEW_REQUIRED` or `BLOCK_AND_CLINICIAN_REVIEW`).
- **India Hybrid Adaptive Engine (`evaluateAllIndiaHybridNoacs`):**
  - `EVIDENCE_SUPPORTED`: `13/60` (`Apixaban` and `Rivaroxaban` verified India pathways)
  - `CONDITIONAL_DOSING`: `15/60` (`Pradaxa` individualized/currency holds, incomplete weight/CrCl/eGFR-unsubstituted, unknown bleeding)
  - `REFERENCE_ONLY` / `CONTRAINDICATED_OR_NOT_RECOMMENDED`: `32/60` (`Edoxaban` gap, pediatric `<18`, CrCl `<15`, Dabigatran CrCl `<30`, Child-Pugh `C`, `LVT`, dual ketoconazole+aspirin, unrecognized custom brand)
  - **Incorrect Dose Recommendations:** `0`
  - **Unsafe Recommendation Leakage:** `0`
  - **Evidence Traceability Coverage:** `15/15` rules (`100%` carrying all 15 metadata fields)
  - **Clinical Regression Failures:** `0`

## 4. Evidence Gap Report

1. **Edoxaban (`EDOXABAN-IN-GAP`):** Controlled Indian PI PDF absent locally; Zuventus `Supexa OD` web/PIL text contains conflicting age-80 reduction wording, 15 mg monotherapy restriction, and HIV protease inhibitor discrepancies.
2. **Dabigatran Currency & Label Conflicts:** Supplied `Pradaxa` India PI is `2020-01-03`; current Indian marketing authorization/currency must be re-verified. `Dablexa` (`§4.2 vs §4.3`) and `Afogatran` (`§4.1 vs §4.2`) retain unresolved internal contradictions.
3. **Rivaroxaban Acute PE & PK Renal Discrepancy:** Both Bayer `15/20 mg` (`§4.1`) and Abbott `Rivaxa` (`INDIA109_RIVAXA_PE_INDICATION_HOLD`) omit verified acute PE authorization; DVT continuation `CrCl 15–49 mL/min` differs between `Rivaxa` (`15 mg` PK option) and `Bayer` (`20 mg` OD).
4. **Anticoagulant Switching Gaps:** `Edoxaban` transitions and specific `NOAC <-> NOAC` timings remain expert consensus / `REFERENCE_ONLY` pending Indian product-specific label authorization.

## 5. API & Database Compatibility Report

- **PostgreSQL Schema:** Zero destructive or breaking schema alterations. Existing `assessments.patient_data` (`jsonb`) stores additive `medicationDetails.hybridAdaptiveReview` without altering tables or rows.
- **API Compatibility:** Existing endpoints (`POST /api/patients`, `PATCH /api/patients/:patientId/assessment/:assessmentId`, `PATCH /api/patients/assessment/:assessmentId`, `/laboratory`, `/medications`, `/complete`) remain backward-compatible with both legacy frontends (omitting `hybridAdaptiveReview`) and opted-in hybrid frontends.
- **Server-Side Safeguard:** [assessmentCompletion.js](../../../backend/validation/assessmentCompletion.js) explicitly rejects tampered `hybridAdaptiveReview` payloads where `requiresClinicianApproval !== true` or `automatedPrescribing !== false`.
- **PostgreSQL Runtime Note:** Local Windows PostgreSQL 19 installation is incomplete (`psql.exe`/`initdb.exe`/`share\timezonesets` missing) and Docker Desktop Linux engine is inactive; E2E verification used isolated embedded PostgreSQL (`PGlite` initialized from `000_baseline_current_schema.sql`). **Actual standalone PostgreSQL / isolated staging Neon DB verification remains required before production promotion.**

## 6. Deployment Safety, Staging Setup & Rollback Instructions

### Production Protection & Opt-In Flag
- **Default Production Flag:** `VITE_NOACARE_HYBRID_ENGINE` is unset (`false` by default in [hybridEngineFlag.mjs](../../src/config/hybridEngineFlag.mjs)). When false/unset, Step 4 and Step 5 render the existing validated UI and send legacy payloads byte-for-byte.
- **Support / Feedback Destination:** Preserved as `noacareissue@gmail.com` via `POST /api/pilot/feedback`.

### Isolated Staging / Preview Setup
1. **Separate Synthetic Neon Database:** Create a clean Neon branch (non-production) initialized from [000_baseline_current_schema.sql](../../../backend/migrations/000_baseline_current_schema.sql) and [001_schema_migrations.sql](../../../backend/migrations/001_schema_migrations.sql). Never point staging at production `DATABASE_URL` or copy real patient records.
2. **Isolated Render Staging Backend:** Deploy `backend/` with staging-only `DATABASE_URL` (`?sslmode=verify-full`), staging `JWT_SECRET` (≥32 chars), `NODE_ENV=production`, `FRONTEND_URL=https://<vercel-preview-origin>`, `NOACARE_ADMIN_USER_IDS`.
3. **Vercel Preview Frontend:** Deploy `frontend/` preview pointing `/api/(.*)` only to the staging Render URL (do **not** proxy preview builds to production `noacare.onrender.com`), with `VITE_NOACARE_HYBRID_ENGINE=true` set **strictly on Preview scope** while leaving Production scope unset.

### Rollback Instructions
- **Immediate Runtime Rollback:** Ensure `VITE_NOACARE_HYBRID_ENGINE` is unset or `false` on Vercel Production and trigger a clean rebuild/cache clear; the existing engine resumes immediately.
- **Git Rollback:** Restore pre-hybrid local `main` at tag/commit `5b78213` (or live baseline `e7aa4cb`) or restore from `E:\NOACare_Backups\NOACare_main_backup_hybrid_20261218\noacare_main_5b78213.bundle`:
  ```powershell
  git reset --hard 5b7821369de11f0d25ceb70ad7fdee270cd83aac
  ```

## 7. Release Acceptance Gates (Before Production Promotion)

| Gate | Status | Evidence / Blocker |
| --- | --- | --- |
| Existing Backend & Frontend Regressions | Executed | Verified against `npm test` (with preserved Master-30 `package-lock.json` lock behavior documented separately) |
| New Hybrid Clinical Validation Matrix | Passed (`0` unsafe leakage) | [india-hybrid-master.test.mjs](../../tests/india-hybrid-master.test.mjs) & [validation-matrix-report.json](./validation-matrix-report.json) |
| Evidence Traceability (`100%` rules) | Passed (`15/15`) | [indiaHybridEvidenceRegistry.mjs](../../src/clinicalRules/indiaHybridEvidenceRegistry.mjs) |
| Staging Frontend + Render Backend + Actual Neon DB E2E | **Pending External Execution** | Synthetic `dist/` E2E passed on disposable PGlite; staging Neon branch integration required before live activation |
| Independent Clinical & Product Authorization Review | **Pending Clinical Sign-Off** | Dabigatran current PI currency, Edoxaban controlled PI (`EDOXABAN-IN-GAP`), Rivaroxaban acute PE scope require clinical adjudication |
