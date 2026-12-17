// Fixed synthetic scenarios only. Never load patient data, a DB, or real credentials.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {calculateCockcroftGault} from '../src/components/cockcroftGault.mjs';
import {evaluateNoacDoseCandidate} from '../src/components/noacDoseCandidateEngine.js';
import {analyzeNoacInteractions} from '../src/components/medicationInteractionChecker.js';
import {indiaIntegratedReview108} from '../src/components/indiaIntegratedReview108.mjs';
import {indiaRiskReview} from '../src/components/indiaRiskReview.mjs';
import {evaluateIndiaIngredientReference,indiaNamedReferencePack} from '../src/components/indiaIngredientReference.mjs';
import {indiaDocumentaryProduct} from '../src/components/indiaProductSelection.mjs';
import {indiaDoseOutcome} from '../src/components/indiaDoseOutcome.mjs';
import {makeReviewInputBinding} from '../src/components/reviewInputBinding.mjs';
import {gateSwitchingDoseCandidate} from '../src/components/integratedSwitchingReview.js';
import {buildIndiaSwitchManagement107} from '../src/components/indiaSwitchManagement107.mjs';
import {pePresentationBinding} from '../src/components/indiaRiskContext.mjs';
import recompute from '../../backend/validation/indiaCandidateRecompute.cjs';
import switching from '../../backend/validation/indiaSwitchRecompute.cjs';
const {validateIndiaCandidateRecomputation}=recompute;
const {recomputeIndiaSwitchingReview,indiaWallClock}=switching;
const products={Eliquis:['Apixaban','exact','PFIZER_INDIA_PI'],Rivaxa:['Rivaroxaban','exact','RIVAXA'],Xarelto:['Rivaroxaban','bayer',null],Dablexa:['Dabigatran','dablexa',null],AFOGATRAN:['Dabigatran','afogatran',null],Supexa:['Edoxaban','supexa',null]};
const safety={severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No'};
const oral=name=>({name,genericName:name,ingredients:[name],ingredientResolutionStatus:'resolved',route:'Oral',routeConfirmed:true});
const spec=(id,product,title,dose=null,frequency=null,options={})=>({id,product,title,expected:{dose,frequency,reference:options.reference??null,referenceFrequency:options.referenceFrequency??null,stroke:options.stroke===undefined?2:options.stroke,bleed:options.bleed===undefined?1:options.bleed,pe:options.pe??null,ddi:options.ddi??null,switch:options.switch??'NOT_REQUESTED'},options});
const scenarios=[
 spec('S01','Eliquis','NVAF baseline','5 mg','Twice daily'),
 spec('S02','Eliquis','NVAF two reduction factors','2.5 mg','Twice daily',{patient:{age:80,weight:60},stroke:3}),
 spec('S03','Rivaxa','NVAF baseline','20 mg','Once daily'),
 spec('S04','Rivaxa','NVAF moderate renal impairment','15 mg','Once daily',{scr:1.8}),
 spec('S05','Eliquis','DVT initial day 7','10 mg','Twice daily',{ind:'DVT',day:7,stroke:null,bleed:null}),
 spec('S06','Eliquis','DVT continuation day 8','5 mg','Twice daily',{ind:'DVT',day:8,stroke:null,bleed:null}),
 spec('S07','Rivaxa','DVT initial day 21','15 mg','Twice daily for 21 days',{ind:'DVT',day:21,stroke:null,bleed:null}),
 spec('S08','Rivaxa','DVT continuation day 22','20 mg','Once daily',{ind:'DVT',day:22,stroke:null,bleed:null}),
 spec('S09','Eliquis','Extended VTE after completed course','2.5 mg','Twice daily',{ind:'DVT',extended:true,stroke:null,bleed:1.5}),
 spec('S10','Rivaxa','Extended VTE after completed course','10 mg','Once daily',{ind:'DVT',extended:true,stroke:null,bleed:1.5}),
 spec('S11','Eliquis','Acute PE with verified presentation','10 mg','Twice daily',{ind:'PE',day:1,stroke:null,bleed:null,pe:0}),
 spec('S12','Rivaxa','Acute PE Indian product discrepancy',null,null,{ind:'PE',day:1,stroke:null,bleed:null,pe:0}),
 spec('S13','Xarelto','NVAF named documentary reference',null,null,{reference:'20 mg',referenceFrequency:'Once daily'}),
 spec('S14','Dablexa','NVAF named documentary reference',null,null,{reference:'150 mg',referenceFrequency:'Twice daily'}),
 spec('S15','AFOGATRAN','NVAF named documentary reference',null,null,{reference:'150 mg',referenceFrequency:'Twice daily'}),
 spec('S16','Supexa','NVAF named documentary reference',null,null,{reference:'60 mg',referenceFrequency:'Once daily'}),
 spec('S17','Supexa','NVAF renal documentary reference',null,null,{scr:1.8,reference:'30 mg',referenceFrequency:'Once daily'}),
 spec('S18','Dablexa','Ongoing DVT following parenteral course',null,null,{ind:'DVT',ongoing:true,reference:'150 mg',referenceFrequency:'Twice daily',stroke:null,bleed:1.5}),
 spec('S19','Supexa','Ongoing DVT following parenteral course',null,null,{ind:'DVT',ongoing:true,reference:'60 mg',referenceFrequency:'Once daily',stroke:null,bleed:1.5}),
 spec('S20','AFOGATRAN','VTE indication discrepancy',null,null,{ind:'DVT',ongoing:true,stroke:null,bleed:1.5}),
 spec('S21','Eliquis','Active major bleeding hold',null,null,{clinical:{activeMajorBleeding:'Yes'},labs:{activeBleeding:'Yes'},bleed:null}),
 spec('S22','Rivaxa','Unknown bleeding status hold',null,null,{clinical:{activeMajorBleeding:'Unknown'},labs:{activeBleeding:'Unknown'}}),
 spec('S23','Eliquis','Unreconciled medication list hold',null,null,{reconciliation:'NOT_PERFORMED',ddi:'INCOMPLETE'}),
 spec('S24','Eliquis','Systemic ketoconazole interaction hold',null,null,{meds:[oral('ketoconazole')],ddi:'INCOMPLETE'}),
 spec('S25','AFOGATRAN','Systemic inhibitor documentary review',null,null,{meds:[oral('ketoconazole')],ddi:'INCOMPLETE'}),
 spec('S26','Supexa','Verified systemic NSAID review',null,null,{meds:[oral('ibuprofen')],ddi:'INCOMPLETE',bleed:null}),
 spec('S27','Rivaxa','Unstable renal function hold',null,null,{labs:{renalFunctionStability:'UNSTABLE'}}),
 spec('S28','Eliquis','LVT specialist review',null,null,{ind:'LVT',stroke:null,bleed:null}),
 spec('S29','Dablexa','Warfarin transition without approved source',null,null,{transition:true,switch:'HELD_OR_PARTIAL_REVIEW',bleed:null}),
 spec('S30','Supexa','Warfarin transition without approved source',null,null,{transition:true,switch:'HELD_OR_PARTIAL_REVIEW',bleed:null}),
 spec('S31','Eliquis','PE missing presentation confirmation',null,null,{ind:'PE',day:1,clinical:{hestiaInstability:'Unknown',indiaPePresentationConfirmed:'No'},stroke:null,bleed:null}),
 spec('S32','Supexa','Uncertain renal measurement',null,null,{labs:{renalFunctionStability:'UNKNOWN'}}),
];
async function runCase(s){
 const [drug,mode,profile]=products[s.product],o=s.options,ind=o.ind??'NVAF',ongoing=o.ongoing||o.extended,current=o.transition?'Warfarin':ongoing?drug:'None';
 const patient={age:70,sex:'male',height:170,weight:75,sbp:120,heartRate:75,...o.patient};
 const clinicalInfo={indication:ind,treatmentStatus:o.transition?'Switching anticoagulant':ongoing?'Already on NOAC':'Newly diagnosed',currentAnticoagulant:current,activeMajorBleeding:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',pregnancy:'No',antiphospholipidSyndrome:'No',heartFailure:'No',hypertension:'Yes',diabetes:'No',strokeHistory:'No',vascularDisease:'No',indiaEscHeartFailure:'No',indiaEscHypertension:'Yes',indiaEscVascularDisease:'No',hasbledHypertension:'No',hasbledRenal:'No',hasbledLiver:'No',hasbledStroke:'No',hasbledBleeding:'No',hasbledDrugs:'No',hasbledAlcohol:'No',bleedingHistory:'No',anemia:'No',activeCancer:'No',cardioversionRequested:'No',oxygenSaturation:98,chronicCardiopulmonary:'No',indiaPeCancerHistory:'No',hestiaInstability:'No',hestiaThrombolysis:'No',...((ind==='DVT'||ind==='PE')?{treatmentPhase:o.extended?'EXTENDED':'TREATMENT',apixabanTreatmentDay:o.day??40,rivaroxabanTreatmentDay:o.day??40,initialParenteralDays:5,indiaVteStableAfter30Days:ongoing?'Yes':'No',indiaVteBaselineCrCl:'70',indiaVteBaselineCrClConfirmed:'Yes',...(o.extended?{completedTreatmentMonths:6,priorVteTreatmentCompleted:'Yes',extendedVteRecurrenceRisk:'NOT_HIGH'}:{})}:{}),...(ind==='PE'?{indiaPePresentationConfirmed:'Yes',indiaPePresentationBinding:pePresentationBinding(patient.age,patient.sbp,patient.heartRate,98)}:{}),...o.clinical};
 const scr=o.scr??1.1,crcl=calculateCockcroftGault({ageYears:patient.age,weightKg:patient.weight,sex:patient.sex,creatinineMgDl:scr});
 const laboratoryVitals={serumCreatinine:scr,serumCreatinineRaw:String(scr),serumCreatinineUnit:'mg/dL',crcl,activeBleeding:'No',renalReplacementStatus:'NONE',renalFunctionStability:'STABLE',liverDisease:'No',cirrhosis:'No',alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2,...o.labs};
 const indiaProduct=profile?{profile,currentLabelAndAuthorizationConfirmed:true}:null;
 const medicationDetails={...safety,indiaPackMode:mode,indiaIntegrationVersion:'INDIA-108',noacUnderAssessment:drug,currentAnticoagulant:current,confirmedIndiaProfile:profile,apixabanProfile:drug==='Apixaban'&&profile?profile:'',isSwitching:o.transition?'Yes':'No',medicationReconciliationStatus:o.reconciliation??(o.meds?'COMPLETE':'EMPTY_CONFIRMED'),medications:o.meds??[],medicationReviewCompleted:true};
 const context={region:'India',patient,clinicalInfo,laboratoryVitals,medicationDetails};
 const data={...patient,regulatoryRegion:'India',clinicalInfo,laboratoryVitals,medicationDetails};
 const input={drug,currentAnticoagulant:current,patient,clinicalInfo,laboratoryVitals,medications:medicationDetails.medications,region:'India',apixabanProfile:medicationDetails.apixabanProfile,medicationReconciliationStatus:medicationDetails.medicationReconciliationStatus,isSwitching:medicationDetails.isSwitching,additionalSafety:{...safety,indiaProduct}};
 const {ruleReview,...standalone}=evaluateNoacDoseCandidate(input);
 const ddi=analyzeNoacInteractions({anticoagulant:drug,medications:input.medications,medicationReconciliationStatus:input.medicationReconciliationStatus,crcl,indication:ind,regulatoryRegion:'India',indiaProduct:indiaProduct??indiaDocumentaryProduct(mode,drug),anticoagulantDose:'',anticoagulantFrequency:''});
 if(o.transition){const wall=offset=>indiaWallClock(new Date(Date.now()+offset*60000));const last=wall(-360),start=wall(360),sample=wall(-60),follow=wall(1800);Object.assign(medicationDetails,{newAnticoagulant:drug,currentDose:'3 mg',currentFrequency:'Once daily',lastDoseDate:last.slice(0,10),lastDoseTime:last.slice(11,16),switchDate:start.slice(0,10),switchTime:start.slice(11,16),inr:'1.5',inrDate:sample.slice(0,10),switch107InrTime:sample.slice(11,16),switch107Confirmed:false,submittedPlanInputs:{inrTime:sample.slice(11,16),followUpDate:follow.slice(0,10),followUpTime:follow.slice(11,16)},switchProductName:s.product==='Supexa'?'Supexa OD':s.product,switchProductPresentation:drug==='Dabigatran'?'150 mg capsule':'60 mg tablet',switchProductIdentityVerified:true,switchSourceRevisionVerified:true,switchIndicationMappingVerified:true});const r=await recomputeIndiaSwitchingReview(data,{...standalone,ruleReview},ddi);medicationDetails.switchingReview=r.review;medicationDetails.switchingSourceProfile=r.profile;medicationDetails.switchingManagement107=buildIndiaSwitchManagement107({...context,switchingReview:r.review});}
 const binding=makeReviewInputBinding(context);
 medicationDetails.doseCandidateReview={...gateSwitchingDoseCandidate(standalone,medicationDetails.switchingReview??null,medicationDetails.isSwitching),assessmentProjectionVersion:'INDIA-108',reviewInputBinding:binding};
 medicationDetails.interactionReview={...ddi,reviewInputBinding:binding};
 const integrated=indiaIntegratedReview108(context);
 const outcome=indiaDoseOutcome({region:'India',indication:ind,drug,profile,doseReview:medicationDetails.doseCandidateReview,ddi:medicationDetails.interactionReview,switching:medicationDetails.switchingReview,isSwitching:medicationDetails.isSwitching,target:medicationDetails.newAnticoagulant,contextIssue:integrated.currentWorkflowRecorded?null:'Repeat current review.'});
 const server=await validateIndiaCandidateRecomputation(JSON.parse(JSON.stringify(data)));
 const risk=indiaRiskReview(patient,clinicalInfo,laboratoryVitals,medicationDetails),score=key=>risk.find(r=>r.key===key)?.result?.score??null;
 const named=indiaNamedReferencePack(mode,drug);
 const ref=named?evaluateIndiaIngredientReference(input,{mode,brand:named.brand,ingredient:drug,form:named.form,strength:String(named.strengths.at(-1)),identityConfirmed:true},true,mode==='afogatran',mode==='supexa',{named105Confirmed:true,vteConfirmed:!!ongoing,recurrence105Confirmed:!!o.extended}):null;
 const actual={dose:outcome.dose,frequency:outcome.frequency,reference:ref?.reference?.dose??null,referenceFrequency:ref?.reference?.frequency??null,stroke:score('cha2ds2vasc'),bleed:score(ind==='NVAF'?'hasbled':'vteBleed'),pe:score('spesi'),ddi:ddi.screeningStatus,switch:integrated.rows.find(x=>x.key==='switch')?.status};
 const differences=Object.keys(s.expected).filter(k=>!(k==='ddi'&&s.expected[k]===null)&&actual[k]!==s.expected[k]).map(k=>`${k}: expected ${s.expected[k]} / observed ${actual[k]}`);
 if(!server.valid)differences.push('Server replay: '+server.errors.join(' '));
 if(!integrated.currentWorkflowRecorded)differences.push('Current integrated review failed');
 if(outcome.actionable!==false||integrated.clinicalRelease!=='NOT_AUTHORIZED'||ref?.actualProductAuthorized===true||ref?.candidate!=null)differences.push('Authorization invariant failed');
 const inputs={patient,clinicalInfo,laboratoryVitals,medicationDetails:Object.fromEntries(Object.entries(medicationDetails).filter(([k])=>!['doseCandidateReview','interactionReview','switchingReview','switchingManagement107','switchingSourceProfile'].includes(k)))};
 return {id:s.id,product:s.product,title:s.title,syntheticOnly:true,expected:s.expected,actual,passed:differences.length===0,differences,inputs,integrated:integrated.rows,reason:outcome.issues,referenceReason:ref?.reason??null,referenceSource:ref?.source??null,doseSource:outcome.candidate?.sourceReference??null,ddiAlerts:ddi.alerts,ddiManagement:ddi.managementReview,transition:medicationDetails.switchingManagement107??null,risk,server,clinicalRelease:'NOT_AUTHORIZED'};
}
export async function runDemo113(){const rows=[];for(const s of scenarios)rows.push(await runCase(s));return rows;}
const esc=v=>String(v??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function html(rows){return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>NOACare synthetic demonstration</title><style>body{font:16px system-ui,sans-serif;background:#f1f5f9;color:#142537;margin:0}main{max-width:1100px;margin:auto;padding:28px}header{background:#123b50;color:white;padding:24px;border-radius:12px}h1{margin:0 0 12px}p{line-height:1.6}article{background:white;padding:18px;margin:14px 0;border-radius:10px;border:1px solid #dbe3e9}summary{cursor:pointer;font-weight:600}table{border-collapse:collapse;width:100%;font-size:14px}td,th{padding:8px;border-bottom:1px solid #dae4e9;text-align:left}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}.note{color:#8c4500;font-weight:600}small{color:#536879}@media print{body{background:white}article{break-inside:avoid}header{color:black;background:white}}</style><main><header><h1>NOACare | Synthetic demonstration</h1><p>Fixed fictional cases • Update 113 • Review only, not clinical authorization.</p></header><p class="note">This offline report is a recorded software replay, not a live clinical assessment or independent clinical validation. No real patients, no database, no prescribing or switch orders.</p><p>${rows.filter(x=>x.passed).length}/${rows.length} expected software outcomes matched. Select a case to inspect input values, evidence, safety findings and score details.</p>${rows.map(r=>`<article><details><summary>${esc(r.id)} — ${esc(r.product)} | ${esc(r.title)} — ${r.passed?'Software match':'Mismatch'}</summary><table><tr><th>Engine</th><th>Observed result</th></tr><tr><td>Provisional dose (not an order)</td><td>${esc(r.actual.dose)} / ${esc(r.actual.frequency)}</td></tr><tr><td>Separate documentary reference only</td><td>${esc(r.actual.reference)} / ${esc(r.actual.referenceFrequency)}</td></tr><tr><td>DDI screening</td><td>${esc(r.actual.ddi)}</td></tr><tr><td>Switching</td><td>${esc(r.actual.switch)}</td></tr><tr><td>CHA₂DS₂-VASc</td><td>${esc(r.actual.stroke)}</td></tr><tr><td>Bleeding score</td><td>${esc(r.actual.bleed)}</td></tr><tr><td>sPESI</td><td>${esc(r.actual.pe)}</td></tr></table><p>${esc(r.reason.join(' '))}</p><p>${esc(r.referenceReason??'')}</p><p>Server clinical recomputation: ${r.server.valid?'Matched':'Rejected'}; no live DB or authorization.</p><details><summary>Full synthetic inputs and observed evidence</summary><pre>${esc(JSON.stringify(r,null,2))}</pre></details></details></article>`).join('')}</main></html>`;}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const out=resolve(process.argv[2]||'demo113-results');mkdirSync(out,{recursive:true});const rows=await runDemo113();const summary={stage:113,syntheticOnly:true,total:rows.length,matched:rows.filter(x=>x.passed).length,candidate:rows.filter(x=>x.actual.dose).length,documentaryReference:rows.filter(x=>x.actual.reference).length,heldWithoutReference:rows.filter(x=>!x.actual.dose&&!x.actual.reference).length,serverMatched:rows.filter(x=>x.server.valid).length,clinicalRelease:'NOT_AUTHORIZED',databaseApply:'LOCKED'};writeFileSync(join(out,'Demo113-cases.json'),JSON.stringify(rows,null,2));writeFileSync(join(out,'Demo113-summary.json'),JSON.stringify(summary,null,2));writeFileSync(join(out,'Demo113.html'),html(rows));console.log(JSON.stringify(summary));for(const r of rows.filter(x=>!x.passed))console.error(r.id,r.differences);assert.equal(summary.matched,summary.total);}
