import {
  HYBRID_ENGINE_VERSION,
  HYBRID_REGISTRY_VERSION,
} from '../clinicalRules/indiaHybridEvidenceRegistry.mjs';

export const APP_METADATA = Object.freeze({
  publicVersion: '1.34 (healthcare professional)',
  applicationName: 'NOACare',
  applicationVersion: '2.4.0-india-hybrid-stage7',
  buildIdentifier: 'noacare-workspace-1.34-healthcare-professional',
  baselineCommit: '15b96caa5b1e303ed58248b773ce79483921d284',
  clinicalEngineVersion: HYBRID_ENGINE_VERSION,
  clinicalEvidenceVersion: HYBRID_REGISTRY_VERSION,
  supportedClinicalRegion: 'India (Primary) · Reference US/EU modes gated by deployment',
  clinicalReleaseStatus: 'Pending independent clinical release authorization',
  supportEmail: 'noacareissue@gmail.com',
});
