# NOACare clinical-safety update — 03 Dec 2026

## Purpose
This package is a conservative adult-focused NOAC clinical decision-support prototype. It is not an autonomous prescribing system and is not clinically validated for patient care.

## Files changed
- `src/components/medicationInteractionChecker.js`
  - DDI rule version advanced to 2.3.0.
  - Ingredient matching changed from substring matching to exact normalized ingredient matching.
  - Clarithromycin and erythromycin checks use the same exact matching behavior.
  - India-specific rivaroxaban/edoxaban source descriptions were downgraded so they do not imply a verified local product insert where the current source has not been verified.
- `src/components/test-ddi-exact-ingredient-matching.mjs`
  - New regression test: substring near-match is not misclassified as aspirin; exact aspirin still triggers the antiplatelet review.

## Switching scope intentionally retained
`src/components/anticoagulantSwitchRules.js` remains conservative:
- Only configured US warfarin-to-NOAC INR pathways are evaluated.
- India, EU, DOAC-to-DOAC, NOAC-to-VKA, parenteral transitions and other unsupported pairs return manual review.
- No automatic dose, start/stop time, bridging regimen or treatment authorization is generated.

This is intentional. Do not enable new switching pairs by copying generic timing rules or workbook entries without checking the exact current regional product information and transition context.

## Clinical evidence boundaries
- User-provided reference articles and cheat sheets are supporting sources, not substitutes for current regulator-approved product information.
- India rules must not silently inherit US or EU label actions.
- LVT remains specialist/manual-review-only unless a separately verified indication-specific evidence pathway is added.
- No configured DDI match does not establish safety. Brand-only or unresolved products need ingredient verification.
- Dose prediction must remain blocked/manual review when required patient data, region, indication, product profile, renal function, hepatic status, medicine reconciliation or source verification is missing.

## Verification performed in this environment
Passed:
- DDI v2.1.2 regression: 7 assertions.
- Existing DDI v2.2.1 regression: 14 test groups.
- New exact ingredient matching regression.
- Anticoagulant switching regression: 12/12.
- Rivaroxaban India source guard.
- Dabigatran India switching regression: 5 cases.
- Dabigatran India source provenance regression.
- Apixaban rule suite: 20 tests.
- Dabigatran core suite: 31/31.
- Dabigatran additional rule suite: 27 test groups plus India checks.

Not performed:
- Vite production build: dependencies were not installed in this isolated environment.
- Full backend/database integration tests.
- External prospective/retrospective clinical validation.
- Regulatory approval or clinical deployment validation.

## Deployment caution
Before using this package, merge it into a clean working copy, install dependencies in the normal project environment, run the complete test suite and `npm run build`, inspect the diff, and have a qualified anticoagulation clinician/pharmacist validate every rule against current local product information. Do not deploy for patient-care decisions based only on these software tests.
