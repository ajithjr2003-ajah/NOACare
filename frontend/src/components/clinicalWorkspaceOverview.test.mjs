import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {riskDisplay,clinicalWorkspaceOverview} from './clinicalWorkspaceOverview.mjs';
const integrated={rows:[{key:'dose',status:'HELD_OR_REFERENCE_ONLY'},{key:'ddi',status:'SCREEN_INCOMPLETE'},{key:'switch',status:'NOT_REQUESTED'},{key:'bleeding',status:'CALCULATED_REVIEW_ONLY'},{key:'stroke',status:'CALCULATED_REVIEW_ONLY'}]};
const row=(key,score,recordedMatches=true,complete=true)=>({key,label:key,result:{score,complete},recordedMatches});
test('overview maintains all five distinct modules and never generates a dose or switching recommendation',()=>{
 const before=structuredClone(integrated);const modules=clinicalWorkspaceOverview(integrated,[]);
 assert.deepEqual(modules.map(m=>m.key),['dose','ddi','switch','bleeding','stroke']);assert.equal(modules[0].displayStatus,'Held / reference only');assert.equal(modules[1].displayStatus,'Screen incomplete');assert.equal(modules[2].destination,null);assert.deepEqual(integrated,before);
});
test('risk display never treats incomplete, nonfinite or invalid recorded scores as a valid number',()=>{
 for(const result of [{score:4,complete:false},{score:NaN,complete:true},{score:Infinity,complete:true},{score:'3',complete:true},{score:-1,complete:true},{score:null,complete:true}])assert.equal(riskDisplay(result).value,'Not calculated');
 assert.equal(riskDisplay({score:0,complete:true}).value,'0');assert.equal(riskDisplay({score:1.5,complete:true}).value,'1.5');
});
test('recalculated score discrepancies are explicitly flagged, not presented as confirmed scores',()=>{
 const result={complete:true,score:4};assert.equal(riskDisplay(result,{recalculated:true,recordedMatches:false}).value,'Review discrepancy');assert.equal(riskDisplay(result,{recalculated:true}).value,'Review discrepancy');assert.equal(riskDisplay(result,{recalculated:true,recordedMatches:true}).value,'4');
});
test('separate CHA2DS2-VA reference is distinct and never implies saved agreement',()=>{
 const modules=clinicalWorkspaceOverview(integrated,[row('cha2ds2vasc',4,false),row('cha2ds2va',3,false),row('hasbled',2)]);assert.equal(modules[3].scores[0].value,'2');assert.deepEqual(modules[4].scores.map(s=>s.value),['Review discrepancy','3']);assert.match(modules[4].scores[1].note,/Separate recalculated reference/);
});
test('VTE risk and AF stroke risk remain separate and no irrelevant navigation is supplied',()=>{
 const modules=clinicalWorkspaceOverview(integrated,[row('vteBleed',3)],{switchRequested:true});assert.equal(modules[2].destination,'nc81-switch');assert.equal(modules[3].scores[0].key,'vteBleed');assert.deepEqual(modules[4].scores,[]);assert.equal(modules[4].destination,null);
});
test('unknown or duplicate module status and duplicate risk rows fail to review or no score',()=>{
 const modules=clinicalWorkspaceOverview({rows:[{key:'dose',status:'UNRECOGNIZED'},{key:'ddi',status:'SCREEN_INCOMPLETE'},{key:'ddi',status:'SCREEN_INCOMPLETE'}]},[row('hasbled',2),row('hasbled',3)]);assert.equal(modules[0].displayStatus,'Review required');assert.equal(modules[1].displayStatus,'Review required');assert.equal(modules[3].scores.length,0);assert.deepEqual(clinicalWorkspaceOverview(null),[]);
});
test('existing review and dashboard consume the presentation summary without modifying clinical calculators',()=>{
 const review=readFileSync(new URL('./AssessmentReviewResult.jsx',import.meta.url),'utf8');const dashboard=readFileSync(new URL('../Dashboard.jsx',import.meta.url),'utf8');assert.match(review,/<ClinicalWorkspaceOverview integrated=\{integrated108\} riskRows=\{indiaRiskRows\}/);assert.match(review,/id="nc80-risk"/);assert.match(dashboard,/riskDisplay\(item.data/);assert.match(dashboard,/indiaRiskReview\(patient, clinical, labs, meds\)/);
});
