# NOACare canonical SQL recovery milestone

Completed 11 December 2026 from the Pilot Verification Milestone. Raw logs are in `pilot/qa/canonical-sql`.

| Verification | Result |
| --- | --- |
| File integrity | 4/4 independently calculated byte-level SHA-256 values matched both the uploaded manifest and the existing installer pins. Restored each byte-for-byte under `backend/migrations`. |
| Guarded V2 dry run | Passed. It verified the four hashes, dump guards, history DDL marker and names of the six baseline tables. No SQL was executed. |
| Guarded V2 apply | Rejected as expected with exit code 1. The executor is byte-identical to the prior milestone. |
| Isolated PostgreSQL | PostgreSQL 19.0 as reported by the embedded binary package `19.0.0-beta.20`, with a fresh temporary data directory, loopback TCP only and randomly generated synthetic credentials. Valid database login and rejection of invalid credentials both passed. Guarded apply was rejected with the server online and the public schema stayed empty. The cluster was stopped after the test. |
| Frontend | 291 tests passed, including product/region/indication scoping and INR-independence for the two regional documentary references. Lint and production build passed. |
| Backend | 113 tests passed. Existing HTTP and application tests use mocks where the database is required. |
| Application database-backed end-to-end tests | Held pending independent exact schema verification and approval. Application authentication, assessment persistence/versioning, amendments and audit trails were not exercised against real tables. |

## Static SQL inspection

- The guarded schema-only baseline declares six public tables, six sequences including two identity sequences, status and step checks, account audit checks and indexes, patient/assessment ownership keys, and amendment ownership and restricted-deletion foreign keys. It contains no baseline data inserts or copies.
- The migration-history DDL defines a version primary key, description, lowercase hexadecimal checksum constraint and timestamp.
- Phase 8B adds optimistic versioning and validates the two amendment ownership foreign keys. Phase 14B defines the account verification audit table and indexes. Their effects are represented in the baseline. Preserve the historical files without replaying them on a fresh baseline.
- This was a source inspection, not a PostgreSQL execution or exact catalog comparison. The installer lock remains in force. No production connection, migration or deployment occurred.

## Clinical scope

Added the Pfizer India Eliquis VKA switching criterion as a product-specific documentary reference and exposed the existing EMA Lixiana VKA cutoff for adult NVAF or VTE as documentary information. The references do not compare the entered INR, generate patient-specific timing, authorize treatment, or change existing dose and DDI gates. Full regional dose, frequency, DDI and operational switching coverage remains open. No independent clinical verification was claimed.

## Reproduce the isolated smoke test

In a disposable workspace with the source extracted to `source/`, create `postgres-prep/`, copy `pilot/qa/canonical-sql/postgres-smoke.mjs` there, and from the workspace run `npm install --prefix postgres-prep --no-save embedded-postgres@19.0.0-beta.20 pg` followed by `node postgres-prep/postgres-smoke.mjs`. Port 55433 must be free. The test creates an empty database in a new temporary cluster, checks the locked path and stops the cluster. The initial attempt at a Unix socket was refused by the environment. The successful rerun used loopback TCP only.
