# Independent database review delta

**Decision status**  Awaiting independent authorization. The V2 apply lock remains closed. This is a source comparison and offline PostgreSQL grammar review, with no application DDL executed.

## Comparison inputs

| Input | SHA-256 |
| --- | --- |
| `NOACare_Integrated_Validated_Build.zip` | `892f07c213694b184d952b0817e4be074c6141f0579b8ab633f216487bfdeb52` |
| `NOACare_Integrated_Database_Approval_Package.zip` | `5c035ae911ac76a0074c8a2c677ebdae58a6717e571f70e20db8851839098e90` |

The earlier approval package supplies the exact canonical source inventory, runtime-role and workflow-integrity proposals, and read-only PostgreSQL catalog capture. This delta complements that package and the integrated validated build's separate assessment-authorization proposal. Each unchanged pinned input, watched backend change, and parsed SQL proposal appears in `qa/independent-review-delta/review-delta.json`.

The four canonical SQL files, canonical migration README, prior runtime-role and workflow-integrity proposals, original assessment-authorization SQL proposal, and all migration lock entrypoints match the integrated build byte for byte. The remediation SQL files match the older approval ZIP, and all four canonical checksums match its static manifest. The V2 dry run returned 0 and V2, legacy, and retired apply paths each returned 1.

## Separate correction authorization scope

The proposed correction ledger is outside canonical migration discovery. Review it separately after the canonical schema, runtime-role provisions, and amendment append-only workflow protections have been approved. It supplements the existing ordinary assessment authorization history and requires its own enablement. Neither the canonical-only fixture nor a disabled feature may be described as a live clinical approval test.

The proposed `public.correction_authorization_events` table has 12 columns in source, a composite `(correction_id, event_sequence)` primary key, a unique event hash, and restricted-deletion foreign keys to amendments and healthcare professionals. Two triggers protect append-only history and validate ordered, owner-doctor decisions against the completed exact assessment version. The up script checks for the enabled amendment immutability trigger before table creation, revokes table privileges from PUBLIC, and grants only SELECT/INSERT to the proposed runtime role. The down script acquires exclusive table access and refuses removal if events exist. No separate sequence is declared.

The current source reads the immutable correction under its amendment trigger, locks the source assessment, active patient and staff rows, rechecks token version, and stores a domain-separated Ed25519 event. Verification binds the complete correction to the exact stored source assessment. The correction POST checks the expected ledger-head hash after taking locks, so a second request from the same stale view must refresh. Both ledger reads check the exact UTC timestamp text and fail closed for sub-millisecond changes. The new ledger also constrains stored timestamps to millisecond precision. Signed export and the original assessment ledger remain separate. On the live fixture verify that the SQL trigger locks and the application role's privileges match the source declaration, including no update privilege on amendments or events.

Correction creation now accepts an exact expected source assessment version. The guarded CTE checks the current active owner and token version, locks the patient, source assessment and professional rows, and returns the effective source version alongside the amendment. A mismatch returns a conflict without inserting a correction. Independently verify that the runtime role can acquire those locks while the amendment and event ledgers remain insert-only.

The synthetic harness keeps canonical-only coverage and has a separate, approval-gated dual-ledger branch. It verifies the four proposal hashes and empty guarded histories before creating fixtures, then prepares real API scenarios for ledger separation, exact version and ledger-head checks, signed assessment/correction exports and append-only mutation refusal. The branch cannot replace the independent effective-grants review and has not been run against installed ledgers.

## Approval criteria for an isolated signed-ledger rehearsal

| Area | Independent reviewer acceptance |
| --- | --- |
| Target and pinning | Record reviewer identity, signed authorization, package and SQL hashes, exact PostgreSQL identity and version, runtime role, synthetic-data-only scope, acceptance criteria and rollback owner. Match canonical catalog and separately compare each approved proposal against the resulting catalog. |
| Runtime grants | Verify distinct schema owner and non-owner application login. Inspect inherited/default privileges, extensions and search path. Confirm event and amendment history remains append-only. Row-lock clauses must only lock rows in tables on which the runtime role has the needed UPDATE privilege. PostgreSQL requires UPDATE privilege for locking SELECT variants. [PostgreSQL SELECT privileges](https://www.postgresql.org/docs/current/sql-select.html). |
| Correct scope and suppression | Under real authentication, verify disabled configuration fails closed. Exercise the enabled route with the correct independent assessment and correction identities and versions, inactive sessions, foreign owners, a stale expected ledger-head hash or source assessment version, and concurrent writers acting from the same ledger head. Test that a correction decision has no effect on the source assessment's authorization history or on a subsequent correction. |
| Stored evidence | Inspect the exact FK/index/check/trigger definitions and persisted rows after each transition. Verify actor, bound content and identity, sequence, timestamps and event/predecessor hashes. Direct runtime changes and truncation of signed history must fail. Re-check denial after logout or role/status change with concurrent decision requests. |
| History integrity and custody | Exercise mutation, invalid signatures, broken links and key mismatch. Approve private-key custody, verifier trust distribution and external immutable checkpointing. A same-key older valid chain may require an external anchor to detect tail truncation or archive restore. |
| Audit and rollback | Rehearse controls in both directions on disposable synthetic states. Roll back operationally by disabling correction authorization and retaining rows. Rehearse empty-ledger schema removal only on an independently authorized disposable copy. Record rejected rollback when signed rows exist. |

## Reproduce the offline review

Use Python with `pglast 8.9` available. From a workspace containing the candidate source and both named archives, run:

```sh
python source/pilot/qa/independent-review-delta/check-review-delta.py /path/to/NOACare_Integrated_Validated_Build.zip /path/to/NOACare_Integrated_Database_Approval_Package.zip source
```

The script compares archive and working-tree bytes, rejects canonical pin drift and parses proposed SQL and procedural bodies. It does not connect to PostgreSQL. A negative fixture test verified rejection of edited canonical bytes and a shadow canonical migration. For the raw checks, see `qa/independent-review-delta/installer-lock-check.log` and `qa/independent-review-delta/verifier-fail-closed.log`. Exact installed-catalog comparison, runtime grants/trigger enforcement, key custody, and live PostgreSQL end-to-end acceptance remain pending.
