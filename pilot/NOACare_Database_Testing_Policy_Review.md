# NOACare database testing policy review

## Decision for the project owner

The existing V2 installer unconditionally rejects apply after source checks. It has no flag or approval input to enable installation. The synthetic application harness is a separate consumer of an already installed and approved fixture. Its approval metadata and cluster checks do not authorize initial installation. The project owner's technical-review and synthetic-testing authorization does not expressly adopt a replacement for this installation policy.

A narrowly scoped companion is technically feasible if the source installation control owner and independent exact-schema reviewer formally adopt and approve it. The exact proposed text, approval receipt fields, isolation and disposal procedure are in [the proposed policy](NOACare_Proposed_Synthetic_Database_Testing_Policy.md). The companion is disabled in the delivered source. Activation requires a separately reviewed source change and a real, independently controlled receipt for the resulting bytes and fixture. This review issues no signature or approval.

## Implementation

The companion pins the four canonical migration files, verifies signed release-, target- and time-bound receipt data, checks the reviewed psql hash, and constructs a single transaction with identity, advisory-lock and empty-schema guards before the baseline. Only baseline and history definitions enter the transaction. The build includes a canonical history insertion and minimal required-relation postflight. The independent installed-definition comparison is still mandatory. DDL for runtime roles and signed ledgers remains outside this scope. Remote configuration overrides are refused. Existing installation scripts, canonical migrations and rollback instructions were preserved byte for byte.

## Verification and remaining work

The backend regression suite, frontend suite, lint/build and synthetic browser workflow ran without a database. The offline PostgreSQL grammar parser checked 71 generated statements after excluding psql dump directives. Both existing V2 and proposed companion apply modes stopped before connection. Synthetic key tests sign fictitious receipts in memory to test verifier behavior. No human approval, actual schema application, installed role/catalog verification, or database-backed registration or patient workflow was performed.

The 98-entry evidence queue was assembled from the detailed acceptance ledger. CDSCO ingredient-level edoxaban approval records were cross-checked; exact brand-dependent dosing, interaction and switching gaps remain open. Other entries retain their prior requirements pending fresh rule-by-rule primary verification. No new prescribing rules or closures are asserted. The 46-entry independent clinical worklist, protocol and 250-scenario workbook are included. Independent clinical validation and hospital pilot approval remain pending.

Use the existing [installation and rollback instructions](INSTALL-AND-ROLLBACK.md) for permitted development verification and the existing pilot controls. Keep the proposed companion in source-verification mode while adoption and fixture-specific approvals are outstanding.
