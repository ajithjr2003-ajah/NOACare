import {bayerSignal} from './bayerInteraction89.mjs';
// Manufacturer-supplied Indian insert evidence, for independent review only.
// No prescription, patient-dose candidate, completed switching plan or clinical clearance.
export const BAYER_XARELTO_SOURCES = Object.freeze({
 vascular:Object.freeze({strength:'2.5 mg',revision:'2026_01 (1 Jan 2026)',section:'4.1–4.5, p. 1; revision p. 2',sha256:'314ea800542860b3715ad7c03fff6bb3aa40066358346fe568e0bd937bbb1eed'}),
 orthopedic:Object.freeze({strength:'10 mg',revision:'2024_02 (16 Dec 2024)',section:'4.1–4.5, p. 1; revision p. 2',sha256:'30b6781c318aaaac5d7ed421deaf946b277bdbbebdf534168c6f6b7d4f2656b6'}),
 therapeutic:Object.freeze({strength:'15/20 mg',revision:'2024_02 (16 Dec 2024)',section:'4.1–4.5, p. 1; revision p. 2',sha256:'e7b01d72cdb5441ecd8bb6041b765ebfe76dd6fbeb342b227864fe68d26c3cb8'})
});
export const BAYER_XARELTO_SCOPES = Object.freeze({
 NVAF:'therapeutic',DVT_INITIAL:'therapeutic',DVT_CONTINUATION:'therapeutic',VTE_EXTENDED:'therapeutic',PE_INITIAL:'therapeutic',PCI_NVAF:'therapeutic',CARDIOVERSION:'therapeutic',HIP:'orthopedic',KNEE:'orthopedic',ACS:'vascular',CAD:'vascular',PAD:'vascular'
});
export const BAYER_XARELTO_SCOPE_LABELS = Object.freeze({NVAF:'NVAF stroke prevention',DVT_INITIAL:'Acute DVT, initial phase',DVT_CONTINUATION:'DVT continuation',VTE_EXTENDED:'Extended DVT/PE prevention',PE_INITIAL:'Acute PE treatment',PCI_NVAF:'NVAF after PCI',CARDIOVERSION:'TEE-guided cardioversion initiation',HIP:'Elective hip replacement',KNEE:'Elective knee replacement',ACS:'Post-ACS vascular prevention',CAD:'CAD vascular prevention',PAD:'Symptomatic PAD vascular prevention'});
const common = ['Exact Indian Xarelto pack and full current insert must be checked.','CrCl below 15 mL/min: not recommended; 15–29 mL/min: specialist caution.','Active clinically significant bleeding, hypersensitivity, pregnancy and hepatic coagulopathy are contraindications; breastfeeding must be discontinued before use.','Moderate renal impairment with exposure-increasing medicines requires caution.', 'All three inserts describe parenteral transitions: the applicable LMWH interval or discontinuation of continuous IV UFH, and timing of the next scheduled Xarelto dose for the reverse direction. These are documentary only; no full transition plan is generated.', 'All three inserts describe concurrent VKA during transition to VKA until INR reaches 2.0 or above, with INR interference and separate timing provisions. No warfarin dose, overlap order or INR interpretation is generated.'];
const facts = Object.freeze({
 NVAF:['20 mg once daily at CrCl ≥50; 15 mg once daily at CrCl 30–49; 15–29 requires caution.','Continue while stroke/systemic embolism risk persists. Take 15/20 mg with food.'],
 DVT_INITIAL:['15 mg twice daily for days 1–21, with food.'],
 DVT_CONTINUATION:['20 mg once daily from day 22, with food. Unlike the configured Rivaxa PI, the Bayer insert does not describe a 15 mg renal continuation reduction.','Duration depends on ongoing VTE risk.'],
 VTE_EXTENDED:['After at least six months, the 15/20 mg insert describes 10 or 20 mg once daily after individualized recurrence/bleeding assessment.','The separately supplied 10 mg insert lists elective orthopedic prophylaxis only in section 4.1; reconcile presentation scope before using 10 mg for extended VTE.'],
 PE_INITIAL:['The 15/20 mg insert section 4.1 explicitly names DVT treatment and recurrence prevention of DVT/PE, not acute PE treatment. Do not infer acute PE authorization from clinical trial tables.'],
 PCI_NVAF:['The 15/20 mg insert describes 15 mg once daily with a P2Y12 inhibitor, or 10 mg for moderate renal impairment, for no more than 12 months after PCI with stent.','The 10 mg insert does not list PCI in section 4.1; specialist review and presentation clarification required.'],
 CARDIOVERSION:['The 15/20 mg insert permits initiation or continuation in NVAF; for previously untreated patients undergoing TEE-guided cardioversion, initiation is at least four hours before the procedure.','Existing elective cardioversion safety review, adherence verification, thrombus exclusion, post-procedure and long-term plans remain required.'],
 HIP:['10 mg once daily for five weeks after elective hip replacement. Initial dose within 6–10 hours after surgery if hemostasis established; with or without food.'],
 KNEE:['10 mg once daily for two weeks after elective knee replacement. Initial dose within 6–10 hours after surgery if hemostasis established; with or without food.'],
 ACS:['2.5 mg twice daily plus ASA 75–100 mg/day, alone or with clopidogrel 75 mg/day or standard ticlopidine.','Elevated cardiac biomarkers, stabilization, at least 24 hours after hospital admission, and end of usual parenteral anticoagulation are required. Prior stroke/TIA: avoid.','Insert recommends at least 24 months; further duration individualized.'],
 CAD:['2.5 mg twice daily plus ASA 75–100 mg/day for high ischemic risk. Long term if benefit exceeds risk. Avoid prior hemorrhagic/lacunar stroke or ischemic non-lacunar stroke within the previous month.'],
 PAD:['2.5 mg twice daily plus ASA 75–100 mg/day for symptomatic PAD at high ischemic risk. Long term if benefit exceeds risk. Same stroke restrictions as CAD.']
});
const own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
export function bayerXareltoEvidence(region,drug,scope){
 if(!['INDIA','IN'].includes(region)||drug!=='Rivaroxaban'||!own(BAYER_XARELTO_SCOPES,scope))return null;
 return {source:BAYER_XARELTO_SOURCES[BAYER_XARELTO_SCOPES[scope]],scope,rows:[...facts[scope],...common],referenceOnly:true,actionable:false,requiresClinicianApproval:true};
}
const num=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
// Synthetic submitted-plan check only. Even a match is not clinical eligibility.
export function reviewBayerXareltoPlan(input={}){
 const e=bayerXareltoEvidence(input.region,input.drug,input.scope);
 const result=(status,issues)=>({status,issues,source:e?.source??null,candidate:null,dose:null,frequency:null,actionable:false,automatedPrescribing:false,requiresClinicianApproval:true});
 if(!e||input.product!=='BAYER_XARELTO_INDIA'||input.syntheticOnly!==true)return result('NOT_IN_SCOPE',['Exact Indian Bayer Xarelto and synthetic review mode required.']);
 if(input.fullInsertReviewed!==true||input.clinicalSafetyReviewed!==true)return result('HELD',['Independent pack, contraindication, DDI and complete clinical-context review required.']);
 const crcl=num(input.crcl),age=num(input.age),dose=num(input.submittedDose),s=input.scope,issues=[];
 if(age===null||age<18||crcl===null||crcl<30||crcl>200||input.renalStable!==true||input.noDialysis!==true)issues.push('Outside conservative adult stable CrCl ≥30 comparison; specialist review required.');
 if(['PE_INITIAL','PCI_NVAF','VTE_EXTENDED','CARDIOVERSION'].includes(s))issues.push('Documented pathway requires specialist adjudication or presentation/indication reconciliation; no dose-plan match enabled.');
 if(issues.length)return result('HELD',issues);
 let expected=null,freq=null;
 if(s==='NVAF'){expected=crcl>=50?20:15;freq='OD';}
 if(s==='DVT_INITIAL'){expected=15;freq='BID';if(!Number.isInteger(input.day)||input.day<1||input.day>21)issues.push('Documented DVT treatment day must be 1–21.');}
 if(s==='DVT_CONTINUATION'){expected=20;freq='OD';if(!Number.isInteger(input.day)||input.day<22)issues.push('Documented treatment day must be at least 22.');}
 if(['HIP','KNEE'].includes(s)){expected=10;freq='OD';if(input.electiveReplacement!==true||input.hemostasis!==true||num(input.firstDoseHours)===null||input.firstDoseHours<6||input.firstDoseHours>10||input.durationDays!==(s==='HIP'?35:14))issues.push('Verify elective replacement, hemostasis, initial 6–10 hour interval and label duration.');}
 if(['ACS','CAD','PAD'].includes(s)){expected=2.5;freq='BID';if(num(input.asaMg)===null||input.asaMg<75||input.asaMg>100)issues.push('Document label-specified ASA dose.');if(s==='ACS'){if(input.acsBiomarkers!==true||input.stable!==true||num(input.hoursSinceAdmission)===null||input.hoursSinceAdmission<24||input.parenteralEnded!==true||input.noPriorStrokeTia!==true)issues.push('ACS eligibility, timing and prior stroke/TIA checks incomplete.');if(!['NONE','CLOPIDOGREL_75','TICLOPIDINE_STANDARD'].includes(input.additionalAntiplatelet))issues.push('Additional antiplatelet regimen not verified against ACS insert.');}else if(input.highIschemicRisk!==true||input.strokeRestrictionsExcluded!==true||input.additionalAntiplatelet!=='NONE'||(s==='PAD'&&input.symptomaticPad!==true))issues.push('Verify vascular eligibility, stroke restrictions and ASA-only co-therapy.');}
 if(expected===null||dose!==expected||input.submittedFrequency!==freq||input.packStrength!==expected)issues.push('Submitted dose, frequency or pack presentation does not match this scoped label comparison.');
 if(expected>=15&&input.withFood!==true)issues.push('15/20 mg administration with food not verified.');
 return result(issues.length?'HELD':'DOCUMENTARY_FIELDS_MATCH',issues.length?issues:['Only selected submitted fields match the insert; no clinical clearance or treatment recommendation.']);
}
// Separate documentary transition criterion checks, never calculate a start time or VKA dose.
export function reviewBayerXareltoCriterion(i={}){
 const result=(status,reason)=>({status,reason,candidate:null,startTime:null,actionable:false,requiresClinicianApproval:true});
 if(i.region!=='INDIA'||i.product!=='BAYER_XARELTO_INDIA'||i.syntheticOnly!==true||i.sourceReviewed!==true)return result('HELD','Verify exact source and synthetic mode.');
 const n=num(i.value);if(n===null)return result('HELD','Numeric documented criterion required.');
 let match=false;
 if(i.type==='VKA_TO_XARELTO'&&['NVAF','DVT'].includes(i.indication)){if(i.preXareltoInrVerified!==true||i.vkaStopped!==true||n<=0)return result('HELD','Verify pre-Xarelto INR and stopped VKA.');match=n<=(i.indication==='NVAF'?3:2.5);}
 else if(i.type==='TEE_INITIATION'&&i.indication==='NVAF'){if(i.teeNegative!==true||i.previouslyUntreated!==true||i.procedureSafetyReviewed!==true)return result('HELD','Verify previously untreated status, negative TEE and full procedural safety.');match=n>=4;}
 else return result('HELD','No supported criterion for this indication.');
 return result(match?'DOCUMENTARY_CRITERION_MATCH':'HELD',match?'Single label criterion matches; no switch or procedure is authorized.':'Submitted value does not meet the scoped criterion.');
}
// Source-specific interaction flags are additive documentary evidence, never a negative screen.
export function bayerXareltoInteractionEvidence(region,drug,product,ingredient,route){
 if(region!=='INDIA'||drug!=='Rivaroxaban'||product!=='BAYER_XARELTO_INDIA'||typeof ingredient!=='string')return null;
 const key=ingredient.trim().toLowerCase();let finding=null;
 if(['ketoconazole','itraconazole','voriconazole','posaconazole','ritonavir'].includes(key))finding=route==='SYSTEMIC'?'Systemic azole/HIV protease inhibitor class: not recommended in the insert.':'Verify route and systemic exposure; do not assume safe.';
 if(['rifampicin','rifampin','phenytoin','carbamazepine','phenobarbitone','phenobarbital',"st. john's wort"].includes(key))finding='Inducer may decrease exposure; specialist review, no compensatory dose change.';
 if(['erythromycin','clarithromycin','fluconazole'].includes(key))finding='Exposure increase described; review renal function and combined bleeding risk. Do not automatically reduce dose.';
 if(['aspirin','acetylsalicylic acid','clopidogrel','ticlopidine','naproxen','enoxaparin','warfarin'].includes(key))finding='Review additive hemostatic effects and indication-specific combination/transition plan.';
 const signal=bayerSignal(key,route);
 if(signal)return {...signal,finding:'15/20 mg insert only. '+signal.finding,section:'4.4–4.5',referenceOnly:true,actionable:false,requiresClinicianApproval:true};
 return finding?{finding,section:'4.4–4.5',referenceOnly:true,actionable:false,requiresClinicianApproval:true}:null;
}

