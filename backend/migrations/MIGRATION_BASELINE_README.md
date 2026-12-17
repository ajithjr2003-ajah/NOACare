# NOACare Database Baseline and Migration Strategy

## Status

Phase29.14 - initial baseline preparation.
This document describes the intended migration strategy.
No migration has been executed against PostgreSQL.

## Canonical baseline

File: `000_baseline_current_schema.sql`

Source: Phase29.10 schema-only export from the isolated local
`noacare_test` database.

The baseline contains the six verified public tables:

1. account_verification_audit
2. assessment_amendments
3. assessments
4. healthcare_professionals
5. patients
6. users

It includes the captured columns, defaults, identity definitions,
sequences, primary keys, unique constraints, check constraints,
foreign keys and indexes.

The baseline is a schema snapshot, not a data backup.

## Important baseline rule

The baseline is intended for a new, empty database only.

Do not execute it against an existing NOACare database.
It contains ordinary CREATE statements and is not an idempotent
upgrade script.

The baseline already reflects the schema changes represented by
the current Phase8B and Phase14B work. Do not blindly replay those
migrations after applying this baseline.

## Historical backup differences

The December 1, 2026 backup contains four tables:

- assessments
- healthcare_professionals
- patients
- users

Compared with the current test schema, it lacks:

- assessment_amendments
- account_verification_audit
- assessments.version
- healthcare_professionals.token_version

The current schema also contains additional ownership constraints
and indexes.

The December 1 backup is therefore not the canonical baseline.

## Migration history design

A future migration runner should use a dedicated table named
`public.schema_migrations`.

Proposed fields:

- version: text, primary key
- description: text, not null
- checksum: character(64), not null
- applied_at: timestamptz, not null, default current_timestamp

The runner must:

1. Acquire a PostgreSQL advisory lock before migration work.
2. Verify the database identity and environment before connecting.
3. Read applied migration versions and checksums.
4. Reject a previously applied version whose checksum changed.
5. Apply each migration transactionally where PostgreSQL permits.
6. Record the version and checksum in the same transaction.
7. Stop on any unexpected schema state.
8. Never automatically run migrations during ordinary application startup.
9. Never use production credentials for test migration operations.

## Fresh installation strategy

For a verified empty database:

1. Confirm the database and host explicitly.
2. Apply the canonical baseline.
3. Create and initialize the migration-history record.
4. Verify tables, columns, identities, indexes and constraints.
5. Run backend regression tests against the new isolated database.
6. Record the baseline version and checksum.

The exact runner and SQL for tracking initialization have not yet
been implemented.

## Existing database upgrade strategy

Existing databases must not receive the baseline.

Before an upgrade:

1. Take and verify a separate backup.
2. Inspect the existing schema.
3. Compare it with the expected historical schema.
4. Detect existing tables, columns, indexes and constraints.
5. Validate data before adding new constraints.
6. Prepare a separate forward-only upgrade migration.
7. Test the migration on a disposable database restored from a
   verified backup.
8. Verify application regression tests before any deployment.

Do not mark an existing database as baselined until its complete
schema has been independently verified.

## Known provenance gap

The project scan did not find a complete migration history,
a migration runner, or source DDL for every current schema object.

The existence of a schema object in the test database does not
prove how or when it was originally created.

The baseline captures the current verified structure but does
not reconstruct undocumented historical operations.

## Safety restrictions

- Never modify the original project at `E:\NOACare`.
- Never overwrite the December 1 backup.
- Never execute `restore-neon.cjs` as part of migration work.
- Never apply the baseline to an existing database.
- Never run migrations against production without explicit approval.
- Keep clinical application testing separate from schema migration.

## Next required work

1. Independently verify the baseline in a disposable empty database.
2. Design the migration-history SQL and runner.
3. Design a separate legacy upgrade migration.
4. Test both paths independently.
5. Reconcile the resulting schema with this baseline.
