const isInformational = value => typeof value === 'string' &&
  ['INFO', 'INFORMATIONAL'].includes(value.trim().toUpperCase());

const allowedStatuses = new Set([
  'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL',
  'CANDIDATE_REQUIRES_CLINICIAN_REVIEW'
]);

export function getDisplayableDoseCandidate(result) {
  if (!result || !allowedStatuses.has(result.status) ||
      result.ddiScreeningStatus !== 'COMPLETED' ||
      result.requiresClinicianApproval !== true ||
      result.automatedPrescribing !== false || result.actionable !== false ||
      !Array.isArray(result.flags) || result.flags.some(flag =>
        !isInformational(flag?.severity) ||
        (flag?.clinicalSeverity != null && !isInformational(flag.clinicalSeverity)))) return null;
  const c = result.candidate;
  if (!c || c.notAnOrder !== true || c.requiresClinicianApproval !== true ||
      ![c.dose, c.frequency].every(value => typeof value === 'string' && value.trim())) return null;
  return c;
}
