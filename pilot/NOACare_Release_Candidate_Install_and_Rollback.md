# NOACare isolated installation and rollback

## Install and verify

1. Retain the original source ZIP and its SHA-256. Extract this milestone to a fresh local directory alongside the existing checkout.
2. Install Node.js 24 and make the lockfile package registry available. On Windows run `powershell -NoProfile -File .\Install-NOACare-Pilot.ps1` from the extracted source root. On macOS/Linux run `npm ci` in each of `frontend` and `backend`, `npm test` in both, then `npm run lint` and `npm run build` in `frontend`.
3. The installer runs dependency installation, tests and a frontend build. It does not start servers or apply database changes. The PowerShell script has not been executed in this environment. The equivalent npm steps were executed on Linux.

## Application startup with an approved isolated schema

After independent approval and installed-catalog verification, use the existing approved synthetic sandbox. For the existing test launcher use a loopback PostgreSQL instance at `localhost:5433` with database `noacare_test`. Add a private `backend/.env.test` containing `DB_HOST=localhost`, `DB_PORT=5433`, `DB_NAME=noacare_test`, synthetic-environment `DB_USER` and `DB_PASSWORD`, a fresh `JWT_SECRET`, `PORT=5000`, `FRONTEND_URL=http://localhost:5173` and `NODE_ENV=test`. Keep `DATABASE_URL` unset. Run `npm run start:test` in `backend` and `npm run dev -- --host localhost` in `frontend`. The Vite development proxy sends API requests to port 5000. Use test users and synthetic cases for installation checks.

## Canonical SQL preflight

The four canonical SQL files are restored under `backend/migrations`. From `backend`, run `node scripts/fresh-install-v2.cjs --dry-run` to verify the pinned hashes and baseline structure. The V2 target is the separate loopback PostgreSQL database `noacare_fresh_install_test` on port 55433. The dry run does not connect or execute SQL. Apply remains locked pending independent exact schema verification and approval. Legacy Phase 8B and 14B files are archived migration history for a fresh install, since their structures are already in the baseline.

Read `NOACare_Exact_Schema_Verification_Report.md` and the companion manifest before approval. The retired historical installer exits with an error and performs no SQL. For the exact review, compare the PostgreSQL major version, relation kinds, ordered column definitions, defaults, identities, sequences and ownership, validated constraints and delete/update actions, indexes, schema privileges, and migration history against an independently verified schema manifest. Reconcile differences before any authorization to apply. Once approved and provisioned, run synthetic application checks for login/session, JSON round-trip, optimistic version conflicts, ownership, immutable completed assessments, amendments and admin audit records.

## Advanced milestone proposals

Review `NOACare_Database_Remediation_and_Approval.md` and the separate SQL pairs under `database-remediation/`. Keep those files outside automatic migration paths. The completion-route change uses the existing canonical column. For clinical regression, use synthetic cases only and follow the test log and attached evidence and coverage matrices.

## Integrated milestone verification

Consult NOACare_Integrated_Database_Approval.md and the offline parser log. The DDL approval remains pending. To repeat the browser regression, copy the integrated clinical fixture to the temporary frontend fixture entrypoint and run integrated-clinical-check.mjs with the existing Chromium harness. Use synthetic cases.

## Backup and rollback

- Record the source ZIP hash, branch or revision, package versions, evidence versions and an encrypted backup location. Store environment configuration separately using approved secret storage.
- Before any later database migration or import, have the sandbox DBA create and verify a custom-format PostgreSQL backup. Verify its contents with `pg_restore --list` and rehearse restore to a separate empty sandbox. Preserve the audit and amendment records with access limited to approved staff.
- This milestone leaves the canonical SQL bytes and stored schemas untouched. Keep the canonical SQL milestone ZIP as the code rollback snapshot. For frontend rollback, stop the application and restore the prior frontend and its lockfile in the isolated environment. Keep the historical pre-repair installer disabled and the V2 apply lock in place. Once approved synthetic application accounts and tables exist, verify login, a synthetic assessment round-trip and audit retrieval. Preserve the database audit trail.
- If a separate later operation changed the sandbox database, restore its approved backup to a fresh isolated database and reconcile assessment versions and audit records before any cutover. Keep the previous database available for investigation.

## Comprehensive Closure milestone

Use the Integrated milestone ZIP as the immediate application rollback snapshot. Verify the closure and baseline hashes before extracting to separate directories. To repeat the three-viewport clinical checks, use `pilot/qa/browser/closure-clinical-fixture.jsx` and `closure-clinical-check.mjs` with the existing isolated Chromium harness. Remove temporary fixture files before producing the frontend build. Use test users and synthetic records. See the Closure database approval record for the guarded preflight and independent reviewer handoff.

## Release candidate

Use the Comprehensive Clinical Rule Closure ZIP as the immediate software rollback snapshot. Verify the SHA-256 of both archives before extraction. The fresh-install V2 dry run and standalone npm commands are included in the raw logs. The PowerShell entrypoint is included in the source archive. The npm equivalents were verified on Linux.

Repeat patient and laboratory tests with the fixtures under `pilot/qa/browser`. Use `rc-clinical-fixture.jsx` and `rc-clinical-check.mjs` for the synthetic medication and monitoring screens. Remove temporary fixture files before building the bundle. Keep schema application and database-backed tests gated on the independent approval package.

## International development package

Use the supplied application installation script for a local isolated checkout. Review its parameters before running. The database apply lock remains in force. For a non-destructive source rollback, use `Rollback-NOACare.ps1` with the prior archive, the SHA-256 confirmed by the release owner, and a new restore directory. The script stages restored source for an authorized operator and does not perform environment cutover. PowerShell execution was not verified in this environment.
