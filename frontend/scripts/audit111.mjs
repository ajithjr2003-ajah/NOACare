import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {analyzeNoacInteractions} from '../src/components/medicationInteractionChecker.js';
const out=process.argv[2],baseline=JSON.parse(fs.readFileSync(path.join(out,'DDI106-management-ledger.json'),'utf8'));
const profiles={AFOGATRAN:'dabigatran',BAYER_XARELTO_INDIA:'rivaroxaban'};
const existing=baseline.filter(r=>Object.hasOwn(profiles,r.profile)&&r.management.productEvidence110);
const names=['ketoconazole','itraconazole','voriconazole','posaconazole','ritonavir','rifampicin','carbamazepine','phenytoin','phenobarbital',"St John's wort",'amiodarone','clarithromycin','fluconazole','naproxen','quinidine','verapamil','digoxin','dronedarone','erythromycin','midazolam','atorvastatin','omeprazole','cyclosporine','ticagrelor','tacrolimus','aspirin','warfarin','clopidogrel','ranitidine','synthetic-unclassified'];
const rows=[];
for(const [profile,drug] of Object.entries(profiles))for(const [ingredient,route] of [...names.map(x=>[x,'Oral']),['enoxaparin','Subcutaneous'],['ketoconazole','Topical']])for(const indication of ['NVAF','DVT','PE'])for(const crcl of [25,30,30.01,40,49.99,50,70]){
 const result=analyzeNoacInteractions({anticoagulant:drug,regulatoryRegion:'INDIA',indication,crcl,medicationReconciliationStatus:'COMPLETE',medications:[{name:ingredient,route,routeConfirmed:true}],indiaProduct:{profile,currentLabelAndAuthorizationConfirmed:false}});
 const row=result.managementReview.rows[0];assert.equal(result.screeningCompleted,false);assert.equal(result.managementReview.clinicalClearance,false);assert.equal(result.managementReview.actionable,false);
 if(route==='Topical'||ingredient==='synthetic-unclassified')assert.equal(row.productEvidence110,null);
 if(row.productEvidence110){assert.equal(row.productEvidence110.actionable,false);assert.equal(row.productEvidence110.referenceOnly,true);}
 rows.push({profile,drug,ingredient,route,indication,crcl,screeningStatus:result.screeningStatus,priority:row.priority,evidence:row.productEvidence110,clinicalClearance:false});
}
const count=(items,key)=>items.reduce((a,r)=>(a[r[key]]=(a[r[key]]||0)+1,a),{});const evidence=rows.filter(r=>r.evidence);
const summary={stage:111,clinicalRelease:'NOT_AUTHORIZED',databaseApply:'LOCKED',originalAuditRows:baseline.length,originalRowsWithAdditionalExactProductEvidence:existing.length,expandedCases:rows.length,expandedCasesWithExactProductEvidence:evidence.length,distinctProductIngredientRoutePairs:new Set(evidence.map(r=>JSON.stringify([r.profile,r.ingredient,r.route]))).size,evidenceCasesByProduct:count(evidence,'profile'),originalScreening:count(baseline,'screeningStatus'),newAuthorizedRegimens:0};assert.deepEqual(summary.originalScreening,{INCOMPLETE:3825,COMPLETED:63});
for(const [name,value] of [['ProductDdi111-summary.json',summary],['ProductDdi111-existing.json',existing],['ProductDdi111-expanded.json',rows]])fs.writeFileSync(path.join(out,name),JSON.stringify(value,null,2)+'\n');console.log(JSON.stringify(summary));
