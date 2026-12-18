/**
 * NOACare India — Stage 5 Versioned Review Source Lock Verifier (`2.2.0-india-hybrid-stage5`)
 *
 * Preserves Master-30, Stage 3, and Stage 4 historical manifests completely untouched
 * while sealing Stage 5 files across both `frontend/` and `backend/`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(FRONTEND_ROOT, '..');
const LOCK_PATH = path.join(FRONTEND_ROOT, 'verification', 'india-hybrid-stage5', 'review-source-lock.json');

export const STAGE5_LOCKED_FILES = [
  'frontend/package.json',
  'frontend/package-lock.json',
  'frontend/src/config/hybridEngineFlag.mjs',
  'frontend/src/clinicalRules/indiaBrandRegistry.mjs',
  'frontend/src/clinicalRules/indiaHybridEvidenceRegistry.mjs',
  'frontend/src/clinicalRules/indiaIngredientEngines.mjs',
  'frontend/src/components/indiaHybridDdiRegistry.mjs',
  'frontend/src/components/indiaHybridSwitching.mjs',
  'frontend/src/components/indiaClinicalConsistencyValidator.mjs',
  'frontend/src/components/indiaAdaptiveQuestionnaire.mjs',
  'frontend/src/components/indiaTreatmentDurationAndAdmin.mjs',
  'frontend/src/components/indiaHybridAdaptiveEngine.mjs',
  'frontend/src/components/clinicalUnits.mjs',
  'frontend/src/components/clinicalRiskScores.js',
  'frontend/src/components/cockcroftGault.mjs',
  'frontend/src/components/IndiaHybridCardsPanel.jsx',
  'frontend/src/components/MedicationDetails.jsx',
  'frontend/src/Dashboard.jsx',
  'frontend/src/App.jsx',
  'frontend/scripts/india-hybrid-comparator.mjs',
  'frontend/scripts/india-hybrid-500-matrix.mjs',
  'frontend/scripts/india-hybrid-1500-matrix.mjs',
  'frontend/scripts/india-hybrid-3000-matrix.mjs',
  'frontend/scripts/india-hybrid-reconciliation-report.mjs',
  'backend/validation/indiaHybridServerVerifier.cjs',
  'backend/validation/indiaCandidateRecompute.cjs',
  'backend/routes/patients.js',
];

function sha256Buffer(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

export function buildStage5Manifest(readFileFn = (relPath) => fs.readFileSync(path.join(REPO_ROOT, relPath))) {
  const files = STAGE5_LOCKED_FILES.map((relPath) => {
    const buf = readFileFn(relPath);
    return {
      path: relPath,
      sha256: sha256Buffer(buf),
      bytes: buf.length,
    };
  });
  const manifestSha256 = sha256Buffer(Buffer.from(JSON.stringify(files)));
  return {
    schemaVersion: 5,
    baselineVersion: '2.2.0-india-hybrid-stage5',
    historicalLocksPreserved: [
      'frontend/verification/master30/engine-source-lock.json',
      'frontend/verification/india-hybrid-stage3/review-source-lock.json',
      'frontend/verification/india-hybrid-stage4/review-source-lock.json',
    ],
    manifestSha256,
    files,
  };
}

export function writeStage5SourceLock() {
  const manifest = buildStage5Manifest();
  fs.mkdirSync(path.dirname(LOCK_PATH), { recursive: true });
  fs.writeFileSync(LOCK_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return manifest;
}

export function verifyStage5SourceLock(
  lockPath = LOCK_PATH,
  readFileFn = (relPath) => fs.readFileSync(path.join(REPO_ROOT, relPath))
) {
  const stored = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  const drifts = [];
  for (const entry of stored.files) {
    const currentBytes = readFileFn(entry.path);
    const currentSha = sha256Buffer(currentBytes);
    if (currentSha !== entry.sha256) {
      drifts.push({ path: entry.path, expectedSha256: entry.sha256, actualSha256: currentSha });
    }
  }
  const recomputedManifestSha = sha256Buffer(Buffer.from(JSON.stringify(stored.files)));
  if (recomputedManifestSha !== stored.manifestSha256) {
    drifts.push({ path: 'MANIFEST_ROOT', expectedSha256: stored.manifestSha256, actualSha256: recomputedManifestSha });
  }
  if (drifts.length > 0) {
    const err = new Error(`Stage 5 review source lock mismatch (${drifts.map((d) => d.path).join(', ')})`);
    err.drifts = drifts;
    throw err;
  }
  return {
    verified: true,
    baselineVersion: stored.baselineVersion,
    lockedFileCount: stored.files.length,
    manifestSha256: stored.manifestSha256,
  };
}

export function verifyStage5AgainstImmutableCommit(commit = 'fb2271f06d219479b0d9e8d0675eee8a4977bb59', lockPath = LOCK_PATH) {
  const stored = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  const expectedByPath = new Map(stored.files.map((f) => [f.path, f.sha256]));
  const readGitBlob = (relPath) => {
    const raw = execFileSync('git', ['show', `${commit}:${relPath}`], { cwd: REPO_ROOT, maxBuffer: 16 * 1024 * 1024 });
    if (sha256Buffer(raw) === expectedByPath.get(relPath)) return raw;
    return Buffer.from(raw.toString('utf8').replace(/(?<!\r)\n/g, '\r\n'), 'utf8');
  };
  return {
    immutableCommit: commit,
    ...verifyStage5SourceLock(lockPath, readGitBlob),
  };
}

if (process.argv.includes('--write')) {
  const out = writeStage5SourceLock();
  console.log(JSON.stringify({ written: true, lockPath: 'verification/india-hybrid-stage5/review-source-lock.json', manifestSha256: out.manifestSha256, fileCount: out.files.length }, null, 2));
} else if (process.argv.includes('--verify')) {
  console.log(JSON.stringify(verifyStage5SourceLock(), null, 2));
}
