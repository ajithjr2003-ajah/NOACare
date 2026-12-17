import { calculateCockcroftGault } from './cockcroftGault.mjs';
import assert from 'node:assert/strict';
import { evaluateNoacDoseCandidate, evaluateNoacDoseCandidates, createDoseCandidateFromRuleResult } from './noacDoseCandidateEngine.js';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';

const safeInput = (overrides = {}) => ({
  drug: 'dabigatran',
  region: 'USA',
  patient: { age: 68, sex: 'male', weight: 78 },
  clinicalInfo: {
    indication: 'NVAF',
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No',
    initialParenteralDays: 6,
    priorVteTreatmentCompleted: false
  },
  laboratoryVitals: {
    crcl: 72,
    activeBleeding: 'No',
    liverDisease: 'No',
    cirrhosis: 'No',
    childPughCategory: ''
  },
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  additionalSafety: {
    severeHypersensitivity: 'No',
    hepaticCoagulopathy: 'No',
    triplePositiveAPS: 'No',
    breastfeeding: 'No'
  },
  ...overrides
});

let r = evaluateNoacDoseCandidate(safeInput());
assert.ok(r.candidate, JSON.stringify(r));
assert.equal(r.candidate.drug, 'Dabigatran');
assert.equal(r.candidate.dose, '150 mg');
assert.equal(r.candidate.frequency, 'Twice daily');
assert.equal(r.ddiScreeningStatus, 'COMPLETED');
assert.equal(r.actionable, false);
assert.equal(r.automatedPrescribing, false);

r = evaluateNoacDoseCandidate(safeInput({
  clinicalInfo: { ...safeInput().clinicalInfo, indication: 'DVT', initialParenteralDays: 7 }
}));
assert.ok(r.candidate, JSON.stringify(r));
assert.equal(r.candidate.dose, '150 mg');

r = evaluateNoacDoseCandidate(safeInput({ region: 'India' }));
assert.equal(r.candidate, null);

const maleSafety = { ...safeInput().additionalSafety };
delete maleSafety.breastfeeding;
r = evaluateNoacDoseCandidate(safeInput({ additionalSafety: maleSafety }));
assert.ok(r.candidate, JSON.stringify(r));

r = evaluateNoacDoseCandidate(safeInput({
  clinicalInfo: { ...safeInput().clinicalInfo, activeMajorBleeding: 'Unknown' }
}));
assert.equal(r.candidate, null);

r = evaluateNoacDoseCandidate(safeInput({
  drug: 'edoxaban',
  region: 'USA',
  laboratoryVitals: { ...safeInput().laboratoryVitals, crcl: 75 }
}));
assert.ok(r.candidate, JSON.stringify(r));
assert.equal(r.candidate.drug, 'Edoxaban');
assert.equal(r.candidate.dose, '60 mg');
assert.equal(r.candidate.frequency, 'Once daily');
assert.equal(r.actionable, false);

r = evaluateNoacDoseCandidate(safeInput({
  drug: 'edoxaban',
  region: 'EU',
  laboratoryVitals: { ...safeInput().laboratoryVitals, crcl: 50 }
}));
assert.ok(r.candidate, JSON.stringify(r));
assert.equal(r.candidate.dose, '30 mg');

r = evaluateNoacDoseCandidate(safeInput({
  drug: 'edoxaban',
  region: 'USA',
  laboratoryVitals: { ...safeInput().laboratoryVitals, crcl: 96 }
}));
assert.equal(r.candidate, null);

r = evaluateNoacDoseCandidate(safeInput({
  drug: 'edoxaban',
  region: 'India'
}));
assert.equal(r.candidate, null);

r = evaluateNoacDoseCandidate(safeInput({
  drug: 'edoxaban',
  clinicalInfo: { ...safeInput().clinicalInfo, indication: 'DVT', initialParenteralDays: 6 }
}));
assert.ok(r.candidate, JSON.stringify(r));

r = evaluateNoacDoseCandidate(safeInput({
  drug: 'edoxaban',
  clinicalInfo: { ...safeInput().clinicalInfo, indication: 'DVT', initialParenteralDays: 4 }
}));
assert.equal(r.candidate, null);

