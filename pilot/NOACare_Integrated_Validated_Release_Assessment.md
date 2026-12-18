# NOACare integrated build assessment

December 12, 2026

The existing frontend and backend were updated in place. Software regression and synthetic browser verification passed for the scopes below. Hospital pilot approval and full clinical closure remain open.

## Clinical implementation and coverage

- The switching audit reconciles all 168 direction records with the runtime exporter. It records 45 complete in at least one listed indication scope, 31 partial, 47 unsupported in the current product scope, and 45 evidence-unresolved. Four former partial UFH or LMWH-to-Pradaxa directions now support submitted-plan review for the first oral dose in adult acute DVT or PE across USA and EU. Eight test cases exercise timing, lead-in, renal boundaries and contraindication or interaction holds. No autonomous warfarin, heparin or switching regimen was introduced.
- EU Pradaxa now assesses a verified prescriber-selected dose for specified GI risks with existing product, renal, interaction and bleeding gates. The workbook has 238 scenarios. Independent reviewers still need to validate the newly added and inherited clinical interpretations.
- The dosing review covers all 12 regional agent combinations. The named-product apixaban and rivaroxaban inventory maps 64 regimen episodes, with scoped executable candidates for 63 and EU ACS aspirin plus ticlopidine held. The separate dabigatran and edoxaban audit uses indication families and records remaining individualized and product-specific restrictions. An atomic governing-label denominator across every modifier and current Indian product has not been established. These inventories cannot be combined into a completion percentage.
- The DDI rule table has 55 curated canonical ingredient selectors, seven classes and four shared pharmacodynamic policies. The coverage matrix records 1,320 probes across the 12 agent-region pairs for NVAF and DVT in one fixed oral, single-ingredient renal context. Possible interactions without a disposition for the selected drug now hold. A completed probe does not establish universal clinical clearance. Resolving all relevant combination, formulation, renal and indication contexts remains open.
- The integrated backlog maps all 208 original rows to the current direction classifications or dosing and DDI inventory. It records the scoped additions and claims no new whole-row closure. The inherited primary evidence and test coverage for every previously complete direction have not been independently reverified.

## Clinician authorization and reports

Completed assessments retain exact-version approval, rejection, revocation and signed decision history. The backend now rechecks session token versions under locks for decisions and exports. With clinician authorization explicitly enabled, the signed snapshot v2 binds the verified decision state and audit hashes to the exact persisted assessment content read in the same database snapshot. Failed verification blocks export. The feature remains disabled by default while schema approval is pending.

Corrections are separate linked records. The tested browser workflow records and retrieves their history after refresh and re-login. A standalone correction decision workflow and external audit-chain anchoring remain open. Existing authorization history does not transfer to a new assessment version.

## Verification

| Check | Result |
| --- | --- |
| Frontend regression | 525 passed |
| Backend regression | 135 passed |
| Lint and production build | Passed |
| Chromium | Passed at 390 and 1280 CSS pixels using the actual App with mocked synthetic API responses |
| Dedicated switching suite | 119 passed |
| Database harness guards | Four passed. A live empty disposable PostgreSQL smoke check also rejected the mismatch and missing schema without creating tables. |
| Canonical schema installation and database-backed E2E | Pending independent authorization |

The Chromium run covers login, consultation of an existing synthetic patient profile, approval, revocation, rejection, history, amendment creation and retrieval, exact-version signed-download plumbing, stale-version handling, refresh, logout and re-login. It does not establish database behavior, browser cryptographic verification or the full new-patient and clinical-entry journey.

## Installation and remaining dependencies

Follow [installation and rollback](INSTALL-AND-ROLLBACK.md) and keep clinician authorization disabled until independent schema review. The existing apply lock, canonical migrations and release scripts remain byte-identical to the source build. The [synthetic database readiness harness](NOACare_Approved_Synthetic_Database_Test_Harness.md) is for an approved, already initialized disposable fixture. It applies no DDL and cannot validate the separate authorization proposal against a canonical-only fixture. Full live persistence and browser verification, independent clinical approval, outstanding label evidence, and sufficiently supported remaining clinical implementation are pending.
