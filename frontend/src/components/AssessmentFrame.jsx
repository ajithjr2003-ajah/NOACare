import { focusDoseCorrection } from './doseCorrectionNavigation.mjs';
import { useEffect } from 'react';
import './AssessmentFrame.css';
import { LoadingStatus } from '../ui/WorkspaceFeedback.jsx';
import { indiaOnly } from './deploymentScope.mjs';

const regionOptions = [
  { value: 'India', label: 'India' },
  { value: 'USA', label: 'USA' },
  { value: 'EU', label: 'Europe' }
];

const workflowSteps = [
  { number: 1, short: 'Patient', title: 'Patient Details', description: 'Demographics, body measurements and relevant history' },
  { number: 2, short: 'Risk', title: 'Diagnosis & Risk', description: 'Indication, stroke risk, bleeding risk and clinical severity' },
  { number: 3, short: 'Labs', title: 'Laboratory & Vitals', description: 'Renal and hepatic function, CBC, coagulation and vital signs' },
  { number: 4, short: 'Meds', title: 'Medicines & Switching', description: 'Current anticoagulants, concomitant medicines, interactions and transitions' },
  { number: 5, short: 'Review', title: 'Clinical Rule Review', description: 'Regional rule output, evidence limitations, safety alerts and clinician review' }
];

