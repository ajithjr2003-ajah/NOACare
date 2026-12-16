// Full accounting of the two existing audit denominators; no clinical clearance.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {DDI_AUDIT_PROFILES,DDI_AUDIT_MEDICINES} from '../src/components/indiaTherapeuticAdjudication.mjs';
import {analyzeNoacInteractions} from '../src/components/medicationInteractionChecker.js';
import {indiaDdiEvidence94} from '../src/components/indiaDdiEvidence94.mjs';
const out=process.argv[2];fs.mkdirSync(out,{recursive:true});
const named=[...DDI_AUDIT_MEDICINES.filter(m=>m!=='synthetic-unclassified'),'diltiazem','quinidine','itraconazole','sertraline','duloxetine','ibuprofen','omeprazole','atenolol','famotidine','fondaparinux','dalteparin','heparin','ticagrelor','acenocoumarol','synthetic-unclassified'];
const routes={enoxaparin:'Subcutaneous',fondaparinux:'Subcutaneous',dalteparin:'Subcutaneous',heparin:'Intravenous'};
const rows=[];
function add(kind,{drug,profile,configured},ingredient,crcl,indication,route){
 const confirmed=route!=='Unknown';
 const r=analyzeNoacInteractions({anticoagulant:drug,regulatoryRegion:'INDIA',indication,crcl,medicationReconciliationStatus:'COMPLETE',medications:[{name:ingredient,route,routeConfirmed:confirmed}],indiaProduct:{profile,currentLabelAndAuthorizationConfirmed:configured}});
 const support=r.alerts.flatMap(a=>a.code.startsWith('INDIA94_')?[{kind:a.supportingEvidenceDisposition,source:a.evidence}]:a.evidenceRefs.filter(e=>e.sourceId?.startsWith('IN94-')).map(e=>({kind:e.supportingEvidenceDisposition,source:e})));
 const linked=r.alerts.flatMap(a=>a.evidenceRefs.filter(e=>typeof e.url==='string'&&e.url.startsWith('https://')&&['primary_label_checked','manufacturer_web_content_checked','abstract_checked'].includes(e.verificationStatus)).map(e=>({code:a.code,sourceId:e.sourceId,url:e.url})));
 const exposureMatchesAudit=route===(Object.hasOwn(routes,ingredient)?routes[ingredient]:'Oral');
 const disposition=r.screeningCompleted?'CONFIGURED_SCREEN_REVIEW_REQUIRED':ingredient==='synthetic-unclassified'?'UNKNOWN_INGREDIENT_HOLD':!exposureMatchesAudit?'ROUTE_NOT_MATCHED_TO_AUDIT_EXPOSURE':support.some(s=>s.kind==='PAIR_DATA_GAP')?'SUPPORTING_SOURCE_EXPLICIT_DATA_GAP':support.length?'SUPPLEMENTARY_EVIDENCE_REVIEW_REQUIRED':linked.length?'EXISTING_LINKED_EVIDENCE_REVIEW_REQUIRED':'SOURCE_OR_PRODUCT_REVIEW_REQUIRED';
 const next=[...r.coverageIssues];if(!exposureMatchesAudit)next.push('VERIFY_ACTUAL_EXPOSURE');if(support.some(s=>s.kind==='PAIR_DATA_GAP'))next.push('OBTAIN_PAIR_SPECIFIC_EVIDENCE');if(!configured)next.push('VERIFY_PRODUCT_AND_INDEPENDENT_APPROVAL');if(!r.screeningCompleted&&!support.length&&!linked.length)next.push('REVIEW_ADDITIONAL_EVIDENCE');
 rows.push({audit:kind,drug,profile,ingredient,crcl,indication,route,configured,screeningStatus:r.screeningStatus,disposition,coverageIssues:r.coverageIssues,nextActions:[...new Set(next)],support,existingLinkedEvidence:linked,actionable:false,clinicalRelease:'NOT_AUTHORIZED'});
}
for(const p of DDI_AUDIT_PROFILES){for(const i of DDI_AUDIT_MEDICINES)for(const c of [25,40,70])for(const r of ['Oral','Topical','Unknown'])add('historical',p,i,c,'NVAF',r);for(const i of named)for(const c of [25,40,70])for(const ind of ['NVAF','DVT','PE'])add('route_scoped',p,i,c,ind,Object.hasOwn(routes,i)?routes[i]:'Oral');}
assert.equal(rows.length,3888);assert.equal(new Set(rows.map(r=>[r.audit,r.profile,r.ingredient,r.crcl,r.indication,r.route].join('|'))).size,3888);assert.ok(rows.every(r=>r.disposition&&r.actionable===false&&(!r.configured?r.screeningStatus==='INCOMPLETE':true)));assert.ok(rows.filter(r=>r.screeningStatus==='INCOMPLETE').every(r=>r.nextActions.length));
const count=(a,fn)=>Object.fromEntries(Object.entries(Object.groupBy(a,fn)).map(([k,v])=>[k,v.length]));
const summary={};for(const audit of ['historical','route_scoped']){const a=rows.filter(r=>r.audit===audit);summary[audit]={executed:a.length,screening:count(a,r=>r.screeningStatus),dispositions:count(a,r=>r.disposition),supplementaryRows:a.filter(r=>r.support.length).length,explicitPairGapRows:a.filter(r=>r.support.some(s=>s.kind==='PAIR_DATA_GAP')).length,allRowsAccountedFor:a.length,clinicalRelease:'NOT_AUTHORIZED'};}
assert.deepEqual(summary.historical.screening,{INCOMPLETE:1431,COMPLETED:9});assert.deepEqual(summary.route_scoped.screening,{INCOMPLETE:2394,COMPLETED:54});
const pairs=[];for(const drug of ['apixaban','rivaroxaban','dabigatran','edoxaban'])for(const ingredient of named.filter(i=>i!=='synthetic-unclassified')){const result=indiaDdiEvidence94({drug,ingredient,route:Object.hasOwn(routes,ingredient)?routes[ingredient]:'Oral',confirmed:true,indication:'nvaf'});assert.ok(result);pairs.push({drug,ingredient,...result});}assert.equal(pairs.length,132);
fs.writeFileSync(path.join(out,'DDI94-case-ledger.json'),JSON.stringify(rows,null,2));fs.writeFileSync(path.join(out,'DDI94-pair-evidence.json'),JSON.stringify(pairs,null,2));fs.writeFileSync(path.join(out,'DDI94-summary.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify(summary));
