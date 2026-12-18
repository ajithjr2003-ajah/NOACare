/**
 * NOACare India — Stage 4 Versioned Review Source Lock Verifier
 *
 * Preserves historical `verification/master30/engine-source-lock.json` and
 * `verification/india-hybrid-stage3/review-source-lock.json` untouched on disk
 * while enforcing SHA-256 integrity for the Stage 4 (`2.1.0-india-hybrid-stage4`)
 * release candidate.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');
const LOCK_PATH = path.join(FRONTEND_ROOT, 'verification', 'india-hybrid-stage4', 'review-source-lock.json');

export const STAGE4_LOCKED_FILES = [
  'package.json',
  'package-lock.json',
  'src/config/hybridEngineFlag.mjs',
  'src/clinicalRules/indiaHybridEvidenceRegistry.mjs',
  'src/clinicalRules/indiaIngredientEngines.mjs',
  'src/components/indiaHybridDdiRegistry.mjs',
  'src/components/indiaHybridSwitching.mjs',
  'src/components/indiaClinicalConsistencyValidator.mjs',
  'src/components/indiaAdaptiveQuestionnaire.mjs',
  'src/components/indiaTreatmentDurationAndAdmin.mjs',
  'src/components/indiaHybridAdaptiveEngine.mjs',
  'src/components/clinicalUnits.mjs',
  'src/components/clinicalRiskScores.js',
  'src/components/cockcroftGault.mjs',
  'src/components/IndiaHybridCardsPanel.jsx',
  'src/components/MedicationDetails.jsx',
  'src/Dashboard.jsx',
  'src/App.jsx',
  'scripts/india-hybrid-comparator.mjs',
  'scripts/india-hybrid-500-matrix.mjs',
  'scripts/india-hybrid-1500-matrix.mjs',
  'scripts/india-hybrid-3000-matrix.mjs',
  'scripts/india-hybrid-reconciliation-report.mjs',
];

function sha256Buffer(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

export function buildStage4Manifest(readFileFn = (relPath) => fs.readFileSync(path.join(FRONTEND_ROOT, relPath))) {
  const files = STAGE4_LOCKED_FILES.map((relPath) => {
    const buf = readFileFn(relPath);
    return {
      path: relPath,
      sha256: sha256Buffer(buf),
      bytes: buf.length,
    };
  });
  const manifestSha256 = sha256Buffer(Buffer.from(JSON.stringify(files)));
  return {
    schemaVersion: 4,
    baselineVersion: '2.1.0-india-hybrid-stage4',
    historicalLocksPreserved: [
      'verification/master30/engine-source-lock.json',
      'verification/india-hybrid-stage3/review-source-lock.json',
    ],
    manifestSha256,
    files,
  };
}

export function writeStage4SourceLock() {
  const manifest = buildStage4Manifest();
  fs.mkdirSync(path.dirname(LOCK_PATH), { recursive: true });
  fs.writeFileSync(LOCK_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return manifest;
}

export function verifyStage4SourceLock(
  lockPath = LOCK_PATH,
  readFileFn = (relPath) => fs.readFileSync(path.join(FRONTEND_ROOT, relPath))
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
    const err = new Error(`Stage 4 review source lock mismatch (${drifts.map((d) => d.path).join(', ')})`);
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

export function verifyStage4AgainstImmutableCommit(commit = 'da45c42e22fa6728f8ea9bc6d8e9a8a519b9c2c6', lockPath = LOCK_PATH) {
  const repoRoot = path.resolve(FRONTEND_ROOT, '..');
  const stored = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  const expectedByPath = new Map(stored.files.map((f) => [f.path, f.sha256]));
  const readGitBlob = (relPath) => {
    const raw = execFileSync('git', ['show', `${commit}:frontend/${relPath}`], { cwd: repoRoot, maxBuffer: 16 * 1024 * 1024 });
    if (sha256Buffer(raw) === expectedByPath.get(relPath)) return raw;
    return Buffer.from(raw.toString('utf8').replace(/(?<!\r)\n/g, '\r\n'), 'utf8');
  };
  return {
    immutableCommit: commit,
    ...verifyStage4SourceLock(lockPath, readGitBlob),
  };
}

if (process.argv.includes('--write')) {
  const out = writeStage4SourceLock();
  console.log(JSON.stringify({ written: true, lockPath: 'verification/india-hybrid-stage4/review-source-lock.json', manifestSha256: out.manifestSha256, fileCount: out.files.length }, null, 2));
} else if (process.argv.includes('--verify')) {
  console.log(JSON.stringify(verifyStage4SourceLock(), null, 2));
}
