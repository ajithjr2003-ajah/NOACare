import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DDI_CLASSIFICATIONS,
  normalizeIndiaHybridDdi,
  normalizeMedicationBrandName,
} from './indiaHybridDdiRegistry.mjs';
import {
  SWITCHING_SUPPORT_TIERS,
  evaluateIndiaHybridSwitching,
} from './indiaHybridSwitching.mjs';
import { evaluateAllIndiaHybridNoacs } from './indiaHybridAdaptiveEngine.mjs';

const basePatient = () => ({
  patient: {
    age: 64,
    sex: 'Male',
    height: 170,
    weight: 72,
    weightUnit: 'kg',
    heightUnit: 'cm',
    creatinine: 0.9,
    creatinineUnit: 'mg/dL',
    liverStatus: 'Normal',
  },
  clinicalInfo: {
    indication: 'NVAF',
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No',
    treatmentStatus: 'Initiating new anticoagulant',
  },
  laboratoryVitals: {
    serumCreatinine: 0.9,
    serumCreatinineUnit: 'mg/dL',
    activeBleeding: 'No',
    renalFunctionStability: 'STABLE',
    childPughCategory: 'A',
  },
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
});

test('DDI engine resolves newly added Indian brand synonyms accurately', () => {
  assert.equal(normalizeMedicationBrandName('Arixtra'), 'fondaparinux');
  assert.equal(normalizeMedicationBrandName('Fragmin'), 'dalteparin');
  assert.equal(normalizeMedicationBrandName('Warfin'), 'warfarin');
  assert.equal(normalizeMedicationBrandName('Uniwarfin'), 'warfarin');
  assert.equal(normalizeMedicationBrandName('Tegretol'), 'carbamazepine');
  assert.equal(normalizeMedicationBrandName('Eptoin'), 'phenytoin');
  assert.equal(normalizeMedicationBrandName('Gardenal'), 'phenobarbital');
  assert.equal(normalizeMedicationBrandName('Forcan'), 'fluconazole');
  assert.equal(normalizeMedicationBrandName('Vorier'), 'voriconazole');
  assert.equal(normalizeMedicationBrandName('Noxafil'), 'posaconazole');
  assert.equal(normalizeMedicationBrandName('Naprosyn'), 'naproxen');
  assert.equal(normalizeMedicationBrandName('St Johns Wort'), "st. john's wort");
  assert.equal(normalizeMedicationBrandName('Azee'), 'azithromycin');
  assert.equal(normalizeMedicationBrandName('Ciplox'), 'ciprofloxacin');
});

test('DDI engine flags parenteral anticoagulant duplication for dalteparin, tinzaparin, lmwh, and ufh', () => {
  for (const agent of ['dalteparin', 'tinzaparin', 'lmwh', 'ufh', 'Fragmin', 'Arixtra']) {
    const res = normalizeIndiaHybridDdi({
      ingredient: 'Apixaban',
      medications: [agent],
      medicationReconciliationStatus: 'COMPLETE',
      crcl: 70,
      indication: 'NVAF',
    });
    assert.equal(res.highestSeverity, DDI_CLASSIFICATIONS.CONTRAINDICATED, `${agent} must be contraindicated`);
    assert.ok(res.compoundAnalysis.duplications.length > 0, `${agent} must trigger duplication flag`);
  }
});

