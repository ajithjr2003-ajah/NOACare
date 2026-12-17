import assert from 'node:assert/strict';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';

const base = {
  anticoagulant: 'apixaban',
  regulatoryRegion: 'USA',
  crcl: 90,
  indication: 'NVAF'
};

const nearMatch = analyzeNoacInteractions({
  ...base,
  medications: [{ name: 'notaspirinylcompound' }]
});
assert(
  nearMatch.alerts.some(a => a.code === 'MEDICINE_NOT_CLASSIFIED'),
  'A substring-like near-match must not be classified as aspirin'
);
assert(
  !nearMatch.alerts.some(a => a.code === 'ANTIPLATELET_BLEEDING_RISK'),
  'A substring-like near-match must not trigger the aspirin/antiplatelet rule'
);

const exactIngredient = analyzeNoacInteractions({
  ...base,
  medications: [{ name: 'aspirin' }]
});
assert(
  exactIngredient.alerts.some(a => a.code === 'ANTIPLATELET_BLEEDING_RISK'),
  'Exact aspirin ingredient should trigger the antiplatelet bleeding review'
);

console.log('PASS: exact ingredient matching rejects substring near-matches and retains exact aspirin detection.');
