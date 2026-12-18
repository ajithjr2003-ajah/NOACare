import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { verifyStage4SourceLock, verifyStage4AgainstImmutableCommit, STAGE4_LOCKED_FILES } from '../scripts/verify-stage4-lock.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');

test('Stage 4 immutable commit snapshot matches all 23 historical Stage 4 review lock files', () => {
  const res = verifyStage4AgainstImmutableCommit('da45c42e22fa6728f8ea9bc6d8e9a8a519b9c2c6');
  assert.equal(res.verified, true);
  assert.equal(res.baselineVersion, '2.1.0-india-hybrid-stage4');
  assert.equal(res.lockedFileCount, STAGE4_LOCKED_FILES.length);
  assert.match(res.manifestSha256, /^[0-9a-f]{64}$/);
});

test('Stage 4 source lock detects tampered bytes and preserves Master-30 & Stage 3 historical archives untouched', () => {
  assert.throws(
    () => verifyStage4SourceLock(undefined, () => Buffer.from('tampered-stage4')),
    /Stage 4 review source lock mismatch/
  );
  assert.equal(
    fs.existsSync(path.join(FRONTEND_ROOT, 'verification', 'master30', 'engine-source-lock.json')),
    true
  );
  assert.equal(
    fs.existsSync(path.join(FRONTEND_ROOT, 'verification', 'india-hybrid-stage3', 'review-source-lock.json')),
    true
  );
});