// Independent synthetic multi-medicine inventory. Never a negative screen, risk score or patient dose.
export function reviewBayerXareltoMedicationSet(input={}) {
 const result=(status,findings=[],unresolved=0,duplicates=0)=>({status,findings,unresolved,duplicates,screeningCompleted:false,candidate:null,actionable:false,requiresClinicianApproval:true});
 if(input.region!=='INDIA'||input.drug!=='Rivaroxaban'||input.product!=='BAYER_XARELTO_INDIA'||input.syntheticOnly!==true||input.sourceReviewed!==true||!Array.isArray(input.medications)||input.medications.length>30)return result('HELD');
 const findings=[],seen=new Set();let unresolved=0,duplicates=0;
 for(const entry of input.medications){
  if(!entry||typeof entry.ingredient!=='string'||!entry.ingredient.trim()||entry.ingredient.length>120||entry.identityConfirmed!==true){unresolved++;continue;}
  const key=entry.ingredient.trim().toLowerCase();
  const aliases=new Map([['rifampin','rifampicin'],['acetylsalicylic acid','aspirin'],['phenobarbitone','phenobarbital']]);
  const name=aliases.get(key)??key;
  const route=['SYSTEMIC','LOCAL'].includes(entry.route)?entry.route:'UNKNOWN';
  const id=JSON.stringify([name,route]);if(seen.has(id)){duplicates++;continue;}seen.add(id);
  const evidence=bayerXareltoInteractionEvidence('INDIA','Rivaroxaban','BAYER_XARELTO_INDIA',name,route);
  if(!evidence||route==='UNKNOWN')unresolved++;
  if(evidence)findings.push({ingredient:name,route,...evidence});
 }
 return result(findings.length?'DOCUMENTARY_FINDINGS_REVIEW_REQUIRED':'NO_CLEARANCE',findings,unresolved,duplicates);
}
