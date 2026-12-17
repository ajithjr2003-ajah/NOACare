# NOACare India-focused clinical rule integration — review candidate

Generated: 03-Dec-2026

## What this package is

This is an updated copy of the uploaded NOACare **frontend source baseline**, with targeted India-focused clinical-rule integration. It is a review candidate, not a validated clinical release. The uploaded archive did not include the Express backend, PostgreSQL database, deployment secrets, or patient records; none are represented as included.

## Key changes

### Apixaban
- Added `PFIZER_INDIA_PI` as a distinct product-information profile in `src/clinicalRules/apixabanRules.js`.
- Added the profile to the product-information selector in `src/components/MedicationDetails.jsx`.
- The profile is based on the supplied Pfizer India Eliquis PI, revision April 2025.
- Retains the NVAF two-of-three reduction criteria (age >=80 years, weight <=60 kg, serum creatinine >=1.5 mg/dL).
- Keeps acute DVT/PE regimen separate from NVAF reduction criteria.
- Uses the India PI's hepatic cautions and strong dual CYP3A4/P-gp interaction restrictions.
- Apixaban adapter now forwards medication reconciliation status and unresolved medicine count to the rule engine.

### Dabigatran
- Corrected India source attribution to the supplied Pradaxa India PI, revision 03-Jan-2020 (37 pages), rather than the prior AFOGATRAN source text.
- Added India-specific review/block flags for CrCl <30, CrCl 30-50, age 75-79 and >=80, body weight <50 kg, verapamil, systemic ketoconazole, dronedarone, amiodarone/quinidine, P-gp inducers, hepatic disease and transaminases >2x ULN.
- Added serious hypersensitivity tri-state handling.
- Added unresolved medicine, unparsed medicine and medication reconciliation gates.
- Added India label switching reference output for VKA, parenteral anticoagulant and dabigatran transitions. It remains clinician-reviewed and does not automatically execute switching.
- Does not import US/EU renal or interaction rules into India.

### Rivaroxaban
- The uploaded file named `xarelto latest india.pdf` is an FDA US label (initial US approval 2011; FDA Reference ID 4299056), not an Indian product information document.
- Added `INDIA_RIVAROXABAN_SOURCE_FILE_MISMATCH` so the India pathway is clearly manual-review/provisional until the actual current Indian PI is supplied.
- Existing Rivaxa code profile is retained but is not represented as verified by the current upload.

### Other drugs
- No Indian edoxaban PI was supplied. India edoxaban remains an evidence gap/manual-review pathway.
- USA and EU rule profiles are retained as separate profiles; no US/EU label is treated as Indian approval.

## Verification actually run

- 21 Node test files passed (21/21).
- 33 JavaScript/MJS syntax checks passed (33/33).
- `test-noacClinicalRuleAdapter.mjs` was not run because it imports Vite and dependencies were not installed in the isolated workspace.
- `npm install` was attempted but did not complete within the execution window.
- Vite production build was **not run**. Do not treat this report as a production build result.

## Important clinical limitations

1. The Pfizer India PI's current market status and exact dispensed presentation must be rechecked before clinical deployment.
2. The supplied Pradaxa India PI is revised 03-Jan-2020; current authorisation and current product presentation must be reverified.
3. The actual Indian rivaroxaban PI is not in the current upload. The Xarelto-named file is an FDA label.
4. No Indian edoxaban PI was supplied.
5. India apixaban orthopaedic VTE prophylaxis is in the source PI but is not enabled in the current patient assessment pathway.
6. This candidate does not establish comprehensive DDI coverage, all 12 NOAC-to-NOAC switching pathways, or clinical validation.
7. Dose values in product information are not an autonomous prescription. The application remains clinician-facing decision support.

## Run locally

From the frontend folder:
```powershell
npm install
npm run build
```

Then run the included Node tests from the frontend folder, for example:
```powershell
node .\src\clinicalRules\test-apixabanRules.mjs
node .\src\components\test-dabigatranRules.mjs
node .\src\components\test-dabigatran-india-switching.mjs
node .\src\components\test-rivaroxabanIndiaSourceGuard.mjs
```

Do not overwrite your working project without a backup. Review the code diff and clinical evidence registry before merging.
