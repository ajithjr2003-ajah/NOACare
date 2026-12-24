// Synthetic regression/coverage audit only. Every product attestation below is
// a hypothetical fixture, not evidence of a real marketed pack or a clinical release.
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNoacDoseCandidate } from '../src/components/noacDoseCandidateEngine.js';
import { analyzeNoacInteractions } from '../src/components/medicationInteractionChecker.js';
import { evaluateIndiaIngredientReference } from '../src/components/indiaIngredientReference.mjs';
import { indiaDoseOutcome } from '../src/components/indiaDoseOutcome.mjs';
import { calculateCockcroftGault } from '../src/components/cockcroftGault.mjs';

const products = [
  {drug:'Apixaban',profile:'PFIZER_INDIA_PI',strength:'5',form:'tablet'},
  {drug:'Rivaroxaban',profile:'RIVAXA',strength:'20',form:'tablet'},
  {drug:'Dabigatran',profile:'DABLEXA',strength:'150',form:'capsule'},
  {drug:'Edoxaban',profile:'SUPEXA_OD_INDIA_PI',strength:'60',form:'tablet'}
];
const phases = [
  {name:'NVAF',indication:'NVAF',phase:'TREATMENT'},
  {name:'DVT',indication:'DVT',phase:'TREATMENT'},
  {name:'PE',indication:'PE',phase:'TREATMENT'},
  {name:'EXTENDED_DVT',indication:'DVT',phase:'EXTENDED'},
  {name:'EXTENDED_PE',indication:'PE',phase:'EXTENDED'}
];
function fixture(product,phase,age,weight,targetCrcl) {
  const {drug,profile}=product;
  const raw=String((140-age)*weight/(72*targetCrcl));
  const crcl=calculateCockcroftGault({ageYears:age,weightKg:weight,sex:'male',creatinineMgDl:raw});
  const current=phase.indication==='NVAF'?'None':drug;
  return {
    drug,region:'INDIA',isSwitching:'No',currentAnticoagulant:current,apixabanProfile:drug==='Apixaban'?profile:undefined,
    patient:{age,sex:'male',weight,sbp:120,heartRate:75},
    clinicalInfo:{indication:phase.indication,treatmentPhase:phase.phase,treatmentStatus:current==='None'?'Newly diagnosed':'Already on NOAC',
      currentAnticoagulant:current,cardioversionRequested:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',antiphospholipidSyndrome:'No',pregnancy:'No',activeMajorBleeding:'No',majorBleedingLesion:'No',
      hypertension:'Yes',heartFailure:'No',diabetes:'No',strokeHistory:'No',hasbledHypertension:'No',hasbledRenal:'No',hasbledLiver:'No',hasbledStroke:'No',hasbledBleeding:'No',hasbledDrugs:'No',hasbledAlcohol:'No',activeCancer:'No',anemia:'No',bleedingHistory:'No',
      hestiaInstability:'No',hestiaThrombolysis:'No',oxygenSaturation:98,initialParenteralDays:5,apixabanTreatmentDay:22,rivaroxabanTreatmentDay:22,
      priorVteTreatmentCompleted:phase.phase==='EXTENDED'?'Yes':'No',completedTreatmentMonths:phase.phase==='EXTENDED'?6:undefined,extendedVteRecurrenceRisk:'NOT_HIGH'},
    laboratoryVitals:{crcl,serumCreatinine:Number(raw),serumCreatinineRaw:raw,serumCreatinineUnit:'mg/dL',renalReplacementStatus:'NONE',renalFunctionStability:'STABLE',activeBleeding:'No',liverDisease:'No',cirrhosis:'No',alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2},
    medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',
    additionalSafety:{severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No',indiaProduct:{profile,currentLabelAndAuthorizationConfirmed:true}}
  };
}
const variants=[
  {id:'BASELINE',apply:()=>{}},
  {id:'ACTIVE_BLEEDING',apply:x=>{x.clinicalInfo.activeMajorBleeding='Yes';x.laboratoryVitals.activeBleeding='Yes';}},
  {id:'UNKNOWN_BLEEDING',apply:x=>{x.clinicalInfo.activeMajorBleeding='Unknown';x.laboratoryVitals.activeBleeding='Unknown';}},
  {id:'MISSING_RENAL',apply:x=>{x.laboratoryVitals.crcl=null;x.laboratoryVitals.serumCreatinine=null;x.laboratoryVitals.serumCreatinineRaw=null;}},
  {id:'DIALYSIS',apply:x=>{x.laboratoryVitals.renalReplacementStatus='INTERMITTENT_HEMODIALYSIS';}},
  {id:'UNRECONCILED_MEDICATIONS',apply:x=>{x.medicationReconciliationStatus='NOT_PERFORMED';}},
  {id:'UNRESOLVED_INTERACTION',apply:x=>{x.medications=['ketoconazole'];x.medicationReconciliationStatus='COMPLETE';}}
];
function evaluate(product,x,referenceConfirmed=true){
  const doseReview=evaluateNoacDoseCandidate(x);
  const ddi=analyzeNoacInteractions({anticoagulant:x.drug,regulatoryRegion:x.region,indication:x.clinicalInfo.indication,
    treatmentPhase:x.clinicalInfo.treatmentPhase,priorVteTreatmentCompleted:x.clinicalInfo.priorVteTreatmentCompleted,completedTreatmentMonths:x.clinicalInfo.completedTreatmentMonths,
    medications:x.medications,medicationReconciliationStatus:x.medicationReconciliationStatus,crcl:x.laboratoryVitals.crcl,indiaProduct:x.additionalSafety.indiaProduct});
  const outcome=indiaDoseOutcome({region:x.region,indication:x.clinicalInfo.indication,drug:x.drug,profile:product.profile,doseReview,ddi,isSwitching:x.isSwitching});
  const documentary=evaluateIndiaIngredientReference(x,{mode:'generic',brand:'',ingredient:x.drug,form:product.form,strength:product.strength,identityConfirmed:true},referenceConfirmed,false,true,
    {referencePreference:'DABLEXA_PRIMARY',named105Confirmed:true,vteConfirmed:true,recurrence105Confirmed:true});
  return {outcome,documentary};
}
const numeric = value => !!value && typeof value.dose==='string' && value.dose.trim()!=='' && typeof value.frequency==='string' && value.frequency.trim()!=='';

test('India four-drug synthetic coverage and fail-closed audit: 6,300 scenarios',t=>{
  const table={};
  const unsafe=[];
  const baselineHeld={};
  for(const product of products){
    const row=table[product.drug]={baseline:0,candidate:0,referenceOnly:0,held:0,safetyTests:0,unsafeNumeric:0,byPhase:{}};
    baselineHeld[product.drug]={};
    for(const phase of phases){
      const byPhase=row.byPhase[phase.name]={candidate:0,referenceOnly:0,held:0};
      for(const age of [66,75,80])for(const weight of [55,60,75])for(const crcl of [20,30,50,76,95])for(const variant of variants){
        const x=fixture(product,phase,age,weight,crcl);
        variant.apply(x);
        const {outcome,documentary}=evaluate(product,x);
        const candidate=numeric(outcome?.candidate);
        const reference=numeric(documentary.reference);
        assert.equal(outcome.actionable,false);assert.equal(outcome.automatedPrescribing,false);
        assert.equal(documentary.actionable,false);assert.equal(documentary.automatedPrescribing,false);
        assert.equal(documentary.actualProductAuthorized,false);assert.equal(documentary.candidate,null);
        if(candidate){assert.equal(outcome.candidate.notAnOrder,true);assert.equal(outcome.candidate.requiresClinicianApproval,true);}
        if(variant.id!=='BASELINE'){
          row.safetyTests++;
          if(candidate||reference){row.unsafeNumeric++;unsafe.push([product.drug,phase.name,age,weight,crcl,variant.id,candidate,reference]);}
          continue;
        }
        row.baseline++;
        const key=candidate?'candidate':reference?'referenceOnly':'held';
        row[key]++;byPhase[key]++;
        if(key==='held'){
          const reason=JSON.stringify({candidate:outcome.issues[0]||'Unspecified',documentary:documentary.reason||'Unspecified'});
          baselineHeld[product.drug][reason]=(baselineHeld[product.drug][reason]||0)+1;
        }
      }
    }
  }
  t.diagnostic(JSON.stringify({table,baselineHeld}));
  assert.equal(Object.values(table).reduce((n,r)=>n+r.baseline+r.safetyTests,0),6300);
  assert.deepEqual(unsafe,[],'Numerical output with explicitly unsafe or incomplete input');
  assert.ok(table.Apixaban.candidate>0);
  assert.ok(table.Rivaroxaban.candidate>0);
  assert.ok(table.Dabigatran.referenceOnly>0);
  assert.ok(table.Edoxaban.referenceOnly>0);
  // Fixed-fixture coverage floor, not a clinical accuracy percentage; changing
  // the fixture or legitimately tightening a safety gate requires review.
  assert.ok(table.Apixaban.candidate>=180);
  assert.ok(table.Rivaroxaban.candidate>=134);
  assert.ok(table.Dabigatran.referenceOnly>=30);
  assert.ok(table.Edoxaban.referenceOnly>=85);
  assert.equal(table.Dabigatran.candidate,0);
  assert.equal(table.Edoxaban.candidate,0);
});

test('standard synthetic NVAF fixture: distinct candidate versus documentary reference, unverified product remains held',()=>{
 const expected={Apixaban:['5 mg','Twice daily'],Rivaroxaban:['20 mg','Once daily'],Dabigatran:['150 mg','Twice daily'],Edoxaban:['60 mg','Once daily']};
 for(const product of products){
  const x=fixture(product,phases[0],66,75,76);
  const {outcome,documentary}=evaluate(product,x);
  if(['Apixaban','Rivaroxaban'].includes(product.drug))assert.ok(numeric(outcome.candidate),JSON.stringify(outcome));
  else {assert.equal(outcome.candidate,null);assert.ok(numeric(documentary.reference),JSON.stringify(documentary));}
  const displayed=outcome.candidate||documentary.reference;
  assert.deepEqual([displayed.dose,displayed.frequency],expected[product.drug]);
  x.additionalSafety.indiaProduct.currentLabelAndAuthorizationConfirmed=false;
  const held=evaluate(product,x,false);
  assert.equal(held.outcome.candidate,null);assert.equal(held.documentary.reference,null);
 }
});

test('renal continuation UI allows exactly one explicit, assessment-bound selection',async()=>{
  const {renalContinuationSelectionFlags: flags}=await import('../src/components/renalContinuationSelection.mjs');
  const reduced={rivaroxabanRenalContinuationConfirmed:true,rivaroxabanRenalStandardConfirmed:false};
  const standard={rivaroxabanRenalContinuationConfirmed:false,rivaroxabanRenalStandardConfirmed:true};
  const neither={rivaroxabanRenalContinuationConfirmed:false,rivaroxabanRenalStandardConfirmed:false};
  assert.deepEqual(flags('a',{key:'a',choice:'PK_REDUCTION'}),reduced);
  assert.deepEqual(flags('a',{key:'a',choice:'STANDARD'}),standard);
  for(const choice of [null,{}, {key:'b',choice:'STANDARD'}, {key:'a',choice:['STANDARD','PK_REDUCTION']}, {key:'a',choice:'UNKNOWN'}])assert.deepEqual(flags('a',choice),neither);
  assert.deepEqual(flags(null,{key:null,choice:'STANDARD'}),neither);
  const {readFileSync}=await import('node:fs');
  const jsx=readFileSync(new URL('../src/components/MedicationDetails.jsx',import.meta.url),'utf8');
  assert.match(jsx,/renalContinuationSelectionFlags\(rivaroxabanRenalKey, rivaroxabanRenalSelection\)/);
  assert.match(jsx,/id="md-rivaroxaban-renal-continuation"/);
  assert.doesNotMatch(jsx,/setVerifiedRivaroxaban(?:Renal|Standard)Key/);
});

test('synthetic reviewed renal pathways: existing candidates and unchanged safety gates',async t=>{
  const {renalContinuationSelectionFlags: flags}=await import('../src/components/renalContinuationSelection.mjs');
  const totals={apixaban:0,rivaroxaban:0,negative:0};
  for(const phase of phases)for(const age of [66,75,80])for(const weight of [55,60,75]){
    const product=products[0];
    const x=fixture(product,phase,age,weight,20);
    assert.equal(evaluate(product,x).outcome.candidate,null);
    x.additionalSafety.apixabanSevereRenalConfirmed=true;
    const reviewed=evaluate(product,x).outcome;
    assert.ok(numeric(reviewed.candidate),JSON.stringify(reviewed));totals.apixaban++;
    for(const variant of variants.slice(1)){
      const unsafe=structuredClone(x);variant.apply(unsafe);
      assert.equal(evaluate(product,unsafe).outcome.candidate,null,variant.id);totals.negative++;
    }
  }
  const product=products[1], phase=phases[1];
  for(const crcl of [20,40])for(const age of [66,75,80])for(const weight of [55,60,75]){
    const x=fixture(product,phase,age,weight,crcl);
    if(crcl===20)x.additionalSafety.rivaroxabanRegionalSevereContinuationConfirmed=true;
    assert.equal(evaluate(product,x).outcome.candidate,null);
    for(const [choice,dose] of [['STANDARD','20 mg'],['PK_REDUCTION','15 mg']]){
      Object.assign(x.additionalSafety,flags('synthetic',{key:'synthetic',choice}));
      const reviewed=evaluate(product,x).outcome;
      assert.deepEqual([reviewed.candidate?.dose,reviewed.candidate?.frequency],[dose,'Once daily'],JSON.stringify(reviewed));
      totals.rivaroxaban++;
      for(const variant of variants.slice(1)){
        const unsafe=structuredClone(x);variant.apply(unsafe);
        assert.equal(evaluate(product,unsafe).outcome.candidate,null,variant.id);totals.negative++;
      }
      Object.assign(x.additionalSafety,flags('changed',{key:'synthetic',choice}));
      assert.equal(evaluate(product,x).outcome.candidate,null,'Stale selection');
    }
    x.additionalSafety.rivaroxabanRenalContinuationConfirmed=true;
    x.additionalSafety.rivaroxabanRenalStandardConfirmed=true;
    assert.equal(evaluate(product,x).outcome.candidate,null,'Forged contradictory flags');
  }
  t.diagnostic(JSON.stringify(totals));
});
