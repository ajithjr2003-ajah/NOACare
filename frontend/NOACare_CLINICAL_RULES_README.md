# NOACare — Clinical Rules Evidence-Integration Candidate
**Build date:** 03-Dec-2026  
**Scope:** frontend clinical rules + uploaded regulatory reference set

This is a review candidate, not a production release. It is not claimed to be error-free or clinically validated.

## Included
- Existing NOACare frontend code from the previously generated review candidate.
- Four drug rule modules: apixaban, rivaroxaban, dabigatran and edoxaban.
- Shared clinical rule adapter, DDI engine, anticoagulant switching engine, renal/liver assessment utilities and tests.
- Newly uploaded regulatory PDFs and US/EU structured workbooks under `reference-sources/`.
- `NOACare_EVIDENCE_SOURCE_AUDIT_2026-12-03.md` with source-specific findings and unresolved release gates.
- `NOACare_QA_TEST_REPORT.txt` with exact test/syntax results.

## Not included
The source archive supplied for this task contains the frontend, not the complete Express backend/database/deployment project. This ZIP must not be described as the complete full-stack NOACare application.

## Critical regional safeguards
- India apixaban: newly supplied Pfizer India PI has been audited but is not yet wired as a selectable executable profile; existing evaluator still requires the currently configured explicit profile.
- India dabigatran: source metadata has been updated to the supplied India Pradaxa PI. India remains manual-verification gated.
- India rivaroxaban: uploaded file named `xarelto latest india.pdf` is an FDA label, not an India PI. Existing India profile references a previously supplied Rivaxa India PI and needs exact product/current-label confirmation.
- India edoxaban: no Indian PI supplied; manual-review only.
- USA and EU remain separate regulatory profiles. Do not transfer US-specific criteria into India/EU or EU rules into USA.
- Dabigatran strength-specific annexes and rivaroxaban strength-specific EU indications must remain separate.

## Verification
19 of 20 discovered Node test files passed. One test could not run because Vite is not installed in this isolated archive. 30/30 JS/MJS syntax checks passed. Vite production build was not run. See the audit and QA report.

## Installation / local checks
From the frontend project folder in PowerShell:
```powershell
npm install
npm run build
```
Run the Node tests listed in `NOACare_QA_TEST_REPORT.txt` after dependencies are installed. Review any environment-specific failures before integration.

All clinical decisions require qualified clinician verification. This software is a decision-support prototype, not an autonomous prescribing system.
