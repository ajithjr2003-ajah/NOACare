# NOACare 1.14 — Stage B: Evidence Audit & Retained Gaps Register

- **Engine Version:** `2.4.0-india-hybrid-stage7`
- **Catalog Rules Audited:** `16` verified rules in `frontend/src/clinicalRules/indiaHybridEvidenceRegistry.mjs`
- **Primary Clinical Jurisdiction:** India (verified Indian prescribing information prioritized over international reference guidance)
- **Clinical Release Authorization:** **`NOT_ESTABLISHED`**

## Retained Indian Primary Evidence Gaps (Unchanged — No Fabricated Rules)
| # | Gap Identifier | Affected Pathways | Current Safe Engine Behavior | Required Evidence for Closure |
|---|---|---|---|---|
| 1 | `EDOXABAN_INDIA_SUPEXA_OD_CONTROLLED_PI_PDF_UNAVAILABLE` | Edoxaban / Supexa OD dosing, renal adjustment, DDI reduction, switching | `CONDITIONAL_DOSING` / `REFERENCE_ONLY` — zero fabricated numerical dose | Controlled official Indian prescribing information PDF for Supexa OD + clinical reviewer sign-off |
| 2 | `RIVAROXABAN_INDIA_BAYER_VS_RIVAXA_ACUTE_PE_CONFLICT` | Rivaroxaban acute PE indication scope (India) | Explicit conflict alert & conditional clinician review | Regulatory reconciliation / CDSCO-aligned product monograph confirmation |
| 3 | `ACENOCOUMAROL_ACITROM_NOAC_TRANSITION_TIMING_UNSPECIFIED_IN_INDIA_PI` | Acitrom (acenocoumarol) ↔ NOAC switching | `REFERENCE_ONLY_EVIDENCE_GAP` — no invented INR threshold or interval | Verified Indian PI or specialist consensus approved by clinical reviewer |
| 4 | `FONDAPARINUX_ARIXTRA_NOAC_OVERLAP_WASHOUT_UNSPECIFIED_IN_INDIA_PI` | Arixtra (fondaparinux) ↔ NOAC switching | `REFERENCE_ONLY_EVIDENCE_GAP` — no invented washout/overlap interval | Verified Indian PI or specialist consensus approved by clinical reviewer |

## Evidence Governance Confirmation
- Zero evidence gaps were suppressed or removed.
- Zero international prescribing rules were silently promoted as Indian regulatory rules.
- Zero citations, revision dates, or reviewer approvals were fabricated.
