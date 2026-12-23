/**
 * India dabigatran evidence migration review, pinned to Abbott Dablexa v4.0.
 * Documentary comparison only; cannot select or modify prescribing outputs.
 * Consumes an existing assessment only as comparison evidence; never issues a dose.
 */
export const ABBOTT_DABIGATRAN_REVIEW_SOURCE = Object.freeze({
  id: 'EV_IN_ABBOTT_DABLEXA_V4_2024',
  title: 'Abbott Dablexa India prescribing information',
  version: '4.0',
  revision: '2024-02-20',
  url: 'https://www.abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf',
  region: 'INDIA',
  strengthsMg: Object.freeze([75, 110, 150]),
  lifecycle: 'CLINICAL_REVIEW_PENDING',
  selectedPrimaryForEvidenceReview: true,
  runtimeApproved: false,
});

export const ABBOTT_DABIGATRAN_CONFLICTS = Object.freeze([
  Object.freeze({ id: 'IN_DABLEXA_RENAL_CONFLICT', sections: '4.2, 4.3',
    detail: 'Renal dose table conflicts with severe renal impairment contraindication.' }),
  Object.freeze({ id: 'IN_DABLEXA_PGP_CONFLICT', sections: '4.2, 4.3, 4.4, 4.5',
    detail: 'Dose reduction wording conflicts with contraindication for systemic ketoconazole and dronedarone.' }),
  Object.freeze({ id: 'IN_DABLEXA_VTE_PHASE_REVIEW', sections: '4.2',
    detail: 'Combined DVT/PE table and separate treatment/recurrence prose require phase-specific adjudication.' }),
  Object.freeze({ id: 'IN_DABLEXA_SWITCH_BOUNDARY', sections: '4.2, 4.3',
    detail: 'Warfarin switching bands overlap at CrCl 30 and 50; renal contraindication remains applicable.' }),
]);

const validNum = (value) => typeof value === 'number' && Number.isFinite(value);

// An audit result is NOT an eligibility decision or a clinical engine card.
// Explicit reconciliation is required; no medication names are inferred.
export function reviewIndiaAbbottDabigatranEvidence({
  existingCard, indication, age, crcl, dialysis, medicationReconciliationStatus,
  medications, activeBleeding, productApplicabilityVerified, priorVteTreatmentCompleted,
  initialParenteralDays,
} = {}) {
  const reasons = [];
  if (existingCard?.drug !== 'Dabigatran' || existingCard?.clinicalRegion !== 'INDIA' ||
      existingCard?.status !== 'EVIDENCE_SUPPORTED' ||
      existingCard?.requiresClinicianApproval !== true ||
      existingCard?.automatedPrescribing !== false) reasons.push('EXISTING_INDIAN_ASSESSMENT_NOT_SUPPORTED');
  if (productApplicabilityVerified !== true) reasons.push('PRODUCT_APPLICABILITY_UNVERIFIED');
  if (activeBleeding !== false) reasons.push('BLEEDING_NOT_EXCLUDED');
  if (dialysis !== false) reasons.push('DIALYSIS_NOT_EXCLUDED');
  if (!validNum(age) || age < 18 || age >= 75) reasons.push('AGE_RULE_REVIEW_REQUIRED');
  if (!validNum(crcl) || crcl <= 50) reasons.push('RENAL_RULE_REVIEW_REQUIRED');
  if (medicationReconciliationStatus !== 'EMPTY_CONFIRMED' ||
      !Array.isArray(medications) || medications.length !== 0) reasons.push('INTERACTION_REVIEW_REQUIRED');
  if (!['NVAF','DVT','PE','EXTENDED_VTE'].includes(indication)) reasons.push('INDICATION_NOT_IN_REVIEW_SCOPE');
  if (['DVT','PE'].includes(indication) &&
      (!validNum(initialParenteralDays) || initialParenteralDays < 5 || initialParenteralDays > 10))
    reasons.push('ACUTE_VTE_LEAD_IN_REVIEW_REQUIRED');
  if (indication === 'EXTENDED_VTE' && priorVteTreatmentCompleted !== true)
    reasons.push('PRIOR_VTE_TREATMENT_UNVERIFIED');
  // Compare only an already-supported standard regimen. No new regimen or
  // dose is returned, even when the documentary comparison passes.
  if (existingCard?.dose !== '150 mg' ||
      typeof existingCard?.frequency !== 'string' ||
      !/^Twice daily(?:\s*\([^)]*\))?$/i.test(existingCard.frequency))
    reasons.push('STANDARD_REGIMEN_NOT_CONCORDANT');
  const trace = existingCard?.evidenceTraceability;
  // The actual validated VTE rule uses a combined indication label. Accept it
  // only for acute DVT/PE with the specific audited acute-phase rule. Extended
  // VTE still requires distinct phase-specific evidence and completed treatment.
  const acuteCombinedRule = ['DVT','PE'].includes(indication) &&
    trace?.ruleId === 'IN_HYB_DAB_VTE_STD_14' &&
    trace?.indication === 'DVT/PE/EXTENDED_VTE' &&
    existingCard?.treatmentPhase === 'AFTER_PARENTERAL_LEAD_IN' &&
    priorVteTreatmentCompleted !== true;
  if (trace?.indication !== indication && !acuteCombinedRule)
    reasons.push('EXISTING_SOURCE_INDICATION_MISMATCH');
  return Object.freeze({
    source: ABBOTT_DABIGATRAN_REVIEW_SOURCE,
    status: reasons.length ? 'REVIEW_REQUIRED' : 'DOCUMENTARY_CONCORDANCE_ONLY',
    reasons: Object.freeze(reasons),
    conflicts: ABBOTT_DABIGATRAN_CONFLICTS,
    dose: null, frequency: null, runtimeApproved: false,
    requiresClinicianApproval: true, automatedPrescribing: false, notAnOrder: true,
  });
}
