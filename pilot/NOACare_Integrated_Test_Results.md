# NOACare integrated clinical engine software verification

Verified on 11 December 2026 against the Advanced milestone. Raw logs are in the integrated-engine QA directory.

| Check | Outcome |
| --- | --- |
| Frontend unit, integration and regression | 341 passed, 0 failed, 0 skipped |
| Backend regression | 113 passed, 0 failed, 0 skipped |
| Frontend lint and production build | Passed |
| Focused label-derived integration | Eight cases passed, including mixed DDI outcomes, renal boundaries, 239/240/241-minute timing, missing product and target VTE lead-in |
| Regional switching inventory | 168 unique directions. Default incomplete fixtures hold. Eleven executable criteria have confirmed-path tests across the suite. |
| Responsive Chromium | 390, 768 and 1440 px passed. Verified India oral co-medication candidate and EU LMWH next-dose chronology and confirmation reset. |
| Proposal and lock | 38 SQL statements and three PL/pgSQL bodies parsed offline. Canonical bytes match Advanced. V2 dry run passed and apply exited 1 at lock. |
| Test workbook | 12 evidence-linked scenarios. Reopened and verified values and pending-review fields. Preview inspected. |

Independent clinical sign-off, installed database parity, proposal execution and production readiness remain pending.
