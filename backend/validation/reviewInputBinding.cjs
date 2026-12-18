// Local consistency binding, not an authorization token or tamper-proof signature.
// It intentionally excludes patient identifiers and avoids including review output itself.
const MEDICATION_KEYS = [
  'noacUnderAssessment', 'isSwitching', 'currentAnticoagulant',
  'currentDose', 'currentFrequency', 'lastDoseDate',
  'lastDoseTime', 'newAnticoagulant', 'switchReason',
  'switchDate', 'switchTime', 'inr',
  'inrDate', 'medications', 'medicationReconciliationStatus',
  'ufhInfusionStopConfirmed', 'confirmedLastSourceDose', 'scheduledSourceDate',
  'scheduledSourceTime', 'confirmedSourceSchedule', 'warfarinPlanInputs',
  'submittedPlanInputs', 'switchProductName', 'switchProductPresentation',
  'switchProductIdentityVerified', 'switchSourceRevisionVerified', 'switchIndicationMappingVerified',
  'switchingSourceProfile', 'apixabanProfile', 'euPradaxaCapsuleStrength',
  'euPradaxaClinicalReviewConfirmed', 'euPradaxaOlderVteReviewConfirmed', 'euPradaxaVtePgpReviewConfirmed',
  'euPradaxaIndividualizedReviewConfirmed', 'euPradaxaHighBleedingRiskConfirmed', 'euPradaxaGiCondition',
  'orthopaedicPradaxaCapsuleStrength', 'orthopaedicPradaxaPlanConfirmed', 'confirmedIndiaProfile',
  'rivaroxabanRenalContinuationConfirmed', 'rivaroxabanRenalStandardConfirmed', 'rivaroxabanRegionalSevereContinuationConfirmed',
  'rivaroxabanRegionalSevereInitialOrStandardExtended', 'usRivaroxabanVteSevereRenalConfirmed', 'rivaroxabanNvafSevereRenalConfirmed',
  'usRivaroxabanVascularOrOrthoSevereRenalConfirmed', 'rivaroxabanRegionalOrthoSevereRenalConfirmed', 'rivaroxabanExtendedHighRiskSelected',
  'rivaroxabanExtendedModerateRiskBalanced', 'severeHypersensitivity', 'hepaticCoagulopathy',
  'triplePositiveAPS', 'breastfeeding', 'adherence',
  'missedDoses', 'otherMedicationNotes'
];

function stableJson(value, seen = new Set(), depth = 0) {
  if (depth > 30) throw new Error('Excessively nested clinical assessment');
  if (value == null) return 'null';
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Non-finite clinical value');
    return JSON.stringify(value);
  }
  if (typeof value !== 'object' || seen.has(value)) throw new Error('Non-serializable clinical value');
  if (Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null && !Array.isArray(value))
    throw new Error('Non-plain clinical object');
  seen.add(value);
  try {
    if (Array.isArray(value)) return '[' + value.map(item => stableJson(item, seen, depth + 1)).join(',') + ']';
    // JSON persistence drops undefined object properties; bind the stored JSON semantics.
    const keys = Object.keys(value).filter(key => value[key] !== undefined).sort();
    return '{' + keys.map(key => JSON.stringify(key) + ':' +
      stableJson(value[key] === undefined ? null : value[key], seen, depth + 1)).join(',') + '}';
  } finally { seen.delete(value); }
}

function makeReviewInputBinding({ patient = {}, clinicalInfo = {}, laboratoryVitals = {}, medicationDetails = {} } = {}) {
  try {
    const med = {};
    for (const key of MEDICATION_KEYS) med[key] = medicationDetails?.[key] ?? null;
    // Preserve the old binding shape when this optional attestation is absent.
    if (Object.hasOwn(medicationDetails ?? {}, 'apixabanSevereRenalConfirmed')) {
      med.apixabanSevereRenalConfirmed = medicationDetails.apixabanSevereRenalConfirmed ?? null;
    }
    for (const key of ['submittedPlanConfirmed', 'warfarinPlanConfirmed', 'indiaPackMode', 'switch107InrTime', 'switch107Confirmed']) {
      if (Object.hasOwn(medicationDetails ?? {}, key)) med[key] = medicationDetails[key] ?? null;
    }
    const p = {};
    for (const key of ['age', 'sex', 'height', 'weight']) p[key] = patient?.[key] ?? null;
    const integrated = medicationDetails?.indiaIntegrationVersion === 'INDIA-108';
    if (integrated) {
      med.indiaIntegrationVersion = 'INDIA-108';
      for (const key of ['sbp', 'heartRate']) p[key] = patient?.[key] ?? null;
    }
    const binding = stableJson({ version: integrated ? 2 : 1, patient: p,
      clinicalInfo, laboratoryVitals, medicationDetails: med });
    // Avoid excess payloads and pathological browser/server processing.
    return binding.length <= 65536 ? binding : null;
  } catch { return null; }
}

function reviewInputBindingIssue(stored, current) {
  if (typeof stored !== 'string' || !stored || stored.length > 65536)
    return 'Saved clinical input binding is missing or malformed. Repeat assessment.';
  const expected = makeReviewInputBinding(current);
  if (!expected || stored !== expected)
    return 'Patient measurements, treatment phase or medication inputs changed. Repeat assessment.';
  return null;
}

module.exports = { makeReviewInputBinding, reviewInputBindingIssue };
