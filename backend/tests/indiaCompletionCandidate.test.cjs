const test=require('node:test'), assert=require('node:assert/strict');
const {validateAssessmentForCompletion:validate}=require('../validation/assessmentCompletion');
const {makeReviewInputBinding}=require('../validation/reviewInputBinding.cjs');
function record(){return {age:65,sex:'female',height:170,weight:72,regulatoryRegion:'India',clinicalInfo:{indication:'NVAF',treatmentStatus:'Newly diagnosed',activeMajorBleeding:'No',majorBleedingLesion:'No'},laboratoryVitals:{serumCreatinine:'1.1',activeBleeding:'No'},medicationDetails:{noacUnderAssessment:'Apixaban',confirmedIndiaProfile:'PFIZER_INDIA_PI',isSwitching:'No',medicationReconciliationStatus:'EMPTY_CONFIRMED',medications:[],medicationReviewCompleted:true,doseCandidateReview:{status:'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL',candidate:{drug:'Apixaban',region:'INDIA',indication:'NVAF',dose:'5 mg',frequency:'Twice daily',notAnOrder:true,requiresClinicianApproval:true},ddiScreeningStatus:'COMPLETED',requiresClinicianApproval:true,automatedPrescribing:false,actionable:false,flags:[]},interactionReview:{checkedAnticoagulant:'Apixaban',regulatoryRegion:'INDIA',indication:'NVAF',screeningStatus:'COMPLETED',screeningCompleted:true,alerts:[]}}};}
function bind(d){const b=makeReviewInputBinding({patient:d,clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medicationDetails:d.medicationDetails});for(const r of [d.medicationDetails.doseCandidateReview,d.medicationDetails.interactionReview,d.medicationDetails.auxiliaryReviewContext])if(r)r.reviewInputBinding=b;return validate(d);}
function held(d,phrase='clinical safety contract'){const r=bind(d);assert.equal(r.valid,false,JSON.stringify(r));assert.ok(r.errors.some(x=>x.includes(phrase)),JSON.stringify(r));}
test('supported exact-product candidate remains documentable',()=>assert.deepEqual(bind(record()),{valid:true,errors:[]}));
test('rivaroxaban exact profile remains documentable',()=>{const d=record(),m=d.medicationDetails;m.noacUnderAssessment='Rivaroxaban';m.confirmedIndiaProfile='RIVAXA';m.doseCandidateReview.candidate.drug='Rivaroxaban';m.interactionReview.checkedAnticoagulant='Rivaroxaban';assert.equal(bind(d).valid,true);});
test('held Indian ingredients cannot complete a saved candidate even with matching binding',()=>{for(const drug of ['Dabigatran','Edoxaban']){const d=record(),m=d.medicationDetails;m.noacUnderAssessment=drug;m.doseCandidateReview.candidate.drug=drug;m.interactionReview.checkedAnticoagulant=drug;held(d);}});
test('wrong or missing profile held',()=>{for(const value of [null,'RIVAXA','SANOXABAN_DOCUMENT_ONLY',['PFIZER_INDIA_PI']]){const d=record();d.medicationDetails.confirmedIndiaProfile=value;held(d);}});
test('reference only cannot be saved as clinical review',()=>{for(const v of [{reference:{dose:'5 mg'}},{referenceOnly:true},{candidate:{referenceOnly:true}}]){const d=record();Object.assign(d.medicationDetails.doseCandidateReview,v);held(d,'hypothetical reference');}});
test('malformed or unapproved candidate envelope held',()=>{for(const v of [{flags:[{severity:'REVIEW'}]},{flags:null},{actionable:true},{automatedPrescribing:true},{requiresClinicianApproval:false},{status:'MANUAL_REVIEW_REQUIRED'},{ddiScreeningStatus:'INCOMPLETE'}]){const d=record();Object.assign(d.medicationDetails.doseCandidateReview,v);held(d);}});
test('candidate with missing dose, frequency or notAnOrder held',()=>{for(const v of [{dose:''},{frequency:[]},{notAnOrder:false},{requiresClinicianApproval:false}]){const d=record();Object.assign(d.medicationDetails.doseCandidateReview.candidate,v);held(d);}});
test('incomplete or missing saved DDI held',()=>{for(const v of [null,{screeningStatus:'INCOMPLETE'},{screeningCompleted:false},{alerts:[{severity:'HIGH'}]}]){const d=record();if(v===null)d.medicationDetails.interactionReview=null;else Object.assign(d.medicationDetails.interactionReview,v);held(d);}});
test('bleeding positive cannot retain a candidate',()=>{const d=record();d.clinicalInfo.activeMajorBleeding='Yes';held(d);});
test('manual review for held ingredient and active bleeding still documentable',()=>{const d=record(),m=d.medicationDetails;m.noacUnderAssessment='Edoxaban';m.confirmedIndiaProfile=null;m.doseCandidateReview={candidate:null,status:'MANUAL_REVIEW_REQUIRED'};m.interactionReview=null;d.clinicalInfo.activeMajorBleeding='Yes';assert.equal(bind(d).valid,true);});
test('switching without complete submitted review held',()=>{const d=record(),m=d.medicationDetails;d.clinicalInfo.treatmentStatus='Switching anticoagulant';Object.assign(m,{isSwitching:'Yes',currentAnticoagulant:'Warfarin',newAnticoagulant:'Apixaban',currentDose:'recorded',switchReason:'documented'});held(d,'complete clinician-submitted transition review');});
test('foreign regions unaffected by Indian contract',()=>{for(const region of ['USA','EU']){const d=record(),m=d.medicationDetails;d.regulatoryRegion=region;m.doseCandidateReview.candidate.region=region;m.interactionReview.regulatoryRegion=region;m.confirmedIndiaProfile=null;m.doseCandidateReview.flags=null;assert.equal(bind(d).valid,true);}});
// Cross-layer compatibility: actual engine output, not a hand-written positive review.
for(const drug of ['Apixaban','Rivaroxaban'])test(`generated ${drug} candidate passes backend documentation contract`,async()=>{
 const {evaluateNoacDoseCandidate}=await import('../../frontend/src/components/noacDoseCandidateEngine.js');
 const {analyzeNoacInteractions}=await import('../../frontend/src/components/medicationInteractionChecker.js');
 const {calculateCockcroftGault}=await import('../../frontend/src/components/cockcroftGault.mjs');
 const d=record(),m=d.medicationDetails;
 d.age=70;d.sex='male';d.weight=75;
 Object.assign(d.clinicalInfo,{mechanicalValve:'No',rheumaticMitralStenosis:'No',pregnancy:'No'});
 Object.assign(d.laboratoryVitals,{crcl:calculateCockcroftGault({ageYears:d.age,weightKg:d.weight,sex:d.sex,creatinineMgDl:1.1}),serumCreatinine:1.1,serumCreatinineRaw:'1.1',serumCreatinineUnit:'mg/dL',renalReplacementStatus:'NONE',renalFunctionStability:'STABLE',liverDisease:'No',cirrhosis:'No',alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2});
 const profile=drug==='Apixaban'?'PFIZER_INDIA_PI':'RIVAXA';
 const indiaProduct={profile,currentLabelAndAuthorizationConfirmed:true};
 Object.assign(m,{noacUnderAssessment:drug,currentAnticoagulant:'None',confirmedIndiaProfile:profile,apixabanProfile:drug==='Apixaban'?profile:undefined,severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No'});
 const result=evaluateNoacDoseCandidate({region:'INDIA',drug,currentAnticoagulant:'None',patient:{age:d.age,sex:d.sex,weight:d.weight,height:d.height},clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',apixabanProfile:m.apixabanProfile,additionalSafety:{severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No',indiaProduct}});
 assert.ok(result.candidate,JSON.stringify(result));
 const {ruleReview:unused,...review}=result;
 m.doseCandidateReview=review;
 m.interactionReview=analyzeNoacInteractions({anticoagulant:drug,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',crcl:d.laboratoryVitals.crcl,indication:'NVAF',regulatoryRegion:'INDIA',indiaProduct});
 assert.deepEqual(bind(d),{valid:true,errors:[]});
});

// A forged COMPLETE marker cannot bypass the partial fondaparinux transition guard.
test('India fondaparinux transition cannot save a numerical candidate with a forged complete marker',()=>{
 for(const drug of ['Apixaban','Rivaroxaban']){
  const d=record(),m=d.medicationDetails;d.clinicalInfo.indication='DVT';d.clinicalInfo.treatmentStatus='Switching anticoagulant';
  Object.assign(m,{isSwitching:'Yes',currentAnticoagulant:'Fondaparinux',newAnticoagulant:drug,noacUnderAssessment:drug,confirmedIndiaProfile:drug==='Apixaban'?'PFIZER_INDIA_PI':'RIVAXA',currentDose:'recorded',switchReason:'documented'});
  Object.assign(m.doseCandidateReview.candidate,{drug,indication:'DVT'});Object.assign(m.interactionReview,{checkedAnticoagulant:drug,indication:'DVT'});
  m.switchingReview={status:'REVIEW_REQUIRED',severity:'REVIEW',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,assessmentCompleteness:'COMPLETE_SUBMITTED_PLAN_REVIEW',ruleCode:drug==='Apixaban'?'IN_FONDA_TO_ELIQUIS_MET':'IN_FONDA_TO_RIVAXA_MET'};
  m.auxiliaryReviewContext={drug,region:'INDIA',indication:'DVT'};
  held(d,'fondaparinux transition is a timing comparison only');
 }
});
test('Indian AFOGATRAN partial transition cannot persist a forged complete dose review',()=>{const d=record(),m=d.medicationDetails;d.clinicalInfo.treatmentStatus='Switching anticoagulant';Object.assign(m,{isSwitching:'Yes',currentAnticoagulant:'Warfarin',newAnticoagulant:'Dabigatran',noacUnderAssessment:'Dabigatran',currentDose:'recorded',switchReason:'documented'});m.doseCandidateReview.candidate.drug='Dabigatran';m.interactionReview.checkedAnticoagulant='Dabigatran';m.switchingReview={status:'REVIEW_REQUIRED',severity:'REVIEW',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,assessmentCompleteness:'COMPLETE_SUBMITTED_PLAN_REVIEW',ruleCode:'IN_AFOGATRAN_FROM_VKA_MET'};held(d,'AFOGATRAN transition is a partial comparison only');});

test('Indian outgoing edoxaban cannot persist a forged complete numerical candidate',()=>{const d=record(),m=d.medicationDetails;d.clinicalInfo.treatmentStatus='Switching anticoagulant';Object.assign(m,{isSwitching:'Yes',currentAnticoagulant:'Edoxaban',newAnticoagulant:'Apixaban',currentDose:'recorded',switchReason:'documented'});m.switchingReview={status:'REVIEW_REQUIRED',severity:'REVIEW',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,assessmentCompleteness:'COMPLETE_SUBMITTED_PLAN_REVIEW',ruleCode:'FORGED'};held(d,'edoxaban transition remains a partial comparison only');});

test('Indian expert oral comparisons cannot persist forged complete target dose',()=>{for(const from of ['Rivaroxaban','Dabigatran']){const d=record(),m=d.medicationDetails;d.clinicalInfo.treatmentStatus='Switching anticoagulant';Object.assign(m,{isSwitching:'Yes',currentAnticoagulant:from,newAnticoagulant:'Apixaban',currentDose:'recorded',switchReason:'documented'});m.switchingReview={status:'REVIEW_REQUIRED',severity:'REVIEW',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,assessmentCompleteness:'COMPLETE_SUBMITTED_PLAN_REVIEW',ruleCode:'FORGED'};held(d,'expert-guidance oral transition is a partial comparison only');}});

test('Indian expert IV UFH comparison cannot persist a forged complete target dose',()=>{const d=record(),m=d.medicationDetails;d.clinicalInfo.treatmentStatus='Switching anticoagulant';Object.assign(m,{isSwitching:'Yes',currentAnticoagulant:'UFH',newAnticoagulant:'Apixaban',currentDose:'1000 units/hour',currentFrequency:'Continuous infusion',switchReason:'documented'});m.switchingReview={status:'REVIEW_REQUIRED',severity:'REVIEW',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,assessmentCompleteness:'COMPLETE_SUBMITTED_PLAN_REVIEW',ruleCode:'FORGED'};held(d,'expert-guidance IV UFH transition is a partial comparison only');});

function withTransition(from,to,rule,indication='NVAF') {
 const d=record(),m=d.medicationDetails;d.clinicalInfo.indication=indication;d.clinicalInfo.treatmentStatus='Switching anticoagulant';
 Object.assign(m,{isSwitching:'Yes',currentAnticoagulant:from,newAnticoagulant:to,noacUnderAssessment:to,confirmedIndiaProfile:to==='Apixaban'?'PFIZER_INDIA_PI':'RIVAXA',currentDose:'recorded',switchReason:'documented'});
 Object.assign(m.doseCandidateReview.candidate,{drug:to,indication});Object.assign(m.interactionReview,{checkedAnticoagulant:to,indication});
 m.switchingReview={status:'REVIEW_REQUIRED',severity:'REVIEW',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,assessmentCompleteness:'COMPLETE_SUBMITTED_PLAN_REVIEW',ruleCode:rule,followUpChronologyVerified:true,inrChronologyVerified:true};m.auxiliaryReviewContext={drug:to,region:'INDIA',indication};return d;
}
test('Indian complete review structural allowlist retains supported directions and rejects invented rule codes',()=>{
 for(const [from,to,rule,indication] of [['Warfarin','Apixaban','INDIA_ELIQUIS_VKA_INR_MET','NVAF'],['Warfarin','Rivaroxaban','IN_VKA_TO_RIVAXA_VTE_INR_MET','DVT'],['Low-molecular-weight heparin (LMWH)','Apixaban','IN_TO_ELIQUIS_LMWH_MET','NVAF'],['LMWH','Rivaroxaban','IN_LMWH_TO_RIVAXA_MET','PE'],['Unfractionated heparin (UFH)','Rivaroxaban','IN_UFH_TO_RIVAXA_MET','NVAF']]){
  const d=withTransition(from,to,rule,indication);assert.deepEqual(bind(d),{valid:true,errors:[]});d.medicationDetails.switchingReview.ruleCode='FORGED_MET';held(d,'supported complete-review direction');
 }
});
test('Indian structural allowlist rejects unsupported pair, UI long-form UFH, mismatched target and unsupported VKA NVAF',()=>{
 for(const from of ['UFH','Unfractionated heparin (UFH)','Other','Apixaban','None']){const d=withTransition(from,'Apixaban','INDIA_ELIQUIS_VKA_INR_MET');held(d,'supported complete-review direction');}
 const d=withTransition('Warfarin','Apixaban','INDIA_ELIQUIS_VKA_INR_MET');d.medicationDetails.newAnticoagulant='Rivaroxaban';held(d,'supported complete-review direction');
 held(withTransition('Warfarin','Rivaroxaban','IN_VKA_TO_RIVAXA_VTE_INR_MET'),'supported complete-review direction');
});
test('Indian structural allowlist requires follow-up and VKA INR chronology',()=>{for(const key of ['followUpChronologyVerified','inrChronologyVerified']){const d=withTransition('Warfarin','Apixaban','INDIA_ELIQUIS_VKA_INR_MET');d.medicationDetails.switchingReview[key]=false;held(d,'supported complete-review direction');}});


test('Indian apixaban persisted candidate requires explicit negative major-bleeding lesion even with matching binding',()=>{
 for(const value of ['Yes','Unknown',null,['No'],undefined]){const d=record();if(value===undefined)delete d.clinicalInfo.majorBleedingLesion;else d.clinicalInfo.majorBleedingLesion=value;held(d,'explicit No for the significant major-bleeding lesion');}
 assert.equal(bind(record()).valid,true);
});
test('Indian apixaban positive or unknown finding remains documentable without a dose',()=>{
 for(const value of ['Yes','Unknown']){const d=record();d.clinicalInfo.majorBleedingLesion=value;d.medicationDetails.doseCandidateReview={candidate:null,status:'MANUAL_REVIEW_REQUIRED'};d.medicationDetails.interactionReview=null;assert.equal(bind(d).valid,true);}
});
