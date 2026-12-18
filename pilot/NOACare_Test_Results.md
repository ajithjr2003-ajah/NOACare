# NOACare renal precision and evidence-link milestone

Verification date: 11 December 2026. Environment: Linux, Node.js 24.24.0, npm 11.21.3. Tests used synthetic cases. Raw logs are under `pilot/qa`.

| Check | Observed outcome |
| --- | --- |
| Uploaded frontend baseline | 285 Node runner entries passed |
| Updated frontend unit and regression suite | 288 entries passed, zero failures or skips |
| Focused Cockcroft–Gault tests | Formula, input validation and precision at 15, 30, 50 and 95 mL/min passed |
| Calculator to existing dose engine | Four U.S. edoxaban NVAF boundary assertions nominally at 49.99, 50.01, 94.99 and 95.01 mL/min passed within the frontend suite |
| Existing clinical suites | Passed the included dose, frequency, DDI, switching and missing-data assertions. Coverage is limited to the scenarios represented in those suites. |
| Backend suite | 113 entries passed, zero failures or skips, including isolated and mocked HTTP integration and security tests |
| Production dependency audit | Both applications reported zero known advisories in npm audit with development dependencies omitted |
| Frontend lint and production build | Both exit code 0 |
| Chromium component verification | Patient and lab components passed at 320, 390, 768, 1024 and 1440 pixels. Verified no full-page horizontal overflow, no JavaScript exception, unknown liver default, explicit sex selection and submission of unrounded clearance. |

The frontend runner counts test files and explicitly declared tests. Several files have multiple assertions. Browser coverage uses locally mounted real components and synthetic inputs. Windows PowerShell, native iOS Safari, Android devices, additional browsers, fresh PostgreSQL installation, real database round-trips and the full authenticated browser workflow remain unverified. No deployment or production database operation was performed.

## Changes verified

- Both assessment steps call the same adult Cockcroft–Gault calculator. The UI rounds the display while the engine receives the original value. Missing or unrecognized inputs yield an unavailable estimate. New patient details start with liver status unknown.
- U.S. Eliquis and Pradaxa switching citations now point to their applicable product labels. The switching panel renders the evidence links provided by the engine. No additional transition regimen is enabled.
- The four reference archives were extracted and indexed. One scanned document was OCR processed and awaits visual verification. The focused traceability matrix records the rules checked in this milestone and accompanies the baseline evidence registry.

## Release disposition

This is a software verification milestone using the existing NOACare codebase. The archive contains the baseline application and the changes above. Independent clinical adjudication and a clean database-backed installation remain prerequisites for hospital pilot execution. The included pilot protocol is a draft for hospital approval.
