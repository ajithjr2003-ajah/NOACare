import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {auditIndiaDdiCoverage} from '../src/components/indiaTherapeuticAdjudication.mjs';
import {indiaClinicalCoverage} from '../src/components/indiaClinicalCoverage.mjs';
import {getAnticoagulantSwitchCoverage} from '../src/components/anticoagulantSwitchRules.js';
import {analyzeNoacInteractions} from '../src/components/medicationInteractionChecker.js';
const out=process.argv[2];
fs.mkdirSync(out,{recursive:true});
const save=(file,rows)=>{
 fs.writeFileSync(path.join(out,file+'.json'),JSON.stringify(rows,null,2));
 const keys=Object.keys(rows[0]);
 const quote=x=>'"'+String(typeof x==='object'?JSON.stringify(x):x??'').replaceAll('"','""')+'"';
 fs.writeFileSync(path.join(out,file+'.csv'),[keys,...rows.map(r=>keys.map(k=>r[k]))].map(row=>row.map(quote).join(',')).join('\r\n'));
};
const key=r=>[r.drug,r.profile,r.ingredient,r.crcl,r.route].join('|');
const prior=new Map(JSON.parse(fs.readFileSync(process.argv[3],'utf8')).rows.map(r=>[key(r),r]));
const rows=auditIndiaDdiCoverage().rows;
assert.equal(prior.size,1440);assert.equal(new Set(rows.map(key)).size,1440);
const ddi=rows.map(row=>{
 const old=prior.get(key(row));
 assert.equal(row.screeningStatus,old.screeningStatus);
 const r=analyzeNoacInteractions({anticoagulant:row.drug,regulatoryRegion:'INDIA',indication:'NVAF',crcl:row.crcl,medicationReconciliationStatus:'COMPLETE',medications:[{name:row.ingredient,route:row.route,routeConfirmed:row.route!=='Unknown'}],indiaProduct:{profile:row.profile,currentLabelAndAuthorizationConfirmed:row.configured}});
 const evidence=r.alerts.filter(a=>!['INDIA_LABEL_CONFIRMATION_REQUIRED','INDIA_PRODUCT_MEDICINE_REVIEW_REQUIRED','MEDICINE_NOT_CLASSIFIED','INDIA_DOCUMENTARY_PRODUCT_REVIEW_REQUIRED','CRCL_MISSING'].includes(a.code)&&a.evidenceRefs?.length);
 const added=evidence.filter(a=>a.code.startsWith('IN_BAYER89_')).map(a=>a.code);
 return {...row,previous:old.screeningStatus,productHold:!row.configured,routeVerification:row.route!=='Oral'||row.ingredient==='enoxaparin',newFindings:added,routeIssueCodes:r.coverageIssues.filter(c=>c.startsWith('INDIA_EXPOSURE_ROUTE_')),update92Findings:evidence.filter(a=>a.code.startsWith('INDIA92_DABLEXA_')).map(a=>a.code),
 evidenceStatus:evidence.length?'CITED_SIGNAL_ONLY':'NO_SPECIFIC_CITED_SIGNAL',unclassified:r.coverageIssues.includes('MEDICINE_NOT_CLASSIFIED'),
 next:r.screeningCompleted?'Review regimen':row.route!=='Oral'||row.ingredient==='enoxaparin'?'Reconcile exposure and actual route before applying systemic evidence':!row.configured?'Verify exact insert and adjudicate selected product pair':'Check product disposition and remaining holds',
 detail:r.alerts.map(({code,severity,explanation,action,evidenceRefs})=>({code,severity,explanation,action,evidenceRefs}))};
});
save('DDI',ddi);
const coverage=indiaClinicalCoverage('INDIA');assert.equal(coverage.rows.length,112);assert.equal(coverage.databaseApply,'LOCKED');
save('Indications',coverage.rows.map(x=>({...x,update89:x.product!=='BAYER_XARELTO_INDIA'?'Retained scope':(['NVAF','DVT_INITIAL','DVT_CONTINUATION','HIP','KNEE'].includes(x.scope)?'Synthetic calculation only':x.scope==='CARDIOVERSION'?'Synthetic initiation/continuation fields only':'No new calculation')})));
const sw=getAnticoagulantSwitchCoverage('India');
assert.equal(new Set(sw.map(x=>x.from+'>'+x.to)).size,56);
assert.ok(sw.every(x=>!x.automaticDose&&!x.automaticStartTime&&!x.bridgingInstruction));
save('Switching',sw.map(x=>({...x,bayer89:x.to==='Rivaroxaban'&&['Warfarin','UFH','LMWH'].includes(x.from)?'NVAF/DVT synthetic chronology only, 15/20 mg section 4.2':'No new Bayer rule',next:x.coverage==='MANUAL_REVIEW_REQUIRED'?'Institutional protocol and independent review required':'Verify exact product, indication, timing and overlap. Partial criteria only.'})));
for(const flag of ['screeningStatus','productHold','routeVerification','evidenceStatus','unclassified'])console.log(flag,Object.fromEntries(Object.entries(Object.groupBy(ddi,r=>r[flag])).map(([k,v])=>[k,v.length])));
console.log('New Bayer signals',ddi.filter(x=>x.newFindings.length).length,'non-route',ddi.filter(x=>x.newFindings.some(c=>c!=='IN_BAYER89_ROUTE')).length);
console.log('No automatic transitions. Database apply locked. No clinical release.');
