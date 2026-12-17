import { useState } from 'react';
import { ANTICOAGULANTS, HAS_FIELDS, VTE_FIELDS, STROKE_FIELDS, COMPONENT_NAMES, SOURCES, assessBleedingReference, vteInputIssues } from './bleedingRiskReference.mjs';
import './BleedingRiskChecker.css';

const initial = method => ({method});
function Choice({name,label,hint,options,value,change}) {
  return <div className="br-field"><label htmlFor={'br-'+name}>{label}</label>{hint&&<small>{hint}</small>}<select id={'br-'+name} value={value||''} onChange={e=>change(name,e.target.value)}><option value="">Select / unknown</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></div>;
}
const yesNo=['Yes','No'].map(value=>({value,label:value}));
const options=values=>values.map(value=>({value,label:value}));
function NumberField({name,label,hint,value,change}){
  return <div className="br-field"><label htmlFor={'br-'+name}>{label}</label>{hint&&<small>{hint}</small>}<input id={'br-'+name} type="number" step="any" inputMode="decimal" value={value||''} onChange={e=>change(name,e.target.value)}/></div>;
}
export default function BleedingRiskChecker(){
  const [form,setForm]=useState(()=>initial('stroke'));
  const [result,setResult]=useState(null);
  const change=(name,value)=>{setForm(previous=>({...previous,[name]:value,...(previous.method==='vte'&&name==='sex'&&previous.sex!==value?{sbp:'',anemia:''}:{})}));setResult(null);};
  const choose=method=>{setForm(initial(method));setResult(null);};
  const has=form.method==='hasbled';
  const stroke=form.method==='stroke';
  const vte=!stroke&&!has;
  const issues=vte?vteInputIssues(form):[];
  const methodName=stroke?'CHA₂DS₂-VASc':has?'HAS-BLED':'VTE-BLEED';
  const yes=(name,label,hint)=><Choice key={name} name={name} label={label} hint={hint} options={yesNo} value={form[name]} change={change}/>;
  const number=(name,label,hint)=><NumberField name={name} label={label} hint={hint} value={form[name]} change={change}/>;
  const select=(name,label,opts)=><Choice name={name} label={label} options={opts} value={form[name]} change={change}/>;
  return <div className="bleed-reference">
    <aside className="br-notice"><strong>Standalone stroke and bleeding risk reference · India</strong><p>Research and synthetic testing only. No patient records are accessed or saved. These scores identify risk factors, not a reason to start, stop, switch or adjust anticoagulation.</p></aside>
    <div className="br-methods" aria-label="Select risk score"><button type="button" aria-pressed={stroke} onClick={()=>choose('stroke')}><strong>CHA₂DS₂-VASc</strong><small>AF stroke risk</small></button><button type="button" aria-pressed={has} onClick={()=>choose('hasbled')}><strong>HAS-BLED</strong><small>Atrial fibrillation</small></button><button type="button" aria-pressed={form.method==='vte'} onClick={()=>choose('vte')}><strong>VTE-BLEED</strong><small>Stable DVT / PE anticoagulation</small></button></div>
    <div className="br-grid"><section className="br-panel"><h2>{methodName} inputs</h2>{vte&&<p className="br-vte-intro">For confirmed DVT or PE during stable oral anticoagulation after day 30. Answer each applicable field; unknown values are not scored as zero.</p>}<form onSubmit={e=>{e.preventDefault();setResult(assessBleedingReference(form));}}>
      {stroke?<><p>For confirmed adult AF only. New suspected stroke symptoms require emergency evaluation, not scoring.</p>{yes('afConfirmed','Adult atrial fibrillation confirmed?')}{number('age','Age (years)','Adult age only, 18–120.')}{select('sex','Sex category used in original score',options(['male','female']))}{STROKE_FIELDS.map(([key,label,hint])=>yes(key,label,hint))}</>:<>
      {yes('activeBleeding','Active bleeding present?','Confirm explicitly before interpreting a risk score.')}
      {form.activeBleeding==='Yes'&&<p role="alert" className="br-alert">Active bleeding requires prompt clinical evaluation. Severe or uncontrolled bleeding requires emergency assessment. Do not use this score for triage.</p>}
      {has?yes('afConfirmed','Adult atrial fibrillation confirmed?'): <>{select('indication','VTE indication',options(['DVT','PE']))}{yes('indiaVteStableAfter30Days','Stable anticoagulation after day 30 confirmed?','Not intended for acute VTE or early treatment.')}</>}
      {select('currentAnticoagulant','Current oral anticoagulant',options(ANTICOAGULANTS))}
      {number('age','Age (years)','Adult age only, 18–120.')}
      {vte&&<fieldset className="br-sex"><legend>Sex category used in original score</legend><small>Required for the original blood pressure and anemia criteria.</small><div className="br-sex-options">{['male','female'].map(value=><label key={value} className={form.sex===value?'br-sex-selected':''}><input type="radio" name="br-vte-sex" id={'br-sex-'+value} value={value} checked={form.sex===value} onChange={e=>change('sex',e.target.value)}/>{value==='male'?'Male':'Female'}</label>)}</div>{!form.sex&&<small>Select one option to continue.</small>}</fieldset>}
      {vte&&form.sex!=='male'&&<p className="br-field-note">{form.sex==='female'?'Baseline systolic BP does not contribute points for females in the original score.':'Baseline systolic BP: required if Male is selected.'}</p>}
      {(has||form.sex==='male')&&number('sbp',has?'Measured systolic BP (mmHg)':'Baseline systolic BP (mmHg)',has?'Point if >160 mmHg.':'Point if ≥140 mmHg in males.')}
      {!has&&<>{number('indiaVteBaselineCrCl','Baseline Cockcroft–Gault CrCl (mL/min)','Use verified baseline clearance, not laboratory eGFR. Supported range 30–250.')}{yes('indiaVteBaselineCrClConfirmed','Baseline Cockcroft–Gault clearance verified?')}</>}
      {(has?HAS_FIELDS:VTE_FIELDS).filter(([key])=>key!=='hasbledLabileINR'||form.currentAnticoagulant==='Warfarin').map(([key,label,hint])=>yes(key,label,vte&&key==='anemia'?(form.sex==='male'?'Baseline hemoglobin <13 g/dL.':form.sex==='female'?'Baseline hemoglobin <12 g/dL.':hint):hint))}
      </>}
      {vte&&<div className="br-completeness" aria-live="polite"><strong>{issues.length===0?'All applicable fields confirmed':form.activeBleeding==='Yes'?'Scoring held — active bleeding':`${issues.length} field${issues.length===1?'':'s'} to complete or review`}</strong><small>{issues.length===0?'Select Calculate risk score to see the result.':'Review the outstanding items in the result panel after selecting Calculate.'}</small></div>}
      <div className="br-actions"><button type="submit" className="br-primary">Calculate risk score</button><button type="button" onClick={()=>choose(form.method)}>Reset</button></div>
    </form></section>
    <section className="br-panel" aria-live="polite"><h2>Risk score and interpretation</h2>
      {!result?<p>Complete every applicable field and select Calculate. Unknown values are never treated as negative.</p>:!result.complete?<div role="alert" className={result.urgent?'br-alert':'br-hold'}><p>{result.reason}</p>{vte&&!result.urgent&&result.issues?.length>0&&<ul className="br-issues">{result.issues.map(issue=><li key={issue.field}>{issue.message}</li>)}</ul>}</div>:<>
        <div className="br-score" data-high={result.status==='High'}><span>{methodName}</span><strong>{result.score} / {result.maximum}</strong><span>{stroke?(result.status==='High'?'Elevated stroke risk factors · review':result.status==='Moderate'?'Intermediate stroke risk factors · review':'Low non-sex risk factor score · not zero risk'):(result.status==='High'?'Elevated score · clinician review':result.status==='Moderate'?'Moderate score · review risk factors':'Lower score · not absence of bleeding risk')}</span></div>
        <h3>Score breakdown</h3><dl className="br-breakdown">{Object.entries(result.components).filter(([key])=>key!=='labileINR'||form.currentAnticoagulant==='Warfarin').map(([key,points])=><div key={key}><dt>{COMPONENT_NAMES[key]||key}</dt><dd>{points}</dd></div>)}</dl>
        <p>{stroke?'Female sex is a risk modifier: sex alone does not imply elevated risk. Age bands are mutually exclusive. The 2024 ESC guideline uses CHA₂DS₂-VA with its own definitions; this result is CHA₂DS₂-VASc, not CHA₂DS₂-VA.':has?'Original age criterion >65; high score ≥3. INR component applies only to warfarin.':'Stable VTE only; score ≥2 identifies elevated risk. Lower scores do not exclude bleeding.'}</p>
        <h3>Clinical review</h3>{stroke?<p>Review stroke risk factors, AF context and applicable guideline with the treating clinician. No treatment threshold, dose or individual stroke probability is generated. Bleeding scores must not be used alone to deny anticoagulation.</p>:<p>Review positive and potentially modifiable factors with the treating clinician, including BP, interacting medicines, alcohol, INR control or anemia where applicable. No dose, treatment eligibility or individual bleeding probability is generated.</p>}
      </>}
      <h3>Evidence and scope</h3><ul className="br-sources">{SOURCES[form.method].map(([title,url])=><li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{title}</a></li>)}</ul><p>Original score definitions and scoped existing Update 92 logic; not independently clinically validated for the Indian population. Clinical authorization remains pending.</p>
    </section></div>
  </div>;
}
