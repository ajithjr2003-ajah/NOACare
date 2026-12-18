# NOACare final pilot readiness assessment

December 12, 2026

Built from the verified Clinical Closure Pilot Candidate. This package is a pilot preparation build. Live clinical use and hospital pilot approval remain pending.

## Clinical implementation and evidence

- Reconciled the 168 switching directions. There are 46 complete within their listed scopes, 30 partial, 45 evidence-unresolved, and 47 unsupported in current product scope. Every partial or unresolved row has its own remaining requirement. The USA Savaysa and EU Lixiana parenteral bridge options gained a clinician-submitted INR stability and cessation checkpoint. These remain partial and non-actionable. Prescriber-authored treatment and verification of applicable product, dose, route and monitoring are still needed, especially for the 20 partial UFH or LMWH targets. Evidence for the 45 unresolved India directions remains insufficient for activation.
- The 39-row dabigatran and edoxaban regimen inventory covers all six product-region pairings and records renal, phase, dose, interaction, surveillance and evidence holds. The existing 64 named apixaban and rivaroxaban episodes and 76 scoped label-backed DDI units keep their original denominators. The 39 rows include holds and monitoring entries. These scope counts are not a unified denominator for all clinical modifiers.
- USA and EU Xarelto adult NVAF assessment gained a dedicated confirmed severe renal candidate for stable, non-dialysis CrCl 15 to below 30 mL/min, with region-specific use criteria and a prescriber surveillance attestation. EMA Pradaxa adds low-body-weight surveillance and EMA Lixiana adds hepatic monitoring. Unverified Indian products, unsupported renal contexts, unresolved interactions, and contraindications continue to hold. Seven regional interaction dispositions were refined without automated dose adjustments.

## Original backlog disposition

The updated ordered ledger preserves all 208 original entries, including the 17 previously accepted whole entries. This build adds no new whole-entry closure. Of 191 open rows, 98 have a primary external evidence dependency, 46 have documented executable scopes that require independent clinical validation, and 47 are unsupported with justification. The ledger retains secondary blockers and lists the exact remaining requirement per row. Partial rows retain their operational and evidence gaps. Database approval is recorded separately as a cross-cutting workflow dependency outside those original clinical rows. The current code still has unmet clinical and operational work.

## Website and reviewer readiness

Standalone signed correction reports bind the exact saved correction, its source assessment version and, when enabled, the independently verified correction ledger. Assessment and correction authorization histories remain separate. Correction creation can now require the version displayed in the form before writing. The app supplies that version, and atomic session and ownership checks still apply. A failed signature-history check blocks the corresponding signed report.

The consolidated reviewer package contains current canonical and proposal SQL, runtime and workflow controls, backend review inputs and query inventory, changed hashes, reviewer checklist, blank independent signature fields and a guarded live test harness. The harness covers both ledgers and both report scopes after independent approval and approved schema installation. No migration or database-backed application test was run. Canonical migrations and installer lock files were verified byte-identical against the input.

## Verification

| Check | Result |
| --- | --- |
| Frontend regression | 565 passed |
| Backend regression | 144 passed |
| Lint and production build | Passed |
| Dependency audits | No known vulnerabilities reported |
| Browser | Synthetic Chromium fixture passed at 390 and 1280 CSS pixels |
| Clinical validation workbook | 250 software scenarios, with clinical approval tracked separately |
| Database | Guard tests and installer lock verification passed |

The browser fixture exercises login, a synthetic patient profile, separate assessment and correction decisions, correction version conflicts, both versioned exports, refresh and re-login with mocked API responses. Cryptographic report verification and authorization transitions have separate backend tests. The live signed-ledger harness remains unexecuted.

Use [installation and rollback](INSTALL-AND-ROLLBACK.md) for existing deployment controls. Keep authorization enablement and schema application subject to the [standalone reviewer index](NOACare_Standalone_Database_Reviewer_Index.md). Operational rollback disables an authorization feature and retains signed audit history. Independent database and clinical acceptance, relevant Indian product evidence, and the remaining implementation work recorded in the ledger still block pilot readiness.
