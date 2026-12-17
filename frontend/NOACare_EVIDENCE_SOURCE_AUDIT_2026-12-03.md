# NOACare clinical source audit — 03 December 2026

## Scope and disposition

This package is a frontend clinical-rule review candidate built from the supplied NOACare frontend archive and the newly supplied source documents. It is **not** a clinically validated release and is **not** the complete full-stack project: the uploaded source archive did not contain the Express backend, database migrations outside the frontend folder, or deployment configuration.

The supplied PDFs and workbooks are retained in `reference-sources/` for traceability. They were text-extracted for targeted review of the clinical sections; this audit does not claim a page-by-page independent regulatory verification of every statement in every source.

## India source findings

### Apixaban — India
- Source: `eliquis latest india.PDF` (30 pages), Pfizer Limited India-licensed Eliquis PI; document footer shows `LPDELI042025`, PfLEET numbers `2025-0096025`, `2025-0096934`.
- Sections 4.1–4.2 list adult VTE prophylaxis after elective hip/knee replacement, NVAF stroke/systemic embolism prevention, and DVT/PE treatment and recurrent VTE prevention.
- Section 4.2: NVAF 5 mg twice daily; 2.5 mg twice daily only when at least two of age >=80 years, weight <=60 kg, serum creatinine >=1.5 mg/dL are present. Acute DVT/PE: 10 mg twice daily for 7 days then 5 mg twice daily. Recurrent VTE prevention: 2.5 mg twice daily after completion of 6 months treatment. Orthopaedic prophylaxis: 2.5 mg twice daily, first dose 12–24 h after surgery; hip 32–38 days, knee 10–14 days.
- Section 4.4/4.5 includes hepatic and interaction precautions; exact patient-specific rules still require mapping to the selected product profile and review of the complete source.
- **Code gap:** current Apixaban evaluator still requires explicit `DR_REDDY_PI` or `APIGY_PI`; the newly supplied Pfizer India PI has not yet been added as a selectable executable profile. Do not imply this Pfizer source is already active in the app.

### Dabigatran — India
- Source: `pradaxa latest india.pdf` (37 pages), Pradaxa 75/110/150 mg hard-capsule product information. The supplied copy does not clearly identify a printed revision date/version.
- Section 4.1 is strength-specific: 75 mg is listed for adult orthopaedic VTE prophylaxis; 110 mg includes orthopaedic prophylaxis, NVAF and adult DVT/PE treatment/recurrence prevention; 150 mg includes NVAF and adult DVT/PE treatment/recurrence prevention.
- Section 4.2: adult NVAF standard 150 mg twice daily; 110 mg twice daily recommended for age >=80 or concomitant verapamil; consider 110 mg twice daily after individual thromboembolic/bleeding-risk assessment for age 75–80, moderate renal impairment, gastritis/esophagitis/GERD or other increased bleeding risk. Adult DVT/PE: 150 mg twice daily after at least 5 days of parenteral anticoagulation; the source describes 110 mg twice daily in selected groups as PK/PD-based and not studied in this clinical setting.
- CrCl <30 mL/min is excluded/not recommended; Cockcroft–Gault is specified. For orthopaedic prophylaxis, the supplied PI describes different dosing with moderate renal impairment.
- Section 4.3 includes active bleeding, severe renal impairment, hepatic disease/liver disease expected to affect survival, selected strong P-gp inhibitors and prosthetic heart valves among contraindication language. Section 4.5 describes P-gp interactions and haemostasis-related interactions.
- Switching section distinguishes orthopaedic prophylaxis from NVAF/VTE when changing to parenteral anticoagulant: 24 h vs 12 h after last dabigatran dose; parenteral-to-dabigatran is 0–2 h before next alternate-therapy dose or at continuous infusion discontinuation. VKA-to-dabigatran when INR <2.0. Dabigatran-to-VKA timing is CrCl-dependent.
- **Code update in this package:** India source metadata now points to the supplied Pradaxa India PI, not the older AFOGATRAN source label. Patient-specific India pathway remains manual verification pending current marketed presentation/authorisation confirmation.

### Rivaroxaban — India
- `xarelto latest india.pdf` is **not an Indian PI**: its extracted title page says “Initial U.S. Approval: 2011” and contains FDA prescribing-information wording. It must not be used as evidence of Indian approval or India-specific prescribing.
- The existing code retains a separate India reference profile based on a previously supplied Rivaxa India PI (Version 5.0, 30-May-2024). That source is not the newly uploaded Xarelto PDF; confirm exact current Indian marketed product and PI before enabling clinical use.
- India rule metadata and all India dosing should remain product-specific. Do not silently substitute US Xarelto label rules.

