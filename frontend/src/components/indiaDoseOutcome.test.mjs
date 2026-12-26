import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indiaDoseOutcome } from './indiaDoseOutcome.mjs';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';
import { calculateCockcroftGault } from './cockcroftGault.mjs';
import { evaluateIndiaIngredientReference } from './indiaIngredientReference.mjs';
const input={region:'INDIA',drug:'Apixaban',isSwitching:'No',currentAnticoagulant:'None',patient:{age:70,sex:'male',weight:75},clinicalInfo:{indication:'NVAF',treatmentStatus:'Newly diagnosed',activeMajorBleeding:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',pregnancy:'No'},laboratoryVitals:{crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:1.1}),serumCreatinine:1.1,serumCreatinineRaw:'1.1',serumCreatinineUnit:'mg/dL',renalReplacementStatus:'NONE',renalFunctionStability:'STABLE',activeBleeding:'No',liverDisease:'No',cirrhosis:'No',alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2},medicationReconciliationStatus:'EMPTY_CONFIRMED',medications:[],additionalSafety:{severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No'}};
function fixture(drug='Apixaban',changes={}){
 const profile=drug==='Apixaban'?'PFIZER_INDIA_PI':'RIVAXA';
 const indiaProduct={profile,currentLabelAndAuthorizationConfirmed:true};
 const x={...input,drug,apixabanProfile:drug==='Apixaban'?profile:undefined,additionalSafety:{...input.additionalSafety,indiaProduct},...changes};
 return {region:'INDIA',indication:x.clinicalInfo.indication,drug,profile,doseReview:evaluateNoacDoseCandidate(x),ddi:analyzeNoacInteractions({anticoagulant:drug,medications:x.medications,medicationReconciliationStatus:x.medicationReconciliationStatus,crcl:x.laboratoryVitals?.crcl,indication:x.clinicalInfo.indication,regulatoryRegion:'INDIA',indiaProduct}),isSwitching:'No'};
}
const held = result => {assert.equal(result.candidate,null,JSON.stringify(result));assert.equal(result.dose,null);assert.equal(result.frequency,null);assert.equal(result.actionable,false);assert.equal(result.automatedPrescribing,false);assert.ok(result.issues.length);};
for (const drug of ['Apixaban','Rivaroxaban']) test(`actual ${drug} candidate displayed unchanged`,()=>{const f=fixture(drug);assert.ok(f.doseReview.candidate,JSON.stringify(f.doseReview));const r=indiaDoseOutcome(f);assert.equal(r.dose,f.doseReview.candidate.dose,JSON.stringify(r));assert.equal(r.frequency,f.doseReview.candidate.frequency);assert.equal(r.status,'CANDIDATE_FOR_CLINICIAN_REVIEW');assert.equal(r.actionable,false);});
test('no invented candidate when patient record absent',()=>held(indiaDoseOutcome({region:'India'})));
test('actual missing age / renal / bleeding checks suppress candidate',()=>{for(const change of [{patient:{...input.patient,age:null}},{laboratoryVitals:{...input.laboratoryVitals,crcl:null}},{clinicalInfo:{...input.clinicalInfo,activeMajorBleeding:'Unknown'},laboratoryVitals:{...input.laboratoryVitals,activeBleeding:'Unknown'}}])held(indiaDoseOutcome(fixture('Apixaban',change)));});
test('actual bleeding or interacting medication suppresses candidate',()=>{held(indiaDoseOutcome(fixture('Apixaban',{clinicalInfo:{...input.clinicalInfo,activeMajorBleeding:'Yes'}})));held(indiaDoseOutcome(fixture('Apixaban',{medications:['ketoconazole'],medicationReconciliationStatus:'COMPLETE'})));});
test('explicitly incomplete or wrong-context DDI suppresses otherwise displayable candidate',()=>{const f=fixture();for(const ddi of [null,{...f.ddi,screeningCompleted:false},{...f.ddi,checkedAnticoagulant:'Rivaroxaban'},{...f.ddi,alerts:[{severity:'INFO',clinicalSeverity:'HIGH'}]},{...f.ddi,alerts:[{}]}])held(indiaDoseOutcome({...f,ddi}));});
test('missing or conflicting product and indication holds',()=>{const f=fixture();for(const extra of [{profile:null},{profile:'RIVAXA'},{drug:'Dabigatran'},{drug:'Edoxaban'},{indication:'LVT'},{indication:'ORTHO_VTEP'}])held(indiaDoseOutcome({...f,...extra}));});
test('unknown or incomplete switching cannot show target dose',()=>{const f=fixture();for(const extra of [{isSwitching:undefined},{isSwitching:'Yes'},{isSwitching:'Yes',target:'Apixaban',switching:{status:'REVIEW_REQUIRED',severity:'REVIEW',assessmentCompleteness:'PARTIAL_OR_HELD'}}])held(indiaDoseOutcome({...f,...extra}));});
test('complete submitted switching envelope only reuses existing eligible dose and frequency',()=>{const f=fixture();const switching={status:'REVIEW_REQUIRED',severity:'REVIEW',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,assessmentCompleteness:'COMPLETE_SUBMITTED_PLAN_REVIEW'};const x={...f,isSwitching:'Yes',target:'Apixaban',switching};const r=indiaDoseOutcome(x);assert.equal(r.dose,f.doseReview.candidate.dose);assert.equal(r.frequency,f.doseReview.candidate.frequency);assert.equal(r.switchStatus,'SUBMITTED_PLAN_REVIEWED');held(indiaDoseOutcome({...x,target:'Rivaroxaban'}));held(indiaDoseOutcome({...x,switchContextIssue:'Outdated switching context'}));});
test('stale dose or DDI input binding holds',()=>{const f=fixture();for(const issue of [{contextIssue:'Patient inputs changed'},{ddiContextIssue:'Medicine inputs changed'}])held(indiaDoseOutcome({...f,...issue}));});
test('unknown flags and malformed dose contract cannot display a dose',()=>{const f=fixture();for(const extra of [{flags:[{severity:'REVIEW',message:'Resolve this safety finding'}]},{flags:null},{actionable:true},{candidate:{...f.doseReview.candidate,frequency:null}}])held(indiaDoseOutcome({...f,doseReview:{...f.doseReview,...extra}}));});
test('foreign regions retain existing display flow',()=>{for(const region of ['USA','EU',undefined])assert.equal(indiaDoseOutcome({...fixture(),region}),null);});
test('generic held reference gives existing safety reasons without creating candidate',()=>{const p={mode:'other',brand:'Synthetic unlisted',ingredient:'Apixaban',form:'tablet',strength:'5',identityConfirmed:true};const r=evaluateIndiaIngredientReference({...input,clinicalInfo:{...input.clinicalInfo,activeMajorBleeding:'Yes'}},p,true);assert.equal(r.reference,null);assert.equal(r.candidate,null);assert.ok(r.reviewIssues.some(x=>/bleeding/i.test(x)));});
test('live and saved UI consume outcome; live helper is not saved as a prescription',()=>{const step4=readFileSync(new URL('./MedicationDetails.jsx',import.meta.url),'utf8');const step5=readFileSync(new URL('./AssessmentReviewResult.jsx',import.meta.url),'utf8');assert.match(step4,/<IndiaDoseOutcomePanel assessment=/);assert.match(step5,/if \(indian\) unboundCandidate = indiaOutcome\?\.candidate/);assert.match(step5,/reviewInputBindingIssue\(medication\?\.interactionReview\?\.reviewInputBinding,inputContext\)/);assert.doesNotMatch(step4,/doseCandidateReview:\s*indiaDoseOutcome/);});

