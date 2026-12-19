import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeWeight,
  normalizeHeight,
  normalizeSerumCreatinine,
  resolveUnitAlias,
  convertClinicalValueOnUnitChange,
  calculateClinicalBmi,
  calculateClinicalCrCl,
  LB_TO_KG,
  STONE_TO_KG,
  G_TO_KG,
  INCH_TO_CM,
  FOOT_TO_CM,
  UMOL_PER_MG_DL,
} from './universalClinicalUnits.mjs';
import { renalMeasurementAgrees } from './renalMeasurement.mjs';
import { evaluateAllIndiaHybridNoacs } from './indiaHybridAdaptiveEngine.mjs';

test('exact weight unit conversions and alias resolution', () => {
  assert.equal(resolveUnitAlias('weight', 'kgs'), 'kg');
  assert.equal(resolveUnitAlias('weight', 'LBS'), 'lb');
  assert.equal(resolveUnitAlias('weight', 'gms'), 'g');
  assert.equal(resolveUnitAlias('weight', 'st'), 'stone');
  assert.equal(resolveUnitAlias('weight', 'oz'), null);

  assert.equal(normalizeWeight(70, 'kg').valueKg, 70);
  assert.ok(Math.abs(normalizeWeight(100, 'lb').valueKg - 100 * LB_TO_KG) < 1e-12);
  assert.ok(Math.abs(normalizeWeight(70000, 'g').valueKg - 70000 * G_TO_KG) < 1e-12);
  assert.ok(Math.abs(normalizeWeight(10, 'stone').valueKg - 10 * STONE_TO_KG) < 1e-12);
  assert.equal(normalizeWeight(70, 'oz').ok, false);
  assert.equal(normalizeWeight(-5, 'kg').ok, false);
  assert.equal(normalizeWeight(0, 'lb').ok, false);
  assert.equal(normalizeWeight(Infinity, 'g').ok, false);
});

test('exact height unit conversions and alias resolution', () => {
  assert.equal(resolveUnitAlias('height', 'centimetres'), 'cm');
  assert.equal(resolveUnitAlias('height', 'metres'), 'm');
  assert.equal(resolveUnitAlias('height', 'inches'), 'in');
  assert.equal(resolveUnitAlias('height', 'feet'), 'ft');
  assert.equal(resolveUnitAlias('height', 'ft+in'), 'ft_in');
  assert.equal(resolveUnitAlias('height', 'mm'), null);

  assert.equal(normalizeHeight(170, 'cm').valueCm, 170);
  assert.equal(normalizeHeight(1.7, 'm').valueCm, 170);
  assert.ok(Math.abs(normalizeHeight(67, 'in').valueCm - 67 * INCH_TO_CM) < 1e-12);
  assert.ok(Math.abs(normalizeHeight(5.5, 'ft').valueCm - 5.5 * FOOT_TO_CM) < 1e-12);
  assert.ok(Math.abs(normalizeHeight(5, 'ft_in', 7).valueCm - (5 * FOOT_TO_CM + 7 * INCH_TO_CM)) < 1e-12);
  assert.equal(normalizeHeight(5, 'ft_in', 12).ok, false);
  assert.equal(normalizeHeight(0, 'ft_in', 0).ok, false);
});

test('exact serum creatinine conversions and alias resolution', () => {
  assert.equal(resolveUnitAlias('creatinine', 'umol/L'), 'µmol/L');
  assert.equal(resolveUnitAlias('creatinine', 'μmol/L'), 'µmol/L');
  assert.equal(resolveUnitAlias('creatinine', 'µmol/L'), 'µmol/L');
  assert.equal(resolveUnitAlias('creatinine', 'mg/l'), 'mg/L');
  assert.equal(resolveUnitAlias('creatinine', 'mmol/L'), 'mmol/L');
  assert.equal(resolveUnitAlias('creatinine', 'mg/mL'), null);

  assert.equal(normalizeSerumCreatinine('1.2', 'mg/dL').valueMgDl, 1.2);
  assert.equal(normalizeSerumCreatinine('88.4', 'µmol/L').valueMgDl, 1);
  assert.equal(normalizeSerumCreatinine('132.6', 'umol/L').valueMgDl, 1.5);
  assert.equal(normalizeSerumCreatinine('15', 'mg/L').valueMgDl, 1.5);
  assert.equal(normalizeSerumCreatinine('0.0884', 'mmol/L').valueMgDl, 1);
  assert.ok(Math.abs(normalizeSerumCreatinine('0.1326', 'mmol/L').valueMgDl - (0.1326 * 1000) / UMOL_PER_MG_DL) < 1e-12);
  assert.equal(normalizeSerumCreatinine('1', 'parsec').ok, false);
});

