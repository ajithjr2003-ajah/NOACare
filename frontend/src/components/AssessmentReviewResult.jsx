import DoseCorrectionLink from './DoseCorrectionLink.jsx';
import {IndiaContinuitySummary} from './IndiaContinuityRecordPanel.jsx';
import IndiaHybridCardsPanel from './IndiaHybridCardsPanel.jsx';
import { isHybridEngineEnabled } from '../config/hybridEngineFlag.mjs';
import IndiaProductDdiEvidence110 from './IndiaProductDdiEvidence110.jsx';
import { indiaIntegratedReview108 } from './indiaIntegratedReview108.mjs';
import {buildIndiaSwitchManagement107} from './indiaSwitchManagement107.mjs';
import { indiaRiskReview } from './indiaRiskReview.mjs';
import { indiaCardioversionReview, INDIA_CARDIOVERSION_GUIDANCE } from './indiaCardioversionReview.mjs';
import { isIndiaRegion } from './indiaIndicationScope.mjs';
import { indiaProductSelectionIssue } from './indiaProductSelection.mjs';
import { useEffect } from 'react';
import { reportSections, installReportPrint, setRecordedSections, groupExactMessages } from '../ui/reportWorkflow81.mjs';
import { displayCrCl, displayStatus, isRecordedLabRows } from '../ui/reviewPresentation.mjs';
import IndiaProductEvidencePanel from './IndiaProductEvidencePanel.jsx';
import './AssessmentReviewResult.css';
import IndiaDoseResolutionGuide from './IndiaDoseResolutionGuide.jsx';
import { getIndiaDoseLabelReference } from './indiaDoseLabelReference.js';
import { getDisplayableDoseCandidate } from './doseCandidateDisplayGuard.js';
import { candidateReviewContextIssue, interactionReviewContextIssue, auxiliaryReviewIssue } from './assessmentReviewContext.mjs';
import { reviewInputBindingIssue } from './reviewInputBinding.mjs';
import { indiaDoseOutcome } from './indiaDoseOutcome.mjs';

const INTERNAL_KEYS = new Set([
  'assessmentinputs',
  'warnings',
  'components',
  'rawdata',
  'metadata',
  'patientid',
  'interactionreview',
  'additionalclinicalrulereview',
  'rivaroxabanreview',
  'dosecandidatereview', 'auxiliaryreviewcontext', 'switchingreview', 'switchingsourceprofile', 'reviewinputbinding',
  'indiacontinuityrecord', 'hybridadaptivereview', 'switchingmanagement107', 'switch107inrtime', 'switch107confirmed', 'indiaintegrationversion',
  'serumcreatinine', 'serumcreatinineunit', 'serumcreatinineraw', 'creatinineunit', 'creatinineraw',
  'creatinine',
  'crcl',
  'cockcroftgaultcrcl',
  'crclcalculation'
]);

const LABEL_OVERRIDES = {
  crcl: 'Cockcroft–Gault CrCl',
  bmi: 'BMI',
  nvaf: 'NVAF',
  dvt: 'DVT',
  pe: 'PE',
  hasbled: 'HAS-BLED',
  chads2vasc: 'CHA₂DS₂-VASc',
  vtebleed: 'VTE-BLEED',
  spesi: 'sPESI',
  aftype: 'AF type',
  vtetype: 'VTE type',
  lvtcause: 'LVT cause',
  sbp: 'Systolic BP', dbp: 'Diastolic BP', egfr: 'eGFR',
  ast: 'AST', alt: 'ALT', inr: 'INR', pt: 'PT', aptt: 'aPTT', spo2: 'SpO₂', childpugh: 'Child–Pugh',
  lvt: 'Left ventricular thrombus'
};

const normaliseKey = (key) =>
  String(key).replace(/[_-]/g, '').toLowerCase();

const formatLabel = (key) => {
  const normalised = normaliseKey(key);

  if (LABEL_OVERRIDES[normalised]) {
    return LABEL_OVERRIDES[normalised];
  }

  return String(key)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const isEmpty = (value) =>
  value === null ||
  value === undefined ||
  value === '';

const formatEvidenceReference = (item) => {
  if (!item || typeof item !== 'object') return String(item ?? '');

  const parts = [];
  const title = item.documentTitle || item.title || item.label;

  if (title) parts.push(String(title));
  if (item.region) parts.push(`Region: ${item.region}`);
  if (item.documentType) {
    parts.push(`Document type: ${String(item.documentType).replace(/_/g, ' ')}`);
  }
  if (item.section) parts.push(`Section: ${item.section}`);
  if (item.publicationDate) parts.push(`Publication date: ${item.publicationDate}`);
  if (item.version) parts.push(`Version: ${item.version}`);
  if (item.verificationStatus) {
    parts.push(`Evidence status: ${String(item.verificationStatus).replace(/_/g, ' ')}`);
  }
  if (item.note) parts.push(`Note: ${item.note}`);

  return parts.length ? parts.join(' — ') : 'Evidence metadata available; source details require verification.';
};
const formatValue = (value) => {
  if (isEmpty(value)) return 'Not assessed';

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (Array.isArray(value)) {
    if (!value.length) return 'None recorded';

    return value.map((item) => {
      if (item === null || item === undefined) return '';

      if (typeof item !== 'object') return String(item);

      // Evidence records have bibliographic fields rather than alert text.
      if (item.documentTitle || item.documentType || item.sourceId) {
        return formatEvidenceReference(item);
      }

      // Interaction alerts are objects; render their clinical text instead
      // of JavaScript's unhelpful default "[object Object]" string.
      const title = item.title || item.name || item.type || '';
      const medicine = item.medicine || item.drug || item.medication || '';
      const message =
        item.message ||
        item.description ||
        item.summary ||
        item.interaction ||
        item.recommendation ||
        '';

      const parts = [
        title,
        medicine ? `Medicine: ${medicine}` : '',
        message
      ].filter(Boolean);

      return parts.length ? parts.join(' — ') : JSON.stringify(item);
    }).filter(Boolean).join(' | ');
  }

  if (typeof value === 'object') {
    if (value.documentTitle || value.documentType || value.sourceId) {
      return formatEvidenceReference(value);
    }
    return JSON.stringify(value);
  }

  return String(displayStatus(value));
};

const getEntries = (data) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return [];
  }

  return Object.entries(data).filter(([key]) => {
    return !INTERNAL_KEYS.has(normaliseKey(key));
  });
};

