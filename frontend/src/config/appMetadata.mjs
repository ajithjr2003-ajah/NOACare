import {
  HYBRID_ENGINE_VERSION,
  HYBRID_REGISTRY_VERSION,
} from '../clinicalRules/indiaHybridEvidenceRegistry.mjs';

export const APP_METADATA = Object.freeze({
  applicationName: 'NOACare',
  applicationVersion: '2.4.0-india-hybrid-stage7',
  buildIdentifier: 'settings-feedback-clinical-units-v1',
  clinicalEngineVersion: HYBRID_ENGINE_VERSION,
  clinicalEvidenceVersion: HYBRID_REGISTRY_VERSION,
  supportedClinicalRegion: 'India (Primary) · Reference US/EU modes gated by deployment',
  clinicalReleaseStatus: 'Pending independent clinical release authorization',
  supportEmail: 'noacareissue@gmail.com',
});
