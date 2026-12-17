import test from 'node:test';
import assert from 'node:assert/strict';
import {indiaAnticoagulantHistoryConflict,indiaHasBledReconciliationIssues} from './indiaCrossClinical104.mjs';
import {indiaRiskReview,buildIndiaRiskSnapshot} from './indiaRiskReview.mjs';
import {evaluateNoacDoseCandidate} from './noacDoseCandidateEngine.js';
import {calculateCockcroftGault} from './cockcroftGault.mjs';
const patient={age:70,sex:'male',height:170,weight:75,sbp:125};
const af={indication:'NVAF',mechanicalValve:'No',rheumaticMitralStenosis:'No',heartFailure:'Yes',hypertension:'No',diabetes:'No',strokeHistory:'No',vascularDisease:'No',indiaEscHeartFailure:'Yes',indiaEscHypertension:'No',indiaEscVascularDisease:'No',currentAnticoagulant:'None',hasbledRenal:'No',hasbledLiver:'No',hasbledStroke:'No',hasbledBleeding:'No',hasbledDrugs:'No',hasbledAlcohol:'No',activeMajorBleeding:'No',pregnancy:'No',treatmentStatus:'Newly diagnosed'};
const labs={serumCreatinine:1.1,serumCreatinineRaw:'1.1',serumCreatinineUnit:'mg/dL',crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:1.1}),renalReplacementStatus:'NONE',renalFunctionStability:'STABLE',activeBleeding:'No',liverDisease:'No',cirrhosis:'No',alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2};
const score=(c={},l={},m={})=>indiaRiskReview(patient,{...af,...c},{...labs,...l},m).find(r=>r.key==='hasbled').result;
const med=(name,route='Oral',extra={})=>({name,route,routeConfirmed:true,...extra});
const meds=(...medications)=>({medicationReconciliationStatus:'COMPLETE',medications});
test('exact anticoagulant aliases avoid false history conflict; different known agents hold',()=>{
 for(const [a,b] of [['Heparin','Unfractionated heparin (UFH)'],['LMWH','Low-molecular-weight heparin (LMWH)'],['Apixaban','Eliquis'],['Rivaroxaban','Xarelto'],['Warfarin','Coumadin'],['None','None']])assert.equal(indiaAnticoagulantHistoryConflict({currentAnticoagulant:a},b),false);
 const agents=['None','Apixaban','Rivaroxaban','Dabigatran','Edoxaban','Warfarin','UFH','LMWH','Fondaparinux','Acenocoumarol'];
 for(const a of agents)for(const b of agents)assert.equal(indiaAnticoagulantHistoryConflict({currentAnticoagulant:a},b),a!==b);
});
for(const [drug,profile] of [['Apixaban','PFIZER_INDIA_PI'],['Rivaroxaban','RIVAXA'],['Dabigatran',null],['Edoxaban',null]])test(`${drug}: contradictory current agent holds dose and original rule projection`,()=>{
 const input={region:'India',drug,currentAnticoagulant:'None',patient,clinicalInfo:{...af,currentAnticoagulant:'Warfarin'},laboratoryVitals:labs,apixabanProfile:drug==='Apixaban'?profile:undefined,medicationReconciliationStatus:'EMPTY_CONFIRMED',medications:[],additionalSafety:{severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No',indiaProduct:profile?{profile,currentLabelAndAuthorizationConfirmed:true}:null}};
 const result=evaluateNoacDoseCandidate(input);assert.equal(result.candidate,null);assert.ok(result.flags.some(f=>f.code==='INDIA_CURRENT_AGENT_CONFLICT'));assert.equal(result.ruleReview.dose,null);assert.equal(result.ruleReview.frequency,null);assert.equal(result.actionable,false);
 if(profile){const clean=evaluateNoacDoseCandidate({...input,clinicalInfo:af});assert.ok(clean.candidate);}
});
test('HAS-BLED renal contradiction at exact original 200 µmol/L boundary without rounding',()=>{
 assert.equal(score({}, {serumCreatinine:200/88.4-0.0001}).score,1);
 assert.equal(score({}, {serumCreatinine:200/88.4}).score,null);
 assert.equal(score({}, {serumCreatinine:2.3}).score,null);
 assert.equal(score({hasbledRenal:'Yes'}, {serumCreatinine:2.3}).score,2);
});
for(const renalReplacementStatus of ['INTERMITTENT_HEMODIALYSIS','PERITONEAL_DIALYSIS','CONTINUOUS_RENAL_REPLACEMENT'])test(`HAS-BLED negative renal response conflicts with ${renalReplacementStatus}`,()=>assert.equal(score({}, {renalReplacementStatus}).score,null));
test('HAS-BLED chronic hepatic disease or combined abnormality conflicts with negative answer',()=>{
 for(const patch of [{liverDisease:'Yes'},{cirrhosis:'Yes'},{bilirubin:2.41,alt:121},{bilirubin:2.41,ast:121},{bilirubin:2.41,alp:301,alpUpperLimitNormal:100}])assert.equal(score({},patch).score,null);
 assert.equal(score({}, {bilirubin:2.4,alt:121}).score,1);assert.equal(score({}, {bilirubin:2.41,alt:120}).score,1);
 assert.equal(score({hasbledLiver:'Yes'}, {cirrhosis:'Yes'}).score,2);
});
test('HAS-BLED active major bleeding, history or anemia must reconcile with negative response',()=>{
 for(const k of ['activeMajorBleeding','bleedingHistory','anemia'])assert.equal(score({[k]:'Yes'}).score,null);
 // Update 112: active bleeding is outside this risk-review scope even when the bleeding factor is positive.
 assert.equal(score({activeMajorBleeding:'Yes',hasbledBleeding:'Yes'}).score,null);
 for(const k of ['bleedingHistory','anemia'])assert.equal(score({[k]:'Yes',hasbledBleeding:'Yes'}).score,2);
});
test('verified systemic antiplatelet and NSAID medicines conflict with negative HAS-BLED drug response',()=>{
 for(const n of ['aspirin','acetylsalicylic acid','clopidogrel','prasugrel','ticagrelor','ibuprofen','naproxen','diclofenac','ketorolac'])assert.equal(score({}, {},meds(med(n))).score,null,n);
 assert.equal(score({hasbledDrugs:'Yes'}, {},meds(med('aspirin'),med('ibuprofen'))).score,2);
});
test('resolved multi-ingredient product identifies relevant class; uncertain or conflicting identity is not promoted',()=>{
 assert.equal(score({}, {},meds(med('combination','Oral',{source:'RxNorm',ingredientResolutionStatus:'resolved',ingredients:[{name:'aspirin'},{name:'atorvastatin'}]}))).score,null);
 for(const m of [med('aspirin','Topical'),med('aspirin','Oral',{routeConfirmed:false}),med('aspirin','Oral',{source:'RxNorm',ingredientResolutionStatus:'unresolved'}),med('aspirin-like'),med('aspirin','Oral',{genericName:'paracetamol'}),med('aspirin','Oral',{ingredientResolutionStatus:'resolved',ingredients:[{name:'aspirin'}],genericName:'paracetamol'})])assert.equal(indiaHasBledReconciliationIssues(af,labs,meds(m)).length,0);
});
test('isolated SSRI or anticoagulant is not silently counted as HAS-BLED antiplatelet/NSAID',()=>{for(const n of ['sertraline','warfarin','apixaban'])assert.equal(score({}, {},meds(med(n))).score,1);});
test('conflict holds bleeding score only; separate stroke scores remain unchanged and no prescribing is authorized',()=>{
 const result=buildIndiaRiskSnapshot({...patient,regulatoryRegion:'India',clinicalInfo:af,laboratoryVitals:{...labs,serumCreatinine:2.3},medicationDetails:meds(med('aspirin'))});
 assert.equal(result.version,'IN-RISK-112.1');assert.equal(result.actionable,false);assert.deepEqual(result.rows.map(x=>x.result.score),[2,null,2]);assert.match(result.rows[1].result.reason,/renal.*drug/s);assert.equal(buildIndiaRiskSnapshot({regulatoryRegion:'EU'}),null);
});
