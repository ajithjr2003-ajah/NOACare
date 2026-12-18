import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../../..');
const manifestPath = path.join(__dirname, 'candidate-manifest.json');

const manifestBuf = fs.readFileSync(manifestPath);
const manifestSha256 = crypto.createHash('sha256').update(manifestBuf).digest('hex');
const manifest = JSON.parse(manifestBuf.toString('utf8'));

if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.files)) {
  console.error('Invalid candidate-manifest.json schema.');
  process.exit(1);
}

const mismatches = [];
for (const entry of manifest.files) {
  const fullPath = path.join(repoRoot, entry.path);
  if (!fs.existsSync(fullPath)) {
    mismatches.push({ path: entry.path, reason: 'missing' });
    continue;
  }
  const buf = fs.readFileSync(fullPath);
  const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
  if (buf.length !== entry.bytes || actualSha !== entry.sha256) {
    mismatches.push({
      path: entry.path,
      reason: 'digest_or_size_mismatch',
      expectedBytes: entry.bytes,
      actualBytes: buf.length,
      expectedSha256: entry.sha256,
      actualSha256: actualSha,
    });
  }
}

if (mismatches.length > 0) {
  console.error(`Candidate manifest verification FAILED (${mismatches.length}/${manifest.files.length} mismatched):`);
  console.error(JSON.stringify(mismatches, null, 2));
  process.exit(1);
}

console.log(
  JSON.stringify(
    {
      status: 'VERIFIED',
      candidateCommit: manifest.candidateCommit,
      releaseStatus: manifest.releaseStatus,
      verifiedFiles: manifest.files.length,
      manifestSha256,
    },
    null,
    2
  )
);
