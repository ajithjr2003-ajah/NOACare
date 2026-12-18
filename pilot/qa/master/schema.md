# Schema authorization and parity readiness

## Verified

- Four canonical SQL files and both V2 and proposed companion entrypoints match the uploaded policy-review archive byte for byte.
- The V2 source dry run and the companion source verification passed. The companion reports that its proposed policy is unadopted. No source installer or policy bytes were changed.
- Two tests passed for the technical-field preparer. It derives hashes from current source, rejects malformed arguments or directories, and hashes an optional reviewed psql binary without executing it. The output omits claimed human authority, target identity, time window and signature. It performs no connection, SQL or signing.
- The consolidated procedure now records the commands for technical-field preparation and approved read-only PostgreSQL catalog collection.

## Outstanding acceptance

The two independently authenticated authorizations and signed exact-byte fixture receipt are absent, and the proposed companion remains disabled. The prior catalog smoke used an empty disposable database. It verifies read-only acquisition, with no evidence of populated catalog parity, grants, installed triggers, migration history, or application persistence. A future independent review must compare the captured installed catalog against the static manifest and reviewed proposal definitions, verify history separately, and test allowed and denied operations under the approved runtime login. The bootstrap-role application harness cannot authenticate a reviewer or establish least privilege. No database operation was executed in this review.

## Pinned byte comparison

```text
PASS byte-identical a4c52185386409527bce034af33c14fdcbaac7fad2f0c1584802eeb2ab4baad0 backend/migrations/000_baseline_current_schema.sql
PASS byte-identical 813cb9186b5229fa085bb7d1bd3b4f0b4a044cf4395b17b48272929da84a06bb backend/migrations/001_schema_migrations.sql
PASS byte-identical a4b14a037bfc2cf8ec2d0b353b272246d50fe819fa010d6d6dbed57022aaa9ce backend/migrations/phase14b_account_verification_audit.sql
PASS byte-identical a1a1167de0493458c14e84c89e2589c3d64970214f6f139792f3d3a909171392 backend/migrations/phase8b_assessment_version_and_amendment_ownership.sql
PASS byte-identical 417421e16ae710ab8369ec0e860c83fb22afb93286c4013f5dd1bf034f157764 backend/scripts/fresh-install-v2.cjs
PASS byte-identical 773ccb9a8e62743c4ad33fd05a83fa86b7f6c380d4ad668c8c36c0a453619e01 backend/scripts/proposed-synthetic-canonical-apply.cjs
```
