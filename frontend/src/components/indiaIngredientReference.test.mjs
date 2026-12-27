import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateIndiaIngredientReference as evaluate, validIndiaPack, indiaReferenceProfile, indiaReferenceProfileForPack } from './indiaIngredientReference.mjs';
import { calculateCockcroftGault } from './cockcroftGault.mjs';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';
const fixture={region:'INDIA',drug:'Apixaban',isSwitching:'No',currentAnticoagulant:'None',patient:{age:70,sex:'male',weight:75},clinicalInfo:{indication:'NVAF',treatmentStatus:'Newly diagnosed',activeMajorBleeding:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',pregnancy:'No'},laboratoryVitals:{crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:1.1}),serumCreatinine:1.1,serumCreatinineRaw:'1.1',serumCreatinineUnit:'mg/dL',renalReplacementStatus:'NONE',renalFunctionStability:'STABLE',activeBleeding:'No',liverDisease:'No',cirrhosis:'No',alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2},medicationReconciliationStatus:'EMPTY_CONFIRMED',medications:[],additionalSafety:{severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No'}};
const pack=(drug='Apixaban',extra={})=>({mode:'other',brand:'Synthetic unlisted brand',ingredient:drug,form:drug==='Dabigatran'?'capsule':'tablet',strength:'5',identityConfirmed:true,...extra});
function run(extra={},p=pack(extra.drug),confirmed=true){return evaluate({...fixture,...extra},p,confirmed);}
const held=r=>{assert.equal(r.reference,null);assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);assert.equal(r.automatedPrescribing,false);};
test('unlisted apixaban uses hypothetical Indian reference, not actual brand authorization',()=>{const r=run();assert.equal(r.reference?.dose,'5 mg',JSON.stringify(r));assert.equal(r.reference.frequency,'Twice daily');assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.referenceOnly,true);assert.equal(r.requiresClinicianApproval,true);assert.equal(evaluateNoacDoseCandidate(fixture).candidate,null);});
test('unlisted rivaroxaban renal reference uses Indian profile',()=>{const r=run({drug:'Rivaroxaban',laboratoryVitals:{...fixture.laboratoryVitals,crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:1.8}),serumCreatinine:1.8,serumCreatinineRaw:'1.8'}});assert.equal(r.reference?.dose,'15 mg',JSON.stringify(r));assert.equal(r.reference.frequency,'Once daily');assert.equal(r.source.profile,'RIVAXA');});
test('generic and custom reference agree for same clinical inputs; strength is not dose',()=>{const a=run();const b=run({},pack('Apixaban',{mode:'generic',brand:'',strength:'2.5'}));assert.deepEqual(a.reference,b.reference);});
test('active ingredient mismatch and known brand mismatch rejected',()=>{assert.equal(validIndiaPack(pack('Rivaroxaban'),'Apixaban'),false);assert.equal(validIndiaPack(pack('Apixaban',{brand:'Xarelto'}),'Apixaban'),false);assert.equal(validIndiaPack(pack('Apixaban',{brand:'Rivaxa'}),'Apixaban'),false);});
test('malformed pack and unconfirmed identity held',()=>{for(const p of [pack('Apixaban',{brand:''}),pack('Apixaban',{strength:'0'}),pack('Apixaban',{strength:'5 mg'}),pack('Apixaban',{form:'capsule'}),pack('Apixaban',{identityConfirmed:false})])held(run({},p));});
test('reference confirmation mandatory and boolean',()=>{for(const c of [false,'true',1])held(run({},pack(),c));});
test('dabigatran and edoxaban need additional scoped reference review',()=>{const d=run({drug:'Dabigatran'},pack('Dabigatran'));held(d);assert.equal(d.status,'SAFETY_HELD');const e=run({drug:'Edoxaban'},pack('Edoxaban'));held(e);assert.equal(e.status,'SAFETY_HELD');});
test('no foreign region fallback',()=>{for(const region of ['USA','EU','',null])held(run({region}));assert.equal(indiaReferenceProfile('constructor'),null);});
test('active or unknown bleeding held',()=>{for(const activeBleeding of ['Yes','Unknown'])held(run({laboratoryVitals:{...fixture.laboratoryVitals,activeBleeding}}));});
test('missing renal or hepatic data held',()=>{for(const labs of [{...fixture.laboratoryVitals,crcl:null},{...fixture.laboratoryVitals,alt:null}])held(run({laboratoryVitals:labs}));});
test('incomplete medication reconciliation and DDI hold',()=>{held(run({medicationReconciliationStatus:'INCOMPLETE'}));held(run({medications:['ketoconazole'],medicationReconciliationStatus:'COMPLETE'}));});
test('pending entry held even if prior medication list empty',()=>{held(run({medicationEntry:{name:'pending'}}));held(run({selectedRxNormId:'123'}));});
test('switching or conflicting current therapy held',()=>{held(run({isSwitching:'Yes'}));held(run({currentAnticoagulant:'Warfarin'}));held(run({clinicalInfo:{...fixture.clinicalInfo,treatmentStatus:'Switching anticoagulant'}}));});
test('non-approved scope held',()=>{held(run({clinicalInfo:{...fixture.clinicalInfo,indication:'LVT'}}));});
test('VTE initial and continuation reuse existing phase logic',()=>{for(const [day,dose] of [[7,'10 mg'],[8,'5 mg']]){const r=run({clinicalInfo:{...fixture.clinicalInfo,indication:'DVT',treatmentPhase:'TREATMENT',apixabanTreatmentDay:day}});assert.equal(r.reference?.dose,dose,JSON.stringify(r));}});
test('exact actual confirmation unavailable for other/generic and reference not in saved payload',()=>{const ui=readFileSync(new URL('./MedicationDetails.jsx',import.meta.url),'utf8');assert.match(ui,/normalizedRegulatoryRegion !== 'INDIA' \|\| indiaPackMode !== 'exact'/);assert.match(ui,/indiaPackMode === 'other' \|\| indiaPackMode === 'generic'/);assert.doesNotMatch(ui,/doseCandidateReview:\s*[^\n]*indiaIngredientReference/);const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');assert.doesNotMatch(panel,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);});

test('conflicting Indian medication identities suppress the generic reference dose',()=>{const r=run({medications:[{genericName:'paracetamol',activeIngredient:'ketoconazole'}],medicationReconciliationStatus:'COMPLETE'});held(r);assert.equal(r.status,'SAFETY_HELD');});
test('conflicting known hospital brand and ingredient suppress the reference dose',()=>{const r=run({medications:[{name:'Xarelto 15 mg',genericName:'paracetamol'}],medicationReconciliationStatus:'COMPLETE'});held(r);assert.equal(r.status,'SAFETY_HELD');});

// Update 60: exact pack strength, renal provenance, and procedure scope.
test('explicit conflicting pack strengths are rejected before reference calculation',()=>{for(const brand of ['Eliquis 2.5 mg','Eliquis™-2.5 mg','Synthetic 2.5 mg']){const p=pack('Apixaban',{brand,strength:'5'});assert.equal(validIndiaPack(p,'Apixaban'),false);held(run({},p));}assert.equal(validIndiaPack(pack('Apixaban',{brand:'Eliquis 5 mg'}),'Apixaban'),true);});
test('legacy renal values cannot generate a generic reference without raw measurement and unit',()=>{const labs={...fixture.laboratoryVitals};delete labs.serumCreatinineRaw;delete labs.serumCreatinineUnit;const r=run({laboratoryVitals:labs});held(r);assert.equal(r.status,'RENAL_VERIFICATION_REQUIRED');});
test('contradictory or rounded clearance is held instead of altering a dose boundary',()=>{for(const changes of [{crcl:75},{crcl:Math.round(fixture.laboratoryVitals.crcl)},{serumCreatinineRaw:'2'},{serumCreatinineUnit:'mg/L'},{serumCreatinine:2}]){const r=run({laboratoryVitals:{...fixture.laboratoryVitals,...changes}});held(r);assert.equal(r.status,'RENAL_VERIFICATION_REQUIRED');}});
test('conflicting patient and laboratory measurements hold reference',()=>{for(const changes of [{creatinine:2},{crcl:20},{creatinineRaw:'2',creatinineUnit:'mg/dL',creatinine:2}]){const r=run({patient:{...fixture.patient,...changes}});held(r);assert.equal(r.status,'RENAL_VERIFICATION_REQUIRED');}});
test('equivalent micromolar measurements preserve the reference dose and frequency',()=>{const labs={...fixture.laboratoryVitals,serumCreatinineRaw:'97.24',serumCreatinineUnit:'µmol/L'};assert.deepEqual(run({laboratoryVitals:labs}).reference,run().reference);assert.ok(run({laboratoryVitals:labs}).reference);});
test('unknown, unstable or missing renal stability holds the reference',()=>{for(const status of ['UNKNOWN','UNSTABLE',undefined,null]){const r=run({laboratoryVitals:{...fixture.laboratoryVitals,renalFunctionStability:status}});held(r);assert.equal(r.status,'RENAL_CONTEXT_REQUIRED');}});
test('dialysis, unknown or missing replacement status holds the reference',()=>{for(const status of ['UNKNOWN','INTERMITTENT_HEMODIALYSIS','PERITONEAL_DIALYSIS','CONTINUOUS_RENAL_REPLACEMENT',undefined]){const r=run({laboratoryVitals:{...fixture.laboratoryVitals,renalReplacementStatus:status}});held(r);assert.equal(r.status,'RENAL_CONTEXT_REQUIRED');}});
test('generic reference refuses procedural loading even with a fully verified cardioversion plan',()=>{const clinicalInfo={...fixture.clinicalInfo,cardioversionRequested:'Yes',cardioversionStrategy:'FIRST_LOADING_DOSE',cardioversionLeadHours:4,cardioversionDoseCount:0,cardioversionHistoryVerified:'Yes',cardioversionAdherenceVerified:'Yes',cardioversionImagingNegative:'Yes',cardioversionPlanVerified:'Yes',cardioversionFollowupVerified:'Yes'};const r=run({clinicalInfo});held(r);assert.equal(r.status,'PROCEDURE_HELD');assert.ok(run({clinicalInfo:{...fixture.clinicalInfo,cardioversionRequested:'No'}}).reference);});

// Update 73: narrow AFOGATRAN adult NVAF transient reference only.
const afo=(age=70,changes={})=>{const patient={...fixture.patient,age,...changes.patient};const labs={...fixture.laboratoryVitals,crcl:calculateCockcroftGault({ageYears:patient.age,weightKg:patient.weight,sex:patient.sex,creatinineMgDl:1.1}),...changes.laboratoryVitals};return {...fixture,...changes,drug:'Dabigatran',patient,laboratoryVitals:labs,clinicalInfo:{...fixture.clinicalInfo,antiphospholipidSyndrome:'No',hypertension:'Yes',hasbledHypertension:'No',hasbledRenal:'No',hasbledLiver:'No',hasbledStroke:'No',hasbledBleeding:'No',hasbledDrugs:'No',hasbledAlcohol:'No',...changes.clinicalInfo}};};
const apack=pack('Dabigatran',{brand:'AFOGATRAN',strength:'150'});
const aeval=(input=afo(),p=apack,confirmed=true,clinicalConfirmed=true)=>evaluate(input,p,confirmed,clinicalConfirmed);
test('AFOGATRAN NVAF hypothetical standard and age-based reference',()=>{for(const [age,dose] of [[18,'150 mg'],[70,'150 mg'],[74,'150 mg'],[80,'110 mg'],[81,'110 mg']]){const input=afo(age,{patient:{weight:95}});const r=aeval(input);assert.equal(r.reference?.dose,dose,JSON.stringify(r));assert.equal(r.reference.frequency,'Twice daily');assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);assert.equal(r.automatedPrescribing,false);assert.equal(evaluateNoacDoseCandidate(input).candidate,null);}});
test('AFOGATRAN explicit confirmations required',()=>{for(const [a,b] of [[false,true],[true,false],[true,'true']])held(aeval(afo(),apack,a,b));});
test('AFOGATRAN individualized age renal and weight pathways remain held',()=>{for(const age of [75,76,79])held(aeval(afo(age)));for(const cr of [29,30,50]){const raw=String((140-70)*75/(72*cr));const clearance=calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:raw});held(aeval(afo(70,{laboratoryVitals:{serumCreatinineRaw:raw,serumCreatinine:Number(raw),crcl:clearance}})));}held(aeval(afo(70,{patient:{weight:49}})));});
test('AFOGATRAN refuses other indications and transition histories',()=>{for(const indication of ['DVT','PE','LVT'])held(aeval(afo(70,{clinicalInfo:{indication}})));for(const x of [{isSwitching:'Yes'},{currentAnticoagulant:'Warfarin'},{currentAnticoagulant:'Dabigatran',clinicalInfo:{treatmentStatus:'Already on NOAC'}},{clinicalInfo:{cardioversionRequested:'Yes'}}])held(aeval(afo(70,x)));});
test('AFOGATRAN refuses every nonempty or unreconciled medication list',()=>{for(const m of ['verapamil','dronedarone','paracetamol','ketoconazole'])held(aeval(afo(70,{medications:[m],medicationReconciliationStatus:'COMPLETE'})));held(aeval(afo(70,{medicationReconciliationStatus:'INCOMPLETE'})));held(aeval(afo(70,{medicationEntry:{name:'verapamil'}})));});
test('AFOGATRAN unknown or positive safety fields hold',()=>{for(const f of ['mechanicalValve','rheumaticMitralStenosis','antiphospholipidSyndrome','activeMajorBleeding'])for(const v of ['Yes','Unknown',undefined])held(aeval(afo(70,{clinicalInfo:{[f]:v}})));for(const f of ['activeBleeding','liverDisease','cirrhosis'])for(const v of ['Yes','Unknown',undefined])held(aeval(afo(70,{laboratoryVitals:{[f]:v}})));for(const f of ['severeHypersensitivity','hepaticCoagulopathy','triplePositiveAPS','breastfeeding'])held(aeval(afo(70,{additionalSafety:{...fixture.additionalSafety,[f]:'Unknown'}})));});
test('AFOGATRAN abnormal hepatic, known bleeding-risk and conflicting renal findings hold',()=>{for(const x of [{laboratoryVitals:{alt:41}},{laboratoryVitals:{bilirubin:null}},{laboratoryVitals:{crcl:70}},{clinicalInfo:{hasbledBleeding:'Yes'}},{clinicalInfo:{hasbledDrugs:'Yes'}},{clinicalInfo:{hasbledAlcohol:'Yes'}}])held(aeval(afo(70,x)));});
test('AFOGATRAN reference is transient and bound to changed assessment context',()=>{const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');assert.match(panel,/afogatranKey===context/);assert.match(panel,/setAfogatranKey\(null\)/);assert.doesNotMatch(panel,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);assert.equal(aeval(afo(70,{region:'EU'})).reference,null);});

test('AFOGATRAN conservative scope requires documented risk and complete AF bleeding fields',()=>{for(const x of [{clinicalInfo:{hypertension:'Unknown'}},{clinicalInfo:{hasbledBleeding:'Unknown'}},{patient:{sbp:161}},{clinicalInfo:{pregnancy:'Yes'}}])held(aeval(afo(70,x)));held(aeval(afo(68,{patient:{weight:50},laboratoryVitals:{serumCreatinineRaw:'1',serumCreatinine:1,crcl:50}})));});

// Update 74: narrow Supexa adult NVAF transient reference, concordant PI/PIL only.
const sup=(changes={})=>{const input=afo(70,changes);return {...input,drug:'Edoxaban'};};
const spack=pack('Edoxaban',{brand:'Supexa OD',strength:'60'});
const seval=(input=sup(),p=spack,a=true,b=true)=>evaluate(input,p,a,false,b);
test('Supexa standard and low weight reference, main candidate stays held',()=>{for(const [weight,dose] of [[75,'60 mg'],[61,'60 mg'],[60,'30 mg'],[50,'30 mg']]){const raw=weight===50?'0.9':'1.0';const input=sup({patient:{weight},laboratoryVitals:{serumCreatinineRaw:raw,serumCreatinine:Number(raw),crcl:calculateCockcroftGault({ageYears:70,weightKg:weight,sex:'male',creatinineMgDl:raw})}});const r=seval(input);assert.equal(r.reference?.dose,dose,JSON.stringify(r));assert.equal(r.reference.frequency,'Once daily');assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);assert.equal(r.automatedPrescribing,false);assert.equal(evaluateNoacDoseCandidate(input).candidate,null);}});
test('Supexa requires both independent UI attestations; AFOGATRAN attestation cannot substitute',()=>{for(const [a,b] of [[false,true],[true,false],[true,'true']])held(seval(sup(),spack,a,b));held(evaluate(sup(),spack,true,true,false));});
test('Supexa conflicting elderly, high CrCl and severe renal impairment cases are held',()=>{for(const age of [80,81,120])held(seval(sup({patient:{age}})));for(const cr of [14,29,81,95,96]){const raw=String((140-70)*75/(72*cr));held(seval(sup({laboratoryVitals:{serumCreatinineRaw:raw,serumCreatinine:Number(raw),crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:raw})}})));}});
test('Supexa holds VTE, LVT, ongoing therapy and procedural assessments',()=>{for(const indication of ['DVT','PE','LVT'])held(seval(sup({clinicalInfo:{indication}})));for(const x of [{isSwitching:'Yes'},{currentAnticoagulant:'Warfarin'},{currentAnticoagulant:'Edoxaban',clinicalInfo:{treatmentStatus:'Already on NOAC'}},{clinicalInfo:{cardioversionRequested:'Yes'}},{clinicalInfo:{cardioversionRequested:'Unknown'}}])held(seval(sup(x)));});
test('Supexa holds all concomitant medicines and incomplete reconciliation',()=>{for(const m of ['dronedarone','erythromycin','azithromycin','diltiazem','verapamil','paracetamol'])held(seval(sup({medications:[m],medicationReconciliationStatus:'COMPLETE'})));held(seval(sup({medicationReconciliationStatus:'INCOMPLETE'})));held(seval(sup({medicationEntry:{name:'pending'}})));});
test('Supexa holds unknown positive or contradictory clinical findings',()=>{for(const f of ['mechanicalValve','rheumaticMitralStenosis','antiphospholipidSyndrome','activeMajorBleeding','hasbledBleeding','hasbledRenal'])for(const v of ['Yes','Unknown',undefined])held(seval(sup({clinicalInfo:{[f]:v}})));for(const x of [{clinicalInfo:{pregnancy:'Yes'}},{clinicalInfo:{hypertension:'Unknown'}},{laboratoryVitals:{activeBleeding:'Unknown'}},{laboratoryVitals:{alt:41}},{laboratoryVitals:{crcl:70}},{patient:{sbp:161}},{additionalSafety:{...fixture.additionalSafety,hepaticCoagulopathy:'Unknown'}}])held(seval(sup(x)));});
test('Supexa attestation bound to context and reference never persisted',()=>{const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');assert.match(panel,/supexaKey===context/);assert.match(panel,/setSupexaKey\(null\)/);assert.doesNotMatch(panel,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);held(seval(sup({region:'EU'})));held(seval(sup(),pack('Edoxaban',{brand:'Eliquis'})));});

// Update 76: verified Supexa renal label reference, conservative moderate impairment only.
const renalSup=(age,weight,raw,extra={})=>{const input=sup({patient:{age,weight},laboratoryVitals:{serumCreatinineRaw:String(raw),serumCreatinine:Number(raw),crcl:calculateCockcroftGault({ageYears:age,weightKg:weight,sex:'male',creatinineMgDl:raw}),...extra}});return input;};
test('Supexa moderate renal reference at exact 30 and 50 boundaries',()=>{for(const input of [renalSup(68,60,2),renalSup(68,75,1.5),renalSup(70,75,1.8)]){const r=seval(input);assert.equal(r.reference?.dose,'30 mg',JSON.stringify(r));assert.equal(r.reference.frequency,'Once daily');assert.equal(r.reference.ruleId,'IN_SUPEXA_NVAF_REFERENCE_RENAL');assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);assert.equal(evaluateNoacDoseCandidate(input).candidate,null);}});
test('Supexa weight plus renal reduction never reduces twice',()=>{const r=seval(renalSup(68,60,1.5));assert.equal(r.reference?.dose,'30 mg',JSON.stringify(r));assert.equal(r.reference.ruleId,'IN_SUPEXA_NVAF_REFERENCE_RENAL');});
test('Supexa unrounded renal boundary above 50 selects standard dose when weight above 60',()=>{const r=seval(renalSup(68,75,1.4999));assert.equal(r.reference?.dose,'60 mg',JSON.stringify(r));});
test('Supexa severe impairment and high creatinine hold despite negative bleeding-risk field',()=>{held(seval(renalSup(68,60,2.0001)));held(seval(renalSup(60,75,2.26)));});
test('Supexa renal reference preserves dialysis, instability and contradictory measurement holds',()=>{for(const extra of [{renalFunctionStability:'UNSTABLE'},{renalReplacementStatus:'INTERMITTENT_HEMODIALYSIS'},{crcl:50}])held(seval(renalSup(68,60,1.5,extra)));});
test('Supexa moderate renal reference does not override DDI, bleeding or authorization hold',()=>{const input=renalSup(68,75,1.5);held(seval({...input,medications:['dronedarone'],medicationReconciliationStatus:'COMPLETE'}));held(seval({...input,clinicalInfo:{...input.clinicalInfo,hasbledRenal:'Yes'}}));held(seval(input,spack,true,false));held(seval({...input,isSwitching:'Yes'}));});

// Update 77: consolidated VTE continuation reference and documentary DDI/individualization comparison.
const vteSup=(changes={})=>{const initial=sup();return {...initial,currentAnticoagulant:'Edoxaban',...changes,patient:{...initial.patient,sbp:120,heartRate:70,...changes.patient},clinicalInfo:{...initial.clinicalInfo,indication:'DVT',treatmentStatus:'Already on NOAC',currentAnticoagulant:'Edoxaban',treatmentPhase:'TREATMENT',initialParenteralDays:5,activeCancer:'No',anemia:'No',bleedingHistory:'No',oxygenSaturation:98,cardioversionRequested:'No',...changes.clinicalInfo}};};
const vteEval=(input=vteSup(),confirmed=true)=>evaluate(input,spack,true,false,true,{vteConfirmed:confirmed});
const verifiedOral=(name,changes={})=>({name,genericName:name,ingredients:[name],ingredientResolutionStatus:'resolved',route:'Oral',routeConfirmed:true,...changes});
const withMedication=(input,medication)=>({...input,medications:[medication],medicationReconciliationStatus:'COMPLETE'});
const comparison=(input,drug,extra={interactionConfirmed:true})=>evaluate(input,drug==='dabigatran'?apack:spack,true,drug==='dabigatran',drug==='edoxaban',extra);
const checkComparison=(r,kind)=>{held(r);assert.equal(r.labelComparison?.kind,kind,JSON.stringify(r));assert.equal(r.status,'SAFETY_HELD');};
const noComparison=r=>{held(r);assert.equal(r.labelComparison,undefined,JSON.stringify(r));};
test('Supexa DVT and PE ongoing-treatment reference requires separate VTE attestation and retains held main candidate',()=>{for(const indication of ['DVT','PE']){const input=vteSup({clinicalInfo:{indication}});const r=vteEval(input);assert.equal(r.reference?.dose,'60 mg',JSON.stringify(r));assert.equal(r.reference.frequency,'Once daily');assert.equal(r.reference.indication,indication);assert.equal(r.reference.treatmentPhase,'Ongoing treatment reference only');assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);assert.equal(evaluateNoacDoseCandidate(input).candidate,null);held(vteEval(input,false));}});
test('Supexa VTE renal and weight reductions never stack',()=>{for(const [weight,raw] of [[75,1.8],[60,1.1],[60,1.5]]){const i=vteSup({patient:{weight}});i.laboratoryVitals={...i.laboratoryVitals,serumCreatinineRaw:String(raw),serumCreatinine:raw,crcl:calculateCockcroftGault({ageYears:70,weightKg:weight,sex:'male',creatinineMgDl:raw})};assert.equal(vteEval(i).reference?.dose,'30 mg',JSON.stringify(vteEval(i)));}});
test('Supexa VTE lead-in and treatment phase fail closed',()=>{for(const days of [undefined,null,'',0,4,4.999,'5 days',[5],true])held(vteEval(vteSup({clinicalInfo:{initialParenteralDays:days}})));for(const phase of ['INITIAL','EXTENDED','',undefined])held(vteEval(vteSup({clinicalInfo:{treatmentPhase:phase}})));});
test('Supexa VTE does not initiate, switch, or extrapolate to LVT',()=>{for(const input of [vteSup({isSwitching:'Yes'}),vteSup({currentAnticoagulant:'None',clinicalInfo:{currentAnticoagulant:'None',treatmentStatus:'Newly diagnosed'}}),vteSup({clinicalInfo:{currentAnticoagulant:''}}),vteSup({clinicalInfo:{indication:'LVT'}})])held(vteEval(input));});
test('Supexa VTE requires explicit cancer anaemia bleeding and stable presentation documentation',()=>{for(const f of ['activeCancer','anemia','bleedingHistory'])for(const value of ['Yes','Unknown',undefined])held(vteEval(vteSup({clinicalInfo:{[f]:value}})));for(const sbp of [99,161,undefined])held(vteEval(vteSup({patient:{sbp}})));for(const i of [vteSup({patient:{heartRate:110},clinicalInfo:{indication:'PE'}}),vteSup({clinicalInfo:{indication:'PE',oxygenSaturation:89}}),vteSup({clinicalInfo:{indication:'PE',oxygenSaturation:undefined}})])held(vteEval(i));});
test('Supexa VTE holds concomitant medicines and adverse clinical data',()=>{held(vteEval(withMedication(vteSup(),verifiedOral('dronedarone'))));held(vteEval(vteSup({clinicalInfo:{activeMajorBleeding:'Yes'}})));held(vteEval(vteSup({clinicalInfo:{antiphospholipidSyndrome:'Unknown'}})));held(vteEval(vteSup({patient:{age:80}})));});
test('AFOGATRAN individualized age and moderate renal options remain non-actionable',()=>{for(const i of [afo(75),afo(79),afo(70,{laboratoryVitals:{serumCreatinineRaw:'1.8',serumCreatinine:1.8,crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:1.8})}})]){const r=comparison(i,'dabigatran',{individualizedConfirmed:true});checkComparison(r,'INDIVIDUALIZED_OPTIONS');assert.match(r.labelComparison.text,/150 mg or 110 mg/);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);noComparison(comparison(i,'dabigatran',{}));}});
test('AFOGATRAN individualized option cannot override bleeding, age 80 renal overlap or severe renal impairment',()=>{for(const i of [afo(76,{clinicalInfo:{hasbledBleeding:'Yes'}}),afo(80,{laboratoryVitals:{serumCreatinineRaw:'1.8',serumCreatinine:1.8,crcl:calculateCockcroftGault({ageYears:80,weightKg:75,sex:'male',creatinineMgDl:1.8})}}),afo(70,{laboratoryVitals:{serumCreatinineRaw:'3',serumCreatinine:3,crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:3})}})])noComparison(comparison(i,'dabigatran',{individualizedConfirmed:true}));});
test('AFOGATRAN verified oral verapamil displays label factor, not dose candidate',()=>{const i=withMedication(afo(),verifiedOral('verapamil'));const r=comparison(i,'dabigatran');checkComparison(r,'DDI_FACTOR_ONLY');assert.match(r.labelComparison.text,/110 mg twice daily/);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);noComparison(comparison(i,'dabigatran',{}));});
test('Supexa four concordant inhibitor comparisons leave DDI incomplete and never stack reductions',()=>{for(const name of ['ciclosporin','cyclosporine','dronedarone','erythromycin','ketoconazole']){const i=withMedication(renalSup(68,60,1.5),verifiedOral(name));const r=comparison(i,'edoxaban');checkComparison(r,'DDI_FACTOR_ONLY');assert.match(r.labelComparison.text,/30 mg once daily/);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);}});
test('DDI factor rejects unresolved route, identity, duplicates, combinations and different medication',()=>{for(const drug of ['dabigatran','edoxaban']){const input=drug==='dabigatran'?afo():sup();const name=drug==='dabigatran'?'verapamil':'dronedarone';for(const m of [name,verifiedOral(name,{routeConfirmed:false}),verifiedOral(name,{route:'Topical'}),verifiedOral(name,{ingredientResolutionStatus:'unresolved'}),verifiedOral(name,{activeIngredient:'paracetamol'}),verifiedOral(name,{ingredients:[name,'aspirin']}),verifiedOral(name,{name:'ketoconazole',genericName:'paracetamol'})])noComparison(comparison(withMedication(input,m),drug));noComparison(comparison({...input,medications:[verifiedOral(name),verifiedOral('aspirin')],medicationReconciliationStatus:'COMPLETE'},drug));}});
test('DDI factor never resolves conflicting inhibitors or contraindicated dabigatran pairs',()=>{for(const name of ['azithromycin','clarithromycin','diltiazem','itraconazole','rifampicin','amiodarone'])noComparison(comparison(withMedication(sup(),verifiedOral(name)),'edoxaban'));for(const name of ['ketoconazole','dronedarone','rifampicin','amiodarone'])noComparison(comparison(withMedication(afo(),verifiedOral(name)),'dabigatran'));});
test('new comparison is context-bound and not persisted',()=>{const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');assert.match(panel,/extendedKey===context/);assert.match(panel,/setExtendedKey\(null\)/);assert.match(panel,/NOT a patient dose prediction/);assert.doesNotMatch(panel,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);});
test('Supexa ongoing VTE verified inhibitors show label factor only, never a candidate',()=>{for(const indication of ['DVT','PE'])for(const name of ['ciclosporin','dronedarone','erythromycin','ketoconazole']){const i=withMedication(vteSup({clinicalInfo:{indication}}),verifiedOral(name));const r=comparison(i,'edoxaban',{vteConfirmed:true,interactionConfirmed:true});checkComparison(r,'DDI_FACTOR_ONLY');assert.equal(r.candidate,null);assert.equal(r.reference,null);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);noComparison(comparison(i,'edoxaban',{vteConfirmed:true}));}});
test('Supexa VTE DDI comparison rejects unknown safety, lead-in and route and conflicting label inhibitors',()=>{for(const name of ['azithromycin','clarithromycin','diltiazem','itraconazole','rifampicin'])noComparison(comparison(withMedication(vteSup(),verifiedOral(name)),'edoxaban',{vteConfirmed:true,interactionConfirmed:true}));for(const i of [withMedication(vteSup({clinicalInfo:{initialParenteralDays:4}}),verifiedOral('dronedarone')),withMedication(vteSup({clinicalInfo:{activeCancer:'Yes'}}),verifiedOral('dronedarone')),withMedication(vteSup(),verifiedOral('ketoconazole',{route:'Topical'}))])noComparison(comparison(i,'edoxaban',{vteConfirmed:true,interactionConfirmed:true}));});

// U103: the existing conservative reference engine is now reachable directly
// from the matching named product selection, not by pretending it is another brand.
test('named AFOGATRAN reference matches the existing verified reference, not a patient candidate',()=>{
 const p={...apack,mode:'afogatran'}; const i=afo();
 assert.equal(validIndiaPack(p,'Dabigatran'),true);
 const r=aeval(i,p);assert.ok(r.reference);assert.deepEqual(r.reference,aeval(i).reference);assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);
});
test('named Supexa OD reference matches the existing verified reference and retains VTE lead-in restrictions',()=>{
 const p={...spack,mode:'supexa'};const r=seval(sup(),p);assert.ok(r.reference);assert.deepEqual(r.reference,seval().reference);assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);
 for(const indication of ['DVT','PE']){const i=vteSup({clinicalInfo:{indication}});const v=evaluate(i,p,true,false,true,{vteConfirmed:true});assert.ok(v.reference);assert.deepEqual(v.reference,vteEval(i).reference);held(evaluate(i,p,true,false,true,{vteConfirmed:false}));}
});
test('named references reject brand, drug, formulation, pack-strength and identity mismatches',()=>{
 for(const [p,drug] of [[{...apack,mode:'afogatran'},'Dabigatran'],[{...spack,mode:'supexa'},'Edoxaban']]){
  for(const change of [{brand:'Unknown'},{ingredient:'Apixaban'},{form:'solution'},{strength:'999'},{strength:''},{identityConfirmed:false},{mode:'bayer'}])assert.equal(validIndiaPack({...p,...change},drug),false);
  assert.equal(validIndiaPack(p,'Rivaroxaban'),false);
 }
 assert.equal(validIndiaPack({...spack,mode:'supexa',strength:'15'},'Edoxaban'),false);
});
test('named references do not bypass source, safety, interaction, switching or LVT gates',()=>{
 const p={...apack,mode:'afogatran'},q={...spack,mode:'supexa'};
 held(aeval(afo(),p,false,true));held(seval(sup(),q,false,true));
 for(const [i,pk,af,su] of [[afo(),p,true,false],[sup(),q,false,true]])for(const change of [{isSwitching:'Yes'},{clinicalInfo:{...i.clinicalInfo,indication:'LVT'}},{laboratoryVitals:{...i.laboratoryVitals,activeBleeding:'Yes'}},{medicationEntry:{name:'pending'}}])held(evaluate({...i,...change},pk,true,af,su));
});
test('named reference selectors integrated without changing persisted clinical profile',()=>{
 const ui=readFileSync(new URL('./MedicationDetails.jsx',import.meta.url),'utf8');const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(ui,/indiaPackMode === 'afogatran' && noacUnderAssessment === 'Dabigatran'/);assert.match(ui,/indiaPackMode === 'supexa' && noacUnderAssessment === 'Edoxaban'/);assert.match(panel,/15 mg Supexa OD is excluded/);assert.doesNotMatch(panel,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);
});