for (const [weightKg, expectedDose] of [[49.99, '30 mg'], [50.01, '60 mg'], [94.99, '60 mg'], [95.01, null]]) {
  const crcl = calculateCockcroftGault({ ageYears: 68, sex: 'male', weightKg, creatinineMgDl: 1 });
  const assessment = evaluateNoacDoseCandidate(safeInput({
    drug: 'edoxaban',
    patient: { age: 68, sex: 'male', weight: weightKg },
    laboratoryVitals: { ...safeInput().laboratoryVitals, crcl }
  }));
  assert.equal(assessment.candidate?.dose ?? null, expectedDose, `Unrounded CrCl ${crcl}`);
}

const multiple = evaluateNoacDoseCandidates({
  ...safeInput(), drugs: ['dabigatran', 'edoxaban']
});
assert.equal(multiple.preferredDrugSelected, false);
assert.equal(multiple.automatedPrescribing, false);
assert.equal(multiple.results.length, 2);

// DDI completion contract: an explicitly confirmed empty list is a completed
// screen, but this never means that the patient is proven interaction-free.
const emptyConfirmedDdi = analyzeNoacInteractions({
  anticoagulant: 'edoxaban',
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  crcl: 72,
  indication: 'NVAF',
  regulatoryRegion: 'USA'
});
assert.equal(emptyConfirmedDdi.screeningStatus, 'COMPLETED');
assert.equal(emptyConfirmedDdi.screeningCompleted, true);

const noNoacDdi = analyzeNoacInteractions({
  anticoagulant: 'None',
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED'
});
assert.equal(noNoacDdi.screeningStatus, 'NOT_RUN');
assert.equal(noNoacDdi.screeningCompleted, false);

const unidentifiedDdi = analyzeNoacInteractions({
  anticoagulant: 'edoxaban',
  medications: [{ dose: '5 mg' }],
  medicationReconciliationStatus: 'COMPLETE',
  crcl: 72,
  indication: 'NVAF',
  regulatoryRegion: 'USA'
});
assert.equal(unidentifiedDdi.screeningStatus, 'INCOMPLETE');
assert.ok(unidentifiedDdi.alerts.some((alert) => alert.code === 'MEDICATION_ENTRY_UNIDENTIFIED'));

const unresolvedRxNormDdi = analyzeNoacInteractions({
  anticoagulant: 'edoxaban',
  medications: [{ name: 'Unresolved product', source: 'RxNorm', rxnormId: '12345', ingredientResolutionStatus: 'pending' }],
  medicationReconciliationStatus: 'COMPLETE',
  crcl: 72,
  indication: 'NVAF',
  regulatoryRegion: 'USA'
});
assert.equal(unresolvedRxNormDdi.screeningStatus, 'INCOMPLETE');
assert.ok(unresolvedRxNormDdi.alerts.some((alert) => alert.code === 'RXNORM_INGREDIENT_UNRESOLVED'));

const unclassifiedDdi = analyzeNoacInteractions({
  anticoagulant: 'edoxaban',
  medications: [{ name: 'metformin' }],
  medicationReconciliationStatus: 'COMPLETE',
  crcl: 72,
  indication: 'NVAF',
  regulatoryRegion: 'USA'
});
assert.equal(unclassifiedDdi.screeningStatus, 'INCOMPLETE');
assert.ok(unclassifiedDdi.alerts.some((alert) => alert.code === 'MEDICINE_NOT_CLASSIFIED'));

const knownInteractingDdi = analyzeNoacInteractions({
  anticoagulant: 'edoxaban',
  medications: [{ name: 'warfarin' }],
  medicationReconciliationStatus: 'COMPLETE',
  crcl: 72,
  indication: 'NVAF',
  regulatoryRegion: 'USA'
});
assert.equal(knownInteractingDdi.screeningStatus, 'COMPLETED');
assert.ok(knownInteractingDdi.alerts.some((alert) => alert.code === 'ANTICOAGULANT_OVERLAP'));

const missingReconciliationDdi = analyzeNoacInteractions({
  anticoagulant: 'edoxaban',
  medications: [],
  medicationReconciliationStatus: 'NOT_PERFORMED',
  crcl: 72,
  indication: 'NVAF',
  regulatoryRegion: 'USA'
});
assert.equal(missingReconciliationDdi.screeningStatus, 'INCOMPLETE');

