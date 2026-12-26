# India studied-pair NVAF documentary references and transition safety

Baseline main: fcf2a3872bbfde50bb95cf8dc437af7fc02917d7. Clinical release authorization remains NOT_ESTABLISHED.

## Scope
- Ingredient-only, newly diagnosed adult NVAF with no current anticoagulant, no submitted current regimen or switch/procedure, stable non-dialysis CrCl >50 through 80, age 18–74, weight >60 through 120 kg, explicit negative bleeding history/anaemia and complete safety review. One fully reconciled, verified oral co-medication with recorded dose/frequency only: dabigatran plus atorvastatin or digoxin, or edoxaban plus digoxin. Separate product-source and studied-pair clinician attestations are required and bound to full input. No treatment initiation, switching, medication clearance or actual-product authorization. The scope bounds are conservative software limits, not new label contraindications.
- Dablexa and AFOGATRAN document healthy-volunteer PK observations for atorvastatin/digoxin. Supexa OD and supporting EMA Lixiana describe no additional dose modification solely for digoxin. Supexa reverse digoxin exposure wording varies; no reverse AUC encoded and retain clinically indicated monitoring.
- Reproduce the shared medication screen with the **real submitted list** and require the exact expected documentary/source-review alerts and coverage issues. DDI remains incomplete, including the generic Dablexa medicine-classification issue. Any other alert/coverage issue or clinical hold suppresses the reference. No inferred combined regimen, no change to actual main-candidate or transition authorization, no persistence of the reference attestation.
- Add source-specific ticagrelor/dabigatran exposure and platelet-related bleeding finding, not a dose decision.
- Dablexa/Bayer supplementary transition review now requires explicit bleeding lesion/history/anaemia and measured BP, raw creatinine/unit and hepatic findings. Active VTE requires explicit cancer assessment; PE requires explicit stability/reperfusion findings and measured pulse and oxygen saturation. Actual clinical findings are preserved. The same pure function runs in live review and server replay; stale saved matches must be recomputed. No timing or dose generated.

## Evidence
- Abbott Dablexa v4.0, §§4.2–4.5, 5.3: https://www.abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf
- Torrent AFOGATRAN, §§4.2–4.5, 5.3: https://www.torrentpharma.com/docs/Dabigatran_PI_2dda4d0a18.pdf
- Zuventus Supexa OD, §§4.2–4.5: https://www.zuventus.com/products/supexa-od-15-tablets
- EMA Lixiana §4.5 (supporting, not Indian authorization): https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf
- Existing supplied Bayer India clinical/interaction PI evidence preserved without expanding PE authorization. Conservative PE safety gates already used by the reference engine carried into the supplementary transition comparison.

## Verification
Synthetic only. 81 additional conditional comparisons and 648 safety perturbations, including medication identity, pending entries, contraindications, renal and switch intent. Baseline 900 comparison/7200 safety audit retained. Shared switching replay checked against stale saved supplementary matches. No claims of independent clinical accuracy, prescribing suitability, universal eligibility or production patient access.
