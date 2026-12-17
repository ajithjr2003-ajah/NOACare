// Evidence/engineering closure accounting, NOT clinical completeness or release.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {indiaClinicalCoverage} from '../src/components/indiaClinicalCoverage.mjs';
import {focusedTherapeuticRows} from '../src/components/indiaFocusedScope98.mjs';
import {indiaIntegratedReview108} from '../src/components/indiaIntegratedReview108.mjs';
const out=process.argv[2];fs.mkdirSync(out,{recursive:true});
const rows=focusedTherapeuticRows(indiaClinicalCoverage('INDIA').rows);
const states={};for(const r of rows){states[r.state]=(states[r.state]||0)+1;assert.equal(r.clinicalReleaseVerified,false);assert.equal(r.actionable,false);assert.equal(r.candidate,null);}
assert.equal(rows.length,56);assert.equal(new Set(rows.map(r=>r.product)).size,8);assert.equal(states.SPECIALIST_ONLY,8);
const ddi=JSON.parse(fs.readFileSync(path.join(out,'DDI106-summary.json'),'utf8'));
const sw=JSON.parse(fs.readFileSync(path.join(out,'Switch107-summary.json'),'utf8'));
assert.equal(ddi.executed,3888);assert.equal(ddi.screening.INCOMPLETE,3825);assert.equal(ddi.screening.COMPLETED,63);assert.equal(sw.indicationScopes,224);assert.equal(sw.directions,56);assert.equal(sw.automaticOrders,0);
const empty=indiaIntegratedReview108({region:'India'});assert.equal(empty.rows.length,5);assert.equal(empty.currentWorkflowRecorded,false);assert.equal(empty.actionable,false);
const summary={stage:108,indianProductProfiles:8,focusedDoseScopes:56,doseInventoryStates:states,ddiAccounting:ddi.screening,switchingDirections:sw.directions,switchingIndicationScopes:sw.indicationScopes,supplementarySwitchComparisons:sw.newDocumentaryIndicationScopes,riskEngines:['CHA2DS2-VASc','CHA2DS2-VA','HAS-BLED','VTE-BLEED'],supplementaryPEPrognosis:'sPESI',clinicalRelease:'NOT_AUTHORIZED',databaseApply:'LOCKED',phase1ClinicalCompletion:'NOT_ESTABLISHED',remaining:['Independent product and therapeutic rule adjudication','Unresolved DDI screens','Unresolved therapeutic transitions','Independent score and dose accuracy validation','Authenticated pre-commercial workflow validation']};
fs.writeFileSync(path.join(out,'Phase1-108-dose-inventory.json'),JSON.stringify(rows,null,2));fs.writeFileSync(path.join(out,'Phase1-108-summary.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify(summary));
