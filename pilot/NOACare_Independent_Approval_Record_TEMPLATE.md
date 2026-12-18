# Independent NOACare database approval record

**Uncompleted template. This file is not an approval, authorization, signature, or instruction to apply SQL.**

## Decision and authority

| Field | Reviewer entry |
| --- | --- |
| Decision | Pending / Authorized for the exact synthetic scope below / Declined |
| Independent reviewer and organization | [name, role, organization, review reference] |
| Review date and expiry | [ISO dates and timezone] |
| Independent signing authority and signing method | [authorized identity and approved digital signing mechanism] |
| Evidence bundle and exact candidate source ZIP | [filenames and SHA-256 values] |
| Source and SQL pin manifest reviewed | [manifest name + SHA-256] |
| Exact PostgreSQL target | [server version, psql version, loopback address, port, database name, OID, cluster system identifier] |
| Execution and runtime roles | [installation role, application login, grants and role inheritance] |
| Synthetic fixture scope | [canonical only / canonical + separately reviewed two-ledger proposal] |
| Optional proposal scope | [explicit up/down filenames, hashes and prerequisite order or none] |
| Validation evidence | [exact catalog, role/ACL, migration history, workflow integrity, append-only and signature behavior] |
| Fixture ownership and rollback | [responsible operator, verified disposable snapshot, stop criteria, rollback exercise] |
| Unresolved limitations and conditions | [all limitations and decisions] |
| Production and hospital release | Outside scope |

## Sign and retain

Conclude and sign an immutable copy through the organization's approved signing mechanism. Record and verify the exact signed bytes and signature or approved signature receipt independently. Retain that signed approval, the public verification materials and any scope-limited operator record outside the code repository. Do not place private credentials or clinical data in the review packet.

Reviewer signature or detached receipt: [pending]

Approval reference, signed bytes SHA-256 and date: [pending]

The harness requires a separate local machine-readable record linked by the reviewer field. It validates source and target fields and does not authenticate the human reviewer or signature. See [synthetic harness instructions](NOACare_Approved_Synthetic_Database_Test_Harness.md). Independent approval does not itself reconfigure or unlock existing install scripts. Only the separately reviewed and authorized isolated install mechanism may apply SQL.
