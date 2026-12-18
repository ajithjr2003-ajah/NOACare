import test from 'node:test';
import assert from 'node:assert/strict';

import { evaluateAllIndiaHybridNoacs } from '../src/components/indiaHybridAdaptiveEngine.mjs';
import { INDIA_BRAND_REGISTRY, findBrandEntryByAlias } from '../src/clinicalRules/indiaBrandRegistry.mjs';
import { normalizeIndiaHybridDdi, DDI_CLASSIFICATIONS } from '../src/components/indiaHybridDdiRegistry.mjs';
import { getIndiaSwitchingCoverageMatrix } from '../src/components/indiaHybridSwitching.mjs';
import { calculateCockcroftGault } from '../src/components/cockcroftGault.mjs';
import { calculateBmi, calculateCha2ds2vasc, calculateVteBleed } from '../src/components/clinicalRiskScores.js';
import { normalizeWeightToKg, normalizeHeightToCm } from '../src/components/clinicalUnits.mjs';
import { normalizeCreatinine } from '../src/components/renalMeasurement.mjs';

function cleanBase(overrides = {}) {
  return {
    regulatoryRegion: 'India',
    patient: { age: 68, sex: 'male', height: 170, weight: 75, creatinine: '1.0', liverStatus: 'Normal' },
    clinicalInfo: {
      indication: 'NVAF',
      treatmentStatus: 'Newly diagnosed',
      currentAnticoagulant: 'None',
      activeMajorBleeding: 'No',
      majorBleedingLesion: 'No',
      mechanicalValve: 'No',
      rheumaticMitralStenosis: 'No',
      antiphospholipidSyndrome: 'No',
      pregnancy: 'No',
    },
    laboratoryVitals: { serumCreatinine: '1.0', crcl: 75, activeBleeding: 'No' },
    medications: [],
    medicationReconciliationStatus: 'EMPTY_CONFIRMED',
    additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' },
    ...overrides,
  };
}

test('Dabigatran clinician preference PREFER_150 cannot override age >=80, verapamil, or documented bleeding risk', () => {
  // Age 82 with forced PREFER_150 must still enforce mandatory 110 mg BID
  const elderly = evaluateAllIndiaHybridNoacs(cleanBase({
    patient: { age: 82, sex: 'male', height: 170, weight: 75, creatinine: '1.0', liverStatus: 'Normal' },
    clinicalInfo: {
      indication: 'NVAF', treatmentStatus: 'Newly diagnosed', currentAnticoagulant: 'None',
      dabigatranBleedSelection: 'PREFER_150',
      activeMajorBleeding: 'No', majorBleedingLesion: 'No', mechanicalValve: 'No',
      rheumaticMitralStenosis: 'No', antiphospholipidSyndrome: 'No', pregnancy: 'No',
    },
  }));
  const dabEld = elderly.cards.find((c) => c.drug === 'Dabigatran');
  assert.equal(dabEld.status, 'EVIDENCE_SUPPORTED');
  assert.equal(dabEld.dose, '110 mg');
  assert.ok(dabEld.alerts.some((a) => a.includes('PREFER_150 preference rejected')));

  // Age 77 with documented HAS-BLED high bleeding risk + PREFER_150 must remain CONDITIONAL_DOSING (held)
  const highBleed = evaluateAllIndiaHybridNoacs(cleanBase({
    patient: { age: 77, sex: 'male', height: 170, weight: 75, creatinine: '1.1', liverStatus: 'Normal' },
    clinicalInfo: {
      indication: 'NVAF', treatmentStatus: 'Newly diagnosed', currentAnticoagulant: 'None',
      hasbledBleeding: 'Yes', dabigatranBleedSelection: 'PREFER_150',
      activeMajorBleeding: 'No', majorBleedingLesion: 'No', mechanicalValve: 'No',
      rheumaticMitralStenosis: 'No', antiphospholipidSyndrome: 'No', pregnancy: 'No',
    },
  }));
  const dabHb = highBleed.cards.find((c) => c.drug === 'Dabigatran');
  assert.equal(dabHb.status, 'CONDITIONAL_DOSING');
  assert.equal(dabHb.dose, null);
});

