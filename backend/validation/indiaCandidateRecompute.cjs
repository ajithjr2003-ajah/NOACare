'use strict';
// Integrity check using the same versioned pure clinical modules as the client.
// Not independent clinical validation, authorization, or a prescription service.
const {isDeepStrictEqual}=require('node:util');
const {normalizeRegulatoryRegion}=require('./regulatoryRegion');
const {recomputeIndiaSwitchingReview}=require('./indiaSwitchRecompute.cjs');
const JSONValue=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
const fail=message=>({valid:false,errors:[message]});
const pass=()=>({valid:true,errors:[]});
const SAFETY_KEYS=['severeHypersensitivity','hepaticCoagulopathy','triplePositiveAPS','breastfeeding',
 'apixabanSevereRenalConfirmed','rivaroxabanRenalContinuationConfirmed','rivaroxabanRenalStandardConfirmed','rivaroxabanRegionalSevereContinuationConfirmed',
 'rivaroxabanRegionalSevereInitialOrStandardExtended','rivaroxabanNvafSevereRenalConfirmed',
 'rivaroxabanRegionalOrthoSevereRenalConfirmed','rivaroxabanExtendedHighRiskSelected','rivaroxabanExtendedModerateRiskBalanced'];
const equal=(a,b)=>isDeepStrictEqual(JSONValue(a),JSONValue(b));
const patientInputs=data=>Object.fromEntries(['age','sex','height','weight','liverStatus','creatinine','creatinineRaw','creatinineUnit','crcl'].filter(key=>Object.hasOwn(data,key)).map(key=>[key,data[key]]));
function evaluationInputs(data,indiaProduct){
 const m=data.medicationDetails,additionalSafety={indiaProduct};
 for(const key of SAFETY_KEYS)if(Object.hasOwn(m,key))additionalSafety[key]=m[key];
 return {drug:m.noacUnderAssessment,currentAnticoagulant:m.currentAnticoagulant,patient:patientInputs(data),clinicalInfo:data.clinicalInfo,medicationHistory:{adherence:m.adherence,missedDoses:m.missedDoses},laboratoryVitals:data.laboratoryVitals,medications:m.medications,region:data.regulatoryRegion,apixabanProfile:m.apixabanProfile,medicationReconciliationStatus:m.medicationReconciliationStatus,additionalSafety};
}
// The browser saves the merged display for rivaroxaban, including all original
// alerts in sources. Recompute that projection; never trust client rule flags.
// Older raw screens remain verifiable as raw screens, not a clinical clearance.
async function alertsAgree(data,ddi,stored,configuredProduct,result){
 if(equal(ddi.alerts,stored?.alerts))return true;
 const m=data.medicationDetails;
 if(m.noacUnderAssessment!=='Rivaroxaban'||!Array.isArray(stored?.alerts))return false;
 const [{mergeNoacAlerts},{evaluateNoacDoseCandidate}]=await Promise.all([import('../../frontend/src/components/medicationInteractionChecker.js'),import('../../frontend/src/components/noacDoseCandidateEngine.js')]);
 const evaluated=result??evaluateNoacDoseCandidate(evaluationInputs(data,configuredProduct));
 const flags=(evaluated.ruleReview?.flags||[]).filter(f=>['STRONG_PGP_CYP3A_INHIBITOR','STRONG_INDUCER'].includes(f.code)).flatMap(flag=>{
  const message=String(flag.message||'').toLowerCase();
  const matched=(m.medications||[]).filter(medicine=>medicine?.name&&message.includes(String(medicine.name).trim().toLowerCase()));
  return (matched.length?matched:[null]).map(medicine=>({...flag,medicine:medicine?.name||'',title:String(flag.code).replace(/_/g,' ').toLowerCase().replace(/\b\w/g,char=>char.toUpperCase()),explanation:flag.message||'',action:'Verify the exact regional product information and obtain prescriber/pharmacist review. No automatic dose change is generated.'}));
 });
 return equal(mergeNoacAlerts(ddi.alerts,flags,m.medications),stored.alerts);
}
// U103: newly saved Indian review envelopes must reproduce the complete dose
// disposition, including held status, flags, source and explanation. A legacy
// manual note is not a versioned clinical result and cannot establish clearance.
async function doseProjectionAgrees(data, result, transition){
 const m=data.medicationDetails, saved=m.doseCandidateReview;
 if(saved?.assessmentProjectionVersion==null)return true;
 if(!['INDIA-103','INDIA-104','INDIA-108'].includes(saved.assessmentProjectionVersion))return false;
 const {pendingMedicationEntryIssue}=require('./pendingMedicationEntry.cjs');
 if(pendingMedicationEntryIssue(m.medicationEntry,m.selectedRxNormId,m.selectedDrugDetails))return false;
 const {gateSwitchingDoseCandidate}=await import('../../frontend/src/components/integratedSwitchingReview.js');
 const {ruleReview:ignored,...standalone}=result;
 const expected=gateSwitchingDoseCandidate(standalone,transition,m.isSwitching);
 const {reviewInputBinding:binding,assessmentProjectionVersion:version,...actual}=saved;
 // Structural completion already verifies input binding. Verify every other
 // output field, not just the numerical candidate.
 return equal(expected,actual);
}
async function validateIndiaCandidateRecomputation(data){
 const { validateIndiaHybridPayload } = require('./indiaHybridServerVerifier.cjs');
 const hybridCheck = await validateIndiaHybridPayload(data);
 if (!hybridCheck.valid) return { valid: false, errors: hybridCheck.errors };
 const m=data?.medicationDetails, saved=m?.doseCandidateReview;
 const continuity=require('./indiaContinuityRecord.cjs').continuityReview(data);
 if(continuity.issue)return fail(continuity.issue);
 if(normalizeRegulatoryRegion(data?.regulatoryRegion)!=='India')return pass();
 if(saved?.assessmentProjectionVersion==='INDIA-108'||m?.indiaIntegrationVersion==='INDIA-108'){
  const issues=require('./indiaCurrentReview104.cjs').currentIndiaReviewIssues(data);
  if(issues.length)return {valid:false,errors:issues};
 }
 // Historical records without supplementary fields retain the existing gates.
 if(m&&['switch107InrTime','switch107Confirmed','switchingManagement107'].some(key=>Object.hasOwn(m,key))){
  try {
   const {buildIndiaSwitchManagement107}=await import('../../frontend/src/components/indiaSwitchManagement107.mjs');
   const expected=buildIndiaSwitchManagement107({region:data.regulatoryRegion,patient:data,clinicalInfo:data.clinicalInfo,laboratoryVitals:data.laboratoryVitals,medicationDetails:m,switchingReview:m.switchingReview});
   if(expected===null||!Object.hasOwn(m,'switch107InrTime')||typeof m.switch107InrTime!=='string'||typeof m.switch107Confirmed!=='boolean'||!equal(expected,m.switchingManagement107))return fail('Saved supplementary Indian transition review differs from server recomputation. Repeat Medication Details.');
  }catch{return fail('Supplementary Indian transition review could not be reproduced. Repeat Medication Details.');}
 }
 const indication=data?.clinicalInfo?.indication;
 if(indication!=null&&!require('./indiaScope.cjs').indiaIndicationAllowed(indication))return fail('Indian clinical recomputation requires NVAF, DVT, PE or EXTENDED_VTE. LVT is outside the active supported scope.');
 if(indication==='LVT'&&saved?.candidate!=null)return fail('LVT requires specialist review; no numerical candidate can be completed.');
 const {indiaProductSelectionIssue,indiaDocumentaryProduct}=require('./indiaProductSelection.cjs');
 const productIssue=indiaProductSelectionIssue(m);
 const documentaryProduct=indiaDocumentaryProduct(m?.indiaPackMode,m?.noacUnderAssessment);
 if(productIssue)return fail(productIssue);
 // U97: validate the raw saved screen even when no dose candidate was emitted.
 // Product/ingredient evidence holds are clinical findings, not exemptions from integrity checks.
 const expectedProfile=m?.noacUnderAssessment==='Apixaban'?'PFIZER_INDIA_PI':m?.noacUnderAssessment==='Rivaroxaban'?'RIVAXA':null;
 const confirmed=expectedProfile&&m?.confirmedIndiaProfile===expectedProfile;
 // A saved transition must not contradict an explicit no-switch assessment, even with a dose candidate.
 const transition=m?.switchingReview;
 if(transition&&(transition.actionable===true||transition.automatedPrescribing===true||transition.requiresClinicianApproval===false||
    (m?.isSwitching==='No'&&transition.assessmentCompleteness==='COMPLETE_SUBMITTED_PLAN_REVIEW')))
  return fail('Saved switching intent or authorization conflicts with the assessment. Repeat review.');
 if(saved?.candidate==null){
  if(saved&&(saved.actionable===true||saved.automatedPrescribing===true||saved.requiresClinicianApproval===false||saved.doseGenerated===true||saved.dose!=null||saved.frequency!=null||saved.reference!=null||saved.referenceOnly===true||['DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL','CANDIDATE_REQUIRES_CLINICIAN_REVIEW'].includes(saved.status)))return fail('Held Indian dose review contains a conflicting numerical, reference or authorization claim. Repeat assessment.');
  const transition=m?.switchingReview;
  if(transition&&(transition.actionable===true||transition.automatedPrescribing===true||transition.requiresClinicianApproval===false||transition.assessmentCompleteness==='COMPLETE_SUBMITTED_PLAN_REVIEW'))return fail('A held Indian assessment cannot contain a completed or actionable switching plan. Repeat assessment.');
  if(m?.interactionReview==null){
   if(saved?.assessmentProjectionVersion!=null)return fail('Versioned Indian dose review requires a reproducible interaction assessment. Repeat reconciliation.');
   if(m?.isSwitching==='Yes'&&transition!=null)return fail('Saved Indian switching review requires a reproducible interaction assessment. Repeat reconciliation.');
   return pass(); // legitimate historical manual documentation without a stored screen or transition result
  }
  try{
   const [{analyzeNoacInteractions},{calculateCockcroftGault}]=await Promise.all([import('../../frontend/src/components/medicationInteractionChecker.js'),import('../../frontend/src/components/cockcroftGault.mjs')]);
   const c=data.clinicalInfo,stored=m.interactionReview,l=data.laboratoryVitals;
   const indiaProduct=confirmed?{profile:expectedProfile,currentLabelAndAuthorizationConfirmed:true}:documentaryProduct;
   const ddi=analyzeNoacInteractions({anticoagulant:m.noacUnderAssessment,medications:m.medications,medicationReconciliationStatus:m.medicationReconciliationStatus,crcl:l?.crcl,indication:c?.indication||c?.primaryIndication||c?.condition,treatmentPhase:c?.treatmentPhase,priorVteTreatmentCompleted:c?.priorVteTreatmentCompleted,completedTreatmentMonths:c?.completedTreatmentMonths,regulatoryRegion:data.regulatoryRegion,indiaProduct,anticoagulantDose:m.noacUnderAssessment===m.currentAnticoagulant?m.currentDose:'',anticoagulantFrequency:m.noacUnderAssessment===m.currentAnticoagulant?m.currentFrequency:''});
   const fields=['checkedAnticoagulant','regulatoryRegion','indication','indicationScope','alertCount','coverageIssues','coverageIncomplete','screeningStatus','screeningCompleted','ruleVersion','crcl','reviewStatus','disclaimer','evidencePolicy'];
   if((stored.managementReview!==undefined&&!equal(ddi.managementReview,stored.managementReview))||!fields.every(k=>equal(ddi[k],stored[k]))||!await alertsAgree(data,ddi,stored,confirmed?indiaProduct:null))return fail('Saved Indian interaction evidence or review hold differs from server recomputation. Repeat reconciliation.');
   // A completed screen requires reproducible renal input. Held documentary records with
   // absent raw measurements remain held, not clinical clearance.
   const renal=calculateCockcroftGault({ageYears:data.age,weightKg:data.weight,sex:data.sex,creatinineMgDl:l?.serumCreatinine});
   const {renalMeasurementAgrees}=await import('../../frontend/src/components/renalMeasurement.mjs');
   if(!renalMeasurementAgrees(data,l))return fail('Saved creatinine measurement or unit does not match Cockcroft–Gault input. Repeat Laboratory & Vitals.');
   if(ddi.screeningCompleted===true||(renal!==null&&ddi.crcl!==null)){
    if(renal===null||ddi.crcl===null||ddi.crcl!==renal)return fail('Stored Cockcroft–Gault clearance does not match server recomputation. Repeat Laboratory & Vitals.');
   }
   // A held transition is still a clinical assessment: verify its INR/timing evidence,
   // even when no numerical target candidate exists. Legacy manual notes with no result remain held.
   let standalone, reproduced;
   if(m.isSwitching==='Yes'&&transition!=null||saved?.assessmentProjectionVersion!=null){
    const {evaluateNoacDoseCandidate}=await import('../../frontend/src/components/noacDoseCandidateEngine.js');
    standalone=evaluateNoacDoseCandidate(evaluationInputs(data,confirmed?indiaProduct:null));
   }
   if(m.isSwitching==='Yes'&&transition!=null){
    reproduced=await recomputeIndiaSwitchingReview(data,standalone,{...ddi,alerts:stored.alerts});
    if(reproduced.candidate!=null||reproduced.review?.assessmentCompleteness==='COMPLETE_SUBMITTED_PLAN_REVIEW'||
       !equal(reproduced.profile,m.switchingSourceProfile)||!equal(reproduced.review,transition))return fail('Saved held Indian switching chronology, evidence or submitted plan differs from server recomputation. Repeat assessment or document manual review.');
   }
   if(saved?.assessmentProjectionVersion!=null){
    if(m.isSwitching==='Yes'&&!reproduced)return fail('Versioned Indian switching dose review requires a reproducible transition assessment.');
    if(!await doseProjectionAgrees(data,standalone,reproduced?.review??null))return fail('Saved Indian held dose disposition, flags, source or explanation differs from server recomputation. Repeat assessment.');
   }
   return pass();
  }catch{return fail('Product interaction review could not be reproduced.');}
 }
 if(!['Yes','No'].includes(m.isSwitching))return fail('Explicit switching status required before completing a numerical candidate.');
 try{
  const profile=m.noacUnderAssessment==='Apixaban'?'PFIZER_INDIA_PI':m.noacUnderAssessment==='Rivaroxaban'?'RIVAXA':null;
  if(!profile||m.confirmedIndiaProfile!==profile)return fail('Indian numerical candidate product is outside the recomputation scope. Repeat assessment.');
  const [{evaluateNoacDoseCandidate},{getDisplayableDoseCandidate},{analyzeNoacInteractions},{calculateCockcroftGault}]=await Promise.all([
   import('../../frontend/src/components/noacDoseCandidateEngine.js'),import('../../frontend/src/components/doseCandidateDisplayGuard.js'),
   import('../../frontend/src/components/medicationInteractionChecker.js'),import('../../frontend/src/components/cockcroftGault.mjs')]);
  const patient=Object.fromEntries(['age','sex','height','weight','liverStatus','creatinine','creatinineRaw','creatinineUnit','crcl'].filter(key=>Object.hasOwn(data,key)).map(key=>[key,data[key]]));
  const labs=data.laboratoryVitals, clinicalInfo=data.clinicalInfo;
  const renal=calculateCockcroftGault({ageYears:patient.age,weightKg:patient.weight,sex:patient.sex,creatinineMgDl:labs?.serumCreatinine});
  // The UI persists the unrounded Cockcroft–Gault value; do not accept a forged or rounded boundary value.
  const entered=labs?.crcl;
  if(renal===null||!['number','string'].includes(typeof entered)||String(entered).trim()===''||!Number.isFinite(Number(entered))||Number(entered)!==renal)return fail('Stored Cockcroft–Gault clearance does not match server recomputation. Repeat Laboratory & Vitals.');
  const indiaProduct={profile,currentLabelAndAuthorizationConfirmed:true};
  const additionalSafety={indiaProduct};
  for(const key of SAFETY_KEYS)if(Object.hasOwn(m,key))additionalSafety[key]=m[key];
  // Do not infer a renal attestation that was not persisted and bound to current inputs.
  const result=evaluateNoacDoseCandidate({drug:m.noacUnderAssessment,currentAnticoagulant:m.currentAnticoagulant,patient,clinicalInfo,medicationHistory:{adherence:m.adherence,missedDoses:m.missedDoses},laboratoryVitals:labs,medications:m.medications,region:data.regulatoryRegion,apixabanProfile:m.apixabanProfile,medicationReconciliationStatus:m.medicationReconciliationStatus,additionalSafety});
  const candidate=getDisplayableDoseCandidate(result);
  if(!candidate)return fail('Server clinical engine did not reproduce an eligible numerical candidate. Repeat assessment or document manual review.');
  if(!isDeepStrictEqual(JSONValue(candidate),JSONValue(saved.candidate))||saved.status!==result.status||!isDeepStrictEqual(JSONValue(result.flags),JSONValue(saved.flags)))return fail('Saved dose, frequency, instructions, provenance or safety findings differ from server recomputation. Repeat assessment.');
  const ddi=analyzeNoacInteractions({anticoagulant:m.noacUnderAssessment,medications:m.medications,medicationReconciliationStatus:m.medicationReconciliationStatus,crcl:labs.crcl,indication:clinicalInfo?.indication||clinicalInfo?.primaryIndication||clinicalInfo?.condition,treatmentPhase:clinicalInfo?.treatmentPhase,priorVteTreatmentCompleted:clinicalInfo?.priorVteTreatmentCompleted,completedTreatmentMonths:clinicalInfo?.completedTreatmentMonths,regulatoryRegion:data.regulatoryRegion,indiaProduct,anticoagulantDose:m.noacUnderAssessment===m.currentAnticoagulant?m.currentDose:'',anticoagulantFrequency:m.noacUnderAssessment===m.currentAnticoagulant?m.currentFrequency:''});
  const stored=m.interactionReview;
  if((stored?.managementReview!==undefined&&!equal(ddi.managementReview,stored.managementReview))||ddi.screeningStatus!=='COMPLETED'||ddi.screeningCompleted!==true||stored?.screeningStatus!=='COMPLETED'||stored?.screeningCompleted!==true||!['checkedAnticoagulant','regulatoryRegion','indication','indicationScope','alertCount','coverageIssues','coverageIncomplete','ruleVersion','crcl','reviewStatus','disclaimer','evidencePolicy'].every(k=>equal(ddi[k],stored[k]))||!await alertsAgree(data,ddi,stored,indiaProduct,result))return fail('Saved interaction findings differ from server recomputation or screening remains incomplete. Repeat medication assessment.');
  let reproducedTransition=null;
  if(m.isSwitching==='Yes'){
   const transition=await recomputeIndiaSwitchingReview(data,result,ddi);
   reproducedTransition=transition.review;
   if(transition.review.assessmentCompleteness!=='COMPLETE_SUBMITTED_PLAN_REVIEW'||!transition.candidate||
      !isDeepStrictEqual(JSONValue(transition.profile),JSONValue(m.switchingSourceProfile))||
      !isDeepStrictEqual(JSONValue(transition.review),JSONValue(m.switchingReview)))return fail('Saved Indian switching chronology, evidence or submitted plan differs from server recomputation. Repeat assessment or document manual review.');
  }
  if(!await doseProjectionAgrees(data,result,reproducedTransition))return fail('Saved Indian dose disposition or evidence differs from server recomputation. Repeat assessment.');
  return pass();
 }catch{return fail('Server clinical recomputation is unavailable or the stored inputs are invalid. No numerical candidate can be completed.');}
}
module.exports={validateIndiaCandidateRecomputation};
