# NOACare Update 25 — Synthetic clinician-comparator intake

**NO CLINICAL VALIDATION IS COMPLETED BY THIS TOOL. DO NOT INSERT PATIENT DATA.**

The 12 rows in `intake-template.json` are **empty synthetic placeholders** for the four NOACs and three regions, NOT clinician-approved doses or test oracles. NVAF is a starter indication only. Each intended additional indication, phase, high-risk situation, dose boundary, DDI and anticoagulant switch needs further independently designed cases.

## Procedure requiring hospital/clinical supervision

1. Arrange documented hospital permission and independent clinician reviewers. This ZIP does not grant permission or access a hospital database.
2. Independently write the synthetic scenario and clinically expected result **before** looking at the NOACare output. Keep the source edition/label, section and reviewer decision in an external signed record. Add that record ID to `expectedReviewReference` and the exact source revision to `sourceRevisionId`.
3. Take SHA256 of the canonical synthetic input in the authorized test harness, independently confirm that the observed software output is for the exact identical input, and record the same lowercase hexadecimal digest in `syntheticInputSha256` and `observedInputSha256`.
4. Fill `clinicianExpected` and `softwareObserved` with a complete exact six-field result object: `engineStatus`, `doseText`, `frequencyText`, `ddiStatus`, `switchStatus` (each string or null), and `holdCodes` (an array of unique text IDs). These are recorded TEXT, not medication orders. Do not invent expected values from the application.
5. Run `node scripts/clinician-comparator.mjs --compare verification/master25-comparator/YOUR-SYNTHETIC-CASES.json` from the frontend directory, and store the JSON output under approved review controls.
6. Investigate every discrepancy and resolve via independent medical adjudication. Even an exact technical match always remains `TECHNICAL_MATCH_EXTERNAL_CLINICAL_VALIDATION_PENDING`; no electronic signature or medical release can be created by this tool.

To validate the installed blank template: `node scripts/clinician-comparator.mjs --check-template`.

The CLI rejects unknown JSON fields to limit accidental inclusion of patient identifiers, but this is **not** de-identification. Only use explicitly synthetic, nonpatient records. The database E2E test and independent hospital authorization are separate gates. Retain the audited prior master release and backup until Windows tests pass.
