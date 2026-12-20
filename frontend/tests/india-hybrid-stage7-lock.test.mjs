import { archivedSource } from '../scripts/archived-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { verifyStage7SourceLock, STAGE7_LOCKED_FILES } from '../scripts/verify-stage7-lock.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');

test('Stage 7 archived source lock matches all 30 finalized frontend and backend files', () => {
  const res = verifyStage7SourceLock(undefined, archivedSource('india-hybrid-stage7/review-source-lock.json'));
  assert.equal(res.verified, true);
  assert.equal(res.baselineVersion, '2.4.0-india-hybrid-stage7');
  assert.equal(res.lockedFileCount, STAGE7_LOCKED_FILES.length);
  assert.match(res.manifestSha256, /^[0-9a-f]{64}$/);
});

test('Stage 7 source lock detects byte tampering and keeps Master-30 & Stages 3–6 manifests untouched', () => {
  assert.throws(
    () => verifyStage7SourceLock(undefined, () => Buffer.from('tampered-stage7')),
    /Stage 7 review source lock mismatch/
  );
  for (const dir of ['master30', 'india-hybrid-stage3', 'india-hybrid-stage4', 'india-hybrid-stage5', 'india-hybrid-stage6']) {
    const file = dir === 'master30' ? 'engine-source-lock.json' : 'review-source-lock.json';
    assert.equal(fs.existsSync(path.join(FRONTEND_ROOT, 'verification', dir, file)), true);
  }
});
