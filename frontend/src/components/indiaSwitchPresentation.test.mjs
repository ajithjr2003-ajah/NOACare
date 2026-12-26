import test from 'node:test';
import assert from 'node:assert/strict';
import matrix from '../clinicalRules/switching-label-evidence-matrix.json' with { type: 'json' };
import { evaluateAnticoagulantSwitch } from './anticoagulantSwitchRules.js';
import { resolveSwitchingSourceProfile } from './switchingSourceProfileGate.js';
import { gateSwitchingDoseCandidate, integrateSwitchingReview } from './integratedSwitchingReview.js';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';

const severalRegions = [['INDIA','Apixaban','Eliquis','5 mg','Twice daily',1.99,2]];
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
    const currentDdi = analyzeNoacInteractions({anticoagulant:target,regulatoryRegion:region,indication:'NVAF',crcl:72,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',indiaProduct:{profile:'PFIZER_INDIA_PI',currentLabelAndAuthorizationConfirmed:true}});
    const review = (fields = {}, submittedPlan = plan, ddiAlerts = []) => integrateSwitchingReview({
      switching: evaluateAnticoagulantSwitch({ ...data, ...fields, sourceProfile }), dose: candidate,
      ddi: { ...currentDdi, alerts: ddiAlerts },
      target, assessedDrug: target, region, sourceProfile, currentAnticoagulant: 'Warfarin', indication: 'NVAF', submittedPlan
    });
    assert.equal(sourceProfile.strengthMg, 5);
    const p25 = resolveSwitchingSourceProfile({...data, productPresentation:'2.5 mg film-coated tablet'},matrix);
    assert.equal(p25.strengthMg,2.5);
    assert.equal(review().assessmentCompleteness,'COMPLETE_SUBMITTED_PLAN_REVIEW');
    const check = (profile, submittedPlan=plan) => integrateSwitchingReview({switching:evaluateAnticoagulantSwitch({...data,sourceProfile:profile}),dose:candidate,ddi:currentDdi,target,assessedDrug:target,region,sourceProfile:profile,currentAnticoagulant:'Warfarin',indication:'NVAF',submittedPlan});
    const held=check(p25); assert.equal(held.assessmentCompleteness,'PARTIAL_OR_HELD'); assert.equal(gateSwitchingDoseCandidate(candidate,held,'Yes').candidate,null);
    const matching=check(p25,{...plan,targetPresentation:'2.5 mg film-coated tablet',targetUnitsPerDose:2}); assert.equal(matching.assessmentCompleteness,'COMPLETE_SUBMITTED_PLAN_REVIEW'); assert.equal(matching.actionable,false);
    for (const strengthMg of [undefined,null,'5',10,NaN]) { const result=check({...sourceProfile,strengthMg}); assert.equal(result.assessmentCompleteness,'PARTIAL_OR_HELD'); assert.equal(gateSwitchingDoseCandidate(candidate,result,'Yes').candidate,null); }
    assert.equal(review({inr:rejectedInr}).status,'BLOCK_AND_CLINICIAN_REVIEW');
    const unknown=resolveSwitchingSourceProfile({...data,productName:'Unknown'},matrix);assert.equal(unknown.evidenceReady,false);assert.equal(check(unknown).assessmentCompleteness,'PARTIAL_OR_HELD');
  });
}
