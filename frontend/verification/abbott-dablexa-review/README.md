# Abbott Dablexa India primary evidence — research engine integration

Baseline: main a2abed99f47c7c369dde96665bd98f5d3f47ba4f (NOACare 1.06).
Selected reference for dabigatran evidence review: Abbott Dablexa v4.0 (20 February 2024).
Official source: https://www.abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf

This additive research-only integration calls the existing validated India hybrid engine and
compares its already supported dabigatran result with a narrow concordant subset of Abbott's
section 4.2. It does not modify existing assessments, output a new dose, remove holds, change
the default product, add production UI, or alter other NOACs. It cannot authorize prescribing.

Use from a research/test harness:
`evaluateIndiaAbbottDabigatranResearch(input, { productApplicabilityVerified: true })`
The second argument is an explicit reviewer attestation of exact-product applicability,
not validation of regulatory approval. Do not expose it as a patient self-attestation.

Unresolved source issues:
- Sections 4.2 vs 4.3: severe renal impairment dose language conflicts with contraindication.
- Sections 4.2, 4.4, 4.5 vs 4.3: dronedarone/systemic ketoconazole dose-reduction language
  conflicts with contraindication.
- Sections 4.2/4.3: overlapping warfarin switching boundaries and severe renal exception.
- Review acute and recurrence VTE separately, including the combined dose table and separate prose.
- Current brand-specific PI and exact indication, capsule formulation and strength must be verified.

No automatic reduced-dose fallback or switch is introduced. The previous evidence registry
and all existing safety decisions remain unchanged until independent clinical reconciliation
and end-to-end verification. Documentary concordance is not a treatment eligibility decision.

Validation on a read-only connector-retrieved subset of the actual pinned repository:
- 38 evidence comparison unit tests: pass.
- 12 actual hybrid-engine integration tests: pass.
- 19 existing Stage 4–7 test cases: pass.
- Full repository test suite/build/browser and production deployment checks not performed.
- Existing source locks not modified. No database change or clinical activation.
