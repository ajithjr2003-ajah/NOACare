# NOACare India — Stage 4 Advanced Therapeutic Coverage & Clinical Precision Master (`2.1.0-india-hybrid-stage4`)

> [!IMPORTANT]
> Status: **`CLINICAL_RELEASE_REVIEW_PENDING` / `NOT_APPROVED_FOR_AUTONOMOUS_PRESCRIBING`**.
> This implementation remains gated behind `VITE_NOACARE_HYBRID_ENGINE === "true"` (**disabled by default in production**), preserving the existing live Render/Vercel/Neon deployment untouched.

## 1. Repository, Rollback & Historical Integrity Baselines

- **Repository root:** `E:\NOACare` (`origin`: `https://github.com/ajithjr2003-ajah/NOACare.git`, target branch `main` only).
- **Pre-Stage 4 local baseline:** `e6f84936d9ff68a6170b8b6012d972c66335061a` (verified bundle `E:\NOACare_Backups\NOACare_main_backup_stage3_final\noacare_main_stage3.bundle`).
- **Stage 4 Versioned Review Source Lock (`23/23` locked files verified, `0` drift):** [review-source-lock.json](./review-source-lock.json) (`manifestSha256`: `4b2d39f2e84faf73091e8b2ba10e9b4edf41ec60a132febf33f89a664129abaf`), enforced by [verify-stage4-lock.mjs](../../scripts/verify-stage4-lock.mjs) and [india-hybrid-stage4-lock.test.mjs](../../tests/india-hybrid-stage4-lock.test.mjs).
- **Preserved Historical Integrity Archives (Reported Separately, Unmodified):**
  - Master-30 lock ([engine-source-lock.json](../master30/engine-source-lock.json) / [update30-unified-review.test.mjs](../../tests/update30-unified-review.test.mjs)): untouched on disk and intentionally fails closed (`package-lock.json` evolution).
  - Stage 3 lock ([review-source-lock.json](../india-hybrid-stage3/review-source-lock.json) / [india-hybrid-stage3-lock.test.mjs](../../tests/india-hybrid-stage3-lock.test.mjs)): untouched on disk and reports expected evolution across the `6` upgraded Stage 4 modules (`indiaHybridEvidenceRegistry.mjs`, `indiaIngredientEngines.mjs`, `indiaHybridDdiRegistry.mjs`, `indiaHybridSwitching.mjs`, `indiaHybridAdaptiveEngine.mjs`, `IndiaHybridCardsPanel.jsx`).

## 2. Indian Evidence Acquisition, Reconciliation & Lifecycle Registry (`16/16` Traceable Rules)

Source: [indiaHybridEvidenceRegistry.mjs](../../src/clinicalRules/indiaHybridEvidenceRegistry.mjs) (`16` traceable rules, `10`-stage `LIFECYCLE_STAGES`, `8` inventory sources):
- **Controlled Local Manufacturer PDFs Preserved:** Pfizer India `Eliquis` (`India_Eliquis_Pfizer_April_2025.pdf`, `LPDELI042025`), Bayer India `Xarelto` (`2024_02` / `2026_01` SHA-256 verified inserts), BI `Pradaxa` India (`India_Pradaxa_PI_Revision_03-Jan-2020.pdf`), plus isolated conflicts (`Sanoxaban`, `Dablexa`, `Afogatran` VTE, `Rivaxa` `INDIA109`). Mislabeled US FDA files remain explicitly excluded.
- **Stage 4 Acquired Web/Regulatory Notices (Quarantined Until Controlled PI Review):**
  - **Zuventus `Supexa OD` (Edoxaban):** CDSCO SEC/New Drug approval (20-Feb-2025, 15/30/60 mg tablets, Phase IV condition) + MIMS India/Zuventus public monograph (`60 mg OD`; `30 mg OD` for `weight <=60 kg`, `CrCl 15–50`, listed P-gp inhibitors). Because controlled manufacturer PDF (`Supexa_OD_PI.pdf`) remains absent locally (`EDOXABAN-IN-GAP`), **no autonomous numerical `EVIDENCE_SUPPORTED` prediction (`dose: null` policy preserved!)** is issued — non-conflicted adult baseline (`IN_HYB_EDO_CD_15A`) emits `CONDITIONAL_DOSING` (`subtype: CONDITIONAL_NUMERICAL_REGIMEN` with `hasNumericalDose: false`) while localized conflicts (`age >=80`, HIV PI, `CrCl >95` NVAF, `15 mg` monotherapy, missing VTE lead-in) remain `REFERENCE_ONLY`.
  - **CDSCO `Xarelto` 15/20 mg Approval (02-Sep-2014):** Recorded in inventory (`EV_IN_CDSCO_XARELTO_PE_2014`, `lifecycleStage: CONFLICTING`) without auto-overriding the local Bayer `2024_02 §4.1` PE omission or `Rivaxa` `INDIA109` hold.