### Edoxaban — India
- No Indian-approved edoxaban PI was supplied in this upload set. The India engine remains manual-review only. Do not apply US Savaysa or EU Lixiana dosing as Indian-approved instructions.

## USA source findings

- `eliquis latest fda(3).pdf`: FDA US Eliquis label; US-specific adult and paediatric sections must remain distinct from India/EU.
- `xarelto latest us(3).pdf`: FDA Xarelto label. The file named `xarelto latest india.pdf` appears to be an older FDA label copy and should not be confused with this US source.
- `pradaxa latest us(3).pdf` and `india pradaxa.pdf`: FDA Pradaxa label copies. The US dabigatran 75 mg twice-daily NVAF renal pathway is US-specific and must not be imported into India/EU.
- `savayasa latest us(3).pdf`: FDA Savaysa label. In NVAF, do not use when CrCl >95 mL/min; 60 mg once daily at CrCl >50 to <=95; 30 mg once daily at CrCl 15–50. VTE has its own reduction factors and initial parenteral treatment requirement.

## Europe source findings

- `eliquis latest eu(3).pdf`: EMA Eliquis SmPC; preserve EU CrCl-specific NVAF rule and EU label-specific contraindications/interaction/switching text.
- `xarelto latest eu(5).pdf`: multi-strength Xarelto product-information document. The 2.5 mg vascular pathway must remain distinct from 10 mg prophylaxis/extended prevention and 15/20 mg NVAF/VTE pathways.
- `pradaxa latest eu(3).pdf`: multi-annex document with separate 75 mg, 110 mg and 150 mg SmPCs. The 75 mg annex is not interchangeable with adult NVAF/VTE 110/150 mg annexes; exact strength/product annex must be identified.
- `lixiana latest eu(3).pdf`: Lixiana SmPC. EU 30 mg dose-reduction factors include CrCl 15–50 mL/min, body weight <=60 kg, or the listed P-gp inhibitors; this must not be conflated with US Savaysa criteria.
- `2024 ESC AF guideline`: supplementary AF clinical guidance, not a replacement for the relevant EU SmPC. Copyright/licensing must be considered before embedding substantial guideline content in a commercial product.

## Spreadsheet audit notes

The supplied US and EU Excel workbooks are structured working databases, not primary regulatory sources. Their dose, DDI and switching rows must be checked against the original PI/SmPC. The EU workbook itself flags: multi-annex Pradaxa, multi-strength Xarelto, incomplete DDI dictionary, unspecified direct DOAC-to-DOAC switches, and US/EU edoxaban high-CrCl differences. Preserve these as release gates rather than treating workbook entries as independently verified facts.

## Software QA performed for this package

- Node test files discovered under `src/`: 20.
- Passed: 19.
- Not runnable in this isolated archive: `src/components/test-noacClinicalRuleAdapter.mjs` because it imports `vite`, which is not installed in the package environment. This is a dependency/environment limitation, not a passing test.
- Syntax checks: 30/30 JavaScript and MJS files passed `node --check`.
- A Vite production build was **not** run; dependencies were not installed.
- No independent clinical validation, regulator database verification, or prescriber/pharmacist sign-off was performed.

## Critical remaining release gates

1. Add the Pfizer India apixaban PI as an explicit, source-attributed executable profile; do not assume existing DR_REDDY/APIGY profile represents Pfizer.
2. Verify exact current Indian marketing authorisation and presentation for the supplied Pradaxa PI; map the strength-specific indications and switching conditions in code.
3. Obtain a genuine current India rivaroxaban PI for the exact marketed product; the file named `xarelto latest india.pdf` is an FDA label.
4. Obtain an Indian edoxaban PI or keep India edoxaban blocked/manual-review only.
5. Verify each region's complete label-based DDI and switching rules; all unlisted/unspecified transitions remain manual review.
6. Review the entire evidence registry, exact document revisions, page references and all rule-to-code mappings with qualified clinical reviewers.
7. Run `npm install`, `npm run build`, and the complete project test suite in the user's actual project environment.
8. Conduct formal retrospective/prospective clinical validation and applicable ethics/governance review before patient-care use.

**No “error-free”, “perfect”, or “clinically validated” claim is made. Software tests establish only the tested software assertions.**
