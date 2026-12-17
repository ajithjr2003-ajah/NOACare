// Local replay of saved Indian dose and interaction projections. This is not
// clinician approval, a security signature, or a substitute for server validation.
import {evaluateNoacDoseCandidate} from './noacDoseCandidateEngine.js';
import {analyzeNoacInteractions,mergeNoacAlerts} from './medicationInteractionChecker.js';
import {gateSwitchingDoseCandidate} from './integratedSwitchingReview.js';
import {indiaDocumentaryProduct,indiaProductSelectionIssue} from './indiaProductSelection.mjs';
import {buildIndiaSwitchManagement107} from './indiaSwitchManagement107.mjs';
import {recomputeIndiaSwitchingReview} from './indiaSwitchRecompute117.mjs';
import {pendingMedicationEntryIssue} from './pendingMedicationEntry.mjs';
const safetyKeys=['severeHypersensitivity','hepaticCoagulopathy','triplePositiveAPS','breastfeeding','apixabanSevereRenalConfirmed','rivaroxabanRenalContinuationConfirmed','rivaroxabanRenalStandardConfirmed','rivaroxabanRegionalSevereContinuationConfirmed','rivaroxabanRegionalSevereInitialOrStandardExtended','rivaroxabanNvafSevereRenalConfirmed','rivaroxabanRegionalOrthoSevereRenalConfirmed','rivaroxabanExtendedHighRiskSelected','rivaroxabanExtendedModerateRiskBalanced'];
const ordered=v=>Array.isArray(v)?v.map(ordered):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>[k,ordered(v[k])])):v;
const same=(a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
export function replayIndiaSavedReview113({region,patient={},clinicalInfo={},laboratoryVitals={},medicationDetails:m={},now=new Date()}={}){
 const failure={dose:false,ddi:false,switching:false};
 try{
  if(indiaProductSelectionIssue(m)||pendingMedicationEntryIssue(m.medicationEntry,m.selectedRxNormId,m.selectedDrugDetails))return failure;
  const drug=m.noacUnderAssessment,configured=m.confirmedIndiaProfile?{profile:m.confirmedIndiaProfile,currentLabelAndAuthorizationConfirmed:true}:null;
  const product=configured??indiaDocumentaryProduct(m.indiaPackMode,drug);
  const additionalSafety={indiaProduct:configured,...Object.fromEntries(safetyKeys.filter(k=>Object.hasOwn(m,k)).map(k=>[k,m[k]]))};
  const p=Object.fromEntries(['age','sex','height','weight','liverStatus','creatinine','creatinineRaw','creatinineUnit','crcl'].filter(k=>Object.hasOwn(patient,k)).map(k=>[k,patient[k]]));
  const {ruleReview,...standalone}=evaluateNoacDoseCandidate({drug,currentAnticoagulant:m.currentAnticoagulant,patient:p,clinicalInfo,laboratoryVitals,medications:m.medications,region,apixabanProfile:m.apixabanProfile,medicationHistory:{adherence:m.adherence,missedDoses:m.missedDoses},medicationReconciliationStatus:m.medicationReconciliationStatus,additionalSafety});
  const {reviewInputBinding,assessmentProjectionVersion,...saved}=m.doseCandidateReview??{};
  const raw=analyzeNoacInteractions({anticoagulant:drug,medications:m.medications,medicationReconciliationStatus:m.medicationReconciliationStatus,crcl:laboratoryVitals.crcl,indication:clinicalInfo.indication||clinicalInfo.primaryIndication||clinicalInfo.condition,regulatoryRegion:region,indiaProduct:product,anticoagulantDose:drug===m.currentAnticoagulant?m.currentDose:'',anticoagulantFrequency:drug===m.currentAnticoagulant?m.currentFrequency:''});
  const stored=m.interactionReview;
  let alerts=same(raw.alerts,stored?.alerts);
  if(!alerts&&drug==='Rivaroxaban'&&Array.isArray(m.medications)){
   const flags=(ruleReview?.flags||[]).filter(f=>['STRONG_PGP_CYP3A_INHIBITOR','STRONG_INDUCER'].includes(f.code)).flatMap(flag=>{
    const message=String(flag.message||'').toLowerCase();const matched=m.medications.filter(medicine=>medicine?.name&&message.includes(String(medicine.name).trim().toLowerCase()));
    return (matched.length?matched:[null]).map(medicine=>({...flag,medicine:medicine?.name||'',title:String(flag.code).replace(/_/g,' ').toLowerCase().replace(/\b\w/g,char=>char.toUpperCase()),explanation:flag.message||'',action:'Verify the exact regional product information and obtain prescriber/pharmacist review. No automatic dose change is generated.'}));
   });
   alerts=same(mergeNoacAlerts(raw.alerts,flags,m.medications),stored?.alerts);
  }
  const fields=['checkedAnticoagulant','regulatoryRegion','indication','indicationScope','alertCount','coverageIssues','coverageIncomplete','screeningStatus','screeningCompleted','ruleVersion','crcl','reviewStatus','disclaimer','evidencePolicy','managementReview'];
  const ddi=alerts&&fields.every(k=>same(raw[k],stored?.[k]));
  const sw=m.switchingReview;
  let switching=m.isSwitching==='No'&&sw==null&&m.switchingSourceProfile==null;
  let expectedSwitch=null;
  if(m.isSwitching==='Yes'&&ddi&&sw){
   const replay=recomputeIndiaSwitchingReview({...patient,regulatoryRegion:region,clinicalInfo,laboratoryVitals,medicationDetails:m},standalone,{...raw,alerts:stored.alerts},now);
   expectedSwitch=replay.review;
   switching=same(replay.profile,m.switchingSourceProfile)&&same(expectedSwitch,sw)&&same(buildIndiaSwitchManagement107({region,patient,clinicalInfo,laboratoryVitals,medicationDetails:m,switchingReview:expectedSwitch}),m.switchingManagement107);
  }
  const expected=gateSwitchingDoseCandidate(standalone,expectedSwitch,m.isSwitching);
  return {dose:assessmentProjectionVersion==='INDIA-108'&&same(expected,saved)&&switching,ddi,switching};
 }catch{return failure;}
}
