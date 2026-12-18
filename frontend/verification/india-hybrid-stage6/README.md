# NOACare India — Stage 6 Clinical Accuracy Optimization, Evidence Completion & Release Qualification (`2.3.0-india-hybrid-stage6`)

> [!IMPORTANT]
> Status: **`CLINICAL_RELEASE_REVIEW_PENDING` / `NOT_APPROVED_FOR_AUTONOMOUS_PRESCRIBING`**.
> Feature flag `VITE_NOACARE_HYBRID_ENGINE` remains **disabled by default** in production. Live Vercel, Render, and Neon PostgreSQL remain completely untouched.

## 1. Repository, Rollback & Historical Integrity Baselines

- **Repository root:** `E:\NOACare` (`origin`: `https://github.com/ajithjr2003-ajah/NOACare.git`, target branch `main` only).
- **Pre-Stage 6 baseline:** `fb2271f06d219479b0d9e8d0675eee8a4977bb59` (verified bundle `E:\NOACare_Backups\NOACare_main_backup_stage5_final\noacare_main_stage5.bundle`).
- **Stage 6 Source Lock (`27/27` files across frontend & backend, `0` drift):** [review-source-lock.json](./review-source-lock.json) (`manifestSha256`: `f9bf253d22dc132b1fc25025a5cf627bde6bc0252bba26f10f291cefba8d9903`), verified by [verify-stage6-lock.mjs](../../scripts/verify-stage6-lock.mjs) and [india-hybrid-stage6-lock.test.mjs](../../tests/india-hybrid-stage6-lock.test.mjs).
- **Historical Lock Forensics (Section 19):**
  - **Stage 3 (`18/18` @ `e6f8493`), Stage 4 (`23/23` @ `da45c42`) & Stage 5 (`27/27` @ `fb2271f`):** All untouched manifests pass bit-for-bit against their immutable Git commits.
  - **Master-30 ([engine-source-lock.json](../master30/engine-source-lock.json) / [update30-unified-review.test.mjs](../../tests/update30-unified-review.test.mjs)):** Unrecoverable from repository history (`6851fe5 Initial commit` already had `21` evolved source files vs Master-30 `38/59` match, and `381da00` bumped Vite in `package-lock.json`); preserved unmodified and reported honestly as `1` fail-closed historical lock check.

## 2. Evidence Recovery, Missing-Evidence Requests & Rule Specifications

- **Executable Rule Specifications (`13` executable rules / `16/16` traceable registry):** [executable-rule-specifications.json](./executable-rule-specifications.json) generated via `getExecutableRuleSpecifications()` & `generateEvidenceRuleImpactReport()` in [indiaHybridEvidenceRegistry.mjs](../../src/clinicalRules/indiaHybridEvidenceRegistry.mjs).
- **Exact Missing-Evidence Requests ([missing-evidence-requests.json](./missing-evidence-requests.json)):**
  - `REQ_IN_EDOXABAN_01`: Controlled `Supexa OD` manufacturer PI PDF resolving `§4.2` age-80 conflict, `§4.4` 15 mg monotherapy limit, and `§§4.2–4.5` P-gp/HIV PI wording (kept honest at `0` autonomous or conditional numerical predictions until verified).
  - `REQ_IN_RIVAROXABAN_PE_02`: Controlled Bayer India 15/20 mg insert resolving `§4.1` acute PE omission against CDSCO 02-Sep-2014 approval and `Rivaxa` `INDIA109` hold.
  - `REQ_IN_PRADAXA_CURRENCY_03`: Post-2020 BI India Pradaxa pack currency confirmation + `Dablexa` `§§4.2–4.3` & `Afogatran` VTE scope resolution.

## 3. Backend Clinical Verification Hardening (`indiaHybridServerVerifier.cjs`)

Updated [indiaHybridServerVerifier.cjs](../../../backend/validation/indiaHybridServerVerifier.cjs) and [patients.js](../../../backend/routes/patients.js) to close **all 10 bypass vectors** without any PostgreSQL schema migration (`assessments.patient_data` JSONB `hybridModeLock` + `hybridAdaptiveReviewStale` + canonical `inputDigest`):
1. Omitting `hybridAdaptiveReview` on a server-locked (`hybridModeLock === true`) or server-required (`NOACARE_HYBRID_VERIFICATION_MODE=required`) draft is blocked atomically inside `PATCH /medications` SQL (`COALESCE((patient_data -> 'hybridModeLock')::boolean, FALSE) IS NOT TRUE`) and `PATCH /complete` (`validateIndiaHybridPayload`).
2. `hybridAdaptiveReview: null` and legacy-shaped payloads on hybrid-locked drafts are rejected.
3. Stripped baseline fields (`age`, `sex`, `indication`, `activeBleeding`, `medicationReconciliationStatus`) are rejected.
4. Non-India `regulatoryRegion` is rejected.
5. Obsolete `engineVersion !== '2.3.0-india-hybrid-stage6'` and obsolete `ruleId` not in active registry are rejected.
6. Any Step 1 (`PATCH /:patientId/assessment/:assessmentId`), Step 2 (`PATCH /assessment/:assessmentId`), or Step 3 (`PATCH /assessment/:assessmentId/laboratory`) edit marks `hybridAdaptiveReviewStale: true`, blocking completion until Step 4 recomputes.
7. Forged `CLINICALLY_APPROVED` / `automatedPrescribing` flags and replayed snapshots (`inputDigest` mismatch) are rejected.
8. Non-hybrid legacy drafts omit `hybridAdaptiveReview` and keep single-query SQL parity (`605/605` backend tests passing).

