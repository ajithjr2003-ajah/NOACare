'use strict';
/**
 * NOACare India — Server-Side Clinical Hybrid Verifier (Stage 5)
 *
 * Independently recomputes `evaluateAllIndiaHybridNoacs` from authoritative stored
 * database inputs and rejects manipulated doses, frequencies, rule IDs,
 * contraindication overrides, or forged clinical-approval flags.
 *
 * Preserves 100% backward compatibility when `hybridAdaptiveReview` is absent.
 */

const { isDeepStrictEqual } = require('node:util');
const { normalizeRegulatoryRegion } = require('./regulatoryRegion');

const EXPECTED_HYBRID_VERSION = '2.2.0-india-hybrid-stage5';
const FORBIDDEN_TOP_FIELDS = ['automatedPrescribing'];

function jsonClone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function buildAuthoritativePatientObject(data = {}) {
  const keys = [
    'age', 'sex', 'height', 'heightRaw', 'heightInches', 'heightUnit',
    'weight', 'weightRaw', 'weightUnit', 'creatinine', 'creatinineRaw',
    'creatinineUnit', 'liverStatus', 'crcl', 'sbp', 'dbp', 'heartRate',
  ];
  const out = {};
  for (const k of keys) {
    if (Object.hasOwn(data, k)) out[k] = data[k];
  }
  if (data.patient && typeof data.patient === 'object') {
    Object.assign(out, data.patient);
  }
  return out;
}

function safelyApplyFollowUpOverrides(baseSection, overrideSection, protectFields = []) {
  if (!overrideSection || typeof overrideSection !== 'object' || Array.isArray(overrideSection)) {
    return { merged: baseSection, violation: null };
  }
  const merged = { ...(baseSection || {}) };
  for (const [k, v] of Object.entries(overrideSection)) {
    if (protectFields.includes(k) && baseSection?.[k] !== undefined && baseSection?.[k] !== null && baseSection?.[k] !== '' && baseSection?.[k] !== 'Unknown' && baseSection?.[k] !== v) {
      return { merged: null, violation: `Follow-up override attempted to alter protected baseline field "${k}".` };
    }
    merged[k] = v;
  }
  return { merged, violation: null };
}