test('DDI engine flags conflicting CYP3A4/P-gp inhibitor + inducer combinations without cancelling out', () => {
  const res = normalizeIndiaHybridDdi({
    ingredient: 'Apixaban',
    medications: ['ketoconazole', 'rifampicin'],
    medicationReconciliationStatus: 'COMPLETE',
    crcl: 75,
    indication: 'NVAF',
  });
  assert.equal(res.highestSeverity, DDI_CLASSIFICATIONS.AVOID_OR_NOT_RECOMMENDED);
  assert.ok(res.compoundAnalysis.conflictingPkDirections.length === 1);
  assert.match(res.compoundAnalysis.conflictingPkDirections[0], /do NOT cancel out/i);

  const moderateMix = normalizeIndiaHybridDdi({
    ingredient: 'Apixaban',
    medications: ['diltiazem', 'oxcarbazepine'],
    medicationReconciliationStatus: 'COMPLETE',
    crcl: 75,
    indication: 'NVAF',
  });
  assert.equal(moderateMix.highestSeverity, DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
  assert.ok(moderateMix.compoundAnalysis.conflictingPkDirections.length === 1);
});

test('DDI engine flags additive bleeding stack for single antiplatelet + single NSAID', () => {
  const res = normalizeIndiaHybridDdi({
    ingredient: 'Rivaroxaban',
    medications: ['Ecosprin', 'Naprosyn'],
    medicationReconciliationStatus: 'COMPLETE',
    crcl: 80,
    indication: 'NVAF',
  });
  assert.equal(res.highestSeverity, DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
  assert.ok(res.compoundAnalysis.additiveBleedingStacks.length === 1);
  assert.match(res.compoundAnalysis.additiveBleedingStacks[0], /antiplatelet/i);
});

test('DDI engine never classifies unknown medication as safe', () => {
  const res = normalizeIndiaHybridDdi({
    ingredient: 'Apixaban',
    medications: ['XyZUnknownCompound999'],
    medicationReconciliationStatus: 'COMPLETE',
    crcl: 80,
    indication: 'NVAF',
  });
  assert.equal(res.highestSeverity, DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
  assert.equal(res.entries[0].classification, DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
});

test('Switching engine handles Acenocoumarol (Acitrom) as evidence gap without fabricating warfarin INR cutoffs', () => {
  const res = evaluateIndiaHybridSwitching({
    ingredient: 'Apixaban',
    currentAnticoagulant: 'Acitrom',
    isSwitching: 'Yes',
    crcl: 65,
    indication: 'NVAF',
    inr: null,
    lastDoseDate: '2026-12-26',
    lastDoseTime: '20:00',
  });
  assert.equal(res.evidenceTier, SWITCHING_SUPPORT_TIERS.REFERENCE_ONLY_EVIDENCE_GAP);
  assert.equal(res.status, 'REFERENCE_ONLY_EVIDENCE_GAP');
  assert.equal(res.inrCheckStatus, 'INR_MISSING');
  assert.match(res.inrThreshold, /NOT automatically substituted/i);
  assert.ok(res.requiredChecks.some((c) => /INR/i.test(c)));
});

test('Switching engine handles Fondaparinux (Arixtra) as evidence gap with overlap prohibition', () => {
  const res = evaluateIndiaHybridSwitching({
    ingredient: 'Rivaroxaban',
    currentAnticoagulant: 'Arixtra',
    isSwitching: 'Yes',
    crcl: 48,
    indication: 'DVT',
    lastDoseDate: '2026-12-26',
    lastDoseTime: '08:00',
  });
  assert.equal(res.evidenceTier, SWITCHING_SUPPORT_TIERS.REFERENCE_ONLY_EVIDENCE_GAP);
  assert.equal(res.status, 'REFERENCE_ONLY_EVIDENCE_GAP');
  assert.ok(res.requiredChecks.some((c) => /simultaneously/i.test(c)));
});

test('Switching engine flags NOAC->NOAC renal prolongation warning at CrCl < 50 and blocks switching on active bleeding', () => {
  const renalSwitch = evaluateIndiaHybridSwitching({
    ingredient: 'Apixaban',
    currentAnticoagulant: 'Rivaroxaban',
    isSwitching: 'Yes',
    crcl: 42,
    indication: 'NVAF',
    lastDoseDate: '2026-12-26',
    lastDoseTime: '08:00',
  });
  assert.ok(renalSwitch.requiredChecks.some((c) => /CrCl 42\.0 mL\/min/i.test(c)));

  const bleedSwitch = evaluateIndiaHybridSwitching({
    ingredient: 'Apixaban',
    currentAnticoagulant: 'Acitrom',
    isSwitching: 'Yes',
    crcl: 70,
    indication: 'NVAF',
    activeBleeding: true,
    lastDoseDate: '2026-12-26',
    lastDoseTime: '08:00',
  });
  assert.equal(bleedSwitch.status, 'HOLD_ACTIVE_BLEEDING');
  assert.ok(bleedSwitch.requiredChecks.some((c) => /Active bleeding/i.test(c)));
});

test('Unknown active bleeding and missing reconciliation never issue a dose; confirmed active bleeding is contraindicated', () => {
  const unknownBleed = basePatient();
  unknownBleed.laboratoryVitals.activeBleeding = 'Unknown';
  unknownBleed.clinicalInfo.activeMajorBleeding = 'Unknown';
  const bleedOut = evaluateAllIndiaHybridNoacs(unknownBleed);
  for (const card of bleedOut.cards) {
    assert.ok(['CONDITIONAL_DOSING', 'REFERENCE_ONLY', 'CONTRAINDICATED_OR_NOT_RECOMMENDED'].includes(card.status), `${card.drug} must not be EVIDENCE_SUPPORTED on unknown bleeding`);
    assert.equal(card.dose, null);
    assert.equal(card.frequency, null);
  }

  const confirmedBleed = basePatient();
  confirmedBleed.laboratoryVitals.activeBleeding = 'Yes';
  confirmedBleed.clinicalInfo.activeMajorBleeding = 'Yes';
  const confirmedOut = evaluateAllIndiaHybridNoacs(confirmedBleed);
  for (const card of confirmedOut.cards) {
    assert.equal(card.status, 'CONTRAINDICATED_OR_NOT_RECOMMENDED', `${card.drug} must be contraindicated on active bleeding`);
    assert.equal(card.dose, null);
  }

  const missingRecon = basePatient();
  missingRecon.medicationReconciliationStatus = '';
  const reconOut = evaluateAllIndiaHybridNoacs(missingRecon);
  for (const card of reconOut.cards) {
    assert.ok(['CONDITIONAL_DOSING', 'REFERENCE_ONLY', 'CONTRAINDICATED_OR_NOT_RECOMMENDED'].includes(card.status), `${card.drug} must not be EVIDENCE_SUPPORTED without reconciliation`);
    assert.equal(card.dose, null);
  }

  const missingScr = basePatient();
  missingScr.patient.creatinine = '';
  missingScr.laboratoryVitals.serumCreatinine = '';
  const scrOut = evaluateAllIndiaHybridNoacs(missingScr);
  assert.equal(scrOut.consistencyValidation.passed, true);
  assert.equal(scrOut.cards.every((c) => c.dose === null), true);
  if (scrOut.adaptiveQuestionnaire.needed) {
    const ids = new Set(scrOut.adaptiveQuestionnaire.questions.map((q) => q.id));
    assert.ok(ids.has('Q_SERUM_CREATININE'), 'must request serum creatinine when missing');
  }
});

test('End-to-end hybrid evaluation preserves consistency validation and deterministic digest with activeBleeding switch hold', () => {
  const input = basePatient();
  input.clinicalInfo.currentAnticoagulant = 'Acitrom';
  input.isSwitching = 'Yes';
  input.medications = ['Ecosprin', 'Naprosyn'];
  input.medicationReconciliationStatus = 'COMPLETE';
  const r1 = evaluateAllIndiaHybridNoacs(input);
  const r2 = evaluateAllIndiaHybridNoacs(input);
  assert.equal(r1.consistencyValidation.passed, true);
  assert.equal(r1.inputDigest, r2.inputDigest);
  assert.equal(r1.cards.length, 4);
  for (const card of r1.cards) {
    assert.equal(card.switchingSummary.direction, 'acenocoumarol->' + card.drug.toLowerCase());
    assert.equal(card.ddiSummary.compoundAnalysis.additiveBleedingStacks.length, 1);
  }
});

test('Confirmed active bleeding holds ALL switching directions and evidence tiers including Edoxaban', () => {
  const sources = ['Warfarin', 'Acitrom', 'Arixtra', 'Enoxaparin', 'UFH', 'Apixaban', 'Rivaroxaban', 'Dabigatran', 'Edoxaban'];
  const targets = ['Apixaban', 'Rivaroxaban', 'Dabigatran', 'Edoxaban'];
  for (const source of sources) {
    for (const target of targets) {
      if (source.toLowerCase() === target.toLowerCase()) continue;
      const res = evaluateIndiaHybridSwitching({
        ingredient: target,
        currentAnticoagulant: source,
        isSwitching: 'Yes',
        crcl: 70,
        indication: 'NVAF',
        inr: source === 'Warfarin' ? '1.8' : null,
        lastDoseDate: '2026-12-26',
        lastDoseTime: '08:00',
        activeBleeding: true,
      });
      assert.equal(res.status, 'HOLD_ACTIVE_BLEEDING', `${source}->${target} must hold on activeBleeding=true`);
      assert.equal(res.evidenceTier, SWITCHING_SUPPORT_TIERS.REFERENCE_ONLY_EVIDENCE_GAP);
      assert.match(res.timingRule, /active.*bleeding/i);
    }
  }
});

test('Contradictory anticoagulant history is rejected and no-switch assessment stays NOT_REQUESTED', () => {
  const conflict = evaluateIndiaHybridSwitching({
    ingredient: 'Apixaban',
    currentAnticoagulant: 'Warfarin',
    recordedSourceAnticoagulant: 'Enoxaparin',
    switchRequestedByHistory: true,
    isSwitching: 'Yes',
    crcl: 70,
    indication: 'NVAF',
  });
  assert.equal(conflict.status, 'SWITCH_SOURCE_REVIEW_REQUIRED');

  const noSwitch = evaluateIndiaHybridSwitching({
    ingredient: 'Apixaban',
    currentAnticoagulant: 'None',
    isSwitching: 'No',
    crcl: 70,
    indication: 'NVAF',
  });
  assert.equal(noSwitch.requested, false);
  assert.equal(noSwitch.status, 'NOT_REQUESTED');
});

test('End-to-end active bleeding propagates HOLD_ACTIVE_BLEEDING across all 4 NOAC cards in orchestrator', () => {
  const input = basePatient();
  input.clinicalInfo.activeMajorBleeding = 'Yes';
  input.laboratoryVitals.activeBleeding = 'Yes';
  input.clinicalInfo.currentAnticoagulant = 'Acitrom';
  input.clinicalInfo.treatmentStatus = 'Switching anticoagulant';
  input.isSwitching = 'Yes';
  const evalOut = evaluateAllIndiaHybridNoacs(input);
  assert.equal(evalOut.consistencyValidation.passed, true);
  for (const card of evalOut.cards) {
    assert.equal(card.status, 'CONTRAINDICATED_OR_NOT_RECOMMENDED');
    assert.equal(card.dose, null);
    assert.equal(card.frequency, null);
    assert.equal(card.switchingSummary.status, 'HOLD_ACTIVE_BLEEDING', `${card.drug} switching must hold on active bleeding`);
  }
});

test('Independent evidence-derived boundary checks: Dabigatran CrCl<30 India contraindication & Edoxaban never issues dose', () => {
  // Pradaxa India PI rev 03-Jan-2020 §4.3: CrCl < 30 mL/min is contraindicated
  const severeRenal = basePatient();
  severeRenal.patient.age = 78;
  severeRenal.patient.weight = 52;
  severeRenal.patient.creatinine = 2.4;
  severeRenal.patient.creatinineRaw = 2.4;
  severeRenal.patient.creatinineUnit = 'mg/dL';
  severeRenal.laboratoryVitals.serumCreatinine = 2.4;
  severeRenal.laboratoryVitals.serumCreatinineRaw = 2.4;
  severeRenal.laboratoryVitals.serumCreatinineUnit = 'mg/dL';
  severeRenal.laboratoryVitals.renalReplacementStatus = 'NONE';
  severeRenal.laboratoryVitals.crcl = null;
  const out = evaluateAllIndiaHybridNoacs(severeRenal);
  assert.ok(out.normalizedUnits.crclMlMin < 30);
  const dab = out.cards.find((c) => c.drug === 'Dabigatran');
  assert.notEqual(dab.status, 'EVIDENCE_SUPPORTED');
  assert.equal(dab.dose, null);
  assert.equal(dab.frequency, null);
  // Zuventus Supexa OD: controlled India PI PDF unavailable -> never emit numerical dose
  const edo = out.cards.find((c) => c.drug === 'Edoxaban');
  assert.notEqual(edo.status, 'EVIDENCE_SUPPORTED');
  assert.equal(edo.dose, null);
});
