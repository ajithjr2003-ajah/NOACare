import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAllIndiaHybridNoacs } from '../src/components/indiaHybridAdaptiveEngine.mjs';

function calcCrCl(age, weightKg, scrMgDl, sex) {
  const base = ((140 - age) * weightKg) / (72 * scrMgDl);
  return String(sex).toLowerCase() === 'female' ? base * 0.85 : base;
}

function makeCase({ age = 68, sex = 'Male', weight = 72, height = 172, scr = 1.0, indication = 'NVAF', phase = 'CONTINUATION', clinicalExtra = {}, meds = [], labExtra = {} } = {}) {
  const crcl = calcCrCl(age, weight, scr, sex);
  return evaluateAllIndiaHybridNoacs({
    regulatoryRegion: 'India',
    patient: {
      patientId: `SYN-DAB-${age}-${indication}`,
      age: String(age),
      sex,
      height: String(height),
      weight: String(weight),
      weightUnit: 'kg',
      heightUnit: 'cm',
      creatinine: String(scr),
      creatinineRaw: String(scr),
      creatinineUnit: 'mg/dL',
      liverStatus: 'Normal',
    },
    clinicalInfo: {
      indication,
      treatmentPhase: phase,
      activeMajorBleeding: 'No',
      bleedingHistory: 'No',
      recentMajorBleeding: 'No',
      anaemia: 'No',
      mechanicalValve: 'No',
      rheumaticMitralStenosis: 'No',
      antiphospholipidSyndrome: 'No',
      pregnancy: 'No',
      currentAnticoagulant: 'None',
      treatmentStatus: 'Initiating new anticoagulant',
      ...clinicalExtra,
    },
    laboratoryVitals: {
      serumCreatinine: String(scr),
      serumCreatinineRaw: String(scr),
      serumCreatinineUnit: 'mg/dL',
      creatinineClearance: crcl,
      crcl,
      crclMethod: 'Cockcroft-Gault',
      activeBleeding: 'No',
      renalFunctionStability: 'STABLE',
      renalReplacementStatus: 'NONE',
      childPughCategory: 'A',
      hepaticDiseaseWithCoagulopathy: 'No',
      ...labExtra,
    },
    medications: meds,
    medicationReconciliationStatus: meds.length > 0 ? 'COMPLETE' : 'EMPTY_CONFIRMED',
    isSwitching: 'No',
    currentAnticoagulant: 'None',
  });
}

const dabOf = (r) => r.cards.find((c) => c.drug === 'Dabigatran');
const dabQ = (r) => r.adaptiveQuestionnaire.questions.find((q) => q.id === 'Q_DABIGATRAN_BLEED_OPTION');

test('Exact Stage 6 case: 82F 58kg SCr 0.9 (CrCl 44.13) NVAF resolves directly to 110 mg BID with no 150 mg questionnaire', () => {
  const r = makeCase({ age: 82, sex: 'Female', weight: 58, height: 160, scr: 0.9 });
  const dab = dabOf(r);
  assert.equal(dab.status, 'EVIDENCE_SUPPORTED');
  assert.equal(dab.dose, '110 mg');
  assert.match(dab.frequency, /Twice daily.*whole/i);
  assert.equal(dabQ(r), undefined);
  assert.equal(r.consistencyValidation.passed, true);
});

test('Age 79 vs 80 threshold: 79 remains discretionary conditional choice; 80 resolves directly to mandatory 110 mg BID', () => {
  const r79 = makeCase({ age: 79, sex: 'Male', weight: 75, scr: 0.9 });
  const r80 = makeCase({ age: 80, sex: 'Male', weight: 75, scr: 0.9 });
  assert.equal(dabOf(r79).status, 'CONDITIONAL_DOSING');
  assert.ok(dabQ(r79), 'Age 79 should ask discretionary selection');
  assert.deepEqual(dabQ(r79).options.map((o) => o.value).sort(), ['PREFER_110', 'PREFER_150']);
  assert.equal(dabOf(r80).status, 'EVIDENCE_SUPPORTED');
  assert.equal(dabOf(r80).dose, '110 mg');
  assert.equal(dabQ(r80), undefined);
});

test('Age 80 with moderate renal impairment (CrCl 30-50) resolves to mandatory 110 mg BID', () => {
  const r = makeCase({ age: 80, sex: 'Female', weight: 60, scr: 1.0 }); // CrCl ~42.5
  assert.equal(dabOf(r).status, 'EVIDENCE_SUPPORTED');
  assert.equal(dabOf(r).dose, '110 mg');
  assert.equal(dabQ(r), undefined);
});

