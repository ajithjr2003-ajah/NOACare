# NOACare hospital pilot integration review

## Installer policy and synthetic verification

The uploaded AI Reviewed Development Build matched its supplied SHA-256. The technical review authorization covers source inspection, remediation and permitted tests. In the actual V2 executor, `--dry-run` checks the pinned inputs and returns before making a database connection. The `--apply` branch unconditionally stops pending independent approval of the exact schema manifest and post-installation definition comparison. It accepts no reviewer identity, signature, or AI authorization input capable of changing that behavior. The user authorization does not satisfy the apply gate. No apply lock was altered.

The synthetic preflight script separately checks the approval record, exact target and database identity, baseline hash, and ledger proposal hashes when applicable. The reviewer field is metadata. Its presence is not evidence of a real independent approval or a signature check. Use the real independent review process, then an explicitly approved isolated installation method, before running the synthetic harness against a disposable instance. Scope the fixture to loopback, synthetic records, exact release hashes and versioned catalog comparison. The canonical baseline and protected installer files remain byte-identical. Runtime role ownership, grants, trigger behavior, and route-query parity against an installed catalog still need live verification.

## Technical findings and changes

- Authorization histories previously verified every signature with the current key. The service now verifies older events using configured retired Ed25519 public keys while signing new events with the active private key. Unknown fingerprints and invalid trust configuration still fail closed.
- A valid earlier database prefix could pass chain verification. The service now compares externally retained per-ledger checkpoints with the verified chain during authorization and authorization-enabled signed export. The checkpoint store is optional and must be outside database restore control. Rollback after the last captured checkpoint, missing subjects, checkpoint publication, compromised-key recovery and a simultaneous external store compromise remain operational limits. See [trust continuity](NOACare_Authorization_Trust_Continuity.md).
- Reviewed owner and active-account predicates, source and correction version checks, ledger separation, exact snapshot bytes, signed export read transactions, and the frontend paths exercised by the synthetic browser fixture. This was a targeted code and runtime-fixture review. It does not constitute a complete security, performance, usability or live catalog audit.

## Executed verification

- Frontend regression 565 passed. Backend regression 150 passed, including trust continuity cases and existing mocked route coverage.
- Lint and production build passed. Synthetic Chromium passed at 390 and 1280 CSS pixels for login, patient profile, independent decision histories, correction conflict, both signed exports, refresh and re-login.
- V2 dry run passed and V2 apply was rejected before database access. No migration, live database-backed workflow test or installation ran.

## Clinical and release status

The supplied clinical matrices and 250-scenario software workbook are retained. No new prescribing rule or original-row closure is asserted. The 98 evidence-dependent entries remain open. The 46 validation-dependent entries now have an independent worklist and review protocol. Clinical denominator and patient-specific coverage limitations remain unchanged.

Start with [installation and rollback](INSTALL-AND-ROLLBACK.md) for the existing deployment procedure. The archived reviewer ZIP is a prior baseline, and the new backend code and tests in this build require separate review before live use. This build contains commercial preparation requirements separately from the hospital acceptance protocol. No independent approval, hospital pilot readiness, regulatory clearance or commercial readiness is claimed.
