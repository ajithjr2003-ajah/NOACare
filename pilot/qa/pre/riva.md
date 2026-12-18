# Rivaroxaban. EU and India severe-renal postoperative prophylaxis

Implemented an initial 10 mg once-daily provisional candidate after elective hip or knee replacement under the EMA Xarelto 10 mg and exact Abbott Rivaxa 10 mg label pathways. The first-dose window is 6 to 10 hours after surgery with haemostasis established. The referenced course is five weeks after hip surgery or two weeks after knee surgery.

- [EMA Xarelto SmPC, 10 mg adult §4.2 pp. 29 and 31; §4.4](https://www.ema.europa.eu/en/documents/product-information/xarelto-epar-product-information_en.pdf#page=29). The product information limits the severe renal population evidence and advises caution in the 15 to 29 mL/min band. It advises against use below 15 mL/min.
- [Abbott Rivaxa PI v5.0, 30 May 2024, §§4.2/4.4 pp. 1, 3–5](https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf). The exact product insert identifies both elective procedures, the postoperative initiation window, and caution in severe impairment without supporting extrapolation below 15 mL/min.

## Exact executable scope

Rule identifiers RIVAROXABAN_EU_ORTHO_HIP_SEVERE_RENAL, RIVAROXABAN_EU_ORTHO_KNEE_SEVERE_RENAL, RIVAROXABAN_INDIA_ORTHO_HIP_SEVERE_RENAL and RIVAROXABAN_INDIA_ORTHO_KNEE_SEVERE_RENAL. Each requires stable non-dialysis Cockcroft–Gault CrCl 15 to below 30 mL/min, the exact applicable marketed product, a dedicated documented renal and bleeding surveillance attestation, the applicable timing/first-dose/haemostasis/neuraxial safety information, and all existing review gates. Changes to the indication, patient, regional label/India confirmation, medications or laboratory results invalidate the UI attestation. Independent clinical validation remains pending.

The existing USA conditions do not inherit the EMA/Rivaxa flag. Timing outside the verified first-dose window, ongoing postoperative maintenance review, alternate local manufacturers, CrCl below 15, dialysis, unstable or unknown renal context, unverified haemostasis, overlapping anticoagulation and unresolved interactions remain held. This adds scoped adult pathway coverage and does not close any original row concerning VTE continuation, extended recurrence-risk selection, or switching.

## Tests

The originalRivaDoseRows.integration.test.mjs suite passed 18 of 18. The EU and India hip/knee cases cover CrCl 14.99, 15, 29.99 and 30 mL/min, the 6 and 10 hour boundaries, haemostasis/neuraxial/first-dose holds, missing prescriber and India pack attestations, unstable kidney function, dialysis, DDI and incorrect regional reuse.
