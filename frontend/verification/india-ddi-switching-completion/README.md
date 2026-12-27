# NOACare India — DDI, Switching & Active-Bleeding Hierarchy Closure

- **Baseline commit:** `63e5abb`
- **Clinical release authorization:** `NOT_ESTABLISHED`
- **Validation script:** `node frontend/scripts/india-master-12600-validation.mjs`
- **Machine-readable results:** `frontend/verification/india-ddi-switching-completion/results.json`
- **Permanent regression suite:** `frontend/src/components/indiaClinicalEngineCompletion.test.mjs` (14 tests)

## Upgrades Included
1. **DDI (`indiaHybridDdiRegistry.mjs`):**
   - 14 additional Indian-market brand aliases (`arixtra`, `fragmin`, `warfin`, `uniwarfin`, `tegretol`, `eptoin`, `dilantin`, `gardenal`, `forcan`, `vorier`, `noxafil`, `naprosyn`, `st johns wort`, `azee`, `ciplox`).
   - Parenteral anticoagulant duplication checks for `dalteparin`, `tinzaparin`, `lmwh`, `ufh`.
   - Separate `PK_INHIBITOR_INGREDIENTS` / `PK_INDUCER_INGREDIENTS` sets flagging `conflictingPkDirections` (never cancelling out).
   - `additiveBleedingStacks` flagging single antiplatelet + single NSAID combinations.
2. **Switching (`indiaHybridSwitching.mjs` & `indiaHybridAdaptiveEngine.mjs`):**
   - Universal top-priority `HOLD_ACTIVE_BLEEDING` guard across all switching directions and evidence tiers (including Edoxaban, Acenocoumarol, and Fondaparinux).
   - `activeBleeding: ctx.activeBleeding` wired from `indiaHybridAdaptiveEngine.mjs` into `evaluateIndiaHybridSwitching`.
   - Explicit `REFERENCE_ONLY_EVIDENCE_GAP` handling for Acenocoumarol (`Acitrom`) and Fondaparinux (`Arixtra`) without fabricating warfarin INR cutoffs or unverified overlap schedules.
   - NOAC→NOAC renal clearance prolongation check at `CrCl < 50 mL/min`.

## Evidence Gaps Retained (Never Fabricated)
- **Edoxaban / Supexa OD (India):** Controlled manufacturer prescribing information PDF unavailable.
- **Rivaroxaban / Xarelto & Rivaxa (India acute PE):** Acute PE indication scope discrepancy remains held pending controlled insert verification.
- **Acenocoumarol (`Acitrom`) switching:** Indian NOAC PIs specify warfarin-specific INR transition rules; Acenocoumarol timing remains specialist-review only.
- **Fondaparinux (`Arixtra`) switching:** Prolonged renal-dependent half-life without verified Indian NOAC PI overlap/washout table; specialist-review only.

## Important Limitation
The 12,600-scenario (50,400 drug-level evaluations) validation tests **deterministic software safety invariants, contraindication holds, interaction warnings, switching hierarchy, consistency checks, and digest determinism**. It does **not** establish 50,400 independently adjudicated clinical prescribing decisions or regulatory approval.
