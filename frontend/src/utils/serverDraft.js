import { syncRenalDraft } from '../components/renalMeasurement.mjs';

export const draftSectionNames = ['patient', 'clinicalInfo', 'laboratoryVitals', 'medicationDetails'];

// A saved editing buffer is only used to populate the unfinished form. It is
// never supplied to the final review or regarded as a completed clinical step.
export function readServerDraft(stored, currentStep) {
  const { clinicalInfo = null, laboratoryVitals = null, medicationDetails = null,
    regulatoryRegion = '', _workspaceDraft: buffer, ...patient } = stored || {};
  let data = { patient, clinicalInfo, laboratoryVitals, medicationDetails };
  const step = Number(buffer?.step);
  const section = buffer?.section;
  const valid = Number.isInteger(step) && step >= 1 && step <= 4 &&
    (step <= Number(currentStep) || (Number(currentStep) === 1 && step === 2)) &&
    buffer.regulatoryRegion === regulatoryRegion && section && typeof section === 'object' && !Array.isArray(section);
  if (valid) {
    const name = draftSectionNames[step - 1];
    data = step === 1 || step === 3 ? syncRenalDraft(data, section, step === 3) : { ...data, [name]: section };
  }
  return { data, region: regulatoryRegion, pendingStep: valid ? step : null, section: valid ? section : null };
}