r = evaluateNoacDoseCandidate(safeInput({
  drug: 'edoxaban',
  medications: [{ name: 'metformin' }],
  medicationReconciliationStatus: 'COMPLETE',
  laboratoryVitals: { ...safeInput().laboratoryVitals, crcl: 75 }
}));
assert.equal(r.candidate, null);
assert.equal(r.ddiScreeningStatus, 'INCOMPLETE');

r = evaluateNoacDoseCandidate(safeInput({
  drug: 'edoxaban',
  medications: [{ name: 'Unresolved product', source: 'RxNorm', rxnormId: '12345', ingredientResolutionStatus: 'pending' }],
  medicationReconciliationStatus: 'COMPLETE',
  laboratoryVitals: { ...safeInput().laboratoryVitals, crcl: 75 }
}));
assert.equal(r.candidate, null);
assert.equal(r.ddiScreeningStatus, 'INCOMPLETE');

r = evaluateNoacDoseCandidate(safeInput({
  drug: 'edoxaban',
  medications: [],
  medicationReconciliationStatus: 'NOT_PERFORMED',
  laboratoryVitals: { ...safeInput().laboratoryVitals, crcl: 75 }
}));
assert.equal(r.candidate, null);
assert.equal(r.ddiScreeningStatus, 'INCOMPLETE');

r = evaluateNoacDoseCandidate(safeInput({
  drug: 'edoxaban',
  medications: [{ name: 'warfarin' }],
  medicationReconciliationStatus: 'COMPLETE',
  laboratoryVitals: { ...safeInput().laboratoryVitals, crcl: 75 }
}));
assert.equal(r.candidate, null);
assert.equal(r.ddiScreeningStatus, 'COMPLETED');
assert.ok(r.flags.some((flag) => flag.code === 'DDI_ANTICOAGULANT_OVERLAP'));

// Phase 21U-Z45: every drug must fail closed when DDI screening is incomplete.
for (const drug of ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban']) {
  const incomplete = evaluateNoacDoseCandidate(safeInput({
    drug,
    medications: [],
    medicationReconciliationStatus: 'NOT_PERFORMED'
  }));

  assert.equal(incomplete.candidate, null, `${drug}: incomplete DDI must suppress candidate`);
  assert.equal(incomplete.ddiScreeningStatus, 'INCOMPLETE', `${drug}: DDI status must remain visible`);
}

// Directly test the legacy conversion boundary used by Apixaban/Rivaroxaban.
const legacyIncomplete = createDoseCandidateFromRuleResult({
  drug: 'Apixaban',
  status: 'DOSE_CANDIDATE_AVAILABLE',
  clinicalStatus: 'INFO',
  doseGenerated: true,
  dose: '5 mg',
  frequency: 'Twice daily',
  flags: [],
  ddiScreeningStatus: 'INCOMPLETE'
});

assert.equal(legacyIncomplete.candidate, null);
assert.equal(legacyIncomplete.ddiScreeningStatus, 'INCOMPLETE');

// Missing DDI status must fail closed too.
const legacyMissingDdi = createDoseCandidateFromRuleResult({
  drug: 'Rivaroxaban',
  status: 'DOSE_CANDIDATE_AVAILABLE',
  clinicalStatus: 'INFO',
  doseGenerated: true,
  dose: '20 mg',
  frequency: 'Once daily',
  flags: []
});

assert.equal(legacyMissingDdi.candidate, null);
assert.equal(legacyMissingDdi.ddiScreeningStatus, 'NOT_RUN');

// Multi-drug aggregation must not count candidates from incomplete screening.
const aggregateIncomplete = evaluateNoacDoseCandidates(safeInput({
  drugs: ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'],
  medications: [],
  medicationReconciliationStatus: 'NOT_PERFORMED'
}));

assert.equal(aggregateIncomplete.candidateCount, 0);
assert.ok(aggregateIncomplete.results.every((item) => item.candidate === null));

// Four-drug comparison must not expose an incomplete-screen candidate.
const comparisonIncomplete = (await import('./noacClinicalRuleAdapter.js'))
  .evaluateNoacDrugOptions(safeInput({
    medications: [],
    medicationReconciliationStatus: 'NOT_PERFORMED'
  }));

assert.equal(comparisonIncomplete.eligibleCandidates.length, 0);

console.log('PASS Phase 21U-Z32 DDI completion contract: original 12 scenarios plus 11 focused regressions');

