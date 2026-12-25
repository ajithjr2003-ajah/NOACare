import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeNoacInteractions} from '../src/components/medicationInteractionChecker.js';

const med=(name,changes={})=>({name,genericName:name,ingredients:[name],ingredientResolutionStatus:'resolved',route:'Oral',routeConfirmed:true,...changes});
const screen=(medications,overrides={})=>analyzeNoacInteractions({anticoagulant:'Dabigatran',regulatoryRegion:'INDIA',indication:'NVAF',crcl:65,medications,medicationReconciliationStatus:'COMPLETE',...overrides});
const primary=r=>r.alerts.filter(a=>a.code==='INDIA94_STUDIED_PK_OBSERVATION'&&a.evidenceRefs.some(e=>e.sourceId.startsWith('IN-DABLEXA-2024-PK-')||e.sourceId.startsWith('IN-AFOGATRAN-2026-PK-')));
const held=r=>{assert.ok(r.coverageIssues.includes('INDIA_LABEL_CONFIRMATION_REQUIRED'));assert.ok(r.coverageIssues.includes('MEDICINE_NOT_CLASSIFIED'));};
for(const name of ['digoxin','atorvastatin']){
 for(const indication of ['NVAF','DVT','PE'])for(const crcl of [25,45,65,100]){
  test(name+' '+indication+' CrCl '+crcl+' remains review-only with both Indian sources',()=>{
   const r=screen([med(name)],{indication,crcl});held(r);
   const a=primary(r);assert.equal(a.length,1);
   assert.equal(a[0].code,'INDIA94_STUDIED_PK_OBSERVATION');
   assert.equal(a[0].severity,'review');
   assert.equal(a[0].evidenceRefs.length,3);
   assert.match(a[0].explanation,/does not establish patient-specific safety or dosing/);
   assert.match(a[0].action,/No automatic dose change/);
   if(name==='digoxin')assert.match(a[0].action,/digoxin monitoring/);
  });
 }
 for(const [kind,changes] of [
  ['unknown route',{routeConfirmed:false}],['nonoral',{route:'Topical'}],
  ['unresolved identity',{ingredientResolutionStatus:'unresolved'}],
  ['conflicting identity',{activeIngredient:'ketoconazole'}],
  ['conflicting embedded identity',{ingredients:[{name,genericName:'ketoconazole'}]}],
  ['multiple ingredients',{ingredients:[name,'aspirin']}],['missing generic',{genericName:''}]
 ])test(name+' '+kind+' cannot claim primary studied-pair evidence',()=>assert.equal(primary(screen([med(name,changes)])).length,0));
 for(const [kind,overrides] of [
  ['unreconciled',{medicationReconciliationStatus:'INCOMPLETE'}],
  ['non-Indian',{regulatoryRegion:'EU'}],['off-scope',{indication:'LVT'}],
  ['different NOAC',{anticoagulant:'Edoxaban'}]
 ])test(name+' '+kind+' does not claim Indian dabigatran pair evidence',()=>assert.equal(primary(screen([med(name)],overrides)).length,0));
}
test('multiple studied pairs still require combined review',()=>{
 const r=screen([med('digoxin'),med('atorvastatin')]);held(r);assert.equal(primary(r).length,2);
 assert.ok(r.alerts.some(a=>a.code==='INDIA_COMBINED_INTERACTION_REVIEW'));
});
test('diclofenac retains pharmacodynamic bleeding warning, not PK clearance',()=>{
 const r=screen([med('diclofenac')]);assert.equal(primary(r).length,0);
 assert.ok(r.alerts.some(a=>a.code==='NSAID_BLEEDING_RISK'&&a.severity==='warning'));
});
test('studied pair never suppresses concurrent inhibitor, NSAID, duplicate or reconciliation hold',()=>{
 const r=screen([med('digoxin'),med('digoxin'),med('ketoconazole'),med('diclofenac')]);held(r);
 assert.ok(r.coverageIssues.includes('DUPLICATE_MEDICATION_INGREDIENT'));
 assert.ok(r.alerts.some(a=>a.medicine==='ketoconazole'&&['review','warning','high','block','critical'].includes(a.severity)));
 assert.ok(r.alerts.some(a=>a.code==='NSAID_BLEEDING_RISK'));
});
