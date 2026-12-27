import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWorkflowComparison,groupedWorkflowChecks,repeatedMedicationRecords} from './clinicalWorkflowOverview.mjs';
const card=(drug,status='EVIDENCE_SUPPORTED')=>({drug,status,dose:'reference dose',frequency:'reference frequency',consistencyCheck:{passed:true},ddiSummary:{highestSeverity:'REVIEW_REQUIRED'},switchingSummary:{status:'NOT_REQUESTED'}});
test('comparison retains fixed four-drug order, missing cards are not considered eligible',()=>{
 const rows=buildWorkflowComparison({cards:[card('Dabigatran'),card('Apixaban')]});
 assert.deepEqual(rows.map(r=>r.drug),['apixaban','rivaroxaban','dabigatran','edoxaban']);
 assert.equal(rows[1].status,'REVIEW_REQUIRED');assert.match(rows[1].regimen,/No supported/);
 assert.equal(rows[0].regimen,'reference dose — reference frequency');
});
test('held, conditional, inconsistent, duplicate and unknown statuses never show numerical regimen',()=>{
 for(const status of ['CONDITIONAL_DOSING','REFERENCE_ONLY','CONTRAINDICATED_OR_NOT_RECOMMENDED','UNKNOWN'])assert.match(buildWorkflowComparison({cards:[card('Apixaban',status)]})[0].regimen,/No supported/);
 assert.match(buildWorkflowComparison({cards:[{...card('Apixaban'),consistencyCheck:{passed:false}}]})[0].regimen,/No supported/);
 assert.match(buildWorkflowComparison({cards:[card('Apixaban'),card('Apixaban')]})[0].regimen,/No supported/);
});
test('consolidates existing identical review checks without modifying original evaluation',()=>{
 const e={cards:[{...card('Apixaban'),missingInformation:['Confirm recorded facts','Confirm recorded facts']},{...card('Dabigatran'),followUpQuestions:['Confirm recorded facts','Review original product']}]};const before=structuredClone(e);
 assert.deepEqual(groupedWorkflowChecks(buildWorkflowComparison(e)),[{message:'Confirm recorded facts',drugs:['apixaban','dabigatran']},{message:'Review original product',drugs:['dabigatran']}]);assert.deepEqual(e,before);
});
test('repeated exact recorded names are presentation hints, not modifications',()=>{
 const list=[{name:' Example  A ',dose:'1'},{name:'example a',dose:'2'},{name:'example b'}];const before=structuredClone(list);
 assert.deepEqual(repeatedMedicationRecords(list),[{recorded:'example a',positions:[1,2]}]);assert.deepEqual(list,before);
});
test('unknown RxNorm ingredients and unconfirmed brand aliases are not inferred',()=>{
 assert.deepEqual(repeatedMedicationRecords([{name:'brand X'},{name:'brand Y'},{name:'brand X',rxnormId:'123'}]),[]);
 assert.deepEqual(repeatedMedicationRecords([null,{},'name']),[]);
});
test('verified constituent sets can be flagged in differing order; unresolved entries excluded',()=>{
 const make=ingredients=>({rxnormId:'x',ingredientResolutionStatus:'resolved',ingredients:ingredients.map(name=>({name}))});
 assert.deepEqual(repeatedMedicationRecords([make(['B','A']),make(['A','B']),{...make(['A','B']),ingredientResolutionStatus:'unresolved'}]),[{recorded:'a + b',positions:[1,2]}]);
});
