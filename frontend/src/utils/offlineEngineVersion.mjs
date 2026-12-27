/**
 * NOACare 1.11 — Unified Online/Offline Clinical Engine Parity Wrapper.
 *
 * Calls the exact same authoritative `evaluateAllIndiaHybridNoacs` and
 * `validateClinicalInputSnapshot` used online — zero duplicated dosing rules.
 */

import { evaluateAllIndiaHybridNoacs } from '../components/indiaHybridAdaptiveEngine.mjs';
import { HYBRID_ENGINE_VERSION } from '../clinicalRules/indiaHybridEvidenceRegistry.mjs';
import { validateClinicalInputSnapshot, CLINICAL_VALIDATION_VERSION } from '../components/clinicalInputValidation108.mjs';

export const OFFLINE_CACHE_VERSION = 'noacare-static-v1.13';
export const CLINICAL_RELEASE_AUTHORIZATION = 'NOT_ESTABLISHED';

export const RETAINED_INDIA_EVIDENCE_GAPS = Object.freeze([
  'EDOXABAN_INDIA_SUPEXA_OD_CONTROLLED_PI_PDF_UNAVAILABLE',
  'RIVAROXABAN_INDIA_BAYER_VS_RIVAXA_ACUTE_PE_CONFLICT',
  'ACENOCOUMAROL_ACITROM_NOAC_TRANSITION_TIMING_UNSPECIFIED_IN_INDIA_PI',
  'FONDAPARINUX_ARIXTRA_NOAC_OVERLAP_WASHOUT_UNSPECIFIED_IN_INDIA_PI',
]);

export function checkEngineVersionCompatibility(recordedVersion, activeVersion = HYBRID_ENGINE_VERSION) {
  if (!recordedVersion) return { compatible: false, reason: 'MISSING_ENGINE_VERSION' };
  if (recordedVersion !== activeVersion) {
    return {
      compatible: false,
      reason: `ENGINE_VERSION_MISMATCH (recorded=${recordedVersion}, active=${activeVersion})`,
    };
  }
  return { compatible: true, reason: null };
}

export function evaluateNoacareOffline(input = {}) {
  const inputValidation = validateClinicalInputSnapshot(input);
  const evaluation = evaluateAllIndiaHybridNoacs(input);
  return {
    executionMode: 'OFFLINE_SHARED_ENGINE',
    engineVersion: HYBRID_ENGINE_VERSION,
    validationVersion: CLINICAL_VALIDATION_VERSION,
    clinicalReleaseAuthorization: CLINICAL_RELEASE_AUTHORIZATION,
    offlineEvidenceGaps: RETAINED_INDIA_EVIDENCE_GAPS,
    inputValidation,
    evaluation,
  };
}