test('Structured conditionalRegimens include doseMg, unit, indication, treatmentPhase, evidenceReference & conditions', () => {
  const res = evaluateAllIndiaHybridNoacs(cleanBase({
    patient: { age: 77, sex: 'male', height: 170, weight: 72, creatinine: '1.1', liverStatus: 'Normal' },
  }));
  const dab = res.cards.find((c) => c.drug === 'Dabigatran');
  assert.equal(dab.status, 'CONDITIONAL_DOSING');
  assert.equal(dab.conditionalRegimens.length, 2);
  for (const opt of dab.conditionalRegimens) {
    assert.ok(typeof opt.doseMg === 'number' && opt.doseMg > 0);
    assert.equal(opt.unit, 'mg');
    assert.ok(opt.frequency);
    assert.ok(opt.indication);
    assert.ok(opt.treatmentPhase);
    assert.ok(opt.evidenceReference);
    assert.ok(Array.isArray(opt.eligibilityConditions) && opt.eligibilityConditions.length >= 1);
  }
});

test('Indian Brand Registry, TB Rifampicin combinations (Akurit) & Dual Antiplatelets (Ecosprin Gold) behave safely', () => {
  assert.ok(INDIA_BRAND_REGISTRY.length >= 12);
  assert.equal(findBrandEntryByAlias('Calaptin'), null); // Calaptin is verapamil, NOT a DOAC brand
  assert.equal(findBrandEntryByAlias('Elixaban')?.ingredientKey, 'apixaban');
  assert.equal(findBrandEntryByAlias('Dabigat')?.ingredientKey, 'dabigatran');

  const tbOut = evaluateAllIndiaHybridNoacs(cleanBase({
    medications: [{ name: 'Akurit', route: 'Oral', ingredientResolutionStatus: 'resolved' }],
    medicationReconciliationStatus: 'COMPLETE',
  }));
  for (const c of tbOut.cards) {
    assert.equal(c.status, 'CONTRAINDICATED_OR_NOT_RECOMMENDED');
    assert.equal(c.ddiSummary.highestSeverity, DDI_CLASSIFICATIONS.AVOID_OR_NOT_RECOMMENDED);
  }

  const comboOut = normalizeIndiaHybridDdi({
    ingredient: 'Apixaban',
    medications: [{ name: 'Ecosprin Gold', route: 'Oral', ingredientResolutionStatus: 'resolved' }],
    medicationReconciliationStatus: 'COMPLETE',
  });
  assert.equal(comboOut.highestSeverity, DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
  assert.equal(comboOut.entries[0].normalizedIngredient, 'aspirin_clopidogrel_combo');
});

test('Clinical calculators, unit equivalences, boundaries & switching zero-double-count matrix verify cleanly', () => {
  assert.equal(Number(normalizeWeightToKg('132.277', 'lb').kg.toFixed(2)), 60.0);
  assert.equal(normalizeHeightToCm('5', 'ft_in', '10').cm, 177.8);
  assert.equal(normalizeCreatinine('132.6', 'µmol/L'), '1.5');
  assert.equal(Number(calculateCockcroftGault({ ageYears: 75, weightKg: 60, sex: 'female', creatinineMgDl: 1.5 }).toFixed(2)), 30.69);
  assert.ok(calculateBmi(170, 120) > 41);
  assert.equal(calculateCha2ds2vasc({ heartFailure: 'Yes', hypertension: 'Yes', diabetes: 'Yes', strokeHistory: 'Yes', vascularDisease: 'Yes' }, 76, 'female').score, 9);
  assert.equal(calculateVteBleed({ activeCancer: 'Yes', uncontrolledHypertension: 'Yes', anemia: 'Yes', bleedingHistory: 'Yes', renalDysfunction: 'Yes' }, 65, 'male', 120).status, 'High');

  const sw = getIndiaSwitchingCoverageMatrix();
  assert.equal(sw.totalDirectedNonSelfPairs, 42);
  assert.equal(sw.totalEvaluatedPairs, 36);
  assert.equal(sw.excludedNonNoacCount, 6);
  assert.equal(sw.executableIndiaPiCount + sw.partiallySupportedCount + sw.referenceOnlyGapCount, sw.totalEvaluatedPairs);
  assert.equal(sw.totalEvaluatedPairs + sw.excludedNonNoacCount, sw.totalDirectedNonSelfPairs);
});
