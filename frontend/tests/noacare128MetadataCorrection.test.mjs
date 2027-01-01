import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_METADATA } from '../src/config/appMetadata.mjs';
import { HYBRID_ENGINE_VERSION, HYBRID_REGISTRY_VERSION } from '../src/clinicalRules/indiaHybridEvidenceRegistry.mjs';

test('About identifies the 1.34 healthcare professional release without implying clinical approval', () => {
  assert.equal(APP_METADATA.publicVersion, '1.34 (healthcare professional)');
  assert.equal(APP_METADATA.buildIdentifier, 'noacare-workspace-1.34-healthcare-professional');
  assert.equal(APP_METADATA.clinicalReleaseStatus, 'Pending independent clinical release authorization');
  assert.equal(APP_METADATA.clinicalEngineVersion, HYBRID_ENGINE_VERSION);
  assert.equal(APP_METADATA.clinicalEvidenceVersion, HYBRID_REGISTRY_VERSION);
  assert.ok(Object.isFrozen(APP_METADATA));
});