const oralKetoconazole = { name: 'ketoconazole', genericName: 'ketoconazole', ingredientVerified: true, route: 'Oral', routeConfirmed: true };
const adjustedInput = safeInput({
  drug: 'apixaban', medications: [oralKetoconazole], medicationReconciliationStatus: 'COMPLETE',
  laboratoryVitals: { ...safeInput().laboratoryVitals, serumCreatinine: 1 },
  additionalSafety: { ...safeInput().additionalSafety, usApixabanUnadjustedRegimenConfirmed: true }
});
const adjusted = evaluateNoacDoseCandidate(adjustedInput);
assert.equal(adjusted.candidate?.dose, '2.5 mg', JSON.stringify(adjusted));
assert.equal(adjusted.candidate?.frequency, 'Twice daily');
assert.equal(adjusted.candidate?.ruleId, 'APIXABAN_USA_NVAF_CONFIRMED_DUAL_INHIBITOR');
assert.equal(adjusted.candidate?.actionable ?? adjusted.actionable, false);
for (const override of [
  { additionalSafety: safeInput().additionalSafety },
  { region: 'EU' },
  { medications: [{ ...oralKetoconazole, routeConfirmed: false }] },
  { medications: [oralKetoconazole, { name: 'ibuprofen' }] },
  { medicationReconciliationStatus: 'NOT_PERFORMED' },
  { patient: { ...adjustedInput.patient, age: 80, weight: 60 } },
  { laboratoryVitals: { ...adjustedInput.laboratoryVitals, crcl: 29.99 } },
  { clinicalInfo: { ...adjustedInput.clinicalInfo, activeMajorBleeding: 'Yes' } }
]) assert.equal(evaluateNoacDoseCandidate({ ...adjustedInput, ...override }).candidate, null);

for (const [region, indication, medicine] of [
  ['EU', 'NVAF', 'dronedarone'], ['EU', 'NVAF', 'ketoconazole'],
  ['EU', 'NVAF', 'ciclosporin'], ['EU', 'NVAF', 'erythromycin'],
  ['USA', 'DVT', 'verapamil'], ['USA', 'DVT', 'quinidine']
]) {
  const coMedication = { name: medicine, route: 'Oral', routeConfirmed: true };
  const input = safeInput({ region, drug: 'edoxaban', clinicalInfo: { ...safeInput().clinicalInfo, indication },
    additionalSafety: { ...safeInput().additionalSafety, edoxabanPgpProductConfirmed: true },
    medications: [coMedication], medicationReconciliationStatus: 'COMPLETE' });
  const review = evaluateNoacDoseCandidate(input);
  assert.equal(review.candidate?.dose, '30 mg', JSON.stringify(review.flags));
  assert.equal(review.candidate?.frequency, 'Once daily');
  assert.equal(review.candidate?.ruleId, `EDOXABAN_${region}_PGP_REDUCTION`);
  assert.equal(evaluateNoacDoseCandidate({
    ...input, patient: { ...input.patient, weight: 60 }, laboratoryVitals: { ...input.laboratoryVitals, crcl: 50 }
  }).candidate?.dose, '30 mg');
  assert.equal(evaluateNoacDoseCandidate({ ...input, medications: [{ ...coMedication, routeConfirmed: false }] }).candidate, null);
  assert.equal(evaluateNoacDoseCandidate({ ...input, additionalSafety: safeInput().additionalSafety }).candidate, null);
  assert.equal(evaluateNoacDoseCandidate({ ...input, medications: [coMedication, { name: 'aspirin' }] }).candidate, null);
}
console.log('PASS: Scoped EU Lixiana and US VTE Savaysa P-gp adjustments, no double reduction, and holds.');

