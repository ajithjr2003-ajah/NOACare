import './IndiaHybridCardsPanel.css';
import {buildWorkflowComparison, groupedWorkflowChecks} from './clinicalWorkflowOverview.mjs';

const STATUS_LABELS = Object.freeze({
  EVIDENCE_SUPPORTED: 'Evidence Supported',
  CONDITIONAL_DOSING: 'Conditional Dosing',
  REFERENCE_ONLY: 'Reference Only',
  CONTRAINDICATED_OR_NOT_RECOMMENDED: 'Contraindicated / Not Recommended',
});

export default function IndiaHybridCardsPanel({
  evaluation,
  heading = 'India Hybrid Adaptive NOAC Overview (Opt-In Preview)',
  productSelectionState = null,
  onProductSelectionChange = null,
  followUpOverrides = null,
  onFollowUpOverride = null,
  readOnly = false,
}) {
  if (!evaluation || !Array.isArray(evaluation.cards)) return null;

  const comparison = buildWorkflowComparison(evaluation);
  const pendingChecks = groupedWorkflowChecks(comparison);

  const readOverrideValue = (fieldPath) => {
    if (!followUpOverrides) return '';
    const [section, key] = String(fieldPath || '').split('.');
    if (section && key && followUpOverrides[section]) return followUpOverrides[section][key] || '';
    return followUpOverrides.topLevel?.[fieldPath] || '';
  };

  return (
    <section className="hybrid-panel" aria-label="India Hybrid Adaptive Clinical Engine">
      <div className="hybrid-panel-header">
        <div>
          <span className="hybrid-panel-eyebrow">INDIA HYBRID ADAPTIVE ENGINE · OPT-IN PREVIEW</span>
          <h3>{heading}</h3>
          <p className="hybrid-panel-sub">
            Normalized CrCl:{' '}
            {evaluation.normalizedUnits?.crclMlMin != null
              ? `${evaluation.normalizedUnits.crclMlMin.toFixed(1)} mL/min (${evaluation.normalizedUnits.crclMethod || 'Cockcroft-Gault'})`
              : 'Not computed (eGFR is never substituted for CrCl)'}
            {evaluation.normalizedUnits?.weightKg != null
              ? ` · Weight: ${Number(evaluation.normalizedUnits.weightKg).toFixed(1)} kg`
              : ''}
          </p>
        </div>
      </div>

      <div className="hybrid-product-toolbar">
        <h4>Four-NOAC comparison</h4>
        <p className="hybrid-panel-sub">Existing assessment outputs only — no ranking, prescribing decision or additional dose calculation.</p>
        <div className="hybrid-comparison-scroll" tabIndex={0} role="region" aria-label="Four-NOAC comparison table">
          <table className="hybrid-comparison-table">
            <thead><tr><th scope="col">NOAC</th><th scope="col">Assessment status</th><th scope="col">Regimen</th><th scope="col">DDI</th><th scope="col">Switching</th><th scope="col">Evidence</th></tr></thead>
            <tbody>{comparison.map(row=><tr key={row.drug}><th scope="row">{row.drug}</th><td>{STATUS_LABELS[row.status]||'Review required'}</td><td>{row.regimen}</td><td>{row.ddi.replaceAll('_',' ')}</td><td>{row.switching.replaceAll('_',' ')}</td><td>{row.evidence.replaceAll('_',' ')}</td></tr>)}</tbody>
          </table>
        </div>
        {pendingChecks.length>0&&<details className="hybrid-details"><summary>Consolidated review checks ({pendingChecks.length})</summary><p>Review the recorded facts and use the applicable existing follow-up fields. Do not change accurate findings to obtain a dose.</p><ul>{pendingChecks.map(check=><li key={check.message}><strong>{check.drugs.join(', ')}:</strong> {check.message}</li>)}</ul></details>}
      </div>

      {!readOnly && onProductSelectionChange && productSelectionState && (
        <div className="hybrid-product-toolbar">
          <strong>Ingredient / Indian Brand or Generic Selection (Optional Inheritance)</strong>
          <div className="hybrid-product-grid">
            <div className="hybrid-field">
              <label htmlFor="hybrid-brand-target">Ingredient for product selector</label>
              <select
                id="hybrid-brand-target"
                value={productSelectionState.activeIngredient || 'apixaban'}
                onChange={(e) => onProductSelectionChange({ ...productSelectionState, activeIngredient: e.target.value })}
              >
                <option value="apixaban">Apixaban</option>
                <option value="rivaroxaban">Rivaroxaban</option>
                <option value="dabigatran">Dabigatran</option>
                <option value="edoxaban">Edoxaban</option>
              </select>
            </div>
            <div className="hybrid-field">
              <label htmlFor="hybrid-selection-mode">Product pathway</label>
              <select
                id="hybrid-selection-mode"
                value={productSelectionState.selectionMode || 'primary'}
                onChange={(e) => onProductSelectionChange({ ...productSelectionState, selectionMode: e.target.value })}
              >
                <option value="primary">Primary reference brand</option>
                <option value="generic">Confirmed Indian generic (inherits ingredient rules)</option>
                <option value="custom_brand">Custom brand entry (requires ingredient confirmation)</option>
              </select>
            </div>
            {productSelectionState.selectionMode !== 'primary' && (
              <>
                <div className="hybrid-field">
                  <label htmlFor="hybrid-brand-name">Brand / generic label name</label>
                  <input
                    id="hybrid-brand-name"
                    type="text"
                    value={productSelectionState.brandName || ''}
                    onChange={(e) => onProductSelectionChange({ ...productSelectionState, brandName: e.target.value })}
                    placeholder="e.g. Verified generic pack"
                  />
                </div>
                <div className="hybrid-field">
                  <label htmlFor="hybrid-confirm-ing">
                    <input
                      id="hybrid-confirm-ing"
                      type="checkbox"
                      style={{ width: 'auto', marginRight: '0.4rem' }}
                      checked={Boolean(productSelectionState.clinicianConfirmedIngredient)}
                      onChange={(e) =>
                        onProductSelectionChange({
                          ...productSelectionState,
                          clinicianConfirmedIngredient: e.target.checked,
                        })
                      }
                    />
                    Clinician confirmed active ingredient
                  </label>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {!readOnly && onFollowUpOverride && evaluation.adaptiveQuestionnaire?.needed && (
        <div className="hybrid-product-toolbar" aria-label="Adaptive clinical follow-up questionnaire">
          <strong>Focused Clinical Follow-Up ({evaluation.adaptiveQuestionnaire.totalQuestions} minimal check(s) for unresolved pathways)</strong>
          <div className="hybrid-product-grid">
            {evaluation.adaptiveQuestionnaire.questions.map((q) => (
              <div className="hybrid-field" key={q.id}>
                <label htmlFor={`hybrid-q-${q.id}`}>{q.label} ({q.affectsDrugs?.join(', ')})</label>
                {q.inputType === 'select' ? (
                  <select
                    id={`hybrid-q-${q.id}`}
                    value={readOverrideValue(q.fieldPath)}
                    onChange={(e) => onFollowUpOverride(q.fieldPath, e.target.value)}
                  >
                    <option value="">-- Select to resolve --</option>
                    {q.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`hybrid-q-${q.id}`}
                    type={q.inputType === 'number' ? 'number' : 'text'}
                    step="any"
                    value={readOverrideValue(q.fieldPath)}
                    placeholder={q.unitHint || 'Enter value'}
                    onChange={(e) => onFollowUpOverride(q.fieldPath, e.target.value)}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="hybrid-cards-grid">
        {evaluation.cards.map((card) => {
          const slug = String(card.status || 'REFERENCE_ONLY').toLowerCase();
          const immediateAlerts = (card.alerts || []).filter(
            (a) => a !== evaluation.universalDisclaimer
          );
          const ddiEntries = card.ddiSummary?.entries || [];

          return (
            <article className={`hybrid-card hybrid-card--${slug}`} key={card.drug}>
              <div className="hybrid-card-top">
                <h4>{card.drug}</h4>
                <span className={`hybrid-status-badge hybrid-status-badge--${slug}`}>
                  {STATUS_LABELS[card.status] || card.status}
                </span>
              </div>

              <small style={{ color: '#475569' }}>
                {card.productContext?.brandName} ({card.activeIngredient}) · Phase: {card.treatmentPhase || card.evidenceTraceability?.treatmentPhase || 'N/A'} · Clinician verification required
                {card.productContext?.isGenericInherited ? ' · Generic inheritance' : ''}
              </small>

              {card.abbottDocumentaryReview && (
                <small style={{ color: '#475569' }}>
                  <a href={card.abbottDocumentaryReview.source.url} target="_blank" rel="noreferrer">Abbott Dablexa PI v4.0</a>
                  {' · Primary documentary reference: '}
                  {card.abbottDocumentaryReview.regimenConcordance === 'DOCUMENTARY_MATCH'
                    ? 'existing regimen matches; product applicability unverified.'
                    : 'review required; existing clinical decision unchanged.'}
                </small>
              )}

              {card.status === 'EVIDENCE_SUPPORTED' && card.dose && card.frequency ? (
                <div className="hybrid-regimen-box hybrid-regimen-box--confirmed">
                  <div className="hybrid-regimen-main">
                    {card.dose} — {card.frequency}
                  </div>
                  {Array.isArray(card.administrationInstructions) && card.administrationInstructions.length > 0 && (
                    <div className="hybrid-regimen-admin">
                      <strong>Administration:</strong> {card.administrationInstructions.join(' ')}
                    </div>
                  )}
                </div>
              ) : card.status === 'CONDITIONAL_DOSING' ? (
                <div className="hybrid-regimen-box hybrid-regimen-box--conditional" aria-label="Conditional regimen options">
                  <div className="hybrid-regimen-main">
                    Conditional Dosing Options (Verify Criteria Before Prescribing)
                  </div>
                  {card.conditionalRegimens?.length > 0 ? (
                    <ul style={{ margin: '0.35rem 0 0.2rem', paddingLeft: '1.1rem', fontSize: '0.84rem' }}>
                      {card.conditionalRegimens.map((reg, i) => (
                        <li key={`cond-top-${i}`}>
                          <strong>{reg.dose} ({reg.frequency}):</strong> {reg.condition}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div style={{ marginTop: '0.25rem', fontSize: '0.84rem', color: '#78350f' }}>
                      No patient-specific numerical dose issued; verify controlled Indian prescribing evidence and required clinical gates.
                    </div>
                  )}
                  {(card.followUpQuestions?.length > 0 || card.missingInformation?.length > 0) && (
                    <div style={{ marginTop: '0.35rem', fontSize: '0.82rem', color: '#78350f' }}>
                      <strong>Follow-up checks needed:</strong>{' '}
                      {(card.followUpQuestions?.length ? card.followUpQuestions : card.missingInformation).join('; ')}
                    </div>
                  )}
                </div>
              ) : (
                <div className="hybrid-regimen-box">
                  <div className="hybrid-regimen-main">
                    {card.status === 'CONTRAINDICATED_OR_NOT_RECOMMENDED'
                      ? 'Contraindicated / Not Recommended (No Dose Issued)'
                      : 'Reference Only (No Patient-Specific Dose Issued)'}
                  </div>
                  {Array.isArray(card.administrationInstructions) && card.administrationInstructions.length > 0 && (
                    <div className="hybrid-regimen-admin">
                      <strong>Reference / Administration:</strong> {card.administrationInstructions.join(' ')}
                    </div>
                  )}
                </div>
              )}

              {immediateAlerts.length > 0 && (
                <div
                  className={
                    card.status === 'CONTRAINDICATED_OR_NOT_RECOMMENDED'
                      ? 'hybrid-alert-critical'
                      : 'hybrid-alert-warning'
                  }
                  role="alert"
                >
                  {immediateAlerts.map((msg, i) => (
                    <div key={`${card.drug}-alert-${i}`}>{msg}</div>
                  ))}
                </div>
              )}

              <details className="hybrid-details">
                <summary>Clinical reasoning &amp; dose adjustment criteria</summary>
                <ul>
                  {(card.clinicalReasoning || []).map((item, i) => (
                    <li key={`reason-${i}`}>{item}</li>
                  ))}
                </ul>
                {card.doseAdjustmentCriteria?.length > 0 && (
                  <>
                    <strong>Dose adjustment criteria:</strong>
                    <ul>
                      {card.doseAdjustmentCriteria.map((item, i) => (
                        <li key={`adj-${i}`}>{item}</li>
                      ))}
                    </ul>
                  </>
                )}
                {card.holdCategory && (
                  <div><strong>Hold classification:</strong> {card.holdCategory}</div>
                )}
              </details>

              <details className="hybrid-details">
                <summary>Evidence references &amp; provenance</summary>
                <div><strong>Engine version:</strong> {evaluation.engineVersion || 'N/A'} · Consistency audit: {card.consistencyCheck?.passed ? 'PASSED' : 'QUARANTINED'}</div>
                <div><strong>Subtype:</strong> {card.subtype || 'N/A'}</div>
                <div><strong>Rule ID:</strong> {card.evidenceTraceability?.ruleId || 'N/A (general hold/reference)'}</div>
                <div><strong>Source:</strong> {card.evidenceTraceability?.sourceDocument || 'Unverified'}</div>
                <div><strong>Revision:</strong> {card.evidenceTraceability?.sourceRevisionDate || 'N/A'}</div>
                <div><strong>Section:</strong> {card.evidenceTraceability?.exactSourceSection || 'N/A'}</div>
                <div><strong>Verification:</strong> {card.evidenceTraceability?.evidenceVerificationStatus}</div>
                <div><strong>Lifecycle stage:</strong> {card.evidenceTraceability?.ruleLifecycleStage || 'REFERENCE_ONLY'}</div>
                <div><strong>Clinical approval:</strong> {card.evidenceTraceability?.clinicalApprovalStatus}</div>
              </details>

              {card.treatmentGuidance && (
                <details className="hybrid-details">
                  <summary>Duration, missed-dose &amp; special population guidance</summary>
                  <div><strong>Label duration:</strong> {card.treatmentGuidance.labelFixedDuration}</div>
                  <div><strong>Reassessment:</strong> {card.treatmentGuidance.reassessmentCheckpoint}</div>
                  <div><strong>Food rule:</strong> {card.treatmentGuidance.foodRequirement}</div>
                  <div><strong>Missed dose:</strong> {card.treatmentGuidance.missedDoseProtocol}</div>
                  {evaluation.specialPopulations?.activeFlags?.length > 0 && (
                    <ul>
                      {evaluation.specialPopulations.activeFlags.map((sp) => (
                        <li key={sp.population}><strong>{sp.population}:</strong> {sp.guidance}</li>
                      ))}
                    </ul>
                  )}
                </details>
              )}

              <details className="hybrid-details">
                <summary>DDI details ({card.ddiSummary?.highestSeverity?.replaceAll('_', ' ') || 'NOT RUN'})</summary>
                {ddiEntries.length === 0 ? (
                  <p>No concomitant interacting medications identified in evaluated evidence.</p>
                ) : (
                  <ul>
                    {ddiEntries.map((entry, i) => (
                      <li key={`ddi-${i}`}>
                        <strong>{entry.medicationName}</strong> [{entry.classification}]: {entry.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </details>

              <details className="hybrid-details">
                <summary>Switching &amp; monitoring instructions</summary>
                <div>
                  <strong>Switching:</strong>{' '}
                  {card.switchingSummary?.requested
                    ? `${card.switchingSummary.direction} — ${card.switchingSummary.timingRule} (${card.switchingSummary.inrThreshold})`
                    : 'No anticoagulant switch requested.'}
                </div>
                {card.monitoringRecommendations?.length > 0 && (
                  <ul>
                    {card.monitoringRecommendations.map((m, i) => (
                      <li key={`mon-${i}`}>{m}</li>
                    ))}
                  </ul>
                )}
              </details>
            </article>
          );
        })}
      </div>

      <p className="hybrid-disclaimer">
        <strong>Notice:</strong> {evaluation.universalDisclaimer}
      </p>
    </section>
  );
}
