// Evidence adjudication, not a product authorization or prescribing service.
// National approval-list entries do not establish a specific marketed label.
const national2014='https://www.cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadApprovalMarketingFDC/snd2014ne.pdf';
const rivaxaPI='https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf';
const sources=Object.freeze([
 Object.freeze({id:'CDSCO_API_2014',drug:'apixaban',kind:'NATIONAL_APPROVAL_LIST',date:'2014-05-16',location:'p. 3, row 10',url:national2014,scope:'NVAF stroke and systemic embolism prevention for 2.5 and 5 mg tablets with applicable risk factors. This entry is not a VTE approval record.'}),
 Object.freeze({id:'CDSCO_RIV_2014',drug:'rivaroxaban',kind:'NATIONAL_APPROVAL_LIST',date:'2014-09-02',location:'p. 5, row 22',url:national2014,scope:'15 and 20 mg tablets: DVT treatment, recurrent DVT/PE prevention and NVAF stroke/systemic embolism prevention. Acute PE treatment is not explicitly enumerated in this entry.'}),
 Object.freeze({id:'CDSCO_DAB_2014',drug:'dabigatran',kind:'NATIONAL_APPROVAL_LIST',date:'2014-11-17',location:'p. 8, row 33',url:national2014,scope:'75, 110 and 150 mg capsules: acute DVT/PE treatment and recurrence prevention, including related death. This entry does not resolve any individual brand insert.'}),
 Object.freeze({id:'CDSCO_EDO_2024_SEC',drug:'edoxaban',kind:'COMMITTEE_RECOMMENDATION',date:'2024-06-05',location:'p. 1, row 1, ND/MA/23/000003',url:'https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadCommitteeFiles/Recommendations%20Cardiovascular%20dated%2005.06.2024.pdf',scope:'Zuventus recommendation for 15, 30 and 60 mg film-coated tablets, conditional on Phase IV study; not a final marketing permission.'}),
 Object.freeze({id:'CDSCO_EDO_2025',drug:'edoxaban',kind:'NATIONAL_APPROVAL_LIST',date:'2025-02-20',location:'p. 1, row 5 (March 2025 list)',url:'https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadApprovalNewDrugs/List%20of%20New%20Drugs%20approvemar25.pdf',scope:'Tablet approval listing for eligible adult NVAF and DVT/PE treatment and recurrence prevention. It does not establish the current Supexa OD product insert or resolve the 15 mg and elderly instructions.'})
]);
const norm=x=>typeof x==='string'?x.trim().toUpperCase():'';
export const RIVAXA_PE_HOLD109=Object.freeze({code:'INDIA109_RIVAXA_PE_INDICATION_HOLD',severity:'REVIEW',message:'Rivaxa Indian PI section 4.1 lists DVT treatment and recurrent DVT/PE prevention; section 4.2 describes acute PE dosing. The CDSCO 2014 entry does not explicitly enumerate acute PE treatment. Obtain current product-specific permission and a reconciled insert before a PE treatment dose candidate. Do not interrupt prescribed anticoagulation; obtain prescriber review.',url:rivaxaPI,section:'4.1–4.2, pp. 1–2',revision:'Version 5.0, 30 May 2024'});
export function indiaAuthorizationSources109(region,drug){
 if(!['INDIA','IN'].includes(norm(region)))return [];
 return sources.filter(s=>s.drug===norm(drug).toLowerCase());
}
// A *negative* gate only: an evidence discrepancy cannot be bypassed by a UI
// checkbox or a foreign dose table. Explicit extended prevention remains a
// distinct existing branch, subject to all previous treatment and safety gates.
export function indiaAuthorizationHold109({region,drug,profile,indication,treatmentPhase}={}){
 if(!['INDIA','IN'].includes(norm(region))||norm(drug)!=='RIVAROXABAN'||profile!=='RIVAXA')return null;
 if(norm(indication)==='PE'&&norm(treatmentPhase)!=='EXTENDED')return RIVAXA_PE_HOLD109;
 return null;
}
export function indiaRegulatoryAdjudication109({region,drug,profile,scope}={}){
 if(!['INDIA','IN'].includes(norm(region)))return null;
 const d=norm(drug).toLowerCase();
 const profiles={apixaban:['PFIZER_INDIA_PI','SANOXABAN_DOCUMENT_ONLY'],rivaroxaban:['RIVAXA','BAYER_XARELTO_INDIA'],dabigatran:['PRADAXA','DABLEXA','AFOGATRAN'],edoxaban:['SUPEXA_OD_INDIA_PI']};
 if(!Object.hasOwn(profiles,d)||!profiles[d].includes(profile)||!['NVAF','DVT_INITIAL','DVT_CONTINUATION','PE_INITIAL','PE_CONTINUATION','VTE_EXTENDED','LVT'].includes(scope))return null;
 const findings=[];
 if(scope==='LVT')findings.push('Specialist review only; no universal Indian NOAC regimen established.');
 else if(d==='rivaroxaban'&&scope.startsWith('PE_'))findings.push('Confirm current exact-product acute PE indication: historical national approval wording and product documents do not establish it consistently.');
 if(profile==='BAYER_XARELTO_INDIA'&&scope==='VTE_EXTENDED')findings.push('Reconcile the extended-prevention presentation with the supplied 10 mg and 15/20 mg inserts.');
 if(profile==='RIVAXA'&&scope==='VTE_EXTENDED')findings.push('Resolve 10 mg food instructions and individually confirm recurrence risk.');
 if(profile==='DABLEXA')findings.push('Reconcile renal and P-gp contraindications and exact transition boundary wording.');
 if(profile==='AFOGATRAN'&&scope!=='NVAF'&&scope!=='LVT')findings.push('National dabigatran VTE approval is supportive, but sections 4.1 and 4.2 of this product insert differ.');
 if(profile==='PRADAXA')findings.push('Obtain current controlled Indian PI and permission; historical evidence cannot authorize a current product regimen.');
 if(profile==='SUPEXA_OD_INDIA_PI')findings.push('Obtain final Zuventus permission and reconciled elderly, 15 mg and P-gp instructions; committee recommendation and national approval list are distinct.');
 if(profile==='SANOXABAN_DOCUMENT_ONLY')findings.push('Obtain current exact Indian PI and reconcile dialysis/renal instructions.');
 return {version:'INDIA-AUTH-109',profile,drug:d,scope,sources:indiaAuthorizationSources109(region,d),findings,required:['Current exact-product marketing permission and controlled PI','Section/page-level rule adjudication by independent clinician','Synthetic boundary and contraindication tests','Explicit release approval outside this application'],actualProductAuthorized:false,clinicalRelease:'NOT_AUTHORIZED',actionable:false,candidate:null};
}
