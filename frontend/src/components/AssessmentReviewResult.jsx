import React from 'react';
import './AssessmentReviewResult.css';

const INTERNAL_KEYS = new Set([
  'assessmentinputs',
  'warnings',
  'components',
  'rawdata',
  'metadata',
  'patientid'
]);

const LABEL_OVERRIDES = {
  crcl: 'Cockcroft–Gault CrCl',
  bmi: 'BMI',
  nvaf: 'NVAF',
  dvt: 'DVT',
  pe: 'PE',
  lvt: 'LVT',
  hasbled: 'HAS-BLED',
  chads2vasc: 'CHA₂DS₂-VASc',
  vtebleed: 'VTE-BLEED',
  spesi: 'sPESI',
  afType: 'AF type',
  vteType: 'VTE type',
  lvtCause: 'LVT cause',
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
    return JSON.stringify(value);
  }

  return String(value);
};

const getEntries = (data) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return [];
  }

  return Object.entries(data).filter(([key]) => {
    return !INTERNAL_KEYS.has(normaliseKey(key));
  });
};

const countMedicines = (medicationDetails = {}) => {
  const medicines = medicationDetails.medicines;
  return Array.isArray(medicines) ? medicines.length : 0;
};

function DetailGrid({ data }) {
  const entries = getEntries(data);

  if (!entries.length) {
    return <p className="review-empty">No information recorded.</p>;
  }

  return (
    <div className="review-detail-grid">
      {entries.map(([key, value]) => {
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

const findInteractionReview = (value, depth = 0) => {
  if (!value || typeof value !== 'object' || depth > 4) return null;

  if (!Array.isArray(value)) {
    const keys = Object.keys(value).map((key) => key.toLowerCase());
    const looksLikeInteractionResult =
      keys.some((key) => key.includes('alert')) &&
      (keys.some((key) => key.includes('review') || key.includes('interaction')) ||
       keys.includes('alertcount'));

    if (looksLikeInteractionResult) return value;

    for (const [key, nested] of Object.entries(value)) {
      if (/interaction|screening|drug.?review/i.test(key)) {
        if (nested && typeof nested === 'object') return nested;
      }
    }

    for (const nested of Object.values(value)) {
      const found = findInteractionReview(nested, depth + 1);
      if (found) return found;
    }
  }

  return null;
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

function InteractionReviewPanel({ medication }) {
  const result = findInteractionReview(medication);
  const alerts = Array.isArray(result?.alerts) ? result.alerts : [];
  const reviewStatus = result?.reviewStatus || result?.status || '';
  const anticoagulant =
    result?.checkedAnticoagulant ||
    result?.anticoagulant ||
    medication.anticoagulantName ||
    medication.currentAnticoagulant ||
    '';
  const region = result?.regulatoryRegion || '';
  const crcl = result?.crcl;

  return (
    <section className="review-interaction-panel">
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

      {result ? (
        <>
          <div className="review-interaction-meta">
            {anticoagulant && <span><strong>Anticoagulant:</strong> {formatValue(anticoagulant)}</span>}
            {region && <span><strong>Region:</strong> {formatValue(region)}</span>}
            {crcl !== undefined && crcl !== null && crcl !== '' && (
              <span><strong>CrCl:</strong> {formatValue(crcl)} mL/min</span>
            )}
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

                return (
                  <article className={`review-interaction-alert ${priority.includes('high') ? 'high' : ''}`} key={`${title}-${index}`}>
                    <div className="review-alert-title-row">
                      <h4>{title}</h4>
                      {priority && <span>{priority}</span>}
                    </div>
                    {medicine && <p><strong>Medicine:</strong> {formatValue(medicine)}</p>}
                    <p>{message === title ? '' : message}</p>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="review-interaction-empty">
              No interaction alerts were recorded by the current screening rules.
              This is not confirmation that the medication combination is safe.
            </p>
          )}

          {result.disclaimer && <p className="review-interaction-disclaimer">{result.disclaimer}</p>}
        </>
      ) : (
        <p className="review-interaction-empty">
          No interaction-screening result was found in the saved Step 4 assessment data.
          Return to Medication Details and confirm that the screening result is included when saving the assessment.
        </p>
      )}
    </section>
  );
}

export default function AssessmentReviewResult({
  assessmentData = {},
  onBack,
  onDashboard
}) {
  const patient = assessmentData.patient || {};
  const clinical = assessmentData.clinicalInfo || {};
  const labs = assessmentData.laboratoryVitals || {};
  const medication = assessmentData.medicationDetails || {};

  const patientId =
    patient.patientId ||
    patient.id ||
    medication.patientId ||
    'Not available';

  const indication =
    clinical.indication ||
    clinical.primaryIndication ||
    'Not specified';

  const medicinesCount = getMedicineList(medication).length;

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

  const reviewComplete = recordedSections === 4;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="review-page">
      <div className="review-header">
        <div>
          <p className="review-eyebrow">NOACARE · PATIENT ASSESSMENT</p>
          <h1>Review &amp; Report</h1>
          <p className="review-subtitle">
            Review the recorded information before completing this assessment.
          </p>
        </div>

        <div className="review-step">STEP 05 / 05</div>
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
          <span className={reviewComplete ? 'status-dot green' : 'status-dot amber'} />
          {reviewComplete ? 'Information compiled' : 'Incomplete information'}
        </div>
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
        <div className="review-summary-card review-region-card">
          <span>Prescribing reference region</span>
          <strong>{formatValue(assessmentData.regulatoryRegion)}</strong>
        </div>
      </div>

      <div className="review-main-grid">
        <main className="review-sections">
          <ReviewSection
            number="01"
            title="Patient Details"
            data={patient}
            defaultOpen
          />

          <ReviewSection
            number="02"
            title="Clinical Information"
            data={clinical}
          />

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

          <InteractionReviewPanel medication={medication} />
        </main>

        <aside className="review-sidebar">
          <div className="review-status-card">
            <p className="review-eyebrow">ASSESSMENT STATUS</p>
            <h3>{recordedSections} of 4 sections recorded</h3>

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
            ].map(([label, section]) => (
              <div className="review-check-row" key={label}>
                <span>{label}</span>
                <strong className={section ? 'recorded' : 'missing'}>
                  {section ? 'Recorded' : 'Missing'}
                </strong>
              </div>
            ))}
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

      <div className="review-confirmation">
        <div>
          <h3>Final review</h3>
          <p>
            Ensure all information has been checked against the available
            patient records before completing the assessment.
          </p>
        </div>
        <span>Clinical approval must be performed independently.</span>
      </div>

      <div className="review-actions">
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
            Finish assessment →
          </button>
        </div>
      </div>
    </div>
  );
}