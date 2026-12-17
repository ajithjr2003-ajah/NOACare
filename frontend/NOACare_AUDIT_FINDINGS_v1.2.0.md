# NOACare audit findings — 2 December 2026

## What was inspected

- Latest uploaded `noacClinicalRuleAdapter.js`.
- Latest uploaded Apixaban, Dabigatran, Edoxaban and Rivaroxaban rule modules.
- Latest Step 4 `MedicationDetails.jsx` from the current NOACare Step 4 package.
- Existing all-drug regression tests and package audit notes.
- Available ClinicalInfo and LaboratoryVitals components from the previous project upload.
- Project handover and switching/DDI architecture notes in the user's Library.

## Fixed in this package

### 1. Cross-drug safety gate inconsistency
The current adapter had separate safety handling by drug. Dabigatran and Edoxaban had adapter-level unknown-field checks, while Apixaban returned directly and Rivaroxaban was not routed through the adapter by the Step 4 UI. The replacement adapter applies one shared gate layer after all four engines. The Rivaroxaban Step 4 panel now calls that same gate layer.

### 2. Conservative active-bleeding resolution
The adapter uses two independently collected fields. A positive answer from either field is sufficient to block routine assessment. A negative is considered confirmed only if both sources explicitly say No. One No plus one missing/Unknown remains unresolved.

### 3. Adult-only age guard
The shared adapter now blocks dose generation for age below 18, invalid age and out-of-range age; missing age requires review. This is important because the supplied Apixaban evaluator could continue into some VTE dose branches after only adding an age warning.

### 4. Renal data guard
Missing, zero, negative or invalid Cockcroft–Gault CrCl now prevents a dose suggestion at the shared layer. The drug-specific renal rules remain in place and may be stricter.

### 5. Region/profile mismatch
The current Apixaban profiles are based on supplied India-oriented documents and are not verified USA/EU label profiles. The adapter now refuses to generate a USA/EU Apixaban dose from those profiles. India product authorisation and exact manufacturer-specific PI still require independent verification.

### 6. Medication reconciliation and RxNorm
The shared gate requires explicit COMPLETE or EMPTY_CONFIRMED. An empty list marked COMPLETE is a conflict. Unresolved RxNorm ingredients trigger manual review and are not treated as known active ingredients.

### 7. Status severity and dose suppression
Shared gates suppress Apixaban dose, frequency and dose instructions. A BLOCK flag takes precedence over HIGH, which takes precedence over REVIEW. Existing drug-specific restrictions are retained.

## Important findings not silently changed

### Stroke-risk score jurisdiction
The supplied ClinicalInfo component calculates CHA₂DS₂-VASc and uses the familiar US-style thresholds (men 0/1/≥2; women 1/2/≥3). The 2024 ESC AF guideline recommends CHA₂DS₂-VA without the sex-category point, with score 1 as a level at which anticoagulation should be considered and score ≥2 as an indicator supporting recommendation. NOACare supports India, USA and EU but the inspected ClinicalInfo component does not receive the selected prescribing region. The next UI/data-model update should carry the region into ClinicalInfo and display the applicable score/interpretation, or display both scores with clear jurisdiction labels. Do not relabel the existing CHA₂DS₂-VASc as CHA₂DS₂-VA.

### HAS-BLED
The supplied component calculates the expected domains, including uncontrolled SBP, renal/liver function, stroke, bleeding, labile INR, age >65, antiplatelet/NSAID and alcohol. Several criteria are manually self-reported and must be defined in the UI with the exact validated definitions. HAS-BLED must be presented as a prompt to identify and modify bleeding risks, not a dose-selection algorithm or a reason by itself to stop anticoagulation.

### VTE-BLEED / sPESI / Hestia
The inspected component explicitly avoids substituting Cockcroft–Gault CrCl for the GFR definition used by VTE-BLEED. This is a good data-definition safeguard. The score calculators still need independent boundary-value tests and source/version labels. sPESI/Hestia support PE risk/eligibility assessment but do not replace clinician assessment, haemodynamic stability evaluation or emergency pathways.

### Cockcroft–Gault
The inspected LaboratoryVitals component recalculates CrCl using the current Step 3 serum creatinine and Step 1 age, sex and weight, and avoids falling back to an older Step 1 CrCl. It requires mg/dL for creatinine and kg for weight. The weight convention for obesity/underweight and jurisdiction-specific product-label instructions must be documented and validated; do not silently switch to eGFR.

### DDI engine
Project handover identifies a curated, region-aware DDI engine (previously v2.1.2; later project notes mention v2.2.0). The current exact DDI source file was not uploaded with the five latest rule files, so it was not rewritten. Required next checks: ingredient-resolution provenance, brand-to-ingredient mapping, duplicate alert handling, drug-specific severity, dose/route/formulation context where evidence supports it, supplements/herbals, renal-function context, and explicit “not comprehensive” messaging. No-match must never mean “safe”.

### Switching
The handover describes configured US warfarin-to-NOAC INR threshold checks only; all other drug pairs and India/EU transitions return manual review. This is an intentionally conservative scope. Do not expand it into automatic transition timing without exact current regional label/protocol sources and independent validation. Confirm current/target drug, indication, dose, last dose date/time, INR and INR date, renal function and intended transition date/time.

### Drug-dose coverage
Only Apixaban currently returns a patient-specific dose suggestion. Dabigatran and Edoxaban return reference/review flags, and Rivaroxaban returns screening flags rather than a full dose-selection engine. This is a material scope limitation: the product must not claim complete four-NOAC dose prediction until all four have complete region- and indication-specific dose pathways, explicit phase inputs, label evidence and regression/clinical validation.

### LVT
LVT is outside routine label pathways in the supplied engines. Retain specialist/manual review and never apply NVAF or VTE dose logic by analogy.

## Next files needed for a true whole-website audit

Upload one ZIP of the current `E:\NOACare` project (exclude `node_modules`, `.git`, build output, secrets and `.env` values). Include:

- `frontend/src` and frontend `package.json`, `vite.config.*`, `eslint` config.
- Backend source, package manifest, database schema/migrations and route definitions.
- Current `medicationInteractionChecker.js` (the exact v2.2.0 file if that is installed).
- `anticoagulantSwitchRules.js` currently installed locally.
- Current `medicationReconciliation.js`.
- App routing, authentication, assessment persistence and report components.

Without these, a full website/build/backend/security audit cannot be claimed. Never include API keys, passwords, database credentials, real patient data or `.env` files.
