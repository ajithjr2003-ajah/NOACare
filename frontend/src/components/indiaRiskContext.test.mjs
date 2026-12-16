import test from 'node:test';
import assert from 'node:assert/strict';
import {indiaAfStrokeRisk,indiaPeRisk,indiaVteRiskContext,indiaCancerConflict,indiaVteBaselineRenal,pePresentationBinding} from './indiaRiskContext.mjs';
const af={indication:'NVAF',mechanicalValve:'No',rheumaticMitralStenosis:'No',heartFailure:'No',hypertension:'No',diabetes:'No',strokeHistory:'No',vascularDisease:'No'};
const pe={indication:'PE',treatmentStatus:'Already on NOAC',currentAnticoagulant:'Apixaban',activeMajorBleeding:'No',indiaPePresentationConfirmed:'Yes',activeCancer:'No',indiaPeCancerHistory:'No',chronicCardiopulmonary:'No',indiaVteStableAfter30Days:'Yes',indiaVteBaselineCrCl:'60',indiaVteBaselineCrClConfirmed:'Yes'};
const present=(f,a,b,h,o)=>indiaPeRisk({...f,indiaPePresentationBinding:pePresentationBinding(a,b,h,o)},a,b,h,o);
const stable={score:1.5,status:'Low',complete:true,components:{age60OrOlder:1.5}};
test('India NVAF score retains original components and age boundaries',()=>{assert.equal(indiaAfStrokeRisk(af,75,'female').score,3);assert.equal(indiaAfStrokeRisk(af,65,'male').score,1);});
test('valve status unknown or positive holds NVAF interpretation',()=>{for(const f of ['mechanicalValve','rheumaticMitralStenosis'])for(const v of ['Yes','Unknown',undefined])assert.equal(indiaAfStrokeRisk({...af,[f]:v},75,'male').score,null);});
test('AF score not extrapolated to VTE or LVT',()=>{for(const indication of ['PE','DVT','LVT'])assert.equal(indiaAfStrokeRisk({...af,indication},75,'male').complete,false);});
test('PE cancer history is separate from active cancer',()=>{const past={...pe,indiaPeCancerHistory:'Yes'};assert.equal(present(past,60,120,80,95).score,1);assert.equal(present({...pe,indiaPeCancerHistory:undefined},60,120,80,95).complete,false);});
test('contradictory active cancer and negative history hold both PE scores',()=>{const f={...pe,activeCancer:'Yes'};assert.equal(indiaCancerConflict(f),true);assert.equal(present(f,60,120,80,95).score,null);assert.equal(indiaVteRiskContext(f,stable).score,null);});
test('sPESI exact boundaries',()=>{assert.equal(present(pe,80,100,109,90).score,0);assert.equal(present(pe,81,99,110,89).score,4);});
test('missing and implausible presentation values fail closed',()=>{for(const args of [[60,0,80,95],[60,120,0,95],[60,120,80,0],[60,120,80,101],[60.5,120,80,95],[121,120,80,95],[60,null,80,95]])assert.equal(present(pe,...args).score,null);});
test('VTE-BLEED held without stable after-day-30 confirmation',()=>{for(const v of ['No','Unknown',undefined,true])assert.equal(indiaVteRiskContext({...pe,indiaVteStableAfter30Days:v},stable).score,null);});
test('VTE-BLEED stable score preserved, not applied to LVT',()=>{assert.equal(indiaVteRiskContext(pe,stable).score,1.5);assert.equal(indiaVteRiskContext({...pe,indication:'LVT'},stable).score,null);assert.equal(indiaVteRiskContext(pe,{complete:false}).score,null);});

test('baseline renal evidence uses exact unrounded boundary and rejects unknown or out-of-scope values',()=>{for(const [value,expected] of [['30','Yes'],['59.999','Yes'],['60','No'],['29.99',null],['',null],['1e2',null],['251',null]])assert.equal(indiaVteBaselineRenal({...pe,indiaVteBaselineCrCl:value}),expected);assert.equal(indiaVteBaselineRenal({...pe,indiaVteBaselineCrClConfirmed:'Unknown'}),null);});
test('new diagnosis cannot be labelled stable and missing baseline renal evidence holds risk score',()=>{assert.equal(indiaVteRiskContext({...pe,treatmentStatus:'Newly diagnosed'},stable).score,null);assert.equal(indiaVteRiskContext({...pe,indiaVteBaselineCrCl:''},stable).score,null);});
