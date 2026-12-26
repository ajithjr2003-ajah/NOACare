import { canonicalSuccessorBytes, loadAbbottSuccessorManifest, readSuccessorSource } from '../scripts/abbott-successor-manifest.mjs';
import { archivedSource } from '../scripts/archived-source.mjs';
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

test('historical settings release verifies all 66 archived files without modifying historical locks', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  assert.equal(manifest.clinicalReleaseAuthorization, 'PENDING_INDEPENDENT_CLINICAL_RELEASE_REVIEW');
  assert.equal(manifest.releaseBuildIdentifier, 'noacare-india-ui-settings-units-v1');
  assert.equal(manifest.files.length, manifest.fileCount);

  const original = archivedSource('release-ui-units-settings/release-manifest.json');
  for (const entry of manifest.files) {
    const abs = path.join(REPO_ROOT, entry.path);
    assert.ok(fs.existsSync(abs), `Missing manifest file: ${entry.path}`);
    const actual = crypto.createHash('sha256').update(original(entry.path)).digest('hex');
    assert.equal(actual, entry.sha256, `SHA-256 mismatch for ${entry.path}`);
  }

  for (const dir of ['master30', 'india-hybrid-stage3', 'india-hybrid-stage4', 'india-hybrid-stage5', 'india-hybrid-stage6', 'india-hybrid-stage7']) {
    const file = dir === 'master30' ? 'engine-source-lock.json' : 'review-source-lock.json';
    assert.equal(fs.existsSync(path.join(REPO_ROOT, 'frontend/verification', dir, file)), true);
  }
});

test('Abbott successor verifies current source separately from historical release bytes', () => {
  const {predecessor: current,successor} = loadAbbottSuccessorManifest();
  assert.equal(current.clinicalReleaseAuthorization, 'NOT_ESTABLISHED');
  const paths = new Set(current.files.map(f => f.path));
  assert.equal(paths.size, current.fileCount);
  // All 59 unaffected files must still match the pinned Settings / Units
  // release, even if someone regenerates the workspace manifest.
  const currentHashes = new Map(current.files.map(f => [f.path, f.sha256]));
  const changed = [];
  const predecessor = JSON.parse(fs.readFileSync(MANIFEST_PATH));
  assert.equal(predecessor.files.length, 66);
  for (const file of predecessor.files) {
    assert.ok(paths.has(file.path), file.path);
    if (currentHashes.get(file.path) !== file.sha256) changed.push(file.path);
  }
  assert.deepEqual(changed.sort(), [
    'backend/routes/patients.js', 'frontend/src/App.jsx', 'frontend/src/Dashboard.jsx',
    'frontend/src/components/AssessmentFrame.jsx', 'frontend/src/components/WorkspaceReferencePages.jsx',
    'frontend/src/config/appMetadata.mjs', 'frontend/src/main.jsx'
  ]);
  for (const {path: rel, sha256} of successor.files) {
    assert.equal(crypto.createHash('sha256').update(readSuccessorSource(rel)).digest('hex'),sha256,rel);
  }
});

test('successor permits consistent checkout line endings only for explicitly changed paths', () => {
  const changed = 'frontend/src/components/IndiaHybridCardsPanel.jsx';
  const unchanged = 'backend/.gitignore';
  const recovered = 'frontend/src/App.jsx';
  const lf = Buffer.from('a\nb\n');
  const crlf = Buffer.from('a\r\nb\r\n');
  assert.deepEqual(canonicalSuccessorBytes(changed,crlf),lf);
  assert.deepEqual(canonicalSuccessorBytes(changed,lf),lf);
  assert.deepEqual(canonicalSuccessorBytes(unchanged,crlf),crlf);
  assert.deepEqual(canonicalSuccessorBytes(recovered,crlf),lf);
  assert.throws(()=>canonicalSuccessorBytes(changed,Buffer.from('a\r\nb\n')),/Mixed or invalid/);
  assert.throws(()=>canonicalSuccessorBytes(changed,Buffer.from([255])),/Invalid successor UTF-8/);
});

test('pinned synthetic migration is byte exact including its original final CRLF', () => {
  const rel='backend/migrations/001_schema_migrations.sql';
  const raw=fs.readFileSync(path.join(REPO_ROOT,rel));
  assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),'813cb9186b5229fa085bb7d1bd3b4f0b4a044cf4395b17b48272929da84a06bb');
  assert.deepEqual(canonicalSuccessorBytes(rel,raw),raw);
  const attrs=fs.readFileSync(path.join(REPO_ROOT,'.gitattributes'),'utf8');
  assert.match(attrs,/backend\/migrations\/001_schema_migrations\.sql -text/);
});
