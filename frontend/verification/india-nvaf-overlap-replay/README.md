# India NVAF reference, anticoagulant overlap and transition replay

Baseline deployed main commit: c01991fabc0d3d9f4d09469fa5c594eaff93584a. Clinical release authorization remains NOT_ESTABLISHED.

## Scope
- In ingredient-only mode, a newly diagnosed adult NVAF case with no current anticoagulant or submitted current regimen, explicitly no procedure or transition, stable non-dialysis CrCl >80 through 95 mL/min, age 18–79, weight >60 kg, and reconciled empty medicine list can display the hypothetical standard Supexa reference after a separate clinician selection. The shared renal/clinical/DDI checks remain binding. New-start and ongoing-maintenance attestations cannot substitute for each other; attestations are local and bound to the full input context, not clinical authorization.
- The higher-clearance boundary is a conservative software scope, not an Indian contraindication. Actual product authorization, inconsistent elderly instructions and all other excluded clinical contexts remain held. No recommendation to initiate, switch, continue or adjust a drug.
- Four targets × four distinct verified oral anticoagulants (including warfarin): 16 explicit routine overlap documentary findings. These are class-based label contraindication findings, not quantitative pair studies. Neither supervised switching exceptions nor duplicate entries constitute clearance. Unconfirmed ingredient or oral route does not produce a documentary pair inference.
- Shared switching replay now forwards the unfinished medication-entry state into the same live review gate. Existing source, chronology, safety, dose and DDI checks remain required.
- Guide directs higher-clearance NVAF to clinician/product review; never asks users to alter a valid measured clearance.

## Evidence checked
- Zuventus Supexa OD public PI §§4.2–4.4 and patient leaflet §2: https://www.zuventus.com/products/supexa-od-15-tablets and https://www.zuventus.com/sites/default/files/2025-05/Supexa%20OD%20tablet%20PIL.pdf
- EMA Lixiana §§4.2 and 4.4, supporting high-clearance caution only, not Indian product authorization: https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf
- Eliquis India §4.3, Apixator §§4.3–4.5: https://labeling.pfizer.com/ShowLabeling.aspx?id=14028 and https://www.torrentpharma.com/pi/storage/Upload/PI_Sheet/3113.pdf
- Rivaxa and Rovor §4.3: https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf and https://www.torrentpharma.com/assets/ROVOR_PI_clean_b25aa49979.pdf
- Dablexa and AFOGATRAN §4.3: https://www.abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf and https://www.torrentpharma.com/docs/Dabigatran_PI_2dda4d0a18.pdf

## Verification scope
Synthetic only. Baseline audit 900 comparisons and 7,200 safety variants; targeted higher-clearance new-start audit 27 reference comparisons and 216 safety variants. Test explicit attestation, precise boundaries, contradictory treatment history, pending reconciliations and 16 overlap pairs. Shared server switching replay tested with otherwise complete saved review plus typed/selected/uncommitted medication details. No clinical performance or universally eligible dosing claim, no patient records or production database writes.
