# Integrated database remediation review and approval record

**Decision state:** Independent approval pending. The V2 apply lock is active. The four canonical SQL files and the V2 installer match the Advanced milestone byte for byte. This milestone did not apply any SQL to a production or synthetic application database.

Offline PostgreSQL grammar parsing passed for all four proposed up/down scripts, including separate parsing of all three PL/pgSQL bodies. The test checks syntax and explicit transaction boundaries. Object resolution, effective permissions, referential behavior, prior data and concurrency still need the approved isolated installation. The companion package contains the exact schema manifest, earlier route inventory, proposal files and relevant raw logs.

| Reviewer field | Required evidence |
| --- | --- |
| Authority | Independent reviewer identity, dated decision, approved scope |
| Pinned source | Canonical and proposal hashes, V2 hash, PostgreSQL server and psql versions |
| Target | Exact isolated instance, synthetic fixture rules and rollback snapshot |
| Principal | Owner/runtime separation, allowed role memberships, effective grants, and search path |
| Data compatibility | Existing audit decision rows, completed timestamps, append-only and amendment compatibility |
| Test acceptance | Up/down rehearsal, exact live catalog and ACL comparison, concurrent stale-write and amendment ownership checks, login/session and atomic audit rollback |
| Release | Approved execution mechanism and signed postflight evidence. Production remains outside this review. |

After authorized synthetic testing, roll back proposed workflow definitions before the runtime role if needed. The down scripts remove the proposed definitions while retaining clinical timestamps, audits and amendments. Review exceptional data restoration separately.
