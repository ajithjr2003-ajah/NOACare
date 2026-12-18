# International pilot release candidate assessment

This is a software candidate for independent evaluation with synthetic data. It does not meet all requested hospital-pilot acceptance criteria.

| Area | Verified in this release | Remaining acceptance work |
| --- | --- | --- |
| Dosing and renal assessment | Actual laboratory form records renal replacement modality and renal-function stability. Explicit unknowns, dialysis, instability and CrCl below 15 mL/min hold the patient-specific candidate across all 12 drug-region combinations. Specialist-plan documentation does not release the hold. | Complete governing-label discovery and branch-level verification. Legacy assessments without an explicit renal field must be reopened and verified before clinical review. Independently validate advanced renal decisions and monitoring. |
| DDI | Screened the reconciled ingredient list for exact duplicates, aliases and repeated ingredients within combination-product lists; partial mappings hold and known findings remain visible. | No universal knowledge-base denominator. Continue indication/product/route-specific verification and catalogue coverage. |
| Switching | Added the EMA Arixtra-to-Lixiana submitted plan for active adult DVT/PE, with verified parenteral lead-in, source and target renal criteria, exact timing and monitoring. Prevented incomplete transitions from displaying a target dose and rejected conflicting explicit INR chronology. | 168 tracked directions. 39 complete only within listed scopes, 37 partial, 47 unsupported and 45 evidence-unresolved. Browser verification of the new Arixtra workflow and independent clinical sign-off remain open. |
| Patient records | Supported orthopedic, CAD/PAD, EU ACS and U.S. medical prophylaxis assertions now pass backend completion checks only for the appropriate region and drug. Active patient/assessment relationship and ownership are checked. Transaction failures roll back and invalid connections are discarded. Assessment version and completion timestamps are exposed through patient retrieval. | Canonical schema parity and production-like authenticated persistence, report generation, clinician approval and audit signing still require authorized verification. |
| Database | Disposable PostgreSQL loopback authentication and locked apply verified. Empty schema before and after. The installer and canonical migrations matched the input archive byte for byte. | No canonical schema was applied, and no application persistence was exercised with that schema. Production lock remains active. |
| Validation | 481 frontend and 121 backend tests, lint, production build, five synthetic browser flows at two widths, and npm advisory audits. The backend also passed after a clean isolated npm install. Workbook contains 210 scenarios. | Independent clinical outcome validation, end-to-end login through signed assessment/export, native-device testing and formal security review remain open. |

The 208-row backlog preserves original scopes. The added switch is verified in its narrower indicated scope; its original broad scope stays open. A complete denominator of supported dosing and DDI rules is not established. The 168-direction switching inventory is the documented scope of the matrix, not an exhaustive denominator of supported transitions across products, indications and phases.

## Evidence blockers and next executable work

- RIVAROXABAN_EU_ACS_ASA_TICLOPIDINE remains held. The EMA combination proposal and Spanish ticlopidine product warnings do not establish a generally applicable co-administration plan. Obtain the exact local product information, approved combination justification and required monitoring before adding a pathway in xareltoVascularPlan.js, noacClinicalRuleAdapter.js and ClinicalInfo.jsx.
- APIXABAN_USA_VTE_DIALYSIS_OR_CRCL_LT15 and APIXABAN_USA_NVAF_DIALYSIS now route to specialist review in advancedRenalReview.js. Any further patient-specific path requires independent protocol and label review. FDA pharmacokinetic extrapolation does not establish comparable clinical outcomes.
- Deliver the missing persisted clinician authorization and audit workflow in the assessment routes and the existing assessment review screen after canonical-schema authorization.
- Reopen and independently check the other open rule IDs in the packaged register. India Pradaxa, Dablexa, AFOGATRAN, and Supexa OD restrictions remain active.

## Operating instructions

1. Verify the ZIP digest and the internal SHA-256 manifest. Follow the existing installation and rollback instructions and keep the database apply lock enabled.
2. Start with the included synthetic browser fixtures and tests. For the disposable PostgreSQL lock check, install locked or independently approved embedded-postgres and pg dependencies in a disposable prefix. Set NOACARE_SMOKE_DEPENDENCIES to the prefix and run node pilot/qa/international-pilot/postgres-isolated.mjs from the unpacked archive. The harness uses loopback and its own empty database only.
3. Compare conditional label information and patient-specific candidates against the exact marketed product, current jurisdiction and indication. When the app holds a candidate, record the specialist decision independently. A software result does not authorize treatment.
4. Use synthetic identifiers and data until the institutional owner verifies authentication, persistence, audit records, export, consent, privacy and the applicable independent clinical approval.
