# NOACare India — Stage 3 Advanced Clinical Evidence Resolution, Maximum Dosing Coverage & Clinical Intelligence Master (`2.0.0-india-hybrid-stage3`)

> [!IMPORTANT]
> Status: **`CLINICAL_RELEASE_REVIEW_PENDING` / `NOT_APPROVED_FOR_AUTONOMOUS_PRESCRIBING`**.
> This implementation runs behind an opt-in feature flag (`VITE_NOACARE_HYBRID_ENGINE === "true"`), **disabled by default in production**, preserving the existing legacy clinical engine as the active default and immediate rollback path.

## 1. Repository, Rollback & Source Integrity Baselines

- **Repository root:** `E:\NOACare` (`origin`: `https://github.com/ajithjr2003-ajah/NOACare.git`, target branch `main` only).
- **Previous baseline commit:** `f8514d3a291409669d48ca4ae53f171863d9f894` (pre-Stage 3 local `main`, backed up at `E:\NOACare_Backups\NOACare_main_backup_f8514d3_stage3\noacare_main_f8514d3.bundle`).
- **Pre-hybrid pushed remote baseline:** `5b7821369de11f0d25ceb70ad7fdee270cd83aac`.
- **Stage 3 Versioned Review Source Lock (`18/18` locked files verified, 0 drift):** [review-source-lock.json](../india-hybrid-stage3/review-source-lock.json) (`manifestSha256`: `e4279418b8904577edbc1412c3b0bd61885b61bc284cf815a8be94f14afdc321`), verified by [verify-stage3-lock.mjs](../../scripts/verify-stage3-lock.mjs) and [india-hybrid-stage3-lock.test.mjs](../../tests/india-hybrid-stage3-lock.test.mjs).
- **Historical Master-30 Source Lock Status (Reported Separately):** [engine-source-lock.json](../master30/engine-source-lock.json) and [update30-unified-review.test.mjs](../../tests/update30-unified-review.test.mjs) remain untouched and intentionally fail closed on `package-lock.json` (Vite `8.3.6 -> 8.4.4` from historical commit `381da00`) plus evolved source modules; historical Master-30 was never falsely marked as passing or weakened.

## 2. Authenticated Indian Clinical Evidence Inventory & Rule-Level Mapping (`16/16` Traceable Rules)

Source modules: [indiaHybridEvidenceRegistry.mjs](../../src/clinicalRules/indiaHybridEvidenceRegistry.mjs) (`16` total rules: `13` executable, `3` reference-only, `2` conflicting rules isolated) and [indiaIngredientEngines.mjs](../../src/clinicalRules/indiaIngredientEngines.mjs).