// Update 105: real assessment context, independently attested documentary reference.
const dablexa105=pack('Dabigatran',{mode:'dablexa',brand:'Dablexa',strength:'150'});
const bayer105=pack('Rivaroxaban',{mode:'bayer',brand:'Bayer Xarelto',strength:'20'});
const input105=(drug,indication='NVAF',changes={})=>{
 const vte=indication!=='NVAF';
 const current=vte?drug:'None';
 return afo(70,{...changes,drug,isSwitching:'No',currentAnticoagulant:current,patient:{sbp:120,heartRate:75,...changes.patient},clinicalInfo:{currentAnticoagulant:current,treatmentStatus:vte?'Already on NOAC':'Newly diagnosed',indication,cardioversionRequested:'No',activeCancer:'No',anemia:'No',bleedingHistory:'No',treatmentPhase:'TREATMENT',initialParenteralDays:5,rivaroxabanTreatmentDay:22,hestiaInstability:'No',hestiaThrombolysis:'No',oxygenSaturation:96,...changes.clinicalInfo}});
};
const run105=(i,p,extra={})=>evaluate({...i,drug:p.ingredient},p,true,false,false,{named105Confirmed:true,vteConfirmed:true,...extra});
const assert105=(r,dose,freq)=>{assert.equal(r.reference?.dose,dose,JSON.stringify(r));assert.equal(r.reference.frequency,freq);assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);assert.equal(r.automatedPrescribing,false);};
for(const indication of ['NVAF','DVT','PE'])test(`Dablexa 105 ${indication} real-context documentary reference remains held for prescribing`,()=>assert105(run105(input105('Dabigatran',indication),dablexa105),'150 mg','Twice daily'));
for(const indication of ['DVT','PE'])test(`Dablexa ${indication} extended prevention requires completed course`,()=>{const i=input105('Dabigatran',indication,{clinicalInfo:{treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6}});assert105(run105(i,dablexa105),'150 mg','Twice daily');for(const bad of [0,5.9,'',null])held(run105({...i,clinicalInfo:{...i.clinicalInfo,completedTreatmentMonths:bad}},dablexa105));});
test('Dablexa 105 no numerical reference with disputed renal or drug exposure',()=>{for(const cr of [15,29,30,50]){const raw=String(70*75/(72*cr));held(run105(input105('Dabigatran','NVAF',{laboratoryVitals:{serumCreatinineRaw:raw,serumCreatinine:Number(raw),crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:raw})}}),dablexa105));}for(const medicine of ['dronedarone','ketoconazole','paracetamol'])held(run105({...input105('Dabigatran'),medications:[medicine],medicationReconciliationStatus:'COMPLETE'},dablexa105));});
test('Dablexa 105 validates actual ongoing lead-in and no switching',()=>{for(const days of [4,11,5.5,'5 days','',null])held(run105(input105('Dabigatran','DVT',{clinicalInfo:{initialParenteralDays:days}}),dablexa105));const i=input105('Dabigatran','DVT');held(run105({...i,isSwitching:'Yes'},dablexa105));held(run105({...i,currentAnticoagulant:'None'},dablexa105));held(run105(i,dablexa105,{vteConfirmed:false}));});
test('Bayer 105 NVAF exact source reference at renal boundary',()=>{for(const [raw,dose] of [['1.1','20 mg'],['1.8','15 mg']]){const i=input105('Rivaroxaban','NVAF',{laboratoryVitals:{serumCreatinineRaw:raw,serumCreatinine:Number(raw),crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:raw})}});assert105(run105(i,bayer105),dose,'Once daily');}});
for(const [day,dose,freq] of [[1,'15 mg','Twice daily'],[21,'15 mg','Twice daily'],[22,'20 mg','Once daily'],[30,'20 mg','Once daily']])test(`Bayer 105 DVT day ${day}`,()=>assert105(run105(input105('Rivaroxaban','DVT',{clinicalInfo:{rivaroxabanTreatmentDay:day}}),bayer105),dose,freq));
test('Bayer 105 acute PE, extended prevention and ambiguous treatment phases held',()=>{held(run105(input105('Rivaroxaban','PE'),bayer105));held(run105(input105('Rivaroxaban','DVT',{clinicalInfo:{treatmentPhase:'EXTENDED'}}),bayer105));for(const day of [0,21.5,null,'21 days'])held(run105(input105('Rivaroxaban','DVT',{clinicalInfo:{rivaroxabanTreatmentDay:day}}),bayer105));});
for(const p of [dablexa105,bayer105])test(`${p.brand} 105 fails closed for incomplete attestations, risk and pack mismatches`,()=>{const i=input105(p.ingredient);held(run105(i,p,{named105Confirmed:false}));held(run105(i,{...p,identityConfirmed:false}));held(run105(i,{...p,brand:'other'}));for(const changes of [{clinicalInfo:{activeMajorBleeding:'Yes'}},{clinicalInfo:{antiphospholipidSyndrome:'Unknown'}},{clinicalInfo:{bleedingHistory:'Unknown'}},{clinicalInfo:{cardioversionRequested:'Yes'}},{patient:{sbp:180}},{laboratoryVitals:{renalFunctionStability:'UNSTABLE'}},{laboratoryVitals:{crcl:42}},{laboratoryVitals:{alt:60}}])held(run105(input105(p.ingredient,'NVAF',changes),p));held(run105(input105(p.ingredient,'LVT'),p));});
for(const indication of ['DVT','PE'])test(`Supexa 105 ${indication} extended prevention with separate attestation`,()=>{const i=vteSup({clinicalInfo:{indication,treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6,hestiaInstability:'No',hestiaThrombolysis:'No'}});const r=evaluate(i,spack,true,false,true,{vteConfirmed:true,recurrence105Confirmed:true});assert105(r,'60 mg','Once daily');assert.equal(r.reference.treatmentPhase,'Extended prevention reference only');held(evaluate(i,spack,true,false,true,{vteConfirmed:true}));});

test('Supexa extended PE rejects undocumented instability or reperfusion findings',()=>{const i=vteSup({clinicalInfo:{indication:'PE',treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6,hestiaInstability:'Unknown',hestiaThrombolysis:'No'}});held(evaluate(i,spack,true,false,true,{vteConfirmed:true,recurrence105Confirmed:true}));});

