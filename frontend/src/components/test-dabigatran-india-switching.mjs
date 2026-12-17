import assert from 'node:assert/strict';
import { getDabigatranSwitchingAdvice } from '../clinicalRules/dabigatranRules.js';

const advice = getDabigatranSwitchingAdvice({ region: 'INDIA', indication: 'NVAF', crcl: 65 });
assert.equal(advice.status, 'MANUAL_PROTOCOL_REQUIRED');
assert.equal(advice.region, 'INDIA');
assert.equal(advice.actionable, false);
assert.equal(advice.automaticStartTime, false);
assert.equal(advice.automaticDose, false);
assert.equal(advice.bridgingInstruction, false);
assert.match(advice.message, /not a current verified switching protocol/i);
assert.match(advice.message, /No timing or start instruction is generated/i);
assert.ok(Array.isArray(advice.transitions) && advice.transitions.length > 0);
for (const transition of advice.transitions) {
  assert.equal(transition.availability, 'REFERENCE_ONLY');
  assert.ok(transition.evidence, 'Each reference-only transition must retain its evidence metadata');
  assert.equal('timing' in transition, false, 'No unsupported timing is emitted');
  assert.equal('dose' in transition, false, 'No unsupported dose is emitted');
}
console.log('PASS: India Dabigatran switching remains reference-only; no timing, dose, start or bridging instruction is generated.');