- **Dabigatran Clinical Precision Gain:** When clinicians resolve the Pradaxa India `§4.2` individualized bleeding/GI risk threshold (`CrCl 30–50`, `age 75–79`, or GI risk) via explicit selection (`dabigatranBleedSelection = 'PREFER_110' | 'PREFER_150'`) or normalized Indian verapamil brand input (e.g., `Calaptin`), Dabigatran cleanly promotes from `MULTIPLE_EVIDENCE_SUPPORTED_CONDITIONAL_OPTIONS` to `CONFIRMED_PATIENT_SPECIFIC_NUMERICAL_DOSE` (`110 mg BID` or `150 mg BID`).

## 3. Stage 4 Architecture Modules Added & Upgraded

1. **Structured Classification Subtypes & Machine-Readable Flags (`HYBRID_RESULT_SUBTYPES`, `outputFlags`):** Every card includes one of `10` deterministic subtypes plus explicit booleans (`hasNumericalDose`, `hasFrequency`, `isPatientSpecific`, `unresolvedConditionsRemain`, `clinicalApprovalRequired`, `eligibleForClinicalDisplay`, `conditionalNumericalOptionCount`). Null doses are never counted as confirmed numerical predictions.
2. **Clinical Decision Consistency Validator ([indiaClinicalConsistencyValidator.mjs](../../src/components/indiaClinicalConsistencyValidator.mjs)):** Independently audits every card pre-return (`validateIndiaHybridConsistency`) and quarantines any contradictory numerical dose (`eligibleForClinicalDisplay = false`, `dose = null`, `status = REFERENCE_ONLY`). Also validates historical Stage 1–3 payload compatibility (`validateHistoricalAssessmentCompatibility`).
3. **Adaptive Clinical Questionnaire ([indiaAdaptiveQuestionnaire.mjs](../../src/components/indiaAdaptiveQuestionnaire.mjs)) & Live UI Wiring ([IndiaHybridCardsPanel.jsx](../../src/components/IndiaHybridCardsPanel.jsx), [MedicationDetails.jsx](../../src/components/MedicationDetails.jsx)):** Emits minimal targeted follow-up questions only when relevant and immediately recalculates all affected cards upon clinician input.
4. **Treatment Duration, Administration & Special Populations ([indiaTreatmentDurationAndAdmin.mjs](../../src/components/indiaTreatmentDurationAndAdmin.mjs)):** Separates label-fixed phase durations & missed-dose protocols from individualized cessation decisions (`neverAutoDiscontinueByElapsedTime: true`), and evaluates `12` special populations (`riskScoresNeverAutoReduceDose: true`).
5. **Expanded DDI & Brand Normalizer ([indiaHybridDdiRegistry.mjs](../../src/components/indiaHybridDdiRegistry.mjs)):** Adds `MEDICATION_BRAND_SYNONYMS` (`Ecosprin`, `Plavix`, `Clopilet`, `Deplatt`, `Brilinta`, `Cordarone`, `Calaptin`, `Brufen`, `Dolo`, `Glycomet`, `Lasix`, etc.) shared between DDI screening and ingredient engines (`Calaptin -> Verapamil` triggers `110 mg BID` Dabigatran!), plus SNRIs/SSRIs, fluoroquinolones, `isavuconazole`, `topiramate`, `garlic extract`, `ginseng` — never assuming unknown drugs safe.
6. **India Switching Coverage Matrix ([indiaHybridSwitching.mjs](../../src/components/indiaHybridSwitching.mjs), [india-switching-coverage-matrix.json](./india-switching-coverage-matrix.json)):** Separates `10` `EXECUTABLE_INDIA_PI`, `22` `PARTIALLY_SUPPORTED_CLINICAL_GUIDANCE`, and `12` `REFERENCE_ONLY_EVIDENCE_GAP` pairs across Warfarin, UFH, LMWH, and all `4` NOACs.

## 4. Numerical Dosing Coverage & Comparative Validation (`520` / `1,600` / `3,200` Scenarios)

