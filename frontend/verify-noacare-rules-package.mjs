import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('./', import.meta.url);
const files = [
  'src/clinicalRules/apixabanRules.js',
  'src/clinicalRules/dabigatranRules.js',
  'src/clinicalRules/edoxabanRules.js',
  'src/clinicalRules/rivaroxabanRules.js',
  'src/components/noacClinicalRuleAdapter.js',
  'src/components/MedicationDetails.jsx'
];
for (const file of files) assert.ok(fs.existsSync(new URL(file, root)), `Missing required file: ${file}`);

const adapter = await import(new URL('src/components/noacClinicalRuleAdapter.js', root));
assert.equal(typeof adapter.evaluateNoacClinicalRules, 'function');
assert.equal(typeof adapter.applyUniversalReviewGates, 'function');
assert.equal(typeof adapter.resolveActiveBleeding, 'function');
assert.equal(typeof adapter.countUnresolvedMedicationEntries, 'function');

const rules = [
  ['apixabanRules.js', 'evaluateApixaban'],
  ['dabigatranRules.js', 'evaluateDabigatranRules'],
  ['edoxabanRules.js', 'evaluateEdoxabanRules'],
  ['rivaroxabanRules.js', 'evaluateRivaroxabanRules']
];
for (const [file, fn] of rules) {
  const module = await import(new URL(`src/clinicalRules/${file}`, root));
  assert.equal(typeof module[fn], 'function', `${fn} export missing in ${file}`);
}

const medicationDetails = fs.readFileSync(new URL('src/components/MedicationDetails.jsx', root), 'utf8');
const adapterSource = fs.readFileSync(new URL('src/components/noacClinicalRuleAdapter.js', root), 'utf8');
assert.ok(!medicationDetails.includes('evaluateRivaroxabanRules'), 'Rivaroxaban UI must not call evaluateRivaroxabanRules separately from the unified pathway');
assert.ok(medicationDetails.includes('evaluateNoacDoseCandidate'), 'Step 4 UI must use the unified dose-candidate pathway');
assert.ok(adapterSource.includes('applyUniversalReviewGates'), 'Shared adapter must apply universal safety gates');
assert.ok(adapterSource.includes('resolveActiveBleeding'), 'Shared adapter must use conservative bleeding resolution');
console.log('PASS four drug rule-engine exports');
console.log('PASS shared adapter and universal safety-gate exports');
console.log('PASS MedicationDetails Rivaroxaban safety-gate integration');
console.log('3/3 package wiring checks passed.');

