NOACare Phase 2 — Status Contract Patch 1.0.0

Scope
- Adds adapter-level clinicalStatus values: BLOCK, REVIEW, INFO.
- Preserves legacy `status` values for existing UI/API compatibility.
- Adds sourceStatus and statusContract metadata.
- Unknown or unrecognized states conservatively map to REVIEW.
- This is workflow/status normalization only, not clinical validation or prescribing authorization.

Apply
1. Close the Vite dev server if running.
2. From E:\NOACare\frontend, back up src\components\noacClinicalRuleAdapter.js.
3. Extract this ZIP into E:\NOACare\frontend, preserving folders (the archive contains src\components\...).
4. Run:
   node .\src\components\test-clinical-status-contract.mjs
   node .\run-noacare-core-suite.mjs
   node .\run-noacare-test-suite.mjs
   npm run lint
   npm run build

Rollback
Restore the backed-up noacClinicalRuleAdapter.js and remove the newly added test-clinical-status-contract.mjs.

No dosing rules, DDI records, switching pathways, or drug-engine source files are changed by this patch.
