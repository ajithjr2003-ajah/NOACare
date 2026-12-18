# NOACare clinical and functional build assessment

December 12, 2026

## Clinician authorization

The completed-assessment view now presents an independent clinician decision history for the selected saved version. An active doctor who owns that assessment can approve or reject it with rationale and revoke an approval. Later decisions retain prior events. The API verifies the exact assessment version and content with a dedicated signed chain and records actor identity and server UTC time. An amendment has its own authorization state. Existing Ed25519 snapshot exports remain separate and do not attest to clinician approval.

The feature ships disabled. See [the authorization proposal](database-proposals/README-clinical-authorization.md) for enablement prerequisites, non-owner runtime role, key custody, SQL review and rollback. Protecting against database snapshot rollback or valid-tail deletion requires immutable external anchoring. Key rotation across stored histories requires a reviewed verification keyring and procedure. Hospital credentialing, delegation to a non-owner clinician, and linkage of clinician decisions to exported reports have not been verified in this build.

## Clinical changes and coverage

- Four USA and EU first-oral-dose heparin-to-edoxaban pathways gained scoped adult acute DVT/PE submitted-plan review. The assessment checks regional lead-in, infusion stop or next scheduled dose, target dose, DDI, and monitoring. It generates no autonomous regimen.
- Four exact oral Xarelto interaction pairs now have informational findings, covering digoxin, atorvastatin and omeprazole in the EU and omeprazole in the USA. The remaining reconciliation and safety gates still apply.
- The 168-direction matrix records 41 complete within at least one indicated scope, 35 partial, 47 unsupported and 45 evidence-unresolved. These counts track directions, not all possible indication or patient combinations.
- The dosing matrix covers all 12 drug-region combinations. It records existing executable scopes. This build added no standalone dosing indication. Comprehensive governing-label dosing and DDI denominators remain unverified.
- The workbook has 227 scenarios, including eight switching and four DDI scenarios added in this build. The updated original backlog retains 208 rows. Four switching rows record scoped changes and no original whole-row closure is claimed. Existing restrictions for unresolved Indian products remain in place.

## Verification

| Check | Observed result |
| --- | --- |
| Frontend regression | 502 passed, 0 failed |
| Backend regression | 129 passed, 0 failed |
| Frontend lint and production build | Passed |
| npm audit | Both packages reported zero known vulnerabilities |
| Synthetic Chromium authorization workflow | Passed at 390 and 1280 CSS pixels with mocked API responses |
| Authorization schema proposal | PostgreSQL and PL/pgSQL static parsing passed. Schema was not applied. |
| Canonical migration and installer comparison | Byte-identical to the input archive for all files under backend/migrations and both release PowerShell scripts |

The Chromium fixture covers approval, rejection, revocation, history, read-only behavior and stale-version handling. It does not cover live authentication, database-backed workflow, native mobile devices or new switching pathways through the browser. Full raw logs are in `qa/final-functional/` and the proposal parse log is in `qa/authorization/`.

## Installation, rollback and release blockers

Follow [installation and rollback](INSTALL-AND-ROLLBACK.md) for the existing installer. Keep clinician authorization disabled until the independently reviewed proposal is applied in an approved disposable environment. If authorization has been enabled in an approved environment, disable the feature to roll back the application behavior while retaining history. See the proposal for schema rollback limits.

- Independent database approval remains pending. No database migrations or production changes were made. Authenticate against the approved disposable schema and verify ownership, decision writes, persistence, logout and login, historic exports, amendments and audit trails before pilot use.
- Complete the supported rule denominator and outstanding executable clinical and website backlog, including remaining partial and unresolved switching scopes. Continue Indian product activation only when applicable authoritative evidence resolves the existing restrictions.
- Obtain independent clinical review and label-derived verification through the hospital pilot protocol before use with real patient data or clinically actionable outputs.

This package is a verified software increment. Full functional closure and hospital pilot release acceptance remain open.
