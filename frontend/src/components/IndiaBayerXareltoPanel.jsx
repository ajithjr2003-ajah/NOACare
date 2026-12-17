import { BAYER_REVIEW_EXCLUSIONS, reviewBayerIntegratedPlan } from './indiaTherapeuticAdjudication.mjs';
import IndiaBayerTransitionPanel from './IndiaBayerTransitionPanel.jsx';
import { INDIA_FOCUSED_BAYER_SCOPES } from './indiaFocusedScope98.mjs';
import {version,assessBayer89} from './india89.mjs';
import {calculateCockcroftGault} from './cockcroftGault.mjs';
import {INDIA_CARDIOVERSION_FIELDS} from './indiaCardioversionReview.mjs';
import {API_BASE_URL} from '../config/api';
import {apiFetch} from '../utils/apiClient';
import { useRef,useState } from 'react';
import { BAYER_XARELTO_SCOPE_LABELS, bayerXareltoEvidence, reviewBayerXareltoCriterion, bayerXareltoInteractionEvidence, reviewBayerXareltoMedicationSet } from './indiaBayerXareltoReview.mjs';
const numeric = value => typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()) && Number.isFinite(Number(value)) ? Number(value) : null;
function SyntheticPlan({scope}){
 const [form,setForm]=useState({});
 const [reviewed,setReviewed]=useState(false);
 const set=(k,v)=>{sequence.current++;show(null);setForm(old=>({...old,[k]:v}));setReviewed(false);};
 const field=(k,label)=> <label>{label}<input inputMode="decimal" value={form[k]??''} onChange={e=>set(k,e.target.value)} /></label>;
 const check=(k,label)=> <label><input type="checkbox" checked={form[k]===true} onChange={e=>set(k,e.target.checked)} /> {label}</label>;
 const select=(k,label,opts)=> <label>{label}<select value={form[k]??''} onChange={e=>set(k,e.target.value)}><option value="">Select</option>{opts.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>;
 const planInput={...form,exclusions:Object.fromEntries(BAYER_REVIEW_EXCLUSIONS.map(({key})=>[key,form[key]===true?false:null])),medications:form.emptyMedicationList===true?[]:null,medicationReconciliation:form.emptyMedicationList===true?'EMPTY_CONFIRMED':'NOT_PERFORMED',region:'INDIA',drug:'Rivaroxaban',scope,product:'BAYER_XARELTO_INDIA',syntheticOnly:true,fullInsertReviewed:true,clinicalSafetyReviewed:true,...Object.fromEntries(['age','crcl','submittedDose','packStrength','day','firstDoseHours','durationDays','asaMg','hoursSinceAdmission'].map(k=>[k,numeric(form[k])]))};
 const [result,show]=useState(null);
 const sequence=useRef(0);
 const cv=scope==='CARDIOVERSION';
 const transition=form.transition&&form.transition!=='NONE';
 async function verify(){
  const request=++sequence.current;
  show({issues:['Checking synthetic values…']});
  const input={...form,...planInput,version,digest:bayerXareltoEvidence('INDIA','Rivaroxaban',scope).source.sha256,
   untreated:form.cvMode==='CONTINUATION'&&form.ongoing===true&&!form.untreated?false:form.untreated,formulation:form.tablet?'TABLET':'',hepatic:form.normal?'NORMAL':'',weight:numeric(form.weight),scr:numeric(form.scr),inr:numeric(form.inr),
   transition:cv||ortho?'NONE':form.transition,fullInsertReviewed:reviewed,clinicalSafetyReviewed:reviewed,
   cardio:Object.fromEntries(INDIA_CARDIOVERSION_FIELDS.map(([k])=>[k,k==='indiaCardioTherapeuticHistory'?form.history:form[k]?'Yes':'Unknown']))};
  if(vascular){
   input.transition='NONE';
   input.medicationReconciliation=form.combinationReviewed?'COMPLETE':'NOT_PERFORMED';
   input.medications=[{ingredient:'aspirin',route:'Oral',identityConfirmed:form.combinationReviewed,dailyMg:numeric(form.actualAsa)}];
   if(form.actualSecond==='CLOPIDOGREL')input.medications.push({ingredient:'clopidogrel',route:'Oral',identityConfirmed:form.combinationReviewed,dailyMg:numeric(form.actualClopidogrel)});
   if(!['NONE','CLOPIDOGREL'].includes(form.actualSecond))input.medications=null;
  }
  input.crcl=calculateCockcroftGault({ageYears:input.age,weightKg:input.weight,sex:input.sex,creatinineMgDl:input.scr});
  const observed=assessBayer89(input);
  if(observed.status==='HELD')return show(observed);
  try{
   const response=await apiFetch(API_BASE_URL+'/patients/synthetic-india89',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({input,observed})});
   if(!response.ok||(await response.json()).verified!==true)throw Error();
   if(sequence.current===request)show(observed);
  }catch{if(sequence.current===request)show({issues:['Server verification unavailable or inconsistent. Reference withheld.']});}
 }
 const date=(key,label)=><label>{label}<input type="datetime-local" value={form[key]||''} onChange={e=>set(key,e.target.value)}/></label>;
 const ref=result?.reference;
 const plan=reviewed&&!cv&&!vascular?reviewBayerIntegratedPlan(planInput):null;
 const vascular=['ACS','CAD','PAD'].includes(scope),ortho=['HIP','KNEE'].includes(scope);
 return <fieldset><legend>Synthetic submitted-plan field comparison</legend><p>Use fictional values only. This comparison checks a limited set of label fields, not a safe patient regimen.</p>
 {field('age','Age (years)')}{field('crcl','CrCl (mL/min)')}{check('renalStable','Stable renal function')}{check('noDialysis','Not receiving dialysis')}{field('submittedDose','Submitted dose per intake (mg)')}{field('packStrength','Pack strength (mg)')}{select('submittedFrequency','Submitted frequency',[['OD','Once daily'],['BID','Twice daily']])}{check('withFood','Administration with food verified')}
 {['DVT_INITIAL','DVT_CONTINUATION'].includes(scope)&&field('day','DVT treatment day')}
 {ortho&&<>{check('electiveReplacement','Elective hip or knee replacement confirmed')}{check('hemostasis','Hemostasis established')}{field('firstDoseHours','Hours from surgery to initial dose')}{field('durationDays','Submitted duration (days)')}</>}
 {vascular&&<>{field('asaMg','Daily ASA dose (mg)')}{select('additionalAntiplatelet','Additional antiplatelet',[['NONE','None'],['CLOPIDOGREL_75','Clopidogrel 75 mg daily'],['TICLOPIDINE_STANDARD','Standard ticlopidine regimen']])}{scope==='ACS'?<>{check('acsBiomarkers','Elevated cardiac biomarkers')}{check('stable','Index event stabilized')}{field('hoursSinceAdmission','Hours after admission')}{check('parenteralEnded','Usual parenteral anticoagulation ended')}{check('noPriorStrokeTia','Prior stroke/TIA excluded')}</>:<>{check('highIschemicRisk','High ischemic risk documented')}{check('strokeRestrictionsExcluded','Relevant stroke restrictions excluded')}{scope==='PAD'&&check('symptomaticPad','Symptomatic PAD confirmed')}</>}</>}
 <p>Explicit fictional exclusions (unchecked means unknown, not absent):</p>{BAYER_REVIEW_EXCLUSIONS.map(({key,label})=><div key={key}>{check(key,`${label} excluded`)}</div>)}
 {vascular?<>{field('actualAsa','Reconciled oral aspirin (mg/day)')}{select('actualSecond','Other reconciled medicine',[['NONE','None'],['CLOPIDOGREL','Oral clopidogrel'],['OTHER','Other or uncertain']])}{form.actualSecond==='CLOPIDOGREL'&&field('actualClopidogrel','Reconciled clopidogrel (mg/day)')}{check('combinationReviewed','Confirmed exact oral ingredients and doses, no additional medicines and no active transition')}</>:check('emptyMedicationList','Complete fictional medication reconciliation confirms no other medicines (vascular combination pathways remain held in this integrated check)')}
 <label><input type="checkbox" checked={reviewed} onChange={e=>{sequence.current++;show(null);setReviewed(e.target.checked);}} /> I reviewed the exact Indian pack, complete insert and all fictional clinical safety/interaction findings. No real patient use.</label>{plan&&<div role="status"><strong>{plan.status}</strong><ul>{plan.issues.map(issue=><li key={issue}>{issue}</li>)}</ul></div>}
 {<fieldset><legend>Independent calculation • fictional cases only</legend>
 <p>This calculation uses raw measurements independently of the submitted dose and CrCl above. All times use IST.</p>
 {field('weight','Actual weight (kg)')}{field('scr','Serum creatinine (mg/dL)')}{select('sex','Sex for Cockcroft–Gault',[['M','Male'],['F','Female']])}
 {check('tablet','Exact Bayer India tablet verified')}{check('normal','Normal hepatic assessment')}{check('specialistRisksExcluded','Specialist exclusions checked, including APS, valve disease, LVT and complex renal or procedural risks')}
 {scope==='DVT_CONTINUATION'&&check('beforeExtension','Continuing initial course before extended prevention decision')}
 {cv?<>{select('cvMode','Procedure pathway',[['INITIATION','Initiation'],['CONTINUATION','Continuation']])}
 {select('history','Verified 21-day uninterrupted therapeutic history',[['Yes','Yes'],['No','No']])}
 {INDIA_CARDIOVERSION_FIELDS.filter(([k])=>k!=='indiaCardioTherapeuticHistory').map(([k,l])=><div key={k}>{check(k,l)}</div>)}
 {check('adherence','Adherence or first administration verified')}{check('untreated','Previously untreated')}{check('ongoing','Ongoing therapy verified')}
 {date('first','First administration for initiation')}{date('procedure','Procedure')}</>:!ortho&&!vascular&&<>
 {select('transition','Transition into Xarelto',[['NONE','No switch'],['VKA','Warfarin'],['LMWH','LMWH'],['UFH','Continuous IV UFH']])}
 {transition&&<>{date('last','Last dose or infusion start')}{date('event',form.transition==='VKA'?'INR specimen':form.transition==='UFH'?'Infusion stop':'Next scheduled LMWH dose')}{date('start','Proposed start')}
 {check('transitionReviewed','Previous regimen, monitoring and transition independently reviewed')}{check('stopped','Previous agent stopped')}
 {form.transition==='VKA'?<>{field('inr','INR')}{check('preDose','Valid pre-Xarelto INR verified')}</>:<>{check('schedule','Schedule verified')}{form.transition==='UFH'&&check('continuous','Continuous IV infusion verified')}</>}</>}</>}
 <button type="button" disabled={!reviewed} onClick={verify}>Verify synthetic case with server</button>
 {result&&<div role="status"><strong>{result.status}</strong>{ref&&<p>Synthetic reference • {ref.mg} mg {ref.frequency==='OD'?'once daily':'twice daily'} • {ref.duration} • {ref.administration} • CrCl {ref.crcl.toFixed(2)} mL/min (display rounded)</p>}{result.issues.map(x=><p key={x}>{x}</p>)}</div>}</fieldset>}
</fieldset>;
}
function SyntheticMedicationSet(){
 const [rows,setRows]=useState([{ingredient:'',route:'',identityConfirmed:false}]);
 const [reviewed,setReviewed]=useState(false);
 const change=(index,key,value)=>{setRows(old=>old.map((row,i)=>i===index?{...row,[key]:value,...(key==='ingredient'?{identityConfirmed:false}:{})}:row));setReviewed(false);};
 const result=reviewed?reviewBayerXareltoMedicationSet({region:'INDIA',drug:'Rivaroxaban',product:'BAYER_XARELTO_INDIA',syntheticOnly:true,sourceReviewed:true,medications:rows}):null;
 return <fieldset><legend>Multi-medicine source comparison — fictional entries only</legend><p>Record exact active ingredients and routes. Duplicate identical ingredient/route entries are collapsed. No result clears interactions, predicts combined exposure, or authorizes a dose.</p>
 {rows.map((row,i)=><div key={i}><label>Ingredient {i+1}<input value={row.ingredient} maxLength={120} onChange={e=>change(i,'ingredient',e.target.value)} /></label><label>Route <select value={row.route} onChange={e=>change(i,'route',e.target.value)}><option value="">Unknown</option><option value="SYSTEMIC">Systemic</option><option value="LOCAL">Local</option></select></label><label><input type="checkbox" checked={row.identityConfirmed} onChange={e=>change(i,'identityConfirmed',e.target.checked)}/> Exact ingredient confirmed</label><button type="button" onClick={()=>{setRows(old=>old.filter((_,j)=>j!==i));setReviewed(false);}}>Remove</button></div>)}
 <button type="button" disabled={rows.length>=30} onClick={()=>{setRows(old=>[...old,{ingredient:'',route:'',identityConfirmed:false}]);setReviewed(false);}}>Add fictional medicine</button>
 <label><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I consulted the original insert and used fictional entries only.</label>
 {result&&<div role="status"><strong>{result.status}</strong><p>{result.findings.length} named findings; {result.unresolved} unresolved entries; {result.duplicates} duplicate entries. Complete interaction screening remains unverified.</p><ul>{result.findings.map(item=><li key={JSON.stringify([item.ingredient,item.route])}>{item.ingredient} ({item.route}): {item.finding}</li>)}</ul></div>}</fieldset>;
}
export default function IndiaBayerXareltoPanel(){
 const [scope,setScope]=useState('NVAF');
 const [criterion,setCriterion]=useState('');
 const [value,setValue]=useState('');
 const [confirmed,setConfirmed]=useState(false);
 const [ingredient,setIngredient]=useState('');
 const [route,setRoute]=useState('');
 const evidence=bayerXareltoEvidence('INDIA','Rivaroxaban',scope);
 const comparison=criterion&&confirmed&&value.trim()!==''?reviewBayerXareltoCriterion({region:'INDIA',product:'BAYER_XARELTO_INDIA',syntheticOnly:true,sourceReviewed:true,type:criterion,indication:scope==='DVT_INITIAL'||scope==='DVT_CONTINUATION'?'DVT':'NVAF',value:Number(value),preXareltoInrVerified:true,vkaStopped:true,teeNegative:true,previouslyUntreated:true,procedureSafetyReviewed:true}):null;
 const interaction=bayerXareltoInteractionEvidence('INDIA','Rivaroxaban','BAYER_XARELTO_INDIA',ingredient,route);
 const canCompare=['NVAF','DVT_INITIAL','DVT_CONTINUATION','CARDIOVERSION'].includes(scope);
 return <details className="review-dose-candidate-note"><summary>Bayer India Xarelto — manufacturer evidence and synthetic checks</summary>
 <p>Manufacturer-supplied inserts received 14 Dec 2026. Review only; not the existing Rivaxa dose profile. Do not enter real patient data. No result from this panel authorizes treatment, switching or a procedure.</p>
 <label>Label pathway <select value={scope} onChange={e=>{setScope(e.target.value);setCriterion('');setValue('');setConfirmed(false);}}>{Object.entries(BAYER_XARELTO_SCOPE_LABELS).filter(([id])=>INDIA_FOCUSED_BAYER_SCOPES.includes(id)).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
 <p><strong>Source:</strong> Bayer India {evidence.source.strength}, {evidence.source.revision}; {evidence.source.section}. Original privately supplied insert must be consulted.</p>
 <ul>{evidence.rows.map(row=><li key={row}>{row}</li>)}</ul>
 {['NVAF','DVT_INITIAL','DVT_CONTINUATION','HIP','KNEE','ACS','CAD','PAD','CARDIOVERSION'].includes(scope)&&<SyntheticPlan key={scope} scope={scope} />}
 {canCompare&&<fieldset><legend>Synthetic single-criterion comparison (not a switching plan)</legend><label>Criterion <select value={criterion} onChange={e=>{setCriterion(e.target.value);setValue('');setConfirmed(false);}}><option value="">Select</option>{scope!=='CARDIOVERSION'&&<option value="VKA_TO_XARELTO">Pre-Xarelto INR</option>}{scope==='CARDIOVERSION'&&<option value="TEE_INITIATION">Hours before TEE-guided cardioversion</option>}</select></label>
 {criterion&&<><label>Synthetic value <input value={value} inputMode="decimal" onChange={e=>{setValue(e.target.value);setConfirmed(false);}} /></label><label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I reviewed the exact insert and synthetic {criterion==='VKA_TO_XARELTO'?'pre-Xarelto INR and VKA discontinuation':'previously untreated status, negative TEE and full procedural safety'}.</label>{comparison&&<p role="status">{comparison.status}: {comparison.reason}</p>}</>}
 </fieldset>}
 <fieldset><legend>Named interaction evidence (not complete DDI screening)</legend><label>Ingredient <input value={ingredient} onChange={e=>setIngredient(e.target.value)} /></label><label>Route <select value={route} onChange={e=>setRoute(e.target.value)}><option value="">Unknown</option><option value="SYSTEMIC">Systemic</option><option value="LOCAL">Local</option></select></label><p>{interaction?.finding??'No matching entry in this limited source review; this does not establish safety.'}</p></fieldset>
 { ['NVAF','DVT_INITIAL','DVT_CONTINUATION'].includes(scope)&&<IndiaBayerTransitionPanel key={scope} indication={scope==='NVAF'?'NVAF':'DVT'} /> }
 <SyntheticMedicationSet />
 <p>All existing clinical gates and independent review requirements remain in force.</p></details>;
}
