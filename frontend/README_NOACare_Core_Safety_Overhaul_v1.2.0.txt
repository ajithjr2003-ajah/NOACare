NOACare — CORE CLINICAL SAFETY OVERHAUL
Version: 1.2.0-review
Date: 02-Dec-2026

PURPOSE
This package consolidates cross-drug safety gates, fixes the Rivaroxaban Step 4 bypass, prevents Apixaban from generating a dose when core demographic/renal inputs are missing or invalid, and prevents the supplied India-oriented Apixaban profiles from being used as USA/EU dose references.

IMPORTANT SCOPE
- This is a software safety and regression update, not clinical validation.
- It does not certify NOACare as safe for patient care or regulatory deployment.
- Existing four drug rule files are included unchanged from the latest files supplied for review. The package does not silently rewrite clinical dose tables.
- The complete React app, backend, database schema, DDI checker and authentication/security code were not all supplied in this turn. Therefore this is a core clinical-workflow patch, not a complete whole-website rebuild.

FILES TO COPY
1. src/components/noacClinicalRuleAdapter.js
2. src/components/MedicationDetails.jsx
3. src/clinicalRules/apixabanRules.js
4. src/clinicalRules/dabigatranRules.js
5. src/clinicalRules/edoxabanRules.js
6. src/clinicalRules/rivaroxabanRules.js
7. verify-noacare-rules-package.mjs
8. test-noacare-rule-engines.mjs
9. test-adapter-gates.mjs
10. tests/test-universal-gates.mjs
11. run-noacare-core-suite.mjs

INSTALLATION — WINDOWS
1. Stop Vite in the terminal using Ctrl+C.
2. Back up the current folder E:\NOACare\frontend\src\components and E:\NOACare\frontend\src\clinicalRules. Also back up these test files if present:
   verify-noacare-rules-package.mjs
   test-noacare-rule-engines.mjs
   test-adapter-gates.mjs
3. Extract this ZIP.
4. Copy the ZIP's src folder into E:\NOACare\frontend\src and choose Replace when asked.
5. Copy the .mjs files from the ZIP root into E:\NOACare\frontend\.
6. Copy the tests folder into E:\NOACare\frontend\tests\ (merge if it already exists).
7. Do NOT replace your package.json or package-lock.json with files from this package. Your existing package.json already uses ES modules and contains the Vite/React dependencies.
8. Open PowerShell and run:

   cd E:\NOACare\frontend
   node .\run-noacare-core-suite.mjs
   npm run build

9. If either command fails, stop and share the complete error output. Do not deploy.
10. If both pass, start the development server:

   npm run dev

IMPORTANT INTEGRATION DEPENDENCIES
MedicationDetails.jsx continues to use the existing local files:
- MedicationDetails.css
- MedicationDetailsProfessional.css
- medicationInteractionChecker.js
- anticoagulantSwitchRules.js
- medicationReconciliation.js

Do not delete or rename those files. The updated component imports applyUniversalReviewGates and resolveActiveBleeding from noacClinicalRuleAdapter.js.

CHANGES IN v1.2.0
1. One shared safety-gate layer is applied after each drug-specific engine.
2. Rivaroxaban's separately rendered Step 4 panel now receives the same shared safety/data-quality gates as the other drugs.
3. Active bleeding is resolved conservatively: a positive response from either source triggers a block; a negative is confirmed only when both fields explicitly say No.
4. Missing/invalid age, age below 18, missing/invalid Cockcroft–Gault CrCl, and unsupported region prevent a dose suggestion.
5. Unknown mechanical valve, moderate/severe mitral stenosis, triple-positive APS, hepatic coagulopathy, hypersensitivity and applicable pregnancy/breastfeeding status require review.
6. Medication reconciliation must be explicitly COMPLETE or EMPTY_CONFIRMED. An empty list with COMPLETE is treated as a conflict, not proof of no medicines.
7. Unresolved RxNorm products trigger review; their display names are not treated as confirmed active ingredients.
8. Shared safety/data-quality gates suppress Apixaban dose/frequency and clear dose instructions.
9. BLOCK status is preserved above HIGH and REVIEW; HIGH is preserved above REVIEW.
10. Apixaban profiles currently configured from supplied India-oriented documents cannot generate a USA/EU dose suggestion. Exact regional PI must be implemented and verified before enabling those regions.
11. Unsupported drug selection returns a structured manual-review result rather than null.

KNOWN CLINICAL/PRODUCT LIMITATIONS — DO NOT MISREPRESENT
- Apixaban is the only current drug module that returns a patient-specific dose suggestion. Dabigatran and Edoxaban modules return review/reference flags without a patient-specific dose; Rivaroxaban currently returns label-alignment flags, not a complete patient-specific dose output. Do not advertise full four-drug dose prediction until each engine is implemented and independently validated.
- India Dabigatran and Edoxaban remain manual-review-only because verified current Indian product information is not configured.
- Apixaban supplied profiles do not independently prove current Indian marketing authorisation. Verify exact product, manufacturer, jurisdiction and current approved PI.
- Rivaroxaban Indian rules use the supplied Rivaxa PI v5.0 (30-May-2024); confirm the exact currently marketed product and current PI.
- DDI coverage remains curated/incomplete. A negative screen does not prove absence of interaction or safety.
- Switching remains limited to configured US warfarin-to-NOAC INR criteria; other pairs/regions remain manual review. No automatic stop/start/bridge or next-dose instruction is produced.
- HAS-BLED is not a NOAC dose calculator and must not be used alone to withhold anticoagulation.
- LVT remains specialist/manual review only. Do not extrapolate NVAF/VTE dosing.
- This package does not establish clinical validity, sensitivity/specificity, regulatory compliance, or patient-outcome benefit.

TEST RESULTS IN THE BUILD ENVIRONMENT USED TO PREPARE THIS PACKAGE
- Package wiring checks: 3/3
- Drug rule engine regression checks: 9/9
- Adapter regression checks: 4/4
- Universal safety-gate regression groups: 15/15
- Total: 31/31 test groups passed
- MedicationDetails JSX syntax transpilation: passed

The user's local Vite production build has not been run with this package. You must run npm run build on your own project after installation.
