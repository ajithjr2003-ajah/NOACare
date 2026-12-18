# NOACare pre-pilot development and validation report

12 December 2026. Baseline: NOACare_Hospital_Pilot_Release_Candidate.zip.

| Measure | Baseline | Updated |
| --- | ---: | ---: |
| Total switching directions | 168 | 168 |
| Partial executable directions | 65 | 73 |
| Mapped directions still without executable criteria | 103 | 95 |
| Complete executable transition assessments | 0 | 0 |
| Frontend suite passed | 352 | 356 |
| Backend suite passed | 113 | 113 |

The eight newly executable directions are U.S. Savaysa to UFH and LMWH, and six India Rivaxa directions with verified brand and indication. India Rivaxa from warfarin is restricted to the VTE switch criterion stated in the Abbott insert. Existing U.S. and EU edoxaban-to-warfarin directions also gained partial submitted-plan checks for the oral option, without adding to the direction count. The oral assessment compares the submitted edoxaban dose, overlap start and schedule. The monitoring schedule and U.S. stable INR require clinician verification. At or after day 14 the EU cessation assessment remains held for specialist review. No warfarin or heparin dose is generated.

EU Pradaxa now supports a scoped adult NVAF candidate with verified oral verapamil, verified 110 mg capsule presentation, CrCl above 50 and completed reconciliation. Existing age and other safety holds apply. The age and verapamil reduction criteria do not stack. Any additional or unverified medicine remains outside the enabled path.

The backlog inventories all 168 directions and carries forward the unresolved dosing and interaction items documented in the baseline matrices. Evidence references for newly implemented criteria are primary labels. Unsupported or unresolved directions have their evidence requirement recorded. Remaining gaps have not been independently verified at individual rule level and the backlog cannot establish exhaustive clinical closure.

Validation used synthetic records. Raw logs contain the focused tests, full suites, lint, production build and Chromium fixture checks. The existing 65-case workbook remains the baseline workbook and the new assertions are recorded separately in the executable test logs. Independent clinical review, full matrix adjudication, broader DDI combinations and independently approved database-backed validation are pending. The 95 remaining directions include 46 unresolved evidence entries and 49 unsupported entries. An unsupported direction does not by itself establish a contraindication.

The four canonical SQL files and the guarded installer matched the release candidate bytes and the database dry run passed. The apply lock remains active. No database connection, migration or production change was performed. See the existing pilot protocol and database approval package for the independent sign-off requirements.
