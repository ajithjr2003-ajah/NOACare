import {productDdiEvidence110,indiaIvHaemostasis110} from './indiaProductDdi110.mjs';
import {canonicalInteractionIngredient, classifyInteractionIngredient} from './interactionKnowledgeBase.js';
// Management checklist is additional to (never a substitute for) the Indian
// product screen. Foreign label statements are explicitly reference-only.
const FDA={apixaban:['Eliquis','7.1–7.3','7be1f4c1-bb2f-4ded-ae9a-515d2a22f93e'],rivaroxaban:['Xarelto','7.2–7.4','d0e105f6-28f3-45ee-83bd-7d458835242b'],dabigatran:['Pradaxa','2.4, 7.1–7.2','ba74e3cd-b06f-4145-b284-5fd6b84ff3c9'],edoxaban:['Savaysa','7.1–7.3','e77d3400-56ad-11e3-949a-0800200c9a66']};
const has=(list,x)=>list.includes(x);
const inducers=['rifampin','carbamazepine','phenytoin','stjohnswort'];
const dual=['ketoconazole','itraconazole','ritonavir'];
const dabPgp=['dronedarone','ketoconazole','verapamil','amiodarone','quinidine','clarithromycin','ticagrelor'];
const renalValid=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
export function foreignDdi106(drug,ingredient,route,crcl,scope){
 if(route!=='oral'||!Object.hasOwn(FDA,drug)||!has(['NVAF','VTE'],scope))return null;
 const [product,section,id]=FDA[drug];
 const reference=(code,statement)=>({code,statement,region:'USA',document:`FDA ${product} prescribing information`,section,url:`https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${id}`,referenceOnly:true});
 const renal=renalValid(crcl);
 if(drug==='apixaban'){
  if(has(dual,ingredient))return reference('US_APIXABAN_DOSE_DEPENDENT','US label distinguishes existing 2.5 mg twice-daily therapy (avoid) from higher labeled doses (dose reduction provision). Do not apply this as an Indian dose change.');
  if(ingredient==='clarithromycin')return reference('US_CLARITHROMYCIN_EXCEPTION','US label specifies no routine adjustment solely for clarithromycin; review all other risks.');
  if(has(inducers,ingredient))return reference('US_AVOID_INDUCER','US label advises avoiding combined strong induction because exposure may decrease.');
 }
 if(drug==='rivaroxaban'){
  if(has(dual,ingredient)||has(inducers,ingredient))return reference('US_AVOID_COMBINATION','US label advises avoiding combined strong inhibitor or inducer exposure.');
  if(ingredient==='clarithromycin')return reference('US_CLARITHROMYCIN_EXCEPTION','US label describes a specific clarithromycin exception; do not extrapolate to other macrolides.');
  if(ingredient==='erythromycin')return reference(!renal?'US_RENAL_REQUIRED':crcl>=15&&crcl<80?'US_AVOID_UNLESS_BENEFIT':'US_OUTSIDE_SPECIFIED_BAND',!renal?'Obtain valid CrCl to interpret the US erythromycin provision.':crcl>=15&&crcl<80?'US label advises against combined use unless benefit justifies risk in CrCl 15 to below 80 mL/min.':'Outside the specified US interaction renal band; this does not establish eligibility or safety.');
 }
 if(drug==='dabigatran'){
  if(ingredient==='rifampin')return reference('US_AVOID_INDUCER','US label generally advises avoiding rifampin because dabigatran exposure decreases.');
  if(has(dabPgp,ingredient)){
   if(!renal)return reference('US_RENAL_REQUIRED','Obtain valid CrCl before interpreting the US P-gp inhibitor provision.');
   if(scope==='VTE'&&crcl<=30)return reference('US_VTE_NO_REGIMEN','US adult VTE labeling does not provide a regimen in this renal range.');
   if(scope==='VTE'&&crcl<50)return reference('US_VTE_AVOID_PGP','US adult VTE label advises avoiding concomitant P-gp inhibition below CrCl 50 mL/min.');
   if(scope==='NVAF'&&crcl<=30)return reference('US_NVAF_RENAL_HOLD','US NVAF label advises avoidance with P-gp inhibition in severe renal impairment; the exact boundary requires review.');
   if(scope==='NVAF'&&crcl<=50&&has(['dronedarone','ketoconazole'],ingredient))return reference('US_NVAF_REDUCTION_REFERENCE','US NVAF label has a specific reduced-dose provision for these inhibitors in moderate renal impairment; do not import it into Indian prescribing.');
   return reference('US_PGP_CONTEXT','Review the indication-specific US P-gp instructions; no Indian clearance or dose inference.');
  }
 }
 if(drug==='edoxaban'){
  if(ingredient==='rifampin')return reference('US_AVOID_INDUCER','US label advises avoiding rifampin.');
  if(has(['verapamil','quinidine','dronedarone','erythromycin','ketoconazole','clarithromycin'],ingredient))return reference(scope==='NVAF'?'US_NVAF_NO_PGP_REDUCTION':'US_VTE_PGP_REVIEW',scope==='NVAF'?'US NVAF label does not recommend a reduction solely for P-gp inhibition. This differs from some Indian product provisions.':'US VTE label has specific P-gp inhibitor reduction criteria; check the actual agent and treatment context.');
 }
 return null;
}
const rank={info:0,review:1,warning:2,high:3,block:4,critical:5};
export function buildIndiaDdiManagement106({drug,profile,scope,crcl,entries,alerts,coverageIssues}){
 const rows=entries.map(entry=>{
  const ingredient=canonicalInteractionIngredient(entry.name), c=classifyInteractionIngredient(entry.name);
  const relevant=alerts.filter(a=>canonicalInteractionIngredient(a.medicine||'')===ingredient);
  const indian=relevant.filter(a=>a.evidenceRefs?.some(e=>e.region==='INDIA'&&e.verificationStatus==='primary_label_checked')).map(a=>({code:a.code,disposition:a.labelDisposition??'DOCUMENTARY_REVIEW',finding:a.explanation,management:a.action,sources:a.evidenceRefs.filter(e=>e.region==='INDIA'&&e.verificationStatus==='primary_label_checked')}));
  const systemic=entry.verified&&entry.systemic;
  const risks=[];if(systemic){if(indiaIvHaemostasis110(ingredient))risks.push('ADDITIVE_BLEEDING');if(c.anticoagulants||ingredient==='acenocoumarol'||ingredient==='unfractionatedheparin')risks.push('ANTICOAGULANT_OVERLAP');if(c.antiplatelets||c.nsaids||c.ssriSnri)risks.push('ADDITIVE_BLEEDING');if(c.strongDualInhibitors||c.pgpInhibitors)risks.push('INCREASED_EXPOSURE_POSSIBLE');if(c.strongDualInducers)risks.push('REDUCED_EXPOSURE_POSSIBLE');}
  const foreign=systemic?foreignDdi106(drug,ingredient,entry.route,crcl,scope):null;
  const urgent=systemic&&(indiaIvHaemostasis110(ingredient)||risks.includes('ANTICOAGULANT_OVERLAP')||relevant.some(a=>(rank[a.severity]??1)>=3)||['US_AVOID_COMBINATION','US_AVOID_INDUCER','US_AVOID_UNLESS_BENEFIT','US_VTE_AVOID_PGP','US_VTE_NO_REGIMEN','US_NVAF_RENAL_HOLD'].includes(foreign?.code));
  const productEvidence110=productDdiEvidence110({drug,profile,ingredient,route:entry.route,verified:entry.verified,systemic,scope,crcl});
  const exactNew=['AFOGATRAN','BAYER_XARELTO_INDIA','PRADAXA','SANOXABAN_DOCUMENT_ONLY'].includes(profile)&&productEvidence110;
  const exactUrgent=exactNew&&['CONTRAINDICATION_SECTION_HOLD','NOT_RECOMMENDED_REVIEW','AVOID_REVIEW','ADDITIVE_ANTICOAGULATION_REVIEW'].includes(productEvidence110.disposition);
  const actions=[];
  if(exactNew)actions.push('Review the exact Indian product finding below; do not infer clinical clearance, dose change or safe administration timing from study observations.');
  if(!systemic)actions.push('Verify active ingredient, formulation and actual systemic exposure before interpreting the interaction.');
  if(risks.includes('ANTICOAGULANT_OVERLAP'))actions.push('Reconcile last and next administrations and documented transition protocol; obtain immediate prescriber review of unintended overlap.');
  if(risks.includes('ADDITIVE_BLEEDING'))actions.push('Review indication, intended duration, bleeding symptoms and hemoglobin; assess renal function when NSAIDs are involved.');
  if(risks.includes('INCREASED_EXPOSURE_POSSIBLE'))actions.push('Review inhibitor exposure, current renal/hepatic function and other bleeding-risk medicines with prescriber.');
  if(risks.includes('REDUCED_EXPOSURE_POSSIBLE'))actions.push('Review loss of anticoagulant effect, adherence and alternatives with prescriber; do not compensate by increasing the dose.');
  if(!actions.length)actions.push('Verify the actual product and an up-to-date interaction reference; absence of a configured finding is not clearance.');
  return {name:entry.name,ingredient,medicationIndex:entry.medicationIndex,route:entry.route,systemicExposureConfirmed:systemic,priority:!systemic?'RECONCILE_EXPOSURE':(urgent||exactUrgent)?'HIGH_PRIORITY_REVIEW':exactNew||relevant.some(a=>(rank[a.severity]??1)>0)||foreign?'CLINICAL_REVIEW':'VERIFY_REFERENCE',risks,indianFindings:indian,foreignReference:foreign,productEvidence110,actions,alertCodes:[...new Set(relevant.map(a=>a.code))]};
 });
 const active=rows.filter(r=>r.systemicExposureConfirmed);const unique=kind=>[...new Set(active.filter(r=>r.risks.includes(kind)).map(r=>r.ingredient))];
 const groups={overlap:unique('ANTICOAGULANT_OVERLAP'),bleeding:unique('ADDITIVE_BLEEDING'),inhibitors:unique('INCREASED_EXPOSURE_POSSIBLE'),inducers:unique('REDUCED_EXPOSURE_POSSIBLE')};
 const combined=[];if(groups.bleeding.length+groups.overlap.length>=2)combined.push('Multiple antithrombotic/bleeding contributors: review combined regimen rather than individual pairs alone.');
 if(groups.inhibitors.length&&groups.inducers.length)combined.push('Inhibitor and inducer signals coexist; do not assume they cancel each other.');
 if(groups.inhibitors.length>=2)combined.push('Multiple inhibitor signals: do not stack dose reductions.');
 if(groups.inhibitors.length&&groups.bleeding.length)combined.push('Exposure-increase and additive bleeding signals coexist.');
 return {version:'INDIA-DDI-106',drug,profile:profile??null,scope,crcl,rows,groups,combined,coverageIssues:[...coverageIssues],requiresClinicianApproval:true,actionable:false,clinicalClearance:false};
}
