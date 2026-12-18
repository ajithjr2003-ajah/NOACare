import { supportsOralToOralPlan, supportsWarfarinToNoacPlan, supportsParenteralToNoacPlan } from '../../../frontend/src/components/warfarinToNoacPlanReview.js';
import { getAdditionalSwitchCriterion } from '../../../frontend/src/components/switchingLabelCriteria.js';
import assert from 'node:assert/strict';
import { evaluateAnticoagulantSwitch, getAnticoagulantSwitchCoverage } from '../../../frontend/src/components/anticoagulantSwitchRules.js';

const csv = fields => fields.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',');
const rows = ['USA', 'EU', 'INDIA'].flatMap(region => getAnticoagulantSwitchCoverage(region));
assert.equal(rows.length, 168);
assert.equal(new Set(rows.map(row => [row.region, row.from, row.to].join('|'))).size, 168);
console.log(csv([
  'Region', 'From', 'To', 'Evidence disposition', 'Executable criterion coverage', 'NVAF default without confirmations',
  'DVT default without confirmations', 'DVT default status', 'Automatic start time',
  'Automatic dose', 'Automatic bridging', 'Review requirement', 'Block condition or remaining clinical gap', 'New label rule ID', 'Primary source', 'Label section', 'Operational status', 'Complete indication scopes'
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
  const executable = row.coverage !== 'MANUAL_REVIEW_REQUIRED';
  const documentary = !executable && (nvaf.sources?.length || dvt.sources?.length);
  const complete = executable && (row.from === 'Warfarin'
    ? supportsWarfarinToNoacPlan(row.region, row.to, 'NVAF')
    : supportsOralToOralPlan(row.region, row.from, row.to, 'NVAF') ||
      supportsParenteralToNoacPlan(row.region, row.from, row.to, 'NVAF'));
  const completeVte = executable && (row.from === 'Warfarin'
    ? supportsWarfarinToNoacPlan(row.region, row.to, 'DVT')
    : supportsParenteralToNoacPlan(row.region, row.from, row.to, 'DVT'));
  const scopes = [complete ? 'Adult NVAF' : '', completeVte ? 'Active adult DVT/PE, verified treatment phase' : ''].filter(Boolean).join('; ');
  const disposition = complete || completeVte ? 'Complete submitted plan in listed indication scope' : executable ? 'Partial executable criterion'
    : documentary ? 'Conditional reference' : row.region === 'INDIA'
      ? 'Unresolved evidence' : 'Unsupported';
  const criterion = getAdditionalSwitchCriterion(row.region, row.from, row.to);
  const gap = complete || completeVte ? 'Complete only in listed indication and verified phase. Incorrect or missing inputs, product identity or unresolved interactions hold or block.'
    : executable && row.to === 'Warfarin'
    ? 'Target warfarin dosing, interaction clearance and monitoring authorization require specialist assessment. Oral overlap inputs, where enabled, are partial checks; verify actual monitoring history and the complete cessation plan.'
    : executable
    ? 'Review the verified plan, omitted/ceased source, target dose eligibility, overlapping medicines, applicable lead-in, and monitoring. A failed criterion blocks.'
    : row.to === 'Warfarin' ? 'Need product-specific overlap or bridge workflow, renal timing if applicable, and reliable pre-/post-dose INR endpoint with monitoring.'
    : [row.from, row.to].includes('Fondaparinux') ? 'Need explicit product-specific fondaparinux coverage, route, timing, renal limits and overlap disposition.'
    : row.region === 'INDIA' ? 'Need current authorized source and target presentations plus direction-specific instructions from the approved local label.'
    : ['UFH', 'LMWH'].some(drug => [row.from, row.to].includes(drug))
      ? 'Need direction-specific product evidence for route, infusion or dose timing, overlap/lead-in and monitoring or an implemented target regimen.'
      : 'Need direction-specific product evidence and peer-label checks for previous-dose timing, omission, overlap, target eligibility and monitoring.';
  console.log(csv([
    row.region, row.from, row.to, disposition, row.coverage, nvaf.ruleCode, dvt.ruleCode,
    dvt.status, row.automaticStartTime, row.automaticDose, row.bridgingInstruction, row.sourceRequirement, gap,
    criterion?.id || '', criterion?.url || (nvaf.sources?.[0]?.url ?? dvt.sources?.[0]?.url ?? ''),
    criterion?.label || (nvaf.sources?.[0]?.label ?? dvt.sources?.[0]?.label ?? ''),
    complete || completeVte ? 'Complete submitted plan comparison in indicated scope; clinician authorization required' : executable ? 'Criterion only; integrated clinician review conditional on target and safety findings' : 'Held for clinician review', scopes
  ]));
}
