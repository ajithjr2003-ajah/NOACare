// Supplementary evidence, not a local label disposition or clearance.
// Exact ingredients only. A named review source may explicitly have no pair data.
const drugs=['dabigatran','rivaroxaban','apixaban','edoxaban'];
const ferri={sourceId:'IN94-FERRI-2022',region:'INTERNATIONAL',documentTitle:'Ferri et al. Drug-Drug Interactions of Direct Oral Anticoagulants (DOACs): From Pharmacological to Clinical Practice',documentType:'peer_reviewed_review',publicationDate:'2022-05-24',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC9229376/',verificationStatus:'review_table_checked'};
const ehra={sourceId:'IN94-EHRA-2021',region:'INTERNATIONAL',documentTitle:'2021 EHRA Practical Guide on NOACs in AF',documentType:'professional_practical_guide',publicationDate:'2021',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC11636576/',verificationStatus:'guideline_section_checked'};
const make=(section,kind,detail,src=ferri)=>({section,kind,detail,src});
const pk=(section,detail)=>make(section,'EXPOSURE_SIGNAL',detail);
const gap=(section,detail)=>make(section,'PAIR_DATA_GAP',detail);
const study=(section,detail)=>make(section,'STUDIED_PK_OBSERVATION',detail);
const pd=(section,detail)=>make(section,'ADDITIVE_BLEEDING_SIGNAL',detail,ehra);
const entries=new Map();
function put(names,values){for(const name of names)entries.set(name,values);}
function all(value){return drugs.map(()=>value);}
put(['digoxin'],all(study('Table 3','Review summarizes no material exposure interaction in the studied pairs.')));
put(['atenolol'],[gap('Table 3','Pair-specific PK data not supplied in this review.'),gap('Table 3','Pair-specific PK data not supplied in this review.'),study('Table 3','Review reports unchanged apixaban exposure.'),gap('Table 3','Pair-specific PK data not supplied in this review.')]);
put(['atorvastatin'],[study('Table 7; section 7','Studies summarized did not find a meaningful dabigatran PK interaction.'),study('Table 7','Review reports little effect on rivaroxaban exposure.'),gap('Table 7','No apixaban pair data in this table.'),study('Table 7; section 7','Review reports minimal change in edoxaban exposure.')]);
put(['amiodarone','dronedarone','verapamil','quinidine'],all(pk('Table 3','P-gp interaction evidence varies by anticoagulant; assess increased exposure and renal function.')));
put(['diltiazem'],[pk('Table 3','Possible increased exposure.'),pk('Table 3','Possible increased exposure.'),pk('Table 3','Increased exposure reported.'),make('Table 3','PREDICTED_ONLY','No substantial exposure effect predicted; not a demonstrated negative interaction.')]);
put(['erythromycin','clarithromycin'],all(pk('Table 8','Macrolide inhibition may increase exposure; observed and predicted effects differ by drug.')));
put(['ketoconazole','itraconazole'],all(pk('Table 8','Systemic azole inhibition increases exposure; check restrictions before any regimen review.')));
put(['fluconazole'],[make('Table 8','PREDICTED_ONLY','Increased exposure predicted.'),pk('Table 8','Increased rivaroxaban exposure reported.'),make('Table 8','PREDICTED_ONLY','Increased exposure predicted.'),gap('Table 8','No edoxaban pair data in this table.')]);
put(['rifampin','rifampicin'],all(pk('Table 8','Induction can lower parent-drug exposure; effects on edoxaban metabolites complicate interpretation.')));
put(['carbamazepine','phenytoin'],all(pk('Table 11','Enzyme/transporter induction may lower exposure; some estimates are predictions.')));
put(['ciclosporin','cyclosporine'],[pk('Section 10','P-gp inhibition is a concern with dabigatran.'),pk('Section 10','Increased rivaroxaban exposure reported in volunteers.'),study('Section 10','Small PK effect reported in volunteers; transplant context requires review.'),pk('Section 10','Increased edoxaban exposure reported.')]);
put(['ritonavir'],all(pk('Section 12; Table 12','Protease-inhibitor regimens can alter exposure; the full antiviral combination matters.')));
put(['aspirin','clopidogrel','ticagrelor','naproxen','ibuprofen','warfarin','acenocoumarol','enoxaparin','dalteparin','fondaparinux','heparin'],all(pd('Pharmacodynamic interactions','Concurrent antithrombotic or NSAID exposure can increase bleeding; verify indication and supervised exceptions.')));
put(['sertraline'],all(make('Section 6; Table 6','ADDITIVE_BLEEDING_SIGNAL','SSRI-related platelet effects warrant bleeding review.')));
put(['duloxetine'],all(make('Section 6; Table 6','CLASS_CONTEXT','Antidepressant interactions warrant assessment; no pair-specific effect inferred for duloxetine.')));
put(['omeprazole','famotidine'],[make('Food intake, antacids, and nasogastric tube administration','CLASS_CONTEXT','Acid suppression may reduce dabigatran absorption; AF guide does not identify reduced efficacy in available data.',ehra),make('Food intake, antacids, and nasogastric tube administration','CLASS_CONTEXT','AF guide reports no relevant antacid interaction for other NOACs; this is class context, not pair clearance.',ehra),make('Food intake, antacids, and nasogastric tube administration','CLASS_CONTEXT','AF guide reports no relevant antacid interaction for other NOACs; this is class context, not pair clearance.',ehra),make('Food intake, antacids, and nasogastric tube administration','CLASS_CONTEXT','AF guide reports no relevant antacid interaction for other NOACs; this is class context, not pair clearance.',ehra)]);
const injectable=new Set(['enoxaparin','dalteparin','fondaparinux','heparin']);
export function indiaDdiEvidence94({drug,ingredient,route,confirmed,indication}){
 const values=entries.get(ingredient),i=drugs.indexOf(drug);
 if(!values||i<0)return null;
 const r=typeof route==='string'?route.trim().toLowerCase():'';
 const valid=confirmed===true&&(injectable.has(ingredient)?(ingredient==='heparin'?['intravenous','subcutaneous'].includes(r):r==='subcutaneous'):r==='oral');
 if(!valid)return null;
 const value=values[i];
 // AF-only guide class context must not be imported into VTE.
 if(value.kind==='CLASS_CONTEXT'&&!['nvaf','af','atrialfibrillation','nonvalvularaf'].includes(indication))return null;
 return {code:'INDIA94_'+value.kind,kind:value.kind,detail:value.detail,action:'Review actual product, indication, renal function, dose and all medicines. Supplemental evidence is not Indian authorization, clinical clearance or a dose adjustment.',evidence:{...value.src,sourceId:value.src.sourceId+'-'+ingredient+'-'+drug,section:value.section,note:'Ingredient-level supporting evidence only; direct data, predictions and data gaps are distinguished.'}};
}
