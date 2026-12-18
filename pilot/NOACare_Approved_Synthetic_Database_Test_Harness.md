# Post-approval synthetic PostgreSQL integration harness

The harness exercises the shipped Express API against a separately provisioned, approved disposable PostgreSQL database. It performs no schema installation or migration and never invokes an apply entrypoint. The V2 apply lock remains in force.

## Prerequisites and scope

- An authorized independent reviewer must approve the exact catalog/DDL, privileges, cluster and synthetic-only test scope through the existing approval process. Keep the signed record separately. The harness consumes a local, machine-readable record of that decision. Its file and local input checks do not verify reviewer identity or signatures.
- Use a new private loopback-only disposable fixture approved for PostgreSQL port 55433, database `noacare_fresh_install_test`, and the `noacare_isolated_admin` role. Keep its authentication compatible with the existing isolated app bootstrap, which does not accept a DB password. The synthetic bootstrap role must be able to read its cluster identifier and all canonical tables and seed a single administrator. This does not prescribe production role grants.
- The canonical baseline and history definitions must already have been installed by an independently approved workflow. The history must contain exactly one `000_baseline_current_schema` row with the canonical lowercase SHA-256. All six application tables must be empty. Both authorization ledgers remain disabled in the canonical fixture mode.
- Reserve loopback port 5001 for the child API. The child loads configuration in a new temporary directory and uses generated secrets, test cookie/CSRF flow, and an ephemeral Ed25519 export key.

Record the approved PostgreSQL identity from an independently authorized connection to the fixture. Read its cluster identifier with `SELECT system_identifier::text FROM pg_catalog.pg_control_system();` and its database OID with `SELECT oid::text FROM pg_catalog.pg_database WHERE datname = current_database();`. Keep the machine-readable approval record outside the source repository. Use string values for both IDs.

```json
{
  "scope": "NOACare disposable synthetic E2E only",
  "reviewer": "<independent approved review reference>",
  "approvedDate": "YYYY-MM-DD",
  "baselineSha256": "a4c52185386409527bce034af33c14fdcbaac7fad2f0c1584802eeb2ab4baad0",
  "host": "127.0.0.1",
  "port": 55433,
  "database": "noacare_fresh_install_test",
  "user": "noacare_isolated_admin",
  "systemIdentifier": "<approved cluster identifier>",
  "databaseOid": "<approved database OID>"
}
```

When approval and installation are complete, unset inherited `DATABASE_URL`, `DB_*` and `PG*` environment variables. Set `NOACARE_SYNTHETIC_DB_APPROVAL_FILE` to the reviewed local approval file and `NOACARE_SYNTHETIC_DB_CONFIRM` to `APPROVED DISPOSABLE SYNTHETIC DATABASE`. Run `node scripts/synthetic-db-e2e.cjs` from `backend` with locked dependencies installed.

The script binds its read-only preflight queries to the approved loopback identity, checks database cleanliness and takes a session-scoped fixture lock before writing. It seeds one synthetic administrator, registers three synthetic accounts, records approve and reject decisions, and exercises cookie login/logout, owner isolation, JSON section persistence, stale writes, completion timestamp, amendment ownership, administrator audit persistence, signed assessment export, and fail-closed authorization in the canonical environment. The child server shuts down on completion or failure. Synthetic rows are retained for independent inspection. Discard or restore the disposable fixture using the approved backup/rollback procedure before rerunning.

## Separately approved signed-ledger mode

Use the same guard and apply no DDL through the harness. After independent review and installation of the runtime and workflow prerequisites and both authorization proposals, set `scope` in the approval record to `NOACare disposable synthetic E2E with both authorization ledgers`. Add `proposalSha256` with the reviewed lowercase SHA-256 for each exact file under `pilot/`: `database-remediation/01-runtime-role.up.sql`, `database-remediation/02-workflow-integrity.up.sql`, `database-proposals/clinical-authorization.up.sql`, and `database-proposals/correction-authorization.up.sql`. The two event tables must be empty and the event and amendment append-only triggers enabled. Use separate authorization and export keys generated in memory for this disposable run.

The enabled branch exercises default ledger separation, approve and revoke decisions, stale source version and ledger-head rejection, cross-owner access, stored rows, signature checks for both exports, and append-only trigger rejection. The fixed bootstrap role does not establish least-privilege assurance. Independent reviewers must separately test effective grants and denied operations as the reviewed non-owner application principal.

## Verified in this development milestone

Six fixture guard tests passed. They include missing or altered proposal digests and nonempty or unguarded ledger fixtures. They cover missing approval, environment override refusal, source hash and approval binding, mismatched server identity, fixture contention, incorrect history and nonempty application tables. The CLI was also invoked without the approval record and rejected the run before connecting. The full database-backed scenarios remain unexecuted and await independent approval and an approved installed schema.

A separate preflight smoke used an empty disposable PostgreSQL 19 instance. It rejected a mismatched cluster ID and rejected the matching empty fixture because the canonical history table was absent. The public table count stayed at zero. See `qa/synthetic-db-harness/live-empty-missing-schema.log` and `qa/synthetic-db-harness/unit-guards.log`.
