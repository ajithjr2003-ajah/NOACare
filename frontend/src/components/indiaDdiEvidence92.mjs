// Synthetic/review-only findings: no product authorization or dose adjustment.
// Dablexa section 4.3 conflicts with 4.2/4.5; retain the hold in every branch.
const url='https://abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf';
const conflict=new Set(['ketoconazole','ciclosporin','itraconazole','dronedarone']);
const inhibitor=new Set(['verapamil','amiodarone','quinidine','clarithromycin','ticagrelor']);
const parenteral=new Set(['heparin','unfractionatedheparin','enoxaparin','dalteparin','fondaparinux']);
const anticoagulants=new Set(['warfarin','apixaban','rivaroxaban','edoxaban','dabigatran',...parenteral]);
const oralOrSystemic=new Set(['oral','intravenous','subcutaneous','intramuscular']);
export function dablexaInteraction92({drug,profile,ingredient,route,confirmed,crcl,indication}){
 if(drug!=='dabigatran'||profile!=='DABLEXA')return null;
 const normalized=typeof route==='string'?route.trim().toLowerCase():'';
 const systemic=confirmed===true&&oralOrSystemic.has(normalized)&&!(parenteral.has(ingredient)&&normalized==='oral');
 const renal=typeof crcl==='number'&&Number.isFinite(crcl)&&crcl>0?crcl:null;
 const nvaf=['nvaf','af','atrialfibrillation','nonvalvularaf'].includes(indication);
 const vte=['dvt','pe','vte','dvtpe'].includes(indication);
 const hip=['hip','hipreplacement','hipreplacementprophylaxis'].includes(indication);
 const finding=(code,priority,detail,section,page)=>({code,severity:systemic?priority:'review',detail:detail+(systemic?'':' Exposure not established; reconcile route and formulation.'),action:'Keep the product-specific assessment on hold. Verify the current controlled insert, indication, renal function and regimen with the clinical reviewer. No automatic dose, substitution or switch.',evidence:{sourceId:'IN-DABLEXA-2024-'+code,region:'INDIA',documentTitle:'Abbott Dablexa PI',documentType:'local_product_information',version:'4.0, 20 February 2024',section,url:url+'#page='+page,verificationStatus:'primary_label_checked',note:'Documentary review only; independent adjudication required.'}});
 if(conflict.has(ingredient))return finding('CONTRAINDICATION_CONFLICT','high',['ketoconazole','dronedarone'].includes(ingredient)?'The contraindications list this inhibitor, but other sections describe differing coadministration instructions. Do not resolve the discrepancy by applying a reduced dose.':'The contraindications list this inhibitor. Do not extrapolate dosing provisions for other inhibitors.','4.3 and 4.5, PDF pp. 4, 6',4);
 if(inhibitor.has(ingredient)){
  const limited=renal===null||(!nvaf&&!vte&&!hip);
  const caution=renal!==null&&((nvaf&&renal<=30)||((vte||hip)&&renal<50));
  return finding('PGP_RENAL_REVIEW',caution?'high':'review',limited?'Indication or renal function is not established for interpreting the inhibitor provisions.':caution?'The renal/indication provisions describe avoidance with P-gp inhibitors in this band; the insert also has conflicting renal instructions.':'The insert discusses this named inhibitor; the renal and indication provisions still require reconciliation. No dose inference.','4.2, 4.3 and 4.5, PDF pp. 2–4, 6',6);
 }
 if(ingredient==='rifampin')return finding('INDUCER','high','The insert identifies reduced dabigatran exposure with rifampin; review the possibility of inadequate anticoagulation.','4.4 and 4.5, PDF pp. 5–6',6);
 if(anticoagulants.has(ingredient))return finding('OVERLAP','high','The insert restricts concurrent anticoagulation, with defined switching and catheter exceptions. Check the actual context; this is not a transition order.','4.3, PDF p. 4',4);
 return null;
}
// International observational evidence supplements, never overrides Indian product information.
export function indiaBleedingStudy92(indication,group){
 if(!['nvaf','af','atrialfibrillation','nonvalvularaf'].includes(indication)||!['antiplatelets','nsaids','ssriSnri'].includes(group))return [];
 const evidence=[{sourceId:'IN92-PD-DDI-37930588',region:'INTERNATIONAL',documentTitle:'Pharmacodynamic Drug-Drug Interactions and Bleeding Outcomes in Patients with AF Using NOACs: a Nationwide Cohort Study',documentType:'observational_cohort',section:'Abstract, results',publicationDate:'2024',url:'https://pubmed.ncbi.nlm.nih.gov/37930588/',verificationStatus:'abstract_checked',note:'Association, not a causal patient-specific estimate, dosing rule or Indian authorization.'}];
 if(group==='nsaids')evidence.push({sourceId:'IN92-NSAID-40833918',region:'INTERNATIONAL',documentTitle:'Bleeding risk using NSAIDs in anticoagulated patients with AF: nationwide cohort study',documentType:'observational_cohort',section:'Abstract',publicationDate:'2025',url:'https://pubmed.ncbi.nlm.nih.gov/40833918/',verificationStatus:'abstract_checked',note:'Supports review of concomitant NSAID exposure; not a dosing rule.'});
 return evidence;
}

