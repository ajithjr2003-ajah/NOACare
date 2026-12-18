# NOACare remaining-dosing execution report

Phase A remains incomplete. The nine newly verified rivaroxaban dose branches are an explicit release cohort, rather than a denominator for all supported adult doses. This release advanced three original backlog rows in part. No original row was fully closed.

| Region | New verified and tested branches |
| --- | ---: |
| USA | 3 |
| Europe | 4 |
| India | 2 |

The USA branches are CAD and PAD prevention and acute medical illness prophylaxis. The European branches are CAD and PAD prevention and two severe-renal VTE continuation options. India gains the two verified Abbott Rivaxa severe-renal continuation options. CAD/PAD assessment uses an exact single oral aspirin regimen and retains the bleeding warning; the release scope holds additional medicines and CrCl below 30. Medical illness prophylaxis requires an explicitly reconciled empty list, evidence of inpatient initiation, five negative bleeding-exclusion responses and a verified course of 31–39 days. Severe renal continuation at CrCl 15 to below 30 requires a distinct prescriber renal/surveillance confirmation and one documented dose selection.

The coverage matrix includes all 12 combinations. The inventory includes prior executable and scope entries and the current independently label-derived and software-tested cohort. The governing-label inventory, crosswalk of all older executable paths to individual tests, and full adult dosing denominator remain incomplete. A historical baseline flag or grouped scope entry does not establish evidence-linked test coverage. The open-rule registry retains the existing evidence-dependent, unsupported, supported-but-unimplemented and partially implemented branches with their locations.

The next unimplemented rule is APIXABAN_EU_NVAF_CARDIOVERSION_START in apixabanRules.js, noacClinicalRuleAdapter.js and ClinicalInfo.jsx. The paired India rule is APIXABAN_INDIA_NVAF_CARDIOVERSION_START. The remaining named work includes procedure timing and verified dose history for cardioversion, and the separately authorized EMA ACS antiplatelet combinations. The externally evidence-blocked India Pradaxa, Dablexa, AFOGATRAN and Supexa OD holds remain in force.

444 frontend and 115 backend tests passed, together with lint and production build. Seven synthetic Chromium workflows verified the new indication controls and resulting dose candidates across USA, Europe and India. The workbook contains 189 scenarios. The nine new rows link the applicable source and expected doses to software results. Independent clinical approval remains pending.

Database installer and canonical migration bytes match the input release. No database connection, migration, deployment, or switching change was performed.
