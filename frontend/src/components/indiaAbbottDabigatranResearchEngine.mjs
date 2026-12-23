/**
 * Explicit research-only entry point. No production UI or automatic rule selection
 * uses this module. Existing audited engine dose cards remain unchanged.
 */
import { evaluateAllIndiaHybridNoacs } from './indiaHybridAdaptiveEngine.mjs';
import { reviewIndiaAbbottDabigatranEvidence } from '../clinicalRules/indiaAbbottDabigatranEvidenceReview.mjs';

const text = (value) => typeof value === 'string' ? value.trim().toUpperCase() : '';
const yes = (value) => value === true || text(value) === 'YES';
const no = (value) => value === false || text(value) === 'NO';
const finiteNumber = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  return typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()) ? Number(value) : null;
};

export function evaluateIndiaAbbottDabigatranResearch(input = {}, options = {}) {
  const baseline = evaluateAllIndiaHybridNoacs(input);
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
    no(labs.onDialysis) || ['NONE','NO'].includes(replacement) ? false : null;
  const medDetails = input.medicationDetails ?? {};
  const medications = Array.isArray(input.medications) ? input.medications :
    Array.isArray(medDetails.medications) ? medDetails.medications : null;
  const comparison = reviewIndiaAbbottDabigatranEvidence({
    existingCard: baseline.universalBlocks?.length || baseline.safetyMissing?.length ||
      card?.consistencyCheck?.passed !== true ? null : card,
    indication: text(info.indication || info.primaryIndication || info.condition),
    age: finiteNumber(input.patient?.age),
    crcl: baseline.normalizedUnits?.crclMethod === 'Cockcroft-Gault' &&
      baseline.normalizedUnits?.crclLabConflict?.conflictDetected === false &&
      baseline.normalizedUnits?.crclLabConflict?.sameBandDivergenceDetected === false
      ? baseline.normalizedUnits.crclMlMin : null,
    dialysis, activeBleeding, medications,
    medicationReconciliationStatus: text(input.medicationReconciliationStatus || medDetails.medicationReconciliationStatus),
    productApplicabilityVerified: options.productApplicabilityVerified === true,
    priorVteTreatmentCompleted: yes(info.priorVteTreatmentCompleted),
    initialParenteralDays: finiteNumber(info.initialParenteralDays),
  });
  return Object.freeze({
    ...comparison,
    baselineEngineVersion: baseline.engineVersion,
    baselineInputDigest: baseline.inputDigest,
    baselineStatus: card?.status ?? null,
    baselineRuleId: card?.evidenceTraceability?.ruleId ?? null,
    referenceUseOnly: true,
  });
}
