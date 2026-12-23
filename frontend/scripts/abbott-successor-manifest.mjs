// Current documentary-integration source verification; historical locks remain byte-exact.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const predecessorDigest = '4e51b96e81870b32af4e48924552bc90bc463e00996aa1662b87124b5413e528';
export const changedPaths = Object.freeze([
  'frontend/src/components/IndiaHybridCardsPanel.jsx',
  'frontend/src/components/indiaHybridAdaptiveEngine.mjs',
  'frontend/tests/release-successor-manifest.test.mjs',
  'frontend/tests/update30-unified-review.test.mjs',
]);
export const addedPaths = Object.freeze([
  'frontend/scripts/abbott-successor-manifest.mjs',
  'frontend/src/clinicalRules/indiaAbbottDabigatranEvidenceReview.mjs',
  'frontend/src/components/indiaAbbottDabigatranAuditedComparison.mjs',
  'frontend/src/components/indiaAbbottDabigatranResearchEngine.mjs',
  'frontend/tests/india-abbott-dabigatran-evidence-review.test.mjs',
  'frontend/tests/india-abbott-dabigatran-research-integration.test.mjs',
  'frontend/verification/abbott-dablexa-review/README.md',
  'frontend/verification/abbott-dablexa-review/stage4-7-regression.txt',
  'frontend/verification/abbott-dablexa-review/test-results.txt',
]);
const canonicalPaths = new Set([...changedPaths,...addedPaths]);
const predecessorManifestPath = 'NOACare-1.06-Source-Manifest.json';

// Only these explicitly declared successor text files are permitted to have a
// consistent Windows CRLF checkout. Mixed endings, bare CR and non-UTF8 are
// refused. The pinned 1.06 manifest document itself accepts the same checkout
// conversion; every unchanged predecessor source entry and all older archived
// manifests remain strictly byte-exact.
export function canonicalSuccessorBytes(path, raw) {
  if (!canonicalPaths.has(path) && path !== predecessorManifestPath) return raw;
  const text = raw.toString('utf8');
  if (!Buffer.from(text,'utf8').equals(raw)) throw Error('Invalid successor UTF-8: '+path);
  if (!text.includes('\r')) return raw;
  const normalized = text.replace(/\r\n/g,'\n');
  if (normalized.includes('\r') || normalized.replace(/\n/g,'\r\n') !== text)
    throw Error('Mixed or invalid successor line endings: '+path);
  return Buffer.from(normalized,'utf8');
}
export function readSuccessorSource(path) {
  return canonicalSuccessorBytes(path,readFileSync(resolve(repoRoot,path)));
}
export function loadAbbottSuccessorManifest() {
  const bytes = canonicalSuccessorBytes(predecessorManifestPath, readFileSync(resolve(repoRoot,predecessorManifestPath)));
  if (sha(bytes) !== predecessorDigest) throw Error('Historical 1.06 manifest changed');
  const predecessor = JSON.parse(bytes);
  const successor = JSON.parse(readFileSync(resolve(repoRoot,'NOACare-1.06-Abbott-Source-Manifest.json')));
  const old = new Map(predecessor.files.map(f=>[f.path,f.sha256]));
  const current = new Map(successor.files.map(f=>[f.path,f.sha256]));
  const actualAdded = [...current.keys()].filter(p=>!old.has(p)).sort();
  const actualChanged = [...old.keys()].filter(p=>current.has(p)&&old.get(p)!==current.get(p)).sort();
  const same = (a,b)=>JSON.stringify(a)===JSON.stringify(b);
  if (successor.clinicalReleaseAuthorization !== 'NOT_ESTABLISHED' ||
      successor.baselineSha256 !== predecessorDigest ||
      successor.fileCount !== successor.files.length ||
      current.size !== successor.fileCount ||
      successor.fileCount !== predecessor.fileCount + addedPaths.length ||
      [...old.keys()].some(p=>!current.has(p)) ||
      !same(actualAdded,[...addedPaths].sort()) ||
      !same(actualChanged,[...changedPaths].sort()) ||
      !same(successor.added,actualAdded) || !same(successor.changed,actualChanged) ||
      successor.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256))) throw Error('Invalid Abbott successor manifest delta');
  return {predecessor,successor};
}
