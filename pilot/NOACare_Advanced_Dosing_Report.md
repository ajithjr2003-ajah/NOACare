# NOACare advanced dosing

Phase A remains incomplete. This release implements assessed scopes for the five requested rule IDs plus the EMA ACS aspirin/clopidogrel regimen. The six audited rule IDs are a tranche count, not the governing-label denominator. Three original backlog rows gained a new scope and no original row was fully closed.

- EU and Pfizer India Eliquis cardioversion. Verified history and timing, negative TEE or CT, adherence or supervised initiation, and a documented post-procedure plan gate the candidate. The output distinguishes a one-time loading instruction from the ongoing maintenance dose and holds if evidence is conflicting or missing. The app assesses a documented plan and does not clear a procedure or prescribe a stop date. Imaging-exception and repeat-loading branches remain held.
- EMA Xarelto ACS. Verified biomarker-positive stabilized ACS, at least 24 hours since admission, documented cessation of parenteral anticoagulation, stroke/TIA exclusions and standard safety gates. Separate executable aspirin-only and aspirin-plus-clopidogrel scopes use exact reconciled oral regimens. Ticlopidine and CrCl below 30 remain held in this implementation.
- EMA Pradaxa orthopedic prophylaxis. Accepts one verified oral verapamil, amiodarone or quinidine exposure. The localized moderate renal plus verapamil option requires the prescriber to select 75 mg daily. Age, renal and interaction factors do not stack into multiple reductions.
- EMA Lixiana NVAF. The prescriber records the high-CrCl classification and documented thromboembolic/bleeding risk review. Existing EMA reduction criteria still apply, and the U.S. numeric cutoff does not control this assessment.

The next scoped workflow is RIVAROXABAN_EU_ACS_ASA_TICLOPIDINE in xareltoVascularPlan.js, noacClinicalRuleAdapter.js and ClinicalInfo.jsx after verification of the applicable standard ticlopidine regimen. The separate U.S. advanced renal/dialysis assessment is recorded under APIXABAN_USA_VTE_DIALYSIS_OR_CRCL_LT15 and needs a validated review workflow. The detailed registry identifies remaining product evidence dependencies without releasing the India Pradaxa, Dablexa, AFOGATRAN or Supexa OD holds.

The 12-combination matrix and rule registry are updated. The full prescribing inventory, evidence-to-code reconciliation and denominator remain open. Some prior records describe broader scopes than their tested implementation.

450 frontend and 115 backend tests passed. Lint and the production build passed. Six synthetic Chromium workflows passed using the existing form and dose review, including both ACS options. The validation workbook contains 195 scenarios. Neither the software suite nor the browser run constitutes independent clinical approval.

Canonical database migrations and installer matched the input archive byte for byte. No database connection, migration, deployment or switching change was performed.
