# NOACare regional engine and schema review milestone

Tested on 11 December 2026 with synthetic fixtures. The baseline was the canonical SQL recovery milestone. Full command output is under `pilot/qa/regional-engine-milestone`. Schema review evidence is under `pilot/qa/schema-verification`.

| Check | Observed result |
| --- | --- |
| Final frontend suite | 327 passed, 0 failed, 0 skipped |
| Backend suite | 113 passed, 0 failed, 0 skipped |
| Frontend lint and production build | Both passed |
| VTE phase module integration | 10 focused cases passed, including day 7/8, day 21/22, six-month and renal boundary tests |
| Pradaxa and Lixiana dose candidates | Six focused integration cases passed, including unsupported/mismatched product, age, CrCl and prior course |
| Focused switching batch | 33 tests passed. Included INR below, at and above 2.5, malformed input, stale/mismatched timelines, dose-strength mismatch, and incomplete/unsafe DDI context |
| Focused DDI batch | 35 tests passed. Included confirmed vs unconfirmed route, ambiguous dose parsing, region isolation and duplicate alert priority |
| All 12 drug–region combinations | 12 regression cases passed, each testing five missing or unsafe facts. This verifies candidate suppression only. It does not verify every possible regimen. |
| Chromium VTE form regression | Passed at 390 px and 1440 px. Checked active and extended phase form payloads. |
| Canonical migrations | Four hashes checked; V2 dry run passed; V2 apply exited 1 at the approval lock; retired historical entry point exited 1 |
| PostgreSQL catalog capture | Read-only capture passed against an empty, disposable loopback instance. Installed schema parity and application database-backed E2E remain pending independent approval. |

The software tests use fixtures and existing HTTP/backend tests. They do not constitute independent clinical validation. The isolated database tests exercised catalog access with synthetic credentials and no installed application tables. PowerShell execution, production deployment and production database access were outside this run.
