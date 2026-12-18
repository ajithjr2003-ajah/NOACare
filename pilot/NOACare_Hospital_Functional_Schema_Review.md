# Independent isolated-schema approval record

The project owner authorized testing with synthetic data on a disposable loopback database. All four supplied canonical SQL hashes match the release. The owner authorization expressly excludes independent reviewer approval. The current installer holds apply until the exact manifest and post-installation definition comparison receive independent approval.

## Review inputs

- `qa/hospital-functional/canonical-sha256.txt` contains the canonical SQL SHA-256 values validated against the owner-supplied values and installer. The installer and all four SQL files match the input release byte for byte.
- `qa/schema-verification/CANONICAL_SCHEMA_STATIC_MANIFEST.json` is the expected static object manifest. `BACKEND_SQL_QUERY_INVENTORY.json` maps application expectations. The manifest is a review artifact and does not establish installed parity.
- `qa/schema-verification/catalog-read-only.sql` and `capture-catalog.cjs` provide a loopback-restricted catalog capture. `qa/hospital-functional/reviewer-artifacts-sha256.txt` pins the review inputs. The current run repeated only the file-based installer dry run.

## Procedure to approve

1. Record the exact release digest, PostgreSQL version, expected catalog manifest, runtime role, owner role, and comparison tooling. Resolve or explicitly delimit discrepancies in the existing exact-schema report, including ownership, privileges, definitions and approval/audit requirements.
2. Confirm disposable host 127.0.0.1, port 55433, database noacare_fresh_install_test, installer role noacare_isolated_admin, temporary credentials, and an empty application schema. Disconnect or clear inherited production database URLs. Capture database/user/server identity and catalog before any execution.
3. Only after signed independent approval and a separately reviewed, target-locked isolated executor, install the pinned baseline and history in approved order. Treat the later legacy migrations as evidence unless the approved plan explicitly prescribes otherwise. Keep the production installer lock intact.
4. Capture the resulting catalog in a read-only transaction. Compare table and column definitions, defaults, constraints, indexes, functions, triggers, sequence ownership, policies, schemas, roles and grants against the signed expectation. Definitions and identities must agree. Investigate omissions and unexpected extra objects; retain a machine-readable diff and halt before application startup if any discrepancy is unresolved.
5. Run synthetic two-owner and administrator authentication, session revocation and refresh, creation, full assessment, stale-version and amendment tests. Verify a separately governed clinician authorization/audit design before declaring clinical closure. Verify signed snapshot integrity with a pinned public-key fingerprint. Dispose of the cluster, credentials, and synthetic exports and record disposal.

## Sign-off fields

| Field | Reviewer entry |
| --- | --- |
| Independent reviewer name, institution and role | |
| UTC date and approval reference | |
| Release and canonical manifest SHA-256 values reviewed | |
| PostgreSQL version, catalog comparison and permitted roles | |
| Explicitly approved loopback execution scope and exclusions | |
| Resolved discrepancies and outstanding conditions | |
| Signature | |
| Post-installation comparison outcome, audit reference and signature | |

Reviewer approval is pending. No canonical SQL was executed in this run.
