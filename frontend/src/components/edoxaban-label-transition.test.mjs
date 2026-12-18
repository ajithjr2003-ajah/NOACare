import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAnticoagulantSwitch as evaluate } from './anticoagulantSwitchRules.js';
for (const region of ['USA','EU']) {
  for (const [currentAnticoagulant,newAnticoagulant] of [['Edoxaban','Warfarin'],['Edoxaban','Apixaban'],['Edoxaban','LMWH'],['Apixaban','Edoxaban'],['UFH','Edoxaban']]) {
    test(`${region}: ${currentAnticoagulant} to ${newAnticoagulant} documentary only`,()=>{
      const result=evaluate({region,currentAnticoagulant,newAnticoagulant,age:65,indication:'NVAF'});
      assert.equal(result.status,'MANUAL_REVIEW_REQUIRED');
      assert.ok(['EDOXABAN_LABEL_TRANSITION_REFERENCE','EU_EDOXABAN_REFERENCE_ONLY'].includes(result.ruleCode));
      assert.equal(result.sources.length,1);
      assert.equal(result.dose,undefined);
      assert.equal(result.startTime,undefined);
    });
  }
}
for (const [region,indication] of [['INDIA','NVAF'],['USA','LVT'],['USA','']]) test(`reject ${region} ${indication}`,()=>assert.notEqual(evaluate({region,indication,currentAnticoagulant:'Edoxaban',newAnticoagulant:'Apixaban',age:65}).ruleCode,'EDOXABAN_LABEL_TRANSITION_REFERENCE'));