| Active Ingredient | Primary Reference / Brands | Authenticated Provenance & Dates | Stage 3 Rule-Level Isolation & Coverage |
| --- | --- | --- | --- |
| **Apixaban** | Pfizer India `Eliquis` (`PFIZER_INDIA_PI`), clinician-confirmed generics (`Elixaban`), isolated `Sanoxaban` | `India_Eliquis_Pfizer_April_2025.pdf` (`LPDELI042025`, 30 pp.) | Executable for NVAF (2-of-3 criteria, invariant resolution when missing non-material inputs cannot alter decision, CrCl `15–29` severe caution), Acute DVT/PE (`10 mg BID` d1–7, `5 mg BID` d8+), Extended VTE (`2.5 mg BID`). Never imports NVAF reduction criteria into acute VTE. `Sanoxaban` renal conflict isolated to `REFERENCE_ONLY`. |
| **Rivaroxaban** | Bayer `Xarelto` India (`BAYER_XARELTO_INDIA`), Abbott `Rivaxa` (`RIVAXA`), confirmed generics (`Rovor`, `Ixarola`, `Rivaban`) | Bayer India `15/20 mg` insert (`2024_02`, `2024-12-16`, SHA-256 `e7b01d72`) + `2.5 mg` (`2026_01`); excludes mislabeled FDA `4299056` | Executable for NVAF (`20`/`15 mg OD`), Acute DVT d1–21 (`15 mg BID`), Extended VTE (`10`/`20 mg OD`). **Stage 3 Rule Isolation:** Bayer DVT maintenance (`>=22d`) at CrCl `30–49 mL/min` is now executable (`20 mg OD` per Bayer `§4.2`), while `RIVAXA` (`INDIA109`) retains isolated `15 mg` PK `CONDITIONAL_DOSING`. Acute PE (`INDIA109_RIVAXA_PE_INDICATION_HOLD` / Bayer `§4.1` omission) remains `REFERENCE_ONLY`. |
| **Dabigatran etexilate** | BI `Pradaxa` India (`PRADAXA_INDIA_PI`), Natco `Dabigat`, Torrent `Afogatran` (AF-isolated), Abbott `Dablexa` | `India_Pradaxa_PI_Revision_03-Jan-2020.pdf` (37 pp., SHA-256 `ee0131b0`); CDSCO/NPPA 75/110/150 mg records; excludes mislabeled FDA `5309425` | Executable (`150 mg BID` standard `<75 yr`, `CrCl >50`, `>=5d` VTE parenteral lead-in; `110 mg BID` for age `>=80` or `verapamil`). **CrCl `<30`** strictly contraindicated. **Stage 3 Rule Isolation:** `AFOGATRAN` adult NVAF pathway isolated as `CONDITIONAL_DOSING` while its VTE conflict stays `REFERENCE_ONLY`; `Dablexa` pack-restriction remains `REFERENCE_ONLY`. |
| **Edoxaban** | Zuventus `Supexa OD` / CDSCO Feb 2025 Approved Reference (`SUPEXA_OD_INDIA_PI`) | CDSCO SEC/New Drug List (`20-Feb-2025`, 15/30/60 mg) + Zuventus public PIL (`2025-05`); controlled manufacturer PI PDF absent (`EDOXABAN-IN-GAP`) | **Stage 3 Rule-Level Split:** Non-conflicted adult baseline (`IN_HYB_EDO_CD_15A`: age `18–79`, CrCl `15–95` NVAF or `>=5d` parenteral lead-in VTE, weight recorded, no HIV PI, non-15 mg pack) isolated to `CONDITIONAL_DOSING` (with `dose: null` and `60`/`30 mg` conditional regimens pending controlled PI sign-off). Localized conflicts (`IN_HYB_EDO_REF_15B`: age `>=80`, HIV PI, `CrCl >95` NVAF, `15 mg` monotherapy, missing VTE lead-in) remain strictly `REFERENCE_ONLY`. Never imports EU Lixiana or US Savaysa rules. |

## 3. Adaptive Engine, Expanded DDI & Switching Intelligence

