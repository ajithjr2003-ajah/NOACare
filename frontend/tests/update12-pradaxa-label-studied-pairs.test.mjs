import test from 'node:test';
import assert from 'node:assert/strict';
import { getScreenedOralPair } from '../src/components/interactionAdjustmentPolicy.js';
import { analyzeNoacInteractions } from '../src/components/medicationInteractionChecker.js';
import { evaluateNoacDoseCandidate } from '../src/components/noacDoseCandidateEngine.js';

// Actual label review is explicitly restricted to the supplied U.S. FDA
// Pradaxa PI ref. 5647188 §12.3 printed page 19 and EMA SmPC §5.2 PDF p.27.
// Not an approval to initiate these medicines or prescribe a NOAC.
const oral = name => ({name, route:'oral', routeConfirmed:true});
const meds = (region, medicines, drug='Dabigatran') => analyzeNoacInteractions({
  anticoagulant:drug, regulatoryRegion:region, indication:'NVAF', crcl:65,
  medications:medicines, medicationReconciliationStatus:'COMPLETE'
});
const clinical = (region, medicines, change={}) => evaluateNoacDoseCandidate({
  region, drug:'dabigatran',
  patient:{age:65, sex:'male', weight:78},
  clinicalInfo:{indication:'NVAF',activeMajorBleeding:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',pregnancy:'No'},
  laboratoryVitals:{crcl:65,activeBleeding:'No',liverDisease:'No',cirrhosis:'No'},
  additionalSafety:{severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No',
    euPradaxaCapsuleStrength:'150 mg',euPradaxaClinicalReviewConfirmed:true},
  medications:medicines, medicationReconciliationStatus:'COMPLETE',
  ...change
});
const pairCode='PRADAXA_LABEL_STUDIED_CO_MEDICINE';

for (const [region,ingredient,sectionText] of [
  ['USA','atorvastatin','12.3'],
  ['USA','pantoprazole','12.3'],
  ['USA','ranitidine','12.3'],
  ['EU','atorvastatin','5.2']
]) {
  test(`Update12: ${region} Pradaxa assesses exact oral ${ingredient} against its own label`, () => {
    const pair=getScreenedOralPair(`${region}_PRADAXA`, ingredient, 'oral', true);
    assert.ok(pair);
    assert.match(pair.section, new RegExp(sectionText.replace('.','\\.')));
    assert.match(pair.document, /pradaxa/i);
    assert.match(pair.url, /dailymed|ema\.europa/i);
    const result=meds(region,[oral(ingredient)]);
    const alert=result.alerts.find(a=>a.code===pairCode);
    assert.ok(alert, JSON.stringify(result.coverageIssues));
    assert.equal(alert.severity,'info');
    assert.equal(alert.evidence.region, region);
    assert.match(alert.explanation, /supplied/i);
    assert.equal(result.screeningStatus,'COMPLETED',JSON.stringify(result.coverageIssues));
    const review=clinical(region,[oral(ingredient)]);
    assert.equal(review.candidate?.dose,'150 mg',JSON.stringify(review.flags));
    assert.equal(review.candidate?.frequency,'Twice daily');
    assert.equal(review.candidate?.requiresClinicianApproval,true);
    assert.equal(review.actionable,false);
    assert.equal(review.automatedPrescribing,false);
  });
}

test('Update12: no cross-product or cross-region transfer of the studied pairs', () => {
  for (const [region, ingredient] of [
    ['INDIA','atorvastatin'],['INDIA','pantoprazole'],['INDIA','ranitidine'],
    ['EU','ranitidine'],['EU','pantoprazole']
  ]) {
    if (region==='EU' && ['ranitidine','pantoprazole'].includes(ingredient)) {
      // Inherited exact EMA §4.5 pair remains applicable, not this new U.S. evidence.
      assert.equal(getScreenedOralPair(`${region}_PRADAXA`,ingredient,'oral',true)?.section.includes('4.5'),true);
    } else {
      assert.equal(getScreenedOralPair(`${region}_PRADAXA`,ingredient,'oral',true),null);
    }
  }
  for (const drug of ['Apixaban','Rivaroxaban','Edoxaban']) {
    const result=meds('USA',[oral('pantoprazole')],drug);
    assert.equal(result.alerts.some(a=>a.code===pairCode),false);
  }
  assert.equal(getScreenedOralPair('EU_PRADAXA','atorvastatin','oral',true)?.section.startsWith('5.2'),true);
  assert.equal(getScreenedOralPair('USA_PRADAXA','atorvastatin','oral',true)?.section.startsWith('12.3'),true);
});

test('Update12: route attestation and exact ingredient identity are mandatory', () => {
  const base=oral('pantoprazole');
  for (const changed of [
    {...base,routeConfirmed:false},
    {...base,route:'topical'},
    {...base,route:['oral']},
    {...base,route:{toString:()=> 'oral'}},
    {...base,routeConfirmed:'true'},
    {...base,name:['pantoprazole']},
    {...base,name:'pantoprazole extended'},
    {...base,name:'esomeprazole'}
  ]) {
    const result=meds('USA',[changed]);
    assert.equal(result.alerts.some(a=>a.code===pairCode),false,JSON.stringify(changed));
    assert.equal(clinical('USA',[changed]).candidate,null,JSON.stringify(changed));
  }
  assert.equal(getScreenedOralPair('USA_PRADAXA', ['ranitidine'],'oral',true),null);
  assert.equal(getScreenedOralPair('USA_PRADAXA', 'ranitidine',['oral'],true),null);
});

test('Update12: known bleeding co-medicine, unknown exposure, duplicates and active bleeding still hold', () => {
  for (const region of ['USA','EU']) {
    for (const ingredient of (region==='USA'?['ranitidine','pantoprazole','atorvastatin']:['atorvastatin'])) {
      const single=[oral(ingredient)];
      for (const group of [
        [single[0],oral('aspirin')],
        [single[0],oral('unclassified new medicine')],
        [single[0],single[0]],
        [single[0],oral('warfarin')]
      ]) assert.equal(clinical(region,group).candidate,null,`${region} ${ingredient} ${JSON.stringify(group)}`);
      assert.equal(clinical(region,single,{laboratoryVitals:{crcl:65,activeBleeding:'Yes',liverDisease:'No',cirrhosis:'No'}}).candidate,null);
      assert.equal(clinical(region,single,{medicationReconciliationStatus:'NOT_PERFORMED'}).candidate,null);
      const renal = clinical(region,single,{laboratoryVitals:{crcl:29.99,activeBleeding:'No',liverDisease:'No',cirrhosis:'No'}});
      if (region==='EU') assert.equal(renal.candidate,null);
      else {
        // US NVAF 15–30 mL/min has a separate FDA dose, not an EMA contraindication.
        assert.equal(renal.candidate?.dose,'75 mg');
        assert.equal(renal.candidate?.requiresClinicianApproval,true);
      }
    }
  }
});

test('Update12: US pantoprazole explicitly distinguishes exposure from RE-LY trough; ranitidine is not promoted',()=>{
  const p=meds('USA',[oral('pantoprazole')]).alerts.find(a=>a.code===pairCode);
  assert.match(p.explanation,/reduction in dabigatran exposure/i);
  assert.match(p.explanation,/did not appreciably change measured.*trough/i);
  const r=meds('USA',[oral('ranitidine')]).alerts.find(a=>a.code===pairCode);
  assert.match(r.explanation,/authorization and availability/);
  assert.match(r.explanation,/not a recommendation to initiate/);
});
