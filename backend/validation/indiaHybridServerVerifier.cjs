'use strict';
/**
 * NOACare India — Hardened Server-Side Clinical Hybrid Verifier (Stage 6)
 *
 * Enforces server-controlled hybrid verification against all bypass vectors:
 *  - Omitted or null `hybridAdaptiveReview` on hybrid-locked / server-required assessments
 *  - Legacy-shaped payloads on hybrid assessments
 *  - Removed protected baseline clinical inputs (`age`, `sex`, `indication`, `activeBleeding`, `reconciliation`)
 *  - Region tampering (`regulatoryRegion !== 'India'`)
 *  - Obsolete/downgraded `engineVersion` or obsolete/unknown `ruleId`
 *  - Stale clinical results after Step 1-3 input edits (`hybridAdaptiveReviewStale === true`)
 *  - Replayed earlier valid snapshots (`inputDigest` binding + full server recomputation)
 *  - Forged `CLINICALLY_APPROVED` or `automatedPrescribing` flags
 *
 * Preserves 100% backward compatibility for non-hybrid/legacy assessments.
 */

const { isDeepStrictEqual } = require('node:util');
const { normalizeRegulatoryRegion } = require('./regulatoryRegion');

const EXPECTED_HYBRID_VERSION = '2.4.0-india-hybrid-stage7';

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
    if (
      protectFields.includes(k) &&
      baseSection?.[k] !== undefined &&
      baseSection?.[k] !== null &&
      baseSection?.[k] !== '' &&
      baseSection?.[k] !== 'Unknown' &&
      baseSection?.[k] !== v
    ) {
      return { merged: null, violation: `Follow-up override attempted to alter protected baseline field "${k}".` };
    }
    merged[k] = v;
  }
  return { merged, violation: null };
}

/**
 * Server-authoritative policy: determine whether hybrid verification is required
 * from server config + persisted DB lock + snapshot presence (never trusting client declarations).
 */
function isHybridVerificationRequired(data, env = process.env) {
  return Boolean(
    data?.hybridModeLock === true ||
    String(env?.NOACARE_HYBRID_VERIFICATION_MODE || '').toLowerCase() === 'required' ||
    data?.medicationDetails?.hybridAdaptiveReview != null
  );
}

async function validateIndiaHybridPayload(data, { allowStaleCheckBypass = false } = {}) {
  const m = data?.medicationDetails;
  const saved = m?.hybridAdaptiveReview;
  const hybridRequired = isHybridVerificationRequired(data);

  // Backward compatibility ONLY when server confirms this is NOT a hybrid-locked/required assessment
  if (!hybridRequired) {
    return { valid: true, verified: false, skipped: 'NO_HYBRID_SNAPSHOT', errors: [] };
  }

  // Vectors 1, 2, 9: Omitting, setting null, or submitting legacy-only shape on hybrid assessment
  if (saved == null || typeof saved !== 'object' || Array.isArray(saved) || !Array.isArray(saved.cards) || saved.cards.length !== 4) {
    return {
      valid: false,
      verified: false,
      errors: ['Hybrid clinical verification is required for this assessment; missing, null, or malformed hybridAdaptiveReview is rejected.'],
    };
  }

  // Vector 7: Reject stale results when patient/clinical/lab inputs changed after Step 4 calculation
  if (!allowStaleCheckBypass && data?.hybridAdaptiveReviewStale === true) {
    return {
      valid: false,
      verified: false,
      errors: ['Stale clinical results detected: dose-changing inputs changed after prior calculation. Re-verify Step 4 medication review before completing.'],
    };
  }

  // Vector 3: Reject removal of protected baseline clinical fields
  if (data?.age == null || !data?.sex || !data?.clinicalInfo?.indication || data?.laboratoryVitals?.activeBleeding == null || !m?.medicationReconciliationStatus) {
    return {
      valid: false,
      verified: false,
      errors: ['Protected baseline clinical fields (age, sex, indication, activeBleeding, medicationReconciliationStatus) are required and cannot be stripped.'],
    };
  }

  // Vector 4: Region check
  if (normalizeRegulatoryRegion(data?.regulatoryRegion) !== 'India') {
    return {
      valid: false,
      verified: false,
      errors: ['India hybrid snapshot cannot be stored or completed under a non-India regulatory region.'],
    };
  }

  // Vector 5: Reject obsolete or tampered engineVersion
  if (saved.engineVersion !== EXPECTED_HYBRID_VERSION || saved.region !== 'INDIA') {
    return {
      valid: false,
      verified: false,
      errors: [`Unsupported or obsolete hybrid clinical engine version (${saved.engineVersion}); expected ${EXPECTED_HYBRID_VERSION}.`],
    };
  }

  // Vector 8: Reject forged top-level approval / automated prescribing flags
  if (saved.requiresClinicianApproval === false || saved.automatedPrescribing === true) {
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
    const [{ evaluateAllIndiaHybridNoacs }, { INDIA_HYBRID_EVIDENCE_RULES }] = await Promise.all([
      import('../../frontend/src/components/indiaHybridAdaptiveEngine.mjs'),
      import('../../frontend/src/clinicalRules/indiaHybridEvidenceRegistry.mjs'),
    ]);
    const validRuleIds = new Set(INDIA_HYBRID_EVIDENCE_RULES.map((r) => r.ruleId));

    const recomputed = evaluateAllIndiaHybridNoacs({
      patient: pMerge.merged,
      clinicalInfo: cMerge.merged,
      laboratoryVitals: lMerge.merged,
      medications: Object.hasOwn(m, 'medications') ? m.medications : [],
      medicationReconciliationStatus: followUp?.topLevel?.medicationReconciliationStatus || m.medicationReconciliationStatus,
      currentAnticoagulant: m.currentAnticoagulant,
      isSwitching: m.isSwitching,
      inr: followUp?.topLevel?.inr || m.inr,
      lastDoseDate: followUp?.topLevel?.lastDoseDate || m.lastDoseDate,
      lastDoseTime: m.lastDoseTime,
      renalCautionConfirmed: followUp?.topLevel?.renalCautionConfirmed ?? m.renalCautionConfirmed,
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

    // Vector 10: Replay protection via canonical normalized inputDigest binding
    if (!saved.inputDigest || saved.inputDigest !== recomputed.inputDigest) {
      return {
        valid: false,
        verified: false,
        errors: ['Hybrid snapshot inputDigest mismatch: possible stale or replayed clinical evaluation.'],
      };
    }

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
      // Vector 6: Reject obsolete/unknown rule ID
      if (submittedCard.evidenceTraceability?.ruleId && !validRuleIds.has(submittedCard.evidenceTraceability.ruleId)) {
        mismatches.push(`${expected.drug}: Obsolete or unrecognized ruleId (${submittedCard.evidenceTraceability.ruleId}).`);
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
        ['ddiEntries', expected.ddiSummary?.entries, submittedCard.ddiSummary?.entries],
        ['ddiRecordIntegrity', expected.ddiSummary?.recordIntegrityIssues, submittedCard.ddiSummary?.recordIntegrityIssues],
        ['switchingSummary', expected.switchingSummary, submittedCard.switchingSummary],
        ['conditionalRegimens', expected.conditionalRegimens, submittedCard.conditionalRegimens],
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
      inputDigest: recomputed.inputDigest,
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
  isHybridVerificationRequired,
  validateIndiaHybridPayload,
};
