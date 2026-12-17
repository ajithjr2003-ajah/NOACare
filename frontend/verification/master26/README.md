# Master 26: fixed synthetic engine observations and Indian edoxaban documentary evidence

**Research-only software verification; no clinical release.** The fixed 60 cases are 5 NVAF fixtures for each of 12 drug/region combinations. They are fictional, intentionally limited and not a representative clinical sample. They exercise the existing unified dose engine and display guard, not the full browser/API/database workflow or switching. A base case is not necessarily eligible for a candidate; do not infer clinical correctness from an output. The software checks only the explicit safety contracts, not the correctness of any therapeutic regimen.

## Independent review procedure

1. Give the independent clinician only `fixed-inputs.json` and a copy of `clinician-intake.json`, not the software observations. Have the reviewer independently obtain applicable official label versions and enter exact expected output fields (engineStatus, doseText, frequencyText, ddiStatus, switchStatus=null because switching is out of scope, and holdCodes), sourceRevisionId and expectedReviewReference. Agree on the software status/hold-code mapping in advance without supplying engine results. Do not use real patient data. Keep original reviewer records and timestamps externally; this tool cannot authenticate them.
2. From the frontend directory run `node scripts/synthetic-engine-observations.mjs --compare-fixed <completed-intake.json>` to execute the actual engine and compare. The runner refuses omitted cases, altered input digests, cross-profile substitutions and prefilled observations. Blank expectations remain pending. A match is technical concordance only, and never an authorization. The input digest hashes the exact JSON.stringify output of the supplied fixture, not a signature or proof of independence.
3. For engineering debugging only, `--observe` prints the 60 observed software results. `--inputs` prints the fixed cases and `--template` prints the blank intake. Do not share observed outputs with blinded reviewers before they record expectations. `--check` executes the fixture guard checks. Do not edit the committed fixtures; design any additional cohorts separately. Switching, VTE phases, dose thresholds, clinical completeness, browser persistence and database E2E still require distinct validation.

## Web-verified source supplement (checked 2026-12-12)

- CDSCO, *List of New Drugs approved in the year 2025 till date*, October edition, p.1 row 5. Official approval entry dated 20 February 2025 for edoxaban tablets 15, 30 and 60 mg for eligible adult NVAF and treatment/recurrence prevention of DVT/PE. Row 4 is the bulk drug, separately approved 11 February 2025. Page 1 was inspected visually. https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadApprovalNewDrugs/List%20of%20New%20Drugs%20approved%20in%20the%20year%202025%20oct.pdf
- Zuventus, Supexa OD manufacturer professional information (sections 4.1–4.5). https://www.zuventus.com/products/supexa-od-15-tablets . The current regulator-approved product PI and exact marketed permission are not independently established. Existing documentary label conflicts remain unresolved. The approval list is not a substitute for this evidence. India edoxaban remains reference-only. The earlier supplied-PDF inventory remains unchanged; the external source is a supplemental link, not a claim that a new verified PDF was supplied.
- FDA Clinical Decision Support Software guidance, reissued 29 January 2026: https://www.fda.gov/regulatory-information/search-fda-guidance-documents/clinical-decision-support-software . The guidance supports making the basis and limitations of outputs available for independent review, not a determination that NOACare is exempt from device regulation or authorized in any jurisdiction. The synthetic comparison and evidence display support transparency only.

## Release gates still open

1. Independently authorized disposable PostgreSQL E2E, actual run pending.
2. Independent clinical rule and evidence adjudication, 12 profiles pending.
3. Independent clinician comparator expectations and full scope clinical validation, zero adjudicated cases here.
4. Security/operations/privacy and institutional authorization. No clinical use approval.