function RecordedLabTable({ rows }) {
  return <div className="nc79-lab-table-wrap" tabIndex={0} role="region" aria-label="Recorded laboratory interpretation">
    <table className="nc79-lab-table"><caption>Saved interpretation — verify local laboratory intervals</caption>
      <thead><tr><th scope="col">Measurement</th><th scope="col">Recorded value</th><th scope="col">Status</th><th scope="col">Reference and interpretation</th></tr></thead>
      <tbody>{rows.map((row,index)=><tr key={`${row.name}-${index}`}><th scope="row">{row.name}</th><td>{isEmpty(row.value) ? 'Not assessed' : `${formatValue(row.value)} ${row.unit}`}</td><td>{row.status}</td><td>{row.range}<br/>{row.detail}</td></tr>)}</tbody>
    </table>
  </div>;
}
function DetailGrid({ data }) {
  const entries = getEntries(data);

  if (!entries.length) {
    return <p className="review-empty">No information recorded.</p>;
  }

  return (
    <div className="review-detail-grid">
      {entries.map(([key, value]) => {
        if (key === "rows" && isRecordedLabRows(value)) return <div className="review-nested" key={key}><RecordedLabTable rows={value}/></div>;
        if (isEmpty(value)) {
          return (
            <div className="review-detail" key={key}>
              <span>{formatLabel(key)}</span>
              <strong className="not-assessed">Not assessed</strong>
            </div>
          );
        }

        if (typeof value === 'object' && !Array.isArray(value)) {
          const nestedEntries = getEntries(value);

          if (!nestedEntries.length) return null;

          return (
            <div className="review-nested" key={key}>
              <h4>{formatLabel(key)}</h4>
              <DetailGrid data={value} />
            </div>
          );
        }

        return (
          <div className="review-detail" key={key}>
            <span>{formatLabel(key)}</span>
            <strong>{formatValue(value)}</strong>
          </div>
        );
      })}
    </div>
  );
}

function ReviewSection({ number, title, data, defaultOpen = false }) {
  return (
    <details
      className="review-section"
      id={`nc80-record-${number}`}
      open={defaultOpen}
    >
      <summary>
        <span className="review-section-number">{number}</span>
        <span className="review-section-title">{title}</span>
        <span className="review-section-action">View details</span>
      </summary>

      <div className="review-section-content">
        <DetailGrid data={data} />
      </div>
    </details>
  );
}


const getMedicineList = (medication = {}) => {
  const candidates = [
    medication.medicines,
    medication.concomitantMedications,
    medication.medications,
    medication.currentMedicines
  ];
  return candidates.find(Array.isArray) || [];
};

const getSavedInteractionReview = (medication = {}) => {
  const result = medication?.interactionReview;
  return result && typeof result === 'object' ? result : null;
};

const getClinicalRuleReview = (medication = {}) => {
  const additional = medication?.additionalClinicalRuleReview;
  const rivaroxaban = medication?.rivaroxabanReview;
  if (additional && typeof additional === 'object') return additional;
  if (rivaroxaban && typeof rivaroxaban === 'object') return rivaroxaban;
  return null;
};

const getRuleFlags = (result) =>
  Array.isArray(result?.flags) ? result.flags : [];

const getStatusTone = (status = '') => {
  const value = String(status).toUpperCase();
  if (value.includes('BLOCK')) return 'high';
  if (value.includes('MANUAL') || value.includes('REVIEW')) return 'review';
  if (value.includes('ALLOW') || value.includes('ASSESSMENT_COMPLETE')) return 'info';
  return 'unknown';
};

const getAlertMessage = (alert) => {
  if (typeof alert === 'string') return alert;
  if (!alert || typeof alert !== 'object') return String(alert ?? '');
  return (
    alert.message ||
    alert.description ||
    alert.summary ||
    alert.interaction ||
    alert.title ||
    JSON.stringify(alert)
  );
};

