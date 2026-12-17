import test from 'node:test';
import assert from 'node:assert/strict';
import {assessBleedingReference as assess,HAS_FIELDS,VTE_FIELDS,STROKE_FIELDS,ANTICOAGULANTS,COMPONENT_NAMES,SOURCES,vteInputIssues} from './bleedingRiskReference.mjs';
const af={method:'hasbled',activeBleeding:'No',afConfirmed:'Yes',currentAnticoagulant:'Apixaban',age:'65',sbp:'160',...Object.fromEntries(HAS_FIELDS.map(([k])=>[k,'No']))};
const vte={method:'vte',activeBleeding:'No',indication:'DVT',indiaVteStableAfter30Days:'Yes',currentAnticoagulant:'Rivaroxaban',age:'59',sex:'male',sbp:'139',indiaVteBaselineCrCl:'60',indiaVteBaselineCrClConfirmed:'Yes',...Object.fromEntries(VTE_FIELDS.map(([k])=>[k,'No']))};
const result=(base,changes={})=>assess({...base,...changes});
function score(base,changes,expected,status){const r=result(base,changes);assert.equal(r.complete,true);assert.equal(r.score,expected);assert.equal(r.actionable,false);if(status)assert.equal(r.status,status);assert.equal(Object.values(r.components).reduce((a,b)=>a+b,0),expected);}
function held(base,changes){const r=result(base,changes);assert.equal(r.complete,false);assert.equal(r.score,null);assert.equal(r.components,null);assert.equal(r.actionable,false);}
test('AF no factors, age 65 and SBP 160',()=>score(af,{},0,'Low'));
test('AF age 66',()=>score(af,{age:'66'},1,'Moderate'));
test('AF SBP 160.1',()=>score(af,{sbp:'160.1'},1,'Moderate'));
for(const [key] of HAS_FIELDS.filter(([k])=>k!=='hasbledLabileINR')){test(`AF single ${key}`,()=>score(af,{[key]:'Yes'},1,'Moderate'));test(`AF unknown ${key}`,()=>held(af,{[key]:''}));}
test('AF high cutoff',()=>score(af,{hasbledRenal:'Yes',hasbledLiver:'Yes',hasbledStroke:'Yes'},3,'High'));
test('AF DOAC ignores stale INR',()=>score(af,{hasbledLabileINR:'Yes'},0,'Low'));
test('AF warfarin INR',()=>score(af,{currentAnticoagulant:'Warfarin',hasbledLabileINR:'Yes'},1));
test('AF warfarin INR unknown',()=>held(af,{currentAnticoagulant:'Warfarin',hasbledLabileINR:''}));
test('AF maximum 9 warfarin',()=>{const r=result(af,{age:'80',sbp:'180',currentAnticoagulant:'Warfarin',...Object.fromEntries(HAS_FIELDS.map(([k])=>[k,'Yes']))});assert.equal(r.score,9);assert.equal(r.maximum,9);});
test('AF maximum 8 DOAC',()=>{const r=result(af,{age:'80',sbp:'180',...Object.fromEntries(HAS_FIELDS.map(([k])=>[k,'Yes']))});assert.equal(r.score,8);assert.equal(r.maximum,8);});
for(const drug of ANTICOAGULANTS)test(`AF accepts ${drug}`,()=>score(af,{currentAnticoagulant:drug},0));
for(const base of [af,vte]){for(const val of ['','17','121','65.1','Infinity','0','1e2'])test(`${base.method} invalid age ${val}`,()=>held(base,{age:val}));for(const val of ['','49','301','NaN'])test(`${base.method} invalid BP ${val}`,()=>held(base,{sbp:val}));test(`${base.method} unknown bleeding`,()=>held(base,{activeBleeding:''}));test(`${base.method} active bleeding`,()=>{held(base,{activeBleeding:'Yes'});assert.equal(result(base,{activeBleeding:'Yes'}).urgent,true);});test(`${base.method} unsupported drug`,()=>held(base,{currentAnticoagulant:'Heparin'}));}
test('AF unconfirmed indication',()=>held(af,{afConfirmed:'No'}));
test('VTE baseline low at 59,139,60',()=>score(vte,{},0,'Low'));
test('VTE age 60',()=>score(vte,{age:'60'},1.5,'Low'));
test('VTE male SBP 140',()=>score(vte,{sbp:'140'},1,'Low'));
test('VTE female SBP not applied',()=>score(vte,{sex:'female',sbp:'180'},0,'Low'));
test('VTE female missing BP valid',()=>score(vte,{sex:'female',sbp:''},0,'Low'));
test('VTE CrCl 59.9',()=>score(vte,{indiaVteBaselineCrCl:'59.9'},1.5));
test('VTE CrCl 30',()=>score(vte,{indiaVteBaselineCrCl:'30'},1.5));
test('VTE CrCl 60',()=>score(vte,{indiaVteBaselineCrCl:'60'},0));
for(const crcl of ['29.9','251','','NaN','-30','1e2'])test(`VTE out of scope CrCl ${crcl}`,()=>held(vte,{indiaVteBaselineCrCl:crcl}));
test('VTE clearance confirmation missing',()=>held(vte,{indiaVteBaselineCrClConfirmed:''}));
test('VTE acute phase blocked',()=>held(vte,{indiaVteStableAfter30Days:'No'}));
test('VTE unknown phase blocked',()=>held(vte,{indiaVteStableAfter30Days:''}));
test('VTE unknown sex blocked',()=>held(vte,{sex:''}));
test('VTE incorrect indication blocked',()=>held(vte,{indication:'NVAF'}));
test('VTE PE with cancer',()=>score(vte,{indication:'PE',activeCancer:'Yes'},2,'High'));
test('VTE cancer threshold',()=>score(vte,{activeCancer:'Yes'},2,'High'));
test('VTE anemia',()=>score(vte,{anemia:'Yes'},1.5));
test('VTE bleeding history',()=>score(vte,{bleedingHistory:'Yes'},1.5));
for(const [key] of VTE_FIELDS)test(`VTE unknown ${key}`,()=>held(vte,{[key]:''}));
test('VTE maximum 9',()=>{const r=result(vte,{age:'60',sbp:'140',indiaVteBaselineCrCl:'30',activeCancer:'Yes',anemia:'Yes',bleedingHistory:'Yes'});assert.equal(r.score,9);assert.equal(r.maximum,9);assert.equal(r.status,'High');});
test('Unknown score blocked',()=>held(vte,{method:'other'}));
test('All returned component keys have display labels',()=>{for(const base of [af,vte])for(const key of Object.keys(result(base).components))assert.ok(COMPONENT_NAMES[key]);});
test('Evidence links use HTTPS',()=>{for(const list of Object.values(SOURCES))for(const [,url] of list)assert.ok(url.startsWith('https://'));});

const stroke={method:'stroke',afConfirmed:'Yes',age:'64',sex:'male',...Object.fromEntries(STROKE_FIELDS.map(([k])=>[k,'No']))};
test('stroke no factors male',()=>score(stroke,{},0,'Low'));
test('stroke female sex alone low',()=>score(stroke,{sex:'female'},1,'Low'));
for(const [age,points] of [['65',1],['74',1],['75',2],['120',2]])test(`stroke age ${age}`,()=>score(stroke,{age},points));
for(const [key] of STROKE_FIELDS){test(`stroke factor ${key}`,()=>score(stroke,{[key]:'Yes'},key==='strokeHistory'?2:1));test(`stroke unknown ${key}`,()=>held(stroke,{[key]:''}));}
for(const age of ['','17','121','65.5','Infinity','1e2'])test(`stroke invalid age ${age}`,()=>held(stroke,{age}));
for(const sex of ['', 'unknown'])test(`stroke invalid sex ${sex}`,()=>held(stroke,{sex}));
for(const afConfirmed of ['No',''])test(`stroke unconfirmed AF ${afConfirmed}`,()=>held(stroke,{afConfirmed}));
test('stroke max 9 no double age',()=>{const r=result(stroke,{age:'75',sex:'female',...Object.fromEntries(STROKE_FIELDS.map(([k])=>[k,'Yes']))});assert.equal(r.score,9);assert.equal(r.components.age65To74,0);assert.equal(r.components.age75OrOlder,2);assert.equal(r.maximum,9);assert.equal(r.actionable,false);});
test('stroke intermediate female score 2',()=>score(stroke,{sex:'female',age:'65'},2,'Moderate'));
test('stroke high female score 3',()=>score(stroke,{sex:'female',age:'75'},3,'High'));
test('stroke never returns treatment recommendation or dose',()=>{const r=result(stroke,{age:'75'});assert.equal(r.status,'High');assert.equal(r.actionable,false);assert.equal(r.dose,undefined);assert.equal(r.recommendation,undefined);});
test('stroke no requirement for anticoagulant or bleeding factors',()=>score(stroke,{},0));
test('all stroke components labeled',()=>{for(const key of Object.keys(result(stroke).components))assert.ok(COMPONENT_NAMES[key]);});

test('VTE completeness identifies all missing fields at once',()=>{const fields=vteInputIssues({method:'vte'}).map(x=>x.field);assert.deepEqual(fields,['activeBleeding','indication','indiaVteStableAfter30Days','currentAnticoagulant','age','sex','indiaVteBaselineCrCl','indiaVteBaselineCrClConfirmed','activeCancer','anemia','bleedingHistory']);});
test('VTE male requires BP, female does not',()=>{assert.deepEqual(vteInputIssues({...vte,sbp:''}).map(x=>x.field),['sbp']);assert.deepEqual(vteInputIssues({...vte,sex:'female',sbp:''}),[]);});
test('VTE valid inputs have no outstanding issues',()=>assert.deepEqual(vteInputIssues(vte),[]));
test('VTE urgent bleeding overrides remaining inputs',()=>{const r=assess({method:'vte',activeBleeding:'Yes'});assert.equal(r.urgent,true);assert.equal(r.score,null);assert.deepEqual(r.issues.map(x=>x.field),['activeBleeding']);});
test('VTE simultaneous missing sex and anemia blocks score and names fields',()=>{const r=result(vte,{sex:'',anemia:''});assert.equal(r.complete,false);assert.deepEqual(r.issues.map(x=>x.field),['sex','anemia']);});
test('VTE outside scope phase and clearance are individually listed',()=>{const r=result(vte,{indiaVteStableAfter30Days:'No',indiaVteBaselineCrCl:'29'});assert.equal(r.score,null);assert.deepEqual(r.issues.map(x=>x.field),['indiaVteStableAfter30Days','indiaVteBaselineCrCl']);});
