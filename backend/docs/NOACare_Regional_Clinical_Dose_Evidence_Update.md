# NOACare — Regional Clinical Dose Evidence Update
**Build date:** 03-Dec-2026  
**Package type:** Source + evidence + verification update  
**Status:** Review candidate; NOT approved for clinical deployment.

## What is included
- The latest working NOACare source from the user's previously tested clinical safety update.
- The newly uploaded India, USA and EU product-information PDFs and master workbooks.
- Clearly renamed copies of two files that were labelled as India but are actually US FDA labels.
- An updated Rivaroxaban India source-provenance record and regression test.
- Regional source register and clinical-rule coverage audit workbook.

## Important source verification findings

### India
- **Apixaban:** The uploaded Pfizer Limited India Eliquis PI is a genuine India-specific professional information document, revision April 2025. It supports the adult NVAF, acute DVT/PE, extended recurrence prevention and orthopaedic prophylaxis sections shown in the PI. The current code still needs dedicated USA/EU profiles before those regions can be represented as implemented.
- **Rivaroxaban:** The uploaded `xarelto latest india` PDF is NOT an Indian PI. It is an older US FDA label, Reference ID 4299056. A separate Indian **RIVAXA Version 5.0, dated 30-May-2024** PI was located at the URL recorded in the workbook. It is hosted by Abbott SmartPack and supports adult NVAF, DVT/PE and elective hip/knee VTE prophylaxis. The hosting location is not a regulator-issued approval record; verify exact marketed brand, marketing authorisation and current manufacturer-approved PI before patient-specific use. The code keeps a manual-review flag.
- **Dabigatran:** The 37-page India Pradaxa PI is revision 03-Jan-2020. It is an India-specific PI but is not the latest 2026 document; confirm current Indian marketing authorisation and presentation. The other file named `india pradaxa` is actually a US FDA label.
- **Edoxaban:** No current India-specific approved PI was verified in the supplied documents or official search. CDSCO SEC recommendations in 2024 describe a recommendation for marketing permission subject to Phase IV requirements; this is not a product PI and must not be converted into dose rules. Keep India manual review only.

### USA
- FDA Eliquis PI supplied: revised 06/2026, Reference ID 5822317.
- FDA Pradaxa adult capsule PI supplied: revised 06/2025, Reference ID 5647188.
- FDA Savaysa PI supplied: DailyMed record updated 10-Jul-2025.
- The uploaded Xarelto US PI carries Reference ID 5610455 (06/2025 in the master source register); the branded DailyMed Xarelto label has a newer September 2026 update and should be checked before release.
- Do not copy US-specific restrictions into EU or India. Examples include dabigatran US 75 mg BID NVAF renal branch and edoxaban US NVAF CrCl >95 mL/min restriction.

### EU
The official EMA EPAR product information pages were checked:
- Eliquis: updated 10-Apr-2026.
- Xarelto: updated 22-Sep-2026.
- Pradaxa: updated 28-Oct-2026.
- Lixiana: updated 27-Aug-2025.
Use the latest EMA PDF and exact strength-specific annex as the primary EU source. The uploaded Pradaxa and Xarelto PDFs contain multiple presentations; do not assume the first annex is the relevant adult NVAF/VTE product.

## Current code coverage / release blockers
- **Apixaban:** Current engine uses explicit product profiles, but the supported profiles in the module are India-specific (Dr. Reddy's, APIGY, Pfizer India). Dedicated FDA USA and EMA EU profiles are not yet implemented. Do not claim USA/EU apixaban rules are live.
- **Rivaroxaban:** Region-specific reference data exists. The evaluator is a label-alignment/safety screening module, not a patient-specific dose generator. India RIVAXA source provenance is updated, but exact marketed product authorisation remains pending.
- **Dabigatran:** India source identified but dated 2020 and current status pending. EU adult pathway remains manual until the exact current 150 mg adult capsule annex is verified. US rules remain separate.
- **Edoxaban:** USA and EU reference pathways exist; India remains manual review. The US CrCl >95 NVAF restriction must not be imported into EU.
- **LVT:** No supplied regulator PI establishes a routine DOAC LVT dosing pathway. Keep specialist/manual review only.
- **DDI:** Current checker is a curated screening list, not an exhaustive interaction database. No alert is not proof of no interaction.
- **Switching:** Only exact label-supported combinations may be automated. Unspecified DOAC-to-DOAC paths remain manual review.
- **Validation:** Software tests and build success do not establish clinical validity. Require independent pharmacist/physician review, source-by-source rule adjudication, retrospective validation, prospective governance and version control.

## Rivaroxaban India code change
Updated `src/clinicalRules/rivaroxabanRules.js` to record the located RIVAXA India PI (Version 5.0, 30-May-2024) and replace the obsolete “source file missing” flag with `INDIA_RIVAROXABAN_BRAND_PI_FOUND_REGULATORY_CONFIRMATION_PENDING`. The code deliberately retains manual review pending product authorisation and current PI confirmation. No dose thresholds or dose-generation logic were changed.

Updated regression test:
`src/components/test-rivaroxabanIndiaSourceGuard.mjs`

## Official / primary source links
- EMA Eliquis: https://www.ema.europa.eu/en/medicines/human/EPAR/eliquis
- EMA Xarelto: https://www.ema.europa.eu/en/medicines/human/EPAR/xarelto
- EMA Pradaxa: https://www.ema.europa.eu/en/medicines/human/EPAR/pradaxa
- EMA Lixiana: https://www.ema.europa.eu/en/medicines/human/EPAR/lixiana
- FDA Eliquis PI (2026): https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/202155s042lbl.pdf
- FDA Pradaxa PI (2025): https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/022512Orig1s049lbl.pdf
- DailyMed Savaysa (updated 10-Jul-2025): https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66
- DailyMed Xarelto branded label (updated 10-Sep-2026): https://dailymed-beta.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10db92f9-2300-4a80-836b-673e1ae91610
- RIVAXA India PI v5 (30-May-2024): https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf
- CDSCO Edoxaban SEC recommendation (05-Jun-2024): https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadCommitteeFiles/Recommendations%20Cardiovascular%20dated%2005.06.2024.pdf

## Safe deployment warning
This archive is not a production deployment. Do not deploy to a live patient-care environment or use it to make treatment decisions without independent clinical validation, regulatory review, privacy/security review and institutional governance.
