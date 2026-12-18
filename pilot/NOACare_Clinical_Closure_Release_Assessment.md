# NOACare clinical closure pilot candidate

December 12, 2026

This build continues the Integrated Validated Build source and preserves its clinical and database safeguards. All 208 original items have an acceptance record with the implemented scope, tests and remaining requirements. Scope closures are software or evidence dispositions. Independent clinical validation and hospital pilot approval remain pending.

## Acceptance and clinical evidence

- The original-row acceptance CSV records whole-row software or unsupported-scope closures and preserves the scope of every remaining entry. A direction complete for a listed indication remains separate from its original whole backlog row.
- Seventeen original rows are closed within their own criteria: 15 named DDI or fail-closed policy rows, the exact Abbott Rivaxa continuation row, and the US Savaysa standalone recurrence row by verified unsupported-scope disposition. Two DDI rows remain blocked by missing or conflicting Indian product evidence. The DDI registry enumerates 76 primary-label-backed scoped units.
- Adult dosing coverage has a measurable denominator of 64 named regimen episodes across six apixaban and rivaroxaban product-region pairs. The dabigatran and edoxaban inventory covers six product-region combinations at the indication-family level. Separate ledgers record established branches, product references and held scenarios. These scopes do not establish every renal, hepatic, weight, age, indication or interacting-drug permutation. Indian brand authorization and inconsistent product instructions remain externally gated.
- The DDI denominator records automated screening probes for a fixed renal and exposure context. The original DDI acceptance inventory separately records the evidence and validation for named product and drug combinations. New protections include blocking the exact EMA Pradaxa glecaprevir/pibrentasvir combination and preserving incomplete reconciliation holds. The probe denominator is separate from comprehensive clinical DDI applicability.
- All 168 switching directions were reconciled. 46 are complete within listed scopes, 30 partial, 47 unsupported in the configured scope and 45 unresolved. The new US Pradaxa-to-Xarelto plan assessment is limited to confirmed standard-source adult NVAF. Remaining partial plans need evidence-supported downstream implementation, including 10 warfarin and 20 heparin transitions. The unresolved India rows retain direction-specific evidence requirements.

The workbook records 244 scenarios with software results and independent reviewer status. FDA, EMA and applicable Indian product information are referenced in the evidence matrices.

## Website and database

Correction authorization uses its own signed event history and binds each decision to the exact source assessment version and current correction ledger head. Approval, rejection, revocation and stale review handling were verified with synthetic fixtures. Assessment exports retain their source-version binding and do not inherit correction approval. The independent correction migration proposal is disabled by default and remains outside the canonical installer.

The independent reviewer delta compares the candidate with both the Integrated Validated Build and earlier reviewer input. It includes pinned SQL, changed query and signing code hashes, permission and audit requirements, reproducible offline checks and rejection logs. All apply paths remained locked. Real catalog comparison, runtime permissions, concurrent database decisions and database-backed end-to-end verification await approval.

## Verification and rollback

| Scope | Observed result |
| --- | --- |
| Frontend regression | 549 passed |
| Backend regression | 140 passed |
| Lint and production build | Passed |
| Browser | Synthetic Chromium checks passed at 390 and 1280 CSS pixels |
| Switching | 120 targeted tests passed |
| Installer | Dry run passed and all three apply paths rejected |
| Database proposals | Offline PostgreSQL syntax checks passed |

The browser fixture covered signed assessment download, separate decision histories, correction creation, stale version and stale ledger-head handling, and re-login. It used mocked API responses. The fixture does not verify PostgreSQL behavior or independently validate clinical decisions.

Use [installation and rollback](INSTALL-AND-ROLLBACK.md) for the existing deployment flow. Keep both authorization migrations under independent review and apply control. Operational correction rollback disables the correction feature and retains signed history. The [reviewer delta](NOACare_Independent_Database_Reviewer_Delta.md) specifies the approved-disposable-environment prerequisites and remaining acceptance checks.
