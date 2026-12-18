# NOACare India — Stage 5 Comprehensive Clinical Evidence Closure & Final Engine Consolidation (`2.2.0-india-hybrid-stage5`)

> [!IMPORTANT]
> Status: **`CLINICAL_RELEASE_REVIEW_PENDING` / `NOT_APPROVED_FOR_AUTONOMOUS_PRESCRIBING`**.
> Feature flag `VITE_NOACARE_HYBRID_ENGINE` remains **disabled by default** in production. Live Vercel, Render, and Neon PostgreSQL remain completely untouched.

## 1. Repository, Rollback & Source Integrity Baselines

- **Repository root:** `E:\NOACare` (`origin`: `https://github.com/ajithjr2003-ajah/NOACare.git`, target branch `main` only).
- **Pre-Stage 5 local baseline:** `da45c42e22fa6728f8ea9bc6d8e9a8a519b9c2c6` (verified bundle `E:\NOACare_Backups\NOACare_main_backup_stage4_final\noacare_main_stage4.bundle`).
- **Stage 5 Source Lock (`27/27` files across frontend & backend, `0` drift):** [review-source-lock.json](./review-source-lock.json) (`manifestSha256`: `d400d26cd839bfbd34c63db9da8755e9d7d1bd3b9b32e8e51ef1d5ff107f0653`), verified by [verify-stage5-lock.mjs](../../scripts/verify-stage5-lock.mjs) and [india-hybrid-stage5-lock.test.mjs](../../tests/india-hybrid-stage5-lock.test.mjs).
- **Historical Source Lock Resolution (Section 18):**
  - **Stage 3 (`18/18`) & Stage 4 (`23/23`):** Untouched manifests ([Stage 3](../india-hybrid-stage3/review-source-lock.json), [Stage 4](../india-hybrid-stage4/review-source-lock.json)) now verify bit-for-bit against their immutable Git commits `e6f84936d9ff68a6170b8b6012d972c66335061a` and `da45c42e22fa6728f8ea9bc6d8e9a8a519b9c2c6` (`0` drift) while preserving tamper detection.
  - **Master-30 ([engine-source-lock.json](../master30/engine-source-lock.json) / [update30-unified-review.test.mjs](../../tests/update30-unified-review.test.mjs)):** Preserved completely unmodified; intentionally fails closed (`Frozen review source differs: package-lock.json`).

## 2. Clinical Evidence Closure & Remaining Gaps (`16/16` Traceable Rules, `9` Inventory Sources)

Source modules: [indiaHybridEvidenceRegistry.mjs](../../src/clinicalRules/indiaHybridEvidenceRegistry.mjs), [indiaBrandRegistry.mjs](../../src/clinicalRules/indiaBrandRegistry.mjs), and [indiaIngredientEngines.mjs](../../src/clinicalRules/indiaIngredientEngines.mjs).

