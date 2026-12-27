// Navigation only. The original step owns its fields, validation and saving.
const route=(step,id,label,fallback)=>Object.freeze({step,id,label,fallback});
const routes=Object.freeze({
 age:route(1,'patient-age','Age'),
 body:route(1,'nc-dose-demographics','Sex and body weight'),
 bp:route(1,'patient-sbp','Systolic blood pressure'),
 heartRate:route(1,'patient-heartRate','Heart rate'),
 indication:route(2,'nc-dose-indication','Primary indication'),
 treatment:route(2,'nc-dose-treatment','Treatment history'),
 clinicalBleeding:route(2,'ci-activeMajorBleeding','Active major bleeding','nc-dose-safety'),
 lesion:route(2,'ci-majorBleedingLesion','Major bleeding lesion','nc-dose-safety'),
 priorBleeding:route(2,'ci-bleedingHistory','Bleeding history','nc-dose-safety'),
 anemia:route(2,'ci-anemia','Anaemia','nc-dose-safety'),
 valveAps:route(2,'nc-dose-safety','Valve, APS and pregnancy checks'),
 nvaf:route(2,'nc-dose-nvaf','NVAF stroke risk'),
 procedure:route(2,'ci-cardioversionRequested','Cardioversion','nc-dose-treatment'),
 hasbled:route(2,'nc-dose-hasbled','HAS-BLED factors','nc-dose-nvaf'),
 cancer:route(2,'ci-activeCancer','Active cancer','nc-dose-vte'),
 phase:route(2,'ci-treatmentPhase','VTE treatment phase','nc-dose-treatment'),
 recurrence:route(2,'ci-priorVteTreatmentCompleted','Prior treatment and recurrence','nc-dose-treatment'),
 recurrenceRisk:route(2,'ci-extendedVteRecurrenceRisk','Rivaroxaban recurrence risk','nc-dose-treatment'),
 apixabanDay:route(2,'ci-apixabanTreatmentDay','Apixaban treatment day','nc-dose-treatment'),
 rivaroxabanDay:route(2,'ci-rivaroxabanTreatmentDay','Rivaroxaban treatment day','nc-dose-treatment'),
 leadIn:route(2,'ci-initialParenteralDays','Parenteral anticoagulation course','nc-dose-treatment'),
 pe:route(2,'ci-hestiaInstability','PE stability and reperfusion','nc-dose-pe'),
 oxygen:route(2,'ci-oxygenSaturation','PE oxygen saturation','nc-dose-pe'),
 creatinine:route(3,'lv-serumCreatinine','Serum creatinine and CrCl','nc-dose-renal'),
 renal:route(3,'nc-dose-renal','Renal stability and replacement therapy'),
 liver:route(3,'nc-dose-liver','Liver results and disease status'),
 childPugh:route(3,'nc-dose-child-pugh','Child–Pugh components and hepatic assessment','nc-dose-liver'),
 laboratoryBleeding:route(3,'lv-activeBleeding','Current bleeding status'),
 current:route(4,'md-current-drug','Current anticoagulant'),
 currentDose:route(4,'md-current-dose','Current recorded dose','md-current-drug'),
 currentFrequency:route(4,'md-current-frequency','Current recorded frequency','md-current-drug'),
 medication:route(4,'md-medication-reconciliation','Medication reconciliation','nc-dose-medications'),
 switching:route(4,'nc-dose-switching','Switching plan'),
 switchInr:route(4,'md-inr','INR result and collection date','nc-dose-switching'),
 lastDose:route(4,'md-last-dose-date','Last recorded anticoagulant administration','md-current-drug'),
 switchProduct:route(4,'md-switch-product-name','Exact transition product','nc-dose-switching'),
 safety:route(4,'nc-dose-med-safety','Additional safety confirmations','nc-dose-product'),
 coagulopathy:route(4,'md-hepatic-coagulopathy','Hepatic coagulopathy','nc-dose-med-safety'),
 product:route(4,'nc-dose-product','NOAC selection and evidence review'),
});
export const doseCorrectionRoute=key=>typeof key==='string'&&Object.hasOwn(routes,key)?routes[key]:null;
export function doseCorrectionDecision(key,{step,saving,autoBusy,conflict,dirtySteps,activeAssessment}={}){
 const target=doseCorrectionRoute(key);
 if(!target||activeAssessment!==true||![4,5].includes(step)||target.step>step)return {allowed:false,reason:'UNAVAILABLE'};
 if(saving||autoBusy)return {allowed:false,reason:'WAIT_FOR_SAVE'};
 if(conflict)return {allowed:false,reason:'RELOAD_CONFLICT'};
 if(target.step!==step&&Array.isArray(dirtySteps)&&dirtySteps.includes(step))return {allowed:false,reason:'SAVE_CURRENT_STEP'};
 return {allowed:true,target};
}
// Accept only known IDs. A conditional field may not yet be visible; focus its parent section.
export function focusDoseCorrection(key,step,root){
 const target=doseCorrectionRoute(key);
 if(!target||target.step!==step||!root)return false;
 const element=root.getElementById(target.id)|| (target.fallback&&root.getElementById(target.fallback));
 if(!element)return false;
 element.focus({preventScroll:true});
 element.scrollIntoView({block:'start',behavior:'auto'});
 return true;
}

