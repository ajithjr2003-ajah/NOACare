import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalSwitchAgent,getAdditionalSwitchCriterion} from './switchingLabelCriteria.js';
import {supportsOralToOralPlan} from './warfarinToNoacPlanReview.js';
import {normalizeSwitchPlanRegion,requiresSourceSwitchPresentation,buildSubmittedSwitchPlan} from './switchPlanPresentation.mjs';
const agents=['Apixaban','Rivaroxaban','Dabigatran','Edoxaban','Warfarin','UFH','LMWH','Fondaparinux'];
const contexts=[];
for(const region of ['INDIA','USA','EU']) for(const currentAnticoagulant of agents) for(const target of agents) for(const indication of ['NVAF','DVT','PE','LVT']) for(const isSwitching of ['Yes','No']) contexts.push({region,currentAnticoagulant,target,indication,isSwitching});
const inputs=Object.freeze({currentBrand:'Recorded source',targetBrand:'Recorded target',targetPresentation:'Recorded strength',confirmed:false,followUpDate:'2026-12-15'});
const data={inputs,confirmed:true,currentDose:'recorded dose',currentFrequency:'recorded frequency',productName:'Verified product',productPresentation:'Verified strength'};
const expectedSide=c=>c.isSwitching==='Yes'&&supportsOralToOralPlan(c.region,canonicalSwitchAgent(c.currentAnticoagulant),canonicalSwitchAgent(c.target),c.indication)&&getAdditionalSwitchCriterion(c.region,canonicalSwitchAgent(c.currentAnticoagulant),c.target)?.verifySide==='source';
for(const region of ['INDIA','USA','EU']) test(`${region} presentation binding matches prior component across every pair and indication`,()=>{
  let sourceCount=0;
  for(const c of contexts.filter(x=>x.region===region)){
    const source=expectedSide(c);if(source)sourceCount++;
    assert.equal(requiresSourceSwitchPresentation(c),source);
    const out=buildSubmittedSwitchPlan({...c,...data});
    assert.deepEqual(out,{...inputs,confirmed:true,currentDose:data.currentDose,currentFrequency:data.currentFrequency,currentBrand:source?data.productName:inputs.currentBrand,targetBrand:source?inputs.targetBrand:data.productName,targetPresentation:source?inputs.targetPresentation:data.productPresentation});
  }
  if(region==='INDIA') assert.equal(sourceCount,0); else assert.ok(sourceCount>0,`${region} source-side coverage missing`);
});
test('region aliases preserve original normalization',()=>{for(const [raw,want] of [['india','INDIA'],[' IN ','INDIA'],['us','USA'],['United States','USA'],['eea','EU'],['European Union','EU'],['Australia','AUSTRALIA'],[null,'']])assert.equal(normalizeSwitchPlanRegion(raw),want);});
test('malformed product text never becomes a verified plan presentation',()=>{for(const bad of [null,42,{},['Eliquis'],true]){const out=buildSubmittedSwitchPlan({region:'INDIA',currentAnticoagulant:'Warfarin',target:'Apixaban',indication:'NVAF',isSwitching:'Yes',...data,productName:bad,productPresentation:bad});assert.equal(out.targetBrand,'');assert.equal(out.targetPresentation,'');}});
test('edited context recalculates plan; no input mutation or stale confirmation substitution',()=>{const c=contexts.find(x=>expectedSide(x));assert.ok(c);const a=buildSubmittedSwitchPlan({...c,...data});const b=buildSubmittedSwitchPlan({...c,...data,indication:'LVT',confirmed:false});assert.equal(a.currentBrand,data.productName);assert.equal(b.currentBrand,inputs.currentBrand);assert.equal(b.targetBrand,data.productName);assert.equal(b.confirmed,false);assert.equal(inputs.currentBrand,'Recorded source');assert.equal(inputs.confirmed,false);});
