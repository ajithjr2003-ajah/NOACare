import test from 'node:test';
import assert from 'node:assert/strict';
import { measurement, normalizeCreatinine, restoreMeasurement, syncRenalDraft, renalMeasurementAgrees } from './renalMeasurement.mjs';
const patient = {age:'68',weight:'75',sex:'male',creatinine:'1'};
const data = {patient,laboratoryVitals:{serumCreatinine:'1',creatinine:'2',crcl:75,renalSpecialistReviewStatus:'DOCUMENTED'}};
test('NIDDK conversion preserves exact SCr and Cockcroft–Gault thresholds',()=>{
  for (const [raw,expected] of [['88.4',1],['132.60',1.5],['176.8',2],['265.2',3]]) {
    assert.equal(normalizeCreatinine(raw,'µmol/L'),String(expected));
  }
  for (const limit of [15,30,50,80,95]) {
    const input = { ...patient,weight:limit };
    const result = raw=>syncRenalDraft({...data,patient:input},measurement(raw,'µmol/L','serumCreatinine'),true).patient.crcl;
    assert.equal(result('88.4'),limit);
    assert.ok(result('88.401')<limit && result('88.399')>limit);
  }
});
test('invalid units, missing data or conflicting metadata cannot restore an old result',()=>{
  for (const raw of ['',false, [],['1'],Infinity,'0x12','-1','0','1e8','1,25']) assert.equal(normalizeCreatinine(raw,'µmol/L'),'');
  assert.equal(normalizeCreatinine(1,'mg/L'),'');
  assert.equal(restoreMeasurement({creatinine:'1',creatinineRaw:'132.6',creatinineUnit:'µmol/L'},'creatinine').creatinine,'');
  assert.equal(syncRenalDraft(data,{serumCreatinine:''},true).patient.crcl,null);
});
test('back navigation edits replace stale lab aliases, unrounded CrCl and review state',()=>{
  const next=syncRenalDraft(data,{...patient,...measurement('132.6','µmol/L','creatinine')},false);
  assert.equal(next.laboratoryVitals.serumCreatinine,'1.5');
  assert.equal(next.laboratoryVitals.crcl,50);
  assert.equal(next.laboratoryVitals.creatinine,undefined);
  assert.equal(next.laboratoryVitals.renalSpecialistReviewStatus,'NOT_DOCUMENTED');
  assert.equal(syncRenalDraft(next,next.laboratoryVitals,true).patient.creatinineRaw,'132.6');
});

test('versioned laboratory renal data rejects conflicting patient measurements',()=>{
  const synced = syncRenalDraft(data,measurement('88.4','µmol/L','serumCreatinine'),true);
  const lab = synced.laboratoryVitals;
  assert.equal(renalMeasurementAgrees(synced.patient,lab),true);
  for (const changes of [{creatinine:'2'}, {crcl:30}, {creatinineRaw:'176.8'}, {creatinineUnit:'mg/L'}, {crcl:true}, {creatinine:'0x1'}]) {
    assert.equal(renalMeasurementAgrees({...synced.patient,...changes},lab),false);
  }
  assert.equal(renalMeasurementAgrees({...synced.patient,...measurement('1','mg/dL','creatinine')},lab),true);
  assert.equal(renalMeasurementAgrees(patient,{serumCreatinine:'1',crcl:75}),true);
});
