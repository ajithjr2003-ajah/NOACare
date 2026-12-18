# NOACare Comprehensive Clinical Rule Closure

12 December 2026. Baseline: NOACare_Integrated_Clinical_Engine_Milestone.zip.

| Direction-level switching disposition | Before | After |
| --- | ---: | ---: |
| USA executable timing or INR criterion | 4 | 26 |
| EU executable timing or INR criterion | 6 | 20 |
| India executable timing or INR criterion | 1 | 3 |
| Total executable label criteria | 11 | 49 |
| Conditional reference | 22 | 7 |
| Unsupported for execution | 80 | 59 |
| Unresolved product-specific evidence | 55 | 53 |
| Total directions | 168 | 168 |

The 38 additional directions include 35 submitted-plan timing checks and three EU warfarin-to-NOAC directions with INR checks. The EU Xarelto direction has separate NVAF and VTE limits. All 168 directions default to review with missing verification. The matrix counts direction-level criteria. A plan matching one criterion still requires review of source cessation, target indication and phase, renal and hepatic status, dose and frequency, DDI, lead-in, overlap and monitoring. Transitions to targets without an implemented dosing engine remain held. Failed or incomplete integrated assessments suppress the target dose candidate. No direction emits an autonomous treatment order.

## Executable dose and DDI changes

- U.S. Eliquis NVAF. A single verified oral ketoconazole, itraconazole or ritonavir exposure can produce a 50% candidate reduction from the confirmed, otherwise eligible unadjusted 5 mg twice-daily regimen. Incomplete reconciliation, unsupported routes, competing medicines and conflicting clinical findings still hold. Existing 2.5 mg twice-daily avoidance remains in the DDI screen. The 10 mg branch remains review-only.
- EU Xarelto and India Abbott Rivaxa. An explicit prescriber selection can produce the 20 mg once-daily with food option for high recurrence risk after at least six completed months. The implemented scope requires CrCl ≥50 mL/min and resolution of other safety findings. Duration remains individualized. The U.S. product retains its own extended-prevention criteria.

## Test record

| Run | Result |
| --- | --- |
| Frontend unit, integration and regression | 342 passed, 0 failed, 0 skipped |
| Backend | 113 passed, 0 failed, 0 skipped |
| Focused switching | 35 new timing directions, plus four indication-specific INR boundary sets and off-boundary and product mismatch tests |
| Focused dosing and DDI | U.S. adjustment and EU/India extended candidate and suppression assertions passed |
| Responsive Chromium | 390, 768 and 1440 px synthetic assessments |
| Lint and production build | Passed |
| Database preflight | Four canonical hashes and locked installer verified against baseline ZIP. Dry run passed without connection. Offline proposal parser checked 38 SQL statements and three PL/pgSQL bodies. |

The workbook has 39 synthetic scenario rows, including 27 new rows with primary-label expected outputs and observed software results. All independent clinical sign-offs are pending. The browser run used Chromium viewports and synthetic fixtures. PostgreSQL-backed authentication, assessment persistence, migrations and live catalog verification require the guarded approval process. No production deployment or database changes were made.
