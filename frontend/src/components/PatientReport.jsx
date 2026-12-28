import { useEffect } from 'react';
import AssessmentReviewResult from './AssessmentReviewResult.jsx';
import { sanitizeReportFilename } from '../utils/dashboardAnalytics116.mjs';

export default function PatientReport({ assessment, patientCode, user, onClose, returnToReports = false }) {
  const { clinicalInfo, laboratoryVitals, medicationDetails, regulatoryRegion, _workspaceDraft, ...patient } = assessment.patient_data || {};
  // Completed records must not contain an editing buffer.
  const invalid = _workspaceDraft !== undefined || assessment.status !== 'completed';
  const title = sanitizeReportFilename(`NOACare-assessment-${assessment.id}-v${assessment.version}`, 'pdf').replace(/\.pdf$/i, '');
  useEffect(() => {
    const old = document.title;
    document.title = title;
    document.getElementById('nc104-report-heading')?.focus();
    return () => { document.title = old; };
  }, [title]);
  return <div className="nc-assessment-frame nc104-report">
    <div className="nc104-report-toolbar">
      <button type="button" onClick={onClose}>{returnToReports?'Return to reports':'Return to patient profile'}</button>
      <button type="button" disabled={invalid} onClick={() => window.print()}>Print / Save as PDF</button>
      <p>Choose Save as PDF in the browser print dialog. Store the report securely.</p>
    </div>
    <main className="nc-assessment-content">
      <header className="nc104-report-header">
        <img src="/assets/noacare-logo.png" alt="NOACare" />
        <div><h1 id="nc104-report-heading" tabIndex={-1}>Individual patient assessment report</h1>
          <p>Confidential clinical decision support · Assessment {assessment.id} · Version {assessment.version}</p>
        </div>
      </header>
      <dl className="nc104-report-metadata">
        <div><dt>Patient code</dt><dd>{patient.patientId || patientCode || 'Not recorded'}</dd></div>
        <div><dt>Completed (UTC)</dt><dd>{Number.isFinite(Date.parse(assessment.completed_at)) ? new Date(assessment.completed_at).toISOString() : 'Not recorded'}</dd></div>
        <div><dt>Report generated for</dt><dd>{user?.full_name || user?.fullName || user?.username || 'Signed-in professional'}</dd></div>
        <div><dt>Record status</dt><dd>Completed workflow · Clinical approval not established</dd></div>
        <div><dt>Clinical release authorization</dt><dd>NOT_ESTABLISHED</dd></div>
      </dl>
      <p className="nc104-report-disclaimer">This is an unsigned presentation of a saved assessment using current display safeguards. It is decision support only and does not constitute a prescribing order or clinical approval. Check the patient profile for subsequent corrections and independently verify all clinical findings. Use the separate signed snapshot for integrity verification.</p>
      {invalid ? <p role="alert">The record cannot be printed. Refresh and verify the completed assessment version.</p> :
        <AssessmentReviewResult assessmentData={{patient, clinicalInfo, laboratoryVitals, medicationDetails, regulatoryRegion}} reportMode />}
    </main>
  </div>;
}
