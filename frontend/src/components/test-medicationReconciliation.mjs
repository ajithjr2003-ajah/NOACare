import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countUnresolvedMedicationEntries,
  getEffectiveMedicationReconciliationStatus
} from './medicationReconciliation.js';

const resolvedRxNorm = {
  name: 'Example combination',
  source: 'RxNorm',
  rxnormId: '12345',
  ingredientResolutionStatus: 'resolved',
  ingredients: [{ name: 'ingredient A' }]
};

test('empty list defaults to NOT_PERFORMED, not EMPTY_CONFIRMED', () => {
  assert.equal(getEffectiveMedicationReconciliationStatus({
    selectedStatus: 'NOT_PERFORMED',
    medications: []
  }), 'NOT_PERFORMED');
});

test('explicit EMPTY_CONFIRMED is accepted only with an empty list', () => {
  assert.equal(getEffectiveMedicationReconciliationStatus({
    selectedStatus: 'EMPTY_CONFIRMED',
    medications: []
  }), 'EMPTY_CONFIRMED');
  assert.equal(getEffectiveMedicationReconciliationStatus({
    selectedStatus: 'EMPTY_CONFIRMED',
    medications: [{ name: 'Aspirin' }]
  }), 'INCOMPLETE');
});

test('COMPLETE requires at least one recorded, resolved medicine', () => {
  assert.equal(getEffectiveMedicationReconciliationStatus({
    selectedStatus: 'COMPLETE',
    medications: [{ name: 'Aspirin', source: 'Manual' }]
  }), 'COMPLETE');
  assert.equal(getEffectiveMedicationReconciliationStatus({
    selectedStatus: 'COMPLETE',
    medications: []
  }), 'INCOMPLETE');
});

test('unresolved RxNorm products force INCOMPLETE', () => {
  assert.equal(getEffectiveMedicationReconciliationStatus({
    selectedStatus: 'COMPLETE',
    medications: [{
      name: 'Unresolved product',
      source: 'RxNorm',
      rxnormId: '999',
      ingredientResolutionStatus: 'unresolved',
      ingredients: []
    }]
  }), 'INCOMPLETE');
});

test('verified RxNorm ingredients can be reconciled', () => {
  assert.equal(getEffectiveMedicationReconciliationStatus({
    selectedStatus: 'COMPLETE',
    medications: [resolvedRxNorm]
  }), 'COMPLETE');
});

test('INCOMPLETE remains incomplete even when entries are populated', () => {
  assert.equal(getEffectiveMedicationReconciliationStatus({
    selectedStatus: 'INCOMPLETE',
    medications: [{ name: 'Aspirin' }]
  }), 'INCOMPLETE');
});

test('unresolved-entry counter counts unresolved RxNorm and unnamed records', () => {
  assert.equal(countUnresolvedMedicationEntries([
    resolvedRxNorm,
    { name: 'Aspirin', source: 'Manual' },
    { name: 'Unresolved', source: 'RxNorm', rxnormId: '888', ingredients: [] },
    { name: '' }
  ]), 2);
});

test('malformed medication lists cannot confirm absence of medicines', () => {
  for (const medications of [null, {}, 'aspirin', false]) {
    assert.equal(getEffectiveMedicationReconciliationStatus({selectedStatus:'EMPTY_CONFIRMED',medications}),'INCOMPLETE');
    assert.equal(countUnresolvedMedicationEntries(medications),1);
  }
});
test('partially resolved combinations and non-string names remain incomplete', () => {
  for (const medicine of [{...resolvedRxNorm,ingredients:[{name:'aspirin'},{name:''}]},{name:true},{name:['aspirin']},{name:42}])
    assert.equal(getEffectiveMedicationReconciliationStatus({selectedStatus:'COMPLETE',medications:[medicine]}),'INCOMPLETE');
});
