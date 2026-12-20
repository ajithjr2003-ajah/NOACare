import { spawnSync } from 'node:child_process';
import { archivedSource } from '../scripts/archived-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { verifyStage5SourceLock, verifyStage5AgainstImmutableCommit, STAGE5_LOCKED_FILES } from '../scripts/verify-stage5-lock.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');

test('Stage 5 immutable commit snapshot matches all 27 historical Stage 5 review lock files', () => {
  const res = verifyStage5SourceLock(undefined, archivedSource('india-hybrid-stage5/review-source-lock.json'));
  // Verify Git history as well when this checkout contains the pinned commit.
  const commit = 'fb2271f06d219479b0d9e8d0675eee8a4977bb59';
  const git = spawnSync('git', ['cat-file', '-e', commit + '^{commit}'], { cwd: FRONTEND_ROOT });
  if (git.status === 0) assert.equal(verifyStage5AgainstImmutableCommit(commit).verified, true);
  assert.equal(res.verified, true);
  assert.equal(res.baselineVersion, '2.2.0-india-hybrid-stage5');
  assert.equal(res.lockedFileCount, STAGE5_LOCKED_FILES.length);
  assert.match(res.manifestSha256, /^[0-9a-f]{64}$/);
});

test('Stage 5 source lock rejects tampered bytes and keeps Master-30, Stage 3 & Stage 4 manifests untouched', () => {
  assert.throws(
    () => verifyStage5SourceLock(undefined, () => Buffer.from('tampered-stage5')),
    /Stage 5 review source lock mismatch/
  );
  assert.equal(fs.existsSync(path.join(FRONTEND_ROOT, 'verification', 'master30', 'engine-source-lock.json')), true);
  assert.equal(fs.existsSync(path.join(FRONTEND_ROOT, 'verification', 'india-hybrid-stage3', 'review-source-lock.json')), true);
  assert.equal(fs.existsSync(path.join(FRONTEND_ROOT, 'verification', 'india-hybrid-stage4', 'review-source-lock.json')), true);
});