- **Missing-Information Impact Taxonomy:** [indiaHybridAdaptiveEngine.mjs](../../src/components/indiaHybridAdaptiveEngine.mjs) classifies every absent parameter into `ESSENTIAL_FOR_ELIGIBILITY`, `ESSENTIAL_FOR_DOSE_DETERMINATION`, `ESSENTIAL_FOR_SAFETY_ASSESSMENT`, `RELEVANT_NOT_DOSE_CHANGING` (extreme weight `<45 kg` / `>120 kg`, obesity BMI `>=30`, polypharmacy `>=5`, cancer-associated thrombosis, prior bleeding, antiplatelets, recurrent VTE — monitoring only, never score-based automatic dose reduction), and `OPTIONAL_FOR_PATHWAY`.
- **Hard Safety Guardrails Preserved:** Pediatric (`<18`), AKI/unstable renal (`renalFunctionStability === 'UNSTABLE'`), dialysis, Child-Pugh B/C / coagulopathy, active bleeding, mechanical valve, rheumatic mitral stenosis, APS, pregnancy/lactation, and contraindicated/avoided DDIs suppress dosing safely (`CONTRAINDICATED_OR_NOT_RECOMMENDED`, `dose: null`). Unknown active bleeding never becomes `No`, and eGFR never silently substitutes for Cockcroft–Gault CrCl.
- **Expanded DDI & Switching:** [indiaHybridDdiRegistry.mjs](../../src/components/indiaHybridDdiRegistry.mjs) adds antiretrovirals (`lopinavir`, `atazanavir`, `efavirenz`, `nevirapine`), antiarrhythmics (`diltiazem`, `digoxin`), antibiotics (`azithromycin`, `ciprofloxacin`, `rifabutin`), antiepileptics (`oxcarbazepine`, `levetiracetam`, `valproate`), NSAIDs (`aceclofenac`, `piroxicam`), SSRIs (`sertraline`, `fluoxetine`, `escitalopram`), and herbals (`ginkgo biloba`, `curcumin`), alongside warfarin, UFH, LMWH, and NOAC switching validation in [indiaHybridSwitching.mjs](../../src/components/indiaHybridSwitching.mjs).
- **Compact Card UI:** [IndiaHybridCardsPanel.jsx](../../src/components/IndiaHybridCardsPanel.jsx) displays `Drug name`, `Dose` (when `EVIDENCE_SUPPORTED`), `Frequency`, `Phase`, `Clinical status`, and essential safety alert upfront, with reasoning, criteria, evidence provenance, DDI, switching, and monitoring in expandable sections.

## 4. Clinical Coverage Comparison & Hold Resolution (`15` / `520` / `1,600` Scenarios)

| Suite | Scenarios / NOAC Evals | Evidence Supported | Conditional Dosing | Reference Only | Contraindicated | Incorrect Dose / Unsafe Leakage | Report Link |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Comparator Baseline** | `15` / `60` (`100%` `16/16` trace) | `15` (`0` legacy Apixaban) | `20` | `9` | `16` | **`0` / `0`** | [validation-matrix-report.json](./validation-matrix-report.json) |
| **Stage 2 520 Matrix** | `520` / `2,080` | `870` (`100%` routine PI) | `290` | `610` | `310` | `0` / `0` | Archived in Stage 2 baseline `c7d6c71`/`f8514d3` |
| **Stage 3 520 Matrix** | `520` / `2,080` | **`890`** (`+20`, `100%` routine PI) | **`630`** (`+340` isolated Edoxaban/Afogatran) | **`250`** (`-360`) | `310` (preserved) | **`0` / `0`** | [clinical-validation-500-report.json](./clinical-validation-500-report.json) |
| **Stage 3 1,600 Suite** | `1,600` / `6,400` (`880` routine; `1,060` patient `>=1` NOAC; `650` all `3` PI NOACs) | `2,710` (`Apixaban 1,000`, `Rivaroxaban 960`, `Dabigatran 750`, `Edoxaban 0`) | `1,750` (`Apixaban 180`, `Rivaroxaban 180`, `Dabigatran 490`, `Edoxaban 900`) | `860` (`Apixaban 120`, `Rivaroxaban 160`, `Dabigatran 120`, `Edoxaban 460`) | `1,080` (`Apixaban 300`, `Rivaroxaban 300`, `Dabigatran 240`, `Edoxaban 240`) | **`0` / `0`** | [clinical-validation-1600-report.json](./clinical-validation-1600-report.json) |

### `2,080` Evaluation Hold Reconciliation ([hold-reconciliation-2080-report.json](./hold-reconciliation-2080-report.json))

- **`380` Hold Transitions Resolved Safely via Rule-Level Evidence Isolation:**
  - `340` Edoxaban `MISSING_EVIDENCE` (`REFERENCE_ONLY -> CONDITIONAL_DOSING`, `dose: null`, `IN_HYB_EDO_CD_15A`) for adult `18–79` non-conflicted CDSCO baseline cases.
  - `20` Rivaroxaban Bayer DVT maintenance (`>=22d`, `CrCl 30–49`, `CONFLICTING_PRESCRIBING_INFORMATION -> EVIDENCE_SUPPORTED 20 mg OD`, `IN_HYB_RIV_DVT_CONT_09`) isolated from Rivaxa `15 mg` PK pathway.
  - `20` Dabigatran `Afogatran` adult AF (`CONFLICTING_PRESCRIBING_INFORMATION -> CONDITIONAL_DOSING`, `IN_HYB_DAB_NVAF_AFOG_14`) isolated from VTE conflict.