test('unit switching converts numerical values and prevents double conversion', () => {
  const lb = convertClinicalValueOnUnitChange({ quantity: 'weight', rawValue: '70', fromUnit: 'kg', toUnit: 'lb' });
  const backKg = convertClinicalValueOnUnitChange({ quantity: 'weight', rawValue: lb.rawValue, fromUnit: 'lb', toUnit: 'kg' });
  assert.ok(Math.abs(Number(backKg.rawValue) - 70) < 0.01);

  const sameUnit = convertClinicalValueOnUnitChange({ quantity: 'weight', rawValue: '70', fromUnit: 'kg', toUnit: 'kg' });
  assert.equal(sameUnit.rawValue, '70');

  const ftIn = convertClinicalValueOnUnitChange({ quantity: 'height', rawValue: '170', fromUnit: 'cm', toUnit: 'ft_in' });
  assert.equal(ftIn.rawValue, '5');
  assert.ok(Math.abs(Number(ftIn.extraValue) - 6.93) < 0.05);

  const mgL = convertClinicalValueOnUnitChange({ quantity: 'creatinine', rawValue: '1.5', fromUnit: 'mg/dL', toUnit: 'mg/L' });
  assert.equal(mgL.rawValue, '15');
  const backMgDl = convertClinicalValueOnUnitChange({ quantity: 'creatinine', rawValue: mgL.rawValue, fromUnit: 'mg/L', toUnit: 'mg/dL' });
  assert.equal(backMgDl.rawValue, '1.5');
});

test('BMI equivalence across all compatible units with 2-decimal display', () => {
  const metric = calculateClinicalBmi({ weightRaw: 70, weightUnit: 'kg', heightRaw: 175, heightUnit: 'cm' });
  const meters = calculateClinicalBmi({ weightRaw: 70000, weightUnit: 'g', heightRaw: 1.75, heightUnit: 'm' });
  const lbIn = calculateClinicalBmi({ weightRaw: 70 / LB_TO_KG, weightUnit: 'lb', heightRaw: 175 / INCH_TO_CM, heightUnit: 'in' });
  const stFt = calculateClinicalBmi({ weightRaw: 70 / STONE_TO_KG, weightUnit: 'stone', heightRaw: 175 / FOOT_TO_CM, heightUnit: 'ft' });

  assert.equal(metric.complete, true);
  assert.equal(metric.displayBmi, '22.86');
  assert.equal(meters.displayBmi, metric.displayBmi);
  assert.equal(lbIn.displayBmi, metric.displayBmi);
  assert.equal(stFt.displayBmi, metric.displayBmi);

  assert.equal(calculateClinicalBmi({ weightRaw: 0, weightUnit: 'kg', heightRaw: 170, heightUnit: 'cm' }).complete, false);
  assert.equal(calculateClinicalBmi({ weightRaw: 900, weightUnit: 'kg', heightRaw: 170, heightUnit: 'cm' }).implausible, true);
});

