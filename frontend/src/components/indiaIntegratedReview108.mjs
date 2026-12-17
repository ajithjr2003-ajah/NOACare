// Presentation-only cross-engine status. No therapeutic rules or authorization.
import { reviewInputBindingIssue } from './reviewInputBinding.mjs';
import { indiaRiskReview } from './indiaRiskReview.mjs';
import { indiaProductSelectionIssue } from './indiaProductSelection.mjs';
import { indiaDoseOutcome } from './indiaDoseOutcome.mjs';
import { replayIndiaSavedReview113 } from './indiaSavedReviewReplay113.mjs';
import { isIndiaRegion } from './indiaIndicationScope.mjs';
export function indiaIntegratedReview108({region,patient={},clinicalInfo={},laboratoryVitals={},medicationDetails:m={}}={}){
 if(!isIndiaRegion(region))return null;
 const context={patient,clinicalInfo,laboratoryVitals,medicationDetails:m};
 const dose=m.doseCandidateReview,ddi=m.interactionReview,s=m.switchingManagement107;
 const version=m.indiaIntegrationVersion==='INDIA-108'&&dose?.assessmentProjectionVersion==='INDIA-108';
 const replay=version?replayIndiaSavedReview113({region,...context}):{dose:false,ddi:false,switching:false};
 const doseBound=version&&replay.dose&&!reviewInputBindingIssue(dose?.reviewInputBinding,context);
 const ddiBound=version&&replay.ddi&&!reviewInputBindingIssue(ddi?.reviewInputBinding,context)&&ddi?.managementReview?.version==='INDIA-DDI-106'&&Array.isArray(ddi.managementReview.rows)&&ddi.managementReview.clinicalClearance===false&&ddi.managementReview.actionable===false&&ddi.managementReview.requiresClinicianApproval===true;
 const switchBound=doseBound&&ddiBound&&replay.switching&&m.isSwitching==='Yes'&&!!m.switchingReview&&s?.version==='INDIA-107'&&s.actionable===false&&s.automatedPrescribing===false&&s.requiresClinicianApproval===true&&s.clinicalRelease==='NOT_AUTHORIZED'&&typeof m.switch107InrTime==='string'&&typeof m.switch107Confirmed==='boolean';
 const noSwitch=m.isSwitching==='No'&&replay.switching&&!['switch107InrTime','switch107Confirmed','switchingManagement107'].some(key=>Object.hasOwn(m,key));
 const ind=clinicalInfo.indication;
 const doseOutcome=indiaDoseOutcome({region,indication:ind,drug:m.noacUnderAssessment,profile:m.confirmedIndiaProfile,doseReview:dose,ddi,switching:m.switchingReview,isSwitching:m.isSwitching,target:m.newAnticoagulant,contextIssue:!doseBound?'Repeat current dose review.':indiaProductSelectionIssue(m),ddiContextIssue:!ddiBound?'Repeat current DDI review.':null,switchContextIssue:!noSwitch&&!switchBound?'Repeat current switching review.':null});
 const risk=indiaRiskReview(patient,clinicalInfo,laboratoryVitals,m);
 const riskStatus=keys=>{const relevant=risk.filter(r=>keys.includes(r.key));return relevant.length?relevant.every(r=>r.result.complete===true)?'CALCULATED_REVIEW_ONLY':'INCOMPLETE_OR_NOT_APPLICABLE_TO_PHASE':'NOT_APPLICABLE_TO_INDICATION';};
 const rows=[
 {key:'dose',label:'Dose and frequency',status:!doseBound||!ddiBound||(!noSwitch&&!switchBound)?'REPEAT_CURRENT_REVIEW':doseOutcome?.candidate?'PROVISIONAL_CANDIDATE_REVIEW':ind==='LVT'?'SPECIALIST_REVIEW':'HELD_OR_REFERENCE_ONLY'},
 {key:'ddi',label:'Drug–drug interactions',status:!ddiBound?'REPEAT_CURRENT_REVIEW':doseOutcome?.ddiStatus==='SCREENED_NO_UNRESOLVED_ALERTS'?'CONFIGURED_SCREEN_REVIEW_ONLY':doseOutcome?.ddiStatus==='INCOMPLETE'?'SCREEN_INCOMPLETE':'CLINICAL_REVIEW_REQUIRED'},
 {key:'switch',label:'Anticoagulant switching',status:noSwitch?'NOT_REQUESTED':!switchBound?'REPEAT_CURRENT_REVIEW':ind==='LVT'?'SPECIALIST_REVIEW':doseOutcome?.switchStatus==='SUBMITTED_PLAN_REVIEWED'?'SUBMITTED_PLAN_REVIEW_ONLY':'HELD_OR_PARTIAL_REVIEW'},
 {key:'bleeding',label:'Bleeding risk',status:riskStatus(['hasbled','vteBleed'])},
 {key:'stroke',label:'AF stroke risk',status:riskStatus(['cha2ds2vasc','cha2ds2va'])}];
 return {version:'INDIA-108',rows,replayChecks:{dose:doseBound,ddi:ddiBound,switching:noSwitch||switchBound},currentWorkflowRecorded:doseBound&&ddiBound&&(noSwitch||switchBound),actionable:false,clinicalRelease:'NOT_AUTHORIZED',requiresClinicianApproval:true};
}