test('recognized Indian brand suffix without mg must agree with entered strength',()=>{
 for(const brand of ['Eliquis 2.5','Eliquis™-2.5','ELIQUIS  2.5']){
  const p=pack('Apixaban',{brand,strength:'5'});assert.equal(validIndiaPack(p,'Apixaban'),false);held(run({},p));
 }
 assert.equal(validIndiaPack(pack('Apixaban',{brand:'Eliquis 5',strength:'5'}),'Apixaban'),true);
 assert.equal(validIndiaPack(pack('Apixaban',{brand:'Eliquis 2.5',strength:'2.5'}),'Apixaban'),true);
});
test('Eliquis entered pack strength must be a documented Indian presentation',()=>{
 for(const brand of ['Eliquis','Eliquis 10','Eliquis 10 mg']){
  const p=pack('Apixaban',{brand,strength:'10'});assert.equal(validIndiaPack(p,'Apixaban'),false);held(run({},p));
 }
 assert.equal(validIndiaPack(pack('Apixaban',{brand:'Eliquis',strength:'5'}),'Apixaban'),true);
 assert.equal(validIndiaPack(pack('Apixaban',{brand:'Synthetic custom brand',strength:'5'}),'Apixaban'),true);
});

test('Indian apixaban reference cannot bypass the lesion finding',()=>{for(const v of ['Yes','Unknown',null,['No']]){const r=run({clinicalInfo:{...fixture.clinicalInfo,majorBleedingLesion:v},additionalSafety:{...fixture.additionalSafety,majorBleedingLesion:'No'}});held(r);assert.equal(r.status,'SAFETY_HELD');}assert.equal(run({clinicalInfo:{...fixture.clinicalInfo,majorBleedingLesion:'No'}}).reference?.dose,'5 mg');});


// Abbott is the primary documentary reference for current generic/other-brand
// UI selections. AFOGATRAN historical and named comparisons stay separate.
const abbottOptions={referencePreference:'DABLEXA_PRIMARY',named105Confirmed:true,vteConfirmed:true};
const abbottGeneric=pack('Dabigatran',{mode:'generic',brand:'',strength:'150'});
const abbottCustom=pack('Dabigatran',{mode:'other',brand:'Synthetic dabigatran brand',strength:'150'});
const abbottEval=(input,enteredPack=abbottGeneric,options=abbottOptions,confirmed=true)=>
 evaluate(input,enteredPack,confirmed,false,false,options);
test('Abbott primary selection is scoped to generic and other-brand dabigatran only',()=>{
 for(const mode of ['generic','other'])assert.equal(indiaReferenceProfileForPack('Dabigatran',mode,'DABLEXA_PRIMARY').profile,'DABLEXA');
 assert.equal(indiaReferenceProfileForPack('Dabigatran','afogatran','DABLEXA_PRIMARY').profile,'AFOGATRAN');
 assert.equal(indiaReferenceProfileForPack('Dabigatran','generic').profile,'AFOGATRAN');
 assert.equal(indiaReferenceProfileForPack('Apixaban','generic','DABLEXA_PRIMARY').profile,'PFIZER_INDIA_PI');
 assert.equal(indiaReferenceProfileForPack('Rivaroxaban','other','DABLEXA_PRIMARY').profile,'RIVAXA');
 assert.equal(indiaReferenceProfileForPack('Edoxaban','generic','DABLEXA_PRIMARY').profile,'SUPEXA_OD_INDIA_PI');
});
for(const indication of ['NVAF','DVT','PE'])test('Abbott primary '+indication+' generic and custom reference agrees with named comparison, never actual regimen',()=>{
 const x=input105('Dabigatran',indication);
 const named=run105(x,dablexa105);
 for(const p of [abbottGeneric,abbottCustom]){
  const r=abbottEval(x,p);
  assert105(r,'150 mg','Twice daily');assert.deepEqual(r.reference,named.reference);
  assert.equal(r.source.profile,'DABLEXA');assert.equal(r.referenceOnly,true);
  assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
 }
});
for(const indication of ['DVT','PE'])test('Abbott primary '+indication+' completed-course reference only with explicit phase',()=>{
 const i=input105('Dabigatran',indication,{clinicalInfo:{treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6}});
 assert105(abbottEval(i),'150 mg','Twice daily');
 held(abbottEval(i,abbottGeneric,{...abbottOptions,vteConfirmed:false}));
 held(abbottEval({...i,clinicalInfo:{...i.clinicalInfo,completedTreatmentMonths:5.99}}));
 held(abbottEval({...i,isSwitching:'Yes'}));
});
test('Abbott primary requires separate pack, reference and clinical confirmations',()=>{
 const i=input105('Dabigatran');
 for(const p of [{...abbottGeneric,identityConfirmed:false},{...abbottGeneric,strength:'42'},{...abbottCustom,brand:'Eliquis 5 mg'},{...abbottCustom,form:'tablet'}])held(abbottEval(i,p));
 held(abbottEval(i,abbottGeneric,abbottOptions,false));
 held(abbottEval(i,abbottGeneric,{...abbottOptions,named105Confirmed:false}));
 held(abbottEval(i,abbottGeneric,{...abbottOptions,named105Confirmed:'true'}));
});
test('Abbott primary preserves contraindications, uncertain renal and medicine findings',()=>{
 const i=input105('Dabigatran');
 for(const raw of ['1.95','3','8']){
  const labs={...i.laboratoryVitals,serumCreatinineRaw:raw,serumCreatinine:Number(raw),crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:raw})};
  held(abbottEval({...i,laboratoryVitals:labs}));
 }
 for(const name of ['dronedarone','ketoconazole','verapamil','paracetamol'])held(abbottEval({...i,medications:[name],medicationReconciliationStatus:'COMPLETE'}));
 for(const changes of [{activeMajorBleeding:'Yes'},{activeMajorBleeding:'Unknown'},{majorBleedingLesion:'Yes'},{majorBleedingLesion:'Unknown'},{mechanicalValve:'Yes'},{cardioversionRequested:'Yes'},{indication:'LVT'}])held(abbottEval({...i,clinicalInfo:{...i.clinicalInfo,...changes}}));
 held(abbottEval({...i,laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'HD'}}));
 held(abbottEval({...i,medicationReconciliationStatus:'NOT_PERFORMED'}));
 held(abbottEval({...i,medicationEntry:{name:'pending'}}));
});
test('current UI selects Abbott preference in its transient, source-bound comparison only',()=>{
 const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(panel,/referencePreference='DABLEXA_PRIMARY'/);
 assert.match(panel,/indiaReferenceProfileForPack\(drug,mode,referencePreference\)/);
 assert.match(panel,/const newNamed=abbottPrimary\|\|/);
 assert.match(panel,/source\?\.profile\]\)/);
 assert.doesNotMatch(panel,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);
});

// Supexa OD primary documentary comparison: all current pack selectors expose
// the same independently attested extended-prevention comparison, never a dose candidate.
const supexaGeneric=pack('Edoxaban',{mode:'generic',brand:'',strength:'60'});
const supexaOther=pack('Edoxaban',{mode:'other',brand:'Synthetic edoxaban brand',strength:'30'});
const supexaNamed=pack('Edoxaban',{mode:'supexa',brand:'Supexa OD',strength:'60'});
const supexaExtended=(i,p,options={vteConfirmed:true,recurrence105Confirmed:true})=>evaluate(i,p,true,false,true,options);
for(const indication of ['DVT','PE']){
 test('Supexa '+indication+' extended-prevention standard reference for named, generic and other-brand selectors',()=>{
  const i=vteSup({clinicalInfo:{indication,treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6,hestiaInstability:'No',hestiaThrombolysis:'No'}});
  const expected=supexaExtended(i,supexaNamed);
  for(const p of [supexaNamed,supexaGeneric,supexaOther]){
   const r=supexaExtended(i,p);
   assert105(r,'60 mg','Once daily');
   assert.deepEqual(r.reference,expected.reference);
   assert.equal(r.source.profile,'SUPEXA_OD_INDIA_PI');
   assert.equal(r.referenceOnly,true);
   assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
  }
 });
 test('Supexa '+indication+' extended-prevention renal/weight reference does not stack reductions',()=>{
  const i=vteSup({patient:{age:68,weight:60},clinicalInfo:{indication,treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6,hestiaInstability:'No',hestiaThrombolysis:'No'}});
  i.laboratoryVitals={...i.laboratoryVitals,serumCreatinineRaw:'1.5',serumCreatinine:1.5,crcl:calculateCockcroftGault({ageYears:68,weightKg:60,sex:'male',creatinineMgDl:1.5})};
  for(const p of [supexaGeneric,supexaOther])assert105(supexaExtended(i,p),'30 mg','Once daily');
 });
 test('Supexa '+indication+' generic and other-brand extended review stays held with missing phase/course, unsafe findings or attestations',()=>{
  const i=vteSup({clinicalInfo:{indication,treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6,hestiaInstability:'No',hestiaThrombolysis:'No'}});
  for(const p of [supexaGeneric,supexaOther]){
   for(const options of [{vteConfirmed:true},{recurrence105Confirmed:true},{vteConfirmed:true,recurrence105Confirmed:'true'}])held(supexaExtended(i,p,options));
   for(const change of [{priorVteTreatmentCompleted:'Unknown'},{completedTreatmentMonths:5.99},{initialParenteralDays:4},{majorBleedingLesion:'Yes'},{majorBleedingLesion:'Unknown'}])held(supexaExtended({...i,clinicalInfo:{...i.clinicalInfo,...change}},p));
   for(const bad of [{...p,identityConfirmed:false},{...p,strength:'15'},{...p,form:'capsule'}])held(supexaExtended(i,bad));
   held(supexaExtended({...i,isSwitching:'Yes'},p));
   held(supexaExtended({...i,medications:['dronedarone'],medicationReconciliationStatus:'COMPLETE'},p));
   held(supexaExtended({...i,laboratoryVitals:{...i.laboratoryVitals,activeBleeding:'Unknown'}},p));
  }
 });
}
test('Supexa PE treatment reference refuses explicitly unstable, unknown or discordant PE findings',()=>{
 for(const p of [supexaGeneric,supexaOther,supexaNamed]){
  const i=vteSup({clinicalInfo:{indication:'PE',hestiaInstability:'No',hestiaThrombolysis:'No'}});
  assert105(supexaExtended(i,p),'60 mg','Once daily');
  for(const change of [{hestiaInstability:'Yes'},{hestiaInstability:'Unknown'},{hestiaThrombolysis:'Yes'},{hestiaThrombolysis:'Unknown'},{hestiaThrombolysis:undefined},{hemodynamicallyUnstablePE:'Yes'},{hemodynamicallyUnstablePE:'Unknown'}])held(supexaExtended({...i,clinicalInfo:{...i.clinicalInfo,...change}},p));
 }
});
test('Supexa generic NVAF reference does not override significant bleeding lesion',()=>{
 for(const p of [supexaGeneric,supexaOther,supexaNamed]){
  assert105(seval(sup(),p),'60 mg','Once daily');
  for(const status of ['Yes','Unknown'])held(seval(sup({clinicalInfo:{majorBleedingLesion:status}}),p));
 }
});
test('Supexa extended review UI is source-scoped rather than restricted to named selector, and resets dependent confirmation',()=>{
 const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(panel,/source\?\.profile==='SUPEXA_OD_INDIA_PI'&&vte&&input\.clinicalInfo\?\.treatmentPhase==='EXTENDED'/);
 assert.match(panel,/setExtendedKey\(e\.target\.checked\?context:null\);setRecurrence105Key\(null\)/);
 assert.match(panel,/recurrence105Key===context&&extendedConfirmed&&supexaKey===context/);
 assert.doesNotMatch(panel,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);
});

test('generic and other apixaban comparisons require a documented tablet strength',()=>{
 for(const mode of ['generic','other'])for(const strength of ['2.5','5','10','42','2.500']){
  const p=pack('Apixaban',{mode,brand:mode==='generic'?'':'Elixaban',strength});
  const r=run({},p);
  if(['2.5','5'].includes(strength)){
   assert.ok(r.reference);assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);
  }else held(r);
 }
});

test('reviewed severe renal Eliquis comparison is transient and separate from the actual-brand candidate',()=>{
 const labs={...fixture.laboratoryVitals,serumCreatinine:3.5,serumCreatinineRaw:'3.5',
  crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:3.5})};
 const input={...fixture,laboratoryVitals:labs,clinicalInfo:{...fixture.clinicalInfo,majorBleedingLesion:'No'}};
 for(const mode of ['generic','other'])for(const [indication,phase,day,expected] of [
  ['NVAF','TREATMENT',null,'5 mg'],['DVT','TREATMENT',7,'10 mg'],['DVT','TREATMENT',8,'5 mg'],
  ['PE','TREATMENT',7,'10 mg'],['PE','TREATMENT',8,'5 mg'],['DVT','EXTENDED',null,'2.5 mg'],['PE','EXTENDED',null,'2.5 mg']
 ]){
  const x={...input,clinicalInfo:{...input.clinicalInfo,indication,treatmentPhase:phase,apixabanTreatmentDay:day,completedTreatmentMonths:phase==='EXTENDED'?6:undefined,hemodynamicallyUnstablePE:'No'}};
  const p=pack('Apixaban',{mode,brand:mode==='other'?'Elixaban':''});
  const reviewed=y=>evaluate(y,p,true,false,false,{apixabanRenalReviewConfirmed:true});
  const noReview=evaluate(x,p,true);held(noReview);assert.equal(noReview.status,'RENAL_REVIEW_REQUIRED');
  held(evaluate(x,p,true,false,false,{apixabanRenalReviewConfirmed:'true'}));
  const result=reviewed(x);
  assert.equal(result.reference?.dose,expected,JSON.stringify(result));assert.equal(result.reference.frequency,'Twice daily');
  assert.equal(result.candidate,null);assert.equal(result.actualProductAuthorized,false);assert.equal(result.actionable,false);assert.equal(result.automatedPrescribing,false);
  assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  for(const patch of [
   {laboratoryVitals:{...labs,activeBleeding:'Yes'}},
   {laboratoryVitals:{...labs,activeBleeding:'Unknown'}},
   {laboratoryVitals:{...labs,crcl:14}},
   {laboratoryVitals:{...labs,renalReplacementStatus:'INTERMITTENT_HEMODIALYSIS'}},
   {laboratoryVitals:{...labs,renalFunctionStability:'UNKNOWN'}},
   {laboratoryVitals:{...labs,serumCreatinineRaw:undefined}},
   {laboratoryVitals:{...labs,liverDisease:'Yes',cirrhosis:'Yes'}},
   {clinicalInfo:{...x.clinicalInfo,majorBleedingLesion:'Yes'}},
   {clinicalInfo:{...x.clinicalInfo,majorBleedingLesion:'Unknown'}},
   {clinicalInfo:{...x.clinicalInfo,majorBleedingLesion:undefined}},
   {medicationReconciliationStatus:'NOT_PERFORMED'},
   {medicationReconciliationStatus:'COMPLETE',medications:['ketoconazole']},
   {isSwitching:'Yes'},
  ])held(reviewed({...x,...patch}));
  held(evaluate(x,{...p,identityConfirmed:false},true,false,false,{apixabanRenalReviewConfirmed:true}));
  held(evaluate(x,p,false,false,false,{apixabanRenalReviewConfirmed:true}));
  held(evaluate({...x,additionalSafety:{...x.additionalSafety,apixabanSevereRenalConfirmed:true}},p,true));
  if(indication==='PE'){
   for(const finding of ['Yes','Unknown'])held(reviewed({...x,clinicalInfo:{...x.clinicalInfo,hemodynamicallyUnstablePE:finding}}));
  }
 }
 const ui=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(ui,/apixabanRenalKey===context&&referenceKey===context&&identityKey===key/);
 assert.match(ui,/apixabanRenalReviewConfirmed:apixabanRenalConfirmed/);
 assert.doesNotMatch(ui,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);
});

test('reviewed Rivaxa reference options reuse existing DVT and extended prevention rules only',()=>{
 const scenarios=[
  ['DVT','TREATMENT',1,20,null,'REVIEWED','15 mg','Twice daily for 21 days'],
  ['DVT','TREATMENT',22,20,null,'STANDARD','20 mg','Once daily'],
  ['DVT','TREATMENT',22,20,null,'PK_REDUCTION','15 mg','Once daily'],
  ['DVT','TREATMENT',22,40,null,'STANDARD','20 mg','Once daily'],
  ['DVT','TREATMENT',22,40,null,'PK_REDUCTION','15 mg','Once daily'],
  ...['DVT','PE'].flatMap(i=>[[i,'EXTENDED',null,20,'NOT_HIGH','REVIEWED','10 mg','Once daily'],[i,'EXTENDED',null,40,'HIGH','REVIEWED','20 mg','Once daily'],[i,'EXTENDED',null,76,'HIGH','REVIEWED','20 mg','Once daily']])
 ];
 for(const mode of ['generic','other'])for(const [indication,treatmentPhase,day,crcl,risk,choice,dose,frequency] of scenarios){
  const raw=String((140-70)*75/(72*crcl));
  const labs={...fixture.laboratoryVitals,serumCreatinineRaw:raw,serumCreatinine:Number(raw),crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:raw})};
  const clinicalInfo={...fixture.clinicalInfo,indication,treatmentPhase,rivaroxabanTreatmentDay:day,majorBleedingLesion:'No',currentAnticoagulant:'Rivaroxaban',treatmentStatus:'Already on NOAC',priorVteTreatmentCompleted:treatmentPhase==='EXTENDED'?'Yes':'Unknown',completedTreatmentMonths:treatmentPhase==='EXTENDED'?6:undefined,extendedVteRecurrenceRisk:risk,hemodynamicallyUnstablePE:'No'};
  const x={...fixture,drug:'Rivaroxaban',currentAnticoagulant:'Rivaroxaban',clinicalInfo,laboratoryVitals:labs};
  const p=pack('Rivaroxaban',{mode,brand:mode==='other'?'Rovor':'',strength:'20'});
  const check=(i=x,pk=p,c=choice,confirmed=true)=>evaluate(i,pk,confirmed,false,false,{rivaroxabanReviewChoice:c});
  held(check(x,p,''));held(check(x,p,true));held(check(x,p,choice,false));held(check(x,{...p,identityConfirmed:false}));held(check(x,{...p,strength:'2.5'}));
  const result=check();assert.deepEqual([result.reference?.dose,result.reference?.frequency],[dose,frequency],JSON.stringify(result));
  assert.equal(result.candidate,null);assert.equal(result.actualProductAuthorized,false);assert.equal(result.actionable,false);
  assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  for(const patch of [
   {laboratoryVitals:{...labs,activeBleeding:'Yes'}},{laboratoryVitals:{...labs,activeBleeding:'Unknown'}},
   {laboratoryVitals:{...labs,renalReplacementStatus:'INTERMITTENT_HEMODIALYSIS'}},
   {laboratoryVitals:{...labs,renalFunctionStability:'UNKNOWN'}},{laboratoryVitals:{...labs,serumCreatinineRaw:undefined}},
   {clinicalInfo:{...clinicalInfo,majorBleedingLesion:'Yes'}},{clinicalInfo:{...clinicalInfo,majorBleedingLesion:'Unknown'}},
   {medicationReconciliationStatus:'NOT_PERFORMED'},{medicationReconciliationStatus:'COMPLETE',medications:['ketoconazole']},
   {isSwitching:'Yes'}
  ])held(check({...x,...patch}));
  if(treatmentPhase==='EXTENDED'){
   held(check({...x,clinicalInfo:{...clinicalInfo,priorVteTreatmentCompleted:'No'}}));
   held(check({...x,clinicalInfo:{...clinicalInfo,completedTreatmentMonths:5}}));
  }
  if(indication==='PE')for(const finding of ['Yes','Unknown'])held(check({...x,clinicalInfo:{...clinicalInfo,hemodynamicallyUnstablePE:finding}}));
  // Even a valid synthetic review choice is no acute PE authorization.
  held(check({...x,clinicalInfo:{...clinicalInfo,indication:'PE',treatmentPhase:'TREATMENT',rivaroxabanTreatmentDay:22}}));
 }
 const ui=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(ui,/rivaroxabanReview\?\.context===context&&referenceKey===context&&identityKey===key/);
 assert.doesNotMatch(ui,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);
});

