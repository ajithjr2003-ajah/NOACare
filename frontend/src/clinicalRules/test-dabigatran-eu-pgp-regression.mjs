import assert from 'node:assert/strict';
import { evaluateDabigatranRules, getDabigatranInteractions } from './dabigatranRules.js';

const base = {
  region: 'USA',
  indication: 'NVAF',
  age: 65,
  crcl: 60,
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  activeBleeding: false
};
const codes = result => result.flags.map(flag => flag.code);
const evaluate = medications => evaluateDabigatranRules({ ...base, region: 'EU', medications });

for (const medicine of [
  'dronedarone',
  'systemic ketoconazole',
  'itraconazole',
  'cyclosporine',
  'ciclosporin',
  'glecaprevir/pibrentasvir fixed-dose combination'
]) {
  const result = evaluate([medicine]);
  assert.ok(codes(result).includes('EU_CONTRAINDICATED_STRONG_PGP_INHIBITOR'), `${medicine} must be blocked`);
  assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW', `${medicine} must block routine pathway`);
  assert.equal(result.doseGenerated, false);
}

for (const medicine of ['amiodarone', 'quinidine', 'verapamil']) {
  const result = evaluate([medicine]);
  assert.ok(codes(result).includes('PGP_INHIBITOR'), `${medicine} must be reviewed`);
  assert.ok(!codes(result).includes('EU_CONTRAINDICATED_STRONG_PGP_INHIBITOR'), `${medicine} must not be misclassified as contraindicated`);
}

const tacrolimus = evaluate(['tacrolimus']);
assert.ok(codes(tacrolimus).includes('PGP_INHIBITOR'));
assert.ok(!codes(tacrolimus).includes('EU_CONTRAINDICATED_STRONG_PGP_INHIBITOR'));

const topical = evaluate([{ name: 'ketoconazole cream', route: 'topical' }]);
assert.ok(!codes(topical).includes('EU_CONTRAINDICATED_STRONG_PGP_INHIBITOR'));

const partialCombo = evaluate(['glecaprevir']);
assert.ok(codes(partialCombo).includes('EU_GLECAPREVIR_PIBRENTASVIR_IDENTITY_UNCONFIRMED'));
assert.ok(!codes(partialCombo).includes('EU_CONTRAINDICATED_STRONG_PGP_INHIBITOR'));

const interactionData = getDabigatranInteractions(['glecaprevir/pibrentasvir']);
assert.equal(interactionData.glecaprevirWithoutPibrentasvir, false);

const adultEuNvaf = evaluateDabigatranRules({ ...base, region: 'EU', medications: [] });
assert.ok(codes(adultEuNvaf).includes('EU_ADULT_PRODUCT_VERIFICATION_REQUIRED'));
assert.equal(adultEuNvaf.doseGenerated, false);

const us = evaluateDabigatranRules({ ...base, region: 'USA', medications: ['dronedarone'] });
assert.ok(!codes(us).includes('EU_CONTRAINDICATED_STRONG_PGP_INHIBITOR'));

console.log('PASS: EU Dabigatran strong P-gp contraindication regression tests (15 assertions).');
