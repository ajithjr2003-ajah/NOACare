import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateIndiaIngredientReference as evaluate, validIndiaPack } from './indiaIngredientReference.mjs';
import { calculateCockcroftGault as cg } from './cockcroftGault.mjs';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';
import { indiaMaintenanceContext, compareIndiaMaintenanceReference } from './indiaMaintenanceReference.mjs';
const build=(drug='Dabigatran',age=70,weight=75,scr=1.1)=>({region:'INDIA',drug,isSwitching:'No',currentAnticoagulant:drug,currentDose:drug==='Dabigatran'?'150 mg':'60 mg',currentFrequency:drug==='Dabigatran'?'Twice daily':'Once daily',patient:{age,weight,sex:'male',sbp:120},clinicalInfo:{indication:'NVAF',currentAnticoagulant:drug,treatmentStatus:'Already on NOAC',cardioversionRequested:'No',activeMajorBleeding:'No',bleedingHistory:'No',anemia:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',pregnancy:'No',antiphospholipidSyndrome:'No',hypertension:'Yes',hasbledHypertension:'No',hasbledRenal:'No',hasbledLiver:'No',hasbledStroke:'No',hasbledBleeding:'No',hasbledDrugs:'No',hasbledAlcohol:'No'},laboratoryVitals:{crcl:cg({ageYears:age,weightKg:weight,sex:'male',creatinineMgDl:String(scr)}),serumCreatinine:scr,serumCreatinineRaw:String(scr),serumCreatinineUnit:'mg/dL',renalReplacementStatus:'NONE',renalFunctionStability:'STABLE',activeBleeding:'No',liverDisease:'No',cirrhosis:'No',alt:20,ast:20,bilirubin:.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2},medicationReconciliationStatus:'EMPTY_CONFIRMED',medications:[],additionalSafety:{severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No'}});
const pack=(i, strength=String(i.currentDose).replace(/ mg$/,''))=>({mode:i.drug==='Dabigatran'?'afogatran':'supexa',brand:i.drug==='Dabigatran'?'AFOGATRAN':'Supexa OD',ingredient:i.drug,form:i.drug==='Dabigatran'?'capsule':'tablet',strength,identityConfirmed:true});
const run=(i,p=pack(i),att=true)=>evaluate(i,p,true,i.drug==='Dabigatran',i.drug==='Edoxaban',{maintenanceConfirmed:att});
const hold=r=>{assert.equal(r.reference,null,JSON.stringify(r));assert.equal(r.maintenanceComparison,undefined);assert.equal(r.candidate,null);assert.equal(r.actionable,false);};
const change=(i,section,key,value)=>({...i,[section]:{...i[section],[key]:value}});
for(const [drug,age,weight,scr,actual,expected] of [
 ['Dabigatran',70,75,1.1,150,150],['Dabigatran',70,75,1.1,110,150],['Dabigatran',80,95,1.1,110,110],['Dabigatran',80,95,1.1,150,110],['Edoxaban',70,75,1.1,60,60],['Edoxaban',70,75,1.1,30,60],['Edoxaban',70,60,1.1,30,30],['Edoxaban',70,60,1.1,60,30],['Edoxaban',70,75,1.8,30,30],['Edoxaban',70,75,1.8,60,30],['Edoxaban',68,60,1.5,30,30]])test(`${drug} age ${age} weight ${weight} creatinine ${scr} current ${actual} ref ${expected}`,()=>{const i={...build(drug,age,weight,scr),currentDose:`${actual} mg`};const r=run(i);assert.equal(r.reference?.dose,`${expected} mg`,JSON.stringify(r));assert.equal(r.maintenanceComparison?.status,actual===expected?'REFERENCE_FIELDS_MATCH_REVIEW_REQUIRED':'REFERENCE_DISCREPANCY_REVIEW_REQUIRED');assert.equal(r.maintenanceComparison.submittedDoseMg,actual);assert.equal(r.maintenanceComparison.referenceDoseMg,expected);assert.equal(r.maintenanceComparison.actionable,false);assert.equal(r.actualProductAuthorized,false);assert.equal(r.candidate,null);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);assert.ok(r.maintenanceComparison.monitoringReview.length>=1);});
