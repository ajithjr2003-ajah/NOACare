// Shared pure replay for current India transition reviews. No regimen creation.
import matrix from '../clinicalRules/switching-label-evidence-matrix.json' with {type:'json'};
import {resolveSwitchingSourceProfile} from './switchingSourceProfileGate.js';
import {evaluateAnticoagulantSwitch} from './anticoagulantSwitchRules.js';
import {integrateSwitchingReview,gateSwitchingDoseCandidate} from './integratedSwitchingReview.js';
import {buildSubmittedSwitchPlan} from './switchPlanPresentation.mjs';
import {pendingMedicationEntryIssue} from './pendingMedicationEntry.mjs';
export function indiaWallClock(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const v=Object.fromEntries(parts.map(x=>[x.type,x.value]));
 return `${v.year}-${v.month}-${v.day}T${v.hour}:${v.minute}:${v.second}`;
}
export function recomputeIndiaSwitchingReview(data,dose,ddi,serverNow=new Date()){
 const m=data.medicationDetails,c=data.clinicalInfo,l=data.laboratoryVitals;
 const indication=c.indication||c.primaryIndication||c.condition;
 const productName=typeof m.switchProductName==='string'?m.switchProductName:'', productPresentation=typeof m.switchProductPresentation==='string'?m.switchProductPresentation:'';
 const profile=resolveSwitchingSourceProfile({region:data.regulatoryRegion,currentAnticoagulant:m.currentAnticoagulant,newAnticoagulant:m.newAnticoagulant,indication,
  productName,productPresentation,productIdentityVerified:m.switchProductIdentityVerified===true&&Boolean(productName.trim())&&Boolean(productPresentation.trim()),sourceRevisionVerified:m.switchSourceRevisionVerified===true,indicationMappingVerified:m.switchIndicationMappingVerified===true},matrix);
 const inputs=m.submittedPlanInputs||{};
 const now=indiaWallClock(serverNow);
 const raw=evaluateAnticoagulantSwitch({currentAnticoagulant:m.currentAnticoagulant,newAnticoagulant:m.newAnticoagulant,region:data.regulatoryRegion,sourceProfile:profile,indication,
  ufhInfusionStopConfirmed:m.ufhInfusionStopConfirmed,confirmedLastSourceDose:m.confirmedLastSourceDose,confirmedSourceSchedule:m.confirmedSourceSchedule,nextDoseDate:m.scheduledSourceDate,nextDoseTime:m.scheduledSourceTime,
  warfarinPlan:{...m.warfarinPlanInputs,currentEdoxabanDose:m.currentFrequency==='Once daily'?m.currentDose:null,confirmed:m.warfarinPlanConfirmed===true},
  indiaPlanContext:{oralGuidanceConfirmed:m.confirmedSourceSchedule,currentDose:m.currentDose,currentFrequency:m.currentFrequency,initialParenteralDays:c.initialParenteralDays,treatmentPhase:c.treatmentPhase,activeCancer:c.activeCancer,activeMajorBleeding:c.activeMajorBleeding,oxygenSaturation:c.oxygenSaturation,sbp:data.sbp,heartRate:data.heartRate,currentSbp:l.systolic,currentHeartRate:l.heartRate,activeBleeding:l.activeBleeding,renalFunctionStability:l.renalFunctionStability,renalReplacementStatus:l.renalReplacementStatus},
  age:data.age,inr:m.inr,inrDate:m.inrDate,inrTime:inputs.inrTime,followUpDate:inputs.followUpDate,followUpTime:inputs.followUpTime,lastDoseDate:m.lastDoseDate,lastDoseTime:m.lastDoseTime,switchDate:m.switchDate,switchTime:m.switchTime,crcl:l.crcl,today:now.slice(0,10),now:serverNow});
 const submittedPlan=buildSubmittedSwitchPlan({isSwitching:m.isSwitching,region:data.regulatoryRegion,currentAnticoagulant:m.currentAnticoagulant,target:m.newAnticoagulant,indication,inputs,confirmed:m.submittedPlanConfirmed===true,currentDose:m.currentDose,currentFrequency:m.currentFrequency,productName,productPresentation});
 const review=integrateSwitchingReview({switching:raw,dose,ddi,target:m.newAnticoagulant,assessedDrug:m.noacUnderAssessment,region:data.regulatoryRegion,sourceProfile:profile,currentAnticoagulant:m.currentAnticoagulant,indication,submittedPlan,pendingMedicationIssue:pendingMedicationEntryIssue(m.medicationEntry,m.selectedRxNormId,m.selectedDrugDetails)});
 return {profile,review,candidate:gateSwitchingDoseCandidate(dose,review,m.isSwitching)?.candidate??null};
}