// Both Indian inserts report healthy-volunteer pharmacokinetic observations.
// The findings are not clinical outcome studies or product authorization.
export function dabigatranStudiedPairEvidence({drug,ingredient,medication,indication}){
 if(drug!=='dabigatran'||!['atorvastatin','digoxin'].includes(ingredient)||
    !['nvaf','af','atrialfibrillation','nonvalvularaf','dvt','pe','vte','dvtpe'].includes(indication)||
    !medication||typeof medication!=='object'||Array.isArray(medication)||
    medication.routeConfirmed!==true||typeof medication.route!=='string'||medication.route.trim().toLowerCase()!=='oral'||
    medication.ingredientResolutionStatus!=='resolved'||!Array.isArray(medication.ingredients)||medication.ingredients.length!==1)return null;
 const norm=v=>typeof v==='string'?v.trim().toLowerCase():'';
 const member=medication.ingredients[0];
 const fields=typeof member==='string'?[member]:[member?.name,member?.genericName,member?.ingredient].filter(v=>v!=null&&v!=='');
 if(!fields.length||fields.some(v=>norm(v)!==ingredient)||norm(medication.genericName)!==ingredient||
    [medication.activeIngredient,medication.active_ingredient,medication.ingredient].some(v=>v!=null&&v!==''&&norm(v)!==ingredient))return null;
 return {
  detail:'Abbott Dablexa and Torrent AFOGATRAN describe healthy-volunteer studies without a material pharmacokinetic interaction for this pair. This does not establish patient-specific safety or dosing.',
  action:'Review actual product, indication, renal function, all medicines and bleeding risk.'+(ingredient==='digoxin'?' Retain clinically indicated digoxin monitoring.':'')+' No automatic dose change, interaction clearance or switching.',
  evidence:[
   {sourceId:'IN-DABLEXA-2024-PK-'+ingredient,region:'INDIA',documentTitle:'Abbott Dablexa PI',documentType:'local_product_information',version:'4.0, 20 February 2024',section:'5.3, PDF p. 19',url:url+'#page=19',verificationStatus:'primary_label_checked',note:'Healthy-volunteer PK observation only.'},
   {sourceId:'IN-AFOGATRAN-2026-PK-'+ingredient,region:'INDIA',documentTitle:'Torrent AFOGATRAN PI',documentType:'local_product_information',version:'February 2026 / 03',section:ingredient==='digoxin'?'4.5 and 5.3, PDF pp. 15, 40':'5.3, PDF p. 40',url:'https://www.torrentpharma.com/docs/Dabigatran_PI_2dda4d0a18.pdf#page=40',verificationStatus:'primary_label_checked',note:'Healthy-volunteer PK observation only; no Indian product authorization or clinical clearance.'}
  ]
 };
}