for(const drug of ['Dabigatran','Edoxaban']){
 const i=build(drug);
 for(const [field,value] of [['isSwitching','Yes'],['isSwitching','Unknown'],['currentAnticoagulant','Warfarin'],['currentAnticoagulant','None'],['currentDose',''],['currentDose','1.5 mg'],['currentDose',['150 mg']],['currentDose','150 mg daily'],['currentFrequency','Other'],['currentFrequency',''],['medicationReconciliationStatus','INCOMPLETE'],['medications',['aspirin']],['region','EU']])test(`${drug} rejects ${field} ${JSON.stringify(value)}`,()=>hold(run({...i,[field]:value},pack(i))));
 for(const [section,key,values] of [['clinicalInfo','currentAnticoagulant',['','Warfarin','None']],['clinicalInfo','treatmentStatus',['Unknown','Newly diagnosed']],['clinicalInfo','indication',['DVT','PE','LVT']],['clinicalInfo','cardioversionRequested',['Yes','Unknown',undefined]],['clinicalInfo','activeMajorBleeding',['Yes','Unknown',undefined]],['clinicalInfo','bleedingHistory',['Yes','Unknown',undefined]],['clinicalInfo','anemia',['Yes','Unknown',undefined]],['clinicalInfo','majorBleedingLesion',['Yes','Unknown']],['laboratoryVitals','activeBleeding',['Yes','Unknown',undefined]],['laboratoryVitals','renalFunctionStability',['UNSTABLE','UNKNOWN']],['laboratoryVitals','renalReplacementStatus',['UNKNOWN','INTERMITTENT_HEMODIALYSIS']],['laboratoryVitals','crcl',[10,50]],['patient','sbp',[99,161,undefined,true]],['laboratoryVitals','alt',[41]],['additionalSafety','hepaticCoagulopathy',['Yes','Unknown']]])for(const value of values)test(`${drug} rejects ${section}.${key} ${String(value)}`,()=>hold(run(change(i,section,key,value))));
 for(const att of [false,undefined,'true'])test(`${drug} rejects maintenance attestation ${String(att)}`,()=>hold(evaluate(i,pack(i),true,drug==='Dabigatran',drug==='Edoxaban',{maintenanceConfirmed:att})));
 test(`${drug} rejects unverified, other and generic packs and mismatched strength`,()=>{for(const p of [{...pack(i),identityConfirmed:false},{...pack(i),mode:'other'},{...pack(i),mode:'generic'},{...pack(i),strength:drug==='Dabigatran'?'110':'30'}])hold(run(i,p));});
 test(`${drug} rejects separately unconfirmed source and clinical review`,()=>{hold(evaluate(i,pack(i),false,true,true,{maintenanceConfirmed:true}));hold(evaluate(i,pack(i),true,false,false,{maintenanceConfirmed:true}));});
 test(`${drug} maintains low-risk scope; no automatic fallback`,()=>{const c=indiaMaintenanceContext(i,pack(i),true);assert.equal(c.eligible,true);assert.equal(compareIndiaMaintenanceReference(c,{dose:'999 mg',frequency:i.currentFrequency},i.patient,i.laboratoryVitals),null);assert.equal(compareIndiaMaintenanceReference({...c,eligible:false},{dose:i.currentDose,frequency:i.currentFrequency},i.patient,i.laboratoryVitals),null);});
}
for(const [drug,brand,strength,ok] of [['Dabigatran','Afogatran','75',true],['Dabigatran','Afogatran','151',false],['Dabigatran','Dabigat','150',true],['Dabigatran','Dabigat','60',false],['Edoxaban','Supexa OD','30',true],['Edoxaban','Supexa  OD','15',false],['Edoxaban','Supexa-OD','15',false],['Edoxaban','Supexa OD','75',false],['Rivaroxaban','Bayer Xarelto','10',true],['Rivaroxaban','Xarelto','25',false],['Apixaban','Bayer Xarelto','5',false]])test(`known pack ${brand} ${strength} ${ok}`,()=>assert.equal(validIndiaPack({mode:'other',ingredient:drug,brand,strength,form:drug==='Dabigatran'?'capsule':'tablet',identityConfirmed:true},drug),ok));
test('generic edoxaban 15 mg cannot enter monotherapy reference',()=>assert.equal(validIndiaPack({mode:'generic',ingredient:'Edoxaban',strength:'15',form:'tablet',identityConfirmed:true},'Edoxaban'),false));
test('UI binds separate confirmation to full context and current recorded regimen, no persistence',()=>{const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');const ui=readFileSync(new URL('./MedicationDetails.jsx',import.meta.url),'utf8');assert.match(panel,/maintenanceKey===context/);assert.match(panel,/setMaintenanceKey\(null\)/);assert.match(ui,/currentAnticoagulant,currentDose,currentFrequency,isSwitching,patient,clinicalInfo/);assert.doesNotMatch(panel,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);});

// Ingredient-first Dablexa comparison: submitted regimen is not a verified pack.
const dabIngredient=i=>({mode:'ingredient',ingredient:i.drug,ingredientOnlyConfirmed:true,identityConfirmed:false});
const dabMaintenance=(i,options={},p=dabIngredient(i))=>evaluate(i,p,true,false,false,{named105Confirmed:true,maintenanceConfirmed:true,...options});
const dabCase=(age=70,weight=75,scr=1.1,dose='150 mg')=>{
 const i=build('Dabigatran',age,weight,scr);
 return {...i,currentDose:dose,clinicalInfo:{...i.clinicalInfo,majorBleedingLesion:'No'}};
};
for(const [age,weight,scr,overlap] of [[70,75,1.1,false],[75,75,1.1,true],[70,75,1.8,true],[79,75,1.8,true]])for(const current of [110,150]){
 test('ingredient dabigatran NVAF maintenance '+[age,weight,scr,current].join(' '),()=>{
  const i=dabCase(age,weight,scr,current+' mg');
  const r=dabMaintenance(i,{dabigatranNvafStandardOverlapConfirmed:overlap});
  assert.equal(r.reference?.dose,'150 mg',JSON.stringify(r));
  assert.equal(r.reference.frequency,'Twice daily');
  const c=r.maintenanceComparison;
  assert.equal(c.status,current===150?'REFERENCE_FIELDS_MATCH_REVIEW_REQUIRED':'REFERENCE_DISCREPANCY_REVIEW_REQUIRED');
  assert.equal(c.submittedDoseMg,current);assert.equal(c.referenceDoseMg,150);
  assert.match(c.source,/Abbott Dablexa/);assert.match(c.supportingSource.name,/AFOGATRAN/);
  assert.ok(c.monitoringReview.some(v=>v.includes('not evidence of an incorrect prescription')));
  assert.equal(c.candidate,null);assert.equal(c.actionable,false);assert.equal(r.actualProductAuthorized,false);
  assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
  if(overlap)hold(dabMaintenance(i,{dabigatranNvafStandardOverlapConfirmed:false}));
 });
}
for(const [field,value] of [['currentDose',''],['currentDose','75 mg'],['currentDose','150 mg daily'],['currentDose',150],['currentFrequency','Once daily'],['currentFrequency',''],['isSwitching','Yes'],['currentAnticoagulant','Warfarin'],['medications',['aspirin']],['medicationReconciliationStatus','INCOMPLETE']])test('ingredient dabigatran maintenance rejects '+field+' '+JSON.stringify(value),()=>hold(dabMaintenance({...dabCase(),[field]:value})));
for(const [section,key,value] of [['clinicalInfo','currentAnticoagulant',''],['clinicalInfo','activeMajorBleeding','Unknown'],['clinicalInfo','bleedingHistory','Yes'],['clinicalInfo','majorBleedingLesion','Yes'],['clinicalInfo','cardioversionRequested','Yes'],['laboratoryVitals','renalFunctionStability','UNSTABLE'],['laboratoryVitals','renalReplacementStatus','INTERMITTENT_HEMODIALYSIS'],['laboratoryVitals','crcl',44],['additionalSafety','hepaticCoagulopathy','Unknown']])test('ingredient dabigatran maintenance rejects '+section+'.'+key,()=>hold(dabMaintenance(change(dabCase(),section,key,value))));
for(const att of [false,undefined,'true'])test('ingredient dabigatran maintenance requires literal attestation '+String(att),()=>hold(dabMaintenance(dabCase(),{maintenanceConfirmed:att})));
test('ingredient dabigatran maintenance rejects missing shared source confirmation, unverified ingredient or invented pack',()=>{
 const i=dabCase();hold(dabMaintenance(i,{named105Confirmed:false}));hold(dabMaintenance(i,{}, {...dabIngredient(i),ingredientOnlyConfirmed:false}));hold(dabMaintenance(i,{}, {...dabIngredient(i),strength:'150'}));
});
test('ingredient dabigatran severe renal or age 80 does not infer lower regimen',()=>{
 for(const i of [dabCase(70,75,3),dabCase(80,75,1.1)])hold(dabMaintenance(i,{dabigatranNvafStandardOverlapConfirmed:true}));
});

test('ingredient dabigatran comparator cannot accept an inferred lower reference',()=>{
 const i=dabCase(),c=indiaMaintenanceContext(i,dabIngredient(i),true);
 assert.equal(c.eligible,true);
 assert.equal(compareIndiaMaintenanceReference(c,{dose:'110 mg',frequency:'Twice daily'},i.patient,i.laboratoryVitals),null);
});
