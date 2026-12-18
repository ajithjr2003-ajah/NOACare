NOACare Dabigatran India Source-Provenance Correction
Generated: 03-Dec-2026

Contents (extract into the NOACare frontend folder, preserving paths):
- src/clinicalRules/dabigatranRules.js
- src/clinicalRules/test-dabigatran.mjs
- src/components/test-dabigatranRules.mjs
- src/clinicalRules/test-dabigatran-india-source-provenance.mjs

Reason:
The prior India source metadata incorrectly named Torrent AFOGATRAN and a 42-page document. The evidence bundle and the uploaded India source PDF identify PRADAXA Product Information, product owner Boehringer Ingelheim International GmbH, revision 03-Jan-2020, 37 pages. The correction updates source attribution and increments the rule version to 1.0.4-review.

Scope:
This patch changes source metadata and test expectations only. It does NOT change dose logic, DDI logic, switching logic, UI fields, APIs, database contracts, or patient assessment behaviour. It does not establish current marketing authorisation or clinical validity.

Apply from E:\NOACare\frontend:
Expand-Archive -LiteralPath .\NOACare_Dabigatran_India_Source_Provenance_Fix.zip -DestinationPath . -Force

Then run:
node .\src\clinicalRules\test-dabigatran-india-source-provenance.mjs
node .\src\clinicalRules\test-dabigatran.mjs
node .\src\components\test-dabigatranRules.mjs

Keep a backup of the existing dabigatranRules.js before applying.