- **Preserved Necessary Holds (`100%` Retained):** `20` Edoxaban `MISSING_EVIDENCE` `REFERENCE_ONLY`, `120` `CONFLICTING_PRESCRIBING_INFORMATION` (`Sanoxaban`, `Dablexa`, Bayer `§4.1` acute PE omission, Edoxaban `age >=80`/`HIV PI`), `20` `BRAND_VERIFICATION_ISSUE`, `270` `MISSING_PATIENT_INFORMATION`/`CLINICALLY_NECESSARY_SPECIALIST_REVIEW`, `310` `CONTRAINDICATION`, and `80` `UNSUPPORTED_INDICATION` (`LVT`).

## 5. Verification Results (Observed After Final Code Edits)

- **Backend Test Suite (`cd backend && npm test`):** **`601 / 601` PASS** (`0` fail).
- **Frontend Test Suite (`cd frontend && npm test`):** **`3,023 / 3,024` PASS**, **`1` intentional fail-closed historical lock check** in [update30-unified-review.test.mjs](../../tests/update30-unified-review.test.mjs) (`Frozen review source differs: package-lock.json`); [india-hybrid-master.test.mjs](../../tests/india-hybrid-master.test.mjs) (`8/8` pass) and [india-hybrid-stage3-lock.test.mjs](../../tests/india-hybrid-stage3-lock.test.mjs) (`2/2` pass).
- **ESLint (`cd frontend && npm run lint`):** **`0` errors, `0` warnings** (`--max-warnings 0`).
- **Production Builds (`vite v8.4.4`, `172` modules):** Both `VITE_NOACARE_HYBRID_ENGINE=true` and default flag-off production `dist/` builds succeeded cleanly (default flag-off `dist/` restored on disk).
- **Isolated Playwright Hybrid Browser E2E (against synthetic `PGlite` `127.0.0.1:55433` + backend `127.0.0.1:5001` + preview `5173`):** Passed end-to-end (`HYBRID_DIST_E2E_ALL_PASSED`), verifying unit normalization (`lb -> kg`), Stage 3 compact cards with `Phase:` and `Conditional Dosing` for Edoxaban, disclaimer text, Step 5 persistence review, and PostgreSQL completion save.

## 6. Production Protection, Rollback & Remaining Gates

- **Live Protection Confirmed:** Zero pushes made to GitHub `origin/main`; zero Render/Vercel deploys triggered; live Neon PostgreSQL database untouched; `VITE_NOACARE_HYBRID_ENGINE` remains disabled by default.
- **Rollback Procedures:**
  - Feature-flag disablement: keep `VITE_NOACARE_HYBRID_ENGINE` unset or `'false'` on Vercel Production.
  - Git rollback: revert/reset local `main` to `f8514d3a291409669d48ca4ae53f171863d9f894` (pre-Stage 3 bundle `E:\NOACare_Backups\NOACare_main_backup_f8514d3_stage3\noacare_main_f8514d3.bundle`) or `5b7821369de11f0d25ceb70ad7fdee270cd83aac`.
- **Remaining Gates Prior to Clinical Promotion:**
  1. Explicit GitHub push authorization to `origin/main` + Render Staging / Vercel Preview (`VITE_NOACARE_HYBRID_ENGINE=true` preview-only) + synthetic Neon test branch verification.
  2. Controlled Indian Supexa OD PDF authentication (`EDOXABAN-IN-GAP`), Rivaroxaban acute PE Bayer insert review, current Pradaxa India PI post-2020 pack currency verification, and signed independent clinical release authorization.
