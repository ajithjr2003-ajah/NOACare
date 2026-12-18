import test from 'node:test';
import assert from 'node:assert/strict';
import {indiaDdiEvidence94} from './indiaDdiEvidence94.mjs';
import {analyzeNoacInteractions} from './medicationInteractionChecker.js';
import {DDI_AUDIT_PROFILES,DDI_AUDIT_MEDICINES} from './indiaTherapeuticAdjudication.mjs';
const drugs=['apixaban','rivaroxaban','dabigatran','edoxaban'];
const named=[...DDI_AUDIT_MEDICINES.filter(n=>n!=='synthetic-unclassified'),'diltiazem','quinidine','itraconazole','sertraline','duloxetine','ibuprofen','omeprazole','atenolol','famotidine','fondaparinux','dalteparin','heparin','ticagrelor','acenocoumarol'];
const routes={heparin:'Intravenous',enoxaparin:'Subcutaneous',dalteparin:'Subcutaneous',fondaparinux:'Subcutaneous'};
const support=(drug,ingredient,extra={})=>indiaDdiEvidence94({drug,ingredient,route:routes[ingredient]??'Oral',confirmed:true,indication:'nvaf',...extra});
for(const drug of drugs)test('33 named audit ingredients have evidence context or explicit data gap: '+drug,()=>{
 assert.equal(named.length,33);
 for(const ingredient of named){const a=support(drug,ingredient);assert.ok(a,ingredient);assert.match(a.evidence.url,/^https:/);assert.equal(a.labelDisposition,undefined);assert.match(a.action,/not Indian authorization/);}
});
for(const drug of drugs)test('Unknown or inappropriate routes do not generate review94 findings: '+drug,()=>{
 for(const [ingredient,route] of [['ketoconazole','Topical'],['ketoconazole','Unknown'],['enoxaparin','Oral'],['fondaparinux','Intravenous'],['amiodarone','Subcutaneous']])assert.equal(support(drug,ingredient,{route}),null);
 assert.equal(support(drug,'aspirin',{confirmed:false}),null);assert.equal(support(drug,'synthetic-unclassified'),null);assert.equal(support(drug,'aspirin-like'),null);
});
test('Evidence gaps distinct from observed and predicted findings',()=>{
 assert.equal(support('apixaban','atenolol').kind,'STUDIED_PK_OBSERVATION');assert.equal(support('edoxaban','atenolol').kind,'PAIR_DATA_GAP');assert.equal(support('edoxaban','diltiazem').kind,'PREDICTED_ONLY');assert.equal(support('edoxaban','fluconazole').kind,'PAIR_DATA_GAP');assert.equal(support('dabigatran','famotidine',{indication:'dvt'}),null);
});
for(const {drug,profile,configured} of DDI_AUDIT_PROFILES)test('Evidence does not clear product or regimen holds: '+profile,()=>{
 const r=analyzeNoacInteractions({anticoagulant:drug,regulatoryRegion:'INDIA',crcl:40,indication:'NVAF',medicationReconciliationStatus:'COMPLETE',medications:[{name:'ketoconazole',route:'Oral',routeConfirmed:true},{name:'warfarin',route:'Oral',routeConfirmed:true}],indiaProduct:{profile,currentLabelAndAuthorizationConfirmed:configured}});
 assert.equal(r.screeningCompleted,false);assert.ok(r.alerts.some(a=>a.code==='INDIA94_EXPOSURE_SIGNAL'||a.evidenceRefs.some(e=>e.supportingEvidenceDisposition==='EXPOSURE_SIGNAL')));assert.ok(r.alerts.some(a=>a.code==='INDIA94_ADDITIVE_BLEEDING_SIGNAL'));assert.ok(r.alerts.filter(a=>a.code.startsWith('INDIA94_')).every(a=>a.labelDisposition===undefined));
});
test('Existing cleared pairs preserved; India-only supplementary rule',()=>{
 for(const [regulatoryRegion,profile] of [['USA','PFIZER_INDIA_PI'],['EU','PFIZER_INDIA_PI'],['INDIA','PFIZER_INDIA_PI']]){
 const r=analyzeNoacInteractions({anticoagulant:'apixaban',regulatoryRegion,crcl:70,indication:'NVAF',medicationReconciliationStatus:'COMPLETE',medications:[{name:'atenolol',route:'Oral',routeConfirmed:true}],indiaProduct:{profile,currentLabelAndAuthorizationConfirmed:true}});assert.ok(!r.alerts.some(a=>a.code.startsWith('INDIA94_')));assert.equal(r.screeningCompleted,true);}
});
