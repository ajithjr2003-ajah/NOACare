import { reviewInputBindingIssue } from './reviewInputBinding.mjs';
/**
 * Cross-step evidence binding for previously stored candidate and DDI reviews.
 * This never approves a clinical dose. A stale/ambiguous saved review must not
 * be represented as a patient-specific recommendation in Step 5.
 */
const scalar = v => typeof v === 'string' ? v.trim() : '';

export function reviewRegion(value) {
  const v = scalar(value).toUpperCase();
  if (['USA', 'US', 'UNITED STATES'].includes(v)) return 'USA';
  if (['EU', 'EEA', 'EUROPE', 'EUROPEAN UNION'].includes(v)) return 'EU';
  if (['INDIA', 'IN'].includes(v)) return 'INDIA';
  return null;
}

export function reviewIndication(value) {
  const v = scalar(value).toUpperCase();
  if (['DVT', 'PE'].includes(v)) return v;
  if (['DVT_PE', 'VTE', 'EXTENDED_VTE'].includes(v)) return 'VTE';
  if (['ORTHO_VTEP', 'ORTHOPAEDIC_VTE_PROPHYLAXIS'].includes(v)) return 'ORTHO_VTEP';
  return v || null;
}

function indicationsAgree(saved, selected) {
  const a = reviewIndication(saved);
  const b = reviewIndication(selected);
  if (!a || !b) return false;
  if (a === b) return true;
  return a === 'VTE' && ['DVT', 'PE'].includes(b) ||
    b === 'VTE' && ['DVT', 'PE'].includes(a);
}

/** A null result means the stored evidence is not bound to the current assessment. */
export function candidateReviewContextIssue(candidate, { region, indication, drug } = {}) {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate))
    return 'Saved dose candidate is missing or malformed.';
  if (!scalar(drug) || !scalar(candidate.drug) ||
      scalar(drug).toLowerCase() !== scalar(candidate.drug).toLowerCase())
    return 'Saved dose candidate does not match the currently selected NOAC.';
  const selectedRegion = reviewRegion(region);
  if (!selectedRegion || reviewRegion(candidate.region) !== selectedRegion)
    return 'Saved dose candidate is not verified for the currently selected prescribing region.';
  if (!indicationsAgree(candidate.indication, indication))
    return 'Saved dose candidate does not match the currently recorded indication.';
  return null;
}

export function interactionReviewContextIssue(review, { region, indication, drug } = {}) {
  if (!review || typeof review !== 'object' || Array.isArray(review))
    return 'Saved interaction screening is missing or malformed.';
  if (!scalar(drug) || !scalar(review.checkedAnticoagulant) ||
      scalar(drug).toLowerCase() !== scalar(review.checkedAnticoagulant).toLowerCase())
    return 'Saved interaction screening belongs to a different NOAC.';
  const selectedRegion = reviewRegion(region);
  if (!selectedRegion || reviewRegion(review.regulatoryRegion) !== selectedRegion)
    return 'Saved interaction screening belongs to a different prescribing region.';
  if (!indicationsAgree(review.indication, indication))
    return 'Saved interaction screening belongs to a different indication.';
  return null;
}

// Shared context for saved drug-rule and transition results; consistency only,
// not authenticated evidence or a clinical authorization.
export function auxiliaryReviewIssue(medication, { region, indication, patient, clinicalInfo, laboratoryVitals } = {}) {
  const context = medication?.auxiliaryReviewContext;
  const issue = candidateReviewContextIssue(context, { region, indication, drug: medication?.noacUnderAssessment });
  return issue || reviewInputBindingIssue(context?.reviewInputBinding, { patient, clinicalInfo, laboratoryVitals, medicationDetails: medication });
}