function InteractionReviewPanel({ medication, region: assessmentRegion, indication, patient, clinicalInfo, laboratoryVitals, indiaReplayIssue }) {
  const result = getSavedInteractionReview(medication);
  const alerts = Array.isArray(result?.alerts) ? result.alerts : [];
  const storedContextIssue = result ? (indiaReplayIssue || interactionReviewContextIssue(result, {
    region: assessmentRegion, indication, drug: medication?.noacUnderAssessment
  }) || reviewInputBindingIssue(result.reviewInputBinding, { patient, clinicalInfo, laboratoryVitals, medicationDetails: medication })) : null;
  const reviewStatus = storedContextIssue ? 'OUTDATED — repeat interaction screening' : result?.reviewStatus || result?.status || '';
  const anticoagulant =
    result?.checkedAnticoagulant ||
    result?.anticoagulant ||
    medication.anticoagulantName ||
    medication.noacUnderAssessment ||
    medication.newAnticoagulant ||
    medication.currentAnticoagulant ||
    '';
  const region = result?.regulatoryRegion || '';

  return (
    <section id="nc80-ddi" className="review-interaction-panel">
      <div className="review-interaction-heading">
        <div>
          <p className="review-eyebrow">MEDICATION SAFETY SCREENING</p>
          <h3>Interaction &amp; bleeding-risk review</h3>
          <p>Recorded screening findings from Step 4.</p>
        </div>
        <span className={alerts.length ? 'review-alert-count has-alerts' : 'review-alert-count'}>
          {alerts.length} {alerts.length === 1 ? 'alert' : 'alerts'}
        </span>
      </div>

      {storedContextIssue && (
        <p role="alert" className="review-dose-candidate-note">
          This saved interaction review is out of date: {storedContextIssue} Return to Medication Details and repeat screening. The findings below remain visible for audit, but must not be treated as current clearance.
        </p>
      )}
      {result ? (
        <>
          <div className="review-interaction-meta">
            {anticoagulant && <span><strong>Candidate NOAC:</strong> {formatValue(anticoagulant)}</span>}
            {region && <span><strong>Region:</strong> {formatValue(region)}</span>}
            {reviewStatus && <span><strong>Status:</strong> {formatValue(reviewStatus)}</span>}
          </div>

          {alerts.length ? (
            <div className="review-interaction-alerts">
              {alerts.map((alert, index) => {
                const priority = String(
                  alert?.priority || alert?.severity || alert?.level || ''
                ).toLowerCase();
                const title = alert?.title || alert?.name || 'Potential medication interaction';
                const medicine = alert?.medicine || alert?.drug || alert?.medication;
                const message = getAlertMessage(alert);
                const evidence = alert?.evidenceRefs || alert?.sources || alert?.source;

                return (
                  <article className={`review-interaction-alert ${priority.includes('high') || priority.includes('block') ? 'high' : ''}`} key={`${title}-${index}`}>
                    <div className="review-alert-title-row">
                      <h4>{title}</h4>
                      {priority && <span>{priority}</span>}
                    </div>
                    {medicine && <p><strong>Medicine:</strong> {formatValue(medicine)}</p>}
                    <p>{message === title ? '' : message}</p>
                    {evidence && <p><strong>Evidence reference:</strong> {formatValue(evidence)}</p>}
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="review-interaction-empty">
              {storedContextIssue
                ? 'The stored screening does not apply to the current assessment. No current interaction clearance is available.'
                : 'No interaction alerts were recorded by the current screening rules. This is not confirmation that the medication combination is safe.'}
            </p>
          )}

          {!storedContextIssue && isIndiaRegion(assessmentRegion) && result.managementReview?.version==='INDIA-DDI-106' && Array.isArray(result.managementReview.rows) && <div className="review-interaction-alerts">
            <h4>Recorded DDI management — review only</h4>
            {Array.isArray(result.managementReview.combined) && result.managementReview.combined.map((message,index)=><p key={index}>{message}</p>)}
            {result.managementReview.rows.map((row,index)=><article className="review-interaction-alert" key={index}><h4>{formatValue(row.name)} — {formatValue(row.priority)}</h4>{Array.isArray(row.actions) && row.actions.map((action,i)=><p key={i}>{action}</p>)}<IndiaProductDdiEvidence110 evidence={row.productEvidence110} /></article>)}
            <p>These recorded management findings are recomputed by the server at workflow completion. They do not establish clinical clearance.</p>
          </div>}
          {result.disclaimer && <p className="review-interaction-disclaimer">{result.disclaimer}</p>}
        </>
      ) : (
        <p className="review-interaction-empty">
          No saved interaction-screening result was found in Step 4. Confirm that
          medication screening was completed and saved. Absence of a result is not
          evidence that the medicines are safe together.
        </p>
      )}
    </section>
  );
}

function ClinicalRuleReviewPanel({ medication, contextIssue }) {
  const result = getClinicalRuleReview(medication);
  const flags = getRuleFlags(result);
  const status = contextIssue && result ? 'OUTDATED — repeat medication assessment' : result?.status || '';
  const tone = contextIssue && result ? 'review' : getStatusTone(status);
  const drug = result?.drug || medication?.noacUnderAssessment || medication?.newAnticoagulant || medication?.currentAnticoagulant || (medication?.noacUnderAssessment ? 'Selected NOAC' : 'No candidate NOAC selected');
  const isRivaroxaban = String(drug).toLowerCase() === 'rivaroxaban';

  return (
    <section id="nc80-rules" className="review-rule-panel">
      <div className="review-rule-heading">
        <div>
          <p className="review-eyebrow">DRUG-SPECIFIC SCREENING</p>
          <h3>{drug} clinical-rule review</h3>
          <p>Saved regional rule-engine output from Step 4.</p>
        </div>
        {status ? (
          <span className={`review-rule-status ${tone}`}>{formatValue(status)}</span>
        ) : (
          <span className="review-rule-status unknown">Status unavailable</span>
        )}
      </div>

      {result && contextIssue && <p role="alert" className="review-dose-candidate-note">Saved drug-specific findings are historical, not current: {contextIssue} Return to Medication Details and repeat assessment.</p>}
      {result ? (
        <>
          <div className="review-interaction-meta">
            {result.ruleVersion && <span><strong>Rule version:</strong> {formatValue(result.ruleVersion)}</span>}
            {result.region && <span><strong>Region:</strong> {formatValue(result.region)}</span>}
            {result.indication && <span><strong>Indication:</strong> {formatValue(result.indication)}</span>}
            {result.sourceSet && <span><strong>Source set:</strong> {formatValue(result.sourceSet)}</span>}
          </div>

          {flags.length ? (
            <div className="review-interaction-alerts">
              {flags.map((flag, index) => {
                const severity = String(flag?.severity || 'REVIEW').toLowerCase();
                const code = flag?.code || `RULE_FLAG_${index + 1}`;
                return (
                  <article
                    className={`review-interaction-alert ${severity.includes('block') || severity.includes('high') ? 'high' : ''}`}
                    key={`${code}-${index}`}
                  >
                    <div className="review-alert-title-row">
                      <h4>{formatValue(code).replace(/_/g, ' ')}</h4>
                      <span>{severity}</span>
                    </div>
                    <p>{getAlertMessage(flag)}</p>
                    {(flag?.evidenceRefs || flag?.sources || flag?.source) && (
                      <p><strong>Evidence reference:</strong> {formatValue(flag.evidenceRefs || flag.sources || flag.source)}</p>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="review-interaction-empty">
              No drug-specific flags were returned by this rule evaluation. This
              does not establish that treatment is appropriate or safe.
            </p>
          )}

          {result.disclaimer && <p className="review-interaction-disclaimer">{result.disclaimer}</p>}
        </>
      ) : (
        <p className="review-interaction-empty">
          No saved drug-specific rule result was found. Confirm that the selected
          anticoagulant was screened in Step 4. Do not interpret a missing result
          as a negative screen.
        </p>
      )}

      {isRivaroxaban && (
        <p className="review-interaction-disclaimer">
          Rivaroxaban's regional rule result is shown separately from the general
          interaction screen. Review both sections.
        </p>
      )}
    </section>
  );
}



function DoseCandidateReviewPanel({ medication, region, indication, patient, clinicalInfo, laboratoryVitals, onCorrect, integratedReview }) {
  const labelReference = getIndiaDoseLabelReference({ region, indication,
    drug: medication?.noacUnderAssessment, profile: medication?.apixabanProfile });
  const result = medication?.doseCandidateReview;
  const flags = Array.isArray(result?.flags) ? result.flags : [];

  let unboundCandidate = getDisplayableDoseCandidate(result);
  const procedure = isIndiaRegion(region) ? indiaCardioversionReview(clinicalInfo, medication?.noacUnderAssessment, medication) : null;
  const procedureIssue = procedure && procedure.status !== 'NOT_REQUESTED' && (!procedure.allowExistingInitiationCandidate || unboundCandidate?.ruleId !== 'APIXABAN_INDIA_NVAF_CARDIOVERSION_START' || medication?.isSwitching !== 'No' || !['','NONE'].includes(String(medication?.currentAnticoagulant ?? '').trim().toUpperCase()) || !['','NONE'].includes(String(clinicalInfo?.currentAnticoagulant ?? '').trim().toUpperCase())) ? 'Repeat cardioversion specialist assessment; no current procedural candidate.' : null;
  const savedContextIssue = (isIndiaRegion(region) ? indiaProductSelectionIssue(medication) : null) || procedureIssue || (unboundCandidate ? (candidateReviewContextIssue(unboundCandidate, {
    region, indication, drug: medication?.noacUnderAssessment
  }) || reviewInputBindingIssue(result?.reviewInputBinding, { patient, clinicalInfo, laboratoryVitals, medicationDetails: medication })) : null);
  const indian = ['INDIA','IN'].includes(String(region || '').trim().toUpperCase());
  const inputContext = { patient, clinicalInfo, laboratoryVitals, medicationDetails: medication };
  const indiaOutcome = indian ? indiaDoseOutcome({region, indication, drug:medication?.noacUnderAssessment,
    profile:medication?.confirmedIndiaProfile, doseReview:result, ddi:medication?.interactionReview,
    switching:medication?.switchingReview, isSwitching:medication?.isSwitching, target:medication?.newAnticoagulant,
    contextIssue: savedContextIssue || reviewInputBindingIssue(result?.reviewInputBinding,inputContext) || (!integratedReview?.currentWorkflowRecorded ? 'Repeat Medication Details using the current integrated review before interpreting a provisional candidate.' : null),
    ddiContextIssue: reviewInputBindingIssue(medication?.interactionReview?.reviewInputBinding,inputContext),
    switchContextIssue: medication?.isSwitching==='Yes' ? auxiliaryReviewIssue(medication,{region,indication,patient,clinicalInfo,laboratoryVitals}) : null,
    replayChecks: integratedReview?.replayChecks ?? null
  }) : null;
  if (indian) unboundCandidate = indiaOutcome?.candidate ?? null;
  const candidate = savedContextIssue ? null : unboundCandidate;
  const status = String(indiaOutcome?.status || result?.status || 'NOT_ASSESSED');
  const statusTone = status.includes('BLOCK') ? 'high'
    : candidate ? 'review' : 'unknown';

  return (
    <section id="nc80-dose" className="review-dose-candidate-panel" aria-labelledby="dose-candidate-heading">
      <div className="review-dose-candidate-heading">
        <div>
          <p className="review-eyebrow">UNIFIED NOAC DOSE-CANDIDATE ENGINE</p>
          <h3 id="dose-candidate-heading">Dose candidate &amp; clinician review</h3>
          <p>Generated from the saved Step 4 patient assessment and selected regional rule profile.</p>
        </div>
        <span className={`review-rule-status ${statusTone}`}>{formatValue(status)}</span>
      </div>

      {candidate ? (
          <div className="review-dose-candidate-grid">
            <div className="review-dose-candidate-value">
              <span>Provisional dose</span>
              <strong>{formatValue(candidate.dose)}</strong>
            </div>
            <div className="review-dose-candidate-value">
              <span>Frequency</span>
              <strong>{formatValue(candidate.frequency)}</strong>
            </div>
            <div className="review-dose-candidate-value">
              <span>Route</span>
              <strong>{formatValue(candidate.route)}</strong>
            </div>
            <div className="review-dose-candidate-value">
              <span>Indication</span>
              <strong>{formatValue(candidate.indication)}</strong>
            </div>
            <div className="review-dose-candidate-value">
              <span>Region</span>
              <strong>{formatValue(candidate.region)}</strong>
            </div>
          </div>
      ) : (
        <div className="review-dose-candidate-grid nc79-withheld" role="status"><div className="review-dose-candidate-value"><span>Dose</span><strong>Not determined</strong></div><div className="review-dose-candidate-value"><span>Frequency</span><strong>Not determined</strong></div></div>
      )}
      <p className="nc79-review-note">Decision support only — not a prescribing order or clinical approval.</p>
          <details className="review-dose-candidate-note">
            <summary>Regional apixaban prescribing-information references</summary>
            <p>
              Reference library only. These documents do not establish
              patient eligibility or confirm the selected product.
            </p>
            <ul>
              <li>
                <strong>India:</strong> Pfizer Eliquis prescribing
                information, April 2025.
                Verify the marketed product and current Indian authorisation.
              </li>
              <li>
                <strong>Europe:</strong> EMA Eliquis product information.
                Confirm the current applicable SmPC revision.
              </li>
              <li>
                <strong>USA:</strong> FDA Eliquis prescribing information,
                June 2026, Reference ID 5822317.
                Confirm the current applicable revision.
              </li>
            </ul>
            <p>
              Review the applicable indication, treatment phase,
              renal function, hepatic function, contraindications
              and interactions before determining a regimen.
            </p>
            <p>
              Do not transfer dose criteria between jurisdictions
              or assume that different brands share identical
              authorised prescribing instructions.
            </p>
          </details>
      {['INDIA', 'IN'].includes(String(region || '').trim().toUpperCase()) && (
        <IndiaProductEvidencePanel drug={medication?.noacUnderAssessment} indication={indication} packMode={medication?.indiaPackMode} confirmedProfile={medication?.confirmedIndiaProfile} />
      )}
      {candidate && labelReference && (
        <details className="review-dose-candidate-note">
          <summary>Indian Eliquis label reference — not a patient dose</summary>
          <p>Documentary information only. Do not use this reference to initiate or change treatment. Existing safety findings take precedence.</p>
          <ul>{labelReference.rows.map(row => <li key={row}>{row}</li>)}</ul>
          <p>{labelReference.source}. Verify current product authorisation, renal and hepatic function, interactions and contraindications independently.</p>
        </details>
      )}
      {indian&&!candidate&&<IndiaDoseResolutionGuide input={{region,indication,drug:medication?.noacUnderAssessment,patient,clinicalInfo,laboratoryVitals,medication}} outcome={indiaOutcome} onCorrect={onCorrect}/>}
      {result?.evidence && (
        <div className="review-dose-candidate-note">
          <h4>Regional evidence configuration</h4>
          <p>{result.evidence.status}: {result.evidence.document || 'No applicable product information established.'}</p>
          <p>Prototype configuration only. Current product authorisation and independent clinical validation remain required.</p>
        </div>
      )}
      {!candidate && (
        <div className="review-dose-candidate-note" role="status">
          <h4>Dose and frequency assessment</h4>

          {indiaOutcome && <><p><strong>DDI outcome:</strong> {formatValue(indiaOutcome.ddiStatus)}. <strong>Switching outcome:</strong> {formatValue(indiaOutcome.switchStatus)}.</p>
            {indiaOutcome.issues.length>0&&<><strong>Resolve before recalculation</strong><ul>{groupExactMessages(indiaOutcome.issues).map(({message,count})=><li key={message}>{message}{count>1 && <small> ({count} identical occurrences)</small>}<DoseCorrectionLink target={indiaOutcome.issueActions?.find(item=>item.message===message)?.target??'product'} onCorrect={onCorrect}/></li>)}</ul></>}
            <p>Re-enter missing or corrected clinical information and repeat Medication Details. No estimated patient dose is supplied from assumed data.</p></>}

          <p>
            {savedContextIssue
              ? `Saved dose assessment is out of date: ${savedContextIssue} Return to Medication Details and repeat the assessment.`
              : result?.reason ||
                'A patient-specific regimen cannot be established from the available assessment.'}
          </p>

          <p>
            Review the clinical safety findings, renal and hepatic
            function, medication interactions, treatment indication,
            treatment phase and selected regional product information.
          </p>

          <p>
            If anticoagulant switching is selected, independently
            verify the target anticoagulant regimen and transition
            requirements before changing treatment.
          </p>

          <p>
            <strong>Final decision:</strong> Treating physician.
            This assessment is not a prescription.
          </p>
        </div>
      )}

      {candidate ? (
        <>
          {candidate.treatmentPhase && (
            <p className="review-dose-candidate-note"><strong>Treatment phase:</strong> {formatValue(candidate.treatmentPhase)}</p>
          )}
          {Array.isArray(candidate.instructions) && candidate.instructions.length > 0 && (
            <div className="review-dose-candidate-note">
              <strong>Label-related instructions for review</strong>
              <ul>{candidate.instructions.map((item, index) => <li key={`${index}-${item}`}>{formatValue(item)}</li>)}</ul>
            </div>
          )}
          {Array.isArray(candidate.reductionReasons) && candidate.reductionReasons.length > 0 && (
            <p className="review-dose-candidate-note"><strong>Dose-reduction criteria:</strong> {formatValue(candidate.reductionReasons)}</p>
          )}
          <div className="review-dose-evidence">
            <strong>Evidence profile</strong>
            <p>{formatValue(candidate.sourceProfile || candidate.sourceReference || 'Source profile not returned')}</p>
            {candidate.sourceVersion && <p><strong>Version:</strong> {formatValue(candidate.sourceVersion)}</p>}
            {candidate.sourceSections?.length > 0 && <p><strong>Sections:</strong> {formatValue(candidate.sourceSections)}</p>}
            {candidate.ruleId && <p><strong>Rule identifier:</strong> {formatValue(candidate.ruleId)}</p>}
            {candidate.ruleVersion && <p><strong>Rule version:</strong> {formatValue(candidate.ruleVersion)}</p>}
          </div>
        </>
      ) : (
        <div className="review-dose-candidate-unavailable" role="status">
          <strong>No dose candidate generated.</strong>
          <p>{formatValue(result?.reason || 'The required patient information or a supported regional pathway is unavailable.')}</p>
        </div>
      )}

      {flags.length > 0 && (
        <div className="review-dose-candidate-flags">
          <h4>Clinical flags and unresolved checks</h4>
          {flags.map((flag, index) => (
            <article key={`${flag?.code || 'FLAG'}-${index}`}>
              <strong>{formatValue(flag?.code || 'Clinical review')}</strong>
              <span>{formatValue(flag?.severity || 'REVIEW')}</span>
              <p>{formatValue(flag?.message || flag)}</p>
            </article>
          ))}
        </div>
      )}

      <p className="review-dose-candidate-disclaimer">
        {formatValue(result?.reason)}
        {' '}This is a non-actionable decision-support candidate, not a prescription, treatment authorisation or switching instruction. A qualified clinician must independently verify the current product information and the complete patient record.
      </p>
    </section>
  );
}


const getClinicalOutcome = (medication = {}, contextIssue = null) => {
  const result = getClinicalRuleReview(medication);
  if (!result || typeof result !== 'object') {
    return {
      level: 'NOT_ASSESSED',
      label: 'Clinical rule assessment not available',
      explanation: 'No saved drug-specific result was found. Do not interpret missing results as a negative screen.'
    };
  }

  if (contextIssue) return { level: 'REVIEW', label: 'Saved clinical review is outdated', explanation: 'Repeat medication assessment. Historical findings cannot establish current eligibility.' };

  const rawStatus = result.clinicalStatus || result.status;
  const status = typeof rawStatus === 'string' ? rawStatus.toUpperCase() : '';
  const flags = getRuleFlags(result);
  const hasBlock = status.includes('BLOCK') || status.includes('CONTRAINDICAT') ||
    flags.some((flag) => [flag?.severity, flag?.clinicalSeverity].some(value => typeof value === 'string' && ['BLOCK','HIGH','CRITICAL','CONTRAINDICATED'].includes(value.toUpperCase())));
  if (hasBlock) {
    return {
      level: 'BLOCK',
      label: 'Blocking concern recorded',
      explanation: 'A blocking status or alert is present. Do not treat this output as an actionable dose or treatment recommendation.'
    };
  }

  const informational = value => typeof value === 'string' && ['INFO','INFORMATIONAL'].includes(value.toUpperCase());
  const hasReview = !status || !Array.isArray(result.flags) || ['REVIEW', 'MANUAL', 'REQUIRED', 'UNKNOWN', 'ERROR', 'UNAVAILABLE'].some((token) => status.includes(token)) ||
    flags.some((flag) => !informational(flag?.severity) || (flag?.clinicalSeverity != null && !informational(flag.clinicalSeverity)));
  if (hasReview) {
    return {
      level: 'REVIEW',
      label: 'Clinician review required',
      explanation: 'The saved rule output contains review requirements or non-informational alerts. Resolve them through an authorized clinician.'
    };
  }

  return {
    level: 'INFO',
    label: 'No blocking alert in saved rule output',
    explanation: 'This is not confirmation of safety or prescribing eligibility. Independent clinical verification remains required.'
  };
};

export default function AssessmentReviewResult({
  assessmentData = {},
  onBack,
  onDoseCorrection,
  onDashboard,
  reportMode = false
}) {
  const patient = assessmentData.patient || {};
  const clinical = assessmentData.clinicalInfo || {};
  const labs = assessmentData.laboratoryVitals || {};
  const medication = assessmentData.medicationDetails || {};
  const currentSerumCreatinine =
    labs.serumCreatinine ?? labs.creatinine ?? patient.creatinine;
  const currentCrCl =
    labs.crcl ?? labs.cockcroftGaultCrCl ?? patient.crcl;

  const patientId =
    patient.patientId ||
    patient.id ||
    medication.patientId ||
    'Not available';

  const indication =
    clinical.indication ||
    clinical.primaryIndication ||
    'Not specified';

  const cardioversion = isIndiaRegion(assessmentData.regulatoryRegion) ? indiaCardioversionReview(clinical, medication.noacUnderAssessment, medication) : null;
  const indiaRiskRows = isIndiaRegion(assessmentData.regulatoryRegion) ? indiaRiskReview(patient, clinical, labs, medication) : [];
  const integrated108 = indiaIntegratedReview108({region:assessmentData.regulatoryRegion,patient,clinicalInfo:clinical,laboratoryVitals:labs,medicationDetails:medication});
  const medicinesCount = getMedicineList(medication).length;
  const auxiliaryIssue = auxiliaryReviewIssue(medication, { region: assessmentData.regulatoryRegion, indication: clinical.indication, patient, clinicalInfo: clinical, laboratoryVitals: labs }) || (integrated108 && !integrated108.currentWorkflowRecorded ? 'Saved Indian clinical outputs could not be reproduced; repeat Medication Details.' : null);
  const currentSwitchManagement107 = !auxiliaryIssue && medication.switchingManagement107 ? buildIndiaSwitchManagement107({region:assessmentData.regulatoryRegion,patient,clinicalInfo:clinical,laboratoryVitals:labs,medicationDetails:medication,switchingReview:medication.switchingReview}) : null;
  const savedOutcome = getClinicalOutcome(medication, auxiliaryIssue);
  const clinicalOutcome = savedOutcome.level === 'INFO' && cardioversion && cardioversion.status !== 'NOT_REQUESTED' && !cardioversion.allowExistingInitiationCandidate ? { level: 'REVIEW', label: 'Cardioversion specialist review required', explanation: 'No procedural clearance or current procedural candidate.' } : savedOutcome;

  const recordedSections = [
    assessmentData.patient,
    assessmentData.clinicalInfo,
    assessmentData.laboratoryVitals,
    assessmentData.medicationDetails
  ].filter(
    (section) =>
      section &&
      typeof section === 'object' &&
      Object.keys(section).length > 0
  ).length;

  const allSectionsRecorded = recordedSections === 4;
  const missingSections = [
    ['Patient details', assessmentData.patient],
    ['Clinical information', assessmentData.clinicalInfo],
    ['Laboratory data', assessmentData.laboratoryVitals],
    ['Medication history', assessmentData.medicationDetails]
  ].filter(([, section]) => !section || typeof section !== 'object' || Object.keys(section).length === 0)
    .map(([label]) => label);

  const jumpToReviewSection = (id) => {
    const target = document.getElementById(id);
    if (!target) return;
    if (target.tagName === 'DETAILS') target.open = true;
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
    const focusTarget = target.querySelector('summary') || target;
    if (focusTarget === target) target.setAttribute('tabindex', '-1');
    focusTarget.focus({ preventScroll: true });
  };
  useEffect(() => installReportPrint(window, document), []);
  const handlePrint = () => { window.print(); };
  const setRecordsOpen = (open) => setRecordedSections(document, open);

  return (
    <div className="review-page">
      <div className="review-header">
        <div>
          <p className="review-eyebrow">NOACARE · PATIENT ASSESSMENT</p>
          <h1>Review &amp; Report</h1>
          <p className="review-subtitle">
            {reportMode ? 'Completed assessment record. Current display safeguards apply to the saved information.' : 'Review the recorded information before completing this assessment.'}
          </p>
          <p className="review-subtitle review-candidate-note">
            The candidate NOAC is assessed separately from current anticoagulant therapy.
            This report is not a prescribing order.
          </p>
        </div>

        <div className="review-step">{reportMode ? 'SAVED RECORD' : 'STEP 05 / 05'}</div>
      </div>

      <div className="review-progress">
        {['Patient', 'Clinical', 'Laboratory', 'Medication', 'Review'].map(
          (step, index) => (
            <div className="review-progress-item" key={step}>
              <span className={index === 4 ? 'current' : 'completed'}>
                {index === 4 ? '5' : '✓'}
              </span>
              <small>{step}</small>
            </div>
          )
        )}
      </div>

      <section className="review-patient-banner">
        <div>
          <span>ASSESSMENT PATIENT</span>
          <h2>{patientId}</h2>
        </div>
        <div className="review-status">
          <span className={allSectionsRecorded ? 'status-dot green' : 'status-dot amber'} />
          {allSectionsRecorded ? '4 sections recorded' : 'Some sections not recorded'}
        </div>
      </section>

      <section className={`review-clinical-outcome outcome-${clinicalOutcome.level.toLowerCase()}`} role="status" aria-live="polite">
        <div className="review-outcome-indicator" aria-hidden="true">
          {clinicalOutcome.level === 'BLOCK' ? '!' : clinicalOutcome.level === 'REVIEW' ? '!' : clinicalOutcome.level === 'INFO' ? 'i' : '?'}
        </div>
        <div className="review-outcome-copy">
          <span className="review-eyebrow">DRUG-SPECIFIC CLINICAL STATUS</span>
          <h2>{clinicalOutcome.label}</h2>
          <p>{clinicalOutcome.explanation}</p>
        </div>
        <span className="review-outcome-code">{clinicalOutcome.level.replace('_', ' ')}</span>
      </section>

      <div className="review-summary-grid">
        <div className="review-summary-card">
          <span>Patient ID</span>
          <strong>{patientId}</strong>
        </div>

        <div className="review-summary-card">
          <span>Clinical indication</span>
          <strong>{formatValue(indication)}</strong>
        </div>

        <div className="review-summary-card">
          <span>Medicines recorded</span>
          <strong>{medicinesCount}</strong>
        </div>

        <div className="review-summary-card">
          <span>Current anticoagulant</span>
          <strong>
            {formatValue(
              medication.anticoagulantName ||
              medication.currentAnticoagulant ||
              clinical.currentAnticoagulant
            )}
          </strong>
        </div>
        <div className="review-summary-card review-candidate-card">
          <span>Candidate NOAC under assessment</span>
          <strong>{formatValue(medication.noacUnderAssessment)}</strong>
          <small>Screening target only — not a prescription</small>
        </div>
        <div className="review-summary-card review-region-card">
          <span>Prescribing reference region</span>
          <strong>{formatValue(assessmentData.regulatoryRegion)}</strong>
        </div>
      </div>

      {!medication.noacUnderAssessment && (
        <div className="review-candidate-missing" role="alert">
          <strong>Candidate NOAC not selected.</strong>
          Drug-specific clinical-rule and interaction screening cannot be interpreted
          until a candidate NOAC is selected and the assessment is saved again.
        </div>
      )}

      <nav id="nc81-index" className="nc80-review-nav nc81-review-index" aria-label="Clinical report sections">
        <span className="nc81-index-label">Jump to section</span>
        {reportSections(medication.isSwitching === 'Yes').map(([id, label]) => <button type="button" key={id} onClick={() => jumpToReviewSection(id)}>{label}</button>)}
        <div className="nc81-record-controls" aria-label="Recorded details controls">
          <button type="button" onClick={() => setRecordsOpen(true)}>Expand recorded details</button>
          <button type="button" onClick={() => setRecordsOpen(false)}>Collapse recorded details</button>
        </div>
      </nav>
      <div className="review-main-grid">
        <main className="review-sections">
          <IndiaContinuitySummary context={{region:assessmentData.regulatoryRegion,clinicalInfo:clinical,laboratoryVitals:labs,medicationDetails:medication}} record={medication.indiaContinuityRecord}/>
          {isHybridEngineEnabled() && isIndiaRegion(assessmentData.regulatoryRegion) && medication.hybridAdaptiveReview && (
            <IndiaHybridCardsPanel
              evaluation={medication.hybridAdaptiveReview}
              heading="Saved India Hybrid Adaptive NOAC Overview (Opt-In Preview)"
              readOnly
            />
          )}
          {integrated108 && <section className="review-rule-panel" aria-label="Integrated clinical engine status">
            <h3>Five-engine clinical assessment</h3>
            <p>{integrated108.currentWorkflowRecorded ? 'Current review records are present. Server verification is required at completion.' : 'Repeat Medication Details to record the current integrated clinical review.'}</p>
            <div className="review-summary-grid">{integrated108.rows.map(row=><div className="review-summary-card" key={row.key}><span>{row.label}</span><strong>{formatValue(row.status).replaceAll('_',' ')}</strong></div>)}</div>
            <p>Assessment documentation only. A held result is not clearance; independent clinical validation and clinician approval remain required.</p>
          </section>}
          <DoseCandidateReviewPanel integratedReview={integrated108} medication={medication} region={assessmentData.regulatoryRegion} indication={clinical.indication} patient={patient} clinicalInfo={clinical} laboratoryVitals={labs} onCorrect={reportMode ? undefined : onDoseCorrection} />
          <ClinicalRuleReviewPanel medication={medication} contextIssue={auxiliaryIssue} />
          {medication.isSwitching === 'Yes' && (
            <section id="nc81-switch" className="review-rule-panel">
              <h3>Saved anticoagulant transition review</h3>
              {auxiliaryIssue || !medication.switchingReview ? (
                <p role="alert">No current bound transition review. Repeat Step 4; no transition is authorized.</p>
              ) : (
                <>
                  <p><strong>{formatValue(medication.switchingReview.title)}</strong> — {formatValue(medication.switchingReview.status)}</p>
                  <p>{formatValue(medication.switchingReview.message)}</p>
                  <p>{formatValue(medication.switchingReview.action)}</p>
                  <p>Evidence: {formatValue(medication.switchingReview.sources)}</p>
                  {currentSwitchManagement107 && <>
                    <h4>Supplementary Indian transition management</h4>
                    <p>{formatValue(currentSwitchManagement107.reason)}</p>
                    <ul>{currentSwitchManagement107.tasks.map(task => <li key={task}>{task}</li>)}</ul>
                    {currentSwitchManagement107.refs.map(ref => <p key={ref.label}>{ref.url ? <a href={ref.url} target="_blank" rel="noopener noreferrer">{ref.label}</a> : ref.label}</p>)}
                  </>}
                  <p>No automatic transition or prescription is authorized.</p>
                </>
              )}
            </section>
          )}
          <InteractionReviewPanel indiaReplayIssue={integrated108 && !integrated108.replayChecks.ddi ? 'Saved Indian DDI output differs from current replay; repeat screening.' : null} medication={medication} region={assessmentData.regulatoryRegion} indication={clinical.indication} patient={patient} clinicalInfo={clinical} laboratoryVitals={labs} />
          <section id="nc80-renal" className="review-section review-vitals-snapshot">
            <div className="review-section-content">
              <h3>Current Renal Assessment</h3>
              <div className="review-summary-grid">
                <div className="review-summary-card">
                  <span>Current serum creatinine</span>
                  {labs.serumCreatinineUnit === 'µmol/L' && <small>Laboratory entry {formatValue(labs.serumCreatinineRaw)} µmol/L</small>}
                  <strong>{isEmpty(currentSerumCreatinine) ? 'Not assessed' : `${formatValue(currentSerumCreatinine)} mg/dL`}</strong>
                </div>
                <div className="review-summary-card">
                  <span>Current Cockcroft–Gault CrCl (rounded display)</span>
                  <strong>{displayCrCl(currentCrCl)}</strong>
                </div>
              </div>
              <p className="review-subtitle">One current value is shown, using the latest saved Step 3 result; Step 1 is used when Step 3 has no value.</p>
            </div>
          </section>

          <ReviewSection
            number="01"
            title="Patient Details"
            data={patient}
          />

          <ReviewSection
            number="02"
            title="Clinical Information"
            data={indiaRiskRows.length ? Object.fromEntries(Object.entries(clinical).filter(([key]) => !['assessments', 'assessmentCompleteness'].includes(key))) : clinical}
          />

          <section id="nc81-vitals" className="review-section review-vitals-snapshot">
            <div className="review-section-content">
              <h3>Current Vital Signs</h3>
              <div className="review-summary-grid">
                {[
                  ['Systolic BP', labs.systolic, 'mmHg'],
                  ['Diastolic BP', labs.diastolic, 'mmHg'],
                  ['Heart rate', labs.heartRate, 'bpm'],
                  ['Respiratory rate', labs.respiratoryRate, '/min'],
                  ['SpO₂', labs.spo2, '%'],
                  ['Temperature', labs.temperature, '°C']
                ].map(([label, value, unit]) => (
                  <div className="review-summary-card" key={label}>
                    <span>{label}</span>
                    <strong>
                      {isEmpty(value) ? 'Not assessed' : `${formatValue(value)} ${unit}`}
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <ReviewSection
            number="03"
            title="Laboratory & Vitals"
            data={labs}
          />

          <ReviewSection
            number="04"
            title="Medication Details"
            data={medication}
          />

          {cardioversion && cardioversion.status !== 'NOT_REQUESTED' && <section className="review-section">
            <h3>Cardioversion specialist review (India)</h3>
            <p>{formatValue(cardioversion.status)} — {formatValue(cardioversion.preProcedurePath)}</p>
            {cardioversion.issues.map(issue => <p key={issue}>{issue}</p>)}
            <p>No procedural clearance or treatment order. Existing product-specific dose, DDI and independent review gates still apply.</p>
            <a href={INDIA_CARDIOVERSION_GUIDANCE.url} target="_blank" rel="noreferrer">{INDIA_CARDIOVERSION_GUIDANCE.title}</a>
          </section>}
          {indiaRiskRows.length > 0 && <section className="review-section">
            <h3>Recalculated Indian risk assessment — review only</h3>
            {indiaRiskRows.map(({key,label,result,context,recordedMatches,source,guidance,modifiableFactors}) => <div key={key}>
              <h4>{label}: {result.complete ? result.score : 'Incomplete'}</h4>
              <p>{context}</p>
              {result.reason && <p role="alert">{result.reason}</p>}
              {result.complete && <p>{Object.entries(result.components || {}).map(([name,points]) => `${formatLabel(name)}: ${points}`).join(' · ')}</p>}
              {guidance && <p>{guidance}</p>}
              {modifiableFactors.length > 0 && <ul>{modifiableFactors.map(factor => <li key={factor}>{factor}</li>)}</ul>}
              <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
              {key !== 'cha2ds2va' && !recordedMatches && <p role="alert">Saved score absent, incomplete or inconsistent with recalculation. Reconcile and repeat the relevant assessment steps before relying on it.</p>}
            </div>)}
            <p>Risk scores are not a prescription, dose-selection algorithm, or independent clinical clearance.</p>
            <a href="/noacare-evidence-library.html" target="_blank" rel="noreferrer">Clinical evidence library and publisher download links</a>
          </section>}
        </main>

        <aside className="review-sidebar">
          <div className="review-status-card">
            <p className="review-eyebrow">ASSESSMENT STATUS</p>
            <h3>{recordedSections} of 4 sections recorded</h3>
            <p className="review-status-explanation">
              Section recording measures saved data only. It does not indicate clinical clearance, assessment completion or approval.
            </p>

            <div className="review-progress-track">
              <div
                style={{ width: `${(recordedSections / 4) * 100}%` }}
              />
            </div>

            {[
              ['Patient details', assessmentData.patient],
              ['Clinical information', assessmentData.clinicalInfo],
              ['Laboratory data', assessmentData.laboratoryVitals],
              ['Medication history', assessmentData.medicationDetails]
            ].map(([label, section]) => {
              const recorded = Boolean(section && typeof section === 'object' && Object.keys(section).length > 0);
              return (
                <div className="review-check-row" key={label}>
                  <span>{label}</span>
                  <strong className={recorded ? 'recorded' : 'missing'}>
                    {recorded ? 'Recorded' : 'Missing'}
                  </strong>
                </div>
              );
            })}
            {missingSections.length > 0 && (
              <p className="review-missing-sections">
                Sections not recorded: {missingSections.join(', ')}
              </p>
            )}
          </div>

          <div className="review-clinical-note">
            <h3>Clinical verification required</h3>
            <ul>
              <li>Verify patient identity and demographic details.</li>
              <li>Confirm the indication and relevant risk assessments.</li>
              <li>Verify Cockcroft–Gault CrCl and laboratory values.</li>
              <li>Review contraindications and hepatic function.</li>
              <li>Check drug interactions using a validated source.</li>
              <li>Confirm current anticoagulant therapy and last dose.</li>
            </ul>
            <p>
              This page displays recorded information only. It does not
              independently validate a NOAC selection, dose or treatment plan.
            </p>
          </div>
        </aside>
      </div>

      <div className="nc81-return"><button type="button" onClick={() => jumpToReviewSection('nc81-index')}>Back to report sections ↑</button></div>
      <div id="nc80-final" className="review-confirmation">
        <div>
          <h3>Final review</h3>
          <p>
            Review every recorded field, unknown status, drug-specific rule flag
            and interaction alert against current patient records and applicable
            product information before any clinical decision.
          </p>
        </div>
        <span>Clinical approval must be performed independently.</span>
      </div>

      {!reportMode && <div className="review-actions">
        <button
          type="button"
          className="review-back-button"
          onClick={onBack}
        >
          ← Back
        </button>

        <div className="review-action-right">
          <button
            type="button"
            className="review-print-button"
            onClick={handlePrint}
          >
            Print report
          </button>

          <button
            type="button"
            className="review-finish-button"
            onClick={onDashboard}
          >
            Finish recording →
          </button>
        </div>
      </div>}
    </div>
  );
}