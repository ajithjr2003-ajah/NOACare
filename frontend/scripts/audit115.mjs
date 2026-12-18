// One complete 56-scope audit; fictional numerical comparisons are not clearance.
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {indiaClinicalCoverage} from '../src/components/indiaClinicalCoverage.mjs';
import {focusedTherapeuticRows} from '../src/components/indiaFocusedScope98.mjs';
import {predictIndiaSyntheticReference99 as predict} from '../src/components/indiaReferencePrediction99.mjs';
const require=createRequire(import.meta.url);const {verifySynthetic96}=require('../../backend/validation/indiaSubmittedFields97.cjs');
const out=process.argv[2];if(!out)throw Error('Output directory required');fs.mkdirSync(out,{recursive:true});
const expected={PFIZER_INDIA_PI:[5,10,5,10,5,2.5,null],SANOXABAN_DOCUMENT_ONLY:[5,10,5,10,5,2.5,null],RIVAXA:[20,15,20,null,null,10,null],BAYER_XARELTO_INDIA:[20,15,20,null,null,null,null],PRADAXA:[150,null,150,null,150,150,null],DABLEXA:[150,null,150,null,150,150,null],AFOGATRAN:[150,null,null,null,null,null,null],SUPEXA_OD_INDIA_PI:[60,null,60,null,60,60,null]};
const scopes=['NVAF','DVT_INITIAL','DVT_CONTINUATION','PE_INITIAL','PE_CONTINUATION','VTE_EXTENDED','LVT'];
const rows=focusedTherapeuticRows(indiaClinicalCoverage('INDIA').rows);assert.equal(rows.length,56);const results=[];
for(const row of rows){const drug=row.drug[0].toUpperCase()+row.drug.slice(1),direct=['Apixaban','Rivaroxaban'].includes(drug),initial=row.scope.endsWith('_INITIAL'),continuation=row.scope.endsWith('_CONTINUATION'),indication=row.scope.startsWith('DVT')?'DVT':row.scope.startsWith('PE')?'PE':row.scope==='VTE_EXTENDED'?'DVT':row.scope;
 const scope=row.scope==='NVAF'?'NVAF':row.scope==='LVT'?'LVT':direct?(initial?'VTE_INITIAL':continuation?'VTE_CONTINUATION':'VTE_EXTENDED'):(initial?'VTE_INITIAL':continuation?'VTE_AFTER_LEAD_IN':'VTE_RECURRENCE');
 const input={region:'INDIA',product:row.product,drug,scope,indication,treatmentDay:initial?1:continuation?(drug==='Apixaban'?8:22):null,syntheticOnly:true,sourceReviewed:true,safetyReviewed:true,indicationConfirmed:true,medicationReconciliation:'EMPTY_CONFIRMED',otherMedicines:[],renalStable:true,noDialysis:true,hepaticNormal:true,age:68,weight:72,scr:1,sex:'male',crcl:72,activeBleeding:false,majorBleedingLesion:false,otherContraindications:false,noConcurrentAnticoagulant:true,nvafEligibilityVerified:true,vtePhaseReviewed:true,stableVteVerified:true,initialRegimenVerified:true,previousTreatmentVerified:true,sixMonthsCompleted:true,extendedTherapyVerified:true,highRecurrenceRisk:false,leadInVerified:true,leadInDays:5,individualBleedingRiskReviewed:true};
 const r=predict(input),want=expected[row.product][scopes.indexOf(row.scope)];assert.equal(r.reference?.doseMg??null,want,row.id);assert.equal(r.candidate,null);assert.equal(r.actionable,false);assert.equal(r.clinicalRelease,'NOT_AUTHORIZED');assert.equal(row.clinicalReleaseVerified,false);
 const verified=await verifySynthetic96({input,observed:r});assert.equal(verified,want!==null,row.id);
 const blocked=predict({...input,activeBleeding:true});assert.equal(blocked.reference,null);assert.equal(blocked.candidate,null);const forged={...r,candidate:{dose:want}};assert.equal(await verifySynthetic96({input,observed:forged}),false);
 results.push({id:row.id,product:row.product,scope:row.scope,inventoryState:row.state,expectedFictionalMg:want,observedFictionalMg:r.reference?.doseMg??null,frequency:r.reference?.frequency??null,syntheticServerRecomputed:verified,reason:r.reason,source:r.reference?.source??null,remainingReview:row.next,holds:row.holds,independentClinicalReview:'PENDING',clinicalRelease:'NOT_AUTHORIZED'});
}
const states={};for(const r of results)states[r.inventoryState]=(states[r.inventoryState]??0)+1;
const summary={stage:115,scopes:56,products:8,matched:results.length,fictionalReferenceAvailable:results.filter(r=>r.observedFictionalMg!==null).length,fictionalHeld:results.filter(r=>r.observedFictionalMg===null).length,activeBleedingHolds:56,forgedResultRejected:56,inventoryStates:states,clinicalHoldsCleared:0,newAuthorizedRegimens:0,clinicalRelease:'NOT_AUTHORIZED',databaseApply:'LOCKED'};
fs.writeFileSync(path.join(out,'Dose115-scope-review.json'),JSON.stringify(results,null,2));fs.writeFileSync(path.join(out,'Dose115-summary.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify(summary));
