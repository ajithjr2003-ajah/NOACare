# NOACare functional clinical development

12 December 2026. Baseline: NOACare_Complete_International_Clinical_Engine.zip.

| Measure | Baseline | Current |
| --- | ---: | ---: |
| Regional switching directions | 168 | 168 |
| Complete clinician-submitted plan assessments within adult NVAF scope | 0 | 26 |
| Directions with a partial criterion only in the matrix | 76 | 50 |
| Directions without executable coverage | 92 | 92 |
| Frontend tests passed | 360 | 386 |
| Backend tests passed | 113 | 115 |
| Clinical workbook rows | 89 | 117 |

## Scope implemented

The 26 submitted-plan assessments comprise nine warfarin-to-NOAC directions (four U.S., four EU and one India) and 17 next-dose oral-to-oral directions (eleven U.S. and six EU). Coverage is for adult NVAF and confirmed regional products. These assessments compare the entered target dose and frequency against the eligible candidate, review concurrent medicines and contraindications, check source timing, and record follow-up and clinician attestation. Warfarin pathways require a timed INR after the last dose and before initiation, as well as reviewed cessation. Oral-to-oral pathways need a documented next dose and whether it will be omitted, and a schedule consistent with the submitted source frequency. Approval and rechecking INR suitability remain the clinician's responsibility. Other indications may retain the existing partial criteria. The implementation does not generate an autonomous regimen or order.

U.S. apixaban continuation-phase active VTE now has a candidate adjustment from the explicitly attested usual 5 mg twice-daily regimen to 2.5 mg twice daily with one verified oral strong dual inhibitor. The initial VTE adjustment was independently rechecked against FDA sections 2.1 and 2.6: the usual 10 mg twice-daily dose on days 1–7 halves to 5 mg twice daily. The continuation and initial rules are separate, and the extended 2.5 mg regimen and unresolved interaction combinations remain held. No change to regional extrapolation or use of bleeding scores for dose reductions was made.

Patient and assessment route validators now bound identifiers to positive PostgreSQL int8 values and writable versions to int4 values with room for the increment. Existing registration, account status, authorization, audit and completion contract tests passed. This is source and synthetic verification. The monitoring fields are carried by the existing medication-details JSON section. Live round-trip persistence has not been independently verified.

## Product evidence and open work

The 168-direction matrix and the 208-row backlog identify partial criteria, unresolved evidence and unsupported pathways. Of the 92 directions without executable coverage, 47 are unsupported for a software result and 45 have unresolved product evidence. A direction held as unsupported is not itself a pharmacologic contraindication. The coverage matrices carry forward unresolved non-NVAF branches, multiple interaction combinations, renal and hepatic population limits, India brand gates, and clinician-managed warfarin/heparin dosing. Exhaustive rule-level clinical adjudication remains incomplete.

Pfizer India Eliquis and Abbott Rivaxa remain usable only in the verified label and product scopes stated in the matrix. The CDSCO Pradaxa SEC recommendation still lacks the final brand authorization and matching current pack for activation. Manufacturer inserts for Dablexa, AFOGATRAN and Supexa OD are referenced in the evidence requests. No new final authorization or authoritative clarification was established for these held rules. The Supexa 15 mg patient leaflet identifies overlap use but does not resolve the conflicting elderly instruction or P-gp wording. The current exact insert, pack and revision are still needed.

## Independent approval and testing

The guarded dry run passed. The canonical SQL and installer were compared byte for byte against the incoming archive. Proposals passed static parser review. The installer apply lock remains active. No database was connected or modified. Before isolated apply, obtain an independent decision on schema hash and target identity, PostgreSQL compatibility, role privileges, accounting for every finding in the exact schema report, planned rollback, and the synthetic acceptance suite for authentication, storage, versioning, amendment ownership and audit. Record signed approval and post-install catalog evidence separately.

Both full test suites, lint, the production build and synthetic Chromium assessment checks at four widths passed. The Chromium tests cover dose mismatch and brand mismatch holds in the new interfaces. The workbook records expected and observed synthetic results. Independent clinician sign-off, authenticated database-backed verification and native-browser validation remain pending.