- **Apixaban (`PFIZER_INDIA_PI`):** `India_Eliquis_Pfizer_April_2025.pdf` (`LPDELI042025`) confirmed on disk in both `frontend` and `backend/docs/evidence`. Executable for NVAF (`5`/`2.5 mg BID`, 2-of-3 criteria never transferred to acute VTE), acute DVT/PE (`10 mg BID` d1–7 -> `5 mg BID` d8+), and Extended VTE (`2.5 mg BID`). Indian generic `Elixaban` inherits rules cleanly; `Sanoxaban` renal conflict isolated (`REFERENCE_ONLY`).
- **Rivaroxaban (`BAYER_XARELTO_INDIA`, `RIVAXA`):** Bayer India (`2024_02` 10/15/20 mg & `2026_01` 2.5 mg inserts SHA-256 verified) + `Abbott Rivaxa v5.0` executable for NVAF (`20`/`15 mg OD`), acute DVT (`15 mg BID` d1–21 -> `20 mg OD` d22+), and Extended VTE (`10`/`20 mg OD`). **Remaining Conflict:** Although public `CDSCO` (02-Sep-2014) lists acute PE, the local Bayer `15/20 mg 2024_02 §4.1` text omits acute PE and `Rivaxa` `INDIA109` hold remains enforced; acute PE stays `CONFLICTING_EVIDENCE` / `REFERENCE_ONLY` (`dose: null`) until controlled PI PDF verification.
- **Dabigatran (`PRADAXA_INDIA_PI`, `Dabigat`, `Afogatran`, `Dablexa`):** `India_Pradaxa_PI_Revision_03-Jan-2020.pdf` (SHA-256 `ee0131b0`) enforced (`CrCl <30` strictly contraindicated, `150/110 mg BID`, `>=5d` VTE parenteral lead-in). **Stage 5 Safety Fix:** Clinician `dabigatranBleedSelection = 'PREFER_150'` is now explicitly rejected whenever mandatory `110 mg BID` triggers (`age >=80`, `verapamil`/`Calaptin`) or documented GI/HAS-BLED/prior bleeding risk apply. `Afogatran` adult AF isolated as conditional; VTE & `Dablexa` remain held. **Remaining Gate:** Post-2020 Pradaxa current marketed pack insert currency confirmation.
- **Edoxaban (`EDOXABAN-IN-GAP` Honest Closure):** CDSCO Feb 2025 SEC/New Drug approval + MIMS/Zuventus public monograph recorded in provenance (`EV_IN_CDSCO_SUPEXA_EDOXABAN_2025`). Because controlled manufacturer PI PDF is still absent locally, **Stage 5 removes unverified numerical conditional options from Edoxaban**, classifying non-conflicted adult cases as **`CONDITIONAL_ELIGIBILITY_WITHOUT_NUMERICAL_DOSE`** (`conditionalRegimens: []`, `dose: null`, `conditionalNumericalOptionCount: 0`) and conflicted cases (`age >=80`, HIV PI, `CrCl >95` NVAF, `15 mg` pack, missing VTE lead-in) as `REFERENCE_ONLY`.

## 3. Backend Clinical Verification Architecture (`backend/validation/indiaHybridServerVerifier.cjs`)

- Audited `backend/routes/patients.js` and `backend/validation/indiaCandidateRecompute.cjs` and implemented [indiaHybridServerVerifier.cjs](../../../backend/validation/indiaHybridServerVerifier.cjs):
  - Whenever `medicationDetails.hybridAdaptiveReview != null`, the server rejects forged versions, unauthorized `CLINICALLY_APPROVED` / `automatedPrescribing: true` claims, protected follow-up overrides, tampered `outputFlags`, and ANY deviation from server-recomputed `evaluateAllIndiaHybridNoacs()` across both `PATCH /api/patients/assessment/:assessmentId/medications` and `PATCH /api/patients/assessment/:assessmentId/complete`.
  - Preserves **100% backward compatibility** when `hybridAdaptiveReview` is absent (default flag-off production and legacy records).

## 4. Brand Registry, Switching Matrix & DDI Coverage

- **Indian Brand Registry ([india-brand-registry-snapshot.json](./india-brand-registry-snapshot.json)):** Consolidates `12` branded/generic Indian presentations with explicit strengths, routes, indications, restrictions, and inheritance rules.
- **Anticoagulant Switching Matrix ([india-switching-coverage-matrix.json](./india-switching-coverage-matrix.json)):** Audited all **`36` directed transitions** cleanly (`10` `EXECUTABLE_INDIA_PI`, `14` `PARTIALLY_SUPPORTED_CLINICAL_GUIDANCE`, `12` `REFERENCE_ONLY_EVIDENCE_GAP`; zero double-counting).
- **DDI Registry (`MEDICATION_BRAND_SYNONYMS`):** Shared longest-first brand-to-generic normalizer handles Indian TB rifampicin combinations (`Akurit`, `R-Cinex`, `Rifater`), dual antiplatelet combinations (`Ecosprin Gold`, `Clopitab A`), calcium/antiarrhythmics (`Calaptin -> Verapamil`, `Cordarone -> Amiodarone`), SNRIs/SSRIs, fluoroquinolones, herbals, and safe chronic meds without assuming unknown drugs safe.

