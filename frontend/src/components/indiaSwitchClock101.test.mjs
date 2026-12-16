import test from 'node:test';
import assert from 'node:assert/strict';
import matrix from '../clinicalRules/switching-label-evidence-matrix.json' with {type:'json'};
import {indiaCivilDate,indiaClinicalTimestamp} from './indiaSwitchClock.mjs';
import {evaluateAnticoagulantSwitch,getAnticoagulantSwitchCoverage} from './anticoagulantSwitchRules.js';
import {resolveSwitchingSourceProfile} from './switchingSourceProfileGate.js';
import {getAdditionalSwitchCriterion} from './switchingLabelCriteria.js';
const zones=['UTC','Asia/Kolkata','America/New_York','Europe/Berlin','Australia/Lord_Howe'];
function zone(tz,fn){const old=process.env.TZ;process.env.TZ=tz;try{return fn();}finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}}
const base={region:'INDIA',indication:'NVAF',age:68,crcl:72,currentAnticoagulant:'Warfarin',newAnticoagulant:'Apixaban',productName:'Eliquis',productPresentation:'5 mg film-coated tablet',productIdentityVerified:true,sourceRevisionVerified:true,indicationMappingVerified:true,inr:1.9,inrDate:'2026-12-14',inrTime:'00:15',lastDoseDate:'2026-12-13',lastDoseTime:'20:00',switchDate:'2026-12-14',switchTime:'01:00',followUpDate:'2026-12-15',followUpTime:'09:00',now:'2026-12-13T19:00:00Z',today:'2026-12-14'};
const run=i=>evaluateAnticoagulantSwitch({...i,sourceProfile:resolveSwitchingSourceProfile(i,matrix)});
for(const tz of zones)test(`Indian civil date and INR chronology are invariant on ${tz}`,()=>zone(tz,()=>{
 assert.equal(indiaCivilDate(new Date(base.now)),'2026-12-14');
 assert.equal(indiaClinicalTimestamp('2026-12-14','00:15').toISOString(),'2026-12-13T18:45:00.000Z');
 const r=run(base);assert.equal(r.ruleCode,'INDIA_ELIQUIS_VKA_INR_MET');assert.equal(r.inrChronologyVerified,true);assert.equal(r.followUpChronologyVerified,true);
 assert.equal(run({...base,inr:2}).status,'BLOCK_AND_CLINICIAN_REVIEW');
 for(const p of [{today:'2026-12-13'},{inrTime:'00:45'},{switchTime:'00:29'},{inrDate:'2026-02-30'}])assert.equal(run({...base,...p}).status,'MANUAL_REVIEW_REQUIRED');
 assert.deepEqual(run({...base,now:'2026-12-14T00:30:00+05:30'}),r);assert.deepEqual(run({...base,now:'2026-12-14T00:30:00'}),r);
}));
test('Strict India date parser rejects overflow, invalid dates and missing fields',()=>{for(const [d,t] of [['2026-02-29','00:00'],['2026-04-31','00:00'],['2026-01-01','24:00'],['2026-01-01','03:60'],['2026-01-01','3:00'],['not-date','01:00'],['1969-12-31','01:00']])assert.equal(indiaClinicalTimestamp(d,t),null);assert.ok(indiaClinicalTimestamp('2028-02-29','00:00'));});
test('All 56 Indian directions × 4 focused diagnoses have host-invariant reviewed dispositions',()=>{
 const rows=getAnticoagulantSwitchCoverage('INDIA');assert.equal(rows.length,56);let comparisons=0;
 for(const {from,to} of rows)for(const indication of ['NVAF','DVT','PE','LVT']){
  const criterion=getAdditionalSwitchCriterion('INDIA',from,to), product=criterion?.product;
  const i={...base,currentAnticoagulant:from,newAnticoagulant:to,indication,productName:product?.brand||'Eliquis',productPresentation:product?`${product.strengths[0]} mg ${product.form||'tablet'}`:'5 mg film-coated tablet',confirmedSourceSchedule:true,confirmedLastSourceDose:true,ufhInfusionStopConfirmed:true,nextDoseDate:base.switchDate,nextDoseTime:base.switchTime};
  const expected=zone('Asia/Kolkata',()=>run(i));
  for(const tz of zones){assert.deepEqual(zone(tz,()=>run(i)),expected);comparisons++;}
  assert.notEqual(expected.actionable,true);assert.notEqual(expected.automatedPrescribing,true);
  if(indication==='LVT')assert.notEqual(expected.status,'REVIEW_REQUIRED');
 }
 assert.equal(comparisons,1120);
});