test('synthetic live-case replay: confirmed empty list plus unverified product is an evidence hold, not a missing medication list',()=>{
 const patient={...input.patient,age:66,weight:74};
 const laboratoryVitals={...input.laboratoryVitals,crcl:calculateCockcroftGault({ageYears:66,weightKg:74,sex:'male',creatinineMgDl:1}),serumCreatinine:1,serumCreatinineRaw:'1.0'};
 for(const [drug,profile] of [['Apixaban','PFIZER_INDIA_PI'],['Rivaroxaban','RIVAXA']]){
  for(const confirmed of [false,true]){
   // Test fixture only: no real pack, clinical record, or attestation is created.
   const indiaProduct={profile,currentLabelAndAuthorizationConfirmed:confirmed};
   const x={...input,drug,patient,laboratoryVitals,apixabanProfile:drug==='Apixaban'?profile:undefined,additionalSafety:{...input.additionalSafety,indiaProduct}};
   const ddi=analyzeNoacInteractions({anticoagulant:drug,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',crcl:laboratoryVitals.crcl,indication:'NVAF',regulatoryRegion:'INDIA',indiaProduct});
   const doseReview=evaluateNoacDoseCandidate(x);
   const outcome=indiaDoseOutcome({region:'INDIA',indication:'NVAF',drug,profile,doseReview,ddi,isSwitching:'No'});
   if(confirmed){
    assert.equal(outcome.status,'CANDIDATE_FOR_CLINICIAN_REVIEW',JSON.stringify(outcome));
    assert.ok(outcome.dose);assert.ok(outcome.frequency);assert.equal(outcome.actionable,false);
   }else{
    held(outcome);assert.deepEqual(ddi.coverageIssues,['INDIA_LABEL_CONFIRMATION_REQUIRED']);
    assert.ok(outcome.issues.some(s=>s.includes('Medication reconciliation alone cannot resolve')));
    assert.ok(!outcome.issues.some(s=>s.startsWith('Complete or repeat medication reconciliation')));
    for(const unsafeDDI of [{...ddi,coverageIssues:['INDIA_LABEL_CONFIRMATION_REQUIRED','MEDICATION_RECONCILIATION_NOT_CONFIRMED']},{...ddi,alerts:[...ddi.alerts,{code:'OTHER',severity:'HIGH'}]}]){
     const review=indiaDoseOutcome({region:'INDIA',indication:'NVAF',drug,profile,doseReview,ddi:unsafeDDI,isSwitching:'No'});
     held(review);
     assert.ok(review.issues.some(s=>s.startsWith('Complete or repeat medication reconciliation')));
    }
   }
  }
 }
});

test('unfinished medicine entry cannot be mistaken for product-evidence-only hold',()=>{
 const f=fixture();
 const ddi=analyzeNoacInteractions({anticoagulant:'Apixaban',medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',crcl:76.06,indication:'NVAF',regulatoryRegion:'INDIA',indiaProduct:{profile:'PFIZER_INDIA_PI',currentLabelAndAuthorizationConfirmed:false}});
 const result=indiaDoseOutcome({...f,ddi,ddiContextIssue:'Unfinished medicine entry'});
 held(result);
 assert.ok(result.issues.includes('Unfinished medicine entry'));
 assert.ok(result.issues.some(s=>s.startsWith('Complete or repeat medication reconciliation')));
});


test('completed switch is downgraded when DDI context or coverage is invalid',()=>{
 const f=fixture();
 const x={...f,isSwitching:'Yes',target:'Apixaban',switching:{status:'REVIEW_REQUIRED',severity:'REVIEW',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,assessmentCompleteness:'COMPLETE_SUBMITTED_PLAN_REVIEW'}};
 assert.equal(indiaDoseOutcome(x).switchStatus,'SUBMITTED_PLAN_REVIEWED');
 for(const changes of [{ddiContextIssue:'Unfinished medicine entry'},{ddi:{...f.ddi,checkedAnticoagulant:'Edoxaban'}},{ddi:{...f.ddi,coverageIncomplete:true}},{ddi:{...f.ddi,coverageIssues:['UNRESOLVED_MEDICINE']}},{ddi:{...f.ddi,alerts:[{severity:'WARNING'}]}}]){
  const result=indiaDoseOutcome({...x,...changes});held(result);assert.equal(result.switchStatus,'REVIEW_REQUIRED');
 }
});

test('saved replay failure independently marks DDI and switch review as stale, never a dose',()=>{
 const f=fixture(), all={dose:true,ddi:true,switching:true};
 const x={...f,isSwitching:'Yes',target:'Apixaban',switching:{status:'REVIEW_REQUIRED',severity:'REVIEW',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,assessmentCompleteness:'COMPLETE_SUBMITTED_PLAN_REVIEW'}};
 assert.equal(indiaDoseOutcome({...x,replayChecks:all}).switchStatus,'SUBMITTED_PLAN_REVIEWED');
 for(const bad of [{...all,ddi:false},{...all,ddi:'true'},{...all,switching:false},null,{}]){
  const r=indiaDoseOutcome({...x,replayChecks:bad});held(r);
  assert.equal(r.switchStatus,'REVIEW_REQUIRED');
  if(bad?.ddi!==true){assert.equal(r.ddiStatus,'INCOMPLETE');assert.ok(r.issueActions.some(a=>a.target==='medication'&&a.message.includes('replay verification')));}
 }
 const noSwitch=indiaDoseOutcome({...f,replayChecks:{...all,switching:false}});held(noSwitch);assert.equal(noSwitch.switchStatus,'REVIEW_REQUIRED');
 assert.equal(indiaDoseOutcome({...f,replayChecks:all}).status,'CANDIDATE_FOR_CLINICIAN_REVIEW');
 held(indiaDoseOutcome({...f,replayChecks:{...all,dose:false}}));
});
test('Step 5 binds the saved dose, DDI and switch presentation to integrated replay checks',()=>{
 const source=readFileSync(new URL('./AssessmentReviewResult.jsx',import.meta.url),'utf8');
 assert.match(source,/replayChecks: integratedReview\?\.replayChecks \?\? null/);
});
