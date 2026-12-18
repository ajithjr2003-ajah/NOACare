# NOACare international clinical engine development

12 December 2026. Baseline: NOACare_PrePilot_Validation.zip.

| Measure | Baseline | Updated |
| --- | ---: | ---: |
| Frontend tests passed | 356 | 360 |
| Backend tests passed | 113 | 113 |
| Switching directions with a partial executable criterion | 73 | 76 |
| Complete switching assessments | 0 | 0 |
| Label-derived workbook rows | 65 | 89 |

## Implemented clinical functionality

- Apixaban and rivaroxaban now provide candidates for the initial postoperative prophylaxis assessment after verified elective hip or knee replacement in all three regions. Twelve product, region and procedure branches use their own timing and duration. Candidates require haemostasis, explicit review of neuraxial safety, no conflicting current anticoagulant, and verified renal and medication status. The implemented renal scope is CrCl ≥30 mL/min. Maintenance after a missed postoperative start remains outside this scope.
- U.S. Eliquis now supports the first acute VTE phase adjustment for a single verified oral strong dual inhibitor. The assessment checks the phase and applies one reduction to the attested unadjusted regimen. Later phases and simultaneous interaction risks remain held under this new branch.
- Each regional Eliquis profile now checks submitted UFH initiation against the next scheduled apixaban dose. This adds timing checks for three directions. UFH dose and complete transition assessment remain clinically held.
- BMI, CHA₂DS₂-VASc and HAS-BLED calculations are independently testable through the existing patient and clinical forms. Regression tests cover age, systolic pressure, warfarin INR control and missing information. The existing EU sex-excluded display is preserved. The scores remain supporting assessments.

## Verification and limits

The raw package records 360 successful frontend tests, 113 successful backend tests, targeted clinical regressions, lint, the production build, four synthetic Chromium viewport checks and two production dependency audits. Browser checks used Chromium at 390, 768, 1024 and 1440 pixels. They included the new postoperative inputs, existing reconciliation and interaction behavior, switching evidence, and an oral-overlap failure case. Native iOS Safari, Android devices and authenticated persistence were outside the test scope. The workbook has 89 rows and keeps independent clinical sign-off pending. It does not establish exhaustive test coverage.

The canonical SQL, proposed remediation files and database lock require independent review for any live or isolated apply. A dry run and static parser review passed. No database was connected or modified. No clinical or institutional approval is claimed.

## Open technical and clinical work

Ninety-two directions have no executable rule. The enabled directions are partial checks, with target dosing, overlap or monitoring limits specified in the matrix. Comprehensive product-level DDI coverage, multiple concurrent modifier decisions, specialist indications and renal/hepatic populations are incomplete. Four drugs have decision-support pathways, while verified executable breadth still differs across countries.

India Pradaxa, Dablexa and AFOGATRAN require an independently verified current pack, final authorization and matching drug-specific insert. Supexa OD also requires written resolution of the elderly 15 mg instruction and P-gp discrepancies. The updated manufacturer inserts and CDSCO references were reviewed for this iteration. Ingredient-level or committee records did not establish the exact marketed claims. See the evidence request and coverage matrix for details.

The release remains a development build with pre-pilot software testing. Independent clinical adjudication, database-backed security and persistence checks, and native-device validation remain open.
