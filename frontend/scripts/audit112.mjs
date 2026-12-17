// Synthetic score review cases: expected values are calculated from published point definitions,
// not copied from the engine. No patient information or independent clinical approval.
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {indiaRiskReview} from '../src/components/indiaRiskReview.mjs';
const out=process.argv[2];if(!out)throw Error('Usage: audit112.mjs output-directory');mkdirSync(out,{recursive:true});
const rows=[];
const yn=v=>v?'Yes':'No';
const bits=(n,k)=>Array.from({length:k},(_,i)=>Boolean(n&(1<<i)));
const references={cha2ds2vasc:'Indian consensus AF: https://pmc.ncbi.nlm.nih.gov/articles/PMC4688441/',cha2ds2va:'ESC 2024 AF Table 10: https://doi.org/10.1093/eurheartj/ehae176',hasbled:'Pisters 2010: https://doi.org/10.1378/chest.10-0134',vteBleed:'Klok 2016: https://doi.org/10.1183/13993003.00280-2016',spesi:'ESC 2019 PE Table 7: https://doi.org/10.1093/eurheartj/ehz405; AHA/ACC 2026 PE Table 6: https://doi.org/10.1016/j.jacc.2025.11.005'};
function add(key,patient,clinical,labs,medication,expected,scenario){
 const actual=indiaRiskReview(patient,clinical,labs,medication).find(r=>r.key===key)?.result;
 assert.ok(actual,key);assert.equal(actual.score,expected,`${key}: ${scenario}`);assert.equal(actual.complete,expected!==null);
 rows.push({id:`R112-${String(rows.length+1).padStart(4,'0')}`,key,scenario,patient,clinical,labs,medication,expected,observed:actual.score,observedStatus:actual.status,reason:actual.reason??null,source:references[key],reviewerDecision:'PENDING_INDEPENDENT_REVIEW',reviewerComments:''});
}
const af={indication:'NVAF',mechanicalValve:'No',rheumaticMitralStenosis:'No',activeMajorBleeding:'No',strokeHistory:'No',heartFailure:'No',hypertension:'No',diabetes:'No',vascularDisease:'No',indiaEscHeartFailure:'No',indiaEscHypertension:'No',indiaEscVascularDisease:'No'};
for(const age of [64,65,74,75])for(const sex of ['male','female'])for(let mask=0;mask<32;mask++){
 const v=bits(mask,5),[hf,htn,dm,stroke,vasc]=v;const p={age,sex,sbp:120};const c={...af,heartFailure:yn(hf),hypertension:yn(htn),diabetes:yn(dm),strokeHistory:yn(stroke),vascularDisease:yn(vasc),indiaEscHeartFailure:yn(hf),indiaEscHypertension:yn(htn),indiaEscVascularDisease:yn(vasc)};
 const score=v.reduce((sum,on,i)=>sum+(on?(i===3?2:1):0),age>=75?2:age>=65?1:0);add('cha2ds2vasc',p,c,{}, {},score+(sex==='female'?1:0),'component/age boundary');add('cha2ds2va',p,c,{}, {},score,'component/age boundary; ESC definitions confirmed separately');
}
for(const age of [65,66])for(const bp of [160,160.1])for(const currentAnticoagulant of ['Warfarin','Apixaban','Rivaroxaban','Dabigatran','Edoxaban'])for(let mask=0;mask<128;mask++){
 const v=bits(mask,7);const fields=['hasbledRenal','hasbledLiver','hasbledStroke','hasbledBleeding','hasbledLabileINR','hasbledDrugs','hasbledAlcohol'];const c={...af,strokeHistory:'Yes',currentAnticoagulant,...Object.fromEntries(fields.map((f,i)=>[f,yn(v[i])]))};
 const expected=v.reduce((s,x,i)=>s+(x&&(i!==4||currentAnticoagulant==='Warfarin')?1:0),(age>65?1:0)+(bp>160?1:0));add('hasbled',{age,sex:'male',sbp:bp},c,{}, {},expected,'component/age/BP/anticoagulant boundary');
}
const stable={indication:'DVT',currentAnticoagulant:'Apixaban',treatmentStatus:'Already on NOAC',activeMajorBleeding:'No',indiaVteStableAfter30Days:'Yes',indiaVteBaselineCrClConfirmed:'Yes'};
for(const indication of ['DVT','PE'])for(const sex of ['male','female'])for(let mask=0;mask<64;mask++){
 const [cancer,htn,anemia,bleed,older,renal]=bits(mask,6);const p={age:older?60:59,sex,sbp:htn?140:139.999,heartRate:80};const c={...stable,indication,activeCancer:yn(cancer),indiaPeCancerHistory:yn(cancer),anemia:yn(anemia),bleedingHistory:yn(bleed),indiaVteBaselineCrCl:renal?'59.999':'60'};
 add('vteBleed',p,c,{systolic:180},{},(cancer?2:0)+(sex==='male'&&htn?1:0)+[anemia,bleed,older,renal].filter(Boolean).length*1.5,'stable VTE baseline components, later BP deliberately different');
}
for(let mask=0;mask<64;mask++){
 const [older,cancer,cardio,fast,lowBP,lowO2]=bits(mask,6);const p={age:older?81:80,sex:'male',sbp:lowBP?99:100,heartRate:fast?110:109};const oxygenSaturation=lowO2?89:90;const c={indication:'PE',indiaPePresentationConfirmed:'Yes',indiaPePresentationBinding:JSON.stringify([p.age,p.sbp,p.heartRate,oxygenSaturation]),indiaPeCancerHistory:yn(cancer),chronicCardiopulmonary:yn(cardio),activeCancer:'No',oxygenSaturation};
 add('spesi',p,c,{}, {},bits(mask,6).filter(Boolean).length,'verified acute presentation');add('spesi',{...p,heartRate:p.heartRate+1},c,{}, {},null,'stale measurement attestation');
}
const p={age:60,sex:'male',sbp:120,heartRate:80};const c={...stable,activeCancer:'No',anemia:'No',bleedingHistory:'No',indiaVteBaselineCrCl:'60'};
for(const [change,label] of [[{activeMajorBleeding:'Yes'},'active bleeding'],[{activeMajorBleeding:'Unknown'},'unknown bleeding'],[{currentAnticoagulant:'None'},'no current agent'],[{treatmentStatus:'Newly diagnosed'},'new diagnosis'],[{treatmentStatus:'Switching anticoagulant'},'transition'],[{indiaVteStableAfter30Days:'Unknown'},'unconfirmed stability']])add('vteBleed',p,{...c,...change},{},{},null,label);
add('vteBleed',p,c,{activeBleeding:'Yes'},{},null,'lab bleeding');add('vteBleed',p,c,{}, {currentAnticoagulant:'Warfarin'},null,'conflicting current agent');
const counts={};for(const r of rows)counts[r.key]=(counts[r.key]??0)+1;
const summary={stage:112,syntheticCases:rows.length,counts,heldCases:rows.filter(r=>r.expected===null).length,softwareComparisonsPassed:rows.length,independentlyReviewed:0,clinicalRelease:'NOT_AUTHORIZED',databaseApply:'LOCKED',newTherapeuticRegimens:0};
writeFileSync(join(out,'Risk112-summary.json'),JSON.stringify(summary,null,2)+'\n');writeFileSync(join(out,'Risk112-review-cases.json'),JSON.stringify(rows,null,2)+'\n');
const quote=v=>'"'+String(v==null?'':typeof v==='object'?JSON.stringify(v):v).replaceAll('"','""')+'"';const columns=Object.keys(rows[0]);writeFileSync(join(out,'Risk112-review-cases.csv'),columns.map(quote).join(',')+'\n'+rows.map(r=>columns.map(k=>quote(r[k])).join(',')).join('\n')+'\n');console.log(JSON.stringify(summary));
