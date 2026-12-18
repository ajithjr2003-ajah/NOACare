# Phase A dosing-engine status

The verified implementation cohort comprised five rivaroxaban rules. All five were implemented and software-tested. The denominator is limited to the targeted rules listed in the verified-target inventory, which was written before coding. It does not represent every adequately supported rule for all products and indications.

| Region and product | Verified new rules | Implemented | Tested |
| --- | ---: | ---: | ---: |
| USA Xarelto | 3 | 3 | 3 |
| Europe Xarelto | 1 | 1 | 1 |
| India Abbott Rivaxa | 1 | 1 | 1 |

The U.S. adult VTE rules cover initial treatment, continuation and extended prevention at CrCl 15 to below 30 mL/min after explicit label verification and documented close surveillance for blood loss. Below 15, a conflicting phase, missing attestation, and unresolved safety findings suppress the candidate. EU Xarelto and Indian Rivaxa now allow a prescriber-confirmed standard continuation selection at CrCl 30 to below 50 mL/min when bleeding risk does not outweigh recurrence risk. Selecting both continuation doses suppresses the result. The existing PK-based reduction remains available within its verified scope. Input changes invalidate the UI attestation.

The package includes a 12-combination coverage matrix, a provisional atomic registry combining baseline entries and newly verified rules, full evidence traceability, and the original 208-row backlog. Three original rows were partially advanced in this run and none was fully closed. The other nine combinations have no newly verified implementation cohort in this run. Full rule inventory denominators and original-scope mappings are incomplete.

## Remaining dosing work

- Complete the product-by-indication and population evidence inventory for the remaining use cases. This includes specialist hepatic and renal populations, procedure regimens beyond verified scopes, additional approved indications, and age/formulation-specific populations.
- Reconcile the remaining severe renal and indication-specific options, including the lower renal bands in Europe and India and the U.S. renal scopes outside the three VTE branches verified here.
- Finish independently derived case mapping for existing apixaban, dabigatran, edoxaban and rivaroxaban rules, including interaction-dependent candidates and combinations of reduction criteria.
- Keep separate product evidence and authorization checks for India. The ledger records current pack and approved insert verification dependencies for Pfizer Eliquis, Abbott Rivaxa, India Pradaxa, Dablexa, AFOGATRAN and Supexa OD. Preserve the Supexa hold pending authoritative reconciliation of contradictory instructions.
- Obtain independent clinical sign-off. Software test results are not clinical authorization.

## Verification

431 frontend tests and 115 backend tests passed. Lint and production build passed. The Chromium medication workflow passed at 390 and 1440 px for each of USA, Europe and India, including confirmation and safety holds. This was synthetic viewport emulation. Native-device testing and full clinical workflows requiring database access remain pending.

The workbook retains the 161 prior scenarios and adds five rows linking independent label expectations to observed results and boundary assertions. Raw logs accompany the package. Canonical database migrations and the installer were byte-checked against the input archive. The apply lock remains active. No database connection, migration, deployment, or production change was performed.
