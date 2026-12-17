import test from 'node:test';
import assert from 'node:assert/strict';
import { initialSwitchSelection, switchingIntentAgrees } from '../src/components/assessmentStageConsistency.mjs';

test('Update16: new switching workflow defaults medication intent from clinician-selected diagnosis status', () => {
  assert.equal(initialSwitchSelection({}, { treatmentStatus: 'Switching anticoagulant' }), 'Yes');
});
test('Update16: non-switching treatment pathways retain the No default', () => {
  for (const treatmentStatus of ['Newly diagnosed', 'Already on NOAC']) {
    assert.equal(initialSwitchSelection({}, { treatmentStatus }), 'No');
  }
});
test('Update16: explicitly saved Step 4 choices are not silently overwritten by Step 2', () => {
  assert.equal(initialSwitchSelection({ isSwitching: 'No' }, { treatmentStatus: 'Switching anticoagulant' }), 'No');
  assert.equal(initialSwitchSelection({ isSwitching: 'Yes' }, { treatmentStatus: 'Newly diagnosed' }), 'Yes');
});
test('Update16: aligned Step 2 and Step 4 statuses are accepted', () => {
  assert.equal(switchingIntentAgrees({ treatmentStatus: 'Switching anticoagulant' }, 'Yes'), true);
  assert.equal(switchingIntentAgrees({ treatmentStatus: 'Newly diagnosed' }, 'No'), true);
  assert.equal(switchingIntentAgrees({ treatmentStatus: 'Already on NOAC' }, 'No'), true);
});
test('Update16: contradictory switching status is rejected in both directions', () => {
  for (const [status, switching] of [
    ['Switching anticoagulant', 'No'], ['Newly diagnosed', 'Yes'], ['Already on NOAC', 'Yes']
  ]) assert.equal(switchingIntentAgrees({ treatmentStatus: status }, switching), false);
});
test('Update16: missing or malformed Step 2 status cannot pass', () => {
  for (const value of [undefined, null, ['Switching anticoagulant'], {}, 'Other']) {
    assert.equal(switchingIntentAgrees({ treatmentStatus: value }, 'Yes'), false);
  }
});
test('Update16: only explicit Yes or No in Step 4 satisfies the consistency check', () => {
  for (const value of [undefined, null, ['Yes'], 'yes', true]) {
    assert.equal(switchingIntentAgrees({ treatmentStatus: 'Switching anticoagulant' }, value), false);
  }
});

test('Update16: medication-step UI statically wires both initialization and pre-save consistency gate', async () => {
  const { readFile } = await import('node:fs/promises');
  const { fileURLToPath } = await import('node:url');
  const source = await readFile(new URL('../src/components/MedicationDetails.jsx', import.meta.url), 'utf8');
  assert.ok(source.includes('initialSwitchSelection(initialData, clinicalInfo)'));
  assert.ok(source.includes('if (!switchingIntentAgrees(clinicalInfo, isSwitching))'));
  assert.ok(source.includes('Review both steps before continuing.'));
});
