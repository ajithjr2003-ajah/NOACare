import assert from 'node:assert/strict';
import { getMedicationNames, countUnresolvedMedicationEntries } from './noacClinicalRuleAdapter.js';

const medicines = [
  { genericName: 'metformin' },
  { active_ingredient: 'apixaban' },
  { activeIngredient: 'rivaroxaban' },
  { ingredient: 'dabigatran' },
  { name: 'edoxaban' },
  { displayName: 'warfarin' },
  { source: 'RxNorm', rxnormId: '123', ingredientResolutionStatus: 'resolved', ingredients: [{ name: 'amoxicillin' }, { name: 'clavulanic acid' }] },
  { source: 'RxNorm', rxnormId: '456', ingredientResolutionStatus: 'unresolved', ingredients: [] },
  { ingredients: [{ name: 'aspirin' }, { name: 'dipyridamole' }] },
  {}
];
const names = getMedicationNames(medicines);
for (const expected of ['metformin','apixaban','rivaroxaban','dabigatran','edoxaban','warfarin','amoxicillin','clavulanic acid','aspirin','dipyridamole']) {
  assert.ok(names.includes(expected), `Expected normalized ingredient ${expected}`);
}
assert.equal(names.includes(''), false, 'empty ingredient must not be emitted');
assert.equal(countUnresolvedMedicationEntries(medicines), 2, 'unresolved RxNorm and empty object must require review');
assert.deepEqual(getMedicationNames([' aspirin ', '', 'warfarin']), ['aspirin','warfarin']);
console.log('PASS adapter medication ingredient normalization: 13 assertions');

// Partial resolutions retain known ingredients for alerts, but cannot clear reconciliation.
for (const medicine of [
  { genericName: 123 },
  { genericName: 'aspirin', ingredients: [] },
  { genericName: 'aspirin', ingredients: 'aspirin' },
  { ingredients: [{ name: 'aspirin' }, { name: 123 }] },
  { source: 'RxNorm', ingredientResolutionStatus: 'resolved', name: 'aspirin' }
]) assert.equal(countUnresolvedMedicationEntries([medicine]), 1);
assert.equal(countUnresolvedMedicationEntries(null), 1);
assert.deepEqual(getMedicationNames([{ ingredients: [{ name: 'aspirin' }, { name: 123 }] }]), ['aspirin']);
assert.deepEqual(getMedicationNames([{ name: 'aspirin', ingredients: [] }]), []);
console.log('PASS malformed and partial medication resolution holds');
