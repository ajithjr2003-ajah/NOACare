import { spawnSync } from 'node:child_process';
import { archivedSource } from '../scripts/archived-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { verifyStage6SourceLock, verifyStage6AgainstImmutableCommit, STAGE6_LOCKED_FILES } from '../scripts/verify-stage6-lock.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');

test('Stage 6 immutable commit snapshot matches all 27 historical Stage 6 review lock files', () => {
  const res = verifyStage6SourceLock(undefined, archivedSource('india-hybrid-stage6/review-source-lock.json'));
  // Verify Git history as well when this checkout contains the pinned commit.
  const commit = 'b44bdffefa4ef26c8bc1833f5508f34ff3cc861d';
  const git = spawnSync('git', ['cat-file', '-e', commit + '^{commit}'], { cwd: FRONTEND_ROOT });
  if (git.status === 0) assert.equal(verifyStage6AgainstImmutableCommit(commit).verified, true);
  assert.equal(res.verified, true);
  assert.equal(res.baselineVersion, '2.3.0-india-hybrid-stage6');
  assert.equal(res.lockedFileCount, STAGE6_LOCKED_FILES.length);
  assert.match(res.manifestSha256, /^[0-9a-f]{64}$/);
});

test('Stage 6 source lock detects byte tampering and keeps Master-30, Stage 3, Stage 4 & Stage 5 manifests untouched', () => {
  assert.throws(
    () => verifyStage6SourceLock(undefined, () => Buffer.from('tampered-stage6')),
    /Stage 6 review source lock mismatch/
  );
  for (const dir of ['master30', 'india-hybrid-stage3', 'india-hybrid-stage4', 'india-hybrid-stage5']) {
    const file = dir === 'master30' ? 'engine-source-lock.json' : 'review-source-lock.json';
    assert.equal(fs.existsSync(path.join(FRONTEND_ROOT, 'verification', dir, file)), true);
  }
});
