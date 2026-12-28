import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateAllIndiaHybridNoacs} from '../src/components/indiaHybridAdaptiveEngine.mjs';
const base={patient:{age:68,sex:'male',weight:72,height:172},clinicalInfo:{indication:'EXTENDED_VTE',mechanicalValve:'No',rheumaticMitralStenosis:'No',activeMajorBleeding:'No',pregnancy:'No',treatmentPhase:'EXTENDED',currentAnticoagulant:'None'},laboratoryVitals:{serumCreatinineRaw:1,serumCreatinineUnit:'mg/dL',serumCreatinine:1,crcl:72,renalFunctionStability:'STABLE',renalReplacementStatus:'NONE',activeBleeding:'No',hepaticDiseaseWithCoagulopathy:'No',childPughCategory:'A'},medicationReconciliationStatus:'EMPTY_CONFIRMED',medications:[]};
const evalCase = fields => evaluateAllIndiaHybridNoacs({...base,clinicalInfo:{...base.clinicalInfo,...fields}});
const card=(r,d)=>r.cards.find(c=>c.drug===d);
const hold=(r,d)=>{assert.equal(card(r,d).dose,null);assert.equal(card(r,d).frequency,null)};
const prior={priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6,extendedVteRecurrenceRisk:'STANDARD'};
for(const indication of ['EXTENDED_VTE','DVT','PE']){
 for(const [label,fields] of Object.entries({missing:{},unknown:{priorVteTreatmentCompleted:'Unknown',completedTreatmentMonths:''},negative:{priorVteTreatmentCompleted:'No',completedTreatmentMonths:6},short:{priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:5.99},missingDuration:{priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:''}})){
  test(indication+' '+label+' holds apixaban and rivaroxaban',()=>{const r=evalCase({indication,extendedVteRecurrenceRisk:'STANDARD',...fields});hold(r,'Apixaban');hold(r,'Rivaroxaban');hold(r,'Edoxaban');if(['missing','unknown','negative'].includes(label))hold(r,'Dabigatran');});
 }
}
test('confirmed extended course allows only previously supported candidates',()=>{const r=evalCase(prior);assert.equal(card(r,'Apixaban').status,'EVIDENCE_SUPPORTED');assert.equal(card(r,'Rivaroxaban').status,'EVIDENCE_SUPPORTED');assert.equal(card(r,'Dabigatran').status,'EVIDENCE_SUPPORTED');hold(r,'Edoxaban');});
test('unknown extended duration and completion generate distinct digest',()=>{const rs=[{},prior,{...prior,completedTreatmentMonths:5},{...prior,priorVteTreatmentCompleted:'No'}].map(evalCase);assert.equal(new Set(rs.map(r=>r.inputDigest)).size,4);});
test('missing prerequisites requested in follow-up questionnaire',()=>{const ids=evalCase({}).adaptiveQuestionnaire.questions.map(q=>q.id);assert.ok(ids.includes('Q_EXTENDED_VTE_PRIOR_COMPLETION'));assert.ok(ids.includes('Q_EXTENDED_VTE_PRIOR_MONTHS'));assert.ok(ids.includes('Q_EXTENDED_VTE_RISK'));});
for(const indication of ['DVT','PE'])for(const days of ['',4,5])test(indication+' lead-in '+JSON.stringify(days),()=>{const r=evalCase({indication,treatmentPhase:'INITIAL',initialParenteralDays:days});if(days===5)assert.equal(card(r,'Dabigatran').status,'EVIDENCE_SUPPORTED');else hold(r,'Dabigatran');hold(r,'Edoxaban');if(indication==='PE')hold(r,'Rivaroxaban');});
test('active bleeding preserved',()=>{const r=evaluateAllIndiaHybridNoacs({...base,clinicalInfo:{...base.clinicalInfo,...prior,activeMajorBleeding:'Yes'}});for(const c of r.cards)hold(r,c.drug)});