for (const name of ['dronedarone', 'ketoconazole']) {
  const meds = [{ name, route: 'Oral', routeConfirmed: true }];
  const input = safeInput({ medications: meds, medicationReconciliationStatus: 'COMPLETE',
    additionalSafety: { ...safeInput().additionalSafety, usPradaxaPgpProductConfirmed: true } });
  for (const crcl of [30, 30.01, 50, 50.01]) {
    const review = evaluateNoacDoseCandidate({ ...input, laboratoryVitals: { ...input.laboratoryVitals, crcl } });
    if (crcl > 30 && crcl <= 50) {
      assert.equal(review.candidate?.dose, '75 mg', JSON.stringify(review));
      assert.equal(review.candidate?.frequency, 'Twice daily');
      assert.equal(review.candidate?.ruleId, 'DABIGATRAN_USA_NVAF_RENAL_PGP_REDUCTION');
    } else assert.equal(review.candidate, null);
  }
  const supported = { ...input, laboratoryVitals: { ...input.laboratoryVitals, crcl: 45 } };
  for (const overrides of [
    { medications: [...meds, { name: 'aspirin' }] }, { medications: [{ ...meds[0], routeConfirmed: false }] },
    { additionalSafety: safeInput().additionalSafety }, { region: 'EU' },
    { clinicalInfo: { ...input.clinicalInfo, indication: 'DVT' } }
  ]) assert.equal(evaluateNoacDoseCandidate({ ...supported, ...overrides }).candidate, null);
}
console.log('PASS: separate U.S. Pradaxa NVAF renal-dependent P-gp path and conflicting-input holds.');

const verapamilInput = safeInput({
  region: 'EU', medications: [{ name: 'verapamil', route: 'Oral', routeConfirmed: true }],
  medicationReconciliationStatus: 'COMPLETE',
  additionalSafety: { ...safeInput().additionalSafety, euPradaxaClinicalReviewConfirmed: true, euPradaxaCapsuleStrength: '110 mg' }
});
const verapamilReview = evaluateNoacDoseCandidate(verapamilInput);
assert.equal(verapamilReview.candidate?.dose, '110 mg', JSON.stringify(verapamilReview.flags));
assert.equal(verapamilReview.candidate.frequency, 'Twice daily');
assert.equal(verapamilReview.candidate.ruleId, 'DABIGATRAN_EU_NVAF_VERAPAMIL');
assert.equal(evaluateNoacDoseCandidate({ ...verapamilInput, patient: { ...verapamilInput.patient, age: 80 } }).candidate?.dose, '110 mg');
assert.equal(evaluateNoacDoseCandidate({ ...verapamilInput, laboratoryVitals: { ...verapamilInput.laboratoryVitals, crcl: 50 } }).candidate, null);
assert.equal(evaluateNoacDoseCandidate({ ...verapamilInput, medications: [...verapamilInput.medications, { name: 'aspirin' }] }).candidate, null);
assert.equal(evaluateNoacDoseCandidate({ ...verapamilInput, medications: [{ ...verapamilInput.medications[0], routeConfirmed: false }] }).candidate, null);
console.log('PASS EU Pradaxa NVAF verapamil dose, overlapping age criterion, and renal, route and multiple-medication holds');

for (const [region, hip, knee] of [['USA','35 days','12 days'],['EU','32–38 days','10–14 days'],['INDIA','32–38 days','10–14 days']]) {
  const setup = safeInput({
    region, drug: 'apixaban', apixabanProfile: 'PFIZER_INDIA_PI',
    additionalSafety: { ...safeInput().additionalSafety, indiaProduct: { profile: 'PFIZER_INDIA_PI', currentLabelAndAuthorizationConfirmed: true } },
    clinicalInfo: { ...safeInput().clinicalInfo, indication: 'ORTHO_VTEP', orthopaedicProcedure: 'HIP',
      orthopaedicHours: 12, orthopaedicHaemostasis: 'Yes', orthopaedicNeuraxialSafety: 'Yes', orthopaedicFirstDose: 'Yes' }
  });
  for (const [procedure, time, duration] of [['HIP',12,hip], ['KNEE',24,knee]]) {
    const candidate = evaluateNoacDoseCandidate({ ...setup, clinicalInfo: { ...setup.clinicalInfo, orthopaedicProcedure: procedure, orthopaedicHours: time } });
    assert.equal(candidate.candidate?.dose, '2.5 mg', JSON.stringify(candidate));
    assert.equal(candidate.candidate.frequency, 'Twice daily');
    assert.ok(candidate.candidate.instructions.join(' ').includes(duration));
  }
  for (const override of [{ orthopaedicHours: 11.99 }, { orthopaedicHours: 24.01 }, { orthopaedicHaemostasis: 'Unknown' },
    { orthopaedicNeuraxialSafety: 'No' }, { orthopaedicFirstDose: 'No' }, { orthopaedicProcedure: '' }]) {
    assert.equal(evaluateNoacDoseCandidate({ ...setup, clinicalInfo: { ...setup.clinicalInfo, ...override } }).candidate, null);
  }
  assert.equal(evaluateNoacDoseCandidate({ ...setup, medications: [{ name: 'aspirin' }], medicationReconciliationStatus: 'COMPLETE' }).candidate, null);
}
console.log('PASS all three apixaban joint replacement label profiles, regional durations, time boundaries and safety holds.');

