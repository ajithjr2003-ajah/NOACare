'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {currentIndiaReviewIssues}=require('../validation/indiaCurrentReview104.cjs');
const {makeReviewInputBinding}=require('../validation/reviewInputBinding.cjs');
const {validateIndiaCandidateRecomputation}=require('../validation/indiaCandidateRecompute.cjs');
const {indiaDocumentaryProduct}=require('../validation/indiaProductSelection.cjs');
async function record(drug='Edoxaban',mode='supexa',profile=null){
 const {evaluateNoacDoseCandidate}=await import('../../frontend/src/components/noacDoseCandidateEngine.js');
 const {analyzeNoacInteractions}=await import('../../frontend/src/components/medicationInteractionChecker.js');
 const {calculateCockcroftGault}=await import('../../frontend/src/components/cockcroftGault.mjs');
 const patient={age:70,sex:'male',height:170,weight:75};
 const clinicalInfo={indication:'NVAF',treatmentStatus:'Newly diagnosed',currentAnticoagulant:'None',activeMajorBleeding:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',pregnancy:'No',antiphospholipidSyndrome:'No'};
 const laboratoryVitals={serumCreatinine:1.1,serumCreatinineRaw:'1.1',serumCreatinineUnit:'mg/dL',crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:1.1}),activeBleeding:'No',renalReplacementStatus:'NONE',renalFunctionStability:'STABLE',liverDisease:'No',cirrhosis:'No',alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2};
 const safety={severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No'};
 const indiaProduct=profile?{profile,currentLabelAndAuthorizationConfirmed:true}:null;
 const medicationDetails={...safety,indiaPackMode:mode,indiaIntegrationVersion:'INDIA-108',noacUnderAssessment:drug,currentAnticoagulant:'None',confirmedIndiaProfile:profile,apixabanProfile:drug==='Apixaban'&&profile?profile:'',isSwitching:'No',medicationReconciliationStatus:'EMPTY_CONFIRMED',medications:[],medicationReviewCompleted:true};
 const {ruleReview:ignored,...review}=evaluateNoacDoseCandidate({drug,currentAnticoagulant:'None',patient,clinicalInfo,laboratoryVitals,medications:[],region:'India',apixabanProfile:medicationDetails.apixabanProfile,medicationReconciliationStatus:'EMPTY_CONFIRMED',additionalSafety:{...safety,indiaProduct}});
 const binding=makeReviewInputBinding({patient,clinicalInfo,laboratoryVitals,medicationDetails});
 medicationDetails.doseCandidateReview={...review,assessmentProjectionVersion:'INDIA-108',reviewInputBinding:binding};
 medicationDetails.interactionReview={...analyzeNoacInteractions({anticoagulant:drug,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',crcl:laboratoryVitals.crcl,indication:'NVAF',regulatoryRegion:'India',indiaProduct:indiaProduct??indiaDocumentaryProduct(mode,drug),anticoagulantDose:'',anticoagulantFrequency:''}),reviewInputBinding:binding};
 return JSON.parse(JSON.stringify({...patient,clinicalInfo,laboratoryVitals,medicationDetails,regulatoryRegion:'India'}));
}
for(const [drug,mode,profile] of [['Apixaban','exact','PFIZER_INDIA_PI'],['Rivaroxaban','exact','RIVAXA'],['Dabigatran','dablexa',null],['Edoxaban','supexa',null]])test(`${drug} current bound review recomputes, but version stripping cannot complete`,async()=>{
 const d=await record(drug,mode,profile);assert.deepEqual(currentIndiaReviewIssues(d),[]);assert.deepEqual(await validateIndiaCandidateRecomputation(d),{valid:true,errors:[]});
 for(const mutate of [m=>delete m.doseCandidateReview.assessmentProjectionVersion,m=>m.doseCandidateReview.assessmentProjectionVersion='INDIA-103',m=>m.doseCandidateReview.assessmentProjectionVersion='INDIA-104',m=>delete m.indiaIntegrationVersion,m=>delete m.interactionReview.managementReview,m=>m.doseCandidateReview.assessmentProjectionVersion='FORGED',m=>delete m.doseCandidateReview,m=>delete m.interactionReview,m=>delete m.doseCandidateReview.reviewInputBinding,m=>delete m.interactionReview.reviewInputBinding]){const c=structuredClone(d);mutate(c.medicationDetails);assert.ok(currentIndiaReviewIssues(c).length);}
});
test('all current review envelopes including held ones reject changed inputs',async()=>{
 const d=await record();for(const mutate of [d=>d.weight=76,d=>d.clinicalInfo.indication='PE',d=>d.laboratoryVitals.serumCreatinine=2,d=>d.medicationDetails.medications=[{name:'aspirin'}],d=>d.medicationDetails.currentAnticoagulant='Warfarin']){const c=structuredClone(d);mutate(c);assert.ok(currentIndiaReviewIssues(c).length>=2);}
});
test('versioned dose review cannot omit switching result; non-India workflow unchanged',async()=>{
 const d=await record();d.medicationDetails.isSwitching='Yes';const m=d.medicationDetails;const binding=makeReviewInputBinding({patient:d,clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medicationDetails:m});m.doseCandidateReview.reviewInputBinding=binding;m.interactionReview.reviewInputBinding=binding;
 assert.match(currentIndiaReviewIssues(d).join(' '),/switching review/);for(const region of ['USA','EU',null])assert.deepEqual(currentIndiaReviewIssues({...d,regulatoryRegion:region}),[]);
});
test('legacy historical manual record is not reclassified as a current completed draft',async()=>{
 const d=await record();d.medicationDetails.doseCandidateReview={candidate:null,status:'MANUAL_REVIEW_REQUIRED'};delete d.medicationDetails.interactionReview;delete d.medicationDetails.indiaIntegrationVersion;
 assert.deepEqual(await validateIndiaCandidateRecomputation(d),{valid:true,errors:[]});assert.ok(currentIndiaReviewIssues(d).length);
});
test('real completion handler rolls back outdated review and commits only current reproducible review with risk snapshot (mock transaction)',async()=>{
 const Module=require('node:module'),handlers=new Map(),queries=[];
 const router={use(){},get(p,f){handlers.set('GET '+p,f)},post(p,f){handlers.set('POST '+p,f)},patch(p,f){handlers.set('PATCH '+p,f)},route(p){return{get(f){handlers.set('GET '+p,f);return this;},post(f){handlers.set('POST '+p,f);return this;}}}};
 let data=await record();const pool={connect:async()=>({query:async(sql,values)=>{queries.push([sql,values]);if(sql.startsWith('SELECT'))return{rowCount:1,rows:[{status:'draft',version:2,current_step:5,patient_data:data}]};if(sql.startsWith('UPDATE'))return{rowCount:1,rows:[{id:'9',version:3,status:'completed'}]};return{};},release(){}})};
 const old=Module._load;try{Module._load=function(name,parent,...args){if(parent?.filename.replaceAll('\\','/').endsWith('/routes/patients.js')){if(name==='express')return{Router:()=>router};if(name==='../config/db')return pool;if(name==='../middleware/authMiddleware')return()=>{};if(name==='../security/csrfProtection')return{createCookieCsrfProtection:()=>()=>{}};if(name==='../security/patientApiLimiter')return{createPatientApiLimiter:()=>()=>{}};if(name==='../security/clinicalAuthorization')return{loadConfiguredAuthorizationKey:()=>({})};}return old.call(this,name,parent,...args);};require('../routes/patients');}finally{Module._load=old;}
 const invoke=async()=>{queries.length=0;const res={statusCode:200,status(n){this.statusCode=n;return this;},json(v){this.body=v;return this;}};await handlers.get('PATCH /assessment/:assessmentId/complete')({params:{assessmentId:'9'},body:{expectedVersion:2},user:{id:'123'}},res);return res;};
 data.medicationDetails.doseCandidateReview.assessmentProjectionVersion='INDIA-103';let res=await invoke();assert.equal(res.statusCode,400,JSON.stringify(res.body));assert.equal(queries.at(-1)[0],'ROLLBACK');assert.ok(!queries.some(([sql])=>sql.startsWith('UPDATE')));
 data=await record();data.medicationDetails.doseCandidateReview.reason='forged';res=await invoke();assert.equal(res.statusCode,400);assert.equal(queries.at(-1)[0],'ROLLBACK');
 data=await record();res=await invoke();assert.equal(res.statusCode,200,JSON.stringify(res.body));assert.equal(queries.at(-1)[0],'COMMIT');assert.equal(res.body.indiaRiskSnapshot.version,'IN-RISK-112.1');assert.equal(res.body.indiaRiskSnapshot.actionable,false);
});

test('current binding covers baseline BP and heart rate; legacy shape is unchanged',async()=>{const d=await record();const front=await import('../../frontend/src/components/reviewInputBinding.mjs');const ctx={patient:d,clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medicationDetails:d.medicationDetails};assert.equal(front.makeReviewInputBinding(ctx),makeReviewInputBinding(ctx));for(const [key,value] of [['sbp',145],['heartRate',110]]){const x=structuredClone(d);x[key]=value;assert.ok(currentIndiaReviewIssues(x).length>=2);assert.equal((await validateIndiaCandidateRecomputation(x)).valid,false);}});
test('current record requires complete supplementary management envelope, not clinical clearance',async()=>{const d=await record();for(const change of [m=>delete m.interactionReview.managementReview,m=>m.interactionReview.managementReview=null,m=>m.interactionReview.managementReview.clinicalClearance=true,m=>m.interactionReview.managementReview.rows=[{}],m=>m.isSwitching='Unknown',m=>m.switch107Confirmed=false]){const x=structuredClone(d);change(x.medicationDetails);assert.equal((await validateIndiaCandidateRecomputation(x)).valid,false);}});

test('server refuses prior numerical candidate after a contradictory hepatic snapshot even with refreshed input binding',async()=>{
 for(const [drug,profile] of [['Apixaban','PFIZER_INDIA_PI'],['Rivaroxaban','RIVAXA']]){
  const d=await record(drug,'exact',profile),m=d.medicationDetails;
  assert.ok(m.doseCandidateReview.candidate,drug+' baseline candidate');
  Object.assign(d.laboratoryVitals,{liverDisease:'No',cirrhosis:'No',albumin:2.4,inr:2.6,ascites:'No',encephalopathy:'No',childPugh:{complete:true,total:5,category:'A'}});
  const {clinicalInfo,laboratoryVitals,medicationDetails,...patient}=d;
  delete patient.regulatoryRegion;
  const binding=makeReviewInputBinding({patient,clinicalInfo,laboratoryVitals,medicationDetails});
  m.doseCandidateReview.reviewInputBinding=binding;m.interactionReview.reviewInputBinding=binding;
  const r=await validateIndiaCandidateRecomputation(d);assert.equal(r.valid,false,JSON.stringify(r));
 }
});

test('server rejects earlier candidate after contradictory renal replacement status, even with refreshed record binding',async()=>{
 for(const [drug,profile] of [['Apixaban','PFIZER_INDIA_PI'],['Rivaroxaban','RIVAXA']]){
  const d=await record(drug,'exact',profile),m=d.medicationDetails;
  assert.ok(m.doseCandidateReview.candidate,drug+' baseline candidate');
  d.laboratoryVitals.onDialysis='Yes';
  const {clinicalInfo,laboratoryVitals,medicationDetails,...patient}=d;delete patient.regulatoryRegion;
  const binding=makeReviewInputBinding({patient,clinicalInfo,laboratoryVitals,medicationDetails});
  m.doseCandidateReview.reviewInputBinding=binding;m.interactionReview.reviewInputBinding=binding;
  const r=await validateIndiaCandidateRecomputation(d);assert.equal(r.valid,false,JSON.stringify(r));
 }
});
