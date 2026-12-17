// Separate, clinically plausible exposure audit. Historical 1,440 cases stay unchanged.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {DDI_AUDIT_PROFILES,DDI_AUDIT_MEDICINES} from '../src/components/indiaTherapeuticAdjudication.mjs';
import {analyzeNoacInteractions} from '../src/components/medicationInteractionChecker.js';
const out=process.argv[2];fs.mkdirSync(out,{recursive:true});
const meds=[...DDI_AUDIT_MEDICINES.filter(m=>m!=='synthetic-unclassified'),'diltiazem','quinidine','itraconazole','sertraline','duloxetine','ibuprofen','omeprazole','atenolol','famotidine','fondaparinux','dalteparin','heparin','ticagrelor','acenocoumarol','synthetic-unclassified'];
const routes={enoxaparin:'Subcutaneous',fondaparinux:'Subcutaneous',dalteparin:'Subcutaneous',heparin:'Intravenous'};
const rows=[];
for(const {drug,profile,configured} of DDI_AUDIT_PROFILES)for(const ingredient of meds)for(const crcl of [25,40,70])for(const indication of ['NVAF','DVT','PE']){
 const route=Object.hasOwn(routes,ingredient)?routes[ingredient]:'Oral';
 const result=analyzeNoacInteractions({anticoagulant:drug,regulatoryRegion:'INDIA',indication,crcl,medicationReconciliationStatus:'COMPLETE',medications:[{name:ingredient,route,routeConfirmed:true}],indiaProduct:{profile,currentLabelAndAuthorizationConfirmed:configured}});
 const signals=result.alerts.flatMap(a=>(a.evidenceRefs??[]).filter(e=>typeof e.url==='string'&&/^https:\/\//.test(e.url)&&['primary_label_checked','manufacturer_web_content_checked','abstract_checked'].includes(e.verificationStatus)).map(e=>({code:a.code,sourceId:e.sourceId,url:e.url,status:e.verificationStatus})));
 rows.push({drug,profile,ingredient,route,crcl,indication,configured,screeningStatus:result.screeningStatus,coverageIssues:result.coverageIssues,verifiedLinkSignals:signals,hasVerifiedLinkSignal:signals.length>0,new93:result.alerts.filter(a=>a.code.startsWith('INDIA93_')).map(a=>a.code),actionable:false,clinicalRelease:'NOT_AUTHORIZED'});
}
assert.equal(rows.length,DDI_AUDIT_PROFILES.length*meds.length*9);assert.equal(new Set(rows.map(r=>[r.profile,r.ingredient,r.crcl,r.indication].join('|'))).size,rows.length);assert.ok(rows.every(r=>!r.actionable));assert.ok(rows.every(r=>r.configured||r.screeningStatus==='INCOMPLETE'));
const count=(fn)=>Object.fromEntries(Object.entries(Object.groupBy(rows,fn)).map(([k,v])=>[k,v.length]));
const summary={executed:rows.length,medicines:meds.length,indications:3,screening:count(r=>r.screeningStatus),verifiedLinkSignals:count(r=>r.hasVerifiedLinkSignal),new93:rows.filter(r=>r.new93.length).length,holds:{},scope:'Synthetic named entries with selected plausible routes; not full regimen, product authorization, or clinical safety.'};
for(const row of rows)for(const issue of row.coverageIssues)summary.holds[issue]=(summary.holds[issue]??0)+1;
fs.writeFileSync(path.join(out,'DDI93-route-scoped.json'),JSON.stringify(rows,null,2));fs.writeFileSync(path.join(out,'DDI93-summary.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify(summary));
