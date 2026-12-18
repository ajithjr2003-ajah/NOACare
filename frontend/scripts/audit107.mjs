// Scope-wide management ledger. It measures accounted dispositions, not clinical completion.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {getAnticoagulantSwitchCoverage} from '../src/components/anticoagulantSwitchRules.js';
import {buildIndiaSwitchManagement107 as build} from '../src/components/indiaSwitchManagement107.mjs';
const out=process.argv[2];fs.mkdirSync(out,{recursive:true});
const rows=[];const summary={directions:0,indicationScopes:0,managementDispositions:{},existingDirectionCoverage:{},newDocumentaryDirectionProfiles:0,newDocumentaryIndicationScopes:0,clinicalRelease:'NOT_AUTHORIZED',automaticOrders:0};
const coverage=getAnticoagulantSwitchCoverage('INDIA');
for(const item of coverage){summary.directions++;summary.existingDirectionCoverage[item.coverage]=(summary.existingDirectionCoverage[item.coverage]||0)+1;
 for(const indication of ['NVAF','DVT','PE','LVT']){
  const m={isSwitching:'Yes',currentAnticoagulant:item.from,newAnticoagulant:item.to};
  const result=build({region:'INDIA',clinicalInfo:{indication},medicationDetails:m});
  assert.equal(result.actionable,false);assert.equal(result.automatedPrescribing,false);assert.equal(result.candidate,null);
  const productScope=[];
  for(const [drug,brand,scope] of [['Dabigatran','Dablexa',['NVAF','DVT','PE']],['Rivaroxaban','Bayer Xarelto',['NVAF','DVT']]]){
   const fromEligible=item.to===drug&&['Warfarin','LMWH','UFH'].includes(item.from);
   const toEligible=item.from===drug&&['LMWH','UFH',...(drug==='Dabigatran'?['Warfarin']:[])].includes(item.to);
   if(scope.includes(indication)&&(fromEligible||toEligible))productScope.push(brand);
  }
  summary.newDocumentaryIndicationScopes+=productScope.length;
  if(indication==='NVAF')summary.newDocumentaryDirectionProfiles+=productScope.length;
  summary.indicationScopes++;summary.managementDispositions[result.disposition]=(summary.managementDispositions[result.disposition]||0)+1;
  rows.push({from:item.from,to:item.to,indication,existingDirectionCoverage:item.coverage,existingSourceRequirement:item.sourceRequirement,additionalProductFieldComparison:productScope,management:result});
 }
}
assert.equal(summary.directions,56);assert.equal(summary.indicationScopes,224);assert.equal(summary.newDocumentaryDirectionProfiles,11);assert.equal(summary.newDocumentaryIndicationScopes,28);assert.equal(summary.managementDispositions.SPECIALIST_REVIEW,56);
fs.writeFileSync(path.join(out,'Switch107-ledger.json'),JSON.stringify(rows,null,2));fs.writeFileSync(path.join(out,'Switch107-summary.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify(summary));
