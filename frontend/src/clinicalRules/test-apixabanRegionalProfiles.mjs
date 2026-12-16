import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateApixaban, APixabanRules } from './apixabanRules.js';

const base = {
  indication: 'NVAF', age: 65, weightKg: 75, crcl: 80,
  serumCreatinineMgDl: 1.0, childPughClass: 'A', medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED', unresolvedMedicationCount: 0,
  activePathologicalBleeding: 'No', severeHypersensitivity: 'No',
  hepaticCoagulopathyWithBleedingRisk: 'No', mechanicalHeartValve: 'No',
  triplePositiveAPS: 'No', pregnancy: 'No', breastfeeding: 'No'
};
const run = (overrides = {}, profile) => evaluateApixaban(
  { ...base, ...overrides },
  { labelProfile: profile, region: profile === "FDA_US_PI" ? "USA" : profile === "EMA_EU_PI" ? "EU" : "INDIA" }
);

test('FDA and EMA profiles are separate supported evidence profiles', () => {
  assert.ok(APixabanRules.supportedProfiles.includes('FDA_US_PI'));
  assert.ok(APixabanRules.supportedProfiles.includes('EMA_EU_PI'));
  assert.match(APixabanRules.sources.FDA_US_PI, /Reference ID 5822317/);
  assert.match(APixabanRules.sources.EMA_EU_PI, /10-Apr-2026/);
});

test('USA NVAF standard dose is 5 mg twice daily', () => {
  const r = run({}, 'FDA_US_PI');
  assert.equal(r.dose, '5 mg');
  assert.equal(r.frequency, 'Twice daily');
  assert.equal(r.sourceProfile, 'FDA_US_PI');
});

test('USA NVAF two of three reduction criteria produces 2.5 mg twice daily', () => {
  const r = run({ age: 80, weightKg: 60, serumCreatinineMgDl: 1.0 }, 'FDA_US_PI');
  assert.equal(r.dose, '2.5 mg');
});

test('USA NVAF does not import EU CrCl 15-29 automatic dose reduction', () => {
  const r = run({ crcl: 20 }, 'FDA_US_PI');
  assert.equal(r.dose, '5 mg');
  assert.ok(!r.warnings.some(x => /CrCl 15–29/.test(x)));
});

test('EU NVAF CrCl 15-29 uses 2.5 mg twice daily', () => {
  const r = run({ crcl: 20 }, 'EMA_EU_PI');
  assert.equal(r.dose, '2.5 mg');
  assert.match(r.instructions.join(' '), /CrCl 15–29/);
});

test('EU NVAF CrCl 30 or above retains two-of-three reduction criteria', () => {
  const standard = run({ crcl: 30 }, 'EMA_EU_PI');
  const reduced = run({ crcl: 30, age: 80, weightKg: 60 }, 'EMA_EU_PI');
  assert.equal(standard.dose, '5 mg');
  assert.equal(reduced.dose, '2.5 mg');
});

test('USA Child-Pugh B provides no dose recommendation', () => {
  const r = run({ childPughClass: 'B' }, 'FDA_US_PI');
  assert.equal(r.dose, null);
  assert.match(r.warnings.join(' '), /dosing recommendations cannot be provided/i);
});

test('EU pregnancy profile uses the EMA precautionary wording', () => {
  const r = run({ pregnancy: 'Yes' }, 'EMA_EU_PI');
  assert.equal(r.dose, null);
  assert.match(r.warnings.join(' '), /preferable to avoid apixaban during pregnancy/i);
});

test('EU Child-Pugh B is cautionary, not automatically blocked', () => {
  const r = run({ childPughClass: 'B' }, 'EMA_EU_PI');
  assert.equal(r.dose, '5 mg');
  assert.ok(r.information.some(x => /EMA Eliquis SmPC.*use with caution/i.test(x)));
});

test('USA strong dual inhibitor suppresses dose and requires manual interaction review', () => {
  const r = run({ medications: ['ketoconazole'], medicationReconciliationStatus: 'COMPLETE' }, 'FDA_US_PI');
  assert.equal(r.dose, null);
  assert.equal(r.doseGenerated, false);
  assert.match(r.warnings.join(' '), /50% dose reduction/i);
});

test('EU strong dual inhibitor is not recommended and suppresses dose', () => {
  const r = run({ medications: ['ketoconazole'], medicationReconciliationStatus: 'COMPLETE' }, 'EMA_EU_PI');
  assert.equal(r.dose, null);
  assert.equal(r.doseGenerated, false);
  assert.match(r.warnings.join(' '), /not recommended/i);
});

test('USA strong dual inducer is avoided', () => {
  const r = run({ medications: ['rifampicin'], medicationReconciliationStatus: 'COMPLETE' }, 'FDA_US_PI');
  assert.equal(r.dose, null);
  assert.match(r.warnings.join(' '), /avoid concomitant use/i);
});

test('EU strong dual inducer differs by treatment versus prevention indication', () => {
  const treatment = run({ indication: 'DVT', treatmentDay: 10, medications: ['rifampicin'], medicationReconciliationStatus: 'COMPLETE' }, 'EMA_EU_PI');
  const prevention = run({ medications: ['rifampicin'], medicationReconciliationStatus: 'COMPLETE' }, 'EMA_EU_PI');
  assert.equal(treatment.dose, null);
  assert.match(treatment.warnings.join(' '), /not recommended for DVT\/PE treatment/i);
  assert.equal(prevention.dose, '5 mg');
  assert.match(prevention.warnings.join(' '), /use with caution/i);
});

test('LVT remains specialist review only in USA and EU profiles', () => {
  for (const profile of ['FDA_US_PI', 'EMA_EU_PI']) {
    const r = run({ indication: 'LVT' }, profile);
    assert.equal(r.dose, null);
    assert.match(r.warnings.join(' '), /LVT/i);
  }
});

test("direct evaluator rejects a mismatched region", () => {
  const r = evaluateApixaban(base, { labelProfile: "FDA_US_PI", region: "INDIA" });
  assert.equal(r.dose, null);
  assert.equal(r.doseGenerated, false);
  assert.match(r.warnings.join(" "), /requires region USA/i);
});

test("direct evaluator rejects a missing region", () => {
  const r = evaluateApixaban(base, { labelProfile: "EMA_EU_PI" });
  assert.equal(r.dose, null);
  assert.equal(r.doseGenerated, false);
  assert.match(r.warnings.join(" "), /missing region/i);
});