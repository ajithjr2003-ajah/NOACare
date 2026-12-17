// Deterministic release-adjudication worklist from synthetic coverage ledgers.
// Never imports patient records, accepts signoffs, or enables clinical rules.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {indiaClinicalCoverage} from '../src/components/indiaClinicalCoverage.mjs';
import {focusedTherapeuticRows} from '../src/components/indiaFocusedScope98.mjs';
const out=process.argv[2];
const read=name=>JSON.parse(fs.readFileSync(path.join(out,name),'utf8'));
const write=(name,value)=>fs.writeFileSync(path.join(out,name),JSON.stringify(value,null,2)+'\n');
const dose=focusedTherapeuticRows(indiaClinicalCoverage('INDIA').rows);
const ddi=read('DDI106-management-ledger.json');
const coverage=read('DDI94-case-ledger.json');
const switching=read('Switch107-ledger.json');
const key=r=>JSON.stringify([r.audit,r.profile,r.drug,r.indication,r.crcl,r.route,r.ingredient??r.management?.name]);
const byCase=new Map(coverage.map(r=>[key(r),r]));
assert.equal(byCase.size,3888);assert.equal(ddi.length,3888);assert.equal(switching.length,224);assert.equal(dose.length,56);
const group=new Map();
for(const row of ddi){
 const source=byCase.get(key(row));assert.ok(source,key(row));
 assert.equal(row.screeningStatus,source.screeningStatus);
 const m=row.management;
 const gkey=JSON.stringify([row.profile,row.drug,source.ingredient,row.indication,row.route]);
 if(!group.has(gkey))group.set(gkey,{profile:row.profile,drug:row.drug,ingredient:source.ingredient,indication:row.indication,route:row.route,rows:[]});
 group.get(gkey).rows.push({audit:row.audit,crcl:row.crcl,screeningStatus:row.screeningStatus,priority:m?.priority??null,coverageIssues:source.coverageIssues,disposition:source.disposition,findings:m?.indianFindings??[],foreignReference:m?.foreignReference??null,exactProductEvidence:m?.productEvidence110??null,support:source.support,actions:m?.actions??[]});
}
const groups=[...group.values()].map((r,i)=>({...r,id:`DDI109-${String(i+1).padStart(4,'0')}`,state:r.rows.some(x=>x.screeningStatus!=='COMPLETED')?'INCOMPLETE_REVIEW_REQUIRED':'CONFIGURED_REVIEW_ONLY',clinicalRelease:'NOT_AUTHORIZED',reviewerDecision:null}));
assert.equal(groups.reduce((a,r)=>a+r.rows.length,0),3888);
const worklist={stage:109,clinicalRelease:'NOT_AUTHORIZED',databaseApply:'LOCKED',patientRecords:0,activationAllowed:false,
 instructions:'For independent clinical adjudication only. Each group retains its original audit cases and CrCl strata. Overlapping audit populations must not be counted as unique clinical interactions. Review current exact-product PI, regulator permission and source applicability; signoff outside the application. These files cannot activate a rule.',
 dose:dose.map(r=>({...r,reviewerDecision:null})),ddi:groups,
 switching:switching.map((r,i)=>({...r,id:`SW109-${String(i+1).padStart(3,'0')}`,reviewerDecision:null})),
 risk:['CHA2DS2-VASc','CHA2DS2-VA','HAS-BLED','VTE-BLEED','sPESI'].map(score=>({score,state:'INDEPENDENT_VALIDATION_PENDING',reviewerDecision:null})),
 reviewFields:['reviewer name and clinical role','institution','review date','exact product and current approved PI revision','source URL/page/section and document fingerprint','specific indication and phase','adjudicated disposition and rationale','contradictory evidence resolution','independent boundary-case expected outcomes','second review and release approval']};
const states={};for(const row of dose)states[row.state]=(states[row.state]||0)+1;
assert.equal(states.CONFIGURED_SCOPE_REVIEW,10);assert.equal(states.EVIDENCE_HOLD,34);assert.equal(states.SPECIALIST_ONLY,8);
const summary={stage:109,clinicalRelease:'NOT_AUTHORIZED',databaseApply:'LOCKED',doseInventoryStates:states,doseScopes:56,ddiAuditRows:3888,ddiReviewGroups:groups.length,ddiGroupsWithIncompleteRows:groups.filter(r=>r.state==='INCOMPLETE_REVIEW_REQUIRED').length,ddiIncompleteRows:ddi.filter(r=>r.screeningStatus==='INCOMPLETE').length,switchingScopes:224,riskReviewItems:5,phase1ClinicalCompletion:'NOT_ESTABLISHED',newTherapeuticRegimens:0};
assert.equal(summary.ddiIncompleteRows,3825);write('Adjudication109-worklist.json',worklist);write('Adjudication109-summary.json',summary);
console.log(JSON.stringify(summary));
