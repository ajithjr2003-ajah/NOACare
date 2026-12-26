import test from 'node:test';
import assert from 'node:assert/strict';
import matrix from '../clinicalRules/switching-label-evidence-matrix.json' with { type: 'json' };
import { evaluateAnticoagulantSwitch } from './anticoagulantSwitchRules.js';
import { resolveSwitchingSourceProfile } from './switchingSourceProfileGate.js';
import { integrateSwitchingReview } from './integratedSwitchingReview.js';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';

function submittedDdi(region,target,indication,alerts=[]) {
  if(region!=='INDIA')return {screeningStatus:'COMPLETED',screeningCompleted:true,alerts};
  const review=analyzeNoacInteractions({anticoagulant:target,regulatoryRegion:region,indication,crcl:72,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',indiaProduct:{profile:target==='Apixaban'?'PFIZER_INDIA_PI':'RIVAXA',currentLabelAndAuthorizationConfirmed:true}});
  return {...review,alerts:[...review.alerts,...alerts]};
}

const severalRegions = [
  ['USA','Apixaban','Eliquis','5 mg','Twice daily',1.99,2],
  ['USA','Dabigatran','Pradaxa','150 mg','Twice daily',1.99,2],
  ['USA','Rivaroxaban','Xarelto','20 mg','Once daily with the evening meal',2.99,3],
  ['USA','Edoxaban','Savaysa','60 mg','Once daily',2.5,2.51],
  ['EU','Apixaban','Eliquis','5 mg','Twice daily',1.99,2],
  ['EU','Dabigatran','Pradaxa','150 mg','Twice daily',1.99,2],
  ['EU','Rivaroxaban','Xarelto','20 mg','Once daily',3,3.01],
  ['EU','Edoxaban','Lixiana','60 mg','Once daily',2.5,2.51],
  ['INDIA','Apixaban','Eliquis','5 mg','Twice daily',1.99,2]
];
for (const [region, target, brand, dose, frequency, acceptedInr, rejectedInr] of severalRegions) {
  test(`${region} ${brand}: submitted NVAF transition and INR boundaries`, () => {
    const clinicalInfo = { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' };
    const candidate = evaluateNoacDoseCandidate({
      region, drug: target, patient: { age: 68, sex: 'male', weight: 78 }, clinicalInfo,
      apixabanProfile: 'PFIZER_INDIA_PI',
      medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
      laboratoryVitals: { crcl: 72, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
      additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
        euPradaxaClinicalReviewConfirmed: true, euPradaxaCapsuleStrength: '150 mg',
        indiaProduct: { profile: 'PFIZER_INDIA_PI', currentLabelAndAuthorizationConfirmed: true } }
    });
    assert.equal(candidate.candidate?.dose, dose, JSON.stringify(candidate.flags));
    assert.equal(candidate.candidate.frequency, frequency);
    const productPresentation = dose + (target === 'Dabigatran' ? ' hard capsule' : ' film-coated tablet');
    const data = { currentAnticoagulant: 'Warfarin', newAnticoagulant: target, region, indication: 'NVAF', age: 68,
      productName: brand, productPresentation, productIdentityVerified: true, sourceRevisionVerified: true, indicationMappingVerified: true,
      inr: acceptedInr, inrDate: '2026-07-07', inrTime: '08:00', lastDoseDate: '2026-07-06', lastDoseTime: '20:00',
      switchDate: '2026-07-07', switchTime: '12:00', followUpDate: '2026-07-08', followUpTime: '09:00', now: '2026-07-07T10:00:00', crcl: 72 };
    const sourceProfile = resolveSwitchingSourceProfile(data, matrix);
    const plan = { confirmed: true, currentDose: '3 mg', currentFrequency: 'Once daily',
      targetBrand: brand, targetPresentation: productPresentation, targetDose: dose, targetFrequency: frequency };
    const review = (fields = {}, submittedPlan = plan, ddiAlerts = []) => integrateSwitchingReview({
      switching: evaluateAnticoagulantSwitch({ ...data, ...fields, sourceProfile }), dose: candidate,
      ddi: submittedDdi(region,target,'NVAF',ddiAlerts),
      target, assessedDrug: target, region, sourceProfile, currentAnticoagulant: 'Warfarin', indication: 'NVAF', submittedPlan
    });
    const result = review();
    assert.equal(result.assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW', result.message);
    assert.equal(result.actionable, false);
    assert.equal(review({ inr: rejectedInr }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
    for (const input of [{ inrTime: '' }, { inrTime: '11:00' }, { followUpDate: '2026-07-07', followUpTime: '11:59' },
      { lastDoseDate: '2026-07-07', lastDoseTime: '09:00' }]) assert.equal(review(input).assessmentCompleteness, 'PARTIAL_OR_HELD');
    for (const input of [{ confirmed: false }, { currentDose: '' }, { targetFrequency: 'Other' }, { targetDose: '999 mg' },
      { targetBrand: 'Unverified' }, { targetPresentation: '999 mg tablet' }]) {
      assert.equal(review({}, { ...plan, ...input }).assessmentCompleteness, 'PARTIAL_OR_HELD');
    }
    assert.equal(review({}, plan, [{ severity: 'HIGH' }]).status, 'BLOCK_AND_CLINICIAN_REVIEW');
  });
}

const oralPairs = {
  USA: [
    ['Apixaban','Dabigatran'], ['Apixaban','Rivaroxaban'], ['Apixaban','Edoxaban'],
    ['Dabigatran','Apixaban'], ['Dabigatran','Edoxaban'],
    ['Rivaroxaban','Apixaban'], ['Rivaroxaban','Dabigatran'], ['Rivaroxaban','Edoxaban'],
    ['Edoxaban','Apixaban'], ['Edoxaban','Dabigatran'], ['Edoxaban','Rivaroxaban']
  ],
  EU: [
    ['Apixaban','Edoxaban'], ['Dabigatran','Edoxaban'], ['Rivaroxaban','Edoxaban'],
    ['Edoxaban','Apixaban'], ['Edoxaban','Dabigatran'], ['Edoxaban','Rivaroxaban']
  ]
};
const presentationFor = (drug, amount) => amount + (drug === 'Dabigatran' ? ' hard capsule' : ' film-coated tablet');
for (const [region, pairs] of Object.entries(oralPairs)) for (const [current, target] of pairs) {
  test(`${region}: ${current} to ${target} next-dose NVAF plan`, () => {
    const [, , targetBrand, targetDose, targetFrequency] = severalRegions.find(row => row[0] === region && row[1] === target);
    const [, , currentBrand, currentDose, currentFrequency] = severalRegions.find(row => row[0] === region && row[1] === current);
    const dose = evaluateNoacDoseCandidate({
      region, drug: target, patient: { age: 68, sex: 'male', weight: 78 },
      clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' },
      medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
      laboratoryVitals: { crcl: 72, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
      additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
        euPradaxaClinicalReviewConfirmed: true, euPradaxaCapsuleStrength: '150 mg' }
    });
    const entries = { currentAnticoagulant: current, newAnticoagulant: target, region, indication: 'NVAF', age: 68,
      productIdentityVerified: true, sourceRevisionVerified: true, indicationMappingVerified: true,
      lastDoseDate: currentFrequency === 'Twice daily' ? '2026-07-07' : '2026-07-06',
      lastDoseTime: currentFrequency === 'Twice daily' ? '08:00' : '20:00', nextDoseDate: '2026-07-07', nextDoseTime: '20:00',
      confirmedSourceSchedule: true, switchDate: '2026-07-07', switchTime: '20:00',
      followUpDate: '2026-07-08', followUpTime: '09:00', now: '2026-07-07T10:00:00', crcl: 72 };
    const profile = [ [target, targetBrand, targetDose], [current, currentBrand, currentDose] ]
      .map(([drug, productName, amount]) => resolveSwitchingSourceProfile({ ...entries, productName,
        productPresentation: presentationFor(drug, amount) }, matrix)).find(p => p.evidenceReady);
    assert.ok(profile);
    const plan = { confirmed: true, currentDose, currentFrequency, currentBrand, targetBrand, targetDose, targetFrequency,
      targetPresentation: presentationFor(target, targetDose) };
    const review = (overrides = {}, submittedPlan = plan) => integrateSwitchingReview({
      switching: evaluateAnticoagulantSwitch({ ...entries, ...overrides, sourceProfile: profile }), dose,
      ddi: { screeningStatus: 'COMPLETED', screeningCompleted: true, alerts: [] },
      target, assessedDrug: target, region, sourceProfile: profile, currentAnticoagulant: current, indication: 'NVAF', submittedPlan
    });
    const match = review();
    assert.equal(match.assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW', match.message);
    assert.equal(match.actionable, false);
    assert.equal(review({switchTime:'19:59'}).status, 'BLOCK_AND_CLINICIAN_REVIEW');
    assert.equal(review({confirmedSourceSchedule:false}).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(review({}, {...plan, currentBrand:'Unknown'}).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(review({lastDoseTime:'07:59'}).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(review({}, {...plan, targetDose:'999 mg'}).assessmentCompleteness, 'PARTIAL_OR_HELD');
  });
}

const vteDirections = [
  ['USA','Warfarin','Apixaban','Eliquis',1.99,2],
  ['EU','Warfarin','Apixaban','Eliquis',1.99,2],
  ['INDIA','Warfarin','Apixaban','Eliquis',1.99,2],
  ['USA','Warfarin','Rivaroxaban','Xarelto',2.99,3],
  ['EU','Warfarin','Rivaroxaban','Xarelto',2.5,2.51],
  ['INDIA','Warfarin','Rivaroxaban','Rivaxa',2.5,2.51],
  ...['USA','EU','INDIA'].flatMap(region => [
    [region,'LMWH','Apixaban','Eliquis'],
    [region,'LMWH','Rivaroxaban',region === 'INDIA' ? 'Rivaxa' : 'Xarelto'],
    [region,'UFH','Rivaroxaban',region === 'INDIA' ? 'Rivaxa' : 'Xarelto']
  ])
];
for (const [region, current, target, brand, inputInr, aboveInr] of vteDirections) {
  test(`${region} ${current} to ${brand}: submitted active VTE initial regimen`, () => {
    const apix = target === 'Apixaban';
    const ufh = current === 'UFH';
    const warfarin = current === 'Warfarin';
    const doseMg = apix ? '10 mg' : '15 mg';
    const strength = apix ? '5 mg' : '15 mg';
    const frequency = apix ? 'Twice daily' : 'Twice daily for 21 days';
    const dose = evaluateNoacDoseCandidate({
      region, drug: target, patient: { age: 68, sex: 'male', weight: 78 }, apixabanProfile: 'PFIZER_INDIA_PI',
      clinicalInfo: { indication: 'DVT', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No',
        treatmentPhase: 'TREATMENT', apixabanTreatmentDay: 1, rivaroxabanTreatmentDay: 1 },
      medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
      laboratoryVitals: { crcl: 72, serumCreatinine: 1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
      additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
        indiaProduct: { profile: apix ? 'PFIZER_INDIA_PI' : 'RIVAXA', currentLabelAndAuthorizationConfirmed: true } }
    });
    assert.equal(dose.candidate?.dose, doseMg, JSON.stringify(dose));
    const facts = { currentAnticoagulant: current, newAnticoagulant: target, region, indication: 'DVT', age: 68,
      productName: brand, productPresentation: strength + ' film-coated tablet', productIdentityVerified: true,
      sourceRevisionVerified: true, indicationMappingVerified: true, inr: inputInr, inrDate: '2026-07-07', inrTime: '08:00',
      lastDoseDate: ufh ? '2026-07-07' : '2026-07-06', lastDoseTime: ufh ? '20:00' : '20:00',
      nextDoseDate: '2026-07-07', nextDoseTime: '20:00', confirmedSourceSchedule: true, ufhInfusionStopConfirmed: true,
      switchDate: '2026-07-07', switchTime: '20:00', now: '2026-07-07T10:00:00',
      followUpDate: '2026-07-08', followUpTime: '09:00', crcl: 72 };
    const sourceProfile = resolveSwitchingSourceProfile(facts, matrix);
    const plan = { confirmed: true, currentDose: ufh ? '1200 units/hour' : warfarin ? '3 mg' : '80 mg',
      currentFrequency: ufh ? 'Continuous infusion' : 'Once daily', currentBrand: 'enoxaparin',
      targetBrand: brand, targetPresentation: facts.productPresentation, targetDose: doseMg,
      targetFrequency: frequency, targetTreatmentPhase: 'Initial', targetUnitsPerDose: apix ? 2 : 1, withFoodConfirmed: 'Yes' };
    const evaluate = (values = {}, proposed = plan) => integrateSwitchingReview({
      switching: evaluateAnticoagulantSwitch({ ...facts, ...values, sourceProfile }), dose,
      ddi: submittedDdi(region,target,'DVT'),
      target, assessedDrug: target, region, sourceProfile, currentAnticoagulant: current, indication: 'DVT', submittedPlan: proposed
    });
    const result = evaluate();
    assert.equal(result.assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW', result.message);
    assert.equal(result.actionable, false);
    assert.equal(evaluate({}, { ...plan, targetTreatmentPhase: 'Continuation' }).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(evaluate({}, { ...plan, targetUnitsPerDose: 3 }).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(evaluate({}, { ...plan, currentDose: '' }).assessmentCompleteness, 'PARTIAL_OR_HELD');
    if (!apix) assert.equal(evaluate({}, { ...plan, withFoodConfirmed: 'No' }).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(evaluate(warfarin ? { inr: aboveInr } : { switchTime: '20:01' }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
  });
}

const nvafInjectionDirections = [
  ['USA', 'LMWH', 'Apixaban', 0],
  ['USA', 'LMWH', 'Rivaroxaban', 120],
  ['USA', 'UFH', 'Rivaroxaban', 0],
  ['EU', 'LMWH', 'Apixaban', 0],
  ['EU', 'LMWH', 'Rivaroxaban', 120],
  ['EU', 'UFH', 'Rivaroxaban', 0],
  ['INDIA', 'LMWH', 'Apixaban', 0]
];
for (const [region, current, target, minutesBefore] of nvafInjectionDirections) {
  test(`${region} ${current} to ${target}: NVAF submitted plan and label timing boundaries`, () => {
    const [, , brand, targetDose, targetFrequency] = severalRegions.find(row => row[0] === region && row[1] === target);
    const ufh = current === 'UFH';
    const rivaroxaban = target === 'Rivaroxaban';
    const clinicalInfo = { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' };
    const dose = evaluateNoacDoseCandidate({
      region, drug: target, patient: { age: 68, sex: 'male', weight: 78 }, clinicalInfo, apixabanProfile: 'PFIZER_INDIA_PI',
      medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
      laboratoryVitals: { crcl: 72, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
      additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
        indiaProduct: { profile: 'PFIZER_INDIA_PI', currentLabelAndAuthorizationConfirmed: true } }
    });
    assert.equal(dose.candidate?.dose, targetDose);
    assert.equal(dose.candidate?.frequency, targetFrequency);
    const facts = { currentAnticoagulant: current, newAnticoagulant: target, region, indication: 'NVAF', age: 68,
      productName: brand, productPresentation: presentationFor(target, targetDose), productIdentityVerified: true,
      sourceRevisionVerified: true, indicationMappingVerified: true, lastDoseDate: ufh ? '2026-07-07' : '2026-07-06',
      lastDoseTime: '20:00', nextDoseDate: '2026-07-07', nextDoseTime: '20:00', confirmedSourceSchedule: true,
      ufhInfusionStopConfirmed: true, switchDate: '2026-07-07', switchTime: '20:00',
      followUpDate: '2026-07-08', followUpTime: '09:00', now: '2026-07-07T10:00:00', crcl: 72 };
    const plan = { confirmed: true, currentDose: ufh ? '1200 units/hour' : '80 mg', currentBrand: 'enoxaparin',
      currentFrequency: ufh ? 'Continuous infusion' : 'Once daily', targetBrand: brand,
      targetPresentation: facts.productPresentation, targetDose, targetFrequency, withFoodConfirmed: 'Yes' };
    const review = (overrides = {}, submittedPlan = plan, alerts = []) => {
      const input = { ...facts, ...overrides };
      const sourceProfile = resolveSwitchingSourceProfile(input, matrix);
      return integrateSwitchingReview({ switching: evaluateAnticoagulantSwitch({ ...input, sourceProfile }),
        dose, ddi: submittedDdi(region,target,'NVAF',alerts),
        target, assessedDrug: target, region, sourceProfile, currentAnticoagulant: current, indication: 'NVAF', submittedPlan });
    };
    const accepted = review({ switchTime: minutesBefore ? '18:00' : '20:00' });
    assert.equal(accepted.assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW', accepted.message);
    assert.equal(review().assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW');
    assert.equal(accepted.actionable, false);
    assert.equal(accepted.requiresClinicianApproval, true);
    assert.equal(review({ switchTime: minutesBefore ? '17:59' : '19:59' }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
    assert.equal(review({ switchTime: '20:01' }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
    const missingSource = ufh ? { ufhInfusionStopConfirmed: false } : { confirmedSourceSchedule: false };
    assert.equal(review(missingSource).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(review({}, { ...plan, confirmed: false }).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(review({}, plan, [{ severity: 'HIGH' }]).assessmentCompleteness, 'PARTIAL_OR_HELD');
    if (rivaroxaban) assert.equal(review({}, { ...plan, withFoodConfirmed: '' }).assessmentCompleteness, 'PARTIAL_OR_HELD');
  });
}

for (const current of ['UFH', 'LMWH']) {
  test(`EMA Lixiana: ${current} to edoxaban assesses the submitted adult NVAF plan`, () => {
    const ufh = current === 'UFH';
    const dose = evaluateNoacDoseCandidate({
      region: 'EU', drug: 'Edoxaban', patient: { age: 68, sex: 'male', weight: 78 },
      clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' },
      medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
      laboratoryVitals: { crcl: 72, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
      additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }
    });
    assert.equal(dose.candidate?.dose, '60 mg');
    assert.equal(dose.candidate?.frequency, 'Once daily');
    const facts = {
      region: 'EU', indication: 'NVAF', age: 68, crcl: 72, currentAnticoagulant: current, newAnticoagulant: 'Edoxaban',
      productName: 'Lixiana', productPresentation: '60 mg film-coated tablet',
      productIdentityVerified: true, sourceRevisionVerified: true, indicationMappingVerified: true,
      confirmedSourceSchedule: true, ufhInfusionStopConfirmed: true,
      lastDoseDate: ufh ? '2026-07-07' : '2026-07-06', lastDoseTime: ufh ? '16:00' : '20:00',
      now: ufh ? '2026-07-07T17:00:00' : '2026-07-07T10:00:00',
      nextDoseDate: '2026-07-07', nextDoseTime: '20:00', switchDate: '2026-07-07', switchTime: '20:00',
      followUpDate: '2026-07-08', followUpTime: '09:00'
    };
    const plan = { confirmed: true, currentFrequency: ufh ? 'Continuous infusion' : 'Once daily',
      currentDose: ufh ? '1200 units/hour' : '80 mg', currentBrand: 'enoxaparin',
      targetBrand: 'Lixiana', targetPresentation: facts.productPresentation, targetDose: '60 mg', targetFrequency: 'Once daily' };
    const review = (overrides = {}, submittedPlan = plan, alerts = []) => {
      const input = { ...facts, ...overrides };
      const sourceProfile = resolveSwitchingSourceProfile(input, matrix);
      return integrateSwitchingReview({ switching: evaluateAnticoagulantSwitch({ ...input, sourceProfile }), dose,
        ddi: { screeningStatus: 'COMPLETED', screeningCompleted: true, alerts },
        target: 'Edoxaban', assessedDrug: 'Edoxaban', region: 'EU', sourceProfile, currentAnticoagulant: current,
        indication: 'NVAF', submittedPlan });
    };
    const matched = review();
    assert.equal(matched.assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW', matched.message);
    assert.equal(matched.actionable, false);
    for (const switchTime of ['19:59', '20:01']) assert.equal(review({ switchTime }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
    assert.equal(review({ followUpTime: '' }).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(review({ productPresentation: '30 mg film-coated tablet' }).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(review({}, { ...plan, confirmed: false }).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(review({}, plan, [{ severity: 'HIGH' }]).status, 'BLOCK_AND_CLINICIAN_REVIEW');
  });
}

for (const indication of ['DVT', 'PE']) {
  test(`EU: documented Arixtra treatment to Lixiana after completed ${indication} lead-in`, () => {
    const timeline = {
      currentAnticoagulant: 'Fondaparinux', newAnticoagulant: 'Edoxaban', region: 'EU', indication, age: 68,
      productName: 'Lixiana', productPresentation: '60 mg tablet', productIdentityVerified: true,
      sourceRevisionVerified: true, indicationMappingVerified: true, lastDoseDate: '2026-07-06', lastDoseTime: '12:00',
      nextDoseDate: '2026-07-07', nextDoseTime: '12:00', switchDate: '2026-07-07', switchTime: '12:00',
      followUpDate: '2026-07-08', followUpTime: '09:00', now: '2026-07-07T10:00:00', crcl: 72,
      confirmedSourceSchedule: true
    };
    const sourceProfile = resolveSwitchingSourceProfile(timeline, matrix);
    const plan = {
      confirmed: true, currentBrand: 'Arixtra', currentDose: '7.5 mg', currentFrequency: 'Once daily',
      fondaparinuxLeadInVerified: 'Yes', targetTreatmentPhase: 'After lead-in',
      targetBrand: 'Lixiana', targetPresentation: '60 mg tablet', targetDose: '60 mg', targetFrequency: 'Once daily'
    };
    const review = ({ dayCount = 5, circumstances = {}, planChanges = {}, alerts = [] } = {}) => {
      const crcl = circumstances.crcl ?? timeline.crcl;
      const dose = evaluateNoacDoseCandidate({
        region: 'EU', drug: 'Edoxaban', patient: { age: 68, sex: 'male', weight: 78 },
        clinicalInfo: { indication, initialParenteralDays: dayCount, activeMajorBleeding: 'No', mechanicalValve: 'No',
          rheumaticMitralStenosis: 'No', pregnancy: 'No' },
        medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
        laboratoryVitals: { crcl, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
        additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }
      });
      return integrateSwitchingReview({
        switching: evaluateAnticoagulantSwitch({ ...timeline, ...circumstances, sourceProfile }), dose,
        ddi: { screeningStatus: 'COMPLETED', screeningCompleted: true, alerts },
        target: 'Edoxaban', assessedDrug: 'Edoxaban', region: 'EU', sourceProfile, currentAnticoagulant: 'Fondaparinux',
        indication, submittedPlan: { ...plan, ...planChanges }
      });
    };
    const result = review();
    assert.equal(result.assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW', result.message);
    assert.equal(result.actionable, false);
    assert.equal(result.sources.length, 2);
    assert.equal(review({ dayCount: 4 }).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(review({ planChanges: { fondaparinuxLeadInVerified: '' } }).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(review({ planChanges: { currentBrand: 'Unverified' } }).assessmentCompleteness, 'PARTIAL_OR_HELD');
    assert.equal(review({ circumstances: { switchTime: '11:59' } }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
    assert.equal(review({ alerts: [{ severity: 'HIGH' }] }).status, 'BLOCK_AND_CLINICIAN_REVIEW');

    const reduced = { targetPresentation: '30 mg tablet', targetDose: '30 mg' };
    for (const [crcl, expected] of [[30, 'COMPLETE_SUBMITTED_PLAN_REVIEW'], [29.99, 'PARTIAL_OR_HELD']]) {
      const renalTimeline = { ...timeline, crcl, productPresentation: '30 mg tablet' };
      const renalProfile = resolveSwitchingSourceProfile(renalTimeline, matrix);
      const renalCandidate = evaluateNoacDoseCandidate({
        region: 'EU', drug: 'Edoxaban', patient: { age: 68, sex: 'male', weight: 78 },
        clinicalInfo: { indication, initialParenteralDays: 5, activeMajorBleeding: 'No', mechanicalValve: 'No',
          rheumaticMitralStenosis: 'No', pregnancy: 'No' },
        medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
        laboratoryVitals: { crcl, serumCreatinine: 2.8, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
        additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }
      });
      const renalResult = integrateSwitchingReview({
        switching: evaluateAnticoagulantSwitch({ ...renalTimeline, sourceProfile: renalProfile }), dose: renalCandidate,
        ddi: { screeningStatus: 'COMPLETED', screeningCompleted: true, alerts: [] },
        target: 'Edoxaban', assessedDrug: 'Edoxaban', region: 'EU', sourceProfile: renalProfile, currentAnticoagulant: 'Fondaparinux',
        indication, submittedPlan: { ...plan, ...reduced }
      });
      assert.equal(renalResult.assessmentCompleteness, expected, renalResult.message);
    }
  });
}

for (const [region, brand] of [['USA', 'Savaysa'], ['EU', 'Lixiana']]) {
  for (const current of ['UFH', 'LMWH']) for (const indication of ['DVT', 'PE']) {
    test(`${region}: ${current} to ${brand} assesses the first oral ${indication} dose after regional lead-in`, () => {
      const infusion = current === 'UFH';
      const timeline = {
        currentAnticoagulant: current, newAnticoagulant: 'Edoxaban', region, indication, age: 68,
        productName: brand, productPresentation: '60 mg film-coated tablet', productIdentityVerified: true,
        sourceRevisionVerified: true, indicationMappingVerified: true,
        lastDoseDate: infusion ? '2026-07-07' : '2026-07-06', lastDoseTime: infusion ? '08:00' : '12:00',
        nextDoseDate: '2026-07-07', nextDoseTime: '12:00', switchDate: '2026-07-07', switchTime: '12:00',
        followUpDate: '2026-07-08', followUpTime: '09:00', now: '2026-07-07T10:00:00', crcl: 72,
        confirmedSourceSchedule: true, ufhInfusionStopConfirmed: true
      };
      const plan = { confirmed: true, currentBrand: infusion ? '' : 'enoxaparin', currentDose: infusion ? '1200 units/hour' : '80 mg',
        currentFrequency: infusion ? 'Continuous infusion' : 'Once daily', targetTreatmentPhase: 'Initial',
        targetBrand: brand, targetPresentation: '60 mg film-coated tablet', targetDose: '60 mg', targetFrequency: 'Once daily' };
      const review = ({ dayCount = 5, circumstances = {}, planChanges = {}, alerts = [], weight = 78 } = {}) => {
        const input = { ...timeline, ...circumstances };
        const sourceProfile = resolveSwitchingSourceProfile(input, matrix);
        const dose = evaluateNoacDoseCandidate({
          region, drug: 'Edoxaban', patient: { age: 68, sex: 'male', weight },
          clinicalInfo: { indication, initialParenteralDays: dayCount, activeMajorBleeding: 'No', mechanicalValve: 'No',
            rheumaticMitralStenosis: 'No', pregnancy: 'No' },
          medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
          laboratoryVitals: { crcl: input.crcl, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
          additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }
        });
        return integrateSwitchingReview({ switching: evaluateAnticoagulantSwitch({ ...input, sourceProfile }), dose,
          ddi: { screeningStatus: 'COMPLETED', screeningCompleted: true, alerts },
          target: 'Edoxaban', assessedDrug: 'Edoxaban', region, sourceProfile, currentAnticoagulant: current,
          indication, submittedPlan: { ...plan, ...planChanges } });
      };
      const result = review();
      assert.equal(result.assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW', result.message);
      assert.equal(result.actionable, false);
      assert.equal(review({ dayCount: 4 }).assessmentCompleteness, 'PARTIAL_OR_HELD');
      assert.equal(review({ dayCount: 11 }).assessmentCompleteness, region === 'USA' ? 'PARTIAL_OR_HELD' : 'COMPLETE_SUBMITTED_PLAN_REVIEW');
      assert.equal(review({ planChanges: { targetTreatmentPhase: 'Continuation' } }).assessmentCompleteness, 'PARTIAL_OR_HELD');
      assert.equal(review({ planChanges: { confirmed: false } }).assessmentCompleteness, 'PARTIAL_OR_HELD');
      assert.equal(review({ circumstances: { switchTime: '11:59' } }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
      assert.equal(review({ alerts: [{ severity: 'HIGH' }] }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
      assert.equal(review({ weight: 60 }).assessmentCompleteness, 'PARTIAL_OR_HELD');
      const reducedPlan = { targetPresentation: '30 mg film-coated tablet', targetDose: '30 mg' };
      const reducedProfile = { productPresentation: '30 mg film-coated tablet' };
      assert.equal(review({ weight: 60, circumstances: reducedProfile, planChanges: reducedPlan }).assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW');
      if (!infusion) {
        assert.equal(review({ circumstances: { ...reducedProfile, crcl: 30 }, planChanges: reducedPlan }).assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW');
        assert.equal(review({ circumstances: { ...reducedProfile, crcl: 29.99 }, planChanges: reducedPlan }).assessmentCompleteness, 'PARTIAL_OR_HELD');
      }
    });
  }
}

for (const region of ['USA', 'EU']) {
  for (const current of ['UFH', 'LMWH']) for (const indication of ['DVT', 'PE']) {
    test(`${region}: ${current} to Pradaxa assesses the first oral ${indication} dose after regional lead-in`, () => {
      const infusion = current === 'UFH';
      const timeline = {
        currentAnticoagulant: current, newAnticoagulant: 'Dabigatran', region, indication, age: 68,
        productName: 'Pradaxa', productPresentation: '150 mg hard capsule', productIdentityVerified: true,
        sourceRevisionVerified: true, indicationMappingVerified: true,
        lastDoseDate: infusion ? '2026-07-07' : '2026-07-06', lastDoseTime: '12:00',
        nextDoseDate: '2026-07-07', nextDoseTime: '12:00', switchDate: '2026-07-07', switchTime: '12:00',
        followUpDate: '2026-07-08', followUpTime: '09:00', now: '2026-07-07T09:00:00', crcl: 72,
        confirmedSourceSchedule: true, ufhInfusionStopConfirmed: true
      };
      const plan = { confirmed: true, currentBrand: infusion ? '' : 'enoxaparin', currentDose: infusion ? '1200 units/hour' : '80 mg',
        currentFrequency: infusion ? 'Continuous infusion' : 'Once daily', targetTreatmentPhase: 'Initial',
        targetBrand: 'Pradaxa', targetPresentation: '150 mg hard capsule', targetDose: '150 mg', targetFrequency: 'Twice daily' };
      const review = ({ dayCount = 5, circumstances = {}, planChanges = {}, alerts = [] } = {}) => {
        const input = { ...timeline, ...circumstances };
        const sourceProfile = resolveSwitchingSourceProfile(input, matrix);
        const dose = evaluateNoacDoseCandidate({
          region, drug: 'Dabigatran', patient: { age: 68, sex: 'male', weight: 78 },
          clinicalInfo: { indication, initialParenteralDays: dayCount, activeMajorBleeding: 'No', mechanicalValve: 'No',
            rheumaticMitralStenosis: 'No', pregnancy: 'No' },
          medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
          laboratoryVitals: { crcl: input.crcl, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
          additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
            euPradaxaClinicalReviewConfirmed: true, euPradaxaCapsuleStrength: '150 mg' }
        });
        return integrateSwitchingReview({ switching: evaluateAnticoagulantSwitch({ ...input, sourceProfile }), dose,
          ddi: { screeningStatus: 'COMPLETED', screeningCompleted: true, alerts },
          target: 'Dabigatran', assessedDrug: 'Dabigatran', region, sourceProfile, currentAnticoagulant: current,
          indication, submittedPlan: { ...plan, ...planChanges } });
      };
      const result = review();
      assert.equal(result.assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW', result.message);
      assert.equal(result.actionable, false);
      assert.equal(review({ dayCount: 4 }).assessmentCompleteness, 'PARTIAL_OR_HELD');
      assert.equal(review({ dayCount: 11 }).assessmentCompleteness, region === 'USA' ? 'PARTIAL_OR_HELD' : 'COMPLETE_SUBMITTED_PLAN_REVIEW');
      assert.equal(review({ planChanges: { targetTreatmentPhase: 'Continuation' } }).assessmentCompleteness, 'PARTIAL_OR_HELD');
      assert.equal(review({ planChanges: { confirmed: false } }).assessmentCompleteness, 'PARTIAL_OR_HELD');
      assert.equal(review({ circumstances: { switchTime: infusion ? '12:01' : '09:59' } }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
      assert.equal(review({ alerts: [{ severity: 'HIGH' }] }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
      assert.equal(review({ circumstances: { crcl: 29.99 } }).assessmentCompleteness, 'PARTIAL_OR_HELD');
      if (region === 'USA') {
        assert.equal(review({ circumstances: { crcl: 30 } }).assessmentCompleteness, 'PARTIAL_OR_HELD');
        assert.equal(review({ circumstances: { crcl: 30.01 } }).assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW');
      }
      if (!infusion) {
        assert.equal(review({ circumstances: { switchTime: '10:00' } }).assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW');
        assert.equal(review({ planChanges: { currentBrand: 'Unverified' } }).assessmentCompleteness, 'PARTIAL_OR_HELD');
      }
    });
  }
}

test('USA: standard Pradaxa to Xarelto uses verified twice-daily source and the inclusive 0 to 120 minute window', () => {
  const timeline = {
    region: 'USA', currentAnticoagulant: 'Dabigatran', newAnticoagulant: 'Rivaroxaban', indication: 'NVAF', age: 68,
    productName: 'Xarelto', productPresentation: '20 mg film-coated tablet', productIdentityVerified: true,
    sourceRevisionVerified: true, indicationMappingVerified: true, lastDoseDate: '2026-07-07', lastDoseTime: '08:00',
    nextDoseDate: '2026-07-07', nextDoseTime: '20:00', switchDate: '2026-07-07', switchTime: '20:00',
    followUpDate: '2026-07-08', followUpTime: '09:00', now: '2026-07-07T10:00:00', crcl: 72, confirmedSourceSchedule: true
  };
  const plan = { confirmed: true, currentBrand: 'Pradaxa', currentDose: '150 mg', currentFrequency: 'Twice daily',
    targetBrand: 'Xarelto', targetPresentation: '20 mg film-coated tablet', targetDose: '20 mg',
    targetFrequency: 'Once daily with the evening meal' };
  const review = (circumstances = {}, planChanges = {}, alerts = []) => {
    const input = { ...timeline, ...circumstances };
    const sourceProfile = resolveSwitchingSourceProfile(input, matrix);
    const dose = evaluateNoacDoseCandidate({
      region: 'USA', drug: 'Rivaroxaban', patient: { age: 68, sex: 'male', weight: 78 },
      clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No',
        rheumaticMitralStenosis: 'No', pregnancy: 'No' },
      medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
      laboratoryVitals: { crcl: input.crcl, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
      additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }
    });
    return integrateSwitchingReview({ switching: evaluateAnticoagulantSwitch({ ...input, sourceProfile }), dose,
      ddi: { screeningStatus: 'COMPLETED', screeningCompleted: true, alerts }, target: 'Rivaroxaban',
      assessedDrug: 'Rivaroxaban', region: 'USA', sourceProfile, currentAnticoagulant: 'Dabigatran', indication: 'NVAF',
      submittedPlan: { ...plan, ...planChanges } });
  };
  for (const switchTime of ['18:00', '20:00']) {
    const result = review({ switchTime });
    assert.equal(result.assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW', result.message);
    assert.equal(result.actionable, false);
    assert.equal(result.sources.length, 2);
  }
  for (const switchTime of ['17:59', '20:01']) assert.equal(review({ switchTime }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
  for (const currentDose of ['75 mg', '999 mg', '']) assert.equal(review({}, { currentDose }).assessmentCompleteness, 'PARTIAL_OR_HELD');
  assert.equal(review({}, { currentFrequency: 'Once daily' }).assessmentCompleteness, 'PARTIAL_OR_HELD');
  assert.equal(review({}, { targetFrequency: 'Once daily' }).assessmentCompleteness, 'PARTIAL_OR_HELD');
  assert.equal(review({}, { confirmed: false }).assessmentCompleteness, 'PARTIAL_OR_HELD');
  assert.equal(review({}, {}, [{ severity: 'HIGH' }]).status, 'BLOCK_AND_CLINICIAN_REVIEW');
  const renalTarget = { targetPresentation: '15 mg tablet', targetDose: '15 mg' };
  assert.equal(review({ crcl: 30, productPresentation: '15 mg tablet' }, renalTarget).assessmentCompleteness, 'PARTIAL_OR_HELD');
  assert.equal(review({ crcl: 30.01, productPresentation: '15 mg tablet' }, renalTarget).assessmentCompleteness, 'COMPLETE_SUBMITTED_PLAN_REVIEW');
});
