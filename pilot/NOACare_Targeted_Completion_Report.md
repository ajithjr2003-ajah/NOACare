# NOACare targeted clinical completion

This package advances three original backlog rows within defined scopes. All 208 original rows remain open. The existing source, product restrictions, clinician authorization and database apply lock are retained.

| Completed switching scope | USA | Europe | India |
| --- | ---: | ---: | ---: |
| Adult NVAF | 18 | 15 | 2 |
| Active adult DVT/PE within verified treatment phases | 5 | 5 | 5 |

The 168-direction matrix contains 38 directions complete in at least one indication, 38 with partial criteria, 47 classified as unsupported and 45 with unresolved evidence. The 47 unsupported classifications and the 45 unresolved pathways retain their prior status pending comprehensive evidence review.

## Delivered functionality

- Dosing. EMA Pradaxa now evaluates prescriber-confirmed individualized strengths for ages 75–79 or Cockcroft–Gault CrCl 30–50 mL/min in the supported adult indications. Less than 30 mL/min remains contraindicated. For a patient younger than 75 in the moderate renal branch, assessment of 110 mg requires explicit high bleeding risk confirmation. The new branch requires a verified empty medication list. The label-specific VTE prerequisites remain active, and the lower-dose evidence limitation is displayed in the result. Applicable administration, duration and renal monitoring are included.
- DDI. The product-specific oral Eliquis evidence entries now drive both individual interaction findings and collective dose-modifier eligibility. The existing criteria for one modifier and screened companions are unchanged. The implementation does not extend support to unresolved medicines, extra dose modifiers or unsupported combinations.
- Switching. The EU IV UFH and LMWH to Lixiana NVAF pathways review a submitted plan with verified timing, target regimen, DDI, no planned overlap and follow-up. VTE retains criterion-only status for those two directions.
- Indian evidence. A separate report identifies the public CDSCO brand lookup and the authorization and controlled insert to request for each of six products. The four unresolved product pathways remain restricted.

## Inventory and verification

The 12-row dosing coverage matrix is a product-region summary. The atomic registry adds five label-linked rules and retains logged baseline scope entries. The DDI matrix inventories the known reviewed groups and scopes. A verified denominator for all supported dosing rules or DDI rules is still unavailable. Mapping every implemented atomic rule to independent test cases also remains open. Coverage percentages are therefore not reported. Zero original rows were newly fully implemented, three were newly partially advanced, and 47 retain their baseline unsupported classification. The other 158 original rows had no new implementation or closure classification in this run. These counts report changes in this run rather than a full independent reclassification.

Software verification passed 417 frontend tests, 115 backend tests, lint, production build, installer dry run and static remediation SQL parsing. The workbook contains 146 scenario rows, including five with new label-derived outputs. Browser verification used synthetic components, with viewport results documented separately. Independent clinical validation remains pending.

Backend regression suites verify authentication, administrator gates, session, CSRF and related controls with synthetic fixtures. Live assessment persistence, retrieval, amendments, administration, audit and export remain unverified against PostgreSQL. The database was not contacted, and production was untouched. The installation/rollback scripts were packaged but were not executed on Windows.