## 4. Consistency Validator, DDI, Brands & `42`-Pair Switching Audit

- **Consistency Validator ([indiaClinicalConsistencyValidator.mjs](../../src/components/indiaClinicalConsistencyValidator.mjs)):** Independently verifies `clinicalRegion === 'INDIA'`, active `ruleId` membership, unit structure (`mg`) across confirmed/conditional options, and rejects any coexisting blocking safety alert/legacy flag alongside `EVIDENCE_SUPPORTED`.
- **`42`-Pair Anticoagulant Switching Audit ([india-switching-coverage-matrix.json](./india-switching-coverage-matrix.json)):** Reconciles all `7` entities (`warfarin`, `ufh`, `lmwh`, `apixaban`, `rivaroxaban`, `dabigatran`, `edoxaban`; `7 × 6 = 42` directed non-self transitions): **`36` DOAC-evaluated transitions** (`10` `EXECUTABLE_INDIA_PI`, `14` `PARTIALLY_SUPPORTED_CLINICAL_GUIDANCE`, `12` `REFERENCE_ONLY_EVIDENCE_GAP`) plus **`6` explicitly documented `EXCLUDED_NON_NOAC_TRANSITION` pairs** (`Warfarin <-> UFH/LMWH`, `UFH <-> LMWH`).
- **DDI Catalog ([india-ddi-coverage-report.json](./india-ddi-coverage-report.json)) & Brand Registry ([india-brand-registry-snapshot.json](./india-brand-registry-snapshot.json)):** **`68`** curated interacting entries, **`24`** curated safe co-meds, **`48`** longest-first brand synonyms (including TB rifampicin combos & dual antiplatelets), and **`16`** verified Indian DOAC brand entries (`Apigat`, `Xaroban`, `Rovor`, `Ixarola`, `Rivaban`, `Elixaban`, `Eliquis`, `Sanoxaban`, `Apigy`, `Xarelto`, `Rivaxa`, `Pradaxa`, `Dabigat`, `Afogatran`, `Dablexa`, `Supexa OD`).

## 5. Coverage Comparison (`Stage 2 -> 6`) & Verification Suite Summary

- **Unchanged Suites:** `15` comparator ([clinical-validation-15-report.json](./clinical-validation-15-report.json)), `520` ([clinical-validation-520-report.json](./clinical-validation-520-report.json)), `1,600` ([clinical-validation-1600-report.json](./clinical-validation-1600-report.json)), and `3,200` / `12,800` ([clinical-validation-3200-report.json](./clinical-validation-3200-report.json), [stage2-to-6-comparison.json](./stage2-to-6-comparison.json)): **`0` incorrect numerical doses, `0` incorrect frequencies, `0` unsafe leakage, `0` consistency failures, `16/16` traceability**.
- **Release Qualification Package ([clinical-release-qualification-package.json](./clinical-release-qualification-package.json)):** Includes all `13` executable specs, `3` missing-evidence requests, representative/complex/contraindication/DDI/switching cases, discrepancy template, and UNFILLED clinical reviewer sign-off (`clinicalReleaseAuthorized: false`).
- **Backend Test Suite (`cd backend && npm test`):** **`605 / 605` PASS** (`0` failures; includes all 10 Stage 6 bypass tests).
- **Frontend Test Suite (`cd frontend && npm test`):** **`3,043 / 3,044` PASS** (`30/30` Stage 3–6 hybrid, immutable-git-lock, metamorphic, boundary & Stage 6 lock tests pass; `1` unrecoverable historical Master-30 fail-closed check preserved).
- **ESLint (`0` warnings/errors), Default & Hybrid Builds (`176` modules), Isolated Playwright Browser E2E (`PGlite` `55433` — note: distinct from live Neon staging):** All passed cleanly (`HYBRID_DIST_E2E_ALL_PASSED`), default flag-off `dist/` restored on disk.

## 6. Remaining Blockers & Rollback

1. Explicit authorization to push local `main` to `origin/main` (production `VITE_NOACARE_HYBRID_ENGINE` disabled).
2. Render Staging + Vercel Preview (`VITE_NOACARE_HYBRID_ENGINE=true` preview-only) + actual Neon PostgreSQL staging branch verification.
3. Clinical evidence closure (`REQ_IN_EDOXABAN_01`, `REQ_IN_RIVAROXABAN_PE_02`, `REQ_IN_PRADAXA_CURRENCY_03`) & signed independent clinical release authorization.
- **Rollback:** Keep `VITE_NOACARE_HYBRID_ENGINE` unset/`false` in production, or reset local `main` to `fb2271f06d219479b0d9e8d0675eee8a4977bb59` (`E:\NOACare_Backups\NOACare_main_backup_stage5_final\noacare_main_stage5.bundle`).
