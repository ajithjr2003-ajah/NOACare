# NOACare 1.08 — Unified Clinical Input Validation & Risk Hardening

- **Baseline commit:** `c995663` (`NOACare 1.07 candidate`)
- **Clinical release authorization:** `NOT_ESTABLISHED`
- **Historical lock integrity:** Frozen `master30/engine-source-lock.json` (`clinicalRiskScores.js`) is preserved byte-exact.

## Changes
1. **Frontend successor module:** `frontend/src/components/clinicalInputValidation108.mjs`
   - `APP_INPUT_BOUNDS` (application data-entry plausibility bounds, not clinical dosing thresholds).
   - `calculateVteBleedValidated` & `calculateHasBledValidated`: resolves the SBP validation inconsistency so both enforce `[50, 300]` mmHg consistently (rejecting implausible values like `15` or `999` mmHg).
   - `calculateCha2ds2vascValidated` & `calculateCha2ds2vaValidated`: strict incomplete-input gating.
   - `validateClinicalInputSnapshot`: rejects malformed numbers, integer violations, out-of-bounds labs, `SBP <= DBP`, pediatric scope, and contradictory switch sources.
   - `buildConditionalQuestionVisibility`: indication/phase/switching/renal-aware visibility while keeping active bleeding and medication reconciliation mandatory.
   - `buildActionableCorrectionQueue`: deduplicated, prioritized (`ERROR` > `HOLD` > `REQUIRED`) single-click correction queue with step numbers.
2. **Backend parity mirror:** `backend/validation/clinicalInputValidation108.cjs`
3. **Regression tests:** `frontend/src/components/clinicalInputValidation108.test.mjs` and `backend/tests/clinicalInputValidation108.test.cjs` (including live FE/BE `APP_INPUT_BOUNDS` parity check).
