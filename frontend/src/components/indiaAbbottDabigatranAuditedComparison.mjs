/** Pure documentary comparison of an already audited engine result. No dose selection. */
import { reviewIndiaAbbottDabigatranEvidence } from '../clinicalRules/indiaAbbottDabigatranEvidenceReview.mjs';

const text = (value) => typeof value === 'string' ? value.trim().toUpperCase() : '';
const normalizeIndication = (value) => {
  const key = text(value).replace(/[\s-]+/g, '_');
  if (['NVAF','AF','ATRIAL_FIBRILLATION','NON_VALVULAR_AF'].includes(key)) return 'NVAF';
  if (key === 'VTE_EXTENDED') return 'EXTENDED_VTE';
  return key;
};
const yes = (value) => value === true || text(value) === 'YES';
const no = (value) => value === false || text(value) === 'NO';
const finiteNumber = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  return typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()) ? Number(value) : null;
};

export function compareAuditedIndiaAbbottDabigatran(input, baseline, options = {}) {
  const card = baseline.cards.find((item) => item.drug === 'Dabigatran');
  const info = input.clinicalInfo ?? {};
  const labs = input.laboratoryVitals ?? {};
  // Treat missing or discordant inputs as unknown. Never use an implicit
  // false inferred from missing dialysis or bleeding data.
  const bleedingValues = [info.activeMajorBleeding, labs.activeBleeding];
  const activeBleeding = bleedingValues.some(yes) ? true :
    bleedingValues.every(no) ? false : null;
  const replacement = text(labs.renalReplacementStatus);
  const dialysis = yes(labs.onDialysis) || ['HD','PD','DIALYSIS','YES'].includes(replacement) ? true :
    (no(labs.onDialysis) && (!replacement || ['NONE','NO'].includes(replacement))) ||
    (labs.onDialysis === undefined && ['NONE','NO'].includes(replacement)) ? false : null;
  const medDetails = input.medicationDetails ?? {};
  const medicationLists = [input.medications, medDetails.medications].filter((value) => value !== undefined);
  const medications = medicationLists.length && medicationLists.every(Array.isArray)
    ? medicationLists.flat() : null;
  const reconciliationStates = [input.medicationReconciliationStatus, medDetails.medicationReconciliationStatus]
    .filter((value) => value !== undefined).map(text);
  const medicationReconciliationStatus = reconciliationStates.length &&
    reconciliationStates.every((value) => value === 'EMPTY_CONFIRMED') ? 'EMPTY_CONFIRMED' : 'UNKNOWN';
  const comparison = reviewIndiaAbbottDabigatranEvidence({
    existingCard: baseline.universalBlocks?.length || baseline.safetyMissing?.length ||
      card?.consistencyCheck?.passed !== true ? null : card,
    indication: normalizeIndication(info.indication || info.primaryIndication || info.condition),
    age: finiteNumber(input.patient?.age),
    crcl: text(labs.renalFunctionStability) === 'STABLE' && baseline.normalizedUnits?.crclMethod === 'Cockcroft-Gault' &&
      baseline.normalizedUnits?.crclLabConflict?.conflictDetected === false &&
      baseline.normalizedUnits?.crclLabConflict?.sameBandDivergenceDetected === false
      ? baseline.normalizedUnits.crclMlMin : null,
    dialysis, activeBleeding, medications,
    medicationReconciliationStatus,
    productApplicabilityVerified: options.productApplicabilityVerified === true,
    priorVteTreatmentCompleted: yes(info.priorVteTreatmentCompleted),
    initialParenteralDays: finiteNumber(info.initialParenteralDays),
  });
  return Object.freeze({
    ...comparison,
    // A numerical match alone is never product approval. No clinical dose is emitted.
    regimenConcordance: comparison.reasons.every((reason) => reason === 'PRODUCT_APPLICABILITY_UNVERIFIED')
      ? 'DOCUMENTARY_MATCH' : 'REVIEW_REQUIRED',
    baselineEngineVersion: baseline.engineVersion,
    baselineInputDigest: baseline.inputDigest,
    baselineStatus: card?.status ?? null,
    baselineRuleId: card?.evidenceTraceability?.ruleId ?? null,
    referenceUseOnly: true,
  });
}
