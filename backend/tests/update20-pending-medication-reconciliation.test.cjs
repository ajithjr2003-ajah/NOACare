const test=require('node:test');
const assert=require('node:assert/strict');
const {pendingMedicationEntryIssue:issue}=require('../validation/pendingMedicationEntry.cjs');
const {validateAssessmentForCompletion:validate}=require('../validation/assessmentCompletion');
function blank(){return {name:'',dose:'',route:'',frequency:'Once daily',duration:'',indication:'',category:'Other',
 rxnormId:'',ingredients:[],ingredientResolutionStatus:'',dosageForms:[],source:'Manual'};}
function fixture() {
 const p={age:72,sex:'male',height:170,weight:66,regulatoryRegion:'USA',
  clinicalInfo:{indication:'NVAF',treatmentStatus:'Already on NOAC',activeMajorBleeding:'No'},
  laboratoryVitals:{serumCreatinine:1.04,crcl:60.713,activeBleeding:'No'},
  medicationDetails:{noacUnderAssessment:'Apixaban',isSwitching:'No',currentAnticoagulant:'Apixaban',
   medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',medicationReviewCompleted:true,
   medicationEntry:blank(), selectedRxNormId:'',selectedDrugDetails:null}};
 return p;
}
for(const [desc,change] of [
 ['a medicine name typed but never added',d=>d.medicationEntry.name='aspirin'],
 ['a medicine dose typed but never added',d=>d.medicationEntry.dose='100 mg'],
 ['a changed route without medicine name',d=>d.medicationEntry.route='Oral'],
 ['RxNorm selection has not been added',d=>d.selectedRxNormId='12345'],
 ['RxNorm product details remain pending',d=>d.selectedDrugDetails={name:'aspirin'}],
 ['partially resolved ingredient is pending',d=>d.medicationEntry.ingredients=[{name:'aspirin'}]],
 ['malformed entry could not be reconciled',d=>d.medicationEntry=['aspirin']],
 ['a name typed despite existing confirmed medicines',d=>{d.medications=[{name:'digoxin'}];d.medicationReconciliationStatus='COMPLETE';d.medicationEntry.name='aspirin';}]
]) test('Update20: server rejects completion with '+desc,()=>{
 const p=fixture(); change(p.medicationDetails);
 const out=validate(p);assert.equal(out.valid,false);
 assert.ok(out.errors.some(e=>e.includes('medication entry is pending')),JSON.stringify(out.errors));
});
test('Update20: fully blank editor does not invalidate an otherwise valid manual record',()=>{
 assert.deepEqual(validate(fixture()),{valid:true,errors:[]});
});
test('Update20: absent legacy editor remains valid if other completion facts are adequate',()=>{
 const p=fixture();delete p.medicationDetails.medicationEntry;
 assert.equal(validate(p).valid,true);
});
test('Update20: reconciled recorded medicine and clean draft may complete',()=>{
 const p=fixture();p.medicationDetails.medications=[{name:'digoxin'}];
 p.medicationDetails.medicationReconciliationStatus='COMPLETE';
 assert.equal(validate(p).valid,true);
});
test('Update20: helper recognizes malformed objects and opaque unsupported details',()=>{
 assert.ok(issue({name:['digoxin']}));assert.ok(issue({unknownData:['aspirin']}));
});
