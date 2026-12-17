import assert from "node:assert/strict";
import { evaluateApixaban } from "./apixabanRules.js";
import { evaluateDabigatranRules } from "./dabigatranRules.js";
import { evaluateRivaroxabanRules } from "./rivaroxabanRules.js";
import { evaluateEdoxabanRules } from "./edoxabanRules.js";

const apixBase = { indication:"NVAF", age:65, weightKg:75, crcl:80, serumCreatinineMgDl:1, childPughClass:"A", medications:["metformin"], medicationReconciliationStatus:"COMPLETE", unresolvedMedicationCount:0, activePathologicalBleeding:"No", severeHypersensitivity:"No", hepaticCoagulopathyWithBleedingRisk:"No", mechanicalHeartValve:"No", triplePositiveAPS:"No", pregnancy:"No", breastfeeding:"No" };
const apix = (bleeding) => evaluateApixaban({...apixBase, activePathologicalBleeding:bleeding}, {labelProfile:"PFIZER_INDIA_PI",region:"INDIA"});
const dabBase = {region:"USA", indication:"NVAF", age:65, crcl:60, medications:["metformin"]};
const dabi = (bleeding) => evaluateDabigatranRules({...dabBase, activeBleeding:bleeding});
const rivaBase = {region:"USA", indication:"NVAF", age:65, crcl:70, liverDisease:"No", cirrhosis:"No", concomitantMedications:["metformin"]};
const riva = (bleeding) => evaluateRivaroxabanRules({...rivaBase, activeBleeding:bleeding});
const edoBase = {region:"USA", indication:"NVAF", age:65, crcl:70, weight:70, concomitantMedications:["metformin"]};
const edo = (bleeding) => evaluateEdoxabanRules({...edoBase, activeBleeding:bleeding});
const hasFlag = (r,c) => (r.flags||[]).some(f=>f.code===c);
const noDose = r => { assert.equal(r.dose??null,null); assert.equal(r.doseGenerated??false,false); assert.equal(r.doseRecommendation??null,null); };
for (const [name,run,missingCode,blockCode] of [["Apixaban",apix,null,null],["Dabigatran",dabi,"BLEEDING_STATUS_MISSING","ACTIVE_PATHOLOGICAL_BLEEDING"],["Rivaroxaban",riva,"BLEEDING_STATUS_MISSING","ACTIVE_BLEEDING"],["Edoxaban",edo,"BLEEDING_STATUS_MISSING","ACTIVE_PATHOLOGICAL_BLEEDING"]]) {
 const unknown=run(undefined); noDose(unknown);
 if(name==="Apixaban") { assert.match(unknown.warnings.join(" "),/activePathologicalBleeding/i); }
 else { assert.ok(hasFlag(unknown,missingCode),`${name}: missing status flag`); }
 const positive=run("Yes"); noDose(positive);
 if(name==="Apixaban") { assert.equal(positive.status,"CONTRAINDICATED"); assert.match(positive.warnings.join(" "),/active clinically significant/i); }
 else { assert.ok(hasFlag(positive,blockCode),`${name}: active bleeding block`); assert.ok(["BLOCK_AND_CLINICIAN_REVIEW","ADULT_ASSESSMENT_BLOCKED_SPECIALIST_REVIEW"].includes(positive.status),`${name}: block status ${positive.status}`); }
 const negative=run("No");
 if(name==="Apixaban") assert.ok(!negative.warnings.some(w=>/activePathologicalBleeding/i.test(w)));
 else { assert.ok(!hasFlag(negative,missingCode),`${name}: explicit No should clear unknown flag`); assert.ok(!hasFlag(negative,blockCode),`${name}: explicit No should not block`); }
}
console.log("PASS: all four drug modules gate unknown, positive and explicit negative active-bleeding values.");
