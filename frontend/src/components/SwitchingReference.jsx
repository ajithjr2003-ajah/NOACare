import { useState } from 'react';
import { AGENTS, INDICATIONS, getSwitchReference } from './switchingReference.mjs';
import './SwitchingReference.css';

const names = {
  UFH: 'Unfractionated heparin (UFH)',
  LMWH: 'Low-molecular-weight heparin (LMWH)',
  Fondaparinux: 'Fondaparinux (Arixtra)',
};
const indicationNames = {
  EXTENDED_VTE: 'Extended VTE',
};
const displayName = (v) => names[v] || v;
const displayIndication = (v) => indicationNames[v] || v;

const statusLabel = {
  PRODUCT_LABEL_REFERENCE: 'Documentary criterion — review required',
  EXPERT_GUIDANCE_REFERENCE: 'Documentary guidance — review required',
  MANUAL_REVIEW_REQUIRED: 'Clinician review required',
};

export default function SwitchingReference() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [indication, setIndication] = useState('');
  const [result, setResult] = useState(null);

  function handleSubmit(e) {
    e.preventDefault();
    setResult(getSwitchReference({ from, to, indication }));
  }

  function reset() {
    setFrom('');
    setTo('');
    setIndication('');
    setResult(null);
  }

  return (
    <div className="sw-reference">
      <div className="sw-grid">
        <section className="sw-panel" aria-label="Choose anticoagulant switch">
          <h2>Select anticoagulant switch</h2>
          <form onSubmit={handleSubmit}>
            <label htmlFor="sw-from">Current anticoagulant</label>
            <select
              id="sw-from"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setResult(null);
              }}
            >
              <option value="">Select current drug</option>
              {AGENTS.map((a) => (
                <option key={a} value={a}>{displayName(a)}</option>
              ))}
            </select>

            <div className="sw-arrow" aria-hidden="true">↓</div>

            <label htmlFor="sw-to">Intended anticoagulant</label>
            <select
              id="sw-to"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setResult(null);
              }}
            >
              <option value="">Select intended drug</option>
              {AGENTS.map((a) => (
                <option key={a} value={a}>{displayName(a)}</option>
              ))}
            </select>

            <label htmlFor="sw-indication">Adult indication</label>
            <select
              id="sw-indication"
              value={indication}
              onChange={(e) => {
                setIndication(e.target.value);
                setResult(null);
              }}
            >
              <option value="">Select indication</option>
              {INDICATIONS.map((a) => (
                <option key={a} value={a}>{displayIndication(a)}</option>
              ))}
            </select>

            <div className="sw-actions">
              <button type="submit" className="sw-primary">Find switching guidance</button>
              <button type="button" onClick={reset}>Reset</button>
            </div>
          </form>

          <div className="sw-checklist">
            <h3>Before switching</h3>
            <ul>
              <li>Confirm exact products, strengths, route, and indication.</li>
              <li>Check actual last dose time, next scheduled dose, and INR (if on warfarin).</li>
              <li>Verify renal function (CrCl), hepatic status, bleeding risk, and concomitant medicines.</li>
            </ul>
          </div>
        </section>

        <section className="sw-panel" aria-live="polite" aria-label="Transition timing and dose guidance">
          <h2>Next dose &amp; transition guidance</h2>

          {!result ? (
            <p className="sw-empty">
              Select the current drug, intended drug, and indication, then click{' '}
              <strong>Find switching guidance</strong> to view timing, dose/product info, and clinical precautions.
            </p>
          ) : (
            <div className="sw-output">
              <div className="sw-result">
                <strong>{displayName(from)} → {displayName(to)}</strong>
                <span className={`sw-badge sw-badge-${result.status === 'MANUAL_REVIEW_REQUIRED' ? 'warn' : 'review'}`}>
                  {statusLabel[result.status] || 'Review required'}
                </span>
              </div>

              <div className="sw-info-block sw-info-timing">
                <h3>When to give the next dose</h3>
                {result.criterion ? (
                  <p>{result.criterion}</p>
                ) : (
                  <p>{result.reason || 'No pair-specific timing criterion is available. Individual clinician review is required.'}</p>
                )}
              </div>

              <div className="sw-info-block">
                <h3>Dose &amp; product information</h3>
                {result.product ? (
                  <p>
                    <strong>{result.product}</strong>
                    {result.side ? ` (${result.side === 'source' ? 'outgoing' : 'intended'} product)` : ''}
                    {result.presentation ? ` — ${result.presentation}` : ''}
                  </p>
                ) : (
                  <p>No specific product strength is returned for this pair.</p>
                )}
                <p className="sw-muted">
                  Exact dose and frequency must be confirmed per patient using age, weight, CrCl/renal function, hepatic status, bleeding risk, and drug interactions in the full <strong>NOAC Assessment</strong>.
                </p>
              </div>

              {result.ingredientAgreement && (
                <div className="sw-info-block">
                  <h3>Ingredient-level evidence agreement</h3>
                  <p>{result.ingredientAgreement.note}</p>
                  <ul>{result.ingredientAgreement.sources.map(source => (
                    <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>
                  ))}</ul>
                </div>
              )}

              {result.evidenceGap && (
                <div className="sw-info-block">
                  <h3>Evidence restriction</h3>
                  <p>{result.evidenceGap}</p>
                </div>
              )}

              {result.requirement && (
                <div className="sw-info-block">
                  <h3>Important clinical information</h3>
                  <p>{result.requirement}</p>
                </div>
              )}

              <p className="sw-hold">
                This is a clinical decision support tool, not a prescribing order or clinical approval. Confirm timing, dose, and monitoring independently before changing therapy.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