// Ingredient-only documentary references do not confer actual product authorization.
const ingredientPack=drug=>({mode:'ingredient',ingredient:drug,ingredientOnlyConfirmed:true,identityConfirmed:false});
const ingredientInput=(drug,extra={})=>({...input105(drug,'NVAF',extra),...extra,drug,clinicalInfo:{...input105(drug,'NVAF',extra).clinicalInfo,majorBleedingLesion:'No',...extra.clinicalInfo}});
const ingredientEvaluate=(i,p=ingredientPack(i.drug),confirmed=true)=>evaluate(i,p,confirmed,false,true,{named105Confirmed:true,vteConfirmed:true});
for(const [drug,dose,frequency] of [['Apixaban','5 mg','Twice daily'],['Rivaroxaban','20 mg','Once daily'],['Dabigatran','150 mg','Twice daily'],['Edoxaban','60 mg','Once daily']])test('ingredient-only stable NVAF reference '+drug,()=>{
 const i=ingredientInput(drug),r=ingredientEvaluate(i);
 assert105(r,dose,frequency);assert.equal(r.referenceOnly,true);assert.equal(r.evidence.clinicalReleaseAuthorized,false);assert.ok(r.evidence.sources.length>=2);
 assert.equal(validIndiaPack(ingredientPack(drug),drug),false);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
});
test('ingredient-only confirmation cannot assert a brand, strength or actual product authorization',()=>{
 const i=ingredientInput('Apixaban');
 for(const change of [{ingredientOnlyConfirmed:false},{identityConfirmed:true},{brand:'Eliquis'},{strength:'5'},{form:'tablet'},{ingredient:'Edoxaban'}])held(ingredientEvaluate(i,{...ingredientPack(i.drug),...change}));
 held(ingredientEvaluate(i,ingredientPack(i.drug),false));
});
test('ingredient-only unresolved data, unsafe findings and nonconcordant evidence stay held',()=>{
 for(const drug of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban']){
  const i=ingredientInput(drug);
  for(const change of [{clinicalInfo:{activeMajorBleeding:'Yes'}},{clinicalInfo:{majorBleedingLesion:'Unknown'}},{clinicalInfo:{majorBleedingLesion:'Yes'}},{clinicalInfo:{cardioversionRequested:'Unknown'}},{clinicalInfo:{mechanicalValve:'Yes'}},{laboratoryVitals:{activeBleeding:'Unknown'}},{laboratoryVitals:{renalReplacementStatus:'DIALYSIS'}},{laboratoryVitals:{crcl:null}},{medications:['ketoconazole']},{medicationReconciliationStatus:'INCOMPLETE'},{isSwitching:'Yes'}]){
   const modified={...i,...change,clinicalInfo:{...i.clinicalInfo,...change.clinicalInfo},laboratoryVitals:{...i.laboratoryVitals,...change.laboratoryVitals}};
   held(ingredientEvaluate(modified));
  }
 }
 for(const drug of ['Dabigatran','Rivaroxaban']){
  const i=ingredientInput(drug,{clinicalInfo:{indication:'PE'}});
  held(ingredientEvaluate(i));assert.equal(ingredientEvaluate(i).evidence.status,'REVIEW_REQUIRED');
 }
});
test('ingredient-only concordant documented treatment phases use existing calculations',()=>{
 for(const [drug,day,dose,frequency] of [['Apixaban',1,'10 mg','Twice daily'],['Apixaban',8,'5 mg','Twice daily'],['Rivaroxaban',1,'15 mg','Twice daily for 21 days'],['Rivaroxaban',22,'20 mg','Once daily']]){
  const i=ingredientInput(drug,{currentAnticoagulant:drug,clinicalInfo:{indication:'DVT',treatmentStatus:'Already on NOAC',currentAnticoagulant:drug,treatmentPhase:'TREATMENT',apixabanTreatmentDay:day,rivaroxabanTreatmentDay:day}});
  assert105(ingredientEvaluate(i),dose,frequency);
  held(ingredientEvaluate({...i,clinicalInfo:{...i.clinicalInfo,treatmentPhase:''}}));
 }
});

test('ingredient-only corroborated oral pairs reuse unchanged full clinical and interaction evaluation',()=>{
 for(const [drug,medicine,dose,frequency] of [['Apixaban','atenolol','5 mg','Twice daily'],['Apixaban','famotidine','5 mg','Twice daily'],['Rivaroxaban','omeprazole','20 mg','Once daily'],['Rivaroxaban','atorvastatin','20 mg','Once daily'],['Rivaroxaban','digoxin','20 mg','Once daily']]){
  const i=withMedication(ingredientInput(drug),verifiedOral(medicine));
  const r=ingredientEvaluate(i);
  assert105(r,dose,frequency);assert.equal(r.evidence.clinicalReleaseAuthorized,false);
  assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
  for(const [field,value] of [['routeConfirmed',false],['route','Topical'],['ingredientResolutionStatus','unresolved'],['genericName','ketoconazole'],['name','ketoconazole'],['activeIngredient','ketoconazole'],['ingredients',[medicine,'aspirin']]])held(ingredientEvaluate(withMedication(ingredientInput(drug),verifiedOral(medicine,{[field]:value}))));
  held(ingredientEvaluate({...i,medicationReconciliationStatus:'EMPTY_CONFIRMED'}));
  held(ingredientEvaluate({...i,medications:[...i.medications,verifiedOral('aspirin')]}));
  held(ingredientEvaluate({...i,medications:[...i.medications,...i.medications]}));
  held(ingredientEvaluate({...i,clinicalInfo:{...i.clinicalInfo,activeMajorBleeding:'Yes'}}));
  held(ingredientEvaluate({...i,laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}}));
  held(ingredientEvaluate({...i,medicationEntry:{name:'unreconciled'}}));
 }
});
test('ingredient-only uncorroborated medication pairs and other agents remain held',()=>{
 for(const [drug,med] of [['Apixaban','omeprazole'],['Apixaban','paracetamol'],['Rivaroxaban','atenolol'],['Dabigatran','famotidine'],['Edoxaban','omeprazole']]){
  const r=ingredientEvaluate(withMedication(ingredientInput(drug),verifiedOral(med)));
  held(r);assert.equal(r.evidence.status,'REVIEW_REQUIRED');
 }
});
test('corroborated oral pair does not replace indication, phase or renal dose logic',()=>{
 const reduced=ingredientInput('Apixaban');reduced.patient={...reduced.patient,age:80,weight:60};reduced.laboratoryVitals.crcl=calculateCockcroftGault({ageYears:80,weightKg:60,sex:'male',creatinineMgDl:1.1});
 const a=withMedication(reduced,verifiedOral('famotidine'));
 assert105(ingredientEvaluate(a),'2.5 mg','Twice daily');
 const renal=ingredientInput('Rivaroxaban',{laboratoryVitals:{...fixture.laboratoryVitals,serumCreatinine:1.8,serumCreatinineRaw:'1.8',crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:1.8})}});
 assert105(ingredientEvaluate(withMedication(renal,verifiedOral('omeprazole'))),'15 mg','Once daily');
 for(const [drug,medicine,day,dose,frequency] of [['Apixaban','atenolol',7,'10 mg','Twice daily'],['Apixaban','famotidine',8,'5 mg','Twice daily'],['Rivaroxaban','omeprazole',22,'20 mg','Once daily']]){
  const i=withMedication(ingredientInput(drug,{currentAnticoagulant:drug,clinicalInfo:{indication:'DVT',treatmentStatus:'Already on NOAC',currentAnticoagulant:drug,treatmentPhase:'TREATMENT',apixabanTreatmentDay:day,rivaroxabanTreatmentDay:day}}),verifiedOral(medicine));
  assert105(ingredientEvaluate(i),dose,frequency);
  held(ingredientEvaluate({...i,clinicalInfo:{...i.clinicalInfo,treatmentPhase:''}}));
 }
});
test('ingredient pair is reachable using the real medication form RxNorm record shape',()=>{
 const i=ingredientInput('Apixaban');
 const m={name:'atenolol 50 MG Oral Tablet',source:'RxNorm',rxnormId:'197380',ingredients:[{name:'atenolol'}],ingredientResolutionStatus:'resolved',route:'Oral',routeConfirmed:true,dose:'50 mg',frequency:'Once daily'};
 assert105(ingredientEvaluate(withMedication(i,m)),'5 mg','Twice daily');
 for(const patch of [{rxnormId:''},{source:'Manual'},{genericName:'ketoconazole'},{name:'ketoconazole'},{ingredients:[]},{routeConfirmed:false}])held(ingredientEvaluate(withMedication(i,{...m,...patch})));
});

const ingredientDabVte=(indication,phase='TREATMENT')=>{
 const i=input105('Dabigatran',indication,{clinicalInfo:{majorBleedingLesion:'No',treatmentPhase:phase,priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6}});
 return i;
};
const ingredientVteEval=(i,confirm=true,extra={})=>evaluate(i,ingredientPack(i.drug),true,false,false,{named105Confirmed:true,vteConfirmed:true,dabigatranVteConsensusConfirmed:confirm,...extra});
for(const indication of ['DVT','PE'])for(const phase of ['TREATMENT','EXTENDED'])test('ingredient dabigatran ongoing '+indication+' '+phase+' documented reference only',()=>{
 const i=ingredientDabVte(indication,phase);
 const r=ingredientVteEval(i);
 assert105(r,'150 mg','Twice daily');
 assert.equal(r.evidence.clinicalReleaseAuthorized,false);assert.match(r.evidence.reason,/AFOGATRAN indication wording/);
 assert.ok(r.evidence.sources.some(s=>s.name.includes('CDSCO')));
 assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 held(ingredientVteEval(i,false));held(ingredientVteEval(i,'true'));held(ingredientVteEval(i,true,{named105Confirmed:false}));held(ingredientVteEval(i,true,{vteConfirmed:false}));
});
test('ingredient dabigatran VTE overlap rejects transitions, unresolved risks and nonoverlapping dosing',()=>{
 const i=ingredientDabVte('PE');
 for(const c of [{initialParenteralDays:4},{initialParenteralDays:11},{initialParenteralDays:null},{initialParenteralDays:5.5},{treatmentPhase:'INITIAL'},{treatmentPhase:'CONTINUATION'},{currentAnticoagulant:'None'},{treatmentStatus:'Newly diagnosed'},{activeCancer:'Yes'},{anemia:'Unknown'},{hestiaInstability:'Yes'},{hestiaThrombolysis:'Unknown'},{majorBleedingLesion:'Yes'},{activeMajorBleeding:'Unknown'},{treatmentPhase:'EXTENDED',completedTreatmentMonths:5.9}])held(ingredientVteEval({...i,clinicalInfo:{...i.clinicalInfo,...c}}));
 for(const changes of [{isSwitching:'Yes'},{currentAnticoagulant:'Warfarin'},{medications:[verifiedOral('verapamil')],medicationReconciliationStatus:'COMPLETE'},{patient:{...i.patient,age:75}},{laboratoryVitals:{...i.laboratoryVitals,crcl:50}},{laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}}])held(ingredientVteEval({...i,...changes}));
});

const ingredientRivaExtended=indication=>{
 const i=input105('Rivaroxaban',indication,{clinicalInfo:{majorBleedingLesion:'No',treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6,extendedVteRecurrenceRisk:'NOT_HIGH',hestiaInstability:'No',hestiaThrombolysis:'No'}});
 return {...i,drug:'Rivaroxaban'};
};
const ingredientRivaExtendedEval=(i,choice='REVIEWED')=>evaluate(i,ingredientPack(i.drug),true,false,false,{rivaroxabanReviewChoice:choice});
for(const indication of ['DVT','PE'])test('ingredient rivaroxaban standard recurrence prevention '+indication+' reference only',()=>{
 const i=ingredientRivaExtended(indication),r=ingredientRivaExtendedEval(i);
 assert105(r,'10 mg','Once daily');assert.match(r.evidence.reason,/10 mg authorization/);assert.equal(r.evidence.clinicalReleaseAuthorized,false);
 assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 for(const choice of ['',true,'STANDARD','PK_REDUCTION'])held(ingredientRivaExtendedEval(i,choice));
 for(const c of [{extendedVteRecurrenceRisk:'HIGH'},{extendedVteRecurrenceRisk:'Unknown'},{completedTreatmentMonths:5.9},{priorVteTreatmentCompleted:'No'},{activeCancer:'Unknown'},{anemia:'Yes'},{bleedingHistory:'Unknown'},{majorBleedingLesion:'Yes'},{activeMajorBleeding:'Unknown'}])held(ingredientRivaExtendedEval({...i,clinicalInfo:{...i.clinicalInfo,...c}}));
 for(const changes of [{isSwitching:'Yes'},{currentAnticoagulant:'None'},{medications:[verifiedOral('omeprazole')],medicationReconciliationStatus:'COMPLETE'},{laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}},{laboratoryVitals:{...i.laboratoryVitals,crcl:40}}])held(ingredientRivaExtendedEval({...i,...changes}));
 if(indication==='PE'){
  for(const val of ['Yes','Unknown',undefined])for(const field of ['hestiaInstability','hestiaThrombolysis'])held(ingredientRivaExtendedEval({...i,clinicalInfo:{...i.clinicalInfo,[field]:val}}));
  for(const val of ['Yes','Unknown'])held(ingredientRivaExtendedEval({...i,clinicalInfo:{...i.clinicalInfo,hemodynamicallyUnstablePE:val}}));
  held(ingredientRivaExtendedEval({...i,clinicalInfo:{...i.clinicalInfo,treatmentPhase:'TREATMENT',rivaroxabanTreatmentDay:22}}));
 }
});

const preservedEdoxVte=(indication,crcl=90,weight=75,phase='TREATMENT')=>{
 const raw=String((140-70)*weight/(72*crcl));
 const input=vteSup({patient:{weight},clinicalInfo:{indication,majorBleedingLesion:'No',hestiaInstability:'No',hestiaThrombolysis:'No',treatmentPhase:phase,priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6}});
 return {...input,laboratoryVitals:{...input.laboratoryVitals,serumCreatinine:Number(raw),serumCreatinineRaw:raw,crcl:calculateCockcroftGault({ageYears:70,weightKg:weight,sex:'male',creatinineMgDl:raw})}};
};
const preservedEval=(i,confirm=true,extra={})=>evaluate(i,ingredientPack(i.drug),true,false,true,{vteConfirmed:true,recurrence105Confirmed:true,edoxabanPreservedRenalVteConfirmed:confirm,...extra});
for(const indication of ['DVT','PE'])for(const phase of ['TREATMENT','EXTENDED'])test('ingredient edoxaban preserved renal '+indication+' '+phase+' reference only',()=>{
 for(const [weight,dose] of [[75,'60 mg'],[60,'30 mg']]){
  const i=preservedEdoxVte(indication,90,weight,phase),r=preservedEval(i);
  assert105(r,dose,'Once daily');assert.equal(r.evidence.clinicalReleaseAuthorized,false);assert.match(r.evidence.reason,/NVAF efficacy caution/);
  assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
  held(preservedEval(i,false));held(preservedEval(i,'true'));held(preservedEval(i,true,{vteConfirmed:false}));
  if(phase==='EXTENDED')held(preservedEval(i,true,{recurrence105Confirmed:false}));
  held(vteEval(i)); // named/product-specific pathway unchanged
 }
});
test('ingredient edoxaban preserved renal VTE does not expand NVAF or uncertain cases',()=>{
 const i=preservedEdoxVte('PE');
 for(const patch of [{hestiaInstability:'Unknown'},{hestiaThrombolysis:'Yes'},{hestiaInstability:undefined},{activeCancer:'Yes'},{activeMajorBleeding:'Unknown'},{initialParenteralDays:4},{treatmentPhase:'INITIAL'},{indication:'NVAF'},{majorBleedingLesion:'Yes'}])held(preservedEval({...i,clinicalInfo:{...i.clinicalInfo,...patch}}));
 for(const patch of [{isSwitching:'Yes'},{currentAnticoagulant:'None'},{medications:[verifiedOral('ketoconazole')],medicationReconciliationStatus:'COMPLETE'},{patient:{...i.patient,age:80}},{laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}},{laboratoryVitals:{...i.laboratoryVitals,crcl:91}}])held(preservedEval({...i,...patch}));
 held(preservedEval(preservedEdoxVte('PE',96)));
});

test('new Rivaxa–Rovor pair agreement retains renal dose and VTE phase safeguards',()=>{
 const renal=ingredientInput('Rivaroxaban',{laboratoryVitals:{...fixture.laboratoryVitals,serumCreatinine:1.8,serumCreatinineRaw:'1.8',crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:1.8})}});
 for(const medicine of ['atorvastatin','digoxin']){
  const r=ingredientEvaluate(withMedication(renal,verifiedOral(medicine)));
  assert105(r,'15 mg','Once daily');
  if(medicine==='digoxin')assert.match(r.evidence.reason,/digoxin monitoring/);
  const dvt=withMedication(ingredientInput('Rivaroxaban',{currentAnticoagulant:'Rivaroxaban',clinicalInfo:{indication:'DVT',treatmentStatus:'Already on NOAC',currentAnticoagulant:'Rivaroxaban',treatmentPhase:'TREATMENT',rivaroxabanTreatmentDay:22}}),verifiedOral(medicine));
  assert105(ingredientEvaluate(dvt),'20 mg','Once daily');
  held(ingredientEvaluate({...dvt,clinicalInfo:{...dvt.clinicalInfo,indication:'PE'}}));
  held(ingredientEvaluate({...dvt,medications:[...dvt.medications,verifiedOral('ketoconazole')]}));
 }
});

const dualReference=(i,confirmed=true)=>evaluate(i,ingredientPack(i.drug),true,false,true,{named105Confirmed:true,vteConfirmed:true,multiplePairwiseReviewConfirmed:confirmed});
const dualMedication=(i,names)=>({...i,medications:names.map(name=>verifiedOral(name)),medicationReconciliationStatus:'COMPLETE'});
for(const [drug,names,dose,frequency] of [['Apixaban',['atenolol','famotidine'],'5 mg','Twice daily'],['Rivaroxaban',['atorvastatin','omeprazole'],'20 mg','Once daily']]){
 test('independently reviewed NVAF dual oral list is reference only: '+drug,()=>{
  const i=dualMedication(ingredientInput(drug),names);
  for(const meds of [i.medications,[...i.medications].reverse()]){
   const r=dualReference({...i,medications:meds});
   assert105(r,dose,frequency);
   assert.equal(r.evidence.multiplePairwiseReviewRequired,true);
   assert.equal(r.evidence.medicationEvidence.records.length,2);
   assert.match(r.evidence.reason,/combination was not established/);
   assert.equal(evaluateNoacDoseCandidate({...i,medications:meds}).candidate,null);
  }
  held(dualReference(i,false));held(dualReference(i,'true'));
  const noReview=ingredientEvaluate(i);held(noReview);assert.equal(noReview.status,'REFERENCE_CONFIRMATION_REQUIRED');
 });
 test('dual oral review cannot override DDI, contraindications, identity or switching: '+drug,()=>{
  const i=dualMedication(ingredientInput(drug),names);
  for(const changes of [
    {medicationReconciliationStatus:'INCOMPLETE'},
    {medications:[...i.medications,verifiedOral('aspirin')]},
    {medications:[...i.medications,verifiedOral('ketoconazole')]},
    {medications:[i.medications[0],i.medications[0]]},
    {medications:[i.medications[0],{...i.medications[1],routeConfirmed:false}]},
    {medications:[i.medications[0],{...i.medications[1],genericName:'ketoconazole'}]},
    {medications:[i.medications[0],{...i.medications[1],name:'ketoconazole'}]},
    {clinicalInfo:{...i.clinicalInfo,activeMajorBleeding:'Yes'}},
    {laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}},
    {isSwitching:'Yes',currentAnticoagulant:'Warfarin'},
    {clinicalInfo:{...i.clinicalInfo,indication:'DVT',treatmentPhase:'TREATMENT'}},
    {medicationEntry:{name:'pending'}}
  ])held(dualReference({...i,...changes}));
 });
}
test('unreviewed combinations retain individual evidence without clearing the regimen',()=>{
 const i=dualMedication(ingredientInput('Rivaroxaban'),['atorvastatin','digoxin']);
 const r=dualReference(i);held(r);
 assert.equal(r.evidence.medicationEvidence.records.filter(x=>x.status==='PAIRWISE_DOCUMENTARY_AGREEMENT').length,2);
 assert.equal(r.evidence.multiplePairwiseReviewRequired,false);
 const mixed=dualReference(dualMedication(ingredientInput('Rivaroxaban'),['atorvastatin','ketoconazole']));
 held(mixed);assert.equal(mixed.evidence.medicationEvidence.records[1].status,'PAIRWISE_EVIDENCE_NOT_ESTABLISHED');
});
test('dual oral review UI is tied to current inputs and never persisted',()=>{
 const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(panel,/multiplePairwiseReviewConfirmed:ingredientOnly&&multiplePairwiseKey===context&&referenceKey===context&&identityKey===key/);
 assert.match(panel,/setMultiplePairwiseKey\(null\)/);
 assert.doesNotMatch(panel,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);
});

