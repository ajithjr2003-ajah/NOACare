# NOACare Hospital Pilot software release candidate

12 December 2026. Baseline: NOACare_Comprehensive_Clinical_Rule_Closure.zip.

## Release scope

| Measure | Closure baseline | Release candidate |
| --- | ---: | ---: |
| Regional directional pathways | 168 | 168 |
| Directions with a partial executable criterion | 49 | 65 |
| Complete executable transition assessments | 0 | 0 |
| Label-derived workbook rows | 39 | 65 |
| Frontend tests passed | 342 | 352 |
| Backend tests passed | 113 | 113 |

The 16 newly executable directions comprise nine NOAC-to-warfarin and seven parenteral directions. The 168-direction matrix records 65 partial executable criteria, two conditional references, 49 unsupported or contraindicated directions, and 52 directions with unresolved evidence. For the blocked category, absence of an executable pathway alone does not establish a clinical contraindication. A timing or INR match does not authorize treatment. The target-warfarin or target-parenteral regimen stays held where its dosing and individualized interaction review are unavailable.

New branches check verified dabigatran-to-warfarin renal intervals and post-discontinuation INR timing, specified Eliquis and Xarelto overlap and INR criteria, and concurrent parenteral and warfarin initiation in specified product labels. The Savaysa and Lixiana parenteral options surface the label's stable INR bridge criterion for specialist review. The oral edoxaban overlap branches remain outside executable scope.

New maintenance candidates apply one fixed label reduction for eligible EU Lixiana with a verified named oral P-gp inhibitor, and U.S. adult VTE Savaysa with verified oral verapamil or quinidine. A separate U.S. Pradaxa NVAF rule covers verified oral dronedarone or ketoconazole at CrCl >30 through 50 mL/min. Exactly 30 mL/min is held because the printed moderate-impairment and severe-impairment interaction ranges meet there. Independent changes to anticoagulant treatment require clinician approval. Multiple co-medications, uncertain exposure, and unresolved interaction conflicts remain held.

## Software and responsive verification

- Frontend tests, backend tests, lint and production build passed. The raw logs include the targeted overlap, edge-case and DDI runs.
- Chromium patient and laboratory fixtures passed at 320, 390, 768, 1024 and 1440 px. The active and extended VTE indication fixtures passed at 390 and 1440 px. Medication fixtures passed at 390, 768, 1024 and 1440 px, covering reconciliation, candidate output, DDI display, switching citation links, an INR threshold block and invalidation of attestation after inputs change.
- The browser fixtures used synthetic records and isolated rendered screens. Authenticated, persisted browser testing and additional browser engines are pending. The workbook contains expected and observed values. Independent adjudication and exhaustive per-rule workbook coverage are pending.

## Release blockers and approvers

| Gate | Evidence needed | Owner |
| --- | --- | --- |
| Independent clinical approval | Product- and indication-specific approval, independent expected results and discrepancy adjudication including missing and conflicting data and every proposed pilot rule | Independent clinician and clinical pharmacist |
| Remaining clinical rule gaps | Scope must exclude all held directions and unverified products. Implemented and open branches are in the regional, DDI and 168-direction matrices and the evidence request file. Warfarin dose, bridge selection and longitudinal INR management remain specialist workflows. | Clinical lead |
| Product authorization and conflicts | Current approved India Pradaxa, Dablexa and AFOGATRAN packaging and labeling. Harmonized and signed Supexa OD elderly-dose and P-gp provisions. | Evidence owner and local regulatory liaison |
| Database apply lock | Independent exact-schema and remediation approval for an isolated synthetic target, followed by authorized checks of installed catalog, permissions, persistence, access boundaries, audit atomicity and restore | Independent DBA |
| Security and deployment | Approved environment configuration, least-privilege verification and hospital security sign-off | Hospital security owner |
| Institutional permission | Governed pilot scope, ethics/privacy approvals and signed stop criteria | Hospital principal investigator and governance |

No unresolved critical software failure was detected by the recorded regression runs. Their scope does not establish the absence of clinical, database or deployment defects. This is a software release candidate for independent review. All hospital approval gates remain pending.
