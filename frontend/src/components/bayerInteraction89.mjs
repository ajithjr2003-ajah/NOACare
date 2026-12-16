// Scope restricted to the supplied India 15/20 mg insert. No substitution across presentations.
const groups=[
 ['ketoconazole itraconazole voriconazole posaconazole ritonavir','AVOID','Strong combined CYP3A4 and P-gp inhibition can increase exposure. Systemic combination not recommended.'],
 ['rifampicin rifampin carbamazepine phenytoin phenobarbital phenobarbitone','INDUCER','Enzyme induction may decrease exposure. Review loss of anticoagulant effect and alternatives.'],
 ['erythromycin clarithromycin fluconazole','EXPOSURE','Exposure increase possible via CYP3A4 inhibition. Check regimen, kidney function and concurrent risks.'],
 ['aspirin clopidogrel ticlopidine naproxen diclofenac ibuprofen ketorolac','HEMOSTASIS','Additive hemostatic effect of antiplatelet or NSAID therapy may increase bleeding. Verify indication and duration.'],
 ['sertraline escitalopram citalopram fluoxetine paroxetine venlafaxine duloxetine','PLATELETS','SSRI/SNRI platelet effects may increase bleeding. Review concomitant antithrombotics.'],
 ['warfarin enoxaparin','OVERLAP','Additive anticoagulation or assay interference. Check transition protocol and sampling times.'],
 ['digoxin atorvastatin midazolam omeprazole','PK_ONLY','Studied pair lacks relevant rivaroxaban pharmacokinetic effect. This does not establish clinical safety.']
];
export function bayerSignal(name,route,crcl){
 const key=typeof name==='string'?name.trim().toLowerCase():'';
 const group=groups.find(([names])=>names.split(' ').includes(key));
 if(!group)return null;
 if(route!=='SYSTEMIC')return {code:'ROUTE',severity:'review',finding:'Verify route and exposure. No systemic conclusion for local or uncertain use.'};
 const [,code,mechanism]=group;
 const renal=key==='erythromycin'&&Number.isFinite(crcl)&&crcl>0&&crcl<80;
 return {code,severity:code==='AVOID'?'block':code==='OVERLAP'||renal?'high':code==='PK_ONLY'?'info':'review',
 finding:mechanism+(renal?' Renal impairment may compound erythromycin exposure effects. Review measured CrCl.':''),
 management:'Review renal trend, bleeding, hemoglobin and thrombotic symptoms. No inferred dose adjustment.'};
}
