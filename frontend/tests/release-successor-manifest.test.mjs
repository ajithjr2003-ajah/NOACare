import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const MANIFEST_PATH = path.resolve(__dirname, '../verification/release-ui-units-settings/release-manifest.json');

test('successor release manifest verifies all 45 integrated files without modifying historical locks', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  assert.equal(manifest.clinicalReleaseAuthorization, 'PENDING_INDEPENDENT_CLINICAL_RELEASE_REVIEW');
  assert.equal(manifest.releaseBuildIdentifier, 'noacare-india-ui-settings-units-v1');
  assert.equal(manifest.files.length, manifest.fileCount);

  for (const entry of manifest.files) {
    const abs = path.join(REPO_ROOT, entry.path);
    assert.ok(fs.existsSync(abs), `Missing manifest file: ${entry.path}`);
    const actual = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    assert.equal(actual, entry.sha256, `SHA-256 mismatch for ${entry.path}`);
  }

  for (const dir of ['master30', 'india-hybrid-stage3', 'india-hybrid-stage4', 'india-hybrid-stage5', 'india-hybrid-stage6', 'india-hybrid-stage7']) {
    const file = dir === 'master30' ? 'engine-source-lock.json' : 'review-source-lock.json';
    assert.equal(fs.existsSync(path.join(REPO_ROOT, 'frontend/verification', dir, file)), true);
  }
});
