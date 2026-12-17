import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pendingMedicationEntryIssue as issue} from '../src/components/pendingMedicationEntry.mjs';
const empty = () => ({name:'',dose:'',route:'',frequency:'Once daily',duration:'',indication:'',
  category:'Other',rxnormId:'',ingredients:[],ingredientResolutionStatus:'',dosageForms:[],source:'Manual'});
for (const [desc, entry, id, selected] of [
  ['unsaved name', {...empty(),name:'Amiodarone'},'',null],
  ['unsaved dosage', {...empty(),dose:'5 mg'},'',null],
  ['unsaved route', {...empty(),route:'Oral'},'',null],
  ['unsaved frequency', {...empty(),frequency:'Twice daily'},'',null],
  ['unsaved drug category', {...empty(),category:'Antiplatelet'},'',null],
  ['pending resolved ingredient', {...empty(),ingredients:[{name:'aspirin'}]},'',null],
  ['pending RxNorm selection ID', empty(),'12345',null],
  ['selected RxNorm details', empty(),'',{name:'digoxin'}],
  ['malformed medicine array', ['aspirin'],'',null],
  ['malformed medicine name', {...empty(),name:['aspirin']},'',null],
  ['unknown populated field', {...empty(),unrecognizedSafety:'not saved'},'',null]
]) test('Update20: '+desc+' cannot confirm reconciliation', () => assert.match(issue(entry,id,selected), /entry|medication|details|list/));
test('Update20: default blank medication editor is allowed',()=>assert.equal(issue(empty()),null));
test('Update20: legacy record with no pending editor is allowed',()=>assert.equal(issue(undefined),null));
test('Update20: malformed RxNorm identifier is held',()=>assert.ok(issue(empty(),['12345'])));
test('Update20: frontend wizard checks the pending entry before saving',()=>{
 const s=readFileSync(new URL('../src/components/MedicationDetails.jsx',import.meta.url),'utf8');
 const start=s.indexOf('const handleContinue =');
 const guard=s.indexOf('pendingMedicationEntryIssue(medicationEntry, selectedRxNormId, selectedDrugDetails)',start);
 const save=s.indexOf('const medicationData = {',start);
 assert.ok(start>=0 && guard>start && save>guard);
 assert.match(s.slice(guard,save),/setError\('Add the pending medicine/);
});

test('Update20: pending entry suppresses displayed dose and marks saved DDI incomplete',()=>{
 const s=readFileSync(new URL('../src/components/MedicationDetails.jsx',import.meta.url),'utf8');
 assert.match(s,/if \(!pendingMedicationIssue\) return reviewed;/);
 assert.match(s,/candidate: null,[\s\S]*dose: null,[\s\S]*doseGenerated: false/);
 assert.match(s,/screeningStatus: pendingMedicationIssue \? 'INCOMPLETE'/);
 assert.match(s,/screeningCompleted: pendingMedicationIssue \? false/);
 assert.match(s,/PENDING_MEDICATION_UNRECONCILED/);
 assert.match(s,/role="alert" className="md-info-note"/);
});