export default function AssessmentFrame({
  saving = false,
  draftStatus = '',
  draftControls,
  correctionFocus,
  onExit,
  onEdit,
  step,
  children,
  regulatoryRegion = '',
  onRegulatoryRegionChange,
  registeredCountry = ''
}) {
  const activeStep = Number(step);
  useEffect(() => {
    if (correctionFocus?.step===activeStep&&focusDoseCorrection(correctionFocus.key,activeStep,document)) return;
    window.scrollTo({ top: 0, behavior: 'auto' });
    document.getElementById('nc81-assessment-content')?.focus({ preventScroll: true });
  }, [activeStep,correctionFocus]);
  return (
    <>
    {saving && <LoadingStatus>Saving assessment. Please wait…</LoadingStatus>}
    <div className="nc-assessment-frame" onChangeCapture={activeStep < 5 ? onEdit : undefined}
      onClickCapture={e => {
        if (activeStep < 5 && e.target.closest('button[aria-pressed],button[role="radio"],.ci-indication,.md-add-button,.md-remove-button,.nc79-clear-entry')) onEdit?.();
      }} inert={saving} aria-busy={saving}>
      <a className="nc81-skip" href="#nc81-assessment-content">Skip to assessment form</a>
      <header className="nc-brand-header">
        {onExit ? (
          <button
            type="button"
            className="nc-brand-button"
            onClick={onExit}
            aria-label="Save progress and return to dashboard"
            title="Save progress and return to dashboard"
          >
            <span className="nc-brand">
              <img className="nc-brand-logo-img" src="/assets/noacare-logo.png" alt="NOACare" />
            </span>
            <span className="nc-brand-divider" aria-hidden="true" />
            <span className="nc-brand-caption">
              <strong className="nc-brand-wordmark">
                <span className="nc-brand-noa">NOA</span>
                <span className="nc-brand-care">Care</span>
              </strong>
            </span>
          </button>
        ) : (
          <div className="nc-brand-button nc-brand-button--static" aria-label="NOACare">
            <span className="nc-brand">
              <img className="nc-brand-logo-img" src="/assets/noacare-logo.png" alt="NOACare" />
            </span>
            <span className="nc-brand-divider" aria-hidden="true" />
            <span className="nc-brand-caption">
              <strong className="nc-brand-wordmark">
                <span className="nc-brand-noa">NOA</span>
                <span className="nc-brand-care">Care</span>
              </strong>
            </span>
          </div>
        )}
        <div className="nc-header-context">CLINICAL ASSESSMENT</div>
      </header>

      <p className="nc79-progress-note">Step {activeStep} of 5 · Recorded steps do not establish clinical clearance</p>
      <nav className="nc-workflow" aria-label="NOACare assessment progress">
        <ol className="nc-workflow-list">
          {workflowSteps.map((item) => {
            const completed = activeStep > item.number;
            const current = activeStep === item.number;
            return (
              <li
                key={item.number}
                className={[
                  'nc-workflow-step',
                  completed ? 'is-complete' : '',
                  current ? 'is-current' : ''
                ].filter(Boolean).join(' ')}
                aria-label={item.title}
                aria-current={current ? 'step' : undefined}
              >
                <div className="nc-workflow-marker" aria-hidden="true">
                  {completed ? '✓' : item.number}
                </div>
                <div className="nc-workflow-copy">
                  <span className="nc-workflow-short">{item.short}</span>
                  <strong>{item.title}</strong>
                  <small className="nc80-sr-only">{item.description}</small>
                </div>
              </li>
            );
          })}
        </ol>
        <div className="nc-workflow-progress" aria-hidden="true">
          <span style={{ width: `${((Math.max(1, Math.min(5, activeStep)) - 1) / 4) * 100}%` }} />
        </div>
      </nav>

      <section className="nc-region-panel" aria-label="Prescribing reference region">
        <div className="nc-region-heading">
          <div>
            <span className="nc-section-eyebrow">REGULATORY CONTEXT</span>
            <label htmlFor="noacare-regulatory-region">
              Prescribing reference region <span aria-hidden="true">*</span>
            </label>
          </div>
          <span className="nc-region-required">Required for regional rule selection</span>
        </div>
        <div className="nc80-region-select"><select
          id="noacare-regulatory-region"
          value={regulatoryRegion}
          onChange={(event) => onRegulatoryRegionChange?.(event.target.value)}
          required
          disabled={indiaOnly || activeStep === 5}
        >
          <option value="">Select region</option>
          {regionOptions.filter(option => !indiaOnly || option.value === 'India').map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select></div>
        <p>
          {indiaOnly ? 'India-only assessment workspace. Historical foreign assessments are not converted to Indian assessments.' : registeredCountry
            ? `Registered account country: ${registeredCountry}. This is only a suggested default; confirm the jurisdiction applicable to this patient's treatment.`
            : 'Select the jurisdiction whose approved product information and clinical references apply to this patient.'}
        </p>
        <p className="nc-region-caution">
          {activeStep === 5
            ? 'The prescribing region is locked during final review so the displayed screening result cannot be mistaken for a result from a different jurisdiction. To change it, return to Medicines & Switching and review the candidate again.'
            : 'Region selection does not imply that every drug, indication or dose pathway is verified or enabled. Unsupported combinations must return an evidence limitation or clinician-review result.'}
        </p>
      </section>

      {draftStatus && <div className="nc-save-note" role="status">{draftStatus}</div>}
      {draftControls}
      {onExit && <button type="button" className="nc104-exit" onClick={onExit}>Return to dashboard</button>}
      <p className="nc-draft-privacy-notice" role="note">
        Unsaved edits are kept only in this open page. Draft autosave starts after patient registration. Save each step before refreshing, closing or signing out, or wait for confirmation that the incomplete draft is saved to the server. Use Next to validate the step.
        To resume a server-saved draft, use the Patient List. Do not enter real patient data in this restricted deployment.
      </p>
      <main id="nc81-assessment-content" tabIndex={-1} className="nc-assessment-content" data-assessment-step={activeStep}>
        {correctionFocus?.step===activeStep&&<p className="nc-save-note" role="status">Review the selected fields using the clinical record. Use Next to validate and continue to the recalculated review.</p>}
        <div key={activeStep} className="nc-page-transition">
          {children}
        </div>
      </main>
      <footer className="nc-assessment-footer">
        <span>NOACare · Clinical decision support only</span>
        <span>Final prescribing decisions remain with the responsible clinician.</span>
      </footer>
    </div>
    </>
  );
}
