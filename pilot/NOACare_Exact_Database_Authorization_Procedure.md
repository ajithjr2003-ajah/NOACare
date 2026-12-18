# NOACare database authorization and operator procedure

**Current state**  Source verification only. The canonical V2 executor rejects apply. The proposed companion has `POLICY_ADOPTED = false`. Neither a project-owner AI development declaration nor a receipt can activate these bytes. No database installation or application E2E run is authorized by this document.

## 1. Check the current source

Run from the extracted source root with Node 24. Inherited production, Neon and PostgreSQL connection overrides must be absent.

```powershell
node backend/scripts/fresh-install-v2.cjs --dry-run
node backend/scripts/proposed-synthetic-canonical-apply.cjs --verify-sources
Get-FileHash backend/migrations/*.sql -Algorithm SHA256
Get-FileHash backend/scripts/fresh-install-v2.cjs,backend/scripts/proposed-synthetic-canonical-apply.cjs,pilot/NOACare_Proposed_Synthetic_Database_Testing_Policy.md -Algorithm SHA256
```

| File | Pinned SHA-256 |
| --- | --- |
| `000_baseline_current_schema.sql` | `a4c52185386409527bce034af33c14fdcbaac7fad2f0c1584802eeb2ab4baad0` |
| `001_schema_migrations.sql` | `813cb9186b5229fa085bb7d1bd3b4f0b4a044cf4395b17b48272929da84a06bb` |
| `phase8b_assessment_version_and_amendment_ownership.sql` | `a1a1167de0493458c14e84c89e2589c3d64970214f6f139792f3d3a909171392` |
| `phase14b_account_verification_audit.sql` | `a4b14a037bfc2cf8ec2d0b353b272246d50fe819fa010d6d6dbed57022aaa9ce` |

For a machine-readable, unsigned set of technical fields, run `node backend/scripts/prepare-synthetic-approval-fields.cjs`. Supply `--psql <absolute-binary-path>` only when the reviewed binary is available. The command hashes that file without invoking it, prints fields to stdout, and leaves fixture identity and authority fields for their owners. Treat output generated from the locked source as a reference. Recompute after the separately reviewed enabled runner is finalized.


## 2. Obtain the independently governed artifacts

The Database Installation Control Owner and a separately identified Independent Exact-Schema Reviewer must record genuine dated signatures or verifiable signature receipts authorizing the exact development-only scope in the existing proposed policy. Record the approval window, exact schema/source/runner/policy/psql hashes, the target identity, execution and runtime roles, scope, postflight acceptance, and disposal owner. Authenticate both signatories under the organization's approval process. Preserve the original signed records and referenced bytes. Adoption is a controlled decision, followed by separately reviewed enabled companion bytes. The old V2 lock and historical locks remain in force. Sign the machine receipt only after final reviewed bytes exist.

For that approved fixture collect the actual PostgreSQL build, psql version, approved binary absolute path, cluster identifier and database OID. The existing companion target is `127.0.0.1:55433`, database `noacare_fresh_install_test`, role `noacare_isolated_admin`. Have its provisioner record IDs using read-only queries in that disposable database:

```sql
SELECT system_identifier::text FROM pg_catalog.pg_control_system();
SELECT oid::text FROM pg_catalog.pg_database WHERE datname = current_database();
```

The machine receipt is exact UTF-8 JSON, with no edits after signing:

- `policyId` = `NOACARE-SYNTHETIC-CANONICAL-01`
- `policySha256`, `runnerSha256`, `psqlSha256` = lowercase hashes of the reviewed policy, final enabled companion, and reviewed psql binary bytes
- `migrationSha256` = object with exactly the four filenames and lowercase values in the table above
- `systemIdentifier`, `databaseOid` = actual positive decimal IDs encoded as strings
- `validFrom`, `validUntil` = approved timestamp bounds with timezone
- `controlOwner`, `independentReviewer` = two distinct authorized identities, linked to their separately authenticated signed decisions
- `host`, `port`, `database`, `role` = exact dedicated target above, with port as a JSON integer

