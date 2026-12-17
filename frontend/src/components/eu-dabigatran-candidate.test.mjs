import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';

const base = {
  drug: 'dabigatran',
  region: 'EU',
  patient: { age: 74, sex: 'male', weight: 78 },
  clinicalInfo: {
    indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No', pregnancy: 'No'
  },
  laboratoryVitals: { crcl: 50.01, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  additionalSafety: {
    severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
    euPradaxaCapsuleStrength: '150 mg', euPradaxaClinicalReviewConfirmed: true
  }
};

function evaluate({ patient, clinicalInfo, laboratoryVitals, additionalSafety, ...overrides } = {}) {
  return evaluateNoacDoseCandidate({
    ...base,
    ...overrides,
    patient: { ...base.patient, ...patient },
    clinicalInfo: { ...base.clinicalInfo, ...clinicalInfo },
    laboratoryVitals: { ...base.laboratoryVitals, ...laboratoryVitals },
    additionalSafety: { ...base.additionalSafety, ...additionalSafety }
  });
}

test('EMA Pradaxa standard adult candidate holds provenance, frequency and clinician gate', () => {
  const result = evaluate();
  assert.equal(result.candidate?.dose, '150 mg', JSON.stringify(result.flags));
  assert.equal(result.candidate.frequency, 'Twice daily');
  assert.equal(result.candidate.region, 'EU');
  assert.equal(result.candidate.ruleId, 'DABIGATRAN_EU_NVAF_STANDARD');
  assert.match(result.candidate.sourceReference, /pradaxa-epar-product-information/);
  assert.match(result.candidate.sourceProfile, /EMA Pradaxa SmPC/);
  assert.equal(result.candidate.requiresClinicianApproval, true);
  assert.equal(result.actionable, false);
});

test('EMA Pradaxa NVAF at age 80 uses the confirmed 110 mg capsule', () => {
  const result = evaluate({ patient: { age: 80 }, additionalSafety: { euPradaxaCapsuleStrength: '110 mg' } });
  assert.equal(result.candidate?.dose, '110 mg', JSON.stringify(result.flags));
  assert.equal(result.candidate.ruleId, 'DABIGATRAN_EU_NVAF_AGE_80');
  assert.equal(result.candidate.frequency, 'Twice daily');
  assert.match(result.candidate.instructions.join(' '), /annually/);
  assert.equal(evaluate({ patient: { age: 80 } }).candidate, null);
});

test('EMA Pradaxa individualized risks, source mismatch and contraindications suppress the candidate', () => {
  for (const fields of [
    { patient: { age: 75 } },
    { patient: { age: 79 } },
    { laboratoryVitals: { crcl: 50 } },
    { laboratoryVitals: { crcl: 30 } },
    { laboratoryVitals: { crcl: 29.99 } },
    { laboratoryVitals: { cirrhosis: 'Yes' } },
    { laboratoryVitals: { cirrhosis: 'Unknown' } },
    { laboratoryVitals: { liverDisease: 'Unknown' } },
    { laboratoryVitals: { alt: 81, altUpperLimitNormal: 40 } },
    { clinicalInfo: { activeMajorBleeding: 'Unknown' } },
    { additionalSafety: { euPradaxaCapsuleStrength: '75 mg' } },
    { additionalSafety: { euPradaxaClinicalReviewConfirmed: false } },
    { medications: ['verapamil'], medicationReconciliationStatus: 'COMPLETE' },
    { medications: ['itraconazole'], medicationReconciliationStatus: 'COMPLETE' },
    { medicationReconciliationStatus: 'NOT_PERFORMED' },
    { region: 'INDIA' }
  ]) assert.equal(evaluate(fields).candidate, null, JSON.stringify(fields));
});

test('EMA Pradaxa active VTE minimum lead-in and extended prevention are separately gated', () => {
  for (const days of [5, 11]) {
    const result = evaluate({ clinicalInfo: { indication: 'PE', treatmentPhase: 'TREATMENT', initialParenteralDays: days } });
    assert.equal(result.candidate?.dose, '150 mg');
    assert.equal(result.candidate.treatmentPhase, 'DVT_PE');
  }
  for (const days of [undefined, 4, 4.99, 5.5]) {
    assert.equal(evaluate({ clinicalInfo: { indication: 'PE', treatmentPhase: 'TREATMENT', initialParenteralDays: days } }).candidate, null);
  }
  const recurrence = { indication: 'DVT', treatmentPhase: 'EXTENDED' };
  assert.equal(evaluate({ clinicalInfo: recurrence }).candidate, null);
  const result = evaluate({ clinicalInfo: { ...recurrence, priorVteTreatmentCompleted: 'Yes' } });
  assert.equal(result.candidate?.dose, '150 mg');
  assert.equal(result.candidate.treatmentPhase, 'EXTENDED_VTE');
  assert.equal(result.candidate.ruleId, 'DABIGATRAN_EU_EXTENDED_VTE');
  assert.equal(evaluate({
    patient: { age: 80 }, clinicalInfo: { ...recurrence, priorVteTreatmentCompleted: 'Yes' },
    additionalSafety: { euPradaxaCapsuleStrength: '110 mg' }
  }).candidate, null);
});

test('EMA older adult VTE pathway requires the specific clinical review and confirmed 110 mg', () => {
  const input = {
    patient: { age: 80 },
    clinicalInfo: { indication: 'DVT', treatmentPhase: 'TREATMENT', initialParenteralDays: 5 },
    additionalSafety: { euPradaxaCapsuleStrength: '110 mg', euPradaxaOlderVteReviewConfirmed: true }
  };
  const candidate = evaluate(input).candidate;
  assert.equal(candidate?.dose, '110 mg');
  assert.equal(candidate.frequency, 'Twice daily');
  assert.equal(candidate.ruleId, 'DABIGATRAN_EU_DVT_PE_AGE_80');
  assert.equal(evaluate({ ...input, laboratoryVitals: { crcl: 50 } }).candidate, null);
  assert.equal(evaluate({ ...input, additionalSafety: { ...input.additionalSafety, euPradaxaOlderVteReviewConfirmed: false } }).candidate, null);
  assert.equal(evaluate({ ...input, clinicalInfo: { ...input.clinicalInfo, initialParenteralDays: 4 } }).candidate, null);
});

const prescriberSelection = { euPradaxaIndividualizedReviewConfirmed: true };
test('EMA Pradaxa compares either prescriber-selected strength at ages 75 and 79', () => {
  for (const age of [75, 79]) for (const dose of ['110 mg', '150 mg']) {
    const result = evaluate({ patient: { age }, additionalSafety: { ...prescriberSelection, euPradaxaCapsuleStrength: dose } });
    assert.equal(result.candidate?.dose, dose, JSON.stringify(result));
    assert.equal(result.candidate.frequency, 'Twice daily');
    assert.equal(result.actionable, false);
  }
});

test('EMA Pradaxa moderate renal boundaries preserve the high bleeding risk requirement and severe renal block', () => {
  for (const crcl of [30, 50]) {
    const normal = evaluate({ laboratoryVitals: { crcl }, additionalSafety: prescriberSelection });
    assert.equal(normal.candidate?.dose, '150 mg', JSON.stringify(normal));
    const reduced = { ...prescriberSelection, euPradaxaCapsuleStrength: '110 mg' };
    assert.equal(evaluate({ laboratoryVitals: { crcl }, additionalSafety: reduced }).candidate, null);
    const candidate = evaluate({ laboratoryVitals: { crcl }, additionalSafety: { ...reduced, euPradaxaHighBleedingRiskConfirmed: true } }).candidate;
    assert.equal(candidate?.dose, '110 mg');
    assert.match(candidate.instructions.join(' '), /clinical surveillance/);
  }
  assert.equal(evaluate({ laboratoryVitals: { crcl: 29.99 }, additionalSafety: prescriberSelection }).candidate, null);
  assert.equal(evaluate({ patient: { age: 80 }, laboratoryVitals: { crcl: 50 }, additionalSafety: prescriberSelection }).candidate, null);
  assert.equal(evaluate({ patient: { age: 75 }, medications: ['itraconazole'], medicationReconciliationStatus: 'COMPLETE',
    additionalSafety: prescriberSelection }).candidate, null);
});

test('EMA Pradaxa individualized VTE still requires lead-in or previous treatment', () => {
  const inputs = { patient: { age: 77 }, additionalSafety: { ...prescriberSelection, euPradaxaCapsuleStrength: '110 mg' } };
  const treatment = { indication: 'PE', treatmentPhase: 'TREATMENT' };
  const continuation = { indication: 'PE', treatmentPhase: 'EXTENDED' };
  assert.equal(evaluate({ ...inputs, clinicalInfo: { ...treatment, initialParenteralDays: 4 } }).candidate, null);
  const initial = evaluate({ ...inputs, clinicalInfo: { ...treatment, initialParenteralDays: 5 } }).candidate;
  assert.equal(initial?.dose, '110 mg');
  assert.match(initial.instructions.join(' '), /PK\/PD/);
  assert.equal(evaluate({ ...inputs, clinicalInfo: continuation }).candidate, null);
  assert.equal(evaluate({ ...inputs, clinicalInfo: { ...continuation, priorVteTreatmentCompleted: true } }).candidate?.dose, '110 mg');
});

test('EMA Pradaxa accepts a documented GI-based prescriber selection without releasing unresolved risk', () => {
  const selection = {
    euPradaxaCapsuleStrength: '110 mg', euPradaxaGiCondition: 'GASTRITIS',
    euPradaxaIndividualizedReviewConfirmed: true
  };
  for (const condition of ['GASTRITIS', 'ESOPHAGITIS', 'GASTROESOPHAGEAL_REFLUX']) {
    const result = evaluate({ additionalSafety: { ...selection, euPradaxaGiCondition: condition } });
    assert.equal(result.candidate?.dose, '110 mg');
    assert.equal(result.candidate?.frequency, 'Twice daily');
    assert.equal(result.actionable, false);
  }
  assert.equal(evaluate({ additionalSafety: { ...selection, euPradaxaCapsuleStrength: '150 mg' } }).candidate?.dose, '150 mg');
  assert.equal(evaluate({ additionalSafety: { ...selection, euPradaxaIndividualizedReviewConfirmed: false } }).candidate, null);
  assert.equal(evaluate({ additionalSafety: { ...selection, euPradaxaGiCondition: 'OTHER' } }).candidate, null);
  assert.equal(evaluate({ additionalSafety: selection, laboratoryVitals: { crcl: 50 } }).candidate, null);
  assert.equal(evaluate({ additionalSafety: selection, medications: ['verapamil'], medicationReconciliationStatus: 'COMPLETE' }).candidate, null);
  assert.equal(evaluate({ additionalSafety: selection, laboratoryVitals: { activeBleeding: 'Yes' } }).candidate, null);
});

test('EMA documented high bleeding risk allows only a confirmed, prescriber-selected reduced regimen', () => {
  const selection = { euPradaxaCapsuleStrength: '110 mg',
    euPradaxaIndividualizedReviewConfirmed: true, euPradaxaHighBleedingRiskConfirmed: true };
  assert.equal(evaluate({ additionalSafety: selection }).candidate?.dose, '110 mg');
  assert.equal(evaluate({ additionalSafety: { ...selection, euPradaxaHighBleedingRiskConfirmed: false } }).candidate, null);
  assert.equal(evaluate({ additionalSafety: { ...selection, euPradaxaCapsuleStrength: '150 mg' } }).candidate, null);
  assert.equal(evaluate({ additionalSafety: selection, laboratoryVitals: { activeBleeding: 'Yes' } }).candidate, null);
  assert.equal(evaluate({ additionalSafety: selection, medicationReconciliationStatus: 'INCOMPLETE' }).candidate, null);
});

test('EMA Pradaxa low-weight surveillance uses a strict below-50 kg boundary without changing dose', () => {
  for (const weight of [49.99, 50, 50.01]) {
    const result = evaluate({ patient: { weight } });
    assert.equal(result.candidate?.dose, '150 mg');
    assert.equal(result.candidate.instructions.some(message => message.includes('weight below 50 kg')), weight < 50);
  }
});

test('EMA Pradaxa VTE verapamil adjustment requires confirmed oral exposure, phase and PK/PD review', () => {
  const laboratoryVitals = { crcl: 50.01 };
  const clinicalInfo = { indication: 'DVT', treatmentPhase: 'TREATMENT', initialParenteralDays: 5 };
  const additionalSafety = { euPradaxaCapsuleStrength: '110 mg', euPradaxaVtePgpReviewConfirmed: true };
  const medications = [{ name: 'verapamil', route: 'Oral', routeConfirmed: true }];
  const input = { laboratoryVitals, clinicalInfo, additionalSafety, medications, medicationReconciliationStatus: 'COMPLETE' };
  const result = evaluate(input);
  assert.equal(result.candidate?.dose, '110 mg', JSON.stringify(result.flags));
  assert.equal(result.candidate.frequency, 'Twice daily');
  assert.equal(result.candidate.ruleId, 'DABIGATRAN_EU_DVT_PE_VERAPAMIL');
  assert.match(result.candidate.instructions.join(' '), /PK\/PD/);
  const extended = { indication: 'DVT', treatmentPhase: 'EXTENDED', priorVteTreatmentCompleted: 'Yes' };
  assert.equal(evaluate({ ...input, clinicalInfo: extended }).candidate?.ruleId, 'DABIGATRAN_EU_EXTENDED_VTE_VERAPAMIL');
  assert.equal(evaluate({ ...input, clinicalInfo: { ...extended, priorVteTreatmentCompleted: 'No' } }).candidate, null);
  for (const overrides of [
    { additionalSafety: { ...additionalSafety, euPradaxaVtePgpReviewConfirmed: false } },
    { laboratoryVitals: { crcl: 50 } }, { patient: { age: 75 } },
    { clinicalInfo: { ...clinicalInfo, initialParenteralDays: 4 } },
    { medications: [{ ...medications[0], routeConfirmed: false }] },
    { medications: [...medications, { name: 'aspirin' }] }
  ]) assert.equal(evaluate({ ...input, ...overrides }).candidate, null);
});

test('EMA Pradaxa age 80 plus oral verapamil uses one VTE reduction after both independent reviews', () => {
  const additionalSafety = {
    euPradaxaCapsuleStrength: '110 mg', euPradaxaVtePgpReviewConfirmed: true,
    euPradaxaOlderVteReviewConfirmed: true
  };
  const clinicalInfo = { indication: 'PE', treatmentPhase: 'TREATMENT', initialParenteralDays: 5 };
  const input = {
    patient: { age: 80 }, clinicalInfo, additionalSafety, medicationReconciliationStatus: 'COMPLETE',
    medications: [{ name: 'verapamil', route: 'Oral', routeConfirmed: true }]
  };
  const result = evaluate(input);
  assert.equal(result.candidate?.dose, '110 mg', JSON.stringify(result.flags));
  assert.equal(result.candidate?.frequency, 'Twice daily');
  assert.match(result.candidate.instructions.join(' '), /Do not apply a second reduction/);
  assert.match(result.candidate.instructions.join(' '), /PK\/PD/);
  assert.equal(result.actionable, false);
  assert.equal(evaluate({ ...input, clinicalInfo: { indication: 'DVT', treatmentPhase: 'EXTENDED',
    priorVteTreatmentCompleted: 'Yes' } }).candidate?.ruleId, 'DABIGATRAN_EU_EXTENDED_VTE_VERAPAMIL');
  for (const changes of [
    { patient: { age: 79 } },
    { laboratoryVitals: { crcl: 50 } },
    { laboratoryVitals: { activeBleeding: 'Yes' } },
    { additionalSafety: { ...additionalSafety, euPradaxaVtePgpReviewConfirmed: false } },
    { additionalSafety: { ...additionalSafety, euPradaxaOlderVteReviewConfirmed: false } }
  ]) assert.equal(evaluate({ ...input, ...changes }).candidate, null);
});

test('EMA Pradaxa pantoprazole oral pair retains eligible base regimen', () => {
  const oral = {name:'pantoprazole', route:'oral', routeConfirmed:true};
  const result = evaluate({medications:[oral], medicationReconciliationStatus:'COMPLETE'});
  assert.equal(result.candidate?.dose, '150 mg', JSON.stringify(result.flags));
  assert.equal(result.candidate.requiresClinicianApproval, true);
  for (const medications of [[{...oral,routeConfirmed:false}], [{...oral,route:'intravenous'}], [oral,{name:'aspirin'}], [oral,oral], [{...oral,name:'unknown medicine'}]]) {
    assert.equal(evaluate({medications,medicationReconciliationStatus:'COMPLETE'}).candidate,null);
  }
});

test('EMA Pradaxa ranitidine pair retains eligible base regimen without transferring pantoprazole evidence', () => {
  const oral = {name:'ranitidine', route:'oral', routeConfirmed:true};
  const input = {medications:[oral], medicationReconciliationStatus:'COMPLETE'};
  const result = evaluate(input);
  assert.equal(result.candidate?.dose, '150 mg', JSON.stringify(result.flags));
  assert.equal(result.candidate.frequency, 'Twice daily');
  assert.equal(result.candidate.requiresClinicianApproval, true);
  assert.equal(result.actionable, false);
  const screen = overrides => analyzeNoacInteractions({anticoagulant:'dabigatran', regulatoryRegion:'EU', crcl:60, indication:'NVAF', ...input, ...overrides});
  const ddi = screen({});
  assert.equal(ddi.screeningStatus, 'COMPLETED');
  assert.match(JSON.stringify(ddi.alerts), /no clinically relevant effect of ranitidine/);
  assert.doesNotMatch(JSON.stringify(ddi.alerts), /30% lower/);
  // Update 12 adds a separate FDA §12.3 studied oral pair. USA is now
  // completed under its own evidence; INDIA remains unresolved.
  const us = screen({regulatoryRegion:'USA'});
  assert.equal(us.screeningStatus,'COMPLETED');
  assert.match(JSON.stringify(us.alerts), /12\.3/);
  assert.doesNotMatch(JSON.stringify(us.alerts), /no clinically relevant effect of ranitidine/);
  assert.equal(screen({regulatoryRegion:'INDIA'}).screeningStatus,'INCOMPLETE');
  for (const medications of [[{...oral,routeConfirmed:false}], [{...oral,route:'intravenous'}], [oral,{name:'aspirin'}], [oral,oral], [{...oral,name:'unknown medicine'}]]) {
    assert.equal(evaluate({...input,medications}).candidate,null);
  }
  assert.equal(evaluate({...input,laboratoryVitals:{crcl:29.99}}).candidate,null);
  assert.equal(evaluate({...input,laboratoryVitals:{activeBleeding:'Yes'}}).candidate,null);
  assert.equal(evaluate({...input,medicationReconciliationStatus:'INCOMPLETE'}).candidate,null);
});

test('US and EU Pradaxa screen oral digoxin using their own evidence and preserve clinical holds', () => {
  const digoxin = { name: 'digoxin', route: 'oral', routeConfirmed: true };
  for (const region of ['USA', 'EU']) {
    const input = { region, medications: [digoxin], medicationReconciliationStatus: 'COMPLETE' };
    const result = evaluate(input);
    assert.equal(result.candidate?.dose, '150 mg', JSON.stringify(result.flags));
    assert.equal(result.candidate?.frequency, 'Twice daily');
    assert.equal(result.actionable, false);
    assert.equal(result.candidate?.requiresClinicianApproval, true);
    const ddi = analyzeNoacInteractions({ ...input, anticoagulant:'dabigatran', regulatoryRegion:region });
    const evidence = ddi.alerts.find(alert => alert.code === 'PRADAXA_LABEL_STUDIED_CO_MEDICINE');
    assert.match(JSON.stringify(evidence), region === 'USA' ? /RE-LY/ : /healthy-subject/);
    assert.doesNotMatch(JSON.stringify(evidence), /pantoprazole|ranitidine/);
    for (const medications of [[{ ...digoxin, routeConfirmed:false }], [{ ...digoxin, route:'intravenous' }],
      [digoxin, digoxin], [digoxin, {name:'aspirin'}], [digoxin, {name:'unknown medicine'}]]) {
      assert.equal(evaluate({ ...input, medications }).candidate, null);
    }
    assert.equal(evaluate({ ...input, laboratoryVitals:{activeBleeding:'Yes'} }).candidate, null);
  }
  const india = analyzeNoacInteractions({ anticoagulant:'dabigatran', regulatoryRegion:'INDIA',
    medications:[digoxin], medicationReconciliationStatus:'COMPLETE' });
  assert.ok(!india.alerts.some(alert => alert.code === 'PRADAXA_LABEL_STUDIED_CO_MEDICINE'));
});