for (const [region, hip, knee] of [['USA','35 days','12 days'],['EU','5 weeks','2 weeks'],['INDIA','5 weeks','2 weeks']]) {
  const setup = safeInput({
    region, drug: 'rivaroxaban',
    additionalSafety: { ...safeInput().additionalSafety, indiaProduct: { profile: 'RIVAXA', currentLabelAndAuthorizationConfirmed: true } },
    clinicalInfo: { ...safeInput().clinicalInfo, indication: 'ORTHO_VTEP', orthopaedicProcedure: 'HIP',
      orthopaedicHours: 6, orthopaedicHaemostasis: 'Yes', orthopaedicNeuraxialSafety: 'Yes', orthopaedicFirstDose: 'Yes' }
  });
  for (const [procedure, time, duration] of [['HIP',6,hip], ['KNEE',10,knee]]) {
    const candidate = evaluateNoacDoseCandidate({ ...setup, clinicalInfo: { ...setup.clinicalInfo, orthopaedicProcedure: procedure, orthopaedicHours: time } });
    assert.equal(candidate.candidate?.dose, '10 mg', JSON.stringify(candidate));
    assert.equal(candidate.candidate.frequency, 'Once daily');
    assert.ok(candidate.candidate.instructions.join(' ').includes(duration));
  }
  for (const bad of [{ orthopaedicHours: 5.99 }, { orthopaedicHours: 10.01 }, { orthopaedicHaemostasis: 'No' }]) {
    assert.equal(evaluateNoacDoseCandidate({ ...setup, clinicalInfo: { ...setup.clinicalInfo, ...bad } }).candidate, null);
  }
  assert.equal(evaluateNoacDoseCandidate({ ...setup, currentAnticoagulant: 'Warfarin' }).candidate, null);
}
console.log('PASS all three rivaroxaban joint replacement profiles, durations, time boundaries and existing anticoagulation hold.');

const initialApixDdi = safeInput({
  region: 'USA', drug: 'apixaban', currentAnticoagulant: 'Apixaban',
  medications: [{ name: 'itraconazole', route: 'Oral', routeConfirmed: true }],
  medicationReconciliationStatus: 'COMPLETE',
  additionalSafety: { ...safeInput().additionalSafety, usApixabanUnadjustedRegimenConfirmed: true },
  clinicalInfo: { ...safeInput().clinicalInfo, indication: 'DVT', treatmentPhase: 'TREATMENT', apixabanTreatmentDay: 7 }
});
const apixAcute = evaluateNoacDoseCandidate(initialApixDdi);
assert.equal(apixAcute.candidate?.dose, '5 mg', JSON.stringify(apixAcute));
assert.equal(apixAcute.candidate.frequency, 'Twice daily');
assert.equal(apixAcute.candidate.ruleId, 'APIXABAN_USA_VTE_INITIAL_CONFIRMED_DUAL_INHIBITOR');
assert.doesNotMatch(apixAcute.candidate.instructions.join(' '), /10 mg orally twice daily/);
assert.equal(evaluateNoacDoseCandidate({ ...initialApixDdi, clinicalInfo: { ...initialApixDdi.clinicalInfo, apixabanTreatmentDay: 8 } }).candidate, null);
assert.equal(evaluateNoacDoseCandidate({ ...initialApixDdi, medications: [...initialApixDdi.medications, { name: 'aspirin' }] }).candidate, null);
console.log('PASS U.S. initial VTE dual inhibitor dose, treatment-phase boundary, instruction consistency and multiple interactions hold.');