test('dual oral reference retains independently calculated renal and age/weight adjustments',()=>{
 const a=ingredientInput('Apixaban');a.patient={...a.patient,age:80,weight:60};
 a.laboratoryVitals.crcl=calculateCockcroftGault({ageYears:80,weightKg:60,sex:'male',creatinineMgDl:1.1});
 assert105(dualReference(dualMedication(a,['atenolol','famotidine'])),'2.5 mg','Twice daily');
 const r=ingredientInput('Rivaroxaban',{laboratoryVitals:{...fixture.laboratoryVitals,serumCreatinine:1.8,serumCreatinineRaw:'1.8',crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:1.8})}});
 assert105(dualReference(dualMedication(r,['atorvastatin','omeprazole'])),'15 mg','Once daily');
});
test('malformed list and contradictory embedded ingredient identity do not become reviewed pairs',()=>{
 const i=ingredientInput('Apixaban');
 for(const medications of [Array(1),[verifiedOral('atenolol'),,],[verifiedOral('atenolol',{ingredients:[{name:'atenolol',genericName:'ketoconazole'}]}),verifiedOral('famotidine')]]){
  const r=dualReference({...i,medications,medicationReconciliationStatus:'COMPLETE'});
  held(r);assert.equal(r.evidence.multiplePairwiseReviewRequired,false);
 }
});

test('dabigatran documentary pair findings identify studied, contraindication and exposure categories without clearing dose',()=>{
 for(const [name,kind] of [
  ['atorvastatin','STUDIED_PK_REVIEW'],['digoxin','STUDIED_PK_REVIEW'],
  ...['ketoconazole','itraconazole','ciclosporin','cyclosporine','dronedarone'].map(m=>[m,'CONTRAINDICATION_REVIEW']),
  ...['verapamil','amiodarone','quinidine','clarithromycin'].map(m=>[m,'EXPOSURE_REVIEW'])
 ]){
  const i=withMedication(ingredientInput('Dabigatran'),verifiedOral(name)),r=ingredientEvaluate(i);
  held(r);assert.equal(r.evidence.status,'REVIEW_REQUIRED');assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding.kind,kind);
  assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 }
});
test('edoxaban label-only reduction and non-reduction factors preserve held patient regimen',()=>{
 for(const [name,kind] of [
  ...['ciclosporin','cyclosporine','dronedarone','erythromycin','ketoconazole'].map(m=>[m,'LABEL_REDUCTION_FACTOR_REVIEW']),
  ...['amiodarone','quinidine','verapamil','digoxin'].map(m=>[m,'NO_ADDITIONAL_REDUCTION_FACTOR_REVIEW']),
  ...['azithromycin','clarithromycin','itraconazole','diltiazem','ritonavir'].map(m=>[m,'SOURCE_CONFLICT_REVIEW'])
 ]){
  const i=withMedication(ingredientInput('Edoxaban'),verifiedOral(name)),r=ingredientEvaluate(i);
  held(r);assert.equal(r.evidence.status,'REVIEW_REQUIRED');assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding.kind,kind);
  if(kind==='LABEL_REDUCTION_FACTOR_REVIEW'){assert.match(r.evidence.medicationEvidence.records[0].reviewFinding.detail,/30 mg once-daily label reduction factor/);assert.match(r.evidence.medicationEvidence.records[0].reviewFinding.detail,/not a patient dose/);}
  assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 }
});
test('multidrug documentary review preserves individual findings, never combines factors',()=>{
 const i={...ingredientInput('Edoxaban'),medications:['dronedarone','ketoconazole','digoxin','aspirin'].map(n=>verifiedOral(n)),medicationReconciliationStatus:'COMPLETE'};
 const r=ingredientEvaluate(i);held(r);
 assert.deepEqual(r.evidence.medicationEvidence.records.map(x=>x.reviewFinding?.kind),['LABEL_REDUCTION_FACTOR_REVIEW','LABEL_REDUCTION_FACTOR_REVIEW','NO_ADDITIONAL_REDUCTION_FACTOR_REVIEW','BLEEDING_REVIEW']);
 assert.equal(r.evidence.multiplePairwiseReviewRequired,false);
 assert.equal(r.evidence.actualProductAuthorized,false);
});
test('documentary findings reject uncertain route, conflicting ingredient, missing reconciliation and off-scope patient',()=>{
 const i=ingredientInput('Dabigatran');
 for(const m of [verifiedOral('digoxin',{routeConfirmed:false}),verifiedOral('digoxin',{route:'Topical'}),verifiedOral('digoxin',{ingredients:[{name:'digoxin',genericName:'ketoconazole'}]}),verifiedOral('digoxin',{genericName:'ketoconazole'}),verifiedOral('digoxin',{ingredientResolutionStatus:'unresolved'})]){
  const r=ingredientEvaluate(withMedication(i,m));held(r);assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding,undefined);
 }
 for(const changes of [{region:'EU'},{patient:{...i.patient,age:17}},{clinicalInfo:{...i.clinicalInfo,indication:'LVT'}},{medicationReconciliationStatus:'INCOMPLETE'}]){
  const r=ingredientEvaluate({...withMedication(i,verifiedOral('digoxin')),...changes});
  held(r);assert.ok(r.evidence.medicationEvidence.records.every(x=>!x.reviewFinding));
 }
});
test('brand-independent documentary DDI display is non-prescribing and not persisted',()=>{
 const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(panel,/Documentary interaction findings — clinician review required/);
 assert.match(panel,/No clinical interaction clearance or patient dose is established/);
 assert.doesNotMatch(panel,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);
});

const severeApixOverlapInput=(age,weight,scr)=>ingredientInput('Apixaban',{
 patient:{...ingredientInput('Apixaban').patient,age,weight},
 laboratoryVitals:{...ingredientInput('Apixaban').laboratoryVitals,serumCreatinine:scr,serumCreatinineRaw:String(scr),crcl:calculateCockcroftGault({ageYears:age,weightKg:weight,sex:'male',creatinineMgDl:scr})}
});
const severeApixOverlapEval=(i,reviewed=true)=>evaluate(i,ingredientPack(i.drug),true,false,false,{apixabanRenalReviewConfirmed:reviewed});
test('severe renal NVAF source overlap reuses reduced-dose shared candidate solely as ingredient reference',()=>{
 for(const [age,weight,scr] of [[80,75,2.5],[70,60,2.5],[80,72,4],[80,72,2.0001]]){
  const i=severeApixOverlapInput(age,weight,scr);
  assert.ok(i.laboratoryVitals.crcl>=15&&i.laboratoryVitals.crcl<30);
  const r=severeApixOverlapEval(i);
  assert105(r,'2.5 mg','Twice daily');
  assert.match(r.evidence.reason,/overlap/);
  assert.equal(r.referenceOnly,true);
  assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
  const no=severeApixOverlapEval(i,false);held(no);assert.equal(no.status,'RENAL_REVIEW_REQUIRED');
  held(severeApixOverlapEval(i,'true'));
 }
});
test('severe renal overlap does not extrapolate to one-criterion NVAF, VTE, dialysis or unsafe histories',()=>{
 const i=severeApixOverlapInput(80,72,4);
 held(severeApixOverlapEval(severeApixOverlapInput(70,75,3.5)));
 held(severeApixOverlapEval(severeApixOverlapInput(80,72,4.01)));
 for(const changes of [
  {clinicalInfo:{...i.clinicalInfo,indication:'DVT',treatmentPhase:'TREATMENT',apixabanTreatmentDay:1}},
  {clinicalInfo:{...i.clinicalInfo,indication:'PE',treatmentPhase:'TREATMENT',apixabanTreatmentDay:1}},
  {laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}},
  {laboratoryVitals:{...i.laboratoryVitals,renalFunctionStability:'UNKNOWN'}},
  {laboratoryVitals:{...i.laboratoryVitals,activeBleeding:'Unknown'}},
  {laboratoryVitals:{...i.laboratoryVitals,serumCreatinineRaw:'2.5'}},
  {clinicalInfo:{...i.clinicalInfo,majorBleedingLesion:'Yes'}},
  {clinicalInfo:{...i.clinicalInfo,activeMajorBleeding:'Yes'}},
  {clinicalInfo:{...i.clinicalInfo,cardioversionRequested:'Yes'}},
  {medications:[verifiedOral('atenolol')],medicationReconciliationStatus:'COMPLETE'},
  {medications:[verifiedOral('ketoconazole')],medicationReconciliationStatus:'COMPLETE'},
  {medicationReconciliationStatus:'INCOMPLETE'},
  {isSwitching:'Yes',currentAnticoagulant:'Warfarin'}
 ])held(severeApixOverlapEval({...i,...changes}));
});
test('CrCl 30 resumes ordinary ingredient NVAF criteria without severe renal review',()=>{
 const i=severeApixOverlapInput(80,72,2);
 assert.equal(i.laboratoryVitals.crcl,30);
 assert105(severeApixOverlapEval(i,false),'2.5 mg','Twice daily');
 assert.doesNotMatch(severeApixOverlapEval(i,false).evidence.reason,/severe-renal/);
});
test('ingredient severe renal review uses context-bound separate confirmation without persistence',()=>{
 const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(panel,/overlapping Pfizer India and Torrent Apixator severe-renal NVAF criteria/);
 assert.match(panel,/apixabanRenalKey===context&&referenceKey===context&&identityKey===key/);
 assert.doesNotMatch(panel,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);
});

test('ingredient edoxaban NVAF maintenance compares verified submitted dose without inferring pack identity',()=>{
 for(const [weight,crcl,submitted,expected] of [[75,76,'60','60 mg'],[75,76,'30','60 mg'],[60,76,'60','30 mg'],[60,76,'30','30 mg'],[75,45,'60','30 mg'],[75,45,'30','30 mg']]){
  const raw=String(70*weight/(72*crcl));
  const i=ingredientInput('Edoxaban',{currentAnticoagulant:'Edoxaban',currentDose:submitted,currentFrequency:'Once daily',patient:{...fixture.patient,age:70,weight,sbp:120},clinicalInfo:{currentAnticoagulant:'Edoxaban',treatmentStatus:'Already on NOAC'},laboratoryVitals:{...fixture.laboratoryVitals,serumCreatinine:Number(raw),serumCreatinineRaw:raw,serumCreatinineUnit:'mg/dL',crcl:calculateCockcroftGault({ageYears:70,weightKg:weight,sex:'male',creatinineMgDl:raw})}});
  const r=evaluate(i,ingredientPack(i.drug),true,false,true,{maintenanceConfirmed:true});
  assert105(r,expected,'Once daily');assert.equal(r.maintenanceComparison.status,submitted+' mg'===expected?'REFERENCE_FIELDS_MATCH_REVIEW_REQUIRED':'REFERENCE_DISCREPANCY_REVIEW_REQUIRED');
  assert.equal(r.maintenanceComparison.actualProductAuthorized,false);assert.equal(r.maintenanceComparison.candidate,null);
  assert.ok(r.maintenanceComparison.monitoringReview.some(line=>line.includes('No actual product')));
  assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
  for(const value of [false,undefined,'true',1])held(evaluate(i,ingredientPack(i.drug),true,false,true,{maintenanceConfirmed:value}));
  held(evaluate({...i,currentDose:'15'},ingredientPack(i.drug),true,false,true,{maintenanceConfirmed:true}));
  held(evaluate({...i,currentFrequency:'Twice daily'},ingredientPack(i.drug),true,false,true,{maintenanceConfirmed:true}));
  held(evaluate({...i,isSwitching:'Yes'},ingredientPack(i.drug),true,false,true,{maintenanceConfirmed:true}));
  held(evaluate({...i,clinicalInfo:{...i.clinicalInfo,activeMajorBleeding:'Unknown'}},ingredientPack(i.drug),true,false,true,{maintenanceConfirmed:true}));
  held(evaluate({...i,medications:[verifiedOral('digoxin')],medicationReconciliationStatus:'COMPLETE'},ingredientPack(i.drug),true,false,true,{maintenanceConfirmed:true}));
 }
});
test('ingredient edoxaban ongoing high-clearance VTE needs distinct clinician review, never changes NVAF or named scope',()=>{
 for(const indication of ['DVT','PE'])for(const phase of ['TREATMENT','EXTENDED'])for(const crcl of [96,105,119.9])for(const [weight,dose] of [[75,'60 mg'],[60,'30 mg']]){
  const i=preservedEdoxVte(indication,crcl,weight,phase);
  assert105(preservedEval(i,true,{edoxabanHighClearanceVteConfirmed:true}),dose,'Once daily');
  assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
  for(const value of [false,undefined,'true',1])held(preservedEval(i,true,{edoxabanHighClearanceVteConfirmed:value}));
  held(preservedEval(i,false,{edoxabanHighClearanceVteConfirmed:true}));
  held(vteEval(i,true,{edoxabanHighClearanceVteConfirmed:true}));
 }
 const i=preservedEdoxVte('PE',105);
 const run=x=>preservedEval(x,true,{edoxabanHighClearanceVteConfirmed:true});
 for(const patch of [{indication:'NVAF'},{hestiaInstability:'Unknown'},{hestiaThrombolysis:'Yes'},{initialParenteralDays:4},{activeCancer:'Unknown'},{activeMajorBleeding:'Yes'},{majorBleedingLesion:'Unknown'}])held(run({...i,clinicalInfo:{...i.clinicalInfo,...patch}}));
 for(const patch of [{isSwitching:'Yes'},{currentAnticoagulant:'None'},{medications:[verifiedOral('dronedarone')],medicationReconciliationStatus:'COMPLETE'},{patient:{...i.patient,age:80}},{laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}}])held(run({...i,...patch}));
 held(run(preservedEdoxVte('PE',121)));
});

const highRivaExtended=(indication,age=70,weight=75,target=70)=>{
 const i=ingredientRivaExtended(indication),raw=String((140-age)*weight/(72*target));
 return {...i,patient:{...i.patient,age,weight},clinicalInfo:{...i.clinicalInfo,extendedVteRecurrenceRisk:'HIGH'},
 laboratoryVitals:{...i.laboratoryVitals,serumCreatinine:Number(raw),serumCreatinineRaw:raw,crcl:calculateCockcroftGault({ageYears:age,weightKg:weight,sex:'male',creatinineMgDl:raw})}};
};
for(const indication of ['DVT','PE'])for(const [age,weight,crcl] of [[66,75,50],[70,75,70],[75,60,76],[80,60,95],[66,55,95]])test('ingredient higher recurrence prevention '+[indication,age,weight,crcl].join(' '),()=>{
 const i=highRivaExtended(indication,age,weight,crcl),r=ingredientRivaExtendedEval(i,'HIGH_RISK_REVIEWED');
 assert105(r,'20 mg','Once daily');assert.match(r.evidence.reason,/Cipla Rivazest/);assert.match(r.evidence.reason,/not brand-wide agreement/);
 assert.equal(r.evidence.clinicalReleaseAuthorized,false);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 for(const choice of ['REVIEWED','STANDARD','PK_REDUCTION',true,''])held(ingredientRivaExtendedEval(i,choice));
});
for(const indication of ['DVT','PE'])test('ingredient higher recurrence prevention '+indication+' preserves all existing scope restrictions',()=>{
 const i=highRivaExtended(indication),run=x=>ingredientRivaExtendedEval(x,'HIGH_RISK_REVIEWED');
 for(const patch of [{extendedVteRecurrenceRisk:'Unknown'},{extendedVteRecurrenceRisk:'NOT_HIGH'},{completedTreatmentMonths:5.99},
 {priorVteTreatmentCompleted:'No'},{treatmentPhase:'TREATMENT'},{activeCancer:'Yes'},{anemia:'Unknown'},{bleedingHistory:'Yes'},
 {majorBleedingLesion:'Unknown'},{activeMajorBleeding:'Yes'},{currentAnticoagulant:'Warfarin'}])held(run({...i,clinicalInfo:{...i.clinicalInfo,...patch}}));
 for(const patch of [{currentAnticoagulant:'None'},{isSwitching:'Yes'},{medications:[verifiedOral('omeprazole')],medicationReconciliationStatus:'COMPLETE'},
 {medicationReconciliationStatus:'UNKNOWN'},{laboratoryVitals:{...i.laboratoryVitals,renalFunctionStability:'UNSTABLE'}},
 {laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}},{laboratoryVitals:{...i.laboratoryVitals,crcl:65}}])held(run({...i,...patch}));
 for(const crcl of [20,30,49])held(run(highRivaExtended(indication,70,75,crcl)));
 if(indication==='PE')for(const field of ['hemodynamicallyUnstablePE','hestiaInstability','hestiaThrombolysis'])for(const value of ['Yes','Unknown'])held(run({...i,clinicalInfo:{...i.clinicalInfo,[field]:value}}));
 held(evaluate(i,ingredientPack(i.drug),false,false,false,{rivaroxabanReviewChoice:'HIGH_RISK_REVIEWED'}));
});
test('ingredient higher recurrence option remains separately selected and context-bound in UI',()=>{
 const ui=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(ui,/value="HIGH_RISK_REVIEWED"/);assert.match(ui,/no suspected acute recurrence/);assert.match(ui,/Rivazest does not establish/);assert.match(ui,/rivaroxabanReview\?\.context===context/);
});

for(const indication of ['DVT','PE'])for(const crcl of [30,35,40,49])test('ingredient moderate-renal standard extended '+indication+' '+crcl,()=>{
 const x=highRivaExtended(indication,70,75,crcl);
 const i={...x,clinicalInfo:{...x.clinicalInfo,extendedVteRecurrenceRisk:'NOT_HIGH'}};
 const r=ingredientRivaExtendedEval(i,'MODERATE_RENAL_EXTENDED_REVIEWED');
 assert105(r,'10 mg','Once daily');assert.match(r.evidence.reason,/no further dose change/);assert.match(r.evidence.reason,/10 mg authorization/);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 for(const wrong of ['REVIEWED','HIGH_RISK_REVIEWED','',true])held(ingredientRivaExtendedEval(i,wrong));
});
test('reviewed moderate-renal extended scope rejects high recurrence, switching, renal mismatch and additional safety findings',()=>{
 const x=highRivaExtended('PE',70,75,40),i={...x,clinicalInfo:{...x.clinicalInfo,extendedVteRecurrenceRisk:'NOT_HIGH'}},run=x=>ingredientRivaExtendedEval(x,'MODERATE_RENAL_EXTENDED_REVIEWED');
 for(const changes of [{extendedVteRecurrenceRisk:'HIGH'},{extendedVteRecurrenceRisk:'Unknown'},{completedTreatmentMonths:5},{priorVteTreatmentCompleted:'No'},{activeCancer:'Yes'},{hestiaInstability:'Unknown'},{activeMajorBleeding:'Yes'},{treatmentPhase:'TREATMENT'}])held(run({...i,clinicalInfo:{...i.clinicalInfo,...changes}}));
 for(const changes of [{isSwitching:'Yes'},{medications:[verifiedOral('digoxin')],medicationReconciliationStatus:'COMPLETE'},{laboratoryVitals:{...i.laboratoryVitals,crcl:41}},{laboratoryVitals:{...i.laboratoryVitals,renalFunctionStability:'UNSTABLE'}},{laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}}])held(run({...i,...changes}));
 for(const crcl of [20,29,50,75]){const x=highRivaExtended('PE',70,75,crcl);held(run({...x,clinicalInfo:{...x.clinicalInfo,extendedVteRecurrenceRisk:'NOT_HIGH'}}));}
});

