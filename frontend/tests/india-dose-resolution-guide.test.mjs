import test from 'node:test';
import assert from 'node:assert/strict';
import {indiaDoseResolutionGuide as guide} from '../src/components/indiaDoseResolutionGuide.mjs';
import {calculateCockcroftGault} from '../src/components/cockcroftGault.mjs';
const drugs=['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'];
const fixture=(drug,indication='NVAF')=>{
 const age=66,weight=75,creatinine=1.1;
 const current=indication==='NVAF'?'None':drug;
 return {region:'INDIA',drug,indication,patient:{age,weight,sex:'male',sbp:120},
 clinicalInfo:{indication,currentAnticoagulant:current,treatmentStatus:current==='None'?'Newly diagnosed':'Already on NOAC',treatmentPhase:'TREATMENT',apixabanTreatmentDay:22,rivaroxabanTreatmentDay:22,initialParenteralDays:5,activeCancer:'No',hestiaInstability:'No',hestiaThrombolysis:'No',cardioversionRequested:'No',hypertension:'Yes',activeMajorBleeding:'No',majorBleedingLesion:'No',bleedingHistory:'No',anemia:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',antiphospholipidSyndrome:'No',pregnancy:'No',hasbledHypertension:'No',hasbledRenal:'No',hasbledLiver:'No',hasbledStroke:'No',hasbledBleeding:'No',hasbledDrugs:'No',hasbledAlcohol:'No'},
 laboratoryVitals:{serumCreatinine:creatinine,serumCreatinineRaw:String(creatinine),serumCreatinineUnit:'mg/dL',crcl:calculateCockcroftGault({ageYears:age,weightKg:weight,sex:'male',creatinineMgDl:creatinine}),renalFunctionStability:'STABLE',renalReplacementStatus:'NONE',activeBleeding:'No',liverDisease:'No',cirrhosis:'No',alt:20,ast:20,bilirubin:0.5,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2},
 medication:{currentAnticoagulant:current,currentDose:current==='None'?'':({Apixaban:'5 mg',Rivaroxaban:'20 mg',Dabigatran:'150 mg',Edoxaban:'60 mg'})[drug],currentFrequency:current==='None'?'':['Apixaban','Dabigatran'].includes(drug)?'Twice daily':'Once daily',isSwitching:'No',medicationReconciliationStatus:'EMPTY_CONFIRMED',medications:[],additionalSafety:{severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No'}},
 outcome:{status:'REVIEW_REQUIRED',candidate:null,ddiStatus:'SCREENED_NO_UNRESOLVED_ALERTS',switchStatus:'NOT_REQUESTED'}};
};
function neverDose(r){assert.equal(r.patientDose,null);assert.equal(r.patientFrequency,null);assert.equal(r.candidate,null);assert.equal(r.actionable,false);assert.equal(r.automatedPrescribing,false);}
for(const drug of drugs){
 test(drug+' offers static document references only, never a patient candidate',()=>{
  const g=guide(fixture(drug));neverDose(g);assert.equal(g.tasks.length,0);assert.ok(g.documentaryOptions.length);assert.ok(g.sources.length>=2);
  const v=guide(fixture(drug,'DVT'));neverDose(v);assert.ok(v.documentaryOptions.length);
 });
 test(drug+' missing or unsafe clinical facts never display numerical examples',()=>{
  for(const mutate of [
   x=>{delete x.patient.age},x=>{delete x.patient.weight},x=>{x.laboratoryVitals.crcl=null},
   x=>{x.laboratoryVitals.crcl=50},x=>{x.laboratoryVitals.serumCreatinineUnit='bad'},
   x=>{x.laboratoryVitals.renalReplacementStatus='DIALYSIS'},x=>{x.laboratoryVitals.renalFunctionStability='UNSTABLE'},
   x=>{x.clinicalInfo.activeMajorBleeding='Yes'},x=>{delete x.clinicalInfo.majorBleedingLesion},
   x=>{x.laboratoryVitals.activeBleeding='Unknown'},x=>{x.clinicalInfo.mechanicalValve='Yes'},
   x=>{x.clinicalInfo.anemia='Yes'},x=>{x.medication.additionalSafety.hepaticCoagulopathy='Unknown'},
   x=>{x.medication.medicationReconciliationStatus='NOT_PERFORMED'},x=>{x.outcome.ddiStatus='INCOMPLETE'},
   x=>{x.medication.isSwitching='Yes'},x=>{x.outcome.status='BLOCKED'},
   x=>{x.clinicalInfo.indication='DVT'},x=>{x.laboratoryVitals.alt=100},
   x=>{x.medication.currentAnticoagulant='Warfarin'},x=>{x.outcome.candidate={dose:'test'}}
  ]){
   const x=fixture(drug);mutate(x);const r=guide(x);neverDose(r);assert.equal(r.documentaryOptions.length,0);assert.ok(r.sources.length);
  }
 });
}
test('unsupported indication, region and ingredient never receive an extrapolated guide',()=>{
 for(const patch of [{region:'USA'},{region:'EU'},{drug:'Warfarin'},{indication:'LVT'},{indication:'Unknown'}])assert.equal(guide({...fixture('Apixaban'),...patch}),null);
});
test('VTE phase, PE instability, parenteral lead-in and recurrence data are explicitly reviewed',()=>{
 for(const drug of drugs){
  for(const patch of [{treatmentPhase:'Unknown'},{hestiaInstability:'Yes'},{hestiaThrombolysis:'Unknown'},{treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'No',completedTreatmentMonths:3}]){
   const x=fixture(drug,'PE');Object.assign(x.clinicalInfo,patch);const r=guide(x);neverDose(r);assert.ok(r.tasks.length);assert.equal(r.documentaryOptions.length,0);
  }
 }
 for(const drug of ['Dabigatran','Edoxaban']){
  const x=fixture(drug,'DVT');x.clinicalInfo.initialParenteralDays=4;const r=guide(x);assert.match(r.tasks.map(t=>t.message).join(' '),/parenteral/);assert.equal(r.documentaryOptions.length,0);
 }
});
test('conflicting acute PE and unsafe age or renal contexts remain source links only',()=>{
 const r=guide(fixture('Rivaroxaban','PE'));assert.equal(r.documentaryOptions.length,0);neverDose(r);
 for(const drug of ['Dabigatran','Edoxaban']){
  const x=fixture(drug);x.patient.age=80;x.laboratoryVitals.crcl=calculateCockcroftGault({ageYears:80,weightKg:75,sex:'male',creatinineMgDl:1.1});
  assert.equal(guide(x).documentaryOptions.length,0);
 }
});
test('absent safety context gives completion tasks and source links, never numerical examples',()=>{
 for(const drug of drugs){const r=guide({region:'INDIA',drug,indication:'NVAF'});neverDose(r);assert.ok(r.tasks.length);assert.equal(r.documentaryOptions.length,0);}
});

test('review guide exposes abnormal and missing presentation findings without numerical examples',()=>{
 for(const drug of drugs){
  const base=fixture(drug,'PE');
  for(const [target,mutate,kind] of [
   ['heartRate',x=>{delete x.patient.heartRate},'VERIFY_INFORMATION'],
   ['heartRate',x=>{x.patient.heartRate=120},'CLINICAL_REVIEW'],
   ['oxygen',x=>{delete x.clinicalInfo.oxygenSaturation},'VERIFY_INFORMATION'],
   ['oxygen',x=>{x.clinicalInfo.oxygenSaturation=85},'CLINICAL_REVIEW'],
   ['bp',x=>{x.patient.sbp=85},'CLINICAL_REVIEW'],
   ['liver',x=>{x.laboratoryVitals.alt=100},'CLINICAL_REVIEW']
  ]){
   const x=structuredClone(base);mutate(x);const before=structuredClone(x);
   const r=guide(x);neverDose(r);assert.equal(r.documentaryOptions.length,0);assert.equal(r.tasks.find(t=>t.target===target)?.kind,kind);assert.deepEqual(x,before);
  }
 }
});

test('edoxaban higher-clearance NVAF points to clinician review without modifying measured renal data',()=>{
 const x=fixture('Edoxaban');Object.assign(x.laboratoryVitals,{serumCreatinine:0.9,serumCreatinineRaw:'0.9',crcl:calculateCockcroftGault({ageYears:x.patient.age,weightKg:x.patient.weight,sex:x.patient.sex,creatinineMgDl:0.9})});
 const before=structuredClone(x),r=guide(x);neverDose(r);
 assert.equal(r.documentaryOptions.length,0);assert.match(r.tasks.find(t=>t.target==='product').message,/retain the measured clearance/);assert.deepEqual(x,before);
});

test('ongoing submitted anticoagulant dose and frequency receive exact correction links without inferring values',()=>{
 for(const drug of drugs){
  const x=fixture(drug,'DVT');x.medication.currentDose='';x.medication.currentFrequency='Unknown';
  const r=guide(x);neverDose(r);assert.equal(r.documentaryOptions.length,0);
  assert.equal(r.tasks.find(t=>t.target==='currentDose').destination.id,'md-current-dose');
  assert.equal(r.tasks.find(t=>t.target==='currentFrequency').destination.id,'md-current-frequency');
 }
 const x=fixture('Dabigatran','DVT');x.clinicalInfo.initialParenteralDays=11;
 const r=guide(x);neverDose(r);assert.equal(r.documentaryOptions.length,0);assert.equal(r.tasks.find(t=>t.target==='leadIn').kind,'CLINICAL_REVIEW');
});
test('extended rivaroxaban recurrence risk has an exact correction or clinical-review link',()=>{
 for(const indication of ['DVT','PE'])for(const risk of ['', 'Unknown','HIGH']){
  const x=fixture('Rivaroxaban',indication);
  Object.assign(x.clinicalInfo,{treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6,extendedVteRecurrenceRisk:risk});
  const before=structuredClone(x),r=guide(x);neverDose(r);assert.equal(r.documentaryOptions.length,0);
  const task=r.tasks.find(t=>t.target==='recurrenceRisk');assert.equal(task.destination.id,'ci-extendedVteRecurrenceRisk');assert.equal(task.kind,risk==='HIGH'?'CLINICAL_REVIEW':'VERIFY_INFORMATION');assert.deepEqual(x,before);
 }
});

test('hepatic correction identifies inconsistent score and gives drug-specific non-prescribing review',()=>{
 for(const drug of drugs){
  const x=fixture(drug);Object.assign(x.laboratoryVitals,{liverDisease:'Yes',cirrhosis:'Yes',albumin:2,inr:2.5,ascites:'Mild',encephalopathy:'No',childPugh:{complete:true,total:5,category:'A'}});
  const r=guide(x);neverDose(r);assert.equal(r.documentaryOptions.length,0);
  const cp=r.tasks.find(t=>t.target==='childPugh');assert.equal(cp.kind,'CLINICAL_REVIEW');assert.equal(cp.destination.id,'nc-dose-child-pugh');
  const label=r.tasks.find(t=>t.target==='liver'&&t.message.includes('No patient dose'));
  assert.ok(label,drug);
 }
});

test('contradictory renal modality suppresses numerical documentary options and links to the verified clinical field',()=>{
 for(const drug of drugs){
  const x=fixture(drug);x.laboratoryVitals.onDialysis='Yes';
  const r=guide(x);neverDose(r);assert.equal(r.documentaryOptions.length,0);
  const tasks=r.tasks.filter(t=>t.target==='renal');assert.equal(tasks.length,1);assert.equal(tasks[0].kind,'CLINICAL_REVIEW');
 }
});
