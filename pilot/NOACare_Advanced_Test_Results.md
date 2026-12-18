# NOACare advanced clinical engine test results

Verified 11 December 2026. Incoming baseline was 327 frontend and 113 backend tests. Raw logs and the reproducible switching matrix export are in `pilot/qa/advanced-engine/`.

| Check | Observed result |
| --- | --- |
| Frontend regression | 333 passed, zero failures or skips |
| Backend regression | 113 passed, zero failures or skips |
| Lint and production build | Passed |
| India dosing boundary and integration cases | Exact product confirmation, age/weight criteria, day 7/8 and 21/22, six months, renal cutoffs, unconfirmed and incorrect product, bleeding, and multiple interactions |
| Added EU VTE reduction and DDI cases | Confirmed age-80 VTE pathway with attestation, missing facts/lead-in hold, and explicit strong P-gp contraindication classification |
| Switching coverage | Generated 168 unique directional region rows and asserted review for default incomplete inputs, duplicate-free coverage, and no automatic timing/dose/bridging. Existing and new focused threshold regressions cover the executable paths. |
| Responsive browser checks | Chromium 390, 768 and 1440 CSS pixels. Checked confirmation gate, expected draft candidate, candidate suppression on product change and no horizontal overflow |
| Schema safety | Canonical SQL and V2 installer bytes match the prior ZIP; V2 dry run passed and apply rejected with exit code 1. Proposal checksums recorded. |
| Installed-schema and DB-backed E2E | Pending independent approval. Proposals were not applied or tested against live application tables. |

Software verification only. The coverage matrices describe executable scope and remaining gaps. They do not establish independent clinical validation or authorization to prescribe.
