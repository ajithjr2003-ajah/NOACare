"use strict";
const {normalizeRegulatoryRegion}=require('./regulatoryRegion');
const {reviewInputBindingIssue}=require('./reviewInputBinding.cjs');
// Completion of a draft uses the current clinical projection. Historical completed
// records remain readable; a historical draft must repeat Medication Details.
// This is not a clinical signature or a prescription authorization.
function currentIndiaReviewIssues(data) {
 if(normalizeRegulatoryRegion(data?.regulatoryRegion)!=='India')return [];
 const m=data.medicationDetails, dose=m?.doseCandidateReview, ddi=m?.interactionReview;
 if(!dose||dose.assessmentProjectionVersion!=='INDIA-108'||m?.indiaIntegrationVersion!=='INDIA-108'||!ddi)return ['Repeat Medication Details with the current Indian clinical engine before completing this draft. Dose and interaction review records are required even when held.'];
 const context={patient:data,clinicalInfo:data.clinicalInfo,laboratoryVitals:data.laboratoryVitals,medicationDetails:m};
 const issues=[];
 if(reviewInputBindingIssue(dose.reviewInputBinding,context))issues.push('Current Indian dose review does not match the saved clinical inputs. Repeat Medication Details.');
 if(reviewInputBindingIssue(ddi.reviewInputBinding,context))issues.push('Current Indian interaction review does not match the saved clinical inputs. Repeat Medication Details.');
 if(ddi.managementReview?.version!=='INDIA-DDI-106'||!Array.isArray(ddi.managementReview.rows)||ddi.managementReview.clinicalClearance!==false||ddi.managementReview.actionable!==false||ddi.managementReview.requiresClinicianApproval!==true)issues.push('Current Indian DDI management review is required even when screening is incomplete. Repeat Medication Details.');
 if(!['Yes','No'].includes(m.isSwitching))issues.push('Confirm whether anticoagulant switching is intended. Repeat Medication Details.');
 if(m.isSwitching==='Yes'){
  if(!m.switchingReview)issues.push('Current Indian switching review must be recorded even when held. Repeat Medication Details.');
  const s=m.switchingManagement107;
  if(s?.version!=='INDIA-107'||s.actionable!==false||s.automatedPrescribing!==false||s.requiresClinicianApproval!==true||s.clinicalRelease!=='NOT_AUTHORIZED'||typeof m.switch107InrTime!=='string'||typeof m.switch107Confirmed!=='boolean')issues.push('Current Indian supplementary switching management must be recorded even when held. Repeat Medication Details.');
 }else if(m.isSwitching==='No'&&['switch107InrTime','switch107Confirmed','switchingManagement107'].some(key=>Object.hasOwn(m,key)))issues.push('Stale supplementary switching fields conflict with no-switch intent. Repeat Medication Details.');
 return issues;
}
module.exports={currentIndiaReviewIssues};