## 5. Independent Clinical Review Package & Coverage Comparison (`Stage 2 -> Stage 5`)

- **Clinical Review Package ([independent-clinical-review-package.json](./independent-clinical-review-package.json)):** Contains all `13` executable rules, `3` held/conflicted rules, citations, comparator expectations, switching counts, known limitations, and explicit unfilled clinical reviewer approval fields (`clinicalReleaseAuthorized: false`).
- **Stage 2 vs 3 vs 4 vs 5 Comparison ([stage2-to-5-comparison.json](./stage2-to-5-comparison.json)) & 3,200-Scenario Report ([clinical-validation-3200-report.json](./clinical-validation-3200-report.json)):**
  - `520` Matrix (`2,080` evals): Stage 2 `870` -> Stage 3/4/5 **`890`** confirmed numerical doses (`630` cond / `250` ref / `310` contra; `0` errors / `0` leakage).
  - `1,600` Matrix (`6,400` evals): `2,710` numerical supported / `1,750` cond / `860` ref / `1,080` contra (`0` errors / `0` leakage).
  - `3,200` Matrix (`12,800` evals): `2,140` patient cases `>=1` numerical dose (`2,000` `>=2`); **`5,600`** drug confirmed numerical (`Apixaban 2,140`, `Rivaroxaban 1,920`, `Dabigatran 1,540`, `Edoxaban 0`), **`1,700`** conditional with verified numerical options, **`1,880`** conditional eligibility without numerical dose (`Edoxaban`), **`1,620`** reference-only (`720` specialist), **`2,000`** contraindicated; **`0` incorrect numerical doses, `0` incorrect frequencies, `0` unsafe leakage, `0` consistency failures, `16/16` traceability**.

## 6. Verification Suites Observed After Final Code Edits

- **Backend Test Suite (`cd backend && npm test`):** **`604 / 604` PASS** (`0` failures; includes [indiaHybridServerVerification.test.cjs](../../../backend/tests/indiaHybridServerVerification.test.cjs)).
- **Frontend Test Suite (`cd frontend && npm test`):** **`3,037 / 3,038` PASS** (`india-hybrid-master` `8/8`, `india-hybrid-stage3-lock` `2/2`, `india-hybrid-stage4` `6/6`, `india-hybrid-stage4-lock` `2/2`, `india-hybrid-stage5` `4/4`, `india-hybrid-stage5-lock` `2/2` all pass; **`1` intentionally preserved Master-30 historical lock** in [update30-unified-review.test.mjs](../../tests/update30-unified-review.test.mjs)).
- **ESLint (`npm run lint -- --max-warnings 0`), Builds & Isolated Playwright E2E:** `0` lint warnings/errors; hybrid & default builds (`176` modules) passed cleanly (default flag-off `dist/` restored); Playwright E2E against synthetic `PGlite` (`55433`) passed (`HYBRID_DIST_E2E_ALL_PASSED`) exercising `PATCH /medications` and `PATCH /complete` server verification live.

## 7. Remaining Blockers & Rollback

- **Blockers Before Production Promotion:** (1) Push authorization to `origin/main`; (2) Render Staging + Vercel Preview (`VITE_NOACARE_HYBRID_ENGINE=true` preview-only) + Neon synthetic branch E2E; (3) Controlled `Supexa OD` PI (`EDOXABAN-IN-GAP`), acute PE `Xarelto`/`Rivaxa` controlled PI review, Pradaxa post-2020 pack confirmation, and signed clinical release authorization.
- **Rollback:** Keep `VITE_NOACARE_HYBRID_ENGINE` disabled on Vercel Production, or reset local `main` to `da45c42e22fa6728f8ea9bc6d8e9a8a519b9c2c6` (`E:\NOACare_Backups\NOACare_main_backup_stage4_final\noacare_main_stage4.bundle`).