const preservedNvafEdox=(age,weight,target,submitted='60')=>{
 const raw=String((140-age)*weight/(72*target));
 return ingredientInput('Edoxaban',{currentAnticoagulant:'Edoxaban',currentDose:submitted,currentFrequency:'Once daily',patient:{...fixture.patient,age,weight,sbp:120},clinicalInfo:{currentAnticoagulant:'Edoxaban',treatmentStatus:'Already on NOAC'},laboratoryVitals:{...fixture.laboratoryVitals,serumCreatinine:Number(raw),serumCreatinineRaw:raw,serumCreatinineUnit:'mg/dL',crcl:calculateCockcroftGault({ageYears:age,weightKg:weight,sex:'male',creatinineMgDl:raw})}});
};
const preservedNvafReview=(i,extra={})=>evaluate(i,ingredientPack(i.drug),true,false,true,{maintenanceConfirmed:true,edoxabanPreservedRenalNvafConfirmed:true,...extra});
for(const age of [66,70,75])for(const weight of [65,75,85])for(const crcl of [81,90,94.9])test('ongoing ingredient edoxaban higher-clearance NVAF '+[age,weight,crcl].join(' '),()=>{
 const i=preservedNvafEdox(age,weight,crcl);
 const r=preservedNvafReview(i); assert105(r,'60 mg','Once daily');
 assert.equal(r.reference.ruleId,'IN_SUPEXA_NVAF_PRESERVED_RENAL_MAINTENANCE_REFERENCE');
 assert.equal(r.maintenanceComparison.status,'REFERENCE_FIELDS_MATCH_REVIEW_REQUIRED');
 assert.ok(r.maintenanceComparison.monitoringReview.some(line=>line.includes('reduce edoxaban efficacy')));
 assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 assert.equal(preservedNvafReview({...i,currentDose:'30'}).maintenanceComparison.status,'REFERENCE_DISCREPANCY_REVIEW_REQUIRED');
 for(const value of [false,undefined,'true',1])held(preservedNvafReview(i,{edoxabanPreservedRenalNvafConfirmed:value}));
 held(preservedNvafReview(i,{maintenanceConfirmed:false}));
 for(const patch of [{isSwitching:'Yes'},{currentDose:'15'},{currentFrequency:'Twice daily'},{medications:[verifiedOral('digoxin')],medicationReconciliationStatus:'COMPLETE'},{laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}},{laboratoryVitals:{...i.laboratoryVitals,renalFunctionStability:'UNKNOWN'}},{clinicalInfo:{...i.clinicalInfo,activeMajorBleeding:'Unknown'}},{clinicalInfo:{...i.clinicalInfo,majorBleedingLesion:'Yes'}}])held(preservedNvafReview({...i,...patch}));
});
test('higher-clearance NVAF exception excludes initiation, named scope and out-of-range profiles',()=>{
 const i=preservedNvafEdox(70,75,90);
 held(preservedNvafReview({...i,currentAnticoagulant:'None',clinicalInfo:{...i.clinicalInfo,currentAnticoagulant:'None',treatmentStatus:'Newly diagnosed'}}));
 for(const args of [[70,75,95.1],[70,60,90],[80,75,90]])held(preservedNvafReview(preservedNvafEdox(...args)));
 // Exact limit, with a reproducible integer creatinine measurement.
 const edge=preservedNvafEdox(68,95,95);
 assert.equal(edge.laboratoryVitals.crcl,95);
 assert105(preservedNvafReview(edge),'60 mg','Once daily');
});
test('higher-clearance NVAF attestation is context bound, resets with maintenance and remains local',()=>{
 const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(panel,/edoxabanNvafClearanceKey===context&&maintenanceKey===context&&supexaKey===context&&referenceKey===context&&identityKey===key/);
 assert.match(panel,/setMaintenanceKey\(e.target.checked\?context:null\);setEdoxabanNvafClearanceKey\(null\)/);
 assert.doesNotMatch(panel,/localStorage|sessionStorage|apiFetch|onDraftChange|onNext/);
});

for(const indication of ['DVT','PE'])for(const crcl of [30,35,40,49.9])test('ingredient high recurrence moderate renal '+indication+' '+crcl,()=>{
 const i=highRivaExtended(indication,70,75,crcl);
 const r=ingredientRivaExtendedEval(i,'HIGH_MODERATE_RENAL_REVIEWED');
 assert105(r,'20 mg','Once daily');
 assert.equal(r.reference.ruleId,'RIVAROXABAN_INDIA_VTE_EXTENDED_HIGH_RISK_MODERATE_RENAL_STANDARD');
 assert.match(r.evidence.reason,/PK modelling/);assert.match(r.evidence.reason,/not brand-wide agreement/);
 assert.equal(r.evidence.clinicalReleaseAuthorized,false);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 for(const wrong of ['HIGH_RISK_REVIEWED','MODERATE_RENAL_EXTENDED_REVIEWED','REVIEWED','PK_REDUCTION','',true,undefined])held(ingredientRivaExtendedEval(i,wrong));
});
for(const indication of ['DVT','PE'])test('high recurrence moderate renal remains scoped '+indication,()=>{
 const i=highRivaExtended(indication,70,75,40),run=x=>ingredientRivaExtendedEval(x,'HIGH_MODERATE_RENAL_REVIEWED');
 for(const patch of [{extendedVteRecurrenceRisk:'NOT_HIGH'},{extendedVteRecurrenceRisk:'Unknown'},{completedTreatmentMonths:5.99},{priorVteTreatmentCompleted:'No'},{treatmentPhase:'TREATMENT'},{activeCancer:'Yes'},{anemia:'Unknown'},{bleedingHistory:'Yes'},{majorBleedingLesion:'Unknown'},{activeMajorBleeding:'Yes'},{currentAnticoagulant:'Warfarin'}])held(run({...i,clinicalInfo:{...i.clinicalInfo,...patch}}));
 for(const patch of [{currentAnticoagulant:'None'},{isSwitching:'Yes'},{medications:[verifiedOral('omeprazole')],medicationReconciliationStatus:'COMPLETE'},{medicationReconciliationStatus:'UNKNOWN'},{laboratoryVitals:{...i.laboratoryVitals,renalFunctionStability:'UNSTABLE'}},{laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}},{laboratoryVitals:{...i.laboratoryVitals,crcl:41}}])held(run({...i,...patch}));
 for(const crcl of [20,29,50,75])held(run(highRivaExtended(indication,70,75,crcl)));
 if(indication==='PE')for(const field of ['hemodynamicallyUnstablePE','hestiaInstability','hestiaThrombolysis'])for(const value of ['Yes','Unknown'])held(run({...i,clinicalInfo:{...i.clinicalInfo,[field]:value}}));
 held(evaluate(i,ingredientPack(i.drug),false,false,false,{rivaroxabanReviewChoice:'HIGH_MODERATE_RENAL_REVIEWED'}));
});
test('higher-intensity moderate-renal review control is distinct and context bound',()=>{
 const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(panel,/value="HIGH_MODERATE_RENAL_REVIEWED"/);
 assert.match(panel,/rivaroxabanReview\?\.context===context/);
 assert.match(panel,/15 mg renal reduction is based on PK modelling/);
});

// Documentary safety findings only: not routine-dose agreement and not a prescription.
const apixRivaPairs={
 Apixaban:{
  SYSTEMIC_INHIBITOR_AVOIDANCE_REVIEW:['ketoconazole','itraconazole','voriconazole','posaconazole','ritonavir'],
  EXPOSURE_REVIEW:['amiodarone','clarithromycin','diltiazem','fluconazole','quinidine','verapamil'],
  BLEEDING_AND_EXPOSURE_REVIEW:['naproxen'], DIRECTIONAL_PK_REVIEW:['digoxin'],
  BLEEDING_REVIEW:['aspirin','acetylsalicylic acid','clopidogrel','ibuprofen','diclofenac']
 },
 Rivaroxaban:{
  SYSTEMIC_INHIBITOR_AVOIDANCE_REVIEW:['ketoconazole','itraconazole','voriconazole','posaconazole','ritonavir'],
  EXPOSURE_REVIEW:['clarithromycin','fluconazole'],RENAL_EXPOSURE_REVIEW:['erythromycin'],AVOIDANCE_REVIEW:['dronedarone'],
  BLEEDING_REVIEW:['naproxen','aspirin','acetylsalicylic acid','clopidogrel','ibuprofen','diclofenac']
 }
};
for(const [drug,groups] of Object.entries(apixRivaPairs))for(const [kind,names] of Object.entries(groups))for(const name of names)test(drug+' '+name+' dual-source documentary '+kind,()=>{
 const i=withMedication(ingredientInput(drug),verifiedOral(name));const r=ingredientEvaluate(i);
 held(r);assert.equal(r.evidence.status,'REVIEW_REQUIRED');
 const rec=r.evidence.medicationEvidence.records[0];assert.equal(rec.status,'PAIRWISE_EVIDENCE_NOT_ESTABLISHED');
 assert.equal(rec.reviewFinding.kind,kind);assert.match(rec.reviewFinding.sections,drug==='Apixaban'?/Eliquis.*Apixator/:/Rivaxa.*Rovor/);
 assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
});
const inducerNames=['rifampicin','rifampin','phenytoin','carbamazepine','phenobarbital','phenobarbitone',"st john’s wort","st john's wort",'hypericum perforatum'];
for(const name of inducerNames)for(const drug of ['Apixaban','Rivaroxaban'])test(drug+' '+name+' induction phase comparison never clears dose',()=>{
 for(const [indication,phase,expected] of [
  ['NVAF',undefined,'INDUCTION_CAUTION_REVIEW'],
  ['DVT','INITIAL','INDUCTION_TREATMENT_AVOIDANCE_REVIEW'],
  ['PE','CONTINUATION','INDUCTION_TREATMENT_AVOIDANCE_REVIEW'],
  ['DVT','TREATMENT','INDUCTION_TREATMENT_AVOIDANCE_REVIEW'],
  ['PE','EXTENDED','INDUCTION_CAUTION_REVIEW'],
  ['DVT','UNKNOWN','INDUCTION_PHASE_UNRESOLVED_REVIEW']
 ]){
  const i=ingredientInput(drug);
  Object.assign(i.clinicalInfo,{indication,treatmentPhase:phase,...(phase==='EXTENDED'?{priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6,treatmentStatus:'Already on NOAC',currentAnticoagulant:drug}:{})});
  if(phase==='EXTENDED')i.currentAnticoagulant=drug;
  const x=withMedication(i,verifiedOral(name)),r=ingredientEvaluate(x);
  held(r);assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding.kind,drug==='Apixaban'?expected:'INDUCTION_AVOIDANCE_REVIEW');assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
 }
});
test('apixaban extended induction caution cannot be inferred from incomplete or contradictory treatment history',()=>{
 for(const patch of [{priorVteTreatmentCompleted:'Unknown'},{completedTreatmentMonths:5},{completedTreatmentMonths:Infinity},{completedTreatmentMonths:true},{currentAnticoagulant:'None'},{treatmentStatus:'Newly diagnosed'}]){
  const i=ingredientInput('Apixaban',{currentAnticoagulant:'Apixaban',clinicalInfo:{indication:'PE',treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6,treatmentStatus:'Already on NOAC',currentAnticoagulant:'Apixaban',...patch}});
  const r=ingredientEvaluate(withMedication(i,verifiedOral('rifampicin')));held(r);assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding.kind,'INDUCTION_PHASE_UNRESOLVED_REVIEW');
 }
});
test('dual-source apixaban/rivaroxaban findings reject unresolved route, identity, reconciliation and off-scope patients',()=>{
 for(const drug of ['Apixaban','Rivaroxaban']){
  const i=ingredientInput(drug);
  for(const m of [verifiedOral('ketoconazole',{routeConfirmed:false}),verifiedOral('ketoconazole',{route:'Topical'}),verifiedOral('ketoconazole',{ingredients:[{name:'ketoconazole',genericName:'acetaminophen'}]}),verifiedOral('ketoconazole',{genericName:'acetaminophen'}),verifiedOral('ketoconazole',{ingredientResolutionStatus:'unresolved'}),verifiedOral('ketoconazole',{ingredients:['ketoconazole','aspirin']})]){
   const r=ingredientEvaluate(withMedication(i,m));held(r);assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding,undefined);
  }
  for(const patch of [{region:'EU'},{patient:{...i.patient,age:17}},{clinicalInfo:{...i.clinicalInfo,indication:'LVT'}},{medicationReconciliationStatus:'INCOMPLETE'}]){
   const r=ingredientEvaluate({...withMedication(i,verifiedOral('ketoconazole')),...patch});held(r);assert.ok(r.evidence.medicationEvidence.records.every(x=>!x.reviewFinding));
  }
 }
});
test('new documentary findings never clear multi-medicine apixaban/rivaroxaban or modify lesser-risk allowlists',()=>{
 for(const drug of ['Apixaban','Rivaroxaban']){
  const i=ingredientInput(drug);
  const names=drug==='Apixaban'?['atenolol','famotidine','ketoconazole','naproxen']:['omeprazole','atorvastatin','erythromycin','rifampicin'];
  const x={...i,medications:names.map(n=>verifiedOral(n)),medicationReconciliationStatus:'COMPLETE'};
  const r=ingredientEvaluate(x);held(r);
  assert.equal(r.evidence.medicationEvidence.records.filter(x=>x.reviewFinding).length,2);
  assert.equal(r.evidence.multiplePairwiseReviewRequired,false);
  assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
 }
});


// Indian source-backed renal boundary and additional interaction documentary scope.
test('Rivaxa/Rovor NVAF exact unrounded renal boundary is reachable for verified empty-list reference',()=>{
 for(const [raw,expected] of [['1.501','15 mg'],['1.5','20 mg'],['1.499','20 mg']]){
  const patient={...ingredientInput('Rivaroxaban').patient,age:68,weight:75};
  const crcl=calculateCockcroftGault({ageYears:68,weightKg:75,sex:'male',creatinineMgDl:raw});
  const i=ingredientInput('Rivaroxaban',{patient,laboratoryVitals:{...ingredientInput('Rivaroxaban').laboratoryVitals,crcl,serumCreatinine:Number(raw),serumCreatinineRaw:raw}});
  const r=ingredientEvaluate(i);assert105(r,expected,'Once daily');assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
  held(ingredientEvaluate(i,ingredientPack(i.drug),false));
  if(raw==='1.5'){
   assert.match(r.evidence.reason,/Rivaxa.*Rovor/);
   for(const changes of [{laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}},{laboratoryVitals:{...i.laboratoryVitals,renalFunctionStability:'UNSTABLE'}},{laboratoryVitals:{...i.laboratoryVitals,serumCreatinineRaw:'1.51'}},{clinicalInfo:{...i.clinicalInfo,activeMajorBleeding:'Yes'}},{clinicalInfo:{...i.clinicalInfo,activeMajorBleeding:'Unknown'}},{medications:[verifiedOral('ketoconazole')],medicationReconciliationStatus:'COMPLETE'},{isSwitching:'Yes',currentAnticoagulant:'Warfarin'}])held(ingredientEvaluate({...i,...changes}));
  }
 }
});
const dabInducers=['rifampicin','rifampin','phenytoin','carbamazepine',"st john’s wort","st john's wort",'hypericum perforatum'];
const edoInducers=[...dabInducers,'phenobarbital','phenobarbitone'];
const commonBleeding=['aspirin','acetylsalicylic acid','clopidogrel','naproxen','ibuprofen','diclofenac'];
for(const [drug,inducers,kind] of [['Dabigatran',dabInducers,'INDUCTION_AVOIDANCE_REVIEW'],['Edoxaban',edoInducers,'INDUCTION_CAUTION_REVIEW']]){
 for(const [name,expected] of [...inducers.map(n=>[n,kind]),...commonBleeding.map(n=>[n,'BLEEDING_REVIEW'])]){
  test(drug+' '+name+' additional documentary DDI finding never clears dose',()=>{
   for(const indication of ['NVAF','DVT','PE']){
    const i=withMedication(ingredientInput(drug,{clinicalInfo:{indication,treatmentPhase:'TREATMENT'}}),verifiedOral(name));
    const r=ingredientEvaluate(i);held(r);assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding.kind,expected);
    assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
   }
  });
 }
}
test('confirmed oral RxNorm combination shows individual findings without regimen clearance',()=>{
 const combo={name:'Synthetic combination',source:'RxNorm',rxnormId:'12345',route:'Oral',routeConfirmed:true,ingredientResolutionStatus:'resolved',ingredients:[{name:'aspirin'},{name:'clopidogrel'},{name:'unmapped ingredient'}]};
 for(const drug of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban']){
  const i=withMedication(ingredientInput(drug),combo);
  const r=ingredientEvaluate(i);held(r);const record=r.evidence.medicationEvidence.records[0];
  assert.equal(record.status,'COMBINATION_REGIMEN_REVIEW');assert.deepEqual(record.componentFindings.map(x=>x.reviewFinding?.kind??null),['BLEEDING_REVIEW','BLEEDING_REVIEW',null]);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
  for(const patch of [{source:'Manual'},{rxnormId:'unknown'},{routeConfirmed:false},{route:'Topical'},{ingredientResolutionStatus:'unresolved'},{genericName:'ketoconazole'},{ingredients:['aspirin','aspirin']},{ingredients:['aspirin','acetylsalicylic acid']},{ingredients:[{name:'aspirin',genericName:'ketoconazole'},'clopidogrel']}]) {
   const invalid=ingredientEvaluate(withMedication(ingredientInput(drug),{...combo,...patch}));
   held(invalid);assert.equal(invalid.evidence.medicationEvidence.records[0].componentFindings,undefined);
  }
  for(const patch of [{region:'USA'},{patient:{...i.patient,age:17}},{clinicalInfo:{...i.clinicalInfo,indication:'LVT'}},{medicationReconciliationStatus:'INCOMPLETE'}]) {
   const invalid=ingredientEvaluate({...i,...patch});held(invalid);assert.ok(invalid.evidence.medicationEvidence.records.every(x=>!x.componentFindings));
  }
 }
});

test('Rivaxa/Rovor exact CrCl 50 single studied oral pair reference, not mixed-list or real candidate clearance',()=>{
 const raw='1.5', patient={...ingredientInput('Rivaroxaban').patient,age:68,weight:75};
 const crcl=calculateCockcroftGault({ageYears:68,weightKg:75,sex:'male',creatinineMgDl:raw});
 assert.equal(crcl,50);
 const base=ingredientInput('Rivaroxaban',{patient,laboratoryVitals:{...ingredientInput('Rivaroxaban').laboratoryVitals,crcl,serumCreatinine:Number(raw),serumCreatinineRaw:raw}});
 for(const name of ['omeprazole','digoxin','atorvastatin']){
  const i=withMedication(base,verifiedOral(name));
  const r=ingredientEvaluate(i);assert105(r,'20 mg','Once daily');assert.match(r.evidence.reason,/single studied oral pair/);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
  held(ingredientEvaluate(i,ingredientPack(i.drug),false));
  for(const patch of [{medicationReconciliationStatus:'UNKNOWN'},{medications:[verifiedOral(name,{routeConfirmed:false})]},{medications:[verifiedOral(name),verifiedOral('aspirin')]},{medications:[verifiedOral(name),verifiedOral(name)]},{clinicalInfo:{...i.clinicalInfo,activeMajorBleeding:'Unknown'}},{laboratoryVitals:{...i.laboratoryVitals,renalFunctionStability:'UNSTABLE'}},{laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'UNKNOWN'}},{laboratoryVitals:{...i.laboratoryVitals,serumCreatinineRaw:'1.51'}},{isSwitching:'Yes',currentAnticoagulant:'Warfarin'}])held(ingredientEvaluate({...i,...patch}));
 }
 for(const name of ['midazolam','sertraline','pantoprazole','ketoconazole'])held(ingredientEvaluate(withMedication(base,verifiedOral(name))));
 const mixed={...base,medications:['atorvastatin','omeprazole'].map(n=>verifiedOral(n)),medicationReconciliationStatus:'COMPLETE'};
 held(evaluate(mixed,ingredientPack(base.drug),true,false,true,{multiplePairwiseReviewConfirmed:true}));
});
const antidepressantNames=['sertraline','fluoxetine','paroxetine','citalopram','escitalopram','fluvoxamine','venlafaxine','duloxetine','desvenlafaxine'];
for(const drug of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'])for(const medicine of antidepressantNames){
 test(drug+' + '+medicine+' Indian documentary class-level review only',()=>{
  const expected=drug==='Dabigatran'?'SINGLE_SOURCE_ANTIDEPRESSANT_REVIEW':'ANTIDEPRESSANT_BLEEDING_REVIEW';
  for(const indication of ['NVAF','DVT','PE']){
   const i=withMedication(ingredientInput(drug,{clinicalInfo:{indication,treatmentPhase:'TREATMENT'}}),verifiedOral(medicine));
   const r=ingredientEvaluate(i);held(r);assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding.kind,expected);assert.equal(r.evidence.correctionTarget,'medication');assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
   if(drug==='Dabigatran')assert.match(r.evidence.medicationEvidence.records[0].reviewFinding.detail,/not established/);
  }
 });
}
test('single-source dabigatran gastric pH and studied rivaroxaban midazolam findings stay held',()=>{
 for(const [drug,medicine,kind] of [['Dabigatran','pantoprazole','SINGLE_SOURCE_GASTRIC_PH_REVIEW'],['Dabigatran','ranitidine','SINGLE_SOURCE_GASTRIC_PH_REVIEW'],['Rivaroxaban','midazolam','STUDIED_PK_REVIEW']]){
  const base=ingredientInput(drug);const i=withMedication(base,verifiedOral(medicine));
  const r=ingredientEvaluate(i);held(r);assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding.kind,kind);
  for(const patch of [{routeConfirmed:false},{route:'IV'},{ingredientResolutionStatus:'unresolved'},{genericName:'different ingredient'}]){const invalid=ingredientEvaluate(withMedication(base,verifiedOral(medicine,patch)));held(invalid);assert.equal(invalid.evidence.medicationEvidence.records[0].reviewFinding,undefined);}
 }
});

