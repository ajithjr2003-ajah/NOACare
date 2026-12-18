# NOACare hospital pilot release candidate

## Baseline and implementation

The uploaded policy review ZIP matched the preceding release SHA-256, 2e0d0575491c2a79b9466e7edabdbf17ce7c23d0d57ef14ada3182d45995218d. The baseline ledger contained 208 rows, with 17 previously closed, 98 awaiting evidence, 46 awaiting independent validation, and 47 unsupported. The baseline workbook contained 250 scenarios.

- U.S. Xarelto now supports verified, review-only candidates for selected adult initial hip and knee replacement prophylaxis and CAD or PAD prevention at stable, non-dialysis CrCl 15 to below 30 mL/min. Indication, exact label, surveillance, orthopaedic timing and bleeding review, and applicable aspirin checks remain required. Limited direct outcome evidence is disclosed. Dose traceability is in the exact Xarelto severe-renal CSV.
- EMA Lixiana now holds candidate release for ALT or AST above twice the laboratory ULN, bilirubin at or above 1.5 times ULN, and recorded results lacking valid laboratory reference limits. This is a study-evidence and clinician-review gate.
- EMA Eliquis now emits a label-linked not-recommended disposition for five named dual inhibitors with verified oral exposure. Uncertain exposure retains review and separate regional labels continue to apply.
- The European CHA2DS2-VA calculation now uses an explicitly sex-independent method and persists the score method, while retaining incomplete status for missing clinical inputs. U.S. and India scoring paths still require sex for CHA2DS2-VASc.
- Switching uses precautionary clock-change holds for submitted intervals, bridge checks and follow-up chronology. The 168-direction scope ledger remains 46 complete scoped, 30 partial, 45 evidence unresolved and 47 unsupported. The change adds no direction, target dose, clinical acceptance or automatic switch.
- Backend assessment completion now rejects nonnumeric coercions, conflicting prescribing regions, reconciliation inconsistencies and incoherent switching input. A mocked authenticated HTTP test checks transaction rollback without draft completion.

## Coverage and evidence

One original software-scope entry, DOSE-USA-Rivaroxaban-1, is newly closed within its documented adult label scope. The updated ledger has 18 closed, 97 evidence-dependent, 46 independently validation-dependent and 47 unsupported entries. Independent review of the new renal scopes remains necessary. Existing 12-combination dosing matrix, DDI matrices and switching audit are included alongside the new scope traceability and 257-scenario workbook. The clinical program has not established comprehensive original-row acceptance or a universal clinical denominator.

## Executed checks

- 574 frontend and 153 backend tests passed, as did lint and the production build.
- Both dependency audits reported zero known vulnerabilities. This is not a comprehensive security assessment.
- Chromium fixture workflows at 390 and 1280 CSS pixels passed against mocked data and API responses. Installed-database workflow, concurrency under load, and site accessibility and performance acceptance remain outstanding.
- The baseline installer, four canonical migrations and unadopted companion remain byte-identical. Source verification passed. All apply paths and the unapproved harness stopped before connecting.

## Authorization and release decision

The project owner reported that the Database Installation Control Owner and Independent Exact-Schema Reviewer accepted AI-assisted technical work. That declaration is recorded without inventing a signature. The existing V2 installer has an unconditional application lock. The separately proposed fixture policy remains unadopted. To use that path, the responsible parties must document adoption, approve the final enabled runner and psql binary, and deliver an independently signed, exact-fixture receipt and trusted public-key pin. The supplied ZIP contains no such receipt. The intended installed catalog and runtime grants still require independent comparison before database-backed workflows can be accepted.

Use the existing installation and rollback instructions and the release candidate operating guide for synthetic development review. Hospital pilot acceptance, independent clinical validation, and eligibility for commercial release in all markets remain pending. This package is not a commercial release.
