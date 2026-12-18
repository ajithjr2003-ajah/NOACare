# NOACare India — Hybrid Evidence-Based Adaptive Clinical Engine Master

> [!IMPORTANT]
> Status: **`CLINICAL_RELEASE_REVIEW_PENDING` / `NOT_AUTHORIZED_FOR_AUTONOMOUS_PRESCRIBING`**.
> This implementation runs behind an opt-in feature flag (`VITE_NOACARE_HYBRID_ENGINE === "true"`), **disabled by default in production**, preserving the existing validated engine untouched as the active default and immediate rollback baseline.

## 1. Repository, Deployment & Read-Only Neon Schema Baseline

- **Repository root (`git rev-parse --show-toplevel`):** `E:\NOACare` (`origin`: `https://github.com/ajithjr2003-ajah/NOACare.git`, active branch `main`, no nested `E:\NOACare\NOACare` directory).
- **Pre-hybrid pushed baseline:** `5b7821369de11f0d25ceb70ad7fdee270cd83aac` (preceded by `0b30ab6` and `e7aa4cb`).
- **Backup bundle:** `E:\NOACare_Backups\NOACare_main_backup_hybrid_20261218\noacare_main_5b78213.bundle`.
- **Read-only Neon PostgreSQL inspection (`BEGIN READ ONLY`):** Confirmed target PostgreSQL server **`18.7 (fc890652)`** (`neon.tech`, `sslmode=verify-full`) with the exact `6` tables from [000_baseline_current_schema.sql](../../../backend/migrations/000_baseline_current_schema.sql): `account_verification_audit`, `assessment_amendments`, `assessments`, `healthcare_professionals`, `patients`, `users`. Zero production data was queried or altered, and no production DDL migrations are required.

## 2. Clinical Rule & Evidence Registry Reconciliation

Source modules: [indiaHybridEvidenceRegistry.mjs](../../src/clinicalRules/indiaHybridEvidenceRegistry.mjs) & [indiaIngredientEngines.mjs](../../src/clinicalRules/indiaIngredientEngines.mjs) (`15/15` traceable rules: `12` executable, `3` held/reference-only).

| Active Ingredient | Primary Reference Product | Source Authenticity | Status & Clinical Reasoning |
| --- | --- | --- | --- |
| **Apixaban** | Pfizer India `Eliquis` (`PFIZER_INDIA_PI`) | `India_Eliquis_Pfizer_April_2025.pdf` (`LPDELI042025`) | Executable across NVAF (2-of-3 criteria, including invariant resolution when missing non-material weight/height cannot change outcome), DVT/PE (d1–7 `10 mg BID`, d8+ `5 mg BID`), Extended VTE (`2.5 mg BID`). `Sanoxaban` renal conflict isolated (`CONFLICTING_PRESCRIBING_INFORMATION`). |
| **Rivaroxaban** | Bayer `Xarelto` India (`BAYER_XARELTO_INDIA`) / Abbott `Rivaxa` (`RIVAXA`) | Verified Bayer inserts (`10/15/20 mg` `2024_02`, `2.5 mg` `2026_01`); excludes mislabeled FDA Ref ID `4299056` | Executable for NVAF (`20`/`15 mg OD`), Acute DVT (`15 mg BID`), Maintenance DVT `>=50` (`20 mg OD`), Extended VTE (`10`/`20 mg OD` when risk recorded at CrCl `>=50`). **Acute PE (`INDIA109_RIVAXA_PE_INDICATION_HOLD` / Bayer `§4.1` omission)** remains `REFERENCE_ONLY`, and **DVT continuation CrCl `15–49`** remains `CONDITIONAL_DOSING` (`Rivaxa PK 15 mg` vs `Bayer 20 mg`). |
| **Dabigatran etexilate** | Boehringer Ingelheim `Pradaxa` India (`PRADAXA_INDIA_PI`) | `India_Pradaxa_PI_Revision_03-Jan-2020.pdf` (37 pp.); excludes mislabeled FDA Ref ID `5309425` | Executable (`150 mg BID` standard `<75 yr, CrCl >50`; `110 mg BID` if `>=80 yr` or concomitant `verapamil`; VTE requires `>=5d` parenteral lead-in). **CrCl `<30 mL/min`** is strictly `CONTRAINDICATED_OR_NOT_RECOMMENDED` (US FDA `75 mg` is never imported). CrCl `30–50`, age `75–79`, or GI/bleeding risk stays `CONDITIONAL_DOSING`. `Dablexa` and `Afogatran` remain conflicting `REFERENCE_ONLY`. |
| **Edoxaban** | Zuventus `Supexa OD` / CDSCO Feb 2025 Reference (`SUPEXA_OD_INDIA_PI`) | CDSCO Oct 2025 list (`2025-02-20`) & Zuventus public page/PIL (`EDOXABAN-IN-GAP`) | Controlled Indian PI PDF absent locally and Supexa OD wording contains unresolved elderly/15 mg/HIV PI conflicts; remains strictly `REFERENCE_ONLY` (or `CONTRAINDICATED_OR_NOT_RECOMMENDED` at CrCl `<15`/hard stop). Never imports US Savaysa or EU Lixiana rules. |

