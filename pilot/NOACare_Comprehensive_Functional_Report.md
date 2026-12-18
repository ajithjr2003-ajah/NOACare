# NOACare comprehensive functional development

12 December 2026. Baseline: NOACare_Functional_Clinical_Engine.zip.

## Coverage and backlog accounting

| Measure | Baseline | This build |
| --- | ---: | ---: |
| Backlog IDs inventoried | 208 | 208 |
| Newly expanded backlog IDs | — | 19 |
| Newly closed across their full originally recorded scope | — | 0 |
| Backlog IDs with no new implementation this iteration | — | 189 |
| Regional switching directions with at least one complete scoped submitted-plan assessment | 26 | 36 |
| Directions with partial executable criteria only | 50 | 40 |
| Directions without an executable criterion | 92 | 92 |
| Unsupported pathways | 47 | 47 |
| Directions held for unresolved product evidence | 45 | 45 |
| Clinical validation workbook scenarios | 117 | 134 |

The backlog preserves all 208 IDs. Fifteen switching rows gained tested active-VTE assessment and four dosing/DDI rows gained scoped interaction coverage. Ten previously partial directions now have a complete assessment in at least one indication. Other indications and unanswered evidence questions remain open in those rows. The remaining 189 rows carry forward existing scope or open status. This is an inventory update across all rows. It does not represent an independent full evidence review of 208 rules.

| Region | Adult NVAF directions | Active adult DVT/PE directions |
| --- | ---: | ---: |
| USA | 15 | 5 |
| EU | 10 | 5 |
| India | 1 | 5 |

Five directions appear in both indication columns. The new active-VTE scope covers six regional warfarin-to-apixaban/rivaroxaban and nine verified LMWH/UFH-to-apixaban/rivaroxaban routes. It compares the submitted source regimen, applicable INR or initiation timing, target phase, strength and tablet count, dose, frequency, food requirement, safety and follow-up. The clinician verifies phase and discontinuation. The software does not calculate heparin or warfarin dosing. Dabigatran and edoxaban lead-in and broader conversion gaps remain separate open rows.

The FDA apixaban adjustment can now account for one verified oral inhibitor together with individually reconciled oral atenolol and/or famotidine. The pairwise Eliquis label findings are informational and do not claim the combination as a whole has been studied. A duplicate, a second inhibitor, a bleeding-risk companion, an unknown medicine or unconfirmed route holds the candidate. EU Eliquis adds the corresponding scoped pairwise information from the EMA label. The existing India label path remains product specific.

A comprehensive denominator for clinically supported dosing and DDI rules or independent per-rule test coverage has not been established. The matrices list implemented and held scopes and the workbook identifies tested scenarios. Percentages for those three measures are therefore unavailable. Test counts are software results, not clinical authorization.

## Verification and limits

401 frontend and 115 backend tests passed. Lint and production build passed. Chromium fixtures passed at 390, 768, 1024 and 1440 pixels. The fixtures exercise existing form, reconciliation, interaction, switching and attestation behavior. The new VTE plan rows and multi-medicine rule were exercised through integrated software tests in the raw logs. The browser tests do not establish full authenticated navigation, native-device accessibility, or live persistence, amendment, audit or export workflows.

The canonical SQL files and installer matched the prior archive. The dry run passed without a database connection. Remediation SQL passed static parsing. Database apply remains locked. Existing synthetic backend coverage includes authentication, CSRF, role checks, versioning and audit paths. Exact installed schema, database isolation, end-to-end assessment storage, amendment and audit verification require authorization.

Independent product and clinical review remains open. No new India marketing authorization or authoritative correction of Supexa OD's conflicting elderly instruction was established. The four product-specific evidence requests identify exact missing brand, pack and approval records.
