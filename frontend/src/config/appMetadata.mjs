import {
  HYBRID_ENGINE_VERSION,
  HYBRID_REGISTRY_VERSION,
} from '../clinicalRules/indiaHybridEvidenceRegistry.mjs';

export const APP_METADATA = Object.freeze({
  applicationName: 'NOACare',
  applicationVersion: '2.4.0-india-hybrid-stage7',
  buildIdentifier: 'noacare-india-ui-settings-units-v1',
  baselineCommit: '8e0c0b0332462f98d983fad473f65f731f33dc4e',
  clinicalEngineVersion: HYBRID_ENGINE_VERSION,
  clinicalEvidenceVersion: HYBRID_REGISTRY_VERSION,
  supportedClinicalRegion: 'India (Primary) · Reference US/EU modes gated by deployment',
  clinicalReleaseStatus: 'Pending independent clinical release authorization',
  supportEmail: 'noacareissue@gmail.com',
});
