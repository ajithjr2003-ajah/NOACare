# NOACare integrated pilot candidate assessment

December 12, 2026

## Install authorization and live verification

The supplied Hospital Pilot Release Candidate passed its SHA-256 check. The current V2 installer and unadopted synthetic companion remain locked. The installation control owner and independent reviewer still need to adopt the narrowly scoped policy, approve the exact enabled companion and reviewed psql binary, and supply a genuine detached Ed25519 receipt, approval public PEM and independently trusted SPKI fingerprint for the exact fixture. The authorized procedure also specifies the installed catalog and grants comparison and the separate E2E harness record. See [the consolidated authorization procedure](NOACare_Exact_Database_Authorization_Procedure.md).

The owner declaration allowing ChatGPT-assisted development and review was acknowledged. It does not constitute adoption, a fixture-specific signature or installed-catalog acceptance. Source checks and eight targeted guard tests passed. No SQL was applied, no live database-backed workflow ran, and the installer restrictions remain unchanged.

## Clinical scope and traceability

- EU Xarelto and exact Abbott Rivaxa now have scoped severe-renal initial and standard extended adult VTE review branches, with the existing product, phase and surveillance gates. Unstable renal status, dialysis and unresolved recurrence risk retain restrictions.
- Exact EMA Pradaxa adult active and extended VTE with verified single oral verapamil now has a separate provisional prescriber-review pathway with renal, age, exact pack, phase and lower-dose evidence restrictions.
- The EMA Pradaxa outgoing UFH/LMWH adult timing criteria now require verified source renal eligibility. The two directions remain partial. U.S. Xarelto erythromycin now distinguishes the exact renal interval and oral exposure from unknown renal findings. No new automatic dose adjustment is asserted for that interaction.
- The 208-entry ledger retains 18 accepted software scopes, 97 evidence-dependent entries, 46 independently validation-dependent entries and 47 unsupported entries. All 190 open entries retain a tracked disposition. This round did not independently adjudicate all 190 entries or close another original row.
- The independent review index enumerates 64 product/phase dosing scopes, 40 detailed dosing population rows, 76 original DDI scope units, and 168 switching directions (46 scoped complete, 30 partial, 45 evidence unresolved, 47 unsupported). The new trace entries supplement those denominators. The workbook contains 264 software scenarios. These inventories have different denominators and are not a universal clinical coverage measure.

## Software verification

- 578 frontend and 154 backend tests passed, along with lint, the production build and both dependency audits. Dependency scans do not constitute a full security assessment.
- Dashboard counts now use the same owner-scoped active patient rows as the list. Mocked authenticated HTTP tests cover that scope.
- The clinician authorization UI invalidates the displayed decision state after a failed request and requires a new history read. Chromium fixtures at 390 and 1280 CSS pixels passed a simulated committed correction decision with a lost response, then verified recovery on reload. They also covered login, existing patient profile, corrections, both signed export endpoints, and logout and re-login with synthetic API responses.
- Actual patient creation, persistence, authorization, corrections, audit and signed export against an installed PostgreSQL database remain unverified. Independent clinical and hospital acceptance remain pending.

Use the existing installation and rollback instructions. This release is for technical and clinical review and carries no production or commercial approval.
