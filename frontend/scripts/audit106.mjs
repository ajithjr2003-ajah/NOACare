// Replay both existing audit denominators without altering the original DDI counts.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {analyzeNoacInteractions} from '../src/components/medicationInteractionChecker.js';
const out=process.argv[2];
const baseline=JSON.parse(fs.readFileSync(path.join(out,'DDI94-case-ledger.json'),'utf8'));
const summary={executed:0,priorities:{},foreignReferenceRows:0,indianFindingRows:0,screening:{},clinicalRelease:'NOT_AUTHORIZED'};
const results=[];
for(const row of baseline){
 const r=analyzeNoacInteractions({anticoagulant:row.drug,regulatoryRegion:'INDIA',indication:row.indication,crcl:row.crcl,medicationReconciliationStatus:'COMPLETE',medications:[{name:row.ingredient,route:row.route,routeConfirmed:row.route!=='Unknown'}],indiaProduct:{profile:row.profile,currentLabelAndAuthorizationConfirmed:row.configured}});
 const m=r.managementReview;assert.equal(m.rows.length,1);assert.equal(m.actionable,false);assert.equal(m.clinicalClearance,false);assert.equal(r.screeningStatus,row.screeningStatus);assert.deepEqual(m.coverageIssues,row.coverageIssues);
 const result=m.rows[0];if(!result.systemicExposureConfirmed)assert.equal(result.foreignReference,null);
 summary.executed++;summary.priorities[result.priority]=(summary.priorities[result.priority]||0)+1;summary.screening[r.screeningStatus]=(summary.screening[r.screeningStatus]||0)+1;summary.foreignReferenceRows+=Number(Boolean(result.foreignReference));summary.indianFindingRows+=Number(Boolean(result.indianFindings.length));
 results.push({audit:row.audit,drug:row.drug,profile:row.profile,indication:row.indication,crcl:row.crcl,route:row.route,screeningStatus:r.screeningStatus,management:result,clinicalClearance:false});
}
assert.equal(summary.executed,3888);assert.equal(summary.screening.INCOMPLETE,3825);assert.equal(summary.screening.COMPLETED,63);
fs.writeFileSync(path.join(out,'DDI106-management-ledger.json'),JSON.stringify(results,null,2));fs.writeFileSync(path.join(out,'DDI106-summary.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify(summary));
