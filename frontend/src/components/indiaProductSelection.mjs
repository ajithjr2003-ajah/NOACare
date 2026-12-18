// Product selection metadata is not pack authentication or clinical authorization.
const documentary = Object.freeze({
 bayer:['Rivaroxaban','BAYER_XARELTO_INDIA','Bayer India Xarelto'],
 dablexa:['Dabigatran','DABLEXA','Abbott India Dablexa'],
 sanoxaban:['Apixaban','SANOXABAN_DOCUMENT_ONLY','Sanofi India Sanoxaban'],
 pradaxa:['Dabigatran','PRADAXA','Pradaxa India (historical evidence)'],
 afogatran:['Dabigatran','AFOGATRAN','Torrent India AFOGATRAN'],
 supexa:['Edoxaban','SUPEXA_OD_INDIA_PI','Zuventus Supexa OD']
});
const indiaPackModes=Object.freeze(['','exact','generic','other',...Object.keys(documentary)]);
function indiaDocumentaryProduct(mode,drug){
 const item=Object.hasOwn(documentary,mode)?documentary[mode]:null;
 return item&&item[0]===drug?{profile:item[1],currentLabelAndAuthorizationConfirmed:false}:null;
}
function indiaDocumentaryOptions(drug){return Object.entries(documentary).filter(([mode,v])=>v[0]===drug&&mode!=='sanoxaban').map(([mode,v])=>({mode,profile:v[1],label:v[2]+' — source review only'}));}
function indiaDocumentaryLabel(mode){return Object.hasOwn(documentary,mode)?documentary[mode][2]+' — review only':null;}

function indiaProductSelectionIssue(m={}) {
  if (!m || !Object.hasOwn(m, 'indiaPackMode')) return null; // legacy records retain previous checks
  const mode=m.indiaPackMode, drug=m.noacUnderAssessment, profile=m.confirmedIndiaProfile;
  if (!indiaPackModes.includes(mode)) return 'Invalid Indian product pathway. Repeat medication review.';
  if (mode==='bayer' && drug!=='Rivaroxaban') return 'Bayer Xarelto pathway requires rivaroxaban. Repeat medication review.';
  if (mode==='dablexa' && drug!=='Dabigatran') return 'Dablexa pathway requires dabigatran. Repeat medication review.';
  if (Object.hasOwn(documentary,mode) && !indiaDocumentaryProduct(mode,drug)) return 'Indian documentary product pathway conflicts with the selected ingredient. Repeat medication review.';
  if (profile!=null && (mode!=='exact' || !((drug==='Apixaban'&&profile==='PFIZER_INDIA_PI')||(drug==='Rivaroxaban'&&profile==='RIVAXA')))) return 'Indian product selection conflicts with the confirmed clinical profile. Repeat medication review.';
  if (m.doseCandidateReview?.candidate!=null && (mode!=='exact'||profile==null)) return 'Indian numerical candidate requires an exact configured product pathway. Repeat medication review.';
  return null;
}
export { indiaProductSelectionIssue,indiaPackModes,indiaDocumentaryProduct,indiaDocumentaryOptions,indiaDocumentaryLabel };
