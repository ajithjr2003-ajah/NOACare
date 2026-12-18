# NOACare standalone independent database review

**Status: pending approval. No canonical or proposal SQL was applied.**

- [Exact canonical schema verification](NOACare_Exact_Schema_Verification_Report.md), including backend-to-schema dependencies and static object manifest
- [Integrated remediation review](NOACare_Integrated_Database_Approval.md) and the two up/down remediation pairs in `database-remediation/`
- [Database reviewer delta](NOACare_Independent_Database_Reviewer_Delta.md), including both archive identities, offline grammar inventory and lock evidence
- [Assessment authorization proposal](database-proposals/README-clinical-authorization.md) and [correction authorization proposal](database-proposals/README-correction-authorization.md), with separate up/down SQL and rollback scope
- [Synthetic harness](NOACare_Approved_Synthetic_Database_Test_Harness.md), including the canonical-only and separately approved dual-ledger modes. The backend folder includes the API, harness and guard tests.
- [Independent approval record template](NOACare_Independent_Approval_Record_TEMPLATE.md), awaiting independent completion and signature
- [Canonical source manifest](qa/schema-verification/CANONICAL_SCHEMA_STATIC_MANIFEST.json), [watched source delta](qa/independent-review-delta/review-delta.json), guards and raw logs under `qa/`
- [Current runtime SQL inventory](qa/final-pilot-readiness/BACKEND_SQL_QUERY_INVENTORY_CURRENT.json), including both ledgers, latest version checks and signed export queries.

The embedded prior approval ZIP preserves its original bytes. Full archive-to-source comparison can be rerun with the separately distributed `NOACare_Integrated_Validated_Build.zip`, using its digest in the reviewer delta. All material required to inspect the candidate DDL, code, approval prerequisites, changes and test evidence is included here. The reviewer should separately verify populated catalog parity and effective grants as a non-owner runtime principal. A signing receipt must come from an authorized independent reviewer. This packet does not enable the apply scripts or authorize production access.
