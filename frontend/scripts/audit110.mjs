import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {analyzeNoacInteractions} from '../src/components/medicationInteractionChecker.js';
const out=process.argv[2];
const read=name=>JSON.parse(fs.readFileSync(path.join(out,name),'utf8'));
const write=(name,value)=>fs.writeFileSync(path.join(out,name),JSON.stringify(value,null,2)+'\n');
const baseline=read('DDI106-management-ledger.json');
const reviewed=baseline.filter(row=>['PFIZER_INDIA_PI','RIVAXA','DABLEXA','SUPEXA_OD_INDIA_PI'].includes(row.profile)&&row.management?.productEvidence110).map(row=>({audit:row.audit,drug:row.drug,profile:row.profile,indication:row.indication,crcl:row.crcl,route:row.route,ingredient:row.management.ingredient,screeningStatus:row.screeningStatus,evidence:row.management.productEvidence110}));
assert.equal(baseline.length,3888);assert.ok(reviewed.length>0);
for(const row of reviewed){assert.equal(row.evidence.referenceOnly,true);assert.equal(row.evidence.actionable,false);assert.equal(row.evidence.independentReviewRequired,true);}
const profiles={PFIZER_INDIA_PI:'apixaban',RIVAXA:'rivaroxaban',DABLEXA:'dabigatran',SUPEXA_OD_INDIA_PI:'edoxaban'};
const names=['ketoconazole','itraconazole','voriconazole','posaconazole','ritonavir','rifampicin','carbamazepine','phenytoin','phenobarbital',"St John's wort",'amiodarone','clarithromycin','diltiazem','fluconazole','naproxen','quinidine','verapamil','atenolol','famotidine','digoxin','activated charcoal','dronedarone','erythromycin','midazolam','atorvastatin','omeprazole','cyclosporine','ticagrelor','diclofenac','azithromycin','aspirin'];
const injectables=['abciximab','eptifibatide','tirofiban','alteplase','reteplase','tenecteplase','streptokinase','urokinase'];
const rows=[];
for(const [profile,drug] of Object.entries(profiles))for(const [ingredient,route] of [...names.map(x=>[x,'Oral']),...injectables.map(x=>[x,'Intravenous'])])for(const indication of ['NVAF','DVT','PE'])for(const crcl of [25,30,30.01,40,49.99,50,70]){
 const result=analyzeNoacInteractions({anticoagulant:drug,regulatoryRegion:'INDIA',indication,crcl,medicationReconciliationStatus:'COMPLETE',medications:[{name:ingredient,route,routeConfirmed:true}],indiaProduct:{profile,currentLabelAndAuthorizationConfirmed:['PFIZER_INDIA_PI','RIVAXA'].includes(profile)}});
 const row=result.managementReview.rows[0];assert.equal(result.managementReview.clinicalClearance,false);assert.equal(result.managementReview.actionable,false);
 if(injectables.includes(ingredient)){assert.equal(row.priority,'HIGH_PRIORITY_REVIEW');assert.equal(result.screeningCompleted,false);}
 if(row.productEvidence110){assert.equal(row.productEvidence110.actionable,false);assert.equal(row.productEvidence110.referenceOnly,true);}
 rows.push({profile,drug,ingredient,route,indication,crcl,screeningStatus:result.screeningStatus,priority:row.priority,evidence:row.productEvidence110,clinicalClearance:false});
}
const count=(items,key)=>items.reduce((a,r)=>(a[r[key]]=(a[r[key]]||0)+1,a),{});
const evidenceRows=rows.filter(r=>r.evidence);const pairCount=new Set(evidenceRows.map(r=>JSON.stringify([r.profile,r.ingredient,r.route]))).size;
const summary={stage:110,clinicalRelease:'NOT_AUTHORIZED',databaseApply:'LOCKED',originalAuditRows:baseline.length,originalRowsWithNewEvidence:reviewed.length,expandedCases:rows.length,expandedCasesWithExactProductEvidence:evidenceRows.length,distinctProductIngredientRoutePairs:pairCount,evidenceCasesByProduct:count(evidenceRows,'profile'),intravenousReviewCases:rows.filter(r=>r.route==='Intravenous').length,originalScreening:count(baseline,'screeningStatus'),newAuthorizedRegimens:0};
assert.equal(summary.originalScreening.INCOMPLETE,3825);assert.equal(summary.originalScreening.COMPLETED,63);
write('ProductDdi110-summary.json',summary);write('ProductDdi110-existing-audit-evidence.json',reviewed);write('ProductDdi110-expanded-ledger.json',rows);console.log(JSON.stringify(summary));
