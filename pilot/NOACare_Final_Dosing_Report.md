# Phase A dosing implementation and open work

This release is based directly on NOACare_PhaseA_Dosing_Engine.zip. Phase A remains incomplete. The prospective inventory enumerated 14 supported apixaban rules before coding. All 14 were implemented and exercised by label-linked software tests. That cohort is a verified denominator for this release only.

| Region | Newly implemented and tested |
| --- | ---: |
| USA | 2 |
| Europe | 5 |
| India | 7 |

The U.S. additions are first-dose prophylaxis after elective hip and knee replacement with CrCl 15 to below 30 mL/min. The European scope includes those two indications and initial, continuation and extended adult VTE at the same CrCl boundaries, with the SmPC's caution. The Pfizer India scope adds the same five cohorts using local labeling and standard/reduced NVAF cohorts using the local two-of-three age, weight and serum creatinine rule. Regional confirmation records must match the current assessment. Clinical safeguards, DDI and clinician authorization still apply. Dialysis and CrCl below 15 remain held.

Three original backlog rows were partially advanced and zero were fully closed. The 12-combination matrix carries forward documented clinical scopes and records the newly verified cohorts. A comprehensive governing-label inventory and independent evidence-to-code audit across all 12 combinations was not completed. The open-rule list contains specific identified implementation targets and evidence dependencies. It is not an exhaustive set of remaining rules. Unmapped baseline rule IDs and grouped legacy entries still require full product-by-indication reconciliation. Independent clinical approval remains pending.

Key implementation targets include the U.S. Xarelto medical-prophylaxis and vascular indications, the EU Xarelto low-dose vascular and ACS regimens, and the EU/India Eliquis cardioversion pathways. Those require the dedicated eligibility, antiplatelet, or procedural fields listed in the open-rule CSV. Indian Pradaxa, Dablexa, AFOGATRAN and Supexa OD remain restricted. The blocker list records the exact permission and approved product-document requirements and the Supexa statements needing reconciliation.

## Verification

438 frontend tests and 115 backend tests passed. Lint and production build passed. Six synthetic Chromium component checks covered all three regions at two widths for orthopedic dosing and confirmation removal. Other new branches were exercised through the application dosing adapter, without a separate per-branch UI run. The workbook contains 180 clinical scenario rows including 14 added here. The clinical sign-off column remains pending.

Canonical database migrations and the installer matched the baseline byte for byte. The database lock remained in place. No database connection, migration, deployment, or switching functionality change occurred.
