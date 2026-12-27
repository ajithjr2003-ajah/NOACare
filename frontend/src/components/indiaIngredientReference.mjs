import { classifyRenalContext } from '../clinicalRules/advancedRenalReview.js';
import { hepaticAssessmentIssue } from './childPughCalculator.mjs';
import {doseFlagCorrectionTarget} from './doseCorrectionNavigation.mjs';
import { indiaMaintenanceContext, compareIndiaMaintenanceReference } from './indiaMaintenanceReference.mjs';
import { NAMED105_SOURCES, namedDose105, dabigatranNvafStandardOverlapApplicable, dabigatranVteStandardOverlapApplicable } from './indiaNamedDose105.mjs';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';
// A separate, hypothetical Indian reference-product calculation. Never an actual brand authorization.
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';
import { resolveMajorBleedingLesion } from './noacClinicalRuleAdapter.js';
import { getDisplayableDoseCandidate } from './doseCandidateDisplayGuard.js';
import { findIndiaHospitalMedicine } from '../clinicalRules/indiaHospitalFormulary.js';
import { INDIA_LVT_GUIDANCE } from './indiaIndicationScope.mjs';
import { pendingMedicationEntryIssue } from './pendingMedicationEntry.mjs';
import { ingredientEvidenceScope, edoxabanPreservedNvafReviewApplicable, edoxabanPreservedNvafNewStartApplicable, studiedNvafPairReferenceApplicable, studiedVtePairReferenceApplicable, studiedNvafMaintenancePairReferenceApplicable, studiedEdoxabanReducedPairApplicable, studiedEdoxabanExtendedPairApplicable, studiedDabigatranExtendedPairApplicable, rivaroxabanStandardExtendedPair, rivaroxabanModerateContinuationPair } from './indiaIngredientEvidenceConsensus.mjs';
import { renalMeasurementAgrees } from './renalMeasurement.mjs';
const profiles = Object.freeze({
  apixaban: Object.freeze({profile:'PFIZER_INDIA_PI',name:'Pfizer India Eliquis',revision:'LPDELI042025',url:'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028'}),
  dabigatran: Object.freeze({profile:'AFOGATRAN',name:'Torrent India AFOGATRAN',revision:'February 2026 / 03',url:'https://www.torrentpharma.com/docs/Dabigatran_PI_2dda4d0a18.pdf'}),
  edoxaban: Object.freeze({profile:'SUPEXA_OD_INDIA_PI',name:'Zuventus India Supexa OD',revision:'Public PI and May 2025-path patient leaflet; controlled revision not established',url:'https://www.zuventus.com/products/supexa-od-15-tablets'}),
  rivaroxaban: Object.freeze({profile:'RIVAXA',name:'Abbott India Rivaxa',revision:'Version 5.0, 30 May 2024',url:'https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf'})
});
const norm=v=>typeof v==='string'?v.trim().toLowerCase():'';
const ingredients=['apixaban','rivaroxaban','dabigatran','edoxaban'];
export const APIXABAN_REFERENCE_STRENGTHS=Object.freeze(['2.5','5']);
// Exact ingredient only, no substring, brand inference, uncertain route or multi-drug plan.
function singleOralIngredient(input){
 if(input.medicationReconciliationStatus!=='COMPLETE'||!Array.isArray(input.medications)||input.medications.length!==1)return null;
 const m=input.medications[0];
 if(!m||typeof m!=='object'||Array.isArray(m)||m.routeConfirmed!==true||norm(m.route)!=='oral'||m.ingredientResolutionStatus!=='resolved'||!Array.isArray(m.ingredients)||m.ingredients.length!==1)return null;
 const member=m.ingredients[0]; const name=norm(typeof member==='string'?member:member?.name||member?.genericName||member?.ingredient);
 const aliases=v=>['cyclosporine','ciclosporin'].includes(norm(v))?'ciclosporin':norm(v);
 if(!name||[m.genericName,m.activeIngredient,m.active_ingredient,m.ingredient].some(v=>v!=null&&v!==''&&aliases(v)!==aliases(name)))return null;
 return aliases(name);
}
// A narrow exception for documentary reference display only, not clinical DDI clearance.
// Recompute the empty-list screen; the product-verification hold must be the sole gap.
function emptyDocumentaryScreen(input,source,base){
 if(input.medicationReconciliationStatus!=='EMPTY_CONFIRMED'||!Array.isArray(input.medications)||input.medications.length!==0||base?.ddiScreeningStatus!=='INCOMPLETE')return false;
 const r=analyzeNoacInteractions({anticoagulant:input.drug,regulatoryRegion:'INDIA',indication:input.clinicalInfo?.indication,crcl:input.laboratoryVitals?.crcl,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',indiaProduct:{profile:source.profile,currentLabelAndAuthorizationConfirmed:true}});
 return r.coverageIssues.length===1&&r.coverageIssues[0]==='INDIA_LABEL_CONFIRMATION_REQUIRED'&&r.alerts.length===1&&r.alerts[0].code==='INDIA_LABEL_CONFIRMATION_REQUIRED';
}
// Re-run the actual submitted medication list. Only the exact documented
// source/identity findings in this studied-pair scope may coexist with a
// hypothetical reference. The actual DDI screen and candidate remain held.
function studiedPairScreen(input,source,review,ingredient){
 const base=review?.ruleReview,drug=norm(input.drug);
 if(!ingredient||review?.candidate!==null||base?.clinicalStatus!=='REVIEW'||base.ddiScreeningStatus!=='INCOMPLETE')return false;
 const expectedAlerts=drug==='dabigatran'?['INDIA_LABEL_CONFIRMATION_REQUIRED','MEDICINE_NOT_CLASSIFIED','INDIA94_STUDIED_PK_OBSERVATION']:['INDIA_LABEL_CONFIRMATION_REQUIRED','INDIA93_SUPEXA_DIGOXIN','INDIA94_STUDIED_PK_OBSERVATION'];
 const expectedIssues=drug==='dabigatran'?['INDIA_LABEL_CONFIRMATION_REQUIRED','MEDICINE_NOT_CLASSIFIED']:['INDIA_LABEL_CONFIRMATION_REQUIRED','INDIA93_EVIDENCE_REVIEW_REQUIRED'];
 const expectedProfile=drug==='dabigatran'?'DABLEXA':'SUPEXA_OD_INDIA_PI';
 if(source?.profile!==expectedProfile)return false;
 const sameCodes=(values,expected)=>Array.isArray(values)&&values.length===expected.length&&[...values].sort().join('|')===[...expected].sort().join('|');
 const validAlerts=alerts=>Array.isArray(alerts)&&sameCodes(alerts.map(a=>a?.code),expectedAlerts)&&alerts.every(a=>a&&
  ['INFO','INFORMATIONAL','REVIEW'].includes(String(a.severity).toUpperCase())&&(a.clinicalSeverity==null||['INFO','INFORMATIONAL'].includes(String(a.clinicalSeverity).toUpperCase()))&&
  (a.code==='INDIA_LABEL_CONFIRMATION_REQUIRED'||norm(a.medicine)===ingredient));
 const live=analyzeNoacInteractions({anticoagulant:input.drug,regulatoryRegion:'INDIA',indication:input.clinicalInfo.indication,crcl:input.laboratoryVitals.crcl,medications:input.medications,medicationReconciliationStatus:input.medicationReconciliationStatus,indiaProduct:{profile:source.profile,currentLabelAndAuthorizationConfirmed:true}});
 return live.coverageIncomplete===true&&sameCodes(live.coverageIssues,expectedIssues)&&validAlerts(live.alerts)&&validAlerts(base.ddiAlerts);
}
const SUPEXA_REDUCTION=new Set(['ciclosporin','dronedarone','erythromycin','ketoconazole']);
// Label-factor comparison is deliberately distinct from a reference regimen or candidate.
function documentaryComparison(base,allowedCode,ingredient,mechanismCode){
 const allowed=new Set(['INDIA_LABEL_CONFIRMATION_REQUIRED',allowedCode,mechanismCode]);
 const matches=a=>norm(a.medicine||a.drug||a.name).replace('cyclosporine','ciclosporin')===ingredient;
 return base&&Array.isArray(base.ddiAlerts)&&base.ddiAlerts.some(a=>a.code===allowedCode&&matches(a))&&base.ddiAlerts.every(a=>allowed.has(a.code)&&(a.code==='INDIA_LABEL_CONFIRMATION_REQUIRED'||matches(a))&&['INFO','REVIEW','WARNING'].includes(String(a.severity).toUpperCase())&&(a.clinicalSeverity==null||['INFO','REVIEW','WARNING'].includes(String(a.clinicalSeverity).toUpperCase())));
}
function comparisonFlags(base,sourceOnly,additional){return Array.isArray(base?.flags)&&base.flags.every(f=>f&& (f.clinicalSeverity==null||['INFO','INFORMATIONAL','REVIEW'].includes(f.clinicalSeverity))&&(['INFO','INFORMATIONAL'].includes(f.severity)||f.severity==='REVIEW'&&(sourceOnly.has(f.code)||additional.includes(f.code))));}
export const indiaReferenceProfile = drug => Object.hasOwn(profiles,norm(drug))?profiles[norm(drug)]:null;
// Exact known alias resolution only. Remove a terminal labelled strength, never guess by prefix.
export function knownIndiaBrandIngredient(brand){
 if(typeof brand!=='string')return null;
 const normalized=norm(brand).replace(/[™®]/g,'').replace(/\s+/g,' ').trim();
 const bare=normalized.replace(/(?:\s+|[-–]\s*)\d{1,4}(?:\.\d{1,3})?(?:\s*mg)?$/i,'').trim();
 const extra=Object.freeze({xarelto:'rivaroxaban','bayer xarelto':'rivaroxaban',eliquis:'apixaban',dablexa:'dabigatran',apixaban:'apixaban',rivaroxaban:'rivaroxaban',dabigatran:'dabigatran',sanoxaban:'apixaban',rivaxa:'rivaroxaban',afogatran:'dabigatran',pradaxa:'dabigatran',supexa:'edoxaban','supexa od':'edoxaban','supexa-od':'edoxaban',edoxaban:'edoxaban'});
 return findIndiaHospitalMedicine(normalized)?.ingredient??findIndiaHospitalMedicine(bare)?.ingredient??(Object.hasOwn(extra,bare)?extra[bare]:null);
}
// Named documentary products may use the existing hypothetical reference engine
// only when the entered pack belongs to that exact source and a labelled strength.
export const INDIA_NAMED_REFERENCE_PACKS=Object.freeze({
 sanoxaban:Object.freeze({drug:'apixaban',brand:'Sanoxaban',form:'tablet',strengths:Object.freeze([2.5,5])}),
 bayer:Object.freeze({drug:'rivaroxaban',brand:'Bayer Xarelto',form:'tablet',strengths:Object.freeze([15,20])}),
 dablexa:Object.freeze({drug:'dabigatran',brand:'Dablexa',form:'capsule',strengths:Object.freeze([75,110,150])}),
 afogatran:Object.freeze({drug:'dabigatran',brand:'AFOGATRAN',form:'capsule',strengths:Object.freeze([75,110,150])}),
 supexa:Object.freeze({drug:'edoxaban',brand:'Supexa OD',form:'tablet',strengths:Object.freeze([30,60])})
});
export function indiaNamedReferencePack(mode,drug){
 const spec=Object.hasOwn(INDIA_NAMED_REFERENCE_PACKS,mode)?INDIA_NAMED_REFERENCE_PACKS[mode]:null;
 return spec?.drug===norm(drug)?spec:null;
}
export function validIndiaPack(pack,drug){
 const named=indiaNamedReferencePack(pack?.mode,drug);
 if(named) return pack.brand===named.brand && norm(pack.ingredient)===named.drug && pack.form===named.form && typeof pack.strength==='string' && named.strengths.some(v=>String(v)===pack.strength) && pack.identityConfirmed===true;

 const ingredient=norm(drug);
 const known=pack?.mode==='other'?knownIndiaBrandIngredient(pack.brand):null;
 if(known&&known!==ingredient)return false;
 // Explicit strength in the actual pack name must agree with the separately entered unit strength.
 const name=pack?.mode==='other'&&typeof pack.brand==='string'?pack.brand.replace(/[™®]/g,'').trim():'';
 const namedStrength=name.match(/(?:\s+|[-–]\s*)(\d{1,4}(?:\.\d{1,3})?)\s*mg\s*$/i);
 // Recognized brand names may omit the written mg unit (e.g. Eliquis 2.5).
 // Reject contradictory entered strength rather than silently discarding the suffix.
 const bareStrength=known&&!namedStrength?name.match(/(?:\s+|[-–]\s*)(\d{1,4}(?:\.\d{1,3})?)\s*$/):null;
 if(bareStrength&&Number(bareStrength[1])!==Number(pack.strength))return false;
 // Pfizer's exact Indian Eliquis document identifies 2.5 and 5 mg tablets.
 // This check does not verify the pack's authorization or convert strength to dose.
 const bareName=norm(name).replace(/\s+/g,' ').replace(/(?:\s+|[-–]\s*)\d{1,4}(?:\.\d{1,3})?(?:\s*mg)?$/i,'').trim();
 const documentedStrengths={eliquis:[2.5,5],xarelto:[2.5,10,15,20],'bayer xarelto':[2.5,10,15,20],afogatran:[75,110,150],dabigat:[75,110,150],supexa:[30,60],'supexa od':[30,60],'supexa-od':[30,60]};
 if(Object.hasOwn(documentedStrengths,bareName)&&!documentedStrengths[bareName].includes(Number(pack.strength)))return false;
 // The unresolved 15 mg edoxaban monotherapy provision is excluded even through a generic/custom pathway.
 if(ingredient==='edoxaban'&&Number(pack?.strength)===15)return false;
 // The Pfizer comparison is restricted to the two documented tablet strengths.
 // This does not establish the availability or equivalence of another brand.
 if(ingredient==='apixaban'&&!APIXABAN_REFERENCE_STRENGTHS.includes(pack?.strength))return false;
 if(name&&(/\d\s*mg\s*(?:\/|\+)|\d\s*(?:mcg|µg|g)\b/i.test(name)||(/\d\s*mg\b/i.test(name)&&!namedStrength)))return false;
 if(namedStrength&&Number(namedStrength[1])!==Number(pack.strength))return false;
 return Boolean(pack && ingredients.includes(ingredient) && norm(pack.ingredient)===ingredient &&
  ['generic','other'].includes(pack.mode) && (pack.mode==='generic'||(typeof pack.brand==='string'&&pack.brand.trim().length>0&&pack.brand.trim().length<=100&&!/[\x00-\x1f\x7f]/.test(pack.brand))) &&
  pack.form===(ingredient==='dabigatran'?'capsule':'tablet') && typeof pack.strength==='string' && /^\d{1,4}(?:\.\d{1,3})?$/.test(pack.strength.trim()) && Number(pack.strength)>0 && pack.identityConfirmed===true);
}
// A display-only comparison. Never produces tablet counts or splitting instructions.
export function indiaReferenceStrengthStatus(reference,pack){
 const dose=typeof reference?.dose==='string'?reference.dose.match(/^(\d+(?:\.\d+)?) mg$/):null;
 const strength=typeof pack?.strength==='string'&&/^\d{1,4}(?:\.\d{1,3})?$/.test(pack.strength.trim())?Number(pack.strength):NaN;
 if(!dose||!Number.isFinite(strength)||strength<=0)return 'NOT_ASSESSED';
 return Number(dose[1])===strength?'SAME_NUMERIC_STRENGTH_NOT_VERIFIED':'DIFFERENT_STRENGTH_REQUIRES_PHARMACIST_REVIEW';
}
// Current UI preference is explicit, so previously recorded AFOGATRAN
// research comparisons retain their original source and are never silently migrated.
export const usesAbbottPrimaryReference = (drug,mode,preference) =>
 norm(drug)==='dabigatran' && (mode==='ingredient'||(['generic','other'].includes(mode) && preference==='DABLEXA_PRIMARY'));
export function indiaReferenceProfileForPack(drug,mode,preference){
 if(usesAbbottPrimaryReference(drug,mode,preference))return NAMED105_SOURCES.dablexa;
 const named=indiaNamedReferencePack(mode,drug);
 return named&&Object.hasOwn(NAMED105_SOURCES,mode)?NAMED105_SOURCES[mode]:indiaReferenceProfile(drug);
}
// Reachability of the existing severe-renal Eliquis pathway for hypothetical
// reference calculations only. No inference of actual product eligibility.
export function apixabanReferenceRenalReviewApplicable(input={},mode){
 const labs=input.laboratoryVitals;
 const crcl=labs?.crcl;
 return ['india','in'].includes(norm(input.region))&&norm(input.drug)==='apixaban'&&
  (['generic','other'].includes(mode)&&['NVAF','DVT','PE'].includes(input.clinicalInfo?.indication)||
   mode==='ingredient'&&input.clinicalInfo?.indication==='NVAF'&&ingredientEvidenceScope(input).status==='LIMITED_DOCUMENTARY_AGREEMENT')&&
  typeof crcl==='number'&&Number.isFinite(crcl)&&crcl>=15&&crcl<30&&
  labs?.renalFunctionStability==='STABLE'&&labs?.renalReplacementStatus==='NONE'&&
  renalMeasurementAgrees(input.patient,labs)&&resolveMajorBleedingLesion(input.clinicalInfo,input.additionalSafety)==='No';
}
// Reviewed Rivaxa reference pathways only. Acute PE treatment continues to
// be held by the exact-product evidence gate; no source substitution.
export function rivaroxabanReferenceReviewKind(input={},mode){
 const c=input.clinicalInfo??{}, labs=input.laboratoryVitals??{}, crcl=labs.crcl;
 if(!['india','in'].includes(norm(input.region))||norm(input.drug)!=='rivaroxaban'||
  !['generic','other','ingredient'].includes(mode)||!['DVT','PE'].includes(c.indication)||
  typeof crcl!=='number'||!Number.isFinite(crcl)||crcl<15||
  labs.renalFunctionStability!=='STABLE'||labs.renalReplacementStatus!=='NONE'||
  !renalMeasurementAgrees(input.patient,labs)||resolveMajorBleedingLesion(c,input.additionalSafety)!=='No'||
  input.isSwitching!=='No')return null;
 const same=norm(input.currentAnticoagulant)==='rivaroxaban'&&norm(c.currentAnticoagulant)==='rivaroxaban'&&c.treatmentStatus==='Already on NOAC';
 const day=['string','number'].includes(typeof c.rivaroxabanTreatmentDay)?Number(c.rivaroxabanTreatmentDay):NaN;
 if(mode==='ingredient'){
  if(rivaroxabanStandardExtendedPair(input,mode))return crcl<50?'MODERATE_EXTENDED_SINGLE_PAIR_INGREDIENT':'STANDARD_EXTENDED_SINGLE_PAIR_INGREDIENT';
  if(rivaroxabanModerateContinuationPair(input,mode))return 'MODERATE_CONTINUATION_SINGLE_PAIR_INGREDIENT';
  if(c.indication==='DVT'&&['TREATMENT','CONTINUATION'].includes(c.treatmentPhase)&&same&&Number.isSafeInteger(day)&&day>=22&&crcl>=30&&crcl<50&&ingredientEvidenceScope(input).status==='LIMITED_DOCUMENTARY_AGREEMENT')return 'STANDARD_CONTINUATION_INGREDIENT';
  if(c.treatmentPhase==='EXTENDED'&&same&&c.priorVteTreatmentCompleted==='Yes'&&crcl>=30&&
   ingredientEvidenceScope(input).status==='LIMITED_DOCUMENTARY_AGREEMENT'){
   if(c.extendedVteRecurrenceRisk==='HIGH')return crcl<50?'HIGH_MODERATE_EXTENDED_INGREDIENT':'HIGH_EXTENDED_INGREDIENT';
   if(c.extendedVteRecurrenceRisk==='NOT_HIGH')return crcl<50?'MODERATE_EXTENDED_INGREDIENT':'STANDARD_EXTENDED_INGREDIENT';
  }
  return null;
 }
 if(c.treatmentPhase==='EXTENDED'){
  const months=['string','number'].includes(typeof c.completedTreatmentMonths)?Number(c.completedTreatmentMonths):NaN;
  if(!same||c.priorVteTreatmentCompleted!=='Yes'||!Number.isFinite(months)||months<6)return null;
  if(c.extendedVteRecurrenceRisk==='NOT_HIGH'&&crcl<30)return 'SEVERE_EXTENDED';
  if(c.extendedVteRecurrenceRisk==='HIGH'&&crcl>=30)return 'HIGH_EXTENDED';
  return null;
 }
 if(c.indication!=='DVT'||!Number.isSafeInteger(day)||day<1)return null;
 if(['TREATMENT','CONTINUATION'].includes(c.treatmentPhase)&&day>=22&&crcl<50&&same)return 'CONTINUATION';
 const newStart=norm(input.currentAnticoagulant)==='none'&&['','none'].includes(norm(c.currentAnticoagulant))&&c.treatmentStatus==='Newly diagnosed'&&day===1;
 if(['TREATMENT','INITIAL'].includes(c.treatmentPhase)&&day<=21&&crcl<30&&(same||newStart))return 'SEVERE_INITIAL';
 return null;
}
function rivaroxabanReferenceReviewFlags(kind,choice,crcl){
 if(kind==='MODERATE_EXTENDED_SINGLE_PAIR_INGREDIENT'&&choice==='MODERATE_EXTENDED_PAIR_REVIEWED'&&crcl>=30&&crcl<50)return {};
 if(kind==='MODERATE_CONTINUATION_SINGLE_PAIR_INGREDIENT'&&choice==='MODERATE_CONTINUATION_PAIR_REVIEWED'&&crcl>=30&&crcl<50)return {rivaroxabanRenalStandardConfirmed:true};
 if(kind==='STANDARD_EXTENDED_SINGLE_PAIR_INGREDIENT'&&choice==='STANDARD_EXTENDED_PAIR_REVIEWED'&&crcl>=50&&crcl<=80)return {};
 if(kind==='HIGH_MODERATE_EXTENDED_INGREDIENT'&&choice==='HIGH_MODERATE_RENAL_REVIEWED'&&crcl>=30&&crcl<50)return {rivaroxabanExtendedHighRiskSelected:true,rivaroxabanExtendedModerateRiskBalanced:true};
 if(kind==='MODERATE_EXTENDED_INGREDIENT'&&choice==='MODERATE_RENAL_EXTENDED_REVIEWED'&&crcl>=30&&crcl<50)return {};
 if(kind==='HIGH_EXTENDED_INGREDIENT'&&choice==='HIGH_RISK_REVIEWED'&&crcl>=50)
  return {rivaroxabanExtendedHighRiskSelected:true};
 if(kind==='CONTINUATION'&&['STANDARD','PK_REDUCTION'].includes(choice))return {
  rivaroxabanRenalContinuationConfirmed:choice==='PK_REDUCTION',rivaroxabanRenalStandardConfirmed:choice==='STANDARD',
  rivaroxabanRegionalSevereContinuationConfirmed:crcl<30,
 };
 if(choice==='REVIEWED'){
  if(kind==='STANDARD_CONTINUATION_INGREDIENT')return {rivaroxabanRenalStandardConfirmed:true};
  if(kind==='STANDARD_EXTENDED_INGREDIENT')return {}; // Existing standard reference, no clinical override.
  if(['SEVERE_INITIAL','SEVERE_EXTENDED'].includes(kind))return {rivaroxabanRegionalSevereInitialOrStandardExtended:true};
  if(kind==='HIGH_EXTENDED')return {rivaroxabanExtendedHighRiskSelected:true,rivaroxabanExtendedModerateRiskBalanced:crcl<50};
 }
 return null;
}
export function evaluateIndiaIngredientReference(input={},pack={},referenceConfirmed=false,afogatranReviewConfirmed=false,supexaReviewConfirmed=false,extendedReview={}){
 const drug=norm(input.drug),source=indiaReferenceProfileForPack(drug,pack?.mode,extendedReview?.referencePreference);
 const abbottPrimary=usesAbbottPrimaryReference(drug,pack?.mode,extendedReview?.referencePreference);
 const ingredientOnly=pack?.mode==='ingredient';
 const evidence=ingredientOnly?ingredientEvidenceScope(input):null;
 const result=(status,reason,reference=null,correctionTargets)=>({status,reason,reference,source,...(correctionTargets?{correctionTargets}:{}),...(ingredientOnly?{ingredientOnly:true,evidence}:{}),referenceOnly:true,actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,actualProductAuthorized:false,candidate:null});
 if(!['india','in'].includes(norm(input.region)))return result('NOT_APPLICABLE','Indian reference only.');
 if(ingredientOnly){
  if(pack.ingredientOnlyConfirmed!==true||norm(pack.ingredient)!==drug||pack.identityConfirmed===true||[pack.brand,pack.strength,pack.form].some(v=>v!=null&&v!==''))return result('IDENTITY_REQUIRED','Confirm the selected ingredient for reference only; no actual product identity or pack is asserted.');
  if(evidence.status!=='LIMITED_DOCUMENTARY_AGREEMENT')return result('EVIDENCE_HELD',evidence.reason);
 }else if(!validIndiaPack(pack,drug))return result('IDENTITY_REQUIRED','Confirm the single active ingredient, oral formulation and labelled strength on the actual pack.');
 if(!ingredientOnly&&abbottPrimary&&![75,110,150].includes(Number(pack.strength)))return result('IDENTITY_REQUIRED','The Abbott comparison is limited to the documented oral capsule strengths. Verify the actual product presentation separately.');
 if(input.clinicalInfo?.indication==='LVT')return result('LVT_SPECIALIST_REVIEW',INDIA_LVT_GUIDANCE.text);
 if(!['NVAF','DVT','PE'].includes(input.clinicalInfo?.indication))return result('SCOPE_HELD','Indian reference calculation is limited to NVAF and VTE (DVT or PE).');
 if(drug==='dabigatran'&&source?.profile!=='DABLEXA'&&input.clinicalInfo?.indication!=='NVAF')return result('EVIDENCE_HELD','AFOGATRAN VTE indication authorization remains unresolved.');
 const supexaVte=drug==='edoxaban'&&['DVT','PE'].includes(input.clinicalInfo?.indication);
 if(supexaVte&&extendedReview?.vteConfirmed!==true)return result('EVIDENCE_HELD','Supexa OD VTE continuation requires separate documented lead-in and clinician review.');
 if(!source)return result('EVIDENCE_HELD','Applicable current Indian product evidence is unresolved. No patient-specific reference dose is generated.');
 if(ingredientOnly&&drug==='dabigatran'&&['DVT','PE'].includes(input.clinicalInfo?.indication)&&extendedReview?.dabigatranVteConsensusConfirmed!==true)return result('REFERENCE_CONFIRMATION_REQUIRED','Confirm the separate dabigatran VTE overlap review, including absence of individual dose-reduction factors, clinical stability and the completed original therapeutic parenteral course.');
 if(referenceConfirmed!==true)return result('REFERENCE_CONFIRMATION_REQUIRED','Verify the named reference product, current Indian authorization, label revision and applicable indication for this hypothetical comparison.');
 const studiedVtePair=studiedVtePairReferenceApplicable(input,pack.mode);
 const studiedMaintenancePair=studiedNvafMaintenancePairReferenceApplicable(input,pack.mode);
 const studiedReducedPairScope=studiedEdoxabanReducedPairApplicable(input,pack.mode);
 const studiedExtendedPair=studiedEdoxabanExtendedPairApplicable(input,pack.mode);
 const studiedDabExtendedPair=studiedDabigatranExtendedPairApplicable(input,pack.mode);
 const studiedPair=studiedDabExtendedPair|| (studiedExtendedPair?'digoxin':studiedVtePair||studiedMaintenancePair||(studiedReducedPairScope?'digoxin':studiedNvafPairReferenceApplicable(input,pack.mode)));
 if(studiedPair&&(studiedDabExtendedPair?extendedReview?.studiedDabigatranExtendedPairConfirmed:studiedExtendedPair?extendedReview?.studiedEdoxabanExtendedPairConfirmed:studiedReducedPairScope?extendedReview?.studiedEdoxabanReducedPairConfirmed:studiedVtePair?extendedReview?.studiedVtePairConfirmed:studiedMaintenancePair?extendedReview?.studiedNvafMaintenancePairConfirmed:extendedReview?.studiedNvafPairConfirmed)!==true)
  return result('REFERENCE_CONFIRMATION_REQUIRED','Separate clinician review of the exact studied co-medication, dose, route, monitoring, thromboembolic and bleeding risks is required. The actual interaction screen remains incomplete.',null,['product']);
 if(ingredientOnly&&evidence.multiplePairwiseReviewRequired&&extendedReview?.multiplePairwiseReviewConfirmed!==true)
  return result('REFERENCE_CONFIRMATION_REQUIRED','Separate clinician review of the entire two-medicine regimen is required. Pairwise label studies do not establish combined-regimen safety.');

 const clinical=input.clinicalInfo??{};
 const lesion=resolveMajorBleedingLesion(clinical,input.additionalSafety);
 if((ingredientOnly&&lesion!=='No')||((drug==='apixaban'||drug==='edoxaban'||abbottPrimary)&&lesion!==undefined&&lesion!=='No'))return result('SAFETY_HELD','Significant major-bleeding lesion reported or unresolved; no reference regimen.',null,['lesion']);
 const current=norm(input.currentAnticoagulant),clinicalCurrent=norm(clinical.currentAnticoagulant);
 const noCurrent=current==='none'&&['','none'].includes(clinicalCurrent)&&clinical.treatmentStatus==='Newly diagnosed';
 const sameCurrent=current===drug&&['',drug].includes(clinicalCurrent)&&clinical.treatmentStatus==='Already on NOAC';
 if(input.isSwitching!=='No'||(!noCurrent&&!sameCurrent))return result('TRANSITION_HELD','No reference calculation during a switch or inconsistent treatment history.');
 // No procedural loading regimen for a hypothetical, unverified actual product.
 if(clinical.indication==='NVAF' && clinical.cardioversionRequested != null && !['No','Unknown',''].includes(clinical.cardioversionRequested))return result('PROCEDURE_HELD','Cardioversion requires the exact-product pathway and a clinician-verified procedural plan; no generic reference regimen is displayed.');
 const ongoingNvaf=(['AFOGATRAN','SUPEXA_OD_INDIA_PI'].includes(source.profile)||ingredientOnly&&source.profile==='DABLEXA')&&clinical.indication==='NVAF'&&!noCurrent;
 const maintenance=ongoingNvaf?indiaMaintenanceContext(input,pack,extendedReview?.maintenanceConfirmed,Boolean(studiedMaintenancePair&&extendedReview?.studiedNvafMaintenancePairConfirmed===true),studiedReducedPairScope==='MAINTENANCE_NVAF'&&extendedReview?.studiedEdoxabanReducedPairConfirmed===true):null;
 if(maintenance&&!maintenance.eligible)return result('MAINTENANCE_REVIEW_REQUIRED',maintenance.reason);
 const attachMaintenance=r=>{
  if(!maintenance)return r;
  const comparison=compareIndiaMaintenanceReference(maintenance,r.reference,input.patient,input.laboratoryVitals);
  if(!comparison)return result('MAINTENANCE_REVIEW_REQUIRED','The existing regimen could not be compared within the verified documentary scope.');
  return {...r,maintenanceComparison:comparison};
 };
 const labs=input.laboratoryVitals;
 const hepaticIssue=hepaticAssessmentIssue(labs);
 if(hepaticIssue)return result('SAFETY_HELD',hepaticIssue.message,null,['childPugh']);
 // The existing shared gate permits legacy records without raw measurement metadata.
 // For a hypothetical reference calculation require the reproducible, unit-bearing record.
 if(!labs || !Object.hasOwn(labs,'serumCreatinineRaw') || !Object.hasOwn(labs,'serumCreatinineUnit') || !renalMeasurementAgrees(input.patient,labs))return result('RENAL_VERIFICATION_REQUIRED','Re-enter serum creatinine and its unit in Laboratory & Vitals, and verify the unrounded Cockcroft–Gault clearance before reference calculation.');
 if(labs.renalReplacementStatus!=='NONE'||labs.renalFunctionStability!=='STABLE'||!classifyRenalContext(labs).verifiedNonDialysis)return result('RENAL_CONTEXT_REQUIRED','Confirm stable renal function and absence of renal replacement therapy. Otherwise specialist review is required.');
 if(pendingMedicationEntryIssue(input.medicationEntry,input.selectedRxNormId,input.selectedDrugDetails))return result('SAFETY_HELD','Reconcile the pending medicine first.',null,['medication']);
 // Model the named reference product ONLY, not the entered brand. The attestation above
 // explicitly concerns that hypothetical product. No actual product confirmation is returned,
 // persisted, or sent into the real assessment/switching pathway. Do not copy overrides.
 const s=input.additionalSafety??{};
 const severeReferenceApplicable=apixabanReferenceRenalReviewApplicable(input,pack.mode);
 const severeReferenceConfirmed=severeReferenceApplicable&&extendedReview?.apixabanRenalReviewConfirmed===true;
 if(severeReferenceApplicable&&!severeReferenceConfirmed)
  return result('RENAL_REVIEW_REQUIRED','Confirm the separate clinician renal review for this hypothetical Eliquis comparison.');
 const rivaroxabanReviewKind=rivaroxabanReferenceReviewKind(input,pack.mode);
 const rivaroxabanReviewFlags=rivaroxabanReferenceReviewFlags(rivaroxabanReviewKind,extendedReview?.rivaroxabanReviewChoice,labs.crcl);
 if(extendedReview?.rivaroxabanReviewChoice==='MODERATE_EXTENDED_PAIR_REVIEWED'&&rivaroxabanReviewKind!=='MODERATE_EXTENDED_SINGLE_PAIR_INGREDIENT')return result('REFERENCE_CONFIRMATION_REQUIRED','The moderate-renal single-medicine extended review no longer matches the assessment.');
 if(extendedReview?.rivaroxabanReviewChoice==='MODERATE_CONTINUATION_PAIR_REVIEWED'&&rivaroxabanReviewKind!=='MODERATE_CONTINUATION_SINGLE_PAIR_INGREDIENT')return result('REFERENCE_CONFIRMATION_REQUIRED','The moderate-renal single-medicine DVT continuation review no longer matches the assessment.');
 if(extendedReview?.rivaroxabanReviewChoice==='STANDARD_EXTENDED_PAIR_REVIEWED'&&rivaroxabanReviewKind!=='STANDARD_EXTENDED_SINGLE_PAIR_INGREDIENT')return result('REFERENCE_CONFIRMATION_REQUIRED','The single-medicine extended prevention review no longer matches the assessment.');
 if(extendedReview?.rivaroxabanReviewChoice==='HIGH_RISK_REVIEWED'&&rivaroxabanReviewKind!=='HIGH_EXTENDED_INGREDIENT')return result('REFERENCE_CONFIRMATION_REQUIRED','Higher-intensity selection applies only to the reviewed ingredient-level extended prevention scope. Reconcile the changed assessment.');
 if(extendedReview?.rivaroxabanReviewChoice==='HIGH_MODERATE_RENAL_REVIEWED'&&rivaroxabanReviewKind!=='HIGH_MODERATE_EXTENDED_INGREDIENT')return result('REFERENCE_CONFIRMATION_REQUIRED','The higher-intensity moderate-renal review applies only to its specific context.');
 if(extendedReview?.rivaroxabanReviewChoice==='MODERATE_RENAL_EXTENDED_REVIEWED'&&rivaroxabanReviewKind!=='MODERATE_EXTENDED_INGREDIENT')return result('REFERENCE_CONFIRMATION_REQUIRED','The moderate-renal extended selection applies only to its specific reviewed context.');
 if(ingredientOnly&&drug==='rivaroxaban'&&clinical.treatmentPhase==='EXTENDED'&&!['MODERATE_EXTENDED_SINGLE_PAIR_INGREDIENT','STANDARD_EXTENDED_SINGLE_PAIR_INGREDIENT','STANDARD_EXTENDED_INGREDIENT','HIGH_EXTENDED_INGREDIENT','MODERATE_EXTENDED_INGREDIENT','HIGH_MODERATE_EXTENDED_INGREDIENT'].includes(rivaroxabanReviewKind))
  return result('EVIDENCE_HELD','The limited ingredient-level extended prevention reference requires the documented prescriber review pathway.');
 if(ingredientOnly&&drug==='rivaroxaban'&&clinical.indication==='DVT'&&labs.crcl>=30&&labs.crcl<50&&Number(clinical.rivaroxabanTreatmentDay)>=22&&clinical.treatmentPhase!=='EXTENDED'&&!['STANDARD_CONTINUATION_INGREDIENT','MODERATE_CONTINUATION_SINGLE_PAIR_INGREDIENT'].includes(rivaroxabanReviewKind))return result('RENAL_REVIEW_REQUIRED','Confirm the limited standard moderate-renal DVT continuation review.');
 if(rivaroxabanReviewKind&&(!rivaroxabanReviewFlags||(!ingredientOnly&&!['10','15','20'].includes(pack.strength))))
  return result('RENAL_REVIEW_REQUIRED',ingredientOnly?'Confirm the prescriber-reviewed ingredient-level reference for this treatment phase and the unresolved presentation/authorization limitation.':'Confirm the prescriber-selected Rivaxa reference plan and a documented tablet strength (10, 15 or 20 mg).');
 const review=evaluateNoacDoseCandidate({region:'INDIA',drug,currentAnticoagulant:input.currentAnticoagulant,
  patient:input.patient,clinicalInfo:clinical,laboratoryVitals:input.laboratoryVitals,medications:input.medications,
  medicationReconciliationStatus:input.medicationReconciliationStatus,apixabanProfile:drug==='apixaban'?source.profile:undefined,
  additionalSafety:{severeHypersensitivity:s.severeHypersensitivity,hepaticCoagulopathy:s.hepaticCoagulopathy,triplePositiveAPS:s.triplePositiveAPS,breastfeeding:s.breastfeeding,
   ...(severeReferenceConfirmed?{apixabanSevereRenalConfirmed:true}:{}),
   ...(rivaroxabanReviewFlags??{}),
   indiaProduct:{profile:source.profile,currentLabelAndAuthorizationConfirmed:true}}});
 const confirmedStudiedPair=studiedPair&&studiedPairScreen(input,source,review,studiedPair)?studiedPair:null;
 if(studiedPair&&!confirmedStudiedPair)return result('SAFETY_HELD','The shared medication and clinical review did not reproduce the limited studied-pair findings. No reference regimen.');
 const overlapApplicable=abbottPrimary&&dabigatranNvafStandardOverlapApplicable(input,pack.mode);
 if(overlapApplicable&&extendedReview.dabigatranNvafStandardOverlapConfirmed!==true)
  return result('REFERENCE_CONFIRMATION_REQUIRED','Separate clinician review and selection of the overlapping standard NVAF reference are required; age or renal function alone cannot select a regimen.');
 const vteOverlapApplicable=abbottPrimary&&dabigatranVteStandardOverlapApplicable(input,pack.mode);
 if(vteOverlapApplicable&&extendedReview.dabigatranVteStandardOverlapConfirmed!==true)
  return result('REFERENCE_CONFIRMATION_REQUIRED','Separate clinician selection of the standard ongoing VTE reference is required for this age/renal context; no lower or initial regimen is inferred.');
 const namedMode=abbottPrimary?'dablexa':pack.mode;
 if(Object.hasOwn(NAMED105_SOURCES,namedMode)){
  // The entered brand is never rewritten as Dablexa. Only the hypothetical
  // reference uses the already guarded, non-prescribing Dablexa comparison.
  const r=namedDose105({input,mode:namedMode,review,emptyScreen:emptyDocumentaryScreen(input,source,review.ruleReview),studiedPairScreen:confirmedStudiedPair,studiedExtendedPair:!!studiedDabExtendedPair&&extendedReview?.studiedDabigatranExtendedPairConfirmed===true,studiedMaintenancePair:Boolean(studiedMaintenancePair),attested:extendedReview.named105Confirmed,phaseConfirmed:extendedReview.vteConfirmed,ingredientNvafOverlapReviewed:overlapApplicable&&extendedReview.dabigatranNvafStandardOverlapConfirmed===true,ingredientVteOverlapReviewed:vteOverlapApplicable&&extendedReview.dabigatranVteStandardOverlapConfirmed===true});
  return r.reference?attachMaintenance(result(r.status,r.reason,r.reference)):result(r.status,r.reason,r.reference);
 }
 if(drug==='dabigatran'){
  // Deliberately narrow, transient hypothetical reference. Never clears the main
  // dose candidate gate or represents authorization of the entered product.
  const held=reason=>result('SAFETY_HELD',reason);
  if(afogatranReviewConfirmed!==true)return held('Complete the AFOGATRAN-specific eligibility and bleeding-risk review before displaying a hypothetical reference.');
  if(!noCurrent&&!maintenance?.eligible)return held('Confirm newly diagnosed NVAF or the separately verified same-drug maintenance comparison.');
  const numeric=v=>['string','number'].includes(typeof v)&&/^\d+(?:\.\d+)?$/.test(String(v).trim())?Number(v):NaN;
  const age=numeric(input.patient?.age),weight=numeric(input.patient?.weight),crcl=numeric(labs.crcl);
  if(!Number.isInteger(age)||age<18||age>120||!Number.isFinite(weight)||weight<50||!Number.isFinite(crcl)||crcl<30||crcl>250||((crcl<=50||age>=75&&age<80)&&extendedReview?.individualizedConfirmed!==true))return held('This conservative reference requires adult age, weight at least 50 kg and stable CrCl above 50 mL/min. Other cases need individualized review.');
  const individualized=(age>=75&&age<80)||crcl<=50;
  if(individualized&&(age>=80||!Number.isFinite(numeric(labs.serumCreatinine))||numeric(labs.serumCreatinine)>=2.26))return held('Abnormal creatinine requires separate review.');
  const ingredient=extendedReview?.interactionConfirmed===true?singleOralIngredient(input):null;
  const interaction=ingredient==='verapamil'&&!individualized;
  if(!interaction&&(!Array.isArray(input.medications)||input.medications.length!==0||input.medicationReconciliationStatus!=='EMPTY_CONFIRMED'))return held('AFOGATRAN interaction comparison requires a single verified oral verapamil record and separate review; other medicines remain held.');
  const no=v=>v==='No';
  if(![clinical.mechanicalValve,clinical.rheumaticMitralStenosis,clinical.antiphospholipidSyndrome,clinical.activeMajorBleeding,labs.activeBleeding,labs.liverDisease,labs.cirrhosis,s.severeHypersensitivity,s.hepaticCoagulopathy,s.triplePositiveAPS,s.breastfeeding].every(no))return held('Explicit negative valve, APS, active bleeding, hepatic and other safety findings are required.');
  if(clinical.pregnancy==='Yes'||(!['male','m'].includes(norm(input.patient?.sex))&&!no(clinical.pregnancy)))return held('Confirm pregnancy is absent.');
  if(age<75&&![clinical.heartFailure,clinical.hypertension,clinical.diabetes,clinical.strokeHistory].includes('Yes'))return held('Record at least one applicable NVAF risk factor for this conservative comparison.');
  const sbp=numeric(input.patient?.sbp);
  if(clinical.hasbledHypertension==='Yes'||(Number.isFinite(sbp)?sbp<90||sbp>160:!no(clinical.hasbledHypertension))||![clinical.hasbledRenal,clinical.hasbledLiver,clinical.hasbledStroke,clinical.hasbledBleeding,clinical.hasbledDrugs,clinical.hasbledAlcohol].every(no)||[clinical.bleedingHistory,clinical.anemia].includes('Yes'))return held('Complete AF bleeding-risk fields and resolve elevated or conflicting findings before this narrow reference comparison.');
  for(const [value,uln] of [[labs.alt,labs.altUpperLimitNormal],[labs.ast,labs.astUpperLimitNormal],[labs.bilirubin,labs.bilirubinUpperLimitNormal]]){
   if(!Number.isFinite(numeric(value))||numeric(value)<=0||!Number.isFinite(numeric(uln))||numeric(uln)<=0||numeric(value)>numeric(uln))return held('Document hepatic laboratory results within supplied reference limits.');
  }
  const base=review.ruleReview;
  const sourceOnly=new Set(['INDIA_PRADAXA_SOURCE_VERIFICATION_PENDING','SOURCE_VERIFICATION_REQUIRED','DDI_INDIA_LABEL_CONFIRMATION_REQUIRED',...(individualized?['INDIA_AGE_75_TO_79_INDIVIDUAL_ASSESSMENT','INDIA_CRCL_30_TO_50_BLEEDING_REVIEW']:[]),...(age>=80?['INDIA_AGE_80_PLUS_110MG_CONSIDERATION']:[])]);
  if(interaction&&documentaryComparison(base,'INDIA_AFOGATRAN_EXPOSURE_REVIEW_REFERENCE',ingredient,'DABIGATRAN_PGP_INHIBITOR')&&comparisonFlags(base,sourceOnly,['DDI_SCREENING_INCOMPLETE','DDI_INDIA_AFOGATRAN_EXPOSURE_REVIEW_REFERENCE','PGP_INHIBITOR','INDIA_VERAPAMIL_110MG_CONSIDERATION','DDI_DABIGATRAN_PGP_INHIBITOR']))return {...held('Interaction label comparison only; DDI coverage remains incomplete and the regimen is held.'),labelComparison:{kind:'DDI_FACTOR_ONLY',text:'For adult NVAF, AFOGATRAN lists 110 mg twice daily with verapamil. This is a label factor, not a patient regimen; verify formulation, timing, full clinical risk and current controlled PI.',sourceSection:'4.2, pp. 2 and 5'}};
  const emptyDocumentary=emptyDocumentaryScreen(input,source,base);
  if(emptyDocumentary)sourceOnly.add('DDI_SCREENING_INCOMPLETE');
  if(!base||(base.ddiScreeningStatus!=='COMPLETED'&&!emptyDocumentary)||!Array.isArray(base.flags)||!Array.isArray(base.ddiAlerts)||base.ddiAlerts.some(a=>a.code!=='INDIA_LABEL_CONFIRMATION_REQUIRED')||!['INFO','REVIEW'].includes(base.clinicalStatus)||base.flags.some(f=>!['INFO','INFORMATIONAL'].includes(f.severity)&&!(f.severity==='REVIEW'&&sourceOnly.has(f.code))))return held('Shared clinical or interaction findings remain unresolved.');
  if(individualized&&comparisonFlags(base,sourceOnly,[]))return {...held('Individualized selection required; no single reference regimen is selected.'),labelComparison:{kind:'INDIVIDUALIZED_OPTIONS',text:'AFOGATRAN NVAF label lists 150 mg or 110 mg twice daily for individual thromboembolic and bleeding-risk assessment in this age/renal context. The clinician must select; NOACare does not choose.',sourceSection:'4.2, pp. 2 and 5'}};
  if(individualized)return held('Individualized findings remain unresolved.');
  return attachMaintenance(result('REFERENCE_REGIMEN_ONLY','Hypothetical AFOGATRAN NVAF label comparison only. Main candidate remains held; no actual product or regimen is approved.',{dose:age>=80?'110 mg':'150 mg',frequency:'Twice daily',ruleId:age>=80?'IN_AFOGATRAN_NVAF_REFERENCE_AGE80':'IN_AFOGATRAN_NVAF_REFERENCE_STANDARD',indication:'NVAF',treatmentPhase:'Reference only',instructions:['Verify actual marketed presentation, current label, ability to swallow capsules whole, renal monitoring and prescriber assessment. No prescription or administration order.']}));
 }
 if(drug==='edoxaban'){
  // Deliberately narrow, transient hypothetical reference. Never clears the main
  // dose candidate gate or represents authorization of the entered product.
  const held=reason=>result('SAFETY_HELD',reason);
  if(supexaReviewConfirmed!==true)return held('Complete the Supexa OD-specific eligibility and bleeding-risk review before displaying a hypothetical reference.');
  if(clinical.cardioversionRequested!=null&&clinical.cardioversionRequested!=='No')return held('Procedural assessment must be explicitly excluded.');
  const extendedVte=supexaVte&&clinical.treatmentPhase==='EXTENDED'&&extendedReview?.recurrence105Confirmed===true&&clinical.priorVteTreatmentCompleted==='Yes'&&/^\d+(?:\.\d+)?$/.test(String(clinical.completedTreatmentMonths??''))&&Number(clinical.completedTreatmentMonths)>=6&&Number(clinical.completedTreatmentMonths)<=120;
  // The VTE attestation explicitly excludes unstable PE. Structured findings,
  // when recorded, must agree with it. Extended prevention already requires
  // both fields even for older records. No positive/unknown entry is cleared.
  if(supexaVte&&clinical.indication==='PE'){
   const recorded=[clinical.hestiaInstability,clinical.hestiaThrombolysis];
   const oldStatus=clinical.hemodynamicallyUnstablePE;
   if(((extendedVte||recorded.some(v=>v!=null))&&!recorded.every(v=>v==='No'))||
      (oldStatus!=null&&oldStatus!=='No'&&oldStatus!==false))
    return held('Document haemodynamic stability and absence of reperfusion requirements for the PE reference.');
  }
  if(supexaVte){
   if(!sameCurrent||clinicalCurrent!==drug||(clinical.treatmentPhase!=='TREATMENT'&&!extendedVte)||!['number','string'].includes(typeof clinical.initialParenteralDays)||!/^\d+$/.test(String(clinical.initialParenteralDays??''))||Number(clinical.initialParenteralDays)<5||Number(clinical.initialParenteralDays)>365||![clinical.activeCancer,clinical.anemia,clinical.bleedingHistory].every(v=>v==='No'))return held('VTE continuation or separately verified extended prevention only: confirm current edoxaban, original therapeutic parenteral course, no active cancer, anaemia or bleeding history. No initiation or switch.');
  }else if(!noCurrent&&!maintenance?.eligible)return held('Confirm newly diagnosed NVAF or the separately verified same-drug maintenance comparison.');
  const numeric=v=>['string','number'].includes(typeof v)&&/^\d+(?:\.\d+)?$/.test(String(v).trim())?Number(v):NaN;
  const age=numeric(input.patient?.age),weight=numeric(input.patient?.weight),crcl=numeric(labs.crcl);
  const preservedVte=ingredientOnly&&supexaVte&&crcl>80&&crcl<=120;
  const highClearanceVte=preservedVte&&crcl>95;
  const preservedNvaf=edoxabanPreservedNvafReviewApplicable(input,pack.mode)&&maintenance?.eligible===true;
  const preservedNvafNewStart=edoxabanPreservedNvafNewStartApplicable(input,pack.mode)&&noCurrent;
  if(preservedNvafNewStart&&extendedReview?.edoxabanPreservedRenalNvafNewStartConfirmed!==true)return result('REFERENCE_CONFIRMATION_REQUIRED','Separate clinician selection of the hypothetical new-start comparison is required after higher-clearance efficacy, individual benefit–risk, alternative anticoagulants and monitoring review.',null,['product']);
  if(preservedNvaf&&extendedReview?.edoxabanPreservedRenalNvafConfirmed!==true)return held('Separate clinician review of higher-clearance NVAF efficacy, individual thromboembolic and bleeding risk, alternatives and monitoring is required.');
  if(highClearanceVte&&extendedReview?.edoxabanHighClearanceVteConfirmed!==true)return held('Separate clinician review of ongoing VTE at clearance above 95 is required. The high-clearance NVAF efficacy concern must not be extrapolated to a new treatment or other indication.');
  if(preservedVte&&(extendedReview?.edoxabanPreservedRenalVteConfirmed!==true||
      (clinical.indication==='PE'&&[clinical.hestiaInstability,clinical.hestiaThrombolysis].some(v=>v!=='No'))))
   return held('Confirm the separate preserved renal VTE evidence review and explicit PE stability findings when applicable.');
  if(!Number.isInteger(age)||age<18||age>=80||!Number.isFinite(weight)||weight<50||!Number.isFinite(crcl)||crcl<30||(crcl>80&&!preservedVte&&!preservedNvaf&&!preservedNvafNewStart))return held('This conservative reference requires adult age below 80, weight at least 50 kg and stable CrCl 30 through 80 mL/min, or the separately confirmed ingredient-level ongoing VTE range through 120 with separate review above 95, or separately reviewed NVAF through 95. Other cases need individualized review.');
  // Do not use a negative HAS-BLED renal answer to override objectively abnormal creatinine.
  if(!Number.isFinite(numeric(labs.serumCreatinine))||numeric(labs.serumCreatinine)>=2.26)return held('Elevated serum creatinine requires individual bleeding-risk review before a reference can be displayed.');
  const ingredient=extendedReview?.interactionConfirmed===true?singleOralIngredient(input):null;
  const interaction=SUPEXA_REDUCTION.has(ingredient);
  if(!interaction&&!confirmedStudiedPair&&(!Array.isArray(input.medications)||input.medications.length!==0||input.medicationReconciliationStatus!=='EMPTY_CONFIRMED'))return held('Supexa interaction comparison requires one verified oral label-listed inhibitor and separate review; other medicines remain held.');
  const no=v=>v==='No';
  if(![clinical.mechanicalValve,clinical.rheumaticMitralStenosis,clinical.antiphospholipidSyndrome,clinical.activeMajorBleeding,labs.activeBleeding,labs.liverDisease,labs.cirrhosis,s.severeHypersensitivity,s.hepaticCoagulopathy,s.triplePositiveAPS,s.breastfeeding].every(no))return held('Explicit negative valve, APS, active bleeding, hepatic and other safety findings are required.');
  if(clinical.pregnancy==='Yes'||(!['male','m'].includes(norm(input.patient?.sex))&&!no(clinical.pregnancy)))return held('Confirm pregnancy is absent.');
  if(!supexaVte&&age<75&&![clinical.heartFailure,clinical.hypertension,clinical.diabetes,clinical.strokeHistory].includes('Yes'))return held('Record at least one applicable NVAF risk factor for this conservative comparison.');
  const sbp=numeric(input.patient?.sbp);
  if(supexaVte){
   if(!Number.isFinite(sbp)||sbp<100||sbp>160||clinical.indication==='PE'&&(!Number.isFinite(numeric(input.patient?.heartRate))||numeric(input.patient?.heartRate)<40||numeric(input.patient?.heartRate)>=110||!Number.isFinite(numeric(clinical.oxygenSaturation))||numeric(clinical.oxygenSaturation)<90||numeric(clinical.oxygenSaturation)>100))return held('Document stable presentation measurements; unstable or uncertain PE requires urgent specialist assessment.');
  }else if(clinical.hasbledHypertension==='Yes'||(Number.isFinite(sbp)?sbp<90||sbp>160:!no(clinical.hasbledHypertension))||![clinical.hasbledRenal,clinical.hasbledLiver,clinical.hasbledStroke,clinical.hasbledBleeding,clinical.hasbledDrugs,clinical.hasbledAlcohol].every(no)||[clinical.bleedingHistory,clinical.anemia].includes('Yes'))return held('Complete AF bleeding-risk fields and resolve elevated or conflicting findings before this narrow reference comparison.');
  for(const [value,uln] of [[labs.alt,labs.altUpperLimitNormal],[labs.ast,labs.astUpperLimitNormal],[labs.bilirubin,labs.bilirubinUpperLimitNormal]]){
   if(!Number.isFinite(numeric(value))||numeric(value)<=0||!Number.isFinite(numeric(uln))||numeric(uln)<=0||numeric(value)>numeric(uln))return held('Document hepatic laboratory results within supplied reference limits.');
  }
  const base=review.ruleReview;
  const sourceOnly=new Set(['INDIA_PI_NOT_VERIFIED','DDI_INDIA_LABEL_CONFIRMATION_REQUIRED']);
  if(interaction&&documentaryComparison(base,'INDIA_SUPEXA_REDUCTION_REVIEW_REFERENCE',ingredient,'EDOXABAN_PGP_INHIBITOR')&&comparisonFlags(base,sourceOnly,['DDI_SCREENING_INCOMPLETE','DDI_INDIA_SUPEXA_REDUCTION_REVIEW_REFERENCE','DDI_EDOXABAN_PGP_INHIBITOR']))return {...held('Interaction label comparison only; DDI coverage remains incomplete and the regimen is held.'),labelComparison:{kind:'DDI_FACTOR_ONLY',text:'Supexa OD PI and patient leaflet specify 30 mg once daily with this named inhibitor; overlapping weight or renal factors do not imply another reduction. This is a label factor only, not a patient regimen.',sourceSection:'4.2, 4.5 and PIL p. 4'}};
  const emptyDocumentary=emptyDocumentaryScreen(input,source,base);
  if(emptyDocumentary||confirmedStudiedPair)sourceOnly.add('DDI_SCREENING_INCOMPLETE');
  if(confirmedStudiedPair){sourceOnly.add('DDI_INDIA93_SUPEXA_DIGOXIN');sourceOnly.add('DDI_INDIA94_STUDIED_PK_OBSERVATION');}
  if(!base||(base.ddiScreeningStatus!=='COMPLETED'&&!emptyDocumentary&&!confirmedStudiedPair)||!Array.isArray(base.flags)||!Array.isArray(base.ddiAlerts)||(!confirmedStudiedPair&&base.ddiAlerts.some(a=>a.code!=='INDIA_LABEL_CONFIRMATION_REQUIRED'))||!['INFO','REVIEW'].includes(base.clinicalStatus)||base.flags.some(f=>!f||(!['INFO','INFORMATIONAL'].includes(f.severity)&&!(f.severity==='REVIEW'&&sourceOnly.has(f.code)))||(f.clinicalSeverity!=null&&!['INFO','INFORMATIONAL'].includes(f.clinicalSeverity))))return held('Shared clinical or interaction findings remain unresolved.');
  return attachMaintenance(result('REFERENCE_REGIMEN_ONLY',preservedNvaf?'Ongoing NVAF documentary comparison only after separate higher-clearance efficacy and benefit–risk review. Not an initiation, continuation or dose-change decision; actual product and clinical regimen remain unapproved.':preservedNvafNewStart?'Clinician-selected hypothetical new-start NVAF documentary comparison after separate high-clearance efficacy, thromboembolic and bleeding risk, alternatives and monitoring review. No initiation, treatment selection or exact-product authorization.':highClearanceVte?'Clinician-reviewed ongoing VTE comparison using Supexa PI and supportive VTE evidence; high-clearance NVAF efficacy concerns are a separate indication. Main candidate remains held; actual product and clinical regimen remain unapproved.':studiedExtendedPair?'Separate clinician-reviewed extended VTE comparison with a verified single oral digoxin medicine; review recurrence, bleeding, renal function and digoxin monitoring. No DDI clearance or continued-treatment authorization.':studiedReducedPairScope?'Separate clinician-reviewed reduced-regimen comparison using Supexa renal/weight factors with a single documented digoxin medicine. Review renal function and clinically indicated digoxin monitoring; no additional reduction solely from digoxin and no stacked reductions, DDI clearance, initiation, continuation or product approval.':confirmedStudiedPair?'Separate clinician-reviewed '+(studiedVtePair?'ongoing active VTE':studiedMaintenancePair?'ongoing NVAF':'standard NVAF')+' reference with one documented oral digoxin medicine. This is not DDI clearance, initiation, switching or actual product approval. Retain clinically indicated digoxin monitoring.':'Hypothetical Supexa OD comparison using concordant PI and patient leaflet instructions only. Main candidate remains held; no actual product or regimen is approved.',{dose:crcl<=50||weight<=60?'30 mg':'60 mg',frequency:'Once daily',ruleId:preservedNvaf?'IN_SUPEXA_NVAF_PRESERVED_RENAL_MAINTENANCE_REFERENCE':preservedNvafNewStart?'IN_SUPEXA_NVAF_PRESERVED_RENAL_NEW_START_REFERENCE':highClearanceVte?'IN_SUPEXA_'+clinical.indication+'_'+(extendedVte?'EXTENDED':'CONTINUATION')+'_HIGH_CLEARANCE_REFERENCE':studiedExtendedPair?'IN_SUPEXA_'+clinical.indication+'_EXTENDED_'+studiedExtendedPair+'_STUDIED_DIGOXIN_REFERENCE':extendedVte?(crcl<=50?'IN_SUPEXA_EXTENDED_REFERENCE_RENAL105':weight<=60?'IN_SUPEXA_EXTENDED_REFERENCE_LOW_WEIGHT105':'IN_SUPEXA_EXTENDED_REFERENCE_STANDARD105'):studiedReducedPairScope?'IN_SUPEXA_'+clinical.indication+'_'+studiedReducedPairScope+'_REDUCED_STUDIED_DIGOXIN_REFERENCE':studiedVtePair?'IN_SUPEXA_'+clinical.indication+'_STUDIED_DIGOXIN_REFERENCE':supexaVte?(crcl<=50?'IN_SUPEXA_VTE_REFERENCE_RENAL':weight<=60?'IN_SUPEXA_VTE_REFERENCE_LOW_WEIGHT':'IN_SUPEXA_VTE_REFERENCE_STANDARD'):studiedMaintenancePair?'IN_SUPEXA_NVAF_MAINTENANCE_STUDIED_DIGOXIN_REFERENCE':confirmedStudiedPair?'IN_SUPEXA_NVAF_STUDIED_DIGOXIN_REFERENCE':crcl<=50?'IN_SUPEXA_NVAF_REFERENCE_RENAL':weight<=60?'IN_SUPEXA_NVAF_REFERENCE_LOW_WEIGHT':'IN_SUPEXA_NVAF_REFERENCE_STANDARD',indication:clinical.indication,treatmentPhase:extendedVte?'Extended prevention reference only':supexaVte?'Ongoing treatment reference only':'Reference only',instructions:['Verify actual marketed presentation, current label, renal monitoring and prescriber assessment. No prescription or administration order.']}));
 }
 const c=getDisplayableDoseCandidate(review);
 if(ingredientOnly&&severeReferenceApplicable&&c&&(c.dose!=='2.5 mg'||c.frequency!=='Twice daily'||clinical.indication!=='NVAF'))
  return result('SAFETY_HELD','Shared regimen does not match the limited severe-renal source overlap. Independent review required.');
 if(ingredientOnly&&['STANDARD_CONTINUATION_INGREDIENT','MODERATE_CONTINUATION_SINGLE_PAIR_INGREDIENT'].includes(rivaroxabanReviewKind)&&c&&(c.dose!=='20 mg'||c.frequency!=='Once daily'||clinical.indication!=='DVT'))return result('SAFETY_HELD','Shared regimen does not match the reviewed standard DVT continuation overlap.');
 if(ingredientOnly&&['MODERATE_EXTENDED_INGREDIENT','MODERATE_EXTENDED_SINGLE_PAIR_INGREDIENT','STANDARD_EXTENDED_SINGLE_PAIR_INGREDIENT'].includes(rivaroxabanReviewKind)&&c&&
    (c.dose!=='10 mg'||c.frequency!=='Once daily'||!['DVT','PE'].includes(clinical.indication)||clinical.treatmentPhase!=='EXTENDED'||c.treatmentPhase!=='EXTENDED'))
  return result('SAFETY_HELD','Shared regimen does not match the separately selected standard extended-prevention reference.');
 if(ingredientOnly&&rivaroxabanReviewKind==='HIGH_MODERATE_EXTENDED_INGREDIENT'&&c&&
    (c.dose!=='20 mg'||c.frequency!=='Once daily'||c.ruleId!=='RIVAROXABAN_INDIA_VTE_EXTENDED_HIGH_RISK_MODERATE_RENAL_STANDARD'||!['DVT','PE'].includes(clinical.indication)||clinical.treatmentPhase!=='EXTENDED'||c.treatmentPhase!=='EXTENDED'))
  return result('SAFETY_HELD','Shared regimen does not match the separately confirmed higher-intensity moderate-renal reference.');
 if(ingredientOnly&&rivaroxabanReviewKind==='HIGH_EXTENDED_INGREDIENT'&&c&&
    (c.dose!=='20 mg'||c.frequency!=='Once daily'||c.ruleId!=='RIVAROXABAN_INDIA_VTE_EXTENDED_HIGH_RISK'||!['DVT','PE'].includes(clinical.indication)||clinical.treatmentPhase!=='EXTENDED'))
  return result('SAFETY_HELD','Shared regimen does not match the independently reviewed higher-intensity extended-prevention option.');
 if(!c){
  const reviewIssueActions=[];
  for(const f of Array.isArray(review?.flags)?review.flags:[]){
   if(['INFO','INFORMATIONAL'].includes(norm(f?.severity).toUpperCase())&&
      (f?.clinicalSeverity==null||['INFO','INFORMATIONAL'].includes(norm(f.clinicalSeverity).toUpperCase())))continue;
   if(typeof f?.message!=='string'||!f.message.trim()||reviewIssueActions.some(a=>a.message===f.message))continue;
   reviewIssueActions.push({message:f.message,target:doseFlagCorrectionTarget(f.code)});
  }
  return {...result('SAFETY_HELD','Existing clinical rules did not establish a reference regimen. Resolve safety, DDI, renal, treatment-phase and other review findings first.'),
   reviewIssues:reviewIssueActions.map(a=>a.message),reviewIssueActions};
 }
 return result('REFERENCE_REGIMEN_ONLY','Hypothetical reference-product calculation only. Actual brand authorization, equivalence, formulation and dose deliverability are not established.',{dose:c.dose,frequency:c.frequency,ruleId:c.ruleId,indication:c.indication,treatmentPhase:c.treatmentPhase,instructions:Array.isArray(c.instructions)?c.instructions.filter(x=>typeof x==='string'):[]});
}
