import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAnticoagulantSwitch as evaluate } from './anticoagulantSwitchRules.js';
for (const current of ['Warfarin','Apixaban','Rivaroxaban','Dabigatran','LMWH','Fondaparinux','UFH']) {
  test(`EU ${current} reference only`, () => {
    const r = evaluate({currentAnticoagulant:current,newAnticoagulant:'Edoxaban',region:'EU',age:65});
    assert.equal(r.status,'MANUAL_REVIEW_REQUIRED');
    assert.equal(r.ruleCode,'EU_EDOXABAN_REFERENCE_ONLY');
    assert.equal(r.sources.length,1);
    assert.equal(r.dose,undefined);
    assert.equal(r.startTime,undefined);
  });
}
for (const region of ['INDIA','USA','unknown']) {
  test(`${region} does not inherit EU reference`, () => {
    assert.notEqual(evaluate({currentAnticoagulant:'Apixaban',newAnticoagulant:'Edoxaban',region,age:65}).ruleCode,'EU_EDOXABAN_REFERENCE_ONLY');
  });
}
