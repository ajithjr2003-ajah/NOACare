import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { verifyStage3SourceLock, verifyStage3AgainstImmutableCommit, STAGE3_LOCKED_FILES } from '../scripts/verify-stage3-lock.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');

test('Stage 3 immutable commit snapshot matches all 18 historical Stage 3 review lock files', () => {
  const res = verifyStage3AgainstImmutableCommit('e6f84936d9ff68a6170b8b6012d972c66335061a');
  assert.equal(res.verified, true);
  assert.equal(res.baselineVersion, '2.0.0-india-hybrid-stage3');
  assert.equal(res.lockedFileCount, STAGE3_LOCKED_FILES.length);
  assert.match(res.manifestSha256, /^[0-9a-f]{64}$/);
});

test('Stage 3 source lock detects modified bytes and leaves historical Master-30 archive untouched', () => {
  assert.throws(
    () => verifyStage3SourceLock(undefined, () => Buffer.from('tampered-source')),
    /Stage 3 review source lock mismatch/
  );
  assert.equal(
    fs.existsSync(path.join(FRONTEND_ROOT, 'verification', 'master30', 'engine-source-lock.json')),
    true
  );
});