// Clinical flag codes are used only to choose an existing form location.
// Unknown or documentary flags go to the evidence review, never auto-resolve.
export function doseFlagCorrectionTarget(code){
 const value=typeof code==='string'?code.toUpperCase():'';
 // Prefer specific form fields over generic rule/evidence keywords.
 if(/APIXABAN.*TREATMENT_DAY/.test(value))return 'apixabanDay';
 if(/RIVAROXABAN.*TREATMENT_DAY/.test(value))return 'rivaroxabanDay';
 if(/MEDICATION_RECONCILIATION|UNFINISHED_MEDICINE|PENDING_MEDICATION|MEDICATION_IDENTITY|MEDICATION_ROUTE/.test(value))return 'medication';
 if(/SWITCH_INR/.test(value))return 'switchInr';
 if(/LAST_DOSE/.test(value))return 'lastDose';
 if(/SWITCH.*PRODUCT/.test(value))return 'switchProduct';
 if(/SWITCH.*(?:SOURCE|TARGET)|SOURCE_SCHEDULE|FOLLOW_UP/.test(value))return 'switching';
 if(/STROKE_RISK|NVAF_RISK|CHA2DS2/.test(value))return 'nvaf';
 if(/ACTIVE_CANCER|CANCER_ASSOCIATED/.test(value))return 'cancer';
 if(/LABORATORY.*BLEEDING|LAB_ACTIVE_BLEED/.test(value))return 'laboratoryBleeding';
 if(/PI_NOT_VERIFIED|LABEL|SOURCE|EVIDENCE|AUTHORI[ZS]|PROFILE/.test(value))return 'product';
 if(/DDI|INTERACTION|PGP|CYP|NSAID|ANTIPLATELET/.test(value))return 'medication';
 if(/SWITCH|TRANSITION|OVERLAP/.test(value))return 'switching';
 if(/CURRENT_DOSE/.test(value))return 'currentDose';
 if(/CURRENT_FREQUENCY/.test(value))return 'currentFrequency';
 if(/CURRENT_AGENT|CURRENT_ANTICOAGULANT/.test(value))return 'current';
 if(/CARDIOVERSION/.test(value))return 'procedure';
 if(/PARENTERAL|LEAD_IN/.test(value))return 'leadIn';
 if(/RECURRENCE_RISK/.test(value))return 'recurrenceRisk';
 if(/RECURRENCE|EXTENDED|PRIOR_VTE/.test(value))return 'recurrence';
 if(/TREATMENT_DAY|TREATMENT_PHASE/.test(value))return 'phase';
 if(/BLEEDING_LESION|MAJOR_BLEEDING_LESION/.test(value))return 'lesion';
 if(/ACTIVE_BLEED|MAJOR_BLEED/.test(value))return 'clinicalBleeding';
 if(/ANAEMIA|ANEMIA/.test(value))return 'anemia';
 if(/BLEEDING_HISTORY|PRIOR_BLEED/.test(value))return 'priorBleeding';
 if(/HAS_BLED|HASBLED/.test(value))return 'hasbled';
 if(/CHILD_PUGH|HEPATIC_HISTORY_CONFLICT/.test(value))return 'childPugh';
 if(/COAGULOPATHY/.test(value))return 'coagulopathy';
 if(/HYPERSENSITIVITY|BREASTFEED|TRIPLE_POSITIVE/.test(value))return 'safety';
 if(/VALVE|MITRAL|PREGNAN|APS/.test(value))return 'valveAps';
 if(/DIALYSIS|RENAL_REPLACEMENT|RENAL_STABILITY|RENAL_CONTEXT|ADVANCED_RENAL_SPECIALIST_REVIEW|AKI|UNSTABLE_RENAL/.test(value))return 'renal';
 if(/CRCL|CREATININE|RENAL/.test(value))return 'creatinine';
 if(/HEPATIC|LIVER|BILIRUBIN|TRANSAMINASE/.test(value))return 'liver';
 if(/WEIGHT|SEX/.test(value))return 'body';
 if(/AGE|PEDIATRIC|PAEDIATRIC/.test(value))return 'age';
 if(/HYPERTENSION|BLOOD_PRESSURE/.test(value))return 'bp';
 if(/HEMODYNAMIC|HAEMODYNAMIC|THROMBOLYSIS|PE_INSTABILITY/.test(value))return 'pe';
 if(/INDICATION/.test(value))return 'indication';
 return 'product';
}

// This maps a documentary hold to existing form sections; it must never
// mutate clinical facts or turn a reference into a patient prescription.
export function referenceCorrectionTargets(result) {
 if(!result||result.reference)return [];
 if(Array.isArray(result.correctionTargets))return [...new Set(result.correctionTargets.filter(key=>doseCorrectionRoute(key)))];
 if(result.status==='EVIDENCE_HELD'&&result.evidence?.status==='REVIEW_REQUIRED'&&doseCorrectionRoute(result.evidence.correctionTarget))return [result.evidence.correctionTarget];
 switch(result.status){
  case 'RENAL_VERIFICATION_REQUIRED':return ['creatinine'];
  case 'RENAL_CONTEXT_REQUIRED':return ['renal'];
  case 'RENAL_REVIEW_REQUIRED':return ['creatinine','product'];
  case 'TRANSITION_HELD':return ['current','treatment','switching'];
  case 'PROCEDURE_HELD':return ['procedure'];
  case 'SCOPE_HELD':case 'LVT_SPECIALIST_REVIEW':return ['indication'];
  case 'MAINTENANCE_REVIEW_REQUIRED':return ['current','treatment'];
  case 'IDENTITY_REQUIRED':case 'REFERENCE_CONFIRMATION_REQUIRED':case 'EVIDENCE_HELD':return ['product'];
  default:return [];
 }
}
