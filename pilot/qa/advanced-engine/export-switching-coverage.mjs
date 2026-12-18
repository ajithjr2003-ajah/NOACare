import assert from 'node:assert/strict';
import { evaluateAnticoagulantSwitch, getAnticoagulantSwitchCoverage } from '../../../frontend/src/components/anticoagulantSwitchRules.js';

const csv = fields => fields.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',');
const rows = ['USA', 'EU', 'INDIA'].flatMap(region => getAnticoagulantSwitchCoverage(region));
assert.equal(rows.length, 168);
assert.equal(new Set(rows.map(row => [row.region, row.from, row.to].join('|'))).size, 168);
console.log(csv([
  'Region', 'From', 'To', 'Executable criterion coverage', 'NVAF default without confirmations',
  'DVT default without confirmations', 'DVT default status', 'Automatic start time',
  'Automatic dose', 'Automatic bridging', 'Review requirement'
]));
for (const row of rows) {
  const base = { region: row.region, currentAnticoagulant: row.from, newAnticoagulant: row.to, age: 68 };
  const nvaf = evaluateAnticoagulantSwitch({ ...base, indication: 'NVAF' });
  const dvt = evaluateAnticoagulantSwitch({ ...base, indication: 'DVT' });
  for (const result of [nvaf, dvt]) {
    assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
    assert.equal(result.startTime, undefined);
    assert.equal(result.dose, undefined);
  }
  assert.equal(row.automaticStartTime, false);
  assert.equal(row.automaticDose, false);
  assert.equal(row.bridgingInstruction, false);
  console.log(csv([
    row.region, row.from, row.to, row.coverage, nvaf.ruleCode, dvt.ruleCode,
    dvt.status, row.automaticStartTime, row.automaticDose, row.bridgingInstruction, row.sourceRequirement
  ]));
}
