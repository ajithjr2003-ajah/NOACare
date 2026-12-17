import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeNoacInteractions} from './medicationInteractionChecker.js';
import {evaluateNoacDoseCandidate} from './noacDoseCandidateEngine.js';
const oral=name=>({name,route:'Oral',routeConfirmed:true});
const run=(drug,name,extra={})=>analyzeNoacInteractions({anticoagulant:drug,regulatoryRegion:'INDIA',crcl:70,indication:'NVAF',medicationReconciliationStatus:'COMPLETE',medications:[oral(name)],...extra});
const find=(r,code)=>r.alerts.find(a=>a.code===code);
for(const [drug,group,names,high] of [
 ['dabigatran','AFOGATRAN_CONTRAINDICATION',['dronedarone','ketoconazole','ciclosporin','itraconazole'],true],
 ['dabigatran','AFOGATRAN_NOT_RECOMMENDED',['tacrolimus','ritonavir'],true],
 ['dabigatran','AFOGATRAN_INDUCER_AVOID',['rifampicin','carbamazepine','phenytoin'],true],
 ['dabigatran','AFOGATRAN_EXPOSURE_REVIEW',['verapamil','amiodarone','quinidine','clarithromycin','ticagrelor','posaconazole'],false],
 ['edoxaban','SUPEXA_DISCORDANT_PGP',['ritonavir','azithromycin','clarithromycin','itraconazole','diltiazem'],true],
 ['edoxaban','SUPEXA_REDUCTION_REVIEW',['cyclosporine','dronedarone','erythromycin','ketoconazole'],false],
 ['edoxaban','SUPEXA_NO_EXTRA_REDUCTION',['quinidine','verapamil','amiodarone'],false],
 ['edoxaban','SUPEXA_INDUCER_CAUTION',['rifampicin','phenytoin','carbamazepine','phenobarbital'],true]]){
 test(group,()=>{for(const name of names){const r=run(drug,name),a=find(r,'INDIA_'+group+'_REFERENCE');assert.ok(a,JSON.stringify(r));assert.equal(a.severity,high?'high':'review');assert.equal(a.labelDisposition,undefined);assert.equal(r.screeningCompleted,false);assert.equal(a.evidence.verificationStatus,'primary_label_checked');assert.match(a.evidence.note,/Documentary/);assert.match(a.evidence.url,drug==='dabigatran'?/torrentpharma/:/zuventus/);}});
}
test('unknown or topical route does not assert systemic high priority',()=>{for(const medication of [{name:'ketoconazole'},{name:'ketoconazole',route:'Topical',routeConfirmed:true},{name:'ketoconazole',route:'Oral',routeConfirmed:false}]){const r=run('dabigatran','',{medications:[medication]});assert.equal(find(r,'INDIA_AFOGATRAN_CONTRAINDICATION_REFERENCE').severity,'review');assert.equal(r.screeningCompleted,false);}});
test('verified fixed combination only',()=>{const code='INDIA_AFOGATRAN_CONTRAINDICATION_REFERENCE';const med={name:'HCV product',route:'Oral',routeConfirmed:true,ingredients:['glecaprevir','pibrentasvir'],ingredientResolutionStatus:'resolved'};assert.equal(find(run('dabigatran','',{medications:[med]}),code).severity,'high');assert.ok(!find(run('dabigatran','glecaprevir'),code));assert.ok(!find(run('dabigatran','',{medications:[{...med,ingredientResolutionStatus:'unresolved'}]}),code));});
test('no substring, cross-drug or foreign leakage',()=>{for(const region of ['USA','EU'])for(const drug of ['dabigatran','edoxaban'])assert.ok(!run(drug,'dronedarone',{regulatoryRegion:region}).alerts.some(a=>/^INDIA_(AFOGATRAN|SUPEXA)_/.test(a.code)));for(const drug of ['apixaban','rivaroxaban'])assert.ok(!run(drug,'dronedarone').alerts.some(a=>/^INDIA_(AFOGATRAN|SUPEXA)_/.test(a.code)));assert.ok(!find(run('dabigatran','dronedarone-like'),'INDIA_AFOGATRAN_CONTRAINDICATION_REFERENCE'));});
test('multiple interactions do not release the dose',()=>{for(const drug of ['dabigatran','edoxaban']){const medications=[oral('dronedarone'),oral('verapamil')];const r=run(drug,'',{medications});assert.equal(r.screeningCompleted,false);assert.ok(r.alerts.filter(a=>/^INDIA_(AFOGATRAN|SUPEXA)_/.test(a.code)).length>=2);const dose=evaluateNoacDoseCandidate({region:'INDIA',drug,patient:{age:70,sex:'male',weight:75},clinicalInfo:{indication:'NVAF',activeMajorBleeding:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',pregnancy:'No'},laboratoryVitals:{crcl:75,serumCreatinine:1.1,activeBleeding:'No',liverDisease:'No',cirrhosis:'No'},medications,medicationReconciliationStatus:'COMPLETE',additionalSafety:{severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No',indiaProduct:{profile:drug==='dabigatran'?'AFOGATRAN':'SUPEXA_OD_INDIA_PI',currentLabelAndAuthorizationConfirmed:true}}});assert.equal(dose.candidate,null);}});