test('Age 80 with low body weight (48 kg) resolves to mandatory 110 mg BID', () => {
  const r = makeCase({ age: 80, sex: 'Female', weight: 48, height: 152, scr: 0.8 }); // CrCl ~42.5
  assert.equal(dabOf(r).status, 'EVIDENCE_SUPPORTED');
  assert.equal(dabOf(r).dose, '110 mg');
  assert.equal(dabQ(r), undefined);
});

test('Verapamil with moderate renal impairment holds for DDI adjudication with ONLY 110 mg BID and no PREFER_150 option', () => {
  const r = makeCase({
    age: 66,
    sex: 'Male',
    weight: 68,
    scr: 1.5, // CrCl ~46.6
    meds: [{ name: 'Verapamil', genericName: 'verapamil', dose: '80 mg', route: 'Oral', reconciliationStatus: 'CONFIRMED' }],
  });
  const dab = dabOf(r);
  assert.equal(dab.status, 'CONDITIONAL_DOSING');
  assert.equal(dab.dose, null);
  assert.ok(dab.conditionalRegimens.length > 0 && dab.conditionalRegimens.every((c) => c.dose === '110 mg'));
  assert.equal(dabQ(r), undefined);
  assert.equal(r.consistencyValidation.passed, true);
});

test('Mandatory age 80 + discretionary HAS-BLED bleeding risk enforces 110 mg BID with no 150 mg choice', () => {
  const r = makeCase({ age: 80, sex: 'Male', weight: 72, scr: 1.0, clinicalExtra: { hasbledBleeding: 'Yes' } });
  assert.equal(dabOf(r).status, 'EVIDENCE_SUPPORTED');
  assert.equal(dabOf(r).dose, '110 mg');
  assert.equal(dabQ(r), undefined);
});

test('Tampered PREFER_150 rejected on age 82, verapamil, and high bleeding risk; zero 150 mg conditional cards offered', () => {
  const rAge = makeCase({ age: 82, sex: 'Female', weight: 58, height: 160, scr: 0.9, clinicalExtra: { dabigatranBleedSelection: 'PREFER_150' } });
  assert.equal(dabOf(rAge).dose, '110 mg');
  assert.ok(dabOf(rAge).alerts.some((a) => a.includes('PREFER_150 preference rejected')));

  const rHb = makeCase({ age: 77, sex: 'Male', weight: 75, scr: 1.1, clinicalExtra: { hasbledBleeding: 'Yes', dabigatranBleedSelection: 'PREFER_150' } });
  assert.equal(dabOf(rHb).status, 'CONDITIONAL_DOSING');
  assert.equal(dabOf(rHb).dose, null);
  assert.ok(dabOf(rHb).conditionalRegimens.every((c) => c.dose !== '150 mg'));
  assert.ok(dabOf(rHb).alerts.some((a) => a.includes('PREFER_150 preference rejected')));

  const rHbUnselected = makeCase({ age: 77, sex: 'Male', weight: 75, scr: 1.1, clinicalExtra: { hasbledBleeding: 'Yes' } });
  assert.ok(dabQ(rHbUnselected));
  assert.deepEqual(dabQ(rHbUnselected).options.map((o) => o.value), ['PREFER_110']);
});

test('Compatible PREFER_110 selection accepted for discretionary age 77 moderate renal case', () => {
  const r = makeCase({ age: 77, sex: 'Male', weight: 72, scr: 1.1, clinicalExtra: { dabigatranBleedSelection: 'PREFER_110' } });
  assert.equal(dabOf(r).status, 'EVIDENCE_SUPPORTED');
  assert.equal(dabOf(r).dose, '110 mg');
});

test('NVAF conditional instructions omit VTE parenteral lead-in wording; acute DVT retains lead-in wording', () => {
  const rNvaf = makeCase({ age: 77, sex: 'Male', weight: 72, scr: 1.1 });
  for (const reg of dabOf(rNvaf).conditionalRegimens) {
    assert.doesNotMatch(`${reg.condition} ${(reg.eligibilityConditions || []).join(' ')}`, /parenteral lead-in|\bVTE\b/i);
  }
  const rDvt = makeCase({ age: 82, sex: 'Female', weight: 58, height: 160, scr: 0.9, indication: 'DVT', phase: 'INITIAL' });
  assert.equal(dabOf(rDvt).status, 'CONDITIONAL_DOSING');
  assert.ok(dabOf(rDvt).conditionalRegimens.every((reg) => reg.dose === '110 mg'));
  assert.match(dabOf(rDvt).conditionalRegimens[0].condition, /5d parenteral lead-in/i);
  assert.equal(dabQ(rDvt), undefined);
});