const continuationApixDdi = {
  ...initialApixDdi,
  additionalSafety: { ...initialApixDdi.additionalSafety, usApixabanContinuationFiveConfirmed: true },
  clinicalInfo: { ...initialApixDdi.clinicalInfo, apixabanTreatmentDay: 8 }
};
const apixContinuation = evaluateNoacDoseCandidate(continuationApixDdi);
assert.equal(apixContinuation.candidate?.dose, '2.5 mg', JSON.stringify(apixContinuation.flags));
assert.equal(apixContinuation.candidate?.frequency, 'Twice daily');
assert.equal(apixContinuation.candidate?.ruleId, 'APIXABAN_USA_VTE_CONTINUATION_CONFIRMED_DUAL_INHIBITOR');
assert.doesNotMatch(apixContinuation.candidate.instructions.join(' '), /5 mg orally twice daily/);
assert.equal(evaluateNoacDoseCandidate({ ...continuationApixDdi, clinicalInfo: {
  ...continuationApixDdi.clinicalInfo, treatmentPhase: 'EXTENDED', completedTreatmentMonths: 6
} }).candidate, null);
assert.equal(evaluateNoacDoseCandidate({ ...continuationApixDdi, medications: [
  ...continuationApixDdi.medications, { name: 'aspirin' }
] }).candidate, null);
console.log('PASS: FDA continuation 5 mg base reduces exactly once; extended 2.5 mg and interacting polypharmacy remain held.');

const oralStudied = name => ({ name, route: 'Oral', routeConfirmed: true });
const mixedApix = { ...initialApixDdi, medications: [...initialApixDdi.medications, oralStudied('famotidine'), oralStudied('atenolol')] };
const mixedResult = evaluateNoacDoseCandidate(mixedApix);
assert.equal(mixedResult.candidate?.dose, '5 mg', JSON.stringify(mixedResult.flags));
assert.equal(mixedResult.ruleReview.ddiAlerts.filter(x => x.labelDisposition === 'LABEL_REDUCTION_REFLECTED_IN_CANDIDATE').length, 1);
assert.equal(mixedResult.ruleReview.ddiAlerts.filter(x => x.code === 'ELIQUIS_LABEL_STUDIED_CO_MEDICINE').length, 2);
for (const medicine of [oralStudied('ritonavir'), oralStudied('aspirin'), oralStudied('ibuprofen'),
  oralStudied('warfarin'), oralStudied('unclassified'), oralStudied('famotidine')]) {
  assert.equal(evaluateNoacDoseCandidate({ ...mixedApix, medications: [...mixedApix.medications, medicine] }).candidate, null);
}
assert.equal(evaluateNoacDoseCandidate({ ...mixedApix, medications: [...initialApixDdi.medications, { name: 'atenolol' }] }).candidate, null);
console.log('PASS multi-medicine apixaban candidate uses one verified inhibitor and only classified label-studied companions; unknowns and conflicts hold.');

const temporarySavaysaBase = safeInput({
  drug: 'edoxaban',
  region: 'USA',
  clinicalInfo: { ...safeInput().clinicalInfo, indication: 'DVT', treatmentPhase: 'TREATMENT', initialParenteralDays: 5 },
  medications: [{ name: 'clarithromycin', route: 'Oral', routeConfirmed: true }],
  medicationReconciliationStatus: 'COMPLETE',
  additionalSafety: { ...safeInput().additionalSafety, edoxabanPgpProductConfirmed: true, savaysaShortTermPgpConfirmed: true }
});
const temporarySavaysaResult = evaluateNoacDoseCandidate(temporarySavaysaBase);
assert.equal(temporarySavaysaResult.candidate?.dose, '30 mg', JSON.stringify(temporarySavaysaResult.flags));
assert.match(temporarySavaysaResult.candidate.instructions.join(' '), /temporary inhibitor ends/);
assert.equal(temporarySavaysaResult.actionable, false);
assert.equal(evaluateNoacDoseCandidate({
  ...temporarySavaysaBase, additionalSafety: { ...temporarySavaysaBase.additionalSafety, savaysaShortTermPgpConfirmed: false }
}).candidate, null);
assert.equal(evaluateNoacDoseCandidate({
  ...temporarySavaysaBase, medications: [{ ...temporarySavaysaBase.medications[0], routeConfirmed: false }]
}).candidate, null);
assert.equal(evaluateNoacDoseCandidate({
  ...temporarySavaysaBase, clinicalInfo: { ...temporarySavaysaBase.clinicalInfo, treatmentPhase: 'EXTENDED' }
}).candidate, null);
