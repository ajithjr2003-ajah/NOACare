# NOACare systematic clinical closure

## Implemented and verified in software

Seven additional adult NVAF submitted-plan scopes use the existing integrated transition review. The software checks source timing and cessation, target regional dose and formulation, relevant meal requirements, medication screening, documented follow-up and clinician confirmation. The assessment retains explicit prescriber authorization. Product evidence is in the registry and switching matrix.

| Complete submitted-plan assessments | USA | Europe | India |
| --- | ---: | ---: | ---: |
| Adult NVAF | 18 | 13 | 2 |
| Active adult DVT/PE in the existing verified phases | 5 | 5 | 5 |

The new NVAF scopes were directions with previously completed VTE scopes. Across the 168 directions, 36 have a complete assessment in at least one scope, 40 have partial criteria, 47 remain unsupported under the baseline classification and 45 have unresolved evidence. The latter classifications have yet to receive a complete independent evidence reassessment.

Five existing product and region-specific interaction adjustment gates use a shared verified oral exposure policy. It requires exactly one eligible dose modifier and rejects duplicate ingredients, unverified routes, unclassified companions and multiple modifiers. The full interaction screen, clinical hold logic and existing product/indication restrictions still apply. No additional dose adjustment was activated.

## Backlog accounting

All 208 original rows are retained. Seven rows have newly expanded indication scopes. This run fully closed zero original rows. The registry contains 336 direction-by-indication scope entries, 21 criteria for the seven newly implemented scopes, 21 mapped baseline VTE label rules and 40 remaining original dosing and DDI scope entries. A scope entry can contain several rules. The registry therefore establishes a denominator of 168 directions and 336 NVAF and active DVT/PE direction-scope entries for this inventory. There are 48 completed direction-scope entries across the two indications. The combined supported dosing, DDI and clinical test denominators remain unverified. Reporting percentages would require verifying the complete product and indication inventory, splitting its remaining criteria and mapping each one to evidence, code and individual cases.

## Verification and limits

- 411 frontend and 115 backend tests passed. Lint, Vite production build, fresh-install-v2 dry run, and static remediation SQL parsing passed.
- Seven scenarios were added to the workbook, for 141 in total. Newly recorded results are comparisons with label-derived expectations. Independent clinician sign-off is pending. Baseline workbook entries retain their previously recorded results.
- Chromium emulated four viewport widths on synthetic component workflows. Native Android and iOS, Safari, full browser authentication and storage workflows, formal accessibility and production performance remain unverified.
- Backend automated tests cover sessions, CSRF, origin controls, access controls and rate limits. The locked database continues to prevent live verification of role grants, storage, amendments, audit enforcement and export.
- Canonical SQL and the installer match the previous package byte for byte. Preserve the database apply lock pending authorized independent review. Production was untouched.
- India product evidence restrictions remain in force. The included ledger and evidence requests identify the exact authorization, marketed presentation and current controlled insert needed. Supexa OD additionally requires an authoritative resolution of the conflicting elderly 15 mg and P-gp provisions.
- This package documents a partial implementation. The remaining evidence-supported backlog and independent hospital validation are open.
