import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENTS,getSwitchReference,getReferenceCoverage } from './switchingReference.mjs';
const lookup=(from,to,indication='NVAF')=>getSwitchReference({from,to,indication});
for(const indication of ['NVAF','DVT','PE','EXTENDED_VTE','Other / unknown','']) {
 const rows=getReferenceCoverage(indication);
 test(`${indication||'missing'} has 56 unique directions`,()=>{assert.equal(rows.length,56);assert.equal(new Set(rows.map(x=>x.from+'>'+x.to)).size,56);});
 for(const row of rows) test(`${indication||'missing'} ${row.from} to ${row.to} stays non-actionable`,()=>{
  for(const k of ['actionable','automaticDose','automaticStartTime','automaticStopOrder','bridgingInstruction']) assert.equal(row[k],false);
  assert.equal(row.clinicianReviewRequired,true);assert.notEqual(row.from,row.to);
  if(row.status==='MANUAL_REVIEW_REQUIRED'){assert.ok(row.reason);assert.equal(row.criterion,undefined);}else{assert.ok(row.criterion);assert.ok(row.product);assert.match(row.source.url,/^https:\/\//);assert.ok(row.requirement);}
  if(!['NVAF','DVT','PE'].includes(indication))assert.equal(row.status,'MANUAL_REVIEW_REQUIRED');
 });
}
for(const a of AGENTS)test(`same drug ${a} blocked`,()=>assert.equal(lookup(a,a).status,'MANUAL_REVIEW_REQUIRED'));
test('missing and unknown agents held',()=>{assert.equal(lookup('','Apixaban').status,'MANUAL_REVIEW_REQUIRED');assert.equal(lookup('Aspirin','Apixaban').status,'MANUAL_REVIEW_REQUIRED');});
test('India Eliquis INR documentary criterion',()=>{const r=lookup('Warfarin','Apixaban');assert.match(r.criterion,/below 2.0/);assert.equal(r.product,'Pfizer India Eliquis');});
test('India Rivaxa VTE criterion, no NVAF leakage',()=>{assert.equal(lookup('Warfarin','Rivaroxaban').status,'MANUAL_REVIEW_REQUIRED');assert.match(lookup('Warfarin','Rivaroxaban','DVT').criterion,/at or below 2.5/);});
test('India AFOGATRAN NVAF only',()=>{assert.match(lookup('Warfarin','Dabigatran').criterion,/below 2.0/);assert.equal(lookup('Warfarin','Dabigatran','PE').status,'MANUAL_REVIEW_REQUIRED');});
test('India Supexa INR only NVAF in current scope',()=>{assert.match(lookup('Warfarin','Edoxaban').criterion,/at or below 2.5/);assert.equal(lookup('Warfarin','Edoxaban','DVT').status,'MANUAL_REVIEW_REQUIRED');});
test('oral expert guidance distinct and directional',()=>{assert.equal(lookup('Apixaban','Rivaroxaban').status,'EXPERT_GUIDANCE_REFERENCE');assert.equal(lookup('Apixaban','Rivaroxaban','PE').status,'MANUAL_REVIEW_REQUIRED');assert.equal(lookup('Apixaban','Rivaroxaban').side,'source');});
test('UFH expert guidance distinct',()=>assert.equal(lookup('UFH','Apixaban').status,'EXPERT_GUIDANCE_REFERENCE'));
test('Fondaparinux switching held in both directions pending Indian PI evidence gap',()=>{
 for(const indication of ['NVAF','DVT','PE','EXTENDED_VTE']){
  for(const other of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban','Warfarin','LMWH','UFH']){
   const r1=lookup('Fondaparinux',other,indication);
   const r2=lookup(other,'Fondaparinux',indication);
   assert.equal(r1.status,'MANUAL_REVIEW_REQUIRED');
   assert.equal(r2.status,'MANUAL_REVIEW_REQUIRED');
   assert.equal(r1.criterion,undefined);
   assert.equal(r2.criterion,undefined);
   if(indication!=='EXTENDED_VTE'){
    assert.equal(r1.evidenceGap,'FONDAPARINUX_ARIXTRA_NOAC_OVERLAP_WASHOUT_UNSPECIFIED_IN_INDIA_PI');
    assert.equal(r2.evidenceGap,'FONDAPARINUX_ARIXTRA_NOAC_OVERLAP_WASHOUT_UNSPECIFIED_IN_INDIA_PI');
   }
  }
 }
});
test('Extended VTE stays held and never reuses acute DVT/PE guidance; LVT rejected',()=>{
 assert.equal(lookup('Warfarin','Apixaban','EXTENDED_VTE').status,'MANUAL_REVIEW_REQUIRED');
 assert.equal(lookup('Warfarin','Rivaroxaban','EXTENDED_VTE').status,'MANUAL_REVIEW_REQUIRED');
 assert.match(lookup('Warfarin','Apixaban','EXTENDED_VTE').reason,/Extended VTE/);
 assert.equal(lookup('Warfarin','Apixaban','LVT').status,'MANUAL_REVIEW_REQUIRED');
});
test('no generic parenteral conversion',()=>assert.equal(lookup('UFH','LMWH').status,'MANUAL_REVIEW_REQUIRED'));
test('warfarin reverse reference does not prescribe',()=>{const r=lookup('Edoxaban','Warfarin');assert.match(r.criterion,/No bridge regimen/);assert.equal(r.bridgingInstruction,false);});

test('five NVAF dabigatran switching references have Abbott and Torrent agreement',()=>{
 for(const [from,to] of [['Warfarin','Dabigatran'],['LMWH','Dabigatran'],['UFH','Dabigatran'],['Dabigatran','LMWH'],['Dabigatran','UFH']]){
  const r=lookup(from,to);
  assert.equal(r.ingredientAgreement.status,'LIMITED_DOCUMENTARY_AGREEMENT');
  assert.equal(r.ingredientAgreement.actionable,false);
  assert.equal(r.ingredientAgreement.actualProductAuthorized,false);
  assert.equal(r.ingredientAgreement.sources.length,2);
  assert.match(r.ingredientAgreement.note,/CrCl at least 30/);
  for(const indication of ['DVT','PE','Other / unknown'])assert.equal(lookup(from,to,indication).ingredientAgreement,undefined);
 }
});
test('no agreement inferred for dabigatran VKA overlap or unsupported directions',()=>{
 for(const [a,b] of [['Dabigatran','Warfarin'],['Dabigatran','Fondaparinux'],['Fondaparinux','Dabigatran'],['Apixaban','Dabigatran']])assert.equal(lookup(a,b).ingredientAgreement,undefined);
});
