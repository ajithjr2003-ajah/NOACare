import { useState } from 'react';
import { REFERENCE_NOACS, REFERENCE_ROUTES, REFERENCE_MEDICINES, referenceMedicine, lookupGeneralDdi } from './generalDdiReference.mjs';
import './GeneralDdiChecker.css';

const priority = {critical:'High-priority reference',block:'High-priority reference',high:'High-priority reference',warning:'Potential interaction',review:'Review required',info:'Documentary information'};
function ReferenceEvidence({ evidence }) {
  const safeUrl = typeof evidence.url === 'string' && /^https:\/\//i.test(evidence.url) ? evidence.url : null;
  return <li><strong>{evidence.documentTitle || 'Source record'}</strong>{evidence.section && ` · ${evidence.section}`}{evidence.version && ` · ${evidence.version}`}
    <small>{evidence.region || 'Unspecified jurisdiction'} · {(evidence.verificationStatus || 'verification not recorded').replaceAll('_',' ')}{safeUrl && <> · <a href={safeUrl} target="_blank" rel="noopener noreferrer">Open source</a></>}</small>
    {evidence.note && <small>{evidence.note}</small>}
  </li>;
}
export default function GeneralDdiChecker() {
  const [noac,setNoac]=useState('Apixaban');
  const [name,setName]=useState('');
  const [route,setRoute]=useState('unknown');
  const [meds,setMeds]=useState([]);
  const [result,setResult]=useState(null);
  const [error,setError]=useState('');
  const addMedicine=()=>{
    setResult(null);setError('');
    try {
      const m=referenceMedicine(name,route);
      if(meds.some(item=>item.id===m.id)) throw new Error('This active ingredient is already in the list.');
      if(meds.length>=20) throw new Error('Limit: 20 ingredients per reference lookup.');
      setMeds([...meds,m]);setName('');setRoute('unknown');
    } catch(e) {setError(e.message);}
  };
  const check=()=>{
    setError('');setResult(null);
    try { if(name.trim()) throw new Error('Add the typed medicine to the list before checking.'); setResult(lookupGeneralDdi(noac,meds)); }
    catch(e) {setError(e.message);}
  };
  return <div className="general-ddi">
    <aside className="gddi-notice"><strong>General drug interaction reference · India</strong><p>Research preview only — not clinically authorized. No patient assessment or dose recommendation. Findings are conditional on route, indication, kidney function, product and full regimen.</p></aside>
    <div className="gddi-grid">
      <section className="gddi-panel" aria-label="Interaction search">
        <h2>Check NOAC interactions</h2>
        <label htmlFor="gddi-noac">Anticoagulant</label>
        <select id="gddi-noac" value={noac} onChange={e=>{setNoac(e.target.value);setResult(null);setError('');}}>{REFERENCE_NOACS.map(n=><option key={n}>{n}</option>)}</select>
        <form onSubmit={e=>{e.preventDefault();addMedicine();}}>
          <label htmlFor="gddi-medicine">Other medicine (generic ingredient)</label>
          <input id="gddi-medicine" list="gddi-medicines" value={name} maxLength={100} placeholder="e.g. aspirin, ketoconazole" onChange={e=>{setName(e.target.value);setResult(null);}} autoComplete="off" />
          <datalist id="gddi-medicines">{REFERENCE_MEDICINES.map(n=><option key={n} value={n}/>)}</datalist>
          <label htmlFor="gddi-route">Reference route (optional)</label>
          <select id="gddi-route" value={route} onChange={e=>{setRoute(e.target.value);setResult(null);}}>{REFERENCE_ROUTES.map(r=><option key={r} value={r}>{r==='unknown'?'Unspecified':r}</option>)}</select>
          <button className="gddi-secondary" type="submit">+ Add medicine</button>
        </form>
        <p className="gddi-hint">Use exact generic names; enter fixed-dose combination ingredients individually. Brand names are not automatically resolved.</p>
        <ul className="gddi-selected">{meds.map(m=><li key={m.id}><span>{m.name}<small>{m.route}</small></span><button type="button" onClick={()=>{setMeds(meds.filter(x=>x.id!==m.id));setResult(null);setError('');}} aria-label={`Remove ${m.name}`}>Remove</button></li>)}</ul>
        <div className="gddi-actions"><button type="button" className="gddi-primary" disabled={!meds.length} onClick={check}>Check interactions</button><button type="button" className="gddi-secondary" onClick={()=>{setMeds([]);setName('');setRoute('unknown');setResult(null);setError('');}}>Clear</button></div>
        {error && <p role="alert" className="gddi-error">{error}</p>}
      </section>
      <section className="gddi-panel gddi-results" aria-label="Interaction results" aria-live="polite">
        <h2>Interaction findings</h2>
        {!result?<p className="gddi-hint">Select a NOAC and add one or more medicines to view potential interactions, mechanisms and source records.</p>:<>
          <p><strong>{result.noac}</strong> · India · {result.pairs.length} ingredient(s)</p>
          <p className="gddi-hint">Pairwise reference only. Combined regimen safety is not assessed. No result constitutes clearance. Verify the exact local label and obtain prescriber/pharmacist review before acting. Review bleeding or loss of anticoagulant effect as appropriate; do not start, stop or adjust medicines from this lookup.</p>
          {result.pairs.map(pair=><article className="gddi-pair" key={pair.name}><h3>{result.noac} + {pair.name}</h3>
            {pair.routeConflict && <p className="gddi-unknown">Selected route conflicts with the curated ingredient route. Verify formulation; no route-specific conclusion is established.</p>}
            {pair.routeLimited && <p className="gddi-hint">Systemic exposure is not established; generic findings may apply only to systemic formulations.</p>}
            {pair.status==='NOT_CLASSIFIED'?<p className="gddi-unknown"><strong>Not classified / insufficient evidence.</strong> No specific reference finding in this curated lookup. This does not mean there is no interaction.</p>:pair.findings.map(f=><div className="gddi-finding" key={f.code} data-priority={f.severity}><span className="gddi-priority">{priority[f.severity]||'Review required'}</span><h4>{f.title}</h4><p>{f.explanation}</p>
              {f.evidenceRefs.length>0 && <details><summary>Evidence and verification status</summary><ul>{f.evidenceRefs.map((s,i)=><ReferenceEvidence key={`${s.sourceId||s.documentTitle}-${i}`} evidence={s}/>)}</ul></details>}
            </div>)}
          </article>)}
          <small>Rule source: {result.ruleVersion} · Coverage incomplete by design · no prescription or patient record created.</small>
        </>}
      </section>
    </div>
  </div>;
}
