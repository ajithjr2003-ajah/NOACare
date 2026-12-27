// Presentation-only summaries. No clinical rule, input value, or saved status is changed.
const names=['apixaban','rivaroxaban','dabigatran','edoxaban'];
const clean=value=>typeof value==='string'?value.trim():'';
const normalized=value=>clean(value).toLowerCase().replace(/\s+/g,' ');
const statuses=new Set(['EVIDENCE_SUPPORTED','CONDITIONAL_DOSING','REFERENCE_ONLY','CONTRAINDICATED_OR_NOT_RECOMMENDED']);
export function buildWorkflowComparison(evaluation){
 const cards=Array.isArray(evaluation?.cards)?evaluation.cards:[];
 return names.map(drug=>{
  const matches=cards.filter(c=>normalized(c?.activeIngredient||c?.drug)===drug);
  const card=matches.length===1?matches[0]:null;
  const status=statuses.has(card?.status)?card.status:'REVIEW_REQUIRED';
  const verified=status==='EVIDENCE_SUPPORTED'&&card?.consistencyCheck?.passed===true;
  const dose=verified?clean(card.dose):''; const frequency=verified?clean(card.frequency):'';
  const checks=[...new Set([...(Array.isArray(card?.missingInformation)?card.missingInformation:[]),...(Array.isArray(card?.followUpQuestions)?card.followUpQuestions:[])].map(clean).filter(Boolean))];
  return {drug,status,regimen:dose&&frequency?`${dose} — ${frequency}`:'No supported numerical regimen shown',ddi:clean(card?.ddiSummary?.highestSeverity)||'NOT_RUN',switching:clean(card?.switchingSummary?.status)||'NOT_RECORDED',evidence:clean(card?.evidenceTraceability?.evidenceVerificationStatus)||'UNVERIFIED',checks};
 });
}
export function groupedWorkflowChecks(rows){
 const grouped=new Map();
 for(const row of rows)for(const message of row.checks){if(!grouped.has(message))grouped.set(message,[]);grouped.get(message).push(row.drug);}
 return [...grouped].map(([message,drugs])=>({message,drugs}));
}
// Only repeat exact recorded identity text: not an ingredient inference or DDI finding.
export function repeatedMedicationRecords(medications){
 if(!Array.isArray(medications))return [];
 const identities=new Map();
 medications.forEach((med,index)=>{
  if(!med||typeof med!=='object')return;
  const isRxNorm=med.source==='RxNorm'||Boolean(med.rxnormId);
  const verified=isRxNorm&&med.ingredientResolutionStatus==='resolved'&&Array.isArray(med.ingredients)&&med.ingredients.length&&med.ingredients.every(i=>normalized(i?.name));
  if(isRxNorm&&!verified)return;
  const recorded=verified?med.ingredients.map(i=>normalized(i.name)).sort().join(' + '):normalized(med.genericName||med.ingredient||med.name);
  if(!recorded)return;
  if(!identities.has(recorded))identities.set(recorded,[]);
  identities.get(recorded).push(index+1);
 });
 return [...identities].filter(([,positions])=>positions.length>1).map(([recorded,positions])=>({recorded,positions}));
}
