// Exact marketed-product documentary evidence. This module cannot clear a screen,
// authorize a dose, extrapolate study exposure to a patient or issue a prescription.
const docs={
 PRADAXA:{drug:'dabigatran',name:'Boehringer Ingelheim India Pradaxa',revision:'03-Jan-2020 (historical; current PI and marketing status unverified)',url:null,type:'SUPPLIED_PI',sha256:'ee0131b0a3b72adf29b58d33841e69a427abeeb43b073ff1143c0491d27ee671'},
 SANOXABAN_DOCUMENT_ONLY:{drug:'apixaban',name:'Sanofi India Sanoxaban 2.5/5 mg',revision:'Public full PI; current controlled revision and authorization unverified',url:'https://www.sanofi.com/assets/countries/india/docs/science-and-innovation/for-healthcare-professionals/product-information/pharmaceuticals/sanoxaban-pi.pdf',type:'PI'},
 AFOGATRAN:{drug:'dabigatran',name:'Torrent India AFOGATRAN',revision:'February 2026 / 03',url:'https://www.torrentpharma.com/docs/Dabigatran_PI_2dda4d0a18.pdf',type:'PI'},
 BAYER_XARELTO_INDIA:{drug:'rivaroxaban',name:'Bayer India Xarelto 15/20 mg',revision:'2024_02 (16 December 2024)',url:null,type:'SUPPLIED_PI',sha256:'e7b01d72cdb5441ecd8bb6041b765ebfe76dd6fbeb342b227864fe68d26c3cb8'},
 PFIZER_INDIA_PI:{drug:'apixaban',name:'Pfizer India Eliquis',revision:'LPDELI042025',url:'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028',type:'PI'},
 RIVAXA:{drug:'rivaroxaban',name:'Abbott Rivaxa',revision:'5.0, 30 May 2024',url:'https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf',type:'PI'},
 DABLEXA:{drug:'dabigatran',name:'Abbott Dablexa',revision:'4.0, 20 February 2024',url:'https://abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf',type:'PI'},
 SUPEXA_OD_INDIA_PI:{drug:'edoxaban',name:'Zuventus Supexa OD 30',revision:'Manufacturer web information; controlled revision not verified',url:'https://www.zuventus.com/products/supexa-od-30-tablets',type:'MANUFACTURER_WEB'}
};
const includes=(list,x)=>list.includes(x);
const ivHaemostasis=['abciximab','eptifibatide','tirofiban','alteplase','reteplase','tenecteplase','streptokinase','urokinase'];
export const indiaIvHaemostasis110=i=>ivHaemostasis.includes(i);
const strong=['ketoconazole','itraconazole','voriconazole','posaconazole','ritonavir'];
const inducers=['rifampin','carbamazepine','phenytoin','phenobarbital','stjohnswort'];
const pkApi={ketoconazole:[2,1.6],diltiazem:[1.4,1.3],naproxen:[1.5,1.6],clarithromycin:[1.6,1.3],rifampin:[.46,.58],atenolol:[.85,.82],famotidine:[1,1]};
const pkRiv={ketoconazole:[2.6,1.7],ritonavir:[2.5,1.6],clarithromycin:[1.5,1.4],erythromycin:[1.3,1.3],fluconazole:[1.4,1.3],rifampin:[.5,null]};
const pkEdo={ciclosporin:[1.73,1.74],dronedarone:[1.85,1.46],erythromycin:[1.85,1.68],ketoconazole:[1.87,1.89],quinidine:[1.77,1.85],verapamil:[1.53,1.53],amiodarone:[1.4,1.66],digoxin:[null,1.17]};
export function productDdiEvidence110({drug,profile,ingredient,route,verified,systemic,scope,crcl}={}){
 if(!Object.hasOwn(docs,profile)||docs[profile].drug!==drug||verified!==true||systemic!==true||!includes(['NVAF','VTE'],scope))return null;
 const doc=docs[profile];
 const oral=route==='oral';
 const exactIvDual=route==='intravenous'&&['PFIZER_INDIA_PI','RIVAXA','BAYER_XARELTO_INDIA'].includes(profile)&&includes(strong,ingredient);
 if(!oral&&!exactIvDual&&!(route==='intravenous'&&indiaIvHaemostasis110(ingredient))&&!(['BAYER_XARELTO_INDIA','SANOXABAN_DOCUMENT_ONLY'].includes(profile)&&route==='subcutaneous'&&ingredient==='enoxaparin'))return null;
 const make=(code,disposition,detail,section,page,observations=[])=>({version:'INDIA-PRODUCT-DDI-110',code,disposition,detail,source:{region:'INDIA',document:doc.name,revision:doc.revision,section,url:doc.url?doc.url+(page?'#page='+page:''):null,type:doc.type,...(doc.sha256?{sha256:doc.sha256}: {})},observations,independentReviewRequired:true,referenceOnly:true,actionable:false});
 if(exactIvDual)return make('INDIA_SYSTEMIC_IV_DUAL_INHIBITOR','NOT_RECOMMENDED_REVIEW','The exact product insert advises against systemic strong dual inhibition. IV exposure is systemic; do not extrapolate oral study exposure ratios or generate a dose change.','4.5',profile==='PFIZER_INDIA_PI'?9:profile==='RIVAXA'?7:1);
 const obs=(a,c,context,direction='CO_MEDICINE_ON_NOAC')=>({direction,aucRatio:a,cmaxRatio:c,context});
 const study=(map,context='Reported study mean versus comparator; not a patient-level prediction.')=>Object.hasOwn(map,ingredient)?[obs(...map[ingredient],context)]:[];
 if(profile==='PRADAXA'&&oral){
  const old=(code,disposition,detail,section,page)=>make(code,disposition,detail+' Historical 2020 India PI only; verify current controlled insert. No dose or schedule inference.',section,page);
  if(includes(['ketoconazole','dronedarone','itraconazole','ciclosporin'],ingredient))return old('PRA_HIST_CONTRA','CONTRAINDICATION_SECTION_HOLD','The contraindication section lists these systemic inhibitors; the broad inhibitor wording elsewhere does not override it.','4.3 p.7; 4.5 pp.11–12',7);
  if(includes(['rifampin','stjohnswort','carbamazepine','phenytoin'],ingredient))return old('PRA_HIST_INDUCER','AVOID_REVIEW','The archived PI discourages P-gp induction because exposure may fall.','4.5 p.12',12);
  if(includes(['verapamil','amiodarone','quinidine','clarithromycin','ticagrelor'],ingredient))return old('PRA_HIST_PGP','INDICATION_SPECIFIC_REVIEW','The archived PI describes exposure increases and indication-specific provisions; renal function, bleeding and the actual formulation must be reconciled.','4.2; 4.5 pp.11–12',11);
  if(ingredient==='digoxin')return old('PRA_HIST_DIGOXIN','STUDIED_PK_REVIEW','A small healthy-volunteer study found no material exposure change; this is not clinical clearance.','4.5 p.12',12);
  if(includes(['naproxen','ibuprofen','diclofenac'],ingredient))return old('PRA_HIST_NSAID','DOSE_DURATION_BLEEDING_REVIEW','The archived class warning describes increased bleeding with chronic NSAID use. Review actual indication and duration.','4.5 p.11',11);
  if(ingredient==='warfarin')return old('PRA_HIST_VKA','ADDITIVE_ANTICOAGULATION_REVIEW','The archived PI warns about concurrent vitamin K antagonists and haemostasis effects. Review supervised transition.','4.5 p.11',11);
 }
 if(profile==='SANOXABAN_DOCUMENT_ONLY'){
  const san=(code,disposition,detail,page,observations=[])=>make(code,disposition,detail+' Confirm current controlled product information; documentary only.','Drug interactions',page,observations);
  if(route==='subcutaneous'&&ingredient==='enoxaparin')return san('SAN_OVERLAP','ADDITIVE_ANTICOAGULATION_REVIEW','The insert reports additive anti-Xa activity; verify supervised transition and avoid unintended overlap.',9);
  if(!oral)return san('SAN_IV_HAEMOSTASIS','NOT_RECOMMENDED_REVIEW','The insert discourages coadministration with thrombolytics and certain platelet inhibitors due to bleeding.',9);
  if(includes(strong,ingredient))return san('SAN_DUAL','NOT_RECOMMENDED_REVIEW','The insert discourages systemic strong dual inhibition.',8,study(pkApi));
  if(includes(inducers,ingredient))return san('SAN_INDUCER','PHASE_DEPENDENT_REVIEW','The insert discourages use during DVT/PE treatment and describes caution for NVAF and recurrence prevention; verify actual phase.',9,study(pkApi));
  if(includes(['amiodarone','clarithromycin','diltiazem','fluconazole','naproxen','quinidine','verapamil'],ingredient))return san('SAN_NON_DUAL','NO_ROUTINE_ADJUSTMENT_SOLELY_FOR_PAIR','The insert distinguishes non-dual inhibitors from strong dual inhibition. Other risks remain; naproxen also increases bleeding risk.',8,study(pkApi));
  if(includes(['aspirin','clopidogrel','ticagrelor','ibuprofen','sertraline','duloxetine'],ingredient))return san('SAN_BLEEDING','DOSE_DURATION_BLEEDING_REVIEW','The insert describes bleeding concerns with antiplatelets, NSAIDs and SSRIs/SNRIs; class finding requires individual regimen review.',9);
  if(includes(['warfarin','acenocoumarol'],ingredient))return san('SAN_OTHER_ANTICOAGULANT','ADDITIVE_ANTICOAGULATION_REVIEW','The insert restricts other anticoagulants apart from specified clinical exceptions; verify supervised transition.',9);
  if(includes(['atenolol','famotidine'],ingredient))return san('SAN_STUDIED_PAIR','STUDIED_PK_REVIEW','The studied combination did not show a clinically meaningful PK or PD interaction; not patient clearance.',9,study(pkApi));
  if(ingredient==='digoxin')return san('SAN_DIGOXIN_DIRECTION','DIRECTIONAL_STUDY_ONLY','The study measured digoxin exposure, not unchanged apixaban exposure.',10,[obs(1,1,'Reported digoxin study.','NOAC_ON_CO_MEDICINE')]);
 }
 if(profile==='AFOGATRAN'&&oral){
  const vte=scope==='VTE'?' VTE indication wording differs between sections 4.1 and 4.2; product scope remains held.':'';
  const afo=(code,disposition,detail,page,observations=[],section='4.5')=>make(code,disposition,detail+vte,section,page,observations);
  if(includes(['ketoconazole','dronedarone','itraconazole','ciclosporin'],ingredient))return afo('AFO_CONTRAINDICATION','CONTRAINDICATION_SECTION_HOLD','Torrent lists this systemic inhibitor as contraindicated; do not substitute a reduced dose.',13,ingredient==='ketoconazole'?[obs(2.38,2.35,'Single-dose study.'),obs(2.53,2.49,'Repeated-dose study.')]:ingredient==='dronedarone'?[obs(2.4,2.3,'Repeated-dose study.'),obs(2.1,1.9,'Single-dose study.')]:[],'4.3, 4.5');
  if(includes(['tacrolimus','ritonavir'],ingredient))return afo('AFO_NOT_RECOMMENDED','NOT_RECOMMENDED_REVIEW','Torrent discourages this combination; limited or absent clinical coadministration studies.',ingredient==='tacrolimus'?13:15);
  if(includes(['rifampin','stjohnswort','carbamazepine','phenytoin'],ingredient))return afo('AFO_INDUCER','AVOID_REVIEW','P-gp induction can lower exposure; do not compensate by increasing the dose.',15,ingredient==='rifampin'?[obs(.33,.345,'Reported mean after pretreatment with rifampicin.')]:[]);
  if(ingredient==='verapamil')return afo('AFO_VERAPAMIL','REDUCTION_PROVISION_REVIEW_ONLY','Label has a reduction provision; formulation and timing matter. Study observations do not establish a safe alternative schedule.',13,[obs(2.5,2.8,'Immediate-release first-dose study.'),obs(1.7,1.9,'Extended-release study.'),obs(1.5,1.6,'Repeated-dose study.'),obs(1.2,1.1,'Separate later-administration study.')],'4.2, 4.5');
  if(includes(['amiodarone','quinidine'],ingredient))return afo('AFO_NON_REDUCTION','NO_ROUTINE_ADJUSTMENT_SOLELY_FOR_PAIR','Label does not require adjustment solely for this pair; renal function, other bleeding factors and persistent exposure require review.',14,ingredient==='amiodarone'?[obs(1.6,1.5,'Single-dose amiodarone study; interaction may persist after withdrawal.')]:[obs(1.53,1.56,'Steady-state dabigatran study.')],'4.2, 4.5');
  if(ingredient==='clarithromycin')return afo('AFO_CLARITHROMYCIN','HIGH_RISK_PATIENT_REVIEW','Assess renal function and bleeding susceptibility; healthy-volunteer observations are not clearance.',14,[obs(1.19,1.15,'Healthy-volunteer study.')]);
  if(ingredient==='ticagrelor')return afo('AFO_TICAGRELOR','DOSE_DURATION_BLEEDING_REVIEW','Separate loading and maintenance studies show increased exposure; assess antiplatelet indication and bleeding.',14,[obs(1.73,1.95,'Single-dose concomitant loading study.'),obs(1.26,1.29,'Maintenance steady-state study.')]);
  if(ingredient==='posaconazole')return afo('AFO_POSACONAZOLE','HIGH_RISK_PATIENT_REVIEW','Label cautions about P-gp inhibition without a clinical coadministration study.',15);
  if(ingredient==='digoxin')return afo('AFO_DIGOXIN','STUDIED_PK_REVIEW','Healthy-volunteer study reported no clinically relevant change in dabigatran exposure or change in digoxin; not a clinical safety conclusion.',15);
 }
 if(profile==='BAYER_XARELTO_INDIA'){
  const bay=(code,disposition,detail,observations=[])=>make(code,disposition,detail,'4.5, p. 1',1,observations);
  if(route==='subcutaneous'&&ingredient==='enoxaparin')return bay('BAYER_ENOXAPARIN','ADDITIVE_ANTICOAGULATION_REVIEW','Additive anti-factor Xa effect despite unchanged rivaroxaban pharmacokinetics. Confirm supervised transition and avoid unintended overlap.');
  if(oral){
   if(includes(strong,ingredient))return bay('BAYER_DUAL_INHIBITOR','NOT_RECOMMENDED_REVIEW','Bayer discourages systemic azole/HIV protease inhibitor combinations; no dose inference.',study(pkRiv));
   if(includes(inducers,ingredient))return bay('BAYER_INDUCER','REDUCED_EXPOSURE_REVIEW','This supplied Bayer insert specifies caution with strong CYP3A4 inducers. Do not import a different brand’s wording or increase the dose.',study(pkRiv));
   if(ingredient==='erythromycin')return bay('BAYER_ERYTHROMYCIN','RENAL_ADDITIVE_REVIEW','Renal and inhibitor effects may combine. The renal studies use different comparators; do not multiply ratios.',[...study(pkRiv,'General study result.'),obs(1.8,1.6,'Mild renal impairment with erythromycin versus normal renal function without co-medication.'),obs(2,1.6,'Moderate renal impairment with erythromycin versus normal renal function without co-medication.')]);
   if(includes(['clarithromycin','fluconazole'],ingredient))return bay('BAYER_INHIBITOR','HIGH_RISK_PATIENT_REVIEW','Study mean changes are described in this insert; individual renal and bleeding risks still require review.',study(pkRiv));
   if(ingredient==='warfarin')return bay('BAYER_VKA_INR','ADDITIVE_ANTICOAGULATION_REVIEW','Transition may distort INR; unchanged pharmacokinetics does not imply safe overlap. Verify submitted timing and INR interpretation with clinician.');
   if(includes(['clopidogrel','naproxen','aspirin'],ingredient))return bay('BAYER_PLATELET_BLEEDING','DOSE_DURATION_BLEEDING_REVIEW','Study findings do not eliminate individual haemostasis and bleeding risk. Review indication and intended duration.');
   if(includes(['midazolam','digoxin','atorvastatin','omeprazole','ranitidine'],ingredient))return bay('BAYER_STUDIED_PAIR','STUDIED_PK_REVIEW','The supplied insert describes studied pharmacokinetic findings without clinically significant change; no clearance inferred.');
  }
 }
 if(profile==='PFIZER_INDIA_PI'){
  if(!oral)return make('API_IV_HAEMOSTASIS','NOT_RECOMMENDED_REVIEW','IV haemostasis-altering medicine requires urgent clinical context review; limited coadministration experience and bleeding concerns.','4.5',10);
  if(includes(strong,ingredient))return make('API_DUAL_INHIBITOR','NOT_RECOMMENDED_REVIEW','Systemic dual inhibition: Indian PI advises against the combination.','4.5',9,study(pkApi));
  if(includes(inducers,ingredient))return make('API_INDUCER_PHASE','PHASE_DEPENDENT_REVIEW','Acute VTE treatment is discouraged with strong induction; NVAF and recurrence prevention have caution wording. Confirm actual treatment phase.','4.5',9,study(pkApi));
  if(includes(['amiodarone','clarithromycin','diltiazem','fluconazole','naproxen','quinidine','verapamil'],ingredient))return make('API_NON_DUAL','NO_ROUTINE_ADJUSTMENT_SOLELY_FOR_PAIR','The PI does not require a change solely for this inhibitor mechanism. Assess bleeding and all other eligibility factors; NSAIDs have separate bleeding risk.','4.5',9,study(pkApi));
  if(includes(['atenolol','famotidine'],ingredient))return make('API_STUDIED_PAIR','STUDIED_PK_REVIEW','The PI reports no material clinical interaction for the studied combination.','4.5',10,study(pkApi));
  if(ingredient==='digoxin')return make('API_DIGOXIN_DIRECTION','DIRECTIONAL_STUDY_ONLY','The reported study measured digoxin exposure, not proof of unchanged apixaban exposure.','4.5',11,[obs(1,1,'No effect reported on digoxin AUC or peak.','NOAC_ON_CO_MEDICINE')]);
  if(ingredient==='activatedcharcoal')return make('API_CHARCOAL','REDUCED_EXPOSURE_REVIEW','Charcoal can reduce apixaban exposure; review administration context with the clinical team.','4.5',11);
 }
 if(profile==='RIVAXA'&&oral){
  if(includes(strong,ingredient))return make('RIV_DUAL_INHIBITOR','NOT_RECOMMENDED_REVIEW','Systemic dual inhibition is not recommended in the PI.','4.5',7,study(pkRiv));
  if(ingredient==='dronedarone')return make('RIV_DRONEDARONE','AVOID_REVIEW','PI advises avoidance given limited clinical information.','4.5',7);
  if(includes(inducers,ingredient))return make('RIV_INDUCER','AVOID_UNLESS_CLOSE_REVIEW','Induction may compromise exposure; PI specifies avoidance unless closely monitored for thrombosis.','4.5',8,study(pkRiv));
  if(ingredient==='erythromycin')return make('RIV_ERYTHROMYCIN','RENAL_ADDITIVE_REVIEW','Renal impairment and erythromycin may add to exposure. Values below have different study comparators; do not multiply them.', '4.5',7,[...study(pkRiv,'General study result.'),obs(1.8,1.6,'Mild renal impairment with erythromycin versus normal renal function.'),obs(2,1.6,'Moderate renal impairment with erythromycin versus normal renal function.')]);
  if(includes(['clarithromycin','fluconazole'],ingredient))return make('RIV_INHIBITOR','HIGH_RISK_PATIENT_REVIEW','The PI highlights potentially important exposure effects in high-risk patients.','4.5',7,study(pkRiv));
  if(includes(['midazolam','digoxin','atorvastatin','omeprazole'],ingredient))return make('RIV_STUDIED_PAIR','STUDIED_PK_REVIEW','The reported coadministration did not show a clinically significant interaction; actual regimen and context still require review.','4.5',8);
 }
 if(profile==='DABLEXA'&&oral){
  if(includes(['ketoconazole','dronedarone','itraconazole','ciclosporin'],ingredient))return make('DAB_CONTRAINDICATION','CONTRAINDICATION_SECTION_HOLD','Section 4.3 names this systemic inhibitor. Other sections have inconsistent provisions for some agents; do not select a reduced dose.','4.3, 4.5',4);
  if(ingredient==='rifampin')return make('DAB_INDUCER','AVOID_REVIEW','P-gp induction reduces dabigatran exposure.','4.5',6);
  if(includes(['verapamil','amiodarone','quinidine','clarithromycin','ticagrelor'],ingredient)){
   const renal=typeof crcl==='number'&&Number.isFinite(crcl)&&crcl>0;
   const hold=!renal||crcl<=30||(scope==='VTE'&&crcl<50);
   return make('DAB_PGP_RENAL',hold?'RENAL_RESTRICTION_HOLD':scope==='VTE'?'VTE_WORDING_HOLD':'INDICATION_SPECIFIC_REVIEW',scope==='VTE'?'Section 4.6 contains an incomplete broad VTE avoidance sentence alongside the renal-specific language in section 4.5. Reconcile even above the printed renal threshold.':'Named inhibitor provisions must be reconciled with renal contraindications; no dose inference.','4.3, 4.5–4.6',6);
  }
  if(includes(['atorvastatin','digoxin','diclofenac'],ingredient))return make('DAB_STUDIED_PK','STUDIED_PK_REVIEW','Healthy-volunteer PK study found no interaction; this does not exclude NSAID-related bleeding or authorize the product.','5.3',19);
 }
 if(profile==='SUPEXA_OD_INDIA_PI'){
  if(!oral)return make('EDO_IV_HAEMOSTASIS','BLEEDING_REVIEW','Manufacturer notes limited experience with fibrinolysis and additional bleeding with haemostasis-altering drugs.','4.4–4.5',null);
  if(ingredient==='ritonavir')return make('EDO_HIV_WORDING','CONFLICTING_MANUFACTURER_WORDING_HOLD','The website lists HIV protease inhibitors in reduction criteria but also describes unstudied use. Obtain controlled PI clarification.','4.2, 4.5',null);
  if(includes(['ciclosporin','dronedarone','erythromycin','ketoconazole','azithromycin','clarithromycin','itraconazole','diltiazem'],ingredient))return make('EDO_INHIBITOR','REDUCTION_PROVISION_REVIEW_ONLY','Manufacturer reduction criteria require controlled-product adjudication; no dose selected and no stacking of reductions.','4.2, 4.5',null,study(pkEdo));
  if(includes(['quinidine','verapamil','amiodarone'],ingredient))return make('EDO_NON_REDUCTION','NO_ROUTINE_ADJUSTMENT_SOLELY_FOR_PAIR','Manufacturer distinguishes these inhibitors from its reduction list. Other patient factors and controlled PI still require review.','4.5',null,study(pkEdo));
  if(includes(inducers,ingredient))return make('EDO_INDUCER','REDUCED_EXPOSURE_REVIEW','Manufacturer cautions about P-gp induction and possible lower anticoagulant exposure.','4.5',null);
  if(ingredient==='digoxin')return make('EDO_DIGOXIN_DIRECTION','DIRECTIONAL_STUDY_ONLY','Separate effects on each drug are reported. The website wording about digoxin AUC varies, so no reverse AUC value is encoded.','4.5',null,[...study(pkEdo),obs(null,1.28,'Reported digoxin peak change.','NOAC_ON_CO_MEDICINE')]);
  if(ingredient==='aspirin')return make('EDO_ASPIRIN','DOSE_DURATION_BLEEDING_REVIEW','Manufacturer distinguishes lower aspirin exposure from chronic higher exposure and describes bleeding risk. Verify actual dose and indication; no approval inferred.','4.5',null);
  if(ingredient==='naproxen')return make('EDO_NAPROXEN','BLEEDING_DESPITE_PK_REVIEW','Reported edoxaban exposure was unchanged despite bleeding-time effects; chronic NSAID coadministration is discouraged.','4.5',null,[obs(1,1,'No effect reported on edoxaban exposure in the studied pair.')]);
 }
 return null;
}
