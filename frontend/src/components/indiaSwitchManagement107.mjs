import { classifyRenalContext } from '../clinicalRules/advancedRenalReview.js';
// Documentary review of submitted fields, not a new clinical transition rule.
// Indian PI first. Never return a dose, start/stop order, or clearance.
import {canonicalSwitchAgent} from './switchingLabelCriteria.js';
import {indiaClinicalTimestamp} from './indiaSwitchClock.mjs';
import {calculateCockcroftGault} from './cockcroftGault.mjs';
import {pendingMedicationEntryIssue} from './pendingMedicationEntry.mjs';
import {renalMeasurementAgrees} from './renalMeasurement.mjs';
import {BAYER_XARELTO_SOURCES} from './indiaBayerXareltoReview.mjs';
const NOACS=['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'];
const AGENTS=[...NOACS,'Warfarin','UFH','LMWH','Fondaparinux'];
const DABLEXA={label:'Abbott India Dablexa PI v4.0 (20 February 2024), §4.2–4.3, pp. 3–4',url:'https://www.abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf'};
const BAYER={label:'Bayer India Xarelto 15/20 mg PI, §4.2, p. 1',...BAYER_XARELTO_SOURCES.therapeutic};
const SUPEXA={label:'Zuventus India Supexa OD PI, §4.2, transition Table 2',url:'https://www.zuventus.com/products/supexa-od-15-tablets'};
const GUIDANCE={label:'Indian expert recommendations (2022), Table 11 — contextual only',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC8933593/'};
const EHRA={label:'EHRA Practical Guide (2021), Figure 4 — AF context only',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC11636576/'};
const num=v=>['number','string'].includes(typeof v)&&/^\d+(?:\.\d+)?$/.test(String(v).trim())?Number(v):NaN;
const norm=v=>typeof v==='string'?v.trim().toLowerCase():'';
const stamp=(d,t)=>indiaClinicalTimestamp(d,t)?.getTime()??NaN;
const combinedStamp=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)?stamp(v.slice(0,10),v.slice(11)):NaN;
const minutes=(a,b)=>(a-b)/60000;
// UI and supplementary review share the route scope: the independently
// recorded last administration is required for the applicable NVAF comparisons.
export function requiresSupexaLastSourceConfirmation({criterionId,indication,productName,isSwitching}={}){
 return isSwitching==='Yes'&&indication==='NVAF'&&norm(productName)==='supexa od'&&
  ['IN_SUPEXA_FROM_VKA','IN_SUPEXA_FROM_ORAL','IN_SUPEXA_FROM_LMWH','IN_SUPEXA_TO_ORAL','IN_SUPEXA_TO_PARENTERAL'].includes(criterionId);
}
export function buildIndiaSwitchManagement107({region,patient={},clinicalInfo:c={},laboratoryVitals:l={},medicationDetails:m={},switchingReview:r=null}={}){
 if(!['india','in'].includes(norm(region))||m.isSwitching!=='Yes')return null;
 const from=canonicalSwitchAgent(m.currentAnticoagulant),to=canonicalSwitchAgent(m.newAnticoagulant),indication=c.indication||c.primaryIndication||c.condition;
 const hasNoac=NOACS.includes(from)||NOACS.includes(to);
 const tasks=['Verify exact indication, current treatment phase and both actual products.','Reconcile last administration, adherence, planned transition and follow-up; avoid unintended gaps or overlap.','Review renal/hepatic function, bleeding, concomitant medication and local protocol.'];
 if(from==='Warfarin')tasks.push('Review VKA discontinuation, INR collection time and target product threshold.');
 if(to==='Warfarin')tasks.push('Prescriber must specify the overlap or alternative coverage plan and INR monitoring; residual NOAC can distort INR. No VKA dose generated.');
 if(from==='UFH'||to==='UFH')tasks.push('Confirm continuous IV UFH versus intermittent administration and the infusion record.');
 if([from,to].some(x=>['LMWH','Fondaparinux'].includes(x)))tasks.push('Confirm exact injectable agent, route, schedule and renal suitability.');
 if(NOACS.includes(from)&&NOACS.includes(to))tasks.push('Reconcile both product labels and residual exposure; do not infer equivalent doses.');
 if(['DVT','PE'].includes(indication))tasks.push('Verify initial/continuation/extended treatment and any required therapeutic parenteral lead-in.');
 const refs=hasNoac?[GUIDANCE,...(indication==='NVAF'?[EHRA]:[])]:[];
 const base={version:'INDIA-107',from,to,indication:indication??null,tasks,refs,underlyingRule:r?.ruleCode??null,underlyingCompleteness:r?.assessmentCompleteness??null,actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,clinicalRelease:'NOT_AUTHORIZED',candidate:null,dose:null,frequency:null,startTime:null,stopTime:null};
 const out=(disposition,reason,comparison=null)=>({...base,disposition,reason,comparison});
 if(!AGENTS.includes(from)||!AGENTS.includes(to)||from===to)return out('INVALID_DIRECTION','Select two different recognized anticoagulants.');
 if(indication==='LVT')return out('SPECIALIST_REVIEW','LVT requires specialist-directed transition and evidence review.');
 if(!['NVAF','DVT','PE'].includes(indication))return out('INDICATION_REVIEW','Classify VTE into DVT or PE and document treatment phase.');
 if(!hasNoac)return out('NON_NOAC_PROTOCOL','Warfarin/parenteral-only transition requires an approved local protocol.');
 const name=norm(m.switchProductName),presentation=norm(m.switchProductPresentation);
 const dab=['dablexa','abbott india dablexa'].includes(name),bay=['xarelto','bayer india xarelto'].includes(name);
 const supexaNvafOral=name==='supexa od'&&indication==='NVAF'&&NOACS.includes(from)&&NOACS.includes(to)&&[from,to].includes('Edoxaban');
 const supexaNvafVka=name==='supexa od'&&indication==='NVAF'&&from==='Warfarin'&&to==='Edoxaban';
 const supexaNvafHeparin=name==='supexa od'&&indication==='NVAF'&&['LMWH','UFH'].includes(from)&&to==='Edoxaban';
 const supexaNvafOutgoingHeparin=name==='supexa od'&&indication==='NVAF'&&from==='Edoxaban'&&['LMWH','UFH'].includes(to);
 const supexa=name==='supexa od'&&(supexaNvafOutgoingHeparin||supexaNvafHeparin||supexaNvafVka||supexaNvafOral||(['DVT','PE'].includes(indication)&&((['LMWH','UFH'].includes(from)&&to==='Edoxaban')||(from==='Edoxaban'&&['LMWH','UFH'].includes(to)))));
 const label=dab?DABLEXA:bay?BAYER:supexa?SUPEXA:null;
 if(label)base.refs=[label,...refs];
 const highRisk=/BLOCK|CONTRAINDICATED|CRITICAL|^HIGH$/i.test(`${r?.status??''}`)||/BLOCK|CONTRAINDICATED|CRITICAL|^HIGH$/i.test(`${r?.severity??''}`);
 if(highRisk)return out('HIGH_PRIORITY_REVIEW','Existing transition safety finding requires clinician review.');
 if(!label)return out(r?.assessmentCompleteness==='COMPLETE_SUBMITTED_PLAN_REVIEW'?'SUBMITTED_PLAN_REVIEW_RECORDED': 'EXISTING_CRITERION_OR_MANUAL_REVIEW','Use the existing source-profile and integrated transition review; this checklist does not change its result.');
 const drug=dab?'Dabigatran':supexa?'Edoxaban':'Rivaroxaban';
 const sourceSupexa=supexaNvafOral&&from==='Edoxaban';
 const productAligned=sourceSupexa?m.noacUnderAssessment===to&&m.indiaPackMode!=='supexa':m.noacUnderAssessment===drug&&m.indiaPackMode===(dab?'dablexa':supexa?'supexa':'bayer');
 if(![from,to].includes(drug)||!productAligned)return out('PRODUCT_MISMATCH','Selected Indian PI does not match either anticoagulant.');
 if(!(dab?/^150\s*mg\s+(?:hard )?capsules?$/:supexa?/^(30|60)\s*mg\s+(?:film[- ]coated )?tablets?$/:/^(15|20)\s*mg\s+(?:film[- ]coated )?tablets?$/).test(presentation))return out('PRODUCT_REVIEW','Verify the exact supported product presentation.');
 if(m.switchProductIdentityVerified!==true||m.switchSourceRevisionVerified!==true||m.switchIndicationMappingVerified!==true||m.switch107Confirmed!==true)return out('DOCUMENTATION_REQUIRED','Verify the exact Indian PI and independently confirm the submitted transition fields.');
 const crcl=calculateCockcroftGault({ageYears:patient.age,weightKg:patient.weight,sex:patient.sex,creatinineMgDl:l.serumCreatinine});
 if(!r||!Number.isInteger(num(patient.age))||num(patient.age)<18||num(patient.age)>74||crcl===null||crcl!==l.crcl||!renalMeasurementAgrees(patient,l)||crcl<=30+1e-9||crcl>150||num(patient.weight)<50||num(patient.weight)>150||l.renalFunctionStability!=='STABLE'||l.renalReplacementStatus!=='NONE'||!classifyRenalContext(l).verifiedNonDialysis||c.activeMajorBleeding!=='No'||l.activeBleeding!=='No'||l.liverDisease!=='No'||l.cirrhosis!=='No')return out('SAFETY_REVIEW','Conservative adult reference requires stable verified renal measurements, no dialysis, and explicit negative bleeding/hepatic findings.');
 if(c.majorBleedingLesion!=='No'||c.bleedingHistory!=='No'||c.anemia!=='No'||!Number.isFinite(num(patient.sbp))||num(patient.sbp)<100||num(patient.sbp)>160||
    !Object.hasOwn(l,'serumCreatinineRaw')||!Object.hasOwn(l,'serumCreatinineUnit')||
    [[l.alt,l.altUpperLimitNormal],[l.ast,l.astUpperLimitNormal],[l.bilirubin,l.bilirubinUpperLimitNormal]].some(([v,u])=>!Number.isFinite(num(v))||!Number.isFinite(num(u))||num(v)<=0||num(u)<=0||num(v)>num(u)))
  return out('SAFETY_REVIEW','Verify the major-bleeding lesion, bleeding history, anaemia, measured blood pressure, renal provenance and hepatic results before comparing the submitted transition.');
 if(c.mechanicalValve!=='No'||c.rheumaticMitralStenosis!=='No'||c.antiphospholipidSyndrome!=='No'||m.severeHypersensitivity!=='No'||m.hepaticCoagulopathy!=='No'||m.triplePositiveAPS!=='No'||m.breastfeeding!=='No'||(!['male','m'].includes(norm(patient.sex))&&c.pregnancy!=='No')||c.pregnancy==='Yes'||canonicalSwitchAgent(c.currentAnticoagulant)!==from)return out('SAFETY_REVIEW','Reconcile anticoagulant history and explicitly verify contraindication and pregnancy findings.');
 if(pendingMedicationEntryIssue(m.medicationEntry,m.selectedRxNormId,m.selectedDrugDetails)||m.medicationReconciliationStatus!=='EMPTY_CONFIRMED'||!Array.isArray(m.medications)||m.medications.length!==0)return out('DDI_REVIEW','This narrow documentary comparison excludes other medicines; complete interaction assessment separately.');
 if(bay&&(indication==='PE'||c.treatmentPhase==='EXTENDED'))return out('INDICATION_REVIEW','Bayer acute PE and extended-prevention presentation discrepancies remain held.');
 if(['DVT','PE'].includes(indication)&&c.activeCancer!=='No')return out('SAFETY_REVIEW','Document the active cancer finding for this conservative VTE comparison; clinician review is required.');
 if(indication==='PE'&&(c.hestiaInstability!=='No'||c.hestiaThrombolysis!=='No'||c.hemodynamicallyUnstablePE!=null&&c.hemodynamicallyUnstablePE!=='No'&&c.hemodynamicallyUnstablePE!==false||
    !Number.isFinite(num(patient.heartRate))||num(patient.heartRate)<40||num(patient.heartRate)>=110||!Number.isFinite(num(c.oxygenSaturation))||num(c.oxygenSaturation)<90||num(c.oxygenSaturation)>100))
  return out('SAFETY_REVIEW','Unstable or uncertain PE presentation requires specialist review; verify recorded stability, reperfusion requirements, pulse and oxygen saturation. No transition criterion is matched.');
 if(indication!=='NVAF'&&c.treatmentPhase!=='TREATMENT')return out('PHASE_REVIEW','This new comparison is limited to NVAF and active VTE treatment.');
 const last=stamp(m.lastDoseDate,m.lastDoseTime),planned=stamp(m.switchDate,m.switchTime),next=stamp(m.scheduledSourceDate,m.scheduledSourceTime);
 if(!Number.isFinite(last)||!Number.isFinite(planned)||planned<last)return out('TIMELINE_REVIEW','Provide consistent submitted last-dose and proposed transition timestamps.');
 let criterion=null,met=false;
 if(supexa){
  // The existing source-profile comparison must independently reproduce the
  // criterion. This supplementary check cannot turn a partial review into clearance.
  const lead=num(c.initialParenteralDays);
  if((!supexaNvafOral&&!supexaNvafVka&&!supexaNvafHeparin&&!supexaNvafOutgoingHeparin&&(!Number.isInteger(lead)||lead<5||lead>365))||crcl<=50||crcl>80||num(patient.weight)<=60||num(patient.weight)>120)return out('PHASE_REVIEW','Verify the completed therapeutic parenteral course and conservative renal/weight scope; individual clinical review is required.');
  const outgoing=from==='Edoxaban';
  if((supexaNvafOral||supexaNvafVka||supexaNvafHeparin||supexaNvafOutgoingHeparin)&&(c.cardioversionRequested!=='No'||![c.heartFailure,c.hypertension,c.diabetes,c.strokeHistory].includes('Yes')))return out('SAFETY_REVIEW','Verify the NVAF risk factor and explicitly exclude cardioversion before comparing the submitted schedule.');
  const expected=supexaNvafVka?'IN_SUPEXA_FROM_VKA_MET':supexaNvafOral?(outgoing?'IN_SUPEXA_TO_ORAL_MET':'IN_SUPEXA_FROM_ORAL_MET'):outgoing?'IN_SUPEXA_TO_PARENTERAL_MET':from==='LMWH'?'IN_SUPEXA_FROM_LMWH_MET':'IN_SUPEXA_FROM_UFH_MET';
  criterion=supexaNvafVka?'SUPEXA_FROM_VKA':supexaNvafOral?(outgoing?'SUPEXA_TO_ORAL':'SUPEXA_FROM_ORAL'):outgoing?'SUPEXA_TO_PARENTERAL':from==='LMWH'?'SUPEXA_FROM_LMWH':'SUPEXA_FROM_UFH';
  const matched=r.ruleCode===expected&&r.assessmentCompleteness==='PARTIAL_OR_HELD'&&r.actionable===false&&r.automatedPrescribing===false&&r.requiresClinicianApproval===true;
  if(supexaNvafVka){
   if(m.submittedPlanInputs?.inrTime&&m.submittedPlanInputs.inrTime!==m.switch107InrTime)return out('TIMELINE_REVIEW','Resolve conflicting INR collection times.');
   const measured=stamp(m.inrDate,m.switch107InrTime),inr=num(m.inr);
   met=matched&&m.confirmedLastSourceDose===true&&typeof m.currentDose==='string'&&/^\d+(?:\.\d+)?(?:\s*mg)?$/.test(norm(m.currentDose))&&Number.parseFloat(m.currentDose)>0&&m.currentFrequency==='Once daily'&&/^60\s*mg\s+(?:film[- ]coated )?tablets?$/.test(presentation)&&Number.isFinite(measured)&&measured>=last&&measured<=planned&&m.inrDate===m.switchDate&&inr>0&&inr<=2.5;
  }else if(supexaNvafHeparin){
   // Verify independently recorded administration/infusion and timing, not a new recommendation.
   met=matched&&/^60\s*mg\s+(?:film[- ]coated )?tablets?$/.test(presentation)&&
    (from==='LMWH'?m.confirmedLastSourceDose===true&&m.confirmedSourceSchedule===true&&[720,1440].includes(minutes(next,last))&&next===planned:m.ufhInfusionStopConfirmed===true&&minutes(planned,last)===240);
  }else if(supexaNvafOutgoingHeparin){
   met=matched&&typeof m.currentDose==='string'&&['60','60 mg'].includes(norm(m.currentDose))&&m.currentFrequency==='Once daily'&&/^60\s*mg\s+(?:film[- ]coated )?tablets?$/.test(presentation)&&m.confirmedLastSourceDose===true&&m.confirmedSourceSchedule===true&&minutes(next,last)===1440&&next===planned;
  }else if(supexaNvafOral){
   const daily=['Rivaroxaban','Edoxaban'].includes(from);
   // The source dose is recorded, never recommended or converted here.
   const recordedDose=typeof m.currentDose==='string'&&/^\d+(?:\.\d+)?(?:\s*mg)?$/.test(norm(m.currentDose))&&Number.parseFloat(m.currentDose)>0;
   met=matched&&recordedDose&&m.currentFrequency===(daily?'Once daily':'Twice daily')&&
    (!outgoing||['60','60 mg'].includes(norm(m.currentDose)))&&/^60\s*mg\s+(?:film[- ]coated )?tablets?$/.test(presentation)&&
    m.confirmedLastSourceDose===true&&m.confirmedSourceSchedule===true&&minutes(next,last)===(daily?1440:720)&&next===planned;
  }else met=matched&&(outgoing?typeof m.currentDose==='string'&&['60','60 mg'].includes(norm(m.currentDose))&&m.currentFrequency==='Once daily'&&/^60\s*mg\s+(?:film[- ]coated )?tablets?$/.test(presentation)&&m.confirmedSourceSchedule===true&&minutes(next,last)===1440&&next===planned:from==='LMWH'?m.confirmedSourceSchedule===true&&[720,1440].includes(minutes(next,last))&&next===planned:m.ufhInfusionStopConfirmed===true&&minutes(planned,last)===240);
 }else if(from==='Warfarin'&&to===drug){
  if(m.submittedPlanInputs?.inrTime && m.submittedPlanInputs.inrTime!==m.switch107InrTime)return out('TIMELINE_REVIEW','Resolve conflicting INR collection times.');
  const measured=stamp(m.inrDate,m.switch107InrTime),inr=num(m.inr);
  criterion=dab?'DABLEXA_VKA_INR':indication==='NVAF'?'BAYER_VKA_NVAF_INR':'BAYER_VKA_DVT_INR';met=Number.isFinite(measured)&&measured>=last&&measured<=planned&&m.inrDate===m.switchDate&&inr>0&&(dab?inr<2:inr<=(indication==='NVAF'?3:2.5));
 }else if(from==='LMWH'&&to===drug){
  criterion=dab?'DABLEXA_FROM_LMWH':'BAYER_FROM_LMWH';met=m.confirmedSourceSchedule===true&&next>last&&planned>last&&minutes(next,planned)>=0&&minutes(next,planned)<=120;
 }else if(from==='UFH'&&to===drug){
  criterion=dab?'DABLEXA_FROM_UFH':'BAYER_FROM_UFH';met=m.ufhInfusionStopConfirmed===true&&planned===last;
 }else if(from===drug&&['LMWH','UFH'].includes(to)){
  criterion=dab?'DABLEXA_TO_PARENTERAL':'BAYER_TO_PARENTERAL';met=dab?m.confirmedLastSourceDose===true&&minutes(planned,last)>=720:m.confirmedSourceSchedule===true&&next>last&&planned===next;
 }else if(dab&&from===drug&&to==='Warfarin'){
  if(Math.abs(crcl-50)<1e-9)return out('SOURCE_CONFLICT','Dablexa PI overlap bands intersect at exactly CrCl 50; independent adjudication required.');
  const stop=combinedStamp(m.warfarinPlanInputs?.stopAt),follow=combinedStamp(m.warfarinPlanInputs?.followupAt);
  criterion='DABLEXA_TO_VKA_OVERLAP';met=minutes(stop,planned)===(crcl>50?4320:2880)&&minutes(follow,stop)>=2880;
 }
 if(!criterion)return out('EXISTING_CRITERION_OR_MANUAL_REVIEW','No new product-specific field comparison is configured for this direction.');
 if(dab&&to===drug&&indication!=='NVAF'&&!(Number.isInteger(num(c.initialParenteralDays))&&num(c.initialParenteralDays)>=5&&num(c.initialParenteralDays)<=10))return out('PHASE_REVIEW','Verify completed therapeutic parenteral lead-in before any dabigatran VTE comparison.');
 return out(met?'DOCUMENTARY_FIELDS_MATCH':'DOCUMENTARY_FIELDS_NOT_MET',met?'Submitted fields match only the selected PI criterion. Existing clinical holds, chronology verification and independent prescribing review remain mandatory.':'Submitted fields or confirmations do not match the limited PI criterion. Do not derive a treatment schedule.',{criterion,met});
}