test('Cockcroft-Gault CrCl male/female equivalence, low SCr, boundaries and reliability', () => {
  const maleRef = calculateClinicalCrCl({ ageYears: 68, sex: 'male', weightRaw: 75, weightUnit: 'kg', creatinineRaw: 1.5, creatinineUnit: 'mg/dL' });
  const maleUmol = calculateClinicalCrCl({ ageYears: 68, sex: 'male', weightRaw: 75, weightUnit: 'kg', creatinineRaw: 132.6, creatinineUnit: 'umol/L' });
  const maleMgL = calculateClinicalCrCl({ ageYears: 68, sex: 'male', weightRaw: 75000, weightUnit: 'g', creatinineRaw: 15, creatinineUnit: 'mg/L' });
  const maleMmol = calculateClinicalCrCl({ ageYears: 68, sex: 'male', weightRaw: 75 / STONE_TO_KG, weightUnit: 'stone', creatinineRaw: 0.1326, creatinineUnit: 'mmol/L' });
  const femaleRef = calculateClinicalCrCl({ ageYears: 68, sex: 'female', weightRaw: 75, weightUnit: 'kg', creatinineRaw: 1.5, creatinineUnit: 'mg/dL' });

  assert.equal(maleRef.crcl, 50);
  assert.equal(maleRef.displayCrCl, '50.00');
  assert.equal(maleUmol.crcl, 50);
  assert.equal(maleMgL.crcl, 50);
  assert.ok(Math.abs(maleMmol.crcl - 50) < 1e-9);
  assert.ok(Math.abs(femaleRef.crcl - 50 * 0.85) < 1e-12);
  assert.equal(maleRef.egfrSubstituted, false);

  // Never clamp low serum creatinine upward
  const lowScr = calculateClinicalCrCl({ ageYears: 68, sex: 'male', weightRaw: 72, weightUnit: 'kg', creatinineRaw: 0.4, creatinineUnit: 'mg/dL' });
  assert.equal(lowScr.crcl, 180);
  assert.equal(lowScr.unreliable, true);

  // Pediatric and unstable renal flags
  const ped = calculateClinicalCrCl({ ageYears: 12, sex: 'male', weightRaw: 40, weightUnit: 'kg', creatinineRaw: 0.7, creatinineUnit: 'mg/dL' });
  assert.equal(ped.complete, false);
  assert.equal(ped.unreliable, true);

  const aki = calculateClinicalCrCl({ ageYears: 65, sex: 'male', weightRaw: 70, weightUnit: 'kg', creatinineRaw: 1.0, creatinineUnit: 'mg/dL', renalFunctionStability: 'UNSTABLE' });
  assert.equal(aki.unreliable, true);
});

test('all four NOAC hybrid evaluations produce equivalent decisions across unit systems', () => {
  const basePayload = (overrides) => ({
    region: 'India',
    patient: { age: 68, sex: 'male', weight: 75, weightRaw: 75, weightUnit: 'kg', height: 175, heightRaw: 175, heightUnit: 'cm', ...overrides.patient },
    clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', treatmentStatus: 'Newly diagnosed', mechanicalHeartValve: 'No', moderateSevereMitralStenosis: 'No', pregnancyStatus: 'No' },
    laboratoryVitals: { serumCreatinine: 1.5, serumCreatinineRaw: 1.5, serumCreatinineUnit: 'mg/dL', activeBleeding: 'No', renalReplacementStatus: 'NONE', renalFunctionStability: 'STABLE', liverDisease: 'No', cirrhosis: 'No', ...overrides.laboratoryVitals },
    additionalSafety: { recentMajorBleeding: 'No' },
    medicationDetails: { medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED', isSwitching: 'No' },
  });

  const metric = evaluateAllIndiaHybridNoacs(basePayload({}));
  const converted = evaluateAllIndiaHybridNoacs(basePayload({
    patient: { weight: 75, weightRaw: 75 / LB_TO_KG, weightUnit: 'lb', height: 175, heightRaw: 1.75, heightUnit: 'm' },
    laboratoryVitals: { serumCreatinine: 1.5, serumCreatinineRaw: 132.6, serumCreatinineUnit: 'umol/L' },
  }));
  const mgLSet = evaluateAllIndiaHybridNoacs(basePayload({
    patient: { weight: 75, weightRaw: 75000, weightUnit: 'g', height: 175, heightRaw: 175 / INCH_TO_CM, heightUnit: 'in' },
    laboratoryVitals: { serumCreatinine: 1.5, serumCreatinineRaw: 15, serumCreatinineUnit: 'mg/L' },
  }));

  for (const drug of ['Apixaban', 'Rivaroxaban', 'Dabigatran', 'Edoxaban']) {
    const a = metric.cards.find((c) => c.drug === drug || c.ingredient === drug);
    const b = converted.cards.find((c) => c.drug === drug || c.ingredient === drug);
    const c = mgLSet.cards.find((c) => c.drug === drug || c.ingredient === drug);
    assert.ok(a && b && c, `Missing hybrid card for ${drug}`);
    assert.equal(b.status, a.status, `${drug} status mismatch (lb/m/umol)`);
    assert.equal(c.status, a.status, `${drug} status mismatch (g/in/mgL)`);
    assert.equal(b.dose, a.dose, `${drug} dose mismatch (lb/m/umol)`);
    assert.equal(c.dose, a.dose, `${drug} dose mismatch (g/in/mgL)`);
    assert.equal(b.frequency, a.frequency, `${drug} frequency mismatch`);
  }
});

test('legacy unlabelled clinical records remain undisturbed', () => {
  assert.equal(renalMeasurementAgrees({ age: 68, weight: 75, sex: 'male', creatinine: '1' }, { serumCreatinine: '1', crcl: 75 }), true);
});