const newStartEdox=(age,weight,crcl)=>{
 const i=preservedNvafEdox(age,weight,crcl);
 return {...i,currentAnticoagulant:'None',currentDose:'',currentFrequency:'',clinicalInfo:{...i.clinicalInfo,currentAnticoagulant:'None',treatmentStatus:'Newly diagnosed'}};
};
const newStartEdoxReview=(i,extra={})=>evaluate(i,ingredientPack(i.drug),true,false,true,{edoxabanPreservedRenalNvafNewStartConfirmed:true,...extra});
for(const age of [66,70,75])for(const weight of [65,75,85])for(const crcl of [81,90,94.9])test('newly diagnosed higher-clearance edoxaban NVAF hypothetical comparison '+[age,weight,crcl].join(' '),()=>{
 const i=newStartEdox(age,weight,crcl),r=newStartEdoxReview(i);
 assert105(r,'60 mg','Once daily');
 assert.equal(r.reference.ruleId,'IN_SUPEXA_NVAF_PRESERVED_RENAL_NEW_START_REFERENCE');
 assert.equal(r.maintenanceComparison,undefined);
 assert.equal(r.evidence.clinicalReleaseAuthorized,false);
 assert.match(r.reason,/No initiation/);
 assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 for(const flag of [false,undefined,'true',1])held(newStartEdoxReview(i,{edoxabanPreservedRenalNvafNewStartConfirmed:flag,edoxabanPreservedRenalNvafConfirmed:true,maintenanceConfirmed:true}));
});
test('new-start comparison rejects out-of-scope, contradictory and unsafe records',()=>{
 const i=newStartEdox(70,75,90);
 for(const args of [[70,75,95.1],[70,60,90],[80,75,90]])held(newStartEdoxReview(newStartEdox(...args)));
 const edge=newStartEdox(68,95,95);assert.equal(edge.laboratoryVitals.crcl,95);assert105(newStartEdoxReview(edge),'60 mg','Once daily');
 for(const patch of [{isSwitching:'Yes'},{currentDose:'60'},{currentFrequency:'Once daily'},{currentAnticoagulant:'Warfarin'},{medications:[verifiedOral('digoxin')],medicationReconciliationStatus:'COMPLETE'},{medicationReconciliationStatus:'NOT_PERFORMED'},{medicationEntry:{name:'unfinished'}},{selectedRxNormId:'1234'},{selectedDrugDetails:{}},{laboratoryVitals:{...i.laboratoryVitals,crcl:91}},{laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}},{laboratoryVitals:{...i.laboratoryVitals,renalFunctionStability:'UNKNOWN'}},{clinicalInfo:{...i.clinicalInfo,activeMajorBleeding:'Unknown'}},{clinicalInfo:{...i.clinicalInfo,majorBleedingLesion:'Yes'}},{clinicalInfo:{...i.clinicalInfo,cardioversionRequested:'Yes'}},{clinicalInfo:{...i.clinicalInfo,currentAnticoagulant:'Rivaroxaban'}}])held(newStartEdoxReview({...i,...patch}));
 held(evaluate(i,ingredientPack(i.drug),true,false,false,{edoxabanPreservedRenalNvafNewStartConfirmed:true}));
 held(evaluate(i,ingredientPack(i.drug),false,false,true,{edoxabanPreservedRenalNvafNewStartConfirmed:true}));
 held(newStartEdoxReview(preservedNvafEdox(70,75,90),{maintenanceConfirmed:true}));
 held(evaluate(i,spack,true,false,true,{edoxabanPreservedRenalNvafNewStartConfirmed:true}));
});
test('new-start clinician selection is distinct and context bound',()=>{
 const panel=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(panel,/edoxabanNvafClearanceKey===context\+':new-start'&&supexaKey===context&&referenceKey===context&&identityKey===key/);
 assert.match(panel,/edoxabanPreservedRenalNvafNewStartConfirmed:preservedNvafNewStartConfirmed/);
 assert.match(panel,/setEdoxabanNvafClearanceKey\(e.target.checked\?context\+':new-start':null\)/);
});

for(const target of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'])for(const other of ['apixaban','rivaroxaban','dabigatran','edoxaban','warfarin'].filter(name=>name!==target.toLowerCase()))test('documentary oral anticoagulant overlap '+target+' + '+other,()=>{
 const i=ingredientInput(target,{medications:[verifiedOral(other)],medicationReconciliationStatus:'COMPLETE'});
 for(const x of [i,{...i,isSwitching:'Yes',currentAnticoagulant:other,clinicalInfo:{...i.clinicalInfo,currentAnticoagulant:other,treatmentStatus:'Switching anticoagulant'}}]){
  const r=ingredientEvaluate(x);held(r);const f=r.evidence.medicationEvidence.records[0].reviewFinding;
  assert.equal(f?.kind,'ANTICOAGULANT_OVERLAP_REVIEW');assert.match(f.detail,/Specific supervised transitions/);
  assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
 }
 const uncertain=ingredientEvaluate({...i,medications:[{...verifiedOral(other),routeConfirmed:false}]});held(uncertain);assert.equal(uncertain.evidence.medicationEvidence.records[0].reviewFinding,undefined);
});

const studiedPairInput=(drug,med)=>withMedication(ingredientInput(drug),verifiedOral(med,{dose:med==='digoxin'?'0.125 mg':'10 mg',frequency:'Once daily'}));
const studiedPairReview=(i,extra={})=>evaluate(i,ingredientPack(i.drug),true,false,true,{named105Confirmed:true,studiedNvafPairConfirmed:true,...extra});
for(const [drug,med,dose,frequency,ruleId] of [
 ['Dabigatran','atorvastatin','150 mg','Twice daily','IN_DABIGATRAN_NVAF_STUDIED_ATORVASTATIN_REFERENCE'],
 ['Dabigatran','digoxin','150 mg','Twice daily','IN_DABIGATRAN_NVAF_STUDIED_DIGOXIN_REFERENCE'],
 ['Edoxaban','digoxin','60 mg','Once daily','IN_SUPEXA_NVAF_STUDIED_DIGOXIN_REFERENCE']
])test('separately reviewed single studied oral NVAF pair '+drug+' '+med,()=>{
 const i=studiedPairInput(drug,med),r=studiedPairReview(i);
 assert105(r,dose,frequency);assert.equal(r.reference.ruleId,ruleId);assert.equal(r.evidence.studiedNvafPairReviewRequired,true);assert.match(r.reason,/DDI clearance/);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 for(const flag of [false,undefined,'true',1])held(studiedPairReview(i,{studiedNvafPairConfirmed:flag}));
 for(const patch of [{isSwitching:'Yes'},{currentDose:'60'},{currentFrequency:'Once daily'},{currentAnticoagulant:'Warfarin'},{medicationReconciliationStatus:'NOT_PERFORMED'},{medicationEntry:{name:'pending'}},{selectedRxNormId:'1234'},{medications:[...i.medications,verifiedOral('aspirin')]},{medications:[{...i.medications[0],dose:''}]},{medications:[{...i.medications[0],frequency:'Unknown'}]},{medications:[{...i.medications[0],routeConfirmed:false}]},{medications:[{...i.medications[0],genericName:'ketoconazole'}]},{laboratoryVitals:{...i.laboratoryVitals,crcl:10}},{laboratoryVitals:{...i.laboratoryVitals,renalReplacementStatus:'DIALYSIS'}},{laboratoryVitals:{...i.laboratoryVitals,activeBleeding:'Unknown'}},{clinicalInfo:{...i.clinicalInfo,majorBleedingLesion:'Yes'}},{clinicalInfo:{...i.clinicalInfo,anemia:'Unknown'}},{clinicalInfo:{...i.clinicalInfo,cardioversionRequested:'Yes'}},{clinicalInfo:{...i.clinicalInfo,indication:'PE'}}])held(studiedPairReview({...i,...patch}));
 held(evaluate(i,ingredientPack(i.drug),false,false,true,{named105Confirmed:true,studiedNvafPairConfirmed:true}));
 held(evaluate(i,drug==='Edoxaban'?spack:dablexa105,true,false,true,{named105Confirmed:true,studiedNvafPairConfirmed:true}));
});
test('new pair attestation bound to full input, product confirmation and a separate checkbox',()=>{
 const ui=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(ui,/studiedNvafPairReady=referenceKey===context&&identityKey===key/);
 assert.match(ui,/studiedNvafPairReady&&studiedNvafPairKey===context/);
 assert.match(ui,/setStudiedNvafPairKey\(e.target.checked\?context:null\)/);
});
test('dabigatran ticagrelor documentary warning distinguishes exposure and additive bleeding',()=>{
 const i=withMedication(ingredientInput('Dabigatran'),verifiedOral('ticagrelor')),r=studiedPairReview(i);held(r);
 assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding.kind,'BLEEDING_AND_EXPOSURE_REVIEW');
 assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
});

for(const indication of ['DVT','PE'])for(const [drug,med,dose,frequency] of [['Dabigatran','atorvastatin','150 mg','Twice daily'],['Dabigatran','digoxin','150 mg','Twice daily'],['Edoxaban','digoxin','60 mg','Once daily']])test('ongoing active '+indication+' studied oral pair '+drug+' '+med,()=>{
 const base=studiedPairInput(drug,med);
 const i={...base,currentAnticoagulant:drug,currentDose:dose,currentFrequency:frequency,clinicalInfo:{...base.clinicalInfo,indication,treatmentPhase:'TREATMENT',treatmentStatus:'Already on NOAC',currentAnticoagulant:drug,initialParenteralDays:5,activeCancer:'No',hestiaInstability:'No',hestiaThrombolysis:'No',oxygenSaturation:98}};
 const run=(x=i,extra={})=>evaluate(x,ingredientPack(drug),true,false,true,{named105Confirmed:true,vteConfirmed:true,dabigatranVteConsensusConfirmed:true,studiedVtePairConfirmed:true,...extra});
 const r=run();assert105(r,dose,frequency);assert.equal(r.evidence.studiedVtePairReviewRequired,true);assert.match(r.reference.ruleId,new RegExp(indication+'_STUDIED_'));assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 for(const extra of [{studiedVtePairConfirmed:false,studiedNvafPairConfirmed:true},{studiedVtePairConfirmed:'true'},{vteConfirmed:false},{named105Confirmed:false,dabigatranVteConsensusConfirmed:false,vteConfirmed:false}])held(run(i,extra));
 for(const patch of [{currentDose:''},{currentDose:'15 mg'},{currentFrequency:'Unknown'},{currentAnticoagulant:'Warfarin'},{isSwitching:'Yes'},{medications:[...i.medications,verifiedOral('aspirin')]},{medications:[{...i.medications[0],dose:''}]},{medicationEntry:{name:'pending'}},{laboratoryVitals:{...i.laboratoryVitals,activeBleeding:'Unknown'}}])held(run({...i,...patch}));
 for(const patch of [{initialParenteralDays:4},{initialParenteralDays:5.5},{initialParenteralDays:11},{treatmentPhase:'EXTENDED'},{treatmentStatus:'Newly diagnosed'},{activeCancer:'Unknown'},{anemia:'Unknown'},{majorBleedingLesion:'Yes'},...(indication==='PE'?[{hestiaInstability:'Unknown'},{hemodynamicallyUnstablePE:'Yes'},{oxygenSaturation:89}]:[])])held(run({...i,clinicalInfo:{...i.clinicalInfo,...patch}}));
});

for(const [drug,med,dose,frequency] of [['Dabigatran','atorvastatin','150 mg','Twice daily'],['Dabigatran','digoxin','150 mg','Twice daily'],['Edoxaban','digoxin','60 mg','Once daily']])test('ongoing NVAF studied oral medicine maintenance '+drug+' '+med,()=>{
 const base=studiedPairInput(drug,med);
 const i={...base,currentAnticoagulant:drug,currentDose:dose,currentFrequency:frequency,clinicalInfo:{...base.clinicalInfo,currentAnticoagulant:drug,treatmentStatus:'Already on NOAC'}};
 const run=(x=i,extra={})=>evaluate(x,ingredientPack(drug),true,false,true,{named105Confirmed:true,maintenanceConfirmed:true,studiedNvafMaintenancePairConfirmed:true,...extra});
 const r=run();assert105(r,dose,frequency);assert.equal(r.evidence.studiedNvafMaintenancePairReviewRequired,true);assert.match(r.reference.ruleId,/_NVAF_MAINTENANCE_STUDIED_/);assert.equal(r.maintenanceComparison.status,'REFERENCE_FIELDS_MATCH_REVIEW_REQUIRED');assert.equal(r.maintenanceComparison.actionable,false);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 for(const extra of [{studiedNvafMaintenancePairConfirmed:false,studiedNvafPairConfirmed:true},{studiedNvafMaintenancePairConfirmed:'true'},{maintenanceConfirmed:false}])held(run(i,extra));
 for(const patch of [{currentDose:''},{currentDose:drug==='Dabigatran'?'110 mg':'30 mg'},{currentFrequency:'Unknown'},{currentAnticoagulant:'Warfarin'},{isSwitching:'Yes'},{medications:[...i.medications,verifiedOral('aspirin')]},{medications:[{...i.medications[0],routeConfirmed:false}]},{medicationEntry:{name:'pending'}},{laboratoryVitals:{...i.laboratoryVitals,activeBleeding:'Unknown'}},{clinicalInfo:{...i.clinicalInfo,cardioversionRequested:'Yes'}},{clinicalInfo:{...i.clinicalInfo,majorBleedingLesion:'Yes'}}])held(run({...i,...patch}));
 const missing=run({...i,currentDose:''});assert.equal(missing.evidence.correctionTarget,'currentDose');
 assert.equal(run({...i,currentFrequency:''}).evidence.correctionTarget,'currentFrequency');
});
test('diclofenac PK observation never offsets pharmacodynamic bleeding review',()=>{
 const i=withMedication(ingredientInput('Dabigatran'),verifiedOral('diclofenac',{dose:'50 mg',frequency:'Once daily'})),r=studiedPairReview(i);held(r);
 const finding=r.evidence.medicationEvidence.records[0].reviewFinding;assert.equal(finding.kind,'BLEEDING_REVIEW');assert.match(finding.detail,/PK observation.*bleeding risk/);
});

for(const scope of ['NEW_NVAF','MAINTENANCE_NVAF','DVT','PE'])for(const [weight,targetCrcl] of [[75,45],[60,65],[55,45]])test('reduced edoxaban digoxin '+scope+' '+weight+'kg CrCl '+targetCrcl,()=>{
 const base=studiedPairInput('Edoxaban','digoxin'),ongoing=scope!=='NEW_NVAF',vte=['DVT','PE'].includes(scope);
 const patient={...base.patient,weight},raw=String((140-patient.age)*weight/(72*targetCrcl)),labs={...base.laboratoryVitals,serumCreatinine:Number(raw),serumCreatinineRaw:raw,crcl:calculateCockcroftGault({ageYears:patient.age,weightKg:weight,sex:patient.sex,creatinineMgDl:raw})};
 const i={...base,patient,laboratoryVitals:labs,...(ongoing?{currentAnticoagulant:'Edoxaban',currentDose:'30 mg',currentFrequency:'Once daily'}:{}),clinicalInfo:{...base.clinicalInfo,...(ongoing?{currentAnticoagulant:'Edoxaban',treatmentStatus:'Already on NOAC'}:{}),...(vte?{indication:scope,treatmentPhase:'TREATMENT',initialParenteralDays:5,activeCancer:'No',hestiaInstability:'No',hestiaThrombolysis:'No',oxygenSaturation:98}:{})}};
 const run=(x=i,extra={})=>evaluate(x,ingredientPack('Edoxaban'),true,false,true,{maintenanceConfirmed:true,vteConfirmed:true,studiedEdoxabanReducedPairConfirmed:true,...extra});
 const r=run();assert105(r,'30 mg','Once daily');assert.equal(r.evidence.studiedEdoxabanReducedPairReviewRequired,true);assert.match(r.reference.ruleId,/_REDUCED_STUDIED_DIGOXIN_REFERENCE$/);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 if(scope==='MAINTENANCE_NVAF')assert.equal(r.maintenanceComparison.status,'REFERENCE_FIELDS_MATCH_REVIEW_REQUIRED');
 for(const extra of [{studiedEdoxabanReducedPairConfirmed:false,studiedNvafPairConfirmed:true,studiedVtePairConfirmed:true,studiedNvafMaintenancePairConfirmed:true},{studiedEdoxabanReducedPairConfirmed:'true'}])held(run(i,extra));
 if(scope==='MAINTENANCE_NVAF')held(run(i,{maintenanceConfirmed:false}));
 if(vte)held(run(i,{vteConfirmed:false}));
 for(const patch of [{isSwitching:'Yes'},{medications:[...i.medications,verifiedOral('amiodarone')]},{medications:[{...i.medications[0],frequency:'Unknown'}]},{laboratoryVitals:{...i.laboratoryVitals,renalFunctionStability:'UNSTABLE'}},{laboratoryVitals:{...i.laboratoryVitals,activeBleeding:'Unknown'}},{clinicalInfo:{...i.clinicalInfo,majorBleedingLesion:'Yes'}},...(ongoing?[{currentDose:'60 mg'},{currentFrequency:'Unknown'}]:[])])held(run({...i,...patch}));
});
for(const drug of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'])test('co-medication digoxin exposure review '+drug,()=>{
 const i={...ingredientInput(drug),medicationReconciliationStatus:'COMPLETE',medications:[verifiedOral('digoxin',{dose:'0.125 mg',frequency:'Once daily'}),verifiedOral('amiodarone',{dose:'200 mg',frequency:'Once daily'})]};
 const r=ingredientEvaluate(i);held(r);const findings=r.evidence.medicationEvidence.coMedicationFindings;assert.equal(findings.length,1);assert.deepEqual(findings[0].ingredients,['digoxin','amiodarone']);assert.match(findings[0].detail,/digoxin exposure/);assert.equal(r.evidence.medicationEvidence.status,'REVIEW_REQUIRED');
 const wrong={...i,medications:[i.medications[0],{...i.medications[1],routeConfirmed:false}]};assert.equal(ingredientEvaluate(wrong).evidence.medicationEvidence.coMedicationFindings,undefined);
});

