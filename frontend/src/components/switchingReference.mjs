import { SWITCHING_DRUGS, getAnticoagulantSwitchCoverage } from './anticoagulantSwitchRules.js';
import { getAdditionalSwitchCriterion, isIndiaExpertGuidanceCriterion, isIndiaAfogatranCriterion, isIndiaSupexaCriterion, isIndiaSupexaVteCriterion, isIndiaSupexaFondaCriterion, isIndiaFondaparinuxCriterion } from './switchingLabelCriteria.js';

export const AGENTS = SWITCHING_DRUGS;
export const INDICATIONS = Object.freeze(['NVAF', 'DVT', 'PE', 'EXTENDED_VTE', 'Other / unknown']);
const coverage = getAnticoagulantSwitchCoverage('INDIA');
const noacs = ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'];
const modes = Object.freeze({
 next:'Reference criterion: verified next scheduled source dose.',
 next120:'Reference criterion: 0–120 minutes before the verified next scheduled source dose.',
 stop0:'Reference criterion: documented continuous IV infusion cessation time.',
 stop120:'Expert guidance comparison: 0–120 minutes after documented IV infusion cessation.',
 stop240:'Reference criterion: four hours after documented IV infusion cessation.',
 minimum720:'Reference criterion: at least 12 hours after the recorded source administration.',
 warfarinRenal:'Renal-function-dependent VKA transition protocol; review overlap and INR sampling with the clinician.',
 warfarinBridge:'Product-specific VKA transition protocol; clinician-directed parenteral option and INR monitoring only in the existing comparison. No bridge regimen generated.',
 warfarinEliquis:'Product-specific VKA overlap and INR sampling protocol; verify assay timing and clinician plan.',
 warfarinXarelto:'Product-specific VKA overlap and INR sampling protocol; verify assay timing and clinician plan.'
});
// Cross-label agreement is documentary and narrower than product authorization.
// Both PIs' NVAF sections support these five directions; VKA overlap bands,
// VTE authorization discrepancies and other directions are not inferred.
const DABIGATRAN_SWITCH_PAIR = new Set([
 'Warfarin>Dabigatran','LMWH>Dabigatran','UFH>Dabigatran','Dabigatran>LMWH','Dabigatran>UFH'
]);
const DABIGATRAN_SWITCH_SOURCES = Object.freeze([
 Object.freeze({label:'Abbott Dablexa India PI v4.0, §4.2 pp. 3–4',url:'https://www.abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf'}),
 Object.freeze({label:'Torrent AFOGATRAN India PI, §4.2 p. 4',url:'https://www.torrentpharma.com/docs/Dabigatran_PI_2dda4d0a18.pdf'})
]);
function dabigatranAgreement(from,to,indication){
 if(indication!=='NVAF'||!DABIGATRAN_SWITCH_PAIR.has(from+'>'+to))return {};
 return {ingredientAgreement:{status:'LIMITED_DOCUMENTARY_AGREEMENT',ingredient:'Dabigatran',
  note:'Abbott Dablexa and Torrent AFOGATRAN describe matching NVAF transition criteria within their overlapping renal eligibility (CrCl at least 30 mL/min). Verify renal function, exact product and patient-specific timing independently; this is not a switching plan.',
  sources:DABIGATRAN_SWITCH_SOURCES,actualProductAuthorized:false,actionable:false}};
}
const safety = Object.freeze({ actionable:false, automaticDose:false, automaticStartTime:false, automaticStopOrder:false, bridgingInstruction:false, clinicianReviewRequired:true });
const held = (reason, extra={}) => ({ ...safety, status:'MANUAL_REVIEW_REQUIRED', reason, ...extra });
export function getSwitchReference({from='',to='',indication=''}={}) {
 if (!AGENTS.includes(from)||!AGENTS.includes(to)) return held('Select both anticoagulants.');
 if (from===to) return held('Current and intended anticoagulants must differ.');
 if (indication==='EXTENDED_VTE') return held('Extended VTE prevention requires documented prior treatment completion, treatment-phase review, and independent clinician assessment. Acute DVT/PE transition guidance is not automatically reused.');
 if (!['NVAF','DVT','PE'].includes(indication)) return held('Only adult NVAF, DVT or PE reference scopes are supported. Other or unknown indications require specialist review.');
 if (from==='Fondaparinux'||to==='Fondaparinux') {
  const row=coverage.find(r=>r.from===from&&r.to===to);
  return held('Indian prescribing information does not establish verified overlap, washout, timing, or INR intervals for fondaparinux (Arixtra) transitions. Independent clinician review is required.',{evidenceGap:'FONDAPARINUX_ARIXTRA_NOAC_OVERLAP_WASHOUT_UNSPECIFIED_IN_INDIA_PI',requirement:row?.sourceRequirement||'Preserve the open Indian fondaparinux PI evidence gap; do not present documentary notes as executable switching guidance.'});
 }
 const row=coverage.find(r=>r.from===from&&r.to===to);
 const rule=getAdditionalSwitchCriterion('INDIA',from,to);
 const vte=indication==='DVT'||indication==='PE';
 if (!rule && from==='Warfarin'&&to==='Apixaban') return {...safety,status:'PRODUCT_LABEL_REFERENCE',product:'Pfizer India Eliquis',side:'target',presentation:'2.5 or 5 mg film-coated tablet (identity reference only)',criterion:'Recorded adult label INR criterion: below 2.0. No INR is assessed here.',source:{label:'Pfizer India Eliquis PI, April 2025, §4.2 p.3',url:'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=3'},requirement:row.sourceRequirement};
 if (!rule) return held('No pair-specific Indian comparison is configured. Do not infer a schedule from another drug or jurisdiction.',{requirement:row.sourceRequirement,...(indication==='NVAF'&&((from==='Warfarin'&&noacs.includes(to))||(to==='Warfarin'&&noacs.includes(from))||(['UFH','LMWH'].includes(from)&&noacs.includes(to))||(['UFH','LMWH'].includes(to)&&noacs.includes(from)))?{source:{label:'Indian AF consensus (2015), contextual reference only',url:'https://doi.org/10.1016/j.ihj.2015.10.380'}}:{})});
 const source={label:rule.label,url:rule.url};
 const scope = isIndiaExpertGuidanceCriterion(rule) ? "Existing software comparison is limited to age below 75, stable current CrCl above 80 through 120, no renal replacement and explicitly negative bleeding findings. Residual exposure may require a different interval." : isIndiaSupexaCriterion(rule) ? "Existing comparison requires age below 80 and CrCl above 50 through 80; scoped VTE comparisons also require documented lead-in and clinical stability. These are software scope limits, not contraindications." : isIndiaAfogatranCriterion(rule) ? "Existing comparison requires adult NVAF and CrCl 30–250; the fondaparinux comparisons are more narrowly scoped (age below 75 and CrCl above 50 through 120)." : isIndiaFondaparinuxCriterion(rule) ? "Existing comparison requires adult DVT or PE and CrCl 30–250; verify the independently appropriate fondaparinux product and indication." : "Product identity, current source revision and individual clinical eligibility must be verified. A criterion match is not a complete transition plan.";
 const extra={source,requirement:row.sourceRequirement+" "+scope,product:rule.product.brand,side:rule.verifySide,presentation:rule.product.strengths.join(' / ')+' mg '+rule.product.form+' (identity reference only)'};
 if ((isIndiaExpertGuidanceCriterion(rule)||isIndiaAfogatranCriterion(rule))&&vte || isIndiaSupexaFondaCriterion(rule)&&!vte || isIndiaSupexaCriterion(rule)&&vte&&!isIndiaSupexaVteCriterion(rule) || isIndiaFondaparinuxCriterion(rule)&&!vte || rule.id==='IN_VKA_TO_RIVAXA_VTE_INR'&&!vte) return held('The selected indication is outside this existing comparison scope. No timing or INR criterion is displayed.',extra);
 const criterion=rule.mode==='inr' ? (to==='Edoxaban'?'Recorded label INR criterion: at or below 2.5.':to==='Rivaroxaban'?'Recorded VTE label INR criterion: at or below 2.5.':'Recorded label INR criterion: below 2.0.')+' No INR is assessed here.' : modes[rule.mode];
 if (!criterion) return held('Comparison type is not supported by this reference viewer.',extra);
 return {...safety,...extra,...dabigatranAgreement(from,to,indication),status:isIndiaExpertGuidanceCriterion(rule)?'EXPERT_GUIDANCE_REFERENCE':'PRODUCT_LABEL_REFERENCE',criterion};
}
export function getReferenceCoverage(indication){return coverage.map(({from,to})=>({from,to,...getSwitchReference({from,to,indication})}));}
