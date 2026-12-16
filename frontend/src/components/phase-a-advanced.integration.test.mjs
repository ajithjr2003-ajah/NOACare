import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';
import { cardioversionConfirmations } from '../clinicalRules/eliquisCardioversion.js';
import { acsEligibility } from '../clinicalRules/xareltoVascularPlan.js';

const yes = fields => Object.fromEntries(fields.map(([key]) => [key,'Yes']));
function assess(drug,region,clinicalInfo,{crcl=75,patient={},meds=[],safety={},labs={}}={}) {
  return evaluateNoacDoseCandidate({
    region,drug,apixabanProfile:'PFIZER_INDIA_PI',patient:{age:65,sex:'male',weight:78,...patient},
    clinicalInfo:{indication:'NVAF',activeMajorBleeding:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',pregnancy:'No',...clinicalInfo},
    laboratoryVitals:{crcl,serumCreatinine:1.1,activeBleeding:'No',liverDisease:'No',cirrhosis:'No',...(clinicalInfo.cardioversionRequested==='Yes'?{alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2}:{}),...labs},
    medications:meds,medicationReconciliationStatus:meds.length?'COMPLETE':'EMPTY_CONFIRMED',
    additionalSafety:{severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No',
      indiaProduct:{profile:'PFIZER_INDIA_PI',currentLabelAndAuthorizationConfirmed:true},...safety}
  });
}
const cardio={treatmentStatus:'Newly diagnosed',cardioversionRequested:'Yes',...yes(cardioversionConfirmations),cardioversionStrategy:'FIVE_DOSES',
  cardioversionLeadHours:60,cardioversionDoseCount:5, indiaCardioStableElective:'Yes',indiaCardioTherapeuticHistory:'No',indiaCardioToeNegative:'Yes',indiaCardioNoKnownThrombus:'Yes',indiaCardioPost28Days:'Yes',indiaCardioLongTermReview:'Yes'};
for(const region of ['EU','INDIA']) {
  test(`${region} Eliquis planned and early cardioversion retains local eligible maintenance dose`,()=>{
    const standard=assess('Apixaban',region,cardio).candidate;
    assert.equal(standard?.ruleId,`APIXABAN_${region}_NVAF_CARDIOVERSION_START`);
    assert.equal(standard.dose,'5 mg');
    assert.match(standard.instructions.join(' '),/five single doses/);
    const early={...cardio,cardioversionStrategy:'FIRST_LOADING_DOSE',cardioversionLeadHours:2,cardioversionDoseCount:0};
    for(const [opts,dose,loading] of [[{},'5 mg',/single 10 mg/],[{patient:{age:80,weight:60}},'2.5 mg',/single 5 mg/]]) {
      const result=assess('Apixaban',region,early,opts);
      assert.equal(result.candidate?.dose,dose);
      assert.match(result.candidate.instructions.join(' '),loading);
      assert.equal(result.actionable,false);
    }
    for(const fields of [{cardioversionLeadHours:59.99},{cardioversionDoseCount:4},{cardioversionImagingNegative:'No'},
      {cardioversionAdherenceVerified:'Unknown'},{cardioversionFollowupVerified:'No'}]) {
      assert.equal(assess('Apixaban',region,{...cardio,...fields}).candidate,null);
    }
    assert.equal(assess('Apixaban',region,{...early,cardioversionLeadHours:1.99}).candidate,null);
    assert.equal(assess('Apixaban',region,{...early,cardioversionDoseCount:1}).candidate,null);
    assert.equal(assess('Apixaban',region,early,{labs:{activeBleeding:'Yes'}}).candidate,null);
  });
}
test('EMA ACS ASA-only candidate requires stabilization, biomarkers, prior stroke exclusion and 24 hours',()=>{
  const input={indication:'ACS',...yes(acsEligibility),vascularBenefitConfirmed:'Yes',acsHoursSinceAdmission:24};
  const meds=[{name:'aspirin',route:'Oral',routeConfirmed:true,dose:'81 mg',frequency:'Once daily'}];
  const result=assess('Rivaroxaban','EU',input,{meds});
  assert.equal(result.candidate?.ruleId,'RIVAROXABAN_EU_ACS_ASA',JSON.stringify(result.flags));
  assert.equal(result.candidate.dose,'2.5 mg');
  assert.equal(result.candidate.frequency,'Twice daily');
  for(const change of [{acsHoursSinceAdmission:23.99},{acsNoStrokeOrTia:'No'},{acsBiomarkersVerified:'Unknown'},{acsParenteralStopped:'No'}]) {
    assert.equal(assess('Rivaroxaban','EU',{...input,...change},{meds}).candidate,null);
  }
  assert.equal(assess('Rivaroxaban','INDIA',input,{meds}).candidate,null);
  assert.equal(assess('Rivaroxaban','EU',input,{meds:[...meds,{name:'clopidogrel'}]}).candidate,null);
});
test('EMA postoperative Pradaxa selects the named P-gp branch once',()=>{
  const input={indication:'ORTHO_VTEP',orthopaedicProcedure:'KNEE',orthopaedicPradaxaStage:'MAINTENANCE',
    orthopaedicFirstDose:'No',orthopaedicHaemostasis:'Yes',orthopaedicNeuraxialSafety:'Yes',orthopaedicPradaxaInhibitorVerified:'Yes'};
  const safety={orthopaedicPradaxaCapsuleStrength:'75 mg',orthopaedicPradaxaPlanConfirmed:true};
  const oral=name=>({name,route:'Oral',routeConfirmed:true});
  for(const name of ['amiodarone','quinidine','verapamil']){
    const result=assess('Dabigatran','EU',input,{meds:[oral(name)],patient:{age:80},safety});
    assert.equal(result.candidate?.dose,'150 mg',JSON.stringify(result.flags));
    assert.match(result.candidate.instructions.join(' '),/same time/);
  }
  for(const crcl of [30,50]){
    assert.equal(assess('Dabigatran','EU',input,{crcl,meds:[oral('verapamil')],safety}).candidate,null);
    const result=assess('Dabigatran','EU',{...input,orthopaedicPradaxaVerapamilDailySelected:'Yes'},{crcl,meds:[oral('verapamil')],safety});
    assert.equal(result.candidate?.dose,'75 mg');
  }
  assert.equal(assess('Dabigatran','EU',input,{meds:[oral('dronedarone')],safety}).candidate,null);
});
test('EMA Lixiana high CrCl uses documented balance and preserves EU reduction criteria',()=>{
  const input={euLixianaHighCrcl:'Yes',euLixianaHighCrclBalance:'Yes'};
  for(const crcl of [94,95,95.01,120]){
    const result=assess('Edoxaban','EU',input,{crcl});
    assert.equal(result.candidate?.ruleId,'EDOXABAN_EU_NVAF_HIGH_CRCL',JSON.stringify(result.flags));
    assert.equal(result.candidate.dose,'60 mg');
    assert.equal(assess('Edoxaban','EU',input,{crcl,patient:{weight:60}}).candidate?.dose,'30 mg');
  }
  assert.equal(assess('Edoxaban','EU',{...input,euLixianaHighCrclBalance:'No'},{crcl:110}).candidate,null);
  assert.equal(assess('Edoxaban','USA',input,{crcl:95.01}).candidate,null);
});

test('EMA ACS aspirin plus clopidogrel requires exact reconciled combination and prescriber confirmation',()=>{
  const input={indication:'ACS',...yes(acsEligibility),vascularBenefitConfirmed:'Yes',acsHoursSinceAdmission:24,
    acsDualAntiplateletVerified:'Yes'};
  const entry=(name,dose)=>({name,route:'Oral',routeConfirmed:true,dose,frequency:'Once daily'});
  const meds=[entry('clopidogrel','75 mg'),entry('aspirin','81 mg')];
  const result=assess('Rivaroxaban','EU',input,{meds});
  assert.equal(result.candidate?.ruleId,'RIVAROXABAN_EU_ACS_ASA_CLOPIDOGREL',JSON.stringify(result.flags));
  assert.match(result.candidate.instructions.join(' '), /clopidogrel 75 mg once daily/);
  assert.equal(assess('Rivaroxaban','EU',{...input,acsDualAntiplateletVerified:'No'},{meds}).candidate,null);
  assert.equal(assess('Rivaroxaban','EU',input,{meds:[entry('clopidogrel','150 mg'),meds[1]]}).candidate,null);
});