async function validateIndiaHybridPayload(data) {
  const m = data?.medicationDetails;
  const saved = m?.hybridAdaptiveReview;

  // Backward compatibility: non-hybrid / pre-hybrid assessments have no hybridAdaptiveReview
  if (saved == null) {
    return { valid: true, verified: false, skipped: 'NO_HYBRID_SNAPSHOT', errors: [] };
  }

  if (typeof saved !== 'object' || Array.isArray(saved) || !Array.isArray(saved.cards) || saved.cards.length !== 4) {
    return {
      valid: false,
      verified: false,
      errors: ['Saved hybridAdaptiveReview envelope is malformed or missing the four evaluated NOAC cards.'],
    };
  }

  if (normalizeRegulatoryRegion(data?.regulatoryRegion) !== 'India') {
    return {
      valid: false,
      verified: false,
      errors: ['India hybrid snapshot cannot be stored under a non-India regulatory region.'],
    };
  }

  if (saved.engineVersion !== EXPECTED_HYBRID_VERSION || saved.region !== 'INDIA') {
    return {
      valid: false,
      verified: false,
      errors: [`Unsupported or tampered hybrid clinical engine version (${saved.engineVersion}); expected ${EXPECTED_HYBRID_VERSION}.`],
    };
  }

  if (saved.requiresClinicianApproval === false || saved.automatedPrescribing === true || FORBIDDEN_TOP_FIELDS.some((k) => saved[k] === true)) {
    return {
      valid: false,
      verified: false,
      errors: ['Unauthorized hybrid approval or automated-prescribing claim detected and rejected.'],
    };
  }

  if (saved.consistencyValidation?.passed !== true) {
    return {
      valid: false,
      verified: false,
      errors: ['Hybrid snapshot failed or omitted deterministic consistency validation.'],
    };
  }

  const basePatient = buildAuthoritativePatientObject(data);
  const baseClinical = data.clinicalInfo || {};
  const baseLabs = data.laboratoryVitals || {};
  const followUp = saved.appliedInputMeta?.followUpOverrides || null;

  const pMerge = safelyApplyFollowUpOverrides(basePatient, followUp?.patient, ['age', 'sex']);
  if (pMerge.violation) return { valid: false, verified: false, errors: [pMerge.violation] };

  const cMerge = safelyApplyFollowUpOverrides(baseClinical, followUp?.clinicalInfo, ['indication', 'mechanicalValve', 'pregnancy', 'rheumaticMitralStenosis']);
  if (cMerge.violation) return { valid: false, verified: false, errors: [cMerge.violation] };

  const lMerge = safelyApplyFollowUpOverrides(baseLabs, followUp?.laboratoryVitals, ['activeBleeding', 'childPughCategory']);
  if (lMerge.violation) return { valid: false, verified: false, errors: [lMerge.violation] };

  try {
    const { evaluateAllIndiaHybridNoacs } = await import('../../frontend/src/components/indiaHybridAdaptiveEngine.mjs');
    const recomputed = evaluateAllIndiaHybridNoacs({
      patient: pMerge.merged,
      clinicalInfo: cMerge.merged,
      laboratoryVitals: lMerge.merged,
      medications: m.medications || [],
      medicationReconciliationStatus: followUp?.topLevel?.medicationReconciliationStatus || m.medicationReconciliationStatus,
      currentAnticoagulant: m.currentAnticoagulant,
      isSwitching: m.isSwitching,
      inr: followUp?.topLevel?.inr || m.inr,
      lastDoseDate: followUp?.topLevel?.lastDoseDate || m.lastDoseDate,
      lastDoseTime: m.lastDoseTime,
      productSelections: saved.appliedInputMeta?.productSelections || {},
      hybridFollowUpOverrides: followUp,
      medicationDetails: { apixabanProfile: m.apixabanProfile, ...m },
      additionalSafety: {
        severeHypersensitivity: m.severeHypersensitivity,
        hepaticCoagulopathy: m.hepaticCoagulopathy,
        triplePositiveAPS: m.triplePositiveAPS,
        breastfeeding: m.breastfeeding,
      },
    });

    if (!recomputed.consistencyValidation?.passed) {
      return {
        valid: false,
        verified: false,
        errors: ['Server hybrid consistency audit quarantined the recomputed evaluation.'],
      };
    }

    const expectedByDrug = new Map(recomputed.cards.map((c) => [c.drug, c]));
    const mismatches = [];

    for (const submittedCard of saved.cards) {
      const expected = expectedByDrug.get(submittedCard?.drug);
      if (!expected) {
        mismatches.push(`Unexpected hybrid NOAC entry: ${submittedCard?.drug || 'UNKNOWN'}`);
        continue;
      }
      if (submittedCard.evidenceTraceability?.clinicalApprovalStatus === 'CLINICALLY_APPROVED' || submittedCard.requiresClinicianApproval === false) {
        mismatches.push(`${expected.drug}: Unauthorized client clinical approval status.`);
      }
      const criticalFields = [
        ['status', expected.status, submittedCard.status],
        ['subtype', expected.subtype, submittedCard.subtype],
        ['treatmentPhase', expected.treatmentPhase, submittedCard.treatmentPhase],
        ['dose', expected.dose, submittedCard.dose],
        ['frequency', expected.frequency, submittedCard.frequency],
        ['ruleId', expected.evidenceTraceability?.ruleId, submittedCard.evidenceTraceability?.ruleId],
        ['clinicalApprovalStatus', expected.evidenceTraceability?.clinicalApprovalStatus, submittedCard.evidenceTraceability?.clinicalApprovalStatus],
        ['evidenceVerificationStatus', expected.evidenceTraceability?.evidenceVerificationStatus, submittedCard.evidenceTraceability?.evidenceVerificationStatus],
        ['ddiSeverity', expected.ddiSummary?.highestSeverity, submittedCard.ddiSummary?.highestSeverity],
      ];
      for (const [label, expVal, gotVal] of criticalFields) {
        if (!isDeepStrictEqual(jsonClone(expVal), jsonClone(gotVal))) {
          mismatches.push(`${expected.drug} ${label} mismatch (expected ${JSON.stringify(expVal)}, got ${JSON.stringify(gotVal)}).`);
        }
      }
      if (!isDeepStrictEqual(jsonClone(expected.outputFlags), jsonClone(submittedCard.outputFlags))) {
        mismatches.push(`${expected.drug} outputFlags mismatch with server recomputation.`);
      }
    }

    if (mismatches.length > 0) {
      return {
        valid: false,
        verified: false,
        errors: [`Saved India hybrid evaluation differs from server recomputation: ${mismatches.join(' ')}`],
      };
    }

    return {
      valid: true,
      verified: true,
      engineVersion: EXPECTED_HYBRID_VERSION,
      errors: [],
    };
  } catch (err) {
    return {
      valid: false,
      verified: false,
      errors: [`Server hybrid clinical verifier could not reproduce saved evaluation: ${err.message}`],
    };
  }
}

module.exports = {
  EXPECTED_HYBRID_VERSION,
  validateIndiaHybridPayload,
};
