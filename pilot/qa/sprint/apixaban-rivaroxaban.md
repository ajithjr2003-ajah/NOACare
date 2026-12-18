# Apixaban and rivaroxaban clinical sprint

Reviewed the 13 original dosing IDs and retained their exact previously verified dispositions in [apixaban-rivaroxaban-by-id.csv](apixaban-rivaroxaban-by-id.csv). Two original rivaroxaban rows already had scoped software acceptance. This sprint adds a documented subpath under EU apixaban hepatic assessment. It does not claim new whole-row closure.

## Implemented and verified

- The EMA and Pfizer India Eliquis labels identify clinical trial exclusions at ALT or AST above 2 times the laboratory upper limit of normal (ULN) or total bilirubin at or above 1.5 times ULN. They advise caution and liver testing before initiation. The executable Eliquis path now uses exact paired results and local ULNs in matching units, holds the dose candidate at the applicable threshold, and requires all three pairs when recorded as starting or switching treatment. Entered incomplete or invalid pairs trigger clinician review. The review disposition is a software guard and does not declare a contraindication or select a fallback regimen. [EMA SmPC §4.2, pp. 5 and 39; §4.4, pp. 10 and 44](https://www.ema.europa.eu/en/documents/product-information/eliquis-epar-product-information_en.pdf#page=5) · [Pfizer India PI April 2025 §4.2 p. 4 and §4.4](https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=4)
- The FDA hepatic impairment disposition remains tied to the U.S. label and the configured Child–Pugh and coagulopathy checks. This change does not import the EMA/Pfizer laboratory thresholds or imply the U.S. candidate is safe when independent lab concerns are present. [FDA Eliquis June 2026 §8.7](https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220073s001lbl.pdf#page=24)
- The Rivaxa and EMA 10 mg extended-prevention language, studied eligible high-risk branch, and FDA Xarelto renal limits were reviewed per original row. High-risk severe-renal and bleeding-risk-driven reduced extended alternatives retain separate review pending validated implementation. [EMA Xarelto §4.2](https://www.ema.europa.eu/en/documents/product-information/xarelto-epar-product-information_en.pdf#page=30) · [Abbott Rivaxa §4.2](https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf#page=2) · [FDA Xarelto §§2.1 and 8.6](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10db92f9-2300-4a80-836b-673e1ae91610)

## Tests

Focused integration `src/components/eliquisHepaticPanel.integration.test.mjs` passed five cases, including exact transaminase equality, bilirubin equality with a decimal ULN, absent/malformed ULNs, and persistent coagulopathy blocking. Existing continuing treatment with no reported new panel retains its previous documented review scope. This change adds no automatic treatment action.

Combined snapshot passed 620 of 620 frontend tests, lint, and the production build.
