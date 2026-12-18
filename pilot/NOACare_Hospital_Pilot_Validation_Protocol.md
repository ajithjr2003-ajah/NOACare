# NOACare hospital pilot validation protocol

**Status:** Draft for hospital review. This milestone is suitable for software verification with synthetic data. Hospital use requires restoration of the canonical schema, institutional approvals, and the validation gates below.

## Scope and governance

The hospital principal investigator, an independent cardiologist, an independent clinical pharmacist, a hospital IT/security owner, and a data custodian approve the protocol, rule scope, privacy controls and stop criteria before case review. Start with the hospital's actual products and adult indications. Freeze exact software version, database schema, evidence revision, and per-product rule scope. Treat region, product, indication, formulation, direction of switch, and treatment phase as separate validation strata. Product documents for one jurisdiction provide no authorization for another.

Use an isolated environment, least-privilege accounts, approved key and backup storage, synthetic cases for deployment tests and de-identified retrospective cases where permitted. Use random study IDs and restrict any linkage key to the custodian. Keep patient data and identifying exports inside the approved hospital environment. Confirm audit scope, retention, access revocation and incident reporting. Obtain applicable ethics, privacy and hospital governance approvals before data collection.

## Independent reference standard and endpoints

1. Present the same time-frozen clinical inputs to two reviewers independently. Keep engine output and historical treatment decisions masked during adjudication. A third reviewer adjudicates unresolved disagreement and records the rationale.
2. Use the applicable current product label and versioned local protocol. Record drug, brand, region, indication, phase, exact rule, edition, section, page and any unresolved conflict. Distinguish expected manual review from insufficient adjudication evidence. Record missingness explicitly.
3. Score exact agreement for dose, frequency, regimen phase and criterion applicability separately. Check renal formula and provenance, contraindication sensitivity, interaction detection/severity, transition thresholds and timing or overlap only where enabled. Measure appropriate and inappropriate abstentions, alert burden and critical false-negative findings. Report numerators, denominators, confidence intervals and missingness by stratum. Keep synthetic boundary-case performance separate from retrospective estimates.
4. For each discrepancy record severity, source, reproducible synthetic equivalent, impact, disposition and owner. Use clinically adjudicated error categories such as incorrect dose/frequency, unsafe clearance, false reassurance under missing data, wrong region/product, erroneous timing or overlap, and unauthorized data access.

## Sequence

| Stage | Method | Advancement criteria |
| --- | --- | --- |
| Synthetic challenge | Bracket renal, age, weight and INR cutoffs; test null/unknown, discordant labs, changing renal function, contraindications, hepatic categories, DDI aliases and incomplete reconciliation, lead-in/extended phases, and every supported/unsupported product-region switch. Exercise login, access isolation, audit, optimistic locking, backup, restore and native-device interfaces. | Both reviewers approve expected outputs and traceability for each enabled rule. Every critical scenario passes. |
| Retrospective review | Use a predefined consecutive cohort where possible and a separately reported enriched edge-case cohort. Abstract only data available at the decision timestamp. Predefine case counts per stratum from the intended confidence bounds and expected case yield. Use the independent reference standard. | Adjudicate all discrepancies. Pause on any critical discrepancy. Hospital governance approves prespecified performance and coverage criteria before transition. |
| Prospective silent mode | Run on an approved isolated mirror. Route outputs to a restricted validation queue, with no treating-team visibility, EHR writeback, alerts, orders or prescribing integration. Compare outputs with contemporaneous independent assessment using locked timestamps and versions. | Stop on any critical discrepancy, production exposure, privacy incident, unstable provenance or unauthorized access. Resume only after documented correction, regression verification and governance approval. |

## Release decision

Archive the rule matrix, statistical analysis, adjudication log, audit and restore evidence, native-browser test results, and version fingerprints. Independent clinical and technical sign-off applies only to the tested versions and validated strata. Any change to labels, logic, product coverage, deployment path or schema requires impact assessment and revalidation. Commercial release is outside this protocol.

## Release-candidate transition subprotocol

For each NOAC-to-warfarin stratum, independently adjudicate the exact product, intended path, recorded source administration, discontinuation plan, proposed warfarin and bridge start, INR sampling clock, renal function and concurrent medicines. Include conflicting CrCl boundaries, partial monitoring records, inappropriate overlap, altered attestation inputs and delayed INR. Score evidence-match, software disposition and prescribing decision independently. Apply the same approach to parenteral transitions and verify that an unresolved target regimen remains held even when the timing criterion matches.

For each newly enabled P-gp pathway, include cases with the verified medication alone, multiple medications, unclear route, different indications, off-boundary CrCl, and multiple simultaneous reduction criteria. Freeze product and evidence versions, document ordinary and boundary cases and record independent reviewer agreement. The software validation workbook records synthetic outputs and leaves clinical sign-off unfilled.

Approval requires an independent clinician and pharmacist, a database reviewer, the patient-data custodian and hospital governance. Record the approved strata, exceptions, current labels, manifest, decision, date, and responsible clinician. Use synthetic data exclusively for database-backed software acceptance testing.
