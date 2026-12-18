import assert from 'node:assert/strict';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';

const base = {
  anticoagulant: 'apixaban',
  regulatoryRegion: 'USA',
  crcl: 90,
  indication: 'NVAF'
};

const genericOnly = analyzeNoacInteractions({
  ...base,
  medications: [{ genericName: 'aspirin' }]
});
assert(
  genericOnly.alerts.some(a => a.code === 'ANTIPLATELET_BLEEDING_RISK'),
  'genericName-only medication object must be screened'
);

const ingredientOnly = analyzeNoacInteractions({
  ...base,
  medications: [{ ingredient: 'ibuprofen' }]
});
assert(
  ingredientOnly.alerts.some(a => a.code === 'NSAID_BLEEDING_RISK'),
  'ingredient-only medication object must be screened'
);

const displayOnly = analyzeNoacInteractions({
  ...base,
  medications: [{ displayName: 'clopidogrel' }]
});
assert(
  displayOnly.alerts.some(a => a.code === 'ANTIPLATELET_BLEEDING_RISK'),
  'displayName-only medication object must be screened'
);

const unidentified = analyzeNoacInteractions({
  ...base,
  medications: [{ source: 'manual', id: 'unknown-1' }]
});
assert(
  unidentified.alerts.some(a => a.code === 'MEDICATION_ENTRY_UNIDENTIFIED'),
  'unidentified medication must create an explicit review alert'
);

const exactName = analyzeNoacInteractions({
  ...base,
  medications: [{ name: 'notaspirinylcompound' }]
});
assert(
  exactName.alerts.some(a => a.code === 'MEDICINE_NOT_CLASSIFIED'),
  'exact ingredient matching must continue to reject substring near-matches'
);
assert(
  !exactName.alerts.some(a => a.code === 'ANTIPLATELET_BLEEDING_RISK'),
  'near-match must not be classified as aspirin'
);

console.log('PASS: medication object normalization and unidentified-entry review tests.');