## 3. Master-30 Regression Investigation (`update30-unified-review.test.mjs`)

- Root cause verified without altering or weakening `verification/master30/engine-source-lock.json` or [update30-unified-review.test.mjs](../../tests/update30-unified-review.test.mjs):
  - `verifySourceLock()` checks `59` Update 30 files sequentially and halts on the first mismatched entry (`package-lock.json`, bumped from Vite `8.3.6 -> 8.4.4` in historical commit `381da00` before our integration, alongside `21` other source files evolved across `6851fe5..origin/main` and this master).
  - Resolving `package-lock.json` back to Master 30 without breaking dependencies or falsifying Master-30 checksums is impossible under Master-30's own rule (*"If the frozen source changes, issue a new reviewed release"*); therefore `update30-unified-review.test.mjs` intentionally remains fail-closed (`1` structural freeze failure alongside all passing runtime tests).

## 4. Clinical Validation Matrix (`520` Scenarios / `2,080` NOAC Evaluations)

Generated via independently derived clinical label expectations in [india-hybrid-500-matrix.mjs](../../scripts/india-hybrid-500-matrix.mjs) ([clinical-validation-500-report.json](./clinical-validation-500-report.json)):

- **Routine Evidence-Backed Indian-PI Dosing Coverage (`240` routine eligible scenarios):** **`100%`** (`69.79%` across all `4` NOACs un-inflated including Edoxaban's `EDOXABAN-IN-GAP` and Rivaroxaban acute PE holds).
- **Separated Status Breakdown (`2,080` evaluations vs legacy baseline `0` unassisted Apixaban candidates):**
  - `EVIDENCE_SUPPORTED`: **`870`**
  - `CONDITIONAL_DOSING`: **`290`**
  - `REFERENCE_ONLY`: **`610`**
  - `CONTRAINDICATED_OR_NOT_RECOMMENDED`: **`310`**
- **Hold Taxonomy Classification Counts:**
  - `MISSING_EVIDENCE`: `430` (Edoxaban controlled PI gap)
  - `CONTRAINDICATION`: `310`
  - `MISSING_PATIENT_INFORMATION`: `200`
  - `CLINICALLY_NECESSARY_SPECIALIST_REVIEW`: `90`
  - `CONFLICTING_PRESCRIBING_INFORMATION`: `80`
  - `UNSUPPORTED_INDICATION`: `80`
  - `BRAND_VERIFICATION_ISSUE`: `20`
  - `UNNECESSARY_IMPLEMENTATION_RESTRICTION`: **`0`**
- **Accuracy & Safety Metrics:**
  - `incorrectDoseOrFrequency`: **`0`**
  - `unsafeRecommendationLeakage`: **`0`**
  - `evidenceTraceabilityCoverage`: **`15/15` (`100%`)**

## 5. Remaining Gates Before Production Activation

1. **Isolated Neon Branch & Staging Deployments (Render Staging + Vercel Preview):** Neither `neonctl` / `NEON_API_KEY` nor `vercel` / `render` CLIs are provisioned locally; create a clean synthetic Neon branch from `000_baseline_current_schema.sql`, point Render Staging and Vercel Preview (`VITE_NOACARE_HYBRID_ENGINE=true` on Preview only) to it, and verify staging browser E2E against actual Neon PostgreSQL.
2. **Independent Clinical Release Review:** Adjudicate current Indian Pradaxa currency (`03-Jan-2020`), Edoxaban controlled PI (`EDOXABAN-IN-GAP`), Rivaroxaban acute PE scope, and sign off production release authorization before setting `VITE_NOACARE_HYBRID_ENGINE=true` on Production.

## 6. Rollback Instructions

- **Runtime Flag Rollback:** Leave `VITE_NOACARE_HYBRID_ENGINE` unset or `false` on Vercel Production (default state).
- **Git Rollback:** Reset to pre-hybrid `main` commit `5b7821369de11f0d25ceb70ad7fdee270cd83aac` (or live baseline `e7aa4cbad09cd2548be30a8ecb44e87d52ab7367`), or restore from `E:\NOACare_Backups\NOACare_main_backup_hybrid_20261218\noacare_main_5b78213.bundle`.
