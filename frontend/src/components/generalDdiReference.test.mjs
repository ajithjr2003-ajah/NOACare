import test from 'node:test';
import assert from 'node:assert/strict';
import {lookupGeneralDdi, referenceMedicine, REFERENCE_NOACS, REFERENCE_MEDICINES} from './generalDdiReference.mjs';
const pair=(drug,name,route='unknown')=>lookupGeneralDdi(drug,[{name,route}]).pairs[0];
const has=(p,code)=>p.findings.some(f=>f.code===code);
for(const drug of REFERENCE_NOACS){
 test(`${drug}: antiplatelet bleeding alert`,()=>assert.ok(has(pair(drug,'aspirin'),'ANTIPLATELET_BLEEDING_RISK')));
 test(`${drug}: NSAID bleeding alert`,()=>assert.ok(has(pair(drug,'ibuprofen'),'NSAID_BLEEDING_RISK')));
 test(`${drug}: SSRI alert`,()=>assert.ok(has(pair(drug,'sertraline'),'SSRI_SNRI_BLEEDING_RISK')));
 test(`${drug}: anticoagulant overlap`,()=>assert.ok(has(pair(drug,'unfractionated heparin','intravenous'),'ANTICOAGULANT_OVERLAP')));
 test(`${drug}: unknown medicine is never clearance`,()=>assert.equal(pair(drug,'unknownsyntheticingredient').status,'NOT_CLASSIFIED'));
 test(`${drug}: selected NOAC checked as potential overlap`,()=>assert.ok(has(pair(drug,drug),'ANTICOAGULANT_OVERLAP')));
}
test('strong combined inhibitor and inducer warnings',()=>{assert.ok(has(pair('Apixaban','ketoconazole'),'APIXABAN_STRONG_DUAL_INHIBITOR'));assert.ok(has(pair('Rivaroxaban','rifampicin'),'RIVAROXABAN_STRONG_DUAL_INDUCER'));});
test('Dablexa conflict retained as documentary only',()=>assert.ok(has(pair('Dabigatran','ketoconazole','oral'),'INDIA92_DABLEXA_CONTRAINDICATION_CONFLICT')));
test('Supexa discordant source retained',()=>assert.ok(has(pair('Edoxaban','diltiazem'),'INDIA_SUPEXA_DISCORDANT_PGP_REFERENCE')));
test('Bayer source scoped to 15/20 mg',()=>{const f=pair('Rivaroxaban','fluconazole','oral').findings.find(x=>x.code.startsWith('REFERENCE_BAYER'));assert.match(f.title,/15\/20 mg/);});
test('unknown and topical routes never establish systemic exposure',()=>{for(const r of ['unknown','topical']) assert.equal(pair('Apixaban','ketoconazole',r).routeLimited,true);});
test('incompatible heparin oral route retained as conflict',()=>assert.equal(pair('Rivaroxaban','heparin','oral').routeConflict,true));
test('duplicate alias rejected',()=>assert.throws(()=>lookupGeneralDdi('Apixaban',[{name:'aspirin',route:'oral'},{name:'acetylsalicylic acid',route:'oral'}])));
test('invalid inputs rejected',()=>{for(const n of ['',123,'123','aspirin+clopidogrel']) assert.throws(()=>referenceMedicine(n));assert.throws(()=>referenceMedicine('aspirin','fake'));assert.throws(()=>lookupGeneralDdi('Warfarin',[{name:'aspirin'}]));assert.throws(()=>lookupGeneralDdi('Apixaban',[]));});
test('results reference-only and per-pair, no dose or clearance',()=>{const r=lookupGeneralDdi('Apixaban',[{name:'aspirin'},{name:'unknownsyntheticingredient'}]);assert.equal(r.actionable,false);assert.equal(r.referenceOnly,true);assert.equal(r.screeningCompleted,false);assert.equal(r.requiresClinicianApproval,true);assert.equal(r.pairs.length,2);assert.ok(!('dose' in r));assert.ok(r.pairs.every(p=>!('dose' in p)));assert.ok(r.pairs[0].findings.some(f=>f.evidenceRefs.length));});
test('inventory smoke: every displayed medicine with all four NOACs',()=>{for(const drug of REFERENCE_NOACS) for(const name of REFERENCE_MEDICINES) assert.ok(['NOT_CLASSIFIED','POTENTIAL_REFERENCE_FINDINGS'].includes(pair(drug,name).status));});
