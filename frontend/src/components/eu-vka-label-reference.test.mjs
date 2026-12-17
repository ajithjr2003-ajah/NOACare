import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAnticoagulantSwitch as evaluate } from './anticoagulantSwitchRules.js';
const base = {currentAnticoagulant:'Warfarin',region:'EU',age:65,indication:'NVAF'};
for (const [drug, indication, criterion] of [['Apixaban','NVAF','below 2.0'],['Dabigatran','DVT','below 2.0'],['Rivaroxaban','NVAF','at or below 3.0'],['Rivaroxaban','PE','at or below 2.5'],['Rivaroxaban','DVT','at or below 2.5']]) {
  test(`${drug} ${indication} reference`, () => {
    const r = evaluate({...base,newAnticoagulant:drug,indication});
    assert.equal(r.ruleCode,'EU_VKA_LABEL_REFERENCE_ONLY');
    assert.equal(r.status,'MANUAL_REVIEW_REQUIRED');
    assert.ok(r.message.includes(criterion));
    assert.equal(r.dose,undefined);
    assert.equal(r.startTime,undefined);
    assert.ok(r.sources[0].url.startsWith('https://www.ema.europa.eu/'));
  });
}
for (const [name, override] of [['India',{region:'INDIA'}],['USA',{region:'USA'}],['missing indication',{indication:undefined}],['LVT',{indication:'LVT'}],['child',{age:17}],['same drug',{currentAnticoagulant:'Apixaban'}],['other source',{currentAnticoagulant:'LMWH'}]]) {
  test(`${name} does not inherit reference`, () => {
    assert.notEqual(evaluate({...base,newAnticoagulant:'Apixaban',...override}).ruleCode,'EU_VKA_LABEL_REFERENCE_ONLY');
  });
}
