# NOACare postoperative integration update

The existing NOACare app now evaluates clinician-confirmed postoperative Pradaxa regimens for FDA-labeled adult elective hip replacement and EMA-labeled adult elective hip or knee replacement. It distinguishes the surgery-day first dose, later-day initiation and maintenance. It checks the exact capsule strength, renal and age criteria, surgical haemostasis, neuraxial safety, verified dose history and medication reconciliation. It displays duration and whole-capsule administration. Postoperative interacting medicines and unverified Indian products are held. A candidate requires prescriber authorization and is never an order.

The dedicated inventory enumerates 15 implemented product/procedure/strength/phase cases. The 161-scenario workbook adds those 15 cases to the previously recorded 146 scenarios. Separate automated assertions cover timing, CrCl, age, missing information, conflicting phases, capsule mismatch and medicines. Surgical-day classification and maintenance eligibility are verified by the clinician against the surgery and administration records.

The source builds on the saved integrated update of the requested systematic baseline. It retains the prior individualized EMA Pradaxa and two Lixiana NVAF transition changes. The switching total remains 38 complete in at least one indication, 38 partial, 47 classified as unsupported and 45 unresolved. The previous India evidence escalation routes are included; no new official marketing permission or controlled India insert was confirmed in this run.

The 208-row original backlog remains open. Compared with the user-provided systematic baseline, four original rows have new implemented subscopes and none has full closure. The previously saved integrated update advanced three rows. This update extends the broad EU dabigatran scope in one additional row and adds FDA hip replacement prophylaxis, which had no dedicated original row. The 47 unsupported classifications are inherited. A full row-by-row reclassification and verified overall dosing, DDI and clinical-test denominators remain incomplete. The 15-case postoperative denominator applies only to this implemented, medication-free dosing scope.

## Tests and operational verification

- 425 frontend tests and 115 backend tests passed. Lint and the production build passed.
- Synthetic Chromium component workflows passed at 390, 768, 1024 and 1440 px. The postoperative workflow verified a reduced EMA knee candidate and a hold after product-strength mismatch.
- Canonical migrations and installer match the baseline byte for byte. Installer dry run and remediation static SQL parsing passed. The apply lock remains active. No database was contacted, no migrations applied, and production was untouched.
- Native-device and production testing, formal accessibility and security review, authoritatively approved Indian product expansion, independent clinical sign-off, and database-backed persistence, audit and export remain open.
