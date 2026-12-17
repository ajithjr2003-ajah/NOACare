const test=require('node:test');
const assert=require('node:assert/strict');
test('Indian workflow completion recalculates score components from saved inputs',async()=>{
  const {buildIndiaRiskSnapshot}=await import('../../frontend/src/components/indiaRiskReview.mjs');
  const data={regulatoryRegion:'India',age:'75',sex:'female',sbp:'160',
    clinicalInfo:{indication:'NVAF',mechanicalValve:'No',rheumaticMitralStenosis:'No',heartFailure:'Yes',hypertension:'No',diabetes:'No',strokeHistory:'No',vascularDisease:'No',indiaEscHeartFailure:'Yes',indiaEscHypertension:'No',indiaEscVascularDisease:'No',currentAnticoagulant:'Warfarin',hasbledRenal:'No',hasbledLiver:'No',hasbledStroke:'No',hasbledBleeding:'No',hasbledLabileINR:'Yes',hasbledDrugs:'No',hasbledAlcohol:'No',assessments:{cha2ds2vasc:{score:99}}},laboratoryVitals:{systolic:'162'},indiaRiskSnapshot:{version:'forged'}};
  const result=buildIndiaRiskSnapshot(data);
  assert.equal(result.version,'IN-RISK-112.1');
  assert.equal(result.actionable,false);
  assert.deepEqual(result.rows.map(r=>r.result.score),[4,3,3]);
  assert.equal(result.rows[0].recordedMatches,false);
  assert.equal(result.rows[1].modifiableFactors.length,2);
  assert.equal(buildIndiaRiskSnapshot({...data,regulatoryRegion:'EU'}),null);
  assert.equal(buildIndiaRiskSnapshot({...data,medicationDetails:{currentAnticoagulant:'Apixaban'}}).rows[1].result.score,null);
});
test('Indian completion snapshot binds sPESI to verified presentation and suppresses stable VTE on conflicting agent',async()=>{
 const {buildIndiaRiskSnapshot}=await import('../../frontend/src/components/indiaRiskReview.mjs');
 const data={regulatoryRegion:'India',age:'80',sex:'male',sbp:'100',heartRate:'109',clinicalInfo:{indication:'PE',indiaPePresentationConfirmed:'Yes',indiaPePresentationBinding:'[80,100,109,90]',oxygenSaturation:'90',indiaPeCancerHistory:'No',chronicCardiopulmonary:'No',currentAnticoagulant:'Apixaban',treatmentStatus:'Already on NOAC',activeMajorBleeding:'No',activeCancer:'No',anemia:'No',bleedingHistory:'No',indiaVteStableAfter30Days:'Yes',indiaVteBaselineCrCl:'60',indiaVteBaselineCrClConfirmed:'Yes'},medicationDetails:{currentAnticoagulant:'Apixaban'}};
 const s=buildIndiaRiskSnapshot(data);assert.deepEqual(s.rows.map(x=>x.result.score),[1.5,0]);
 const t=buildIndiaRiskSnapshot({...data,sbp:'99',medicationDetails:{currentAnticoagulant:'Warfarin'}});assert.deepEqual(t.rows.map(x=>x.result.score),[null,null]);assert.equal(t.actionable,false);
});
