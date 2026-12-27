import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNoacDoseCandidate } from '../src/components/noacDoseCandidateEngine.js';

const medicines = ['Apixaban', 'Rivaroxaban', 'Dabigatran', 'Edoxaban'];
const regions = ['USA','EU','INDIA'];
function assess(region, drug, labs = {}) {
  const profile = drug === 'Apixaban' ? 'PFIZER_INDIA_PI' : 'RIVAXA';
  return evaluateNoacDoseCandidate({
    region, drug, apixabanProfile: 'PFIZER_INDIA_PI', patient: { age: 68, weight: 72, sex: 'male' },
    clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' },
    laboratoryVitals: { crcl: 70, serumCreatinine: 1.2, liverDisease: 'No', cirrhosis: 'No', activeBleeding: 'No', ...labs },
    medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
    additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
      euPradaxaClinicalReviewConfirmed: true, euPradaxaCapsuleStrength: '150 mg',
      indiaProduct: { profile, currentLabelAndAuthorizationConfirmed: true } }
  });
}
for (const region of regions) for (const drug of medicines) {
  test(`${region} ${drug}: dialysis and renal instability suppress a candidate even when CrCl would ordinarily qualify`, () => {
    for (const labs of [
      { renalReplacementStatus: 'INTERMITTENT_HEMODIALYSIS', renalFunctionStability: 'STABLE' },
      { renalReplacementStatus: 'PERITONEAL_DIALYSIS', renalFunctionStability: 'STABLE' },
      { renalReplacementStatus: 'CONTINUOUS_RENAL_REPLACEMENT' },
      { renalReplacementStatus: 'NONE', renalFunctionStability: 'UNSTABLE', renalSpecialistReviewStatus: 'REVIEW_DOCUMENTED' },
      { crcl: 14.99, renalReplacementStatus: 'NONE', renalFunctionStability: 'STABLE' }
    ]) {
      const result = assess(region, drug, labs);
      assert.equal(result.candidate, null);
      assert.equal(result.actionable, false);
      assert.ok(result.flags.some(flag => flag.code === 'ADVANCED_RENAL_SPECIALIST_REVIEW'), JSON.stringify(result.flags));
    }
  });
}
test('Explicit unknown renal status holds, while stable verified non-dialysis can retain dose eligibility', () => {
  for (const labs of [{ renalReplacementStatus: 'UNKNOWN', renalFunctionStability: 'STABLE' },
    { renalReplacementStatus: 'NONE', renalFunctionStability: 'UNKNOWN' }]) {
    assert.equal(assess('USA','Apixaban', labs).candidate, null);
    assert.ok(assess('USA','Apixaban', labs).flags.some(flag => flag.code === 'RENAL_CONTEXT_UNVERIFIED'));
  }
  assert.equal(assess('USA','Apixaban',{ renalReplacementStatus: 'NONE', renalFunctionStability: 'STABLE' }).candidate?.dose, '5 mg');
  const us = assess('USA','Apixaban',{ renalReplacementStatus: 'INTERMITTENT_HEMODIALYSIS' });
  const eu = assess('EU','Apixaban',{ renalReplacementStatus: 'INTERMITTENT_HEMODIALYSIS' });
  assert.match(us.flags.find(f=>f.code==='ADVANCED_RENAL_SPECIALIST_REVIEW').message, /pharmacokinetic extrapolation/);
  assert.match(eu.flags.find(f=>f.code==='ADVANCED_RENAL_SPECIALIST_REVIEW').message, /does not recommend/);
});

test('shared renal context recognizes UI modalities and legacy dialysis without false negative overrides',async()=>{
 const {classifyRenalContext}=await import('../src/clinicalRules/advancedRenalReview.js');
 for(const modality of ['INTERMITTENT_HEMODIALYSIS','PERITONEAL_DIALYSIS','CONTINUOUS_RENAL_REPLACEMENT','HD','PD','DIALYSIS']){
  const labs={renalReplacementStatus:modality,renalFunctionStability:'STABLE',onDialysis:'No'};
  const r=classifyRenalContext(labs);assert.equal(r.dialysis,true);assert.equal(r.conflict,true);assert.equal(r.verifiedNonDialysis,false);
  for(const drug of medicines){const result=assess('INDIA',drug,labs);assert.equal(result.candidate,null);assert.ok(result.flags.some(f=>f.code==='ADVANCED_RENAL_SPECIALIST_REVIEW'));}
 }
 for(const onDialysis of [true,1,'Yes','true','1']){
  const labs={renalReplacementStatus:'NONE',renalFunctionStability:'STABLE',onDialysis};
  assert.equal(classifyRenalContext(labs).conflict,true);assert.equal(assess('INDIA','Apixaban',labs).candidate,null);
 }
 for(const onDialysis of ['Unknown','not assessed'])assert.equal(assess('INDIA','Apixaban',{onDialysis,renalReplacementStatus:'NONE',renalFunctionStability:'STABLE'}).candidate,null);
 assert.equal(classifyRenalContext({renalReplacementStatus:'NONE',renalFunctionStability:'STABLE',onDialysis:'No'}).verifiedNonDialysis,true);
});