The custodian signs the exact receipt bytes with the independently governed Ed25519 approval key and supplies a raw detached signature and the public PEM. Keep private key material in custody. Pin the lowercase SHA-256 of public SPKI DER via a separate trusted channel. Where OpenSSL 3 is part of the approved ceremony, an authorized key operator can use `openssl pkeyutl -sign -rawin -inkey <governed-key> -in receipt.json -out receipt.sig`; a reviewer can verify exact bytes with `openssl pkeyutl -verify -rawin -pubin -inkey approver.pem -in receipt.json -sigfile receipt.sig`. A passing signature establishes key possession and integrity. The two human authorization records establish delegated authority.

## 3. Operator sequence after formal adoption and fixture approval

1. Reserve the fixed loopback target on an isolated, empty synthetic fixture. Verify fixture network and authentication configuration, exact approved binaries and approved time window. Supply `NOACARE_FIXTURE_APPROVAL_JSON`, `NOACARE_FIXTURE_APPROVAL_SIGNATURE`, `NOACARE_FIXTURE_APPROVER_PUBLIC_KEY`, `NOACARE_FIXTURE_TRUSTED_APPROVER_FINGERPRINT`, and `NOACARE_REVIEWED_PSQL` through custodian-controlled inputs. The first three are paths and the last is the approved absolute binary path.
2. Only the authorized operator may run `node backend/scripts/proposed-synthetic-canonical-apply.cjs --apply-reviewed-fixture` against the separately reviewed enabled bytes. Capture stdout, stderr and exit status. The companion covers canonical baseline and history only. Do not replay the two historical fragments. Independently compare the installed catalog, history entry, grants and effective role access before authorizing fixture writes.
3. After approved catalog acceptance, create the separate local harness record with `scope`, `reviewer` (link to the genuine approval), `approvedDate` (YYYY-MM-DD), `baselineSha256`, `host`, `port`, `database`, `user`, `systemIdentifier`, and `databaseOid`. The harness uses `user`, whereas the installer receipt uses `role`. Use scope `NOACare disposable synthetic E2E only` for canonical-only testing. The dual-ledger scope `NOACare disposable synthetic E2E with both authorization ledgers` requires separate approval and installed role, integrity and both ledger proposals and a `proposalSha256` map for the four prerequisite up files in [the harness guide](NOACare_Approved_Synthetic_Database_Test_Harness.md). The harness does not cryptographically authenticate this secondary local record.
4. With the fixture preflight accepted, set `NOACARE_SYNTHETIC_DB_APPROVAL_FILE` to that local record and `NOACARE_SYNTHETIC_DB_CONFIRM` to `APPROVED DISPOSABLE SYNTHETIC DATABASE`. Run `node backend/scripts/synthetic-db-e2e.cjs`. Retain the test status and only synthetic-case logs. Independently verify least-privilege behavior under the approved non-owner application principal. The bootstrap-role harness alone cannot establish that.
5. Preserve the signed decisions, detached receipt, trusted public-key fingerprint, exact release digests, installer results, pre/post catalog and role comparison, migration history, synthetic test results and disposal record outside the fixture. Stop and dispose of the entire fixture and its credentials under the approved policy even on failure. No production deployment, schema write or live data is in scope.

## Installed-schema parity evidence

A postflight operator may capture the approved fixture with `node pilot/qa/schema-verification/capture-catalog.cjs`. It checks the loopback database identity and runs only catalog queries in a read-only repeatable-read transaction. Store its JSON as evidence for the independent exact-schema reviewer. The static canonical manifest identifies expected definitions, and the separate proposal files establish the expected optional deltas. Compare table and column definitions, defaults, sequences, constraints, indexes, functions/triggers and effective ACL/role settings. PostgreSQL can normalize DDL representation, so record reviewed semantic equivalence where the textual form differs. Check the one expected baseline history row separately, and verify effective permissions as the approved non-owner application principal. Catalog capture alone is neither exact parity nor effective-permission acceptance.


## Recorded current check

See the source verification and lock results under `qa/exact-database-authorization/`. No new proposal, signature, approval record or SQL execution was produced by this review.