- **Comparison Report ([stage2-vs-3-vs-4-comparison.json](./stage2-vs-3-vs-4-comparison.json)):**
  - Unchanged `520` Suite (`2,080` evals): `890` confirmed numerical supported, `630` conditional (numerical options), `250` reference-only, `310` contraindicated (`0` incorrect doses, `0` leakage; matches Stage 3 with Stage 2 `870` baseline preserved for comparison).
  - Unchanged `1,600` Suite (`6,400` evals): `2,710` supported, `1,750` conditional, `860` reference-only, `1,080` contraindicated (`0` incorrect doses, `0` leakage).
- **Stage 4 `3,200`-Scenario / `12,800`-Evaluation Suite ([india-hybrid-3000-matrix.mjs](../../scripts/india-hybrid-3000-matrix.mjs), [clinical-validation-3200-report.json](./clinical-validation-3200-report.json)):**
  - **Patient Cases with `>=1` Supported Numerical Dose:** `2,140` / `3,200` (`2,000` with `>=2` supported numerical doses).
  - **Drug Evaluations:** **`5,600`** confirmed numerical doses (`Apixaban 2,140`, `Rivaroxaban 1,920`, `Dabigatran 1,540`, `Edoxaban 0`), **`3,580`** conditional with numerical options (`0` conditional without options), **`1,620`** reference-only (`720` specialist review), **`2,000`** contraindicated.
  - **By Indication:** `NVAF` (`2,300` cases -> `3,760` numerical / `2,580` cond / `860` ref / `2,000` contra), `DVT` (`600` -> `1,440` / `840` / `120` / `0`), `PE` (`80` -> `160` / `80` / `80` / `0`), `EXTENDED_VTE` (`80` -> `240` / `80` / `0` / `0`), `LVT` (`140` -> `0` / `0` / `560` / `0`).
  - **Safety & Accuracy:** **`0` incorrect numerical doses, `0` incorrect frequencies, `0` unsafe recommendation leakage, `0` consistency validation failures, `16/16` traceability**.

## 5. Observed Verification Results After Final Code Edits

- **Backend Test Suite (`cd backend && npm test`):** **`601 / 601` PASS** (`0` failures).
- **Frontend Test Suite (`cd frontend && npm test`):** **`3,030 / 3,032` PASS**; **`2` intentional historical source-lock failures** preserved unmodified:
  - [update30-unified-review.test.mjs](../../tests/update30-unified-review.test.mjs) (Master-30 `package-lock.json` evolution).
  - [india-hybrid-stage3-lock.test.mjs](../../tests/india-hybrid-stage3-lock.test.mjs) (Stage 3 source archive reflecting the `6` Stage 3 -> Stage 4 upgraded files).
  - [india-hybrid-master.test.mjs](../../tests/india-hybrid-master.test.mjs) (`8/8` pass), [india-hybrid-stage4.test.mjs](../../tests/india-hybrid-stage4.test.mjs) (`6/6` pass, including consistency mutation tests), and [india-hybrid-stage4-lock.test.mjs](../../tests/india-hybrid-stage4-lock.test.mjs) (`2/2` pass).
- **ESLint (`npm run lint -- --max-warnings 0`):** `0` errors, `0` warnings.
- **Production Builds (`vite v8.4.4`, `175` modules):** Both `VITE_NOACARE_HYBRID_ENGINE=true` and default flag-off builds succeeded cleanly (default flag-off `dist/` restored on disk).
- **Isolated Playwright Hybrid Browser E2E (against synthetic `PGlite` `127.0.0.1:55433` + backend `127.0.0.1:5001` + preview `5173`):** `HYBRID_DIST_E2E_ALL_PASSED` (verified `2.1.0-india-hybrid-stage4`, `Consistency Audit: PASSED`, `Phase:`, `lb` conversion, compact cards, Step 5 & PostgreSQL save).

## 6. Remaining Clinical & Deployment Gates + Rollback

1. Explicit user authorization before pushing local `main` to GitHub `origin/main`.
2. Render Staging + Vercel Preview (`VITE_NOACARE_HYBRID_ENGINE=true` preview-only) + isolated synthetic Neon branch end-to-end validation.
3. Clinical evidence closure & sign-off for controlled `Supexa OD` PI (`EDOXABAN-IN-GAP`), Bayer/Rivaxa acute PE authorization, and post-2020 BI Pradaxa currency.
- **Rollback:** Keep `VITE_NOACARE_HYBRID_ENGINE` unset/`false` in production, or reset local `main` to `e6f84936d9ff68a6170b8b6012d972c66335061a` (`E:\NOACare_Backups\NOACare_main_backup_stage3_final\noacare_main_stage3.bundle`).