for(const indication of ['DVT','PE'])for(const [weight,targetCrcl,dose] of [[75,65,'60 mg'],[75,45,'30 mg'],[60,65,'30 mg'],[55,45,'30 mg']])test('extended edoxaban digoxin '+indication+' '+weight+'kg CrCl '+targetCrcl,()=>{
 const base=studiedPairInput('Edoxaban','digoxin'),patient={...base.patient,weight},raw=String((140-patient.age)*weight/(72*targetCrcl));
 const i={...base,patient,laboratoryVitals:{...base.laboratoryVitals,serumCreatinine:Number(raw),serumCreatinineRaw:raw,crcl:calculateCockcroftGault({ageYears:patient.age,weightKg:weight,sex:patient.sex,creatinineMgDl:raw})},currentAnticoagulant:'Edoxaban',currentDose:dose,currentFrequency:'Once daily',clinicalInfo:{...base.clinicalInfo,indication,treatmentStatus:'Already on NOAC',currentAnticoagulant:'Edoxaban',treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6,initialParenteralDays:5,activeCancer:'No',hestiaInstability:'No',hestiaThrombolysis:'No',oxygenSaturation:98}};
 const run=(x=i,extra={})=>evaluate(x,ingredientPack('Edoxaban'),true,false,true,{vteConfirmed:true,recurrence105Confirmed:true,studiedEdoxabanExtendedPairConfirmed:true,...extra});
 const r=run();assert105(r,dose,'Once daily');assert.match(r.reference.ruleId,/_EXTENDED_(STANDARD|REDUCED)_STUDIED_DIGOXIN_REFERENCE$/);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 for(const extra of [{studiedEdoxabanExtendedPairConfirmed:false,studiedVtePairConfirmed:true,studiedEdoxabanReducedPairConfirmed:true},{recurrence105Confirmed:false},{vteConfirmed:false}])held(run(i,extra));
 for(const patch of [{currentDose:dose==='30 mg'?'60 mg':'30 mg'},{medications:[...i.medications,verifiedOral('diltiazem')]},{clinicalInfo:{...i.clinicalInfo,completedTreatmentMonths:5}},{clinicalInfo:{...i.clinicalInfo,priorVteTreatmentCompleted:'Unknown'}},{laboratoryVitals:{...i.laboratoryVitals,activeBleeding:'Unknown'}}])held(run({...i,...patch}));
});
for(const drug of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'])test('expanded digoxin co-medication direction and alias '+drug,()=>{
 for(const [name,direction] of [['diltiazem','increased'],['telmisartan','increased'],['trimethoprim','increased'],['spironolactone','increased'],['sucralfate','decreased'],['rifampicin','decreased'],['phenytoin','decreased']]){
  const i={...ingredientInput(drug),medicationReconciliationStatus:'COMPLETE',medications:[verifiedOral('digoxin'),verifiedOral(name)]};
  const r=ingredientEvaluate(i);held(r);assert.equal(r.evidence.medicationEvidence.status,'REVIEW_REQUIRED');assert.match(r.evidence.medicationEvidence.coMedicationFindings[0].detail,new RegExp(direction+' digoxin exposure'));
 }
});

for(const indication of ['DVT','PE'])for(const med of ['digoxin','atorvastatin'])test('extended dabigatran studied pair '+indication+' '+med,()=>{
 const base=studiedPairInput('Dabigatran',med),i={...base,currentAnticoagulant:'Dabigatran',currentDose:'150 mg',currentFrequency:'Twice daily',clinicalInfo:{...base.clinicalInfo,indication,treatmentStatus:'Already on NOAC',currentAnticoagulant:'Dabigatran',treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6,initialParenteralDays:5,activeCancer:'No',hestiaInstability:'No',hestiaThrombolysis:'No',oxygenSaturation:98}};
 const run=(x=i,extra={})=>evaluate(x,ingredientPack('Dabigatran'),true,false,false,{named105Confirmed:true,vteConfirmed:true,dabigatranVteConsensusConfirmed:true,studiedDabigatranExtendedPairConfirmed:true,...extra});
 const r=run();assert105(r,'150 mg','Twice daily');assert.match(r.reference.ruleId,/_EXTENDED_STUDIED_/);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 for(const extra of [{studiedDabigatranExtendedPairConfirmed:false,studiedVtePairConfirmed:true},{vteConfirmed:false},{named105Confirmed:false},{dabigatranVteConsensusConfirmed:false}])held(run(i,extra));
 for(const patch of [{currentDose:'110 mg'},{currentFrequency:'Unknown'},{medications:[...i.medications,verifiedOral('verapamil')]},{clinicalInfo:{...i.clinicalInfo,completedTreatmentMonths:5}},{clinicalInfo:{...i.clinicalInfo,priorVteTreatmentCompleted:'Unknown'}},{laboratoryVitals:{...i.laboratoryVitals,activeBleeding:'Unknown'}}])held(run({...i,...patch}));
});
for(const drug of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'])test('digoxin conduction/electrolyte co-medicine review '+drug,()=>{
 for(const [name,kind,fragment] of [['metoprolol','CO_MEDICINE_CONDUCTION_REVIEW','heart-block'],['ivabradine','CO_MEDICINE_CONDUCTION_REVIEW','bradycardia'],['diltiazem','CO_MEDICINE_EXPOSURE_REVIEW','heart-block'],['furosemide','CO_MEDICINE_ELECTROLYTE_REVIEW','electrolytes'],['hydrochlorothiazide','CO_MEDICINE_ELECTROLYTE_REVIEW','electrolytes']]){
  const i={...ingredientInput(drug),medicationReconciliationStatus:'COMPLETE',medications:[verifiedOral('digoxin'),verifiedOral(name)]};const r=ingredientEvaluate(i);held(r);
  const f=r.evidence.medicationEvidence.coMedicationFindings;assert.equal(f.length,1);assert.equal(f[0].kind,kind);assert.match(f[0].detail,new RegExp(fragment));
 }
});
for(const drug of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'])test('renal and potassium co-medication combinations remain review-only '+drug,()=>{
 const cases=[
  [['ramipril','furosemide','ibuprofen'],'CO_MEDICINE_RENAL_INJURY_REVIEW'],
  [['telmisartan','hydrochlorothiazide','celecoxib'],'CO_MEDICINE_RENAL_INJURY_REVIEW'],
  [['enalapril','spironolactone'],'CO_MEDICINE_HYPERKALEMIA_REVIEW'],
  [['losartan','potassium chloride'],'CO_MEDICINE_HYPERKALEMIA_REVIEW'],
  [['lisinopril','valsartan'],'CO_MEDICINE_DUAL_RAS_REVIEW']
 ];
 for(const [names,kind] of cases){
  const medications=names.map(n=>verifiedOral(n));
  const i={...ingredientInput(drug),medicationReconciliationStatus:'COMPLETE',medications};
  const r=ingredientEvaluate(i);held(r);assert.equal(r.evidence.medicationEvidence.status,'REVIEW_REQUIRED');
  assert.ok(r.evidence.medicationEvidence.coMedicationFindings.some(f=>f.kind===kind));
  assert.deepEqual(ingredientEvaluate({...i,medications:[...medications].reverse()}).evidence.medicationEvidence.coMedicationFindings,r.evidence.medicationEvidence.coMedicationFindings);
  for(let j=0;j<medications.length;j++){
   const changed=medications.map((m,k)=>j===k?{...m,routeConfirmed:false}:m);
   assert.ok(!ingredientEvaluate({...i,medications:changed}).evidence.medicationEvidence.coMedicationFindings?.some(f=>f.kind===kind));
  }
 }
});
for(const indication of ['DVT','PE'])for(const medicine of ['omeprazole','atorvastatin','digoxin'])test('ongoing standard rivaroxaban extended studied pair '+indication+' '+medicine,()=>{
 const x=highRivaExtended(indication,70,75,70);
 const i={...x,currentDose:'10 mg',currentFrequency:'Once daily',clinicalInfo:{...x.clinicalInfo,extendedVteRecurrenceRisk:'NOT_HIGH'},medicationReconciliationStatus:'COMPLETE',medications:[verifiedOral(medicine,{dose:medicine==='digoxin'?'0.125 mg':'20 mg',frequency:'Once daily'})]};
 const run=(input=i,choice='STANDARD_EXTENDED_PAIR_REVIEWED')=>ingredientRivaExtendedEval(input,choice);
 const r=run();assert105(r,'10 mg','Once daily');assert.equal(r.actualProductAuthorized,false);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 for(const choice of ['REVIEWED','HIGH_RISK_REVIEWED','',true])held(run(i,choice));
 for(const patch of [{currentDose:'20 mg'},{currentFrequency:'Unknown'},{isSwitching:'Yes'},{medications:[{...i.medications[0],dose:'Unknown'}]},{medications:[{...i.medications[0],routeConfirmed:false}]},{medications:[...i.medications,verifiedOral('aspirin')]},{clinicalInfo:{...i.clinicalInfo,completedTreatmentMonths:5}},{clinicalInfo:{...i.clinicalInfo,extendedVteRecurrenceRisk:'HIGH'}},{laboratoryVitals:{...i.laboratoryVitals,activeBleeding:'Unknown'}},{laboratoryVitals:{...i.laboratoryVitals,renalFunctionStability:'UNSTABLE'}}])held(run({...i,...patch}));
});
for(const drug of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'])test('trimethoprim co-medication risk screening '+drug,()=>{
 for(const [other,kind] of [['ramipril','CO_MEDICINE_TMP_HYPERKALEMIA_REVIEW'],['dofetilide','CO_MEDICINE_TMP_CONTRAINDICATED_PAIR_REVIEW'],['procainamide','CO_MEDICINE_TMP_ARRHYTHMIA_REVIEW']]){
  const meds=[verifiedOral('trimethoprim'),verifiedOral(other)],i={...ingredientInput(drug),medicationReconciliationStatus:'COMPLETE',medications:meds};
  const r=ingredientEvaluate(i);held(r);assert.ok(r.evidence.medicationEvidence.coMedicationFindings.some(f=>f.kind===kind));
  assert.ok(!ingredientEvaluate({...i,medications:[meds[0],{...meds[1],routeConfirmed:false}]}).evidence.medicationEvidence.coMedicationFindings?.some(f=>f.kind===kind));
 }
});

for(const drug of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'])test('review-only injectable anticoagulant overlap and same-ingredient reconciliation '+drug,()=>{
 for(const agent of ['heparin','enoxaparin','dalteparin','fondaparinux'])for(const route of ['Intravenous','Subcutaneous']){
  const m=verifiedOral(agent,{route}),i=withMedication(ingredientInput(drug),m);
  const r=ingredientEvaluate(i);held(r);assert.equal(r.evidence.medicationEvidence.status,'REVIEW_REQUIRED');
  assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding?.kind,'PARENTERAL_ANTICOAGULANT_OVERLAP_REVIEW');
  assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
  for(const patched of [{...m,routeConfirmed:false},{...m,route:'Topical'},{...m,route:'Oral'},{...m,genericName:'paracetamol'},{...m,ingredientResolutionStatus:'unresolved'},{...m,ingredients:[agent,'aspirin']}]){
   const bad=ingredientEvaluate(withMedication(i,patched));held(bad);
   assert.notEqual(bad.evidence.medicationEvidence.records[0].reviewFinding?.kind,'PARENTERAL_ANTICOAGULANT_OVERLAP_REVIEW');
  }
  const switched=ingredientEvaluate({...i,isSwitching:'Yes'});held(switched);assert.equal(switched.evidence.medicationEvidence.records[0].reviewFinding?.kind,'PARENTERAL_ANTICOAGULANT_OVERLAP_REVIEW');
 }
 const same=withMedication(ingredientInput(drug),verifiedOral(drug.toLowerCase())),r=ingredientEvaluate(same);
 held(r);assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding?.kind,'SAME_INGREDIENT_DUPLICATION_REVIEW');
 assert.equal(ingredientEvaluate(withMedication(same,verifiedOral(drug.toLowerCase(),{routeConfirmed:false}))).evidence.medicationEvidence.records[0].reviewFinding,undefined);
});
test('extended standard rivaroxaban pair routes missing documented regimen and course to exact correction',()=>{
 const x=highRivaExtended('DVT',70,75,70);
 const i={...x,currentDose:'10 mg',currentFrequency:'Once daily',clinicalInfo:{...x.clinicalInfo,extendedVteRecurrenceRisk:'NOT_HIGH'},medicationReconciliationStatus:'COMPLETE',medications:[verifiedOral('omeprazole',{dose:'20 mg',frequency:'Once daily'})]};
 for(const [patch,target] of [[{currentDose:''},'currentDose'],[{currentFrequency:'Unknown'},'currentFrequency'],[{clinicalInfo:{...i.clinicalInfo,completedTreatmentMonths:5}},'recurrence'],[{medications:[{...i.medications[0],dose:''}]},'medication']]){
  const r=ingredientRivaExtendedEval({...i,...patch},'STANDARD_EXTENDED_PAIR_REVIEWED');held(r);assert.equal(r.evidence.correctionTarget,target);
 }
});
for(const drug of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'])test('exact VKA and injectable ingredient variants remain review-only '+drug,()=>{
 for(const agent of ['acenocoumarol','acenocoumarin','nicoumalone','phenprocoumon']){
  const i=withMedication(ingredientInput(drug),verifiedOral(agent)),r=ingredientEvaluate(i);
  held(r);assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding?.kind,'ANTICOAGULANT_OVERLAP_REVIEW');assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 }
 for(const agent of ['heparin sodium','unfractionated heparin','enoxaparin sodium','dalteparin sodium','fondaparinux sodium']){
  const i=withMedication(ingredientInput(drug),verifiedOral(agent,{route:'Subcutaneous'})),r=ingredientEvaluate(i);
  held(r);assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding?.kind,'PARENTERAL_ANTICOAGULANT_OVERLAP_REVIEW');assert.equal(evaluateNoacDoseCandidate(i).candidate,null);
 }
 for(const agent of ['heparin-like product','nicoumalone combination unknown','Acitrom']){
  const r=ingredientEvaluate(withMedication(ingredientInput(drug),verifiedOral(agent,{route:'Subcutaneous'})));held(r);assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding,undefined);
 }
});

for(const indication of ['DVT','PE'])for(const medicine of ['omeprazole','atorvastatin','digoxin'])for(const clearance of [30,40,49.9])test('moderate renal extended single pair '+[indication,medicine,clearance].join(' '),()=>{
 const x=highRivaExtended(indication,70,75,clearance);
 const i={...x,currentDose:'10 mg',currentFrequency:'Once daily',clinicalInfo:{...x.clinicalInfo,extendedVteRecurrenceRisk:'NOT_HIGH'},medicationReconciliationStatus:'COMPLETE',medications:[verifiedOral(medicine,{dose:medicine==='digoxin'?'0.125 mg':'20 mg',frequency:'Once daily'})]};
 const run=(input=i,choice='MODERATE_EXTENDED_PAIR_REVIEWED')=>ingredientRivaExtendedEval(input,choice);
 const r=run();assert105(r,'10 mg','Once daily');assert.equal(r.actualProductAuthorized,false);assert.equal(r.evidence.clinicalReleaseAuthorized,false);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);assert.match(r.evidence.reason,/moderate-renal/);
 for(const wrong of ['STANDARD_EXTENDED_PAIR_REVIEWED','MODERATE_RENAL_EXTENDED_REVIEWED','REVIEWED',true,''])held(run(i,wrong));
 for(const patch of [{isSwitching:'Yes'},{currentDose:'20 mg'},{currentFrequency:'Unknown'},{medications:[...i.medications,verifiedOral('aspirin')]},{medications:[{...i.medications[0],routeConfirmed:false}]},{medications:[{...i.medications[0],dose:'Unknown'}]},{clinicalInfo:{...i.clinicalInfo,extendedVteRecurrenceRisk:'HIGH'}},{clinicalInfo:{...i.clinicalInfo,completedTreatmentMonths:5}},{laboratoryVitals:{...i.laboratoryVitals,activeBleeding:'Unknown'}},{laboratoryVitals:{...i.laboratoryVitals,onDialysis:'Yes'}}])held(run({...i,...patch}));
});
for(const medicine of ['omeprazole','atorvastatin','digoxin'])for(const clearance of [30,40,49.9])test('moderate renal standard DVT continuation single pair '+medicine+' '+clearance,()=>{
 const x=highRivaExtended('DVT',70,75,clearance);
 const i={...x,currentDose:'20 mg',currentFrequency:'Once daily',clinicalInfo:{...x.clinicalInfo,treatmentPhase:'TREATMENT',rivaroxabanTreatmentDay:22},medicationReconciliationStatus:'COMPLETE',medications:[verifiedOral(medicine,{dose:medicine==='digoxin'?'0.125 mg':'20 mg',frequency:'Once daily'})]};
 const run=(input=i,choice='MODERATE_CONTINUATION_PAIR_REVIEWED')=>ingredientRivaExtendedEval(input,choice);
 const r=run();assert105(r,'20 mg','Once daily');assert.equal(r.actualProductAuthorized,false);assert.equal(evaluateNoacDoseCandidate(i).candidate,null);assert.match(r.evidence.reason,/PK-based reduction is not selected/);
 for(const wrong of ['REVIEWED','STANDARD','PK_REDUCTION','MODERATE_EXTENDED_PAIR_REVIEWED',true,''])held(run(i,wrong));
 for(const patch of [{isSwitching:'Yes'},{currentDose:'15 mg'},{currentFrequency:'Unknown'},{medications:[...i.medications,verifiedOral('aspirin')]},{medications:[{...i.medications[0],routeConfirmed:false}]},{clinicalInfo:{...i.clinicalInfo,indication:'PE'}},{clinicalInfo:{...i.clinicalInfo,rivaroxabanTreatmentDay:21}},{clinicalInfo:{...i.clinicalInfo,activeCancer:'Yes'}},{laboratoryVitals:{...i.laboratoryVitals,activeBleeding:'Unknown'}},{laboratoryVitals:{...i.laboratoryVitals,onDialysis:'Yes'}}])held(run({...i,...patch}));
});
test('moderate renal single pair confirmations remain distinct from normal renal and empty-medication contexts',()=>{
 for(const crcl of [29,50,80,95]){
  const x=highRivaExtended('DVT',70,75,crcl),i={...x,currentDose:'10 mg',currentFrequency:'Once daily',clinicalInfo:{...x.clinicalInfo,extendedVteRecurrenceRisk:'NOT_HIGH'},medications:[verifiedOral('omeprazole',{dose:'20 mg',frequency:'Once daily'})],medicationReconciliationStatus:'COMPLETE'};
  held(ingredientRivaExtendedEval(i,'MODERATE_EXTENDED_PAIR_REVIEWED'));
  held(ingredientRivaExtendedEval({...i,currentDose:'20 mg',clinicalInfo:{...i.clinicalInfo,treatmentPhase:'TREATMENT',rivaroxabanTreatmentDay:22}},'MODERATE_CONTINUATION_PAIR_REVIEWED'));
 }
 const ui=readFileSync(new URL('./IndiaIngredientReferencePanel.jsx',import.meta.url),'utf8');
 assert.match(ui,/value="MODERATE_EXTENDED_PAIR_REVIEWED"/);assert.match(ui,/value="MODERATE_CONTINUATION_PAIR_REVIEWED"/);
});

test('missing moderate renal continuation pair information points to original correction fields',()=>{
 const x=highRivaExtended('DVT',70,75,40);
 const i={...x,currentDose:'20 mg',currentFrequency:'Once daily',clinicalInfo:{...x.clinicalInfo,treatmentPhase:'TREATMENT',rivaroxabanTreatmentDay:22},medicationReconciliationStatus:'COMPLETE',medications:[verifiedOral('omeprazole',{dose:'20 mg',frequency:'Once daily'})]};
 for(const [patch,target] of [[{currentDose:''},'currentDose'],[{currentFrequency:'Unknown'},'currentFrequency'],[{medications:[{...i.medications[0],dose:''}]},'medication']]){
  const r=ingredientRivaExtendedEval({...i,...patch},'MODERATE_CONTINUATION_PAIR_REVIEWED');held(r);assert.equal(r.evidence.correctionTarget,target);
 }
});
