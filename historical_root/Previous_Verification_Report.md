# NOACare Hospital Pilot Release Candidate
12 December 2026 · Synthetic software evaluation only · Hospital acceptance withheld

## Decision

Do not use this build for live patient care. The project owner reports that both designated roles accept AI-assisted development and review. This declaration permits technical preparation. It does not supply signed adoption, signed fixture authorization or clinical sign-off. The installation lock is unchanged. No database migration, real patient workflow or production operation was executed. Commercial preparation and release remain gated.

## Reproducibility

Original archive SHA-256 is 7dc45879105adbd1df69d07d1de4fbf8a9bbce04fb852ace77181ddc76156d4c. The uploaded archive was retained unchanged. All 905 entries were checked against the working tree before edits. The original manifest was supplied inside the archive and was regenerated for the output. The release checksum is distributed separately to avoid self-reference. Consult changes.csv for old and new file hashes. Historical pilot documents record earlier builds. This report and pilot/qa/master take precedence.

| Check | Outcome | Evidence in pilot/qa/master |
|---|---|---|
| Original regression | 578 frontend and 154 backend passed | baseline logs |
| Clean dependency installs | Both succeeded online after offline cache misses | *-online.log and *-ci.log |
| Final regression | 603 frontend and 157 backend passed. Zero failed, skipped or cancelled in those suites | frontend-final.log and backend-final.log |
| Frontend lint and production build | Passed | lint.log and build.log |
| Dependency advisory checks | npm audit reported zero known vulnerabilities in both lockfile trees at execution | *-dependencies.log |
| Browser | Chromium with synthetic API at 390 and 1280 px for decision history, lost response, exports, refresh and login cycle. Renal and selected clinical checks at 390, 768, 1024 and 1440 px | browser-final.log and labs.log |
| Boundary matrix | 168 new synthetic cases agreed with expected results. These are repeated variants of edoxaban interactions, not switch cases | observations.json and cases.log |
| Database source | Four canonical checksums matched. V2 dry run and companion source checks passed with policy unadopted | v2.log, companion.log, fields.log |
| SQL and persistence | Blocked. No database-backed results exist for this release | schema.md |
| Clinical approval | Pending for all new cases and inherited scopes | Clinical_validation_RC.xlsx |

## Clinical coverage and residual risks

The 12-row regional matrix in pilot/evidence/RC_coverage_12.csv counts tracked units. The denominator comprises 64 apixaban/rivaroxaban product-phase rows and 40 dabigatran/edoxaban population rows including holds. Their registries classify 63 and 25 respectively as scoped candidates. These units are heterogeneous. They do not establish a percentage of all governing-label branches. The 85 interaction units comprise 76 inherited and nine new product, indication-family and ingredient combinations. US NVAF and EU NVAF and active DVT/PE now assess one confirmed oral verapamil, amiodarone or quinidine without an extra inhibitor-based reduction. The ordinary label and organ-function restrictions still govern. See RC_clinical_index.csv for the source map, and qa/master/reproduce.md for scope and limits.

The 168-direction audit counts 46 submitted-plan assessments in defined scopes, 30 partial criteria, 45 unresolved and 47 unsupported. Directions touching two NOACs appear under both products in the regional matrix. Do not sum those columns. The unique records are in qa/master/switch-direction-audit.csv. Partial timing cannot authorize treatment. Local timestamp validation rejects ambiguous or skipped times. No autonomous warfarin or heparin dosing is supported.

RC_acceptance_208.csv reconciles the original IDs to 18 inherited acceptances and 190 open entries. No new whole-entry closure. The current acceptance field takes precedence over historical status columns. Among open rows, 97 carry an external evidence classification, 46 require clinical validation and 47 are unsupported. The reconciliation preserves earlier judgments. A full original-source adjudication of all 208 entries, clinical scenarios for every branch and a comprehensive product-label denominator are unfinished. Do not interpret 432 workbook rows as 432 independently verified regimens. The inherited 264 rows were retained. The new 168 have structured observations and inputs. Reviewer decisions are outstanding.

Product restrictions remain for India Pradaxa, Dablexa, AFOGATRAN and Supexa OD. Obtain current product-specific approvals, pack and indication linkage and authoritative reconciliation of conflicting elderly and P-gp instructions. Other open items include individualized renal choices, multiple interacting exposures, incomplete switching regimens and off-label specialist review. Read the precise dependencies in the ledger. No expanded off-label use is authorized.

## Changed software and verification limits

See qa/master/defects.csv for the defect and clinical risk register. The site now converts µmol/L, retains source units, checks unrounded Cockcroft–Gault clearance and invalidates stale renal state during edits. Demographic inputs have accessible labels. The profile route reads one consistent snapshot. Earlier-step edits reset progress. The database changes are application queries only, with synthetic test coverage. Refer to a.md, b.md, ddi.md, switch-review.md, backend.md and schema.md in qa/master. No claim of an exhaustive component, clinical safety or security audit is made.

The 5,000-call in-process edoxaban microbenchmark on Linux Node 24.24.0 measured median 0.058 ms and p95 0.166 ms. End-of-run process RSS was 65,888,256 bytes. Browser fixture navigation through draft restoration took 1.91–2.80 seconds across four runs on a development server. These are local measurements only. Database latency, production API load, simultaneous users, real exports, interruption recovery, backup restoration and hospital performance targets remain unverified. Keyboard tab order and accessible status checks covered selected controls. Native devices, assistive technology, screen-wide contrast and a full accessibility assessment remain outstanding. Backend route tests exercise controlled fixtures, authorization contracts and signed-report operations. They do not prove deployed isolation, effective grants or tamper resistance. Independent application security verification remains required.

## Operator checklist

1. Retain the last known-good installation and verify the companion ZIP checksum using Get-FileHash. Extract to a fresh folder. On Windows use Node 24 and run powershell -NoProfile -File .\\Install-NOACare-Pilot.ps1 from that folder. This installs dependencies and runs software verification only. Linux checks were executed. The Windows launcher itself was not executed.
2. For synthetic reviewer workflow, clinician decisions, and operating limits see pilot/NOACare_Release_Candidate_Operating_Guide.md and pilot/NOACare_Independent_Clinical_Validation_Protocol.md. Review scores alongside clinical findings. Resolve missing or conflicting values at the source. Independently verify the current record, version, decision history and report signature. Never treat a system signature as clinician approval.
3. Use pilot/NOACare_Exact_Database_Authorization_Procedure.md as the single handoff. The preparer produces unsigned technical fields only. No approved psql binary, fixture OID, cluster identifier, reviewed enabled runner, approved time window or signed receipt was provided. Supply authentic distinct approvals, exact reviewed hashes, detached signature, public key and independently pinned fingerprint through the designated custodians. Keep all private keys external. Neither AI review nor these instructions enable the installer.
4. Only after authorization, require clean installation twice, exact catalog comparison, effective non-owner permissions, independently approved ledgers, actual authenticated persistence across restarts, clinical decisions, corrections, export verification and safe disposal. Verify audit checkpoints against independent retention. A local chain alone cannot establish freshness. Retain historical verification keys and document compromise response.
5. See pilot/INSTALL-AND-ROLLBACK.md and Rollback-NOACare.ps1. Preserve approved data and checkpoint backups separately, validate restoration in isolation, stop local services and revert to the verified prior source on any discrepancy. Do not run unapproved down migrations. Backup and restore have not been exercised here.
6. Require independent clinical, security, usability, performance and hospital acceptance before any live use. Commercial infrastructure, regional regulatory applicability and privacy review are deferred until that gate. No V1.0 or commercial release has been issued.
