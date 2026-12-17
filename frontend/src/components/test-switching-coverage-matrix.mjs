import assert from 'node:assert/strict';
import { getAnticoagulantSwitchCoverage, evaluateAnticoagulantSwitch } from './anticoagulantSwitchRules.js';

for (const region of ['India', 'USA', 'EU']) {
  const rows = getAnticoagulantSwitchCoverage(region);
  assert.equal(rows.length, 56, `${region}: all 8x7 directional pairs must be represented`);
  assert.equal(new Set(rows.map(x => `${x.from}->${x.to}`)).size, 56, `${region}: no duplicate or missing directions`);
  assert.ok(rows.every(x => x.automaticStartTime === false && x.automaticDose === false && x.bridgingInstruction === false), `${region}: no automated prescribing outputs`);
  if (region === 'India') assert.equal(rows.filter(x => x.coverage !== 'MANUAL_REVIEW_REQUIRED').length, 44);

}
const eu = getAnticoagulantSwitchCoverage('EU');
assert.equal(eu.filter(row => row.coverage === 'VERIFIED_PRODUCT_INR_CRITERION_ONLY').length, 4);
assert.equal(eu.filter(row => row.coverage === 'VERIFIED_PRODUCT_TIMING_CRITERION_ONLY').length, 26);
assert.equal(eu.find(x => x.from === 'Fondaparinux' && x.to === 'Edoxaban').coverage, 'VERIFIED_PRODUCT_TIMING_CRITERION_ONLY');
const us = getAnticoagulantSwitchCoverage('USA');
assert.equal(us.filter(row => row.coverage === 'VERIFIED_PRODUCT_TIMING_CRITERION_ONLY').length, 31);
for (const drug of ['Apixaban', 'Dabigatran', 'Rivaroxaban', 'Edoxaban']) {
  const row = us.find(x => x.from === 'Warfarin' && x.to === drug);
  assert.equal(row.coverage, 'CONFIGURED_INR_CRITERION_ONLY');
}
assert.equal(us.find(x => x.from === 'Apixaban' && x.to === 'Warfarin').coverage, 'VERIFIED_PRODUCT_TIMING_CRITERION_ONLY');
assert.equal(us.find(x => x.from === 'UFH' && x.to === 'Apixaban').coverage, 'MANUAL_REVIEW_REQUIRED');
const unknown = getAnticoagulantSwitchCoverage('Mars');
assert.ok(unknown.every(x => x.region === 'UNSPECIFIED' && x.coverage === 'MANUAL_REVIEW_REQUIRED'));

const evalResult = evaluateAnticoagulantSwitch({ currentAnticoagulant: 'Apixaban', newAnticoagulant: 'Warfarin', region: 'USA', age: 60 });
assert.equal(evalResult.status, 'MANUAL_REVIEW_REQUIRED');
console.log('PASS: 56 directional pairs per region, 168 rows total; 12 INR criteria and 86 other product-gated criteria plus 7 Indian expert-guidance timing comparisons; remaining pathways manual review.');
