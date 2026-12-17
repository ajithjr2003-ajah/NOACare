// Indian review-only evidence; not a clinical clearance or a dose modifier.
const supexa='https://zuventus.com/products/supexa-od-30-tablets';
const af=new Set(['nvaf','af','atrialfibrillation','nonvalvularaf']);
const injectables=new Set(['heparin','unfractionatedheparin','enoxaparin','dalteparin','fondaparinux']);
const oralAnticoagulants=new Set(['warfarin','apixaban','rivaroxaban','dabigatran','edoxaban']);
const cohorts={
 diltiazem:{id:'38619832',date:'2024-04-15',title:'Serious Bleeding in Patients With Atrial Fibrillation Using Diltiazem With Apixaban or Rivaroxaban',comparison:'metoprolol'},
 amiodarone:{id:'37216662',date:'2023-05-23',title:'Risk for Bleeding-Related Hospitalizations During Use of Amiodarone With Apixaban or Rivaroxaban in Patients With Atrial Fibrillation',comparison:'flecainide or sotalol'}
};
export function indiaInteraction93({drug,profile,ingredient,route,confirmed,indication,classes={}}){
 const r=typeof route==='string'?route.trim().toLowerCase():'';
 const oral=confirmed===true&&r==='oral';
 const parenteral=confirmed===true&&['intravenous','subcutaneous'].includes(r);
 const findings=[];
 const cohort=Object.hasOwn(cohorts,ingredient)?cohorts[ingredient]:null;
 if(cohort&&['apixaban','rivaroxaban'].includes(drug)&&af.has(indication)){
  findings.push({code:'INDIA93_AF_'+ingredient.toUpperCase(),severity:oral?'warning':'review',title:'Additional AF bleeding evidence',detail:`In US observational cohorts of older adults with AF, concomitant ${ingredient} was associated with more bleeding events than ${cohort.comparison}. The result is not a causal estimate for this patient.${oral?'':' Confirm actual route and exposure before applying the finding.'}`,action:'Review indication, renal function, bleeding risk and other medicines with the prescriber. No automatic dose modification or substitution.',evidence:{sourceId:'IN93-AF-'+cohort.id,region:'INTERNATIONAL',documentTitle:cohort.title,documentType:'observational_cohort',section:'Abstract, methods and results',publicationDate:cohort.date,url:'https://pubmed.ncbi.nlm.nih.gov/'+cohort.id+'/',verificationStatus:'abstract_checked',note:'Older US AF population; not Indian product authorization or a validated patient-level prediction.'}});
 }
 if(drug!=='edoxaban'||profile!=='SUPEXA_OD_INDIA_PI')return findings;
 const make=(code,title,detail,severity='review',exposure=oral)=>({code:'INDIA93_SUPEXA_'+code,title,detail:detail+(exposure?'':' Actual systemic exposure is not established for this entry.'),severity:exposure?severity:'review',action:'Reconcile the actual product, route, regimen and indication with the clinical reviewer. Keep the product-specific assessment held; no automatic dose, overlap or discontinuation order.',evidence:{sourceId:'IN93-SUPEXA-'+code,region:'INDIA',documentTitle:'Zuventus Supexa OD manufacturer information (30 mg)',documentType:'local_product_information',section:'4.3–4.5',url:supexa,verificationStatus:'manufacturer_web_content_checked',note:'Manufacturer web information; controlled PI revision and independent adjudication pending.'}});
 if(ingredient==='digoxin')findings.push(make('DIGOXIN','Supexa OD: studied pharmacokinetic pair','The manufacturer reports little change in total edoxaban exposure during the studied digoxin regimen; this observation does not clear the complete regimen.'));
 if(ingredient==='aspirin')findings.push(make('ASPIRIN','Supexa OD: aspirin exposure and duration review','The manufacturer distinguishes lower aspirin exposure from chronic higher-dose use and describes additive bleeding risk. Confirm actual dose, duration and indication; no automatic approval.','warning'));
 else if(classes.antiplatelets) findings.push(make('PLATELET','Supexa OD: platelet inhibition review','The manufacturer describes additional bleeding with concomitant platelet inhibition and limited experience with dual antiplatelet regimens.','warning'));
 if(classes.nsaids)findings.push(make('NSAID','Supexa OD: NSAID review','The manufacturer advises against chronic NSAID coadministration and describes additive bleeding risk. Review necessity and duration.','warning'));
 if(classes.ssriSnri)findings.push(make('ANTIDEPRESSANT','Supexa OD: antidepressant review','The manufacturer identifies platelet-related bleeding concerns with SSRIs and SNRIs.'));
 if(injectables.has(ingredient)||oralAnticoagulants.has(ingredient))findings.push(make('OVERLAP','Supexa OD: anticoagulant overlap review','The manufacturer restricts concurrent anticoagulants, with specified exceptions for supervised conversion and catheter patency. Confirm the actual context.','high',injectables.has(ingredient)?parenteral:oral));
 return findings;
}
