import { useId, useState } from 'react';
import { API_BASE_URL } from '../config/api';
import { apiFetch } from '../utils/apiClient';

const decisionLabels = {
  approve: 'Approve reviewed record',
  reject: 'Reject reviewed record',
  revoke: 'Revoke approval'
};

export default function ClinicianAuthorization({ assessmentId, version, correctionId, patientId }) {
  const formId = useId();
  const [record, setRecord] = useState(null);
  const [decision, setDecision] = useState('');
  const [rationale, setRationale] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isCorrection = correctionId != null;
  const title = isCorrection ? 'Correction authorization' : 'Clinician authorization';
  const endpoint = isCorrection
    ? `${API_BASE_URL}/patients/${encodeURIComponent(patientId)}/corrections/${encodeURIComponent(correctionId)}/authorization`
    : `${API_BASE_URL}/patients/assessment/${encodeURIComponent(assessmentId)}/authorization`;

  async function request(write) {
    setBusy(true);
    setError('');
    try {
      const response = await apiFetch(endpoint, write ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedVersion: Number(version),
          ...(isCorrection && { expectedHeadHash: record?.authorization?.headHash }),
          decision,
          rationale: rationale.trim()
        })
      } : undefined);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.success !== true) {
        throw new Error(payload.message || 'Unable to access clinician authorization.');
      }
      setRecord(payload);
      if (write) {
        setRationale('');
        setDecision('');
      }
    } catch (failure) {
      setRecord(null);
      setError(write ? `${failure.message} Load authorization history before retrying.` : failure.message);
    } finally {
      setBusy(false);
    }
  }

  const authorization = record?.authorization || null;
  const events = Array.isArray(record?.events) ? record.events : [];
  const status = authorization?.status || 'unreviewed';
  const currentVersion = record?.version ?? authorization?.version;
  const versionMatches = Number(currentVersion) === Number(version);
  const validHead = !isCorrection || authorization?.headHash === null ||
    /^[a-f0-9]{64}$/.test(authorization?.headHash ?? '');
  const canDecide = (record?.canDecide ?? authorization?.canDecide) === true && versionMatches && validHead;
  const serverOptions = record?.allowedDecisions ?? authorization?.allowedDecisions;
  const options = Array.isArray(serverOptions) ? serverOptions.filter(item => Object.hasOwn(decisionLabels, item)) : [];

  return (
    <section className="profile-summary-section" aria-label={title}>
      <h4>{title}</h4>
      {isCorrection
        ? <p>Correction #{correctionId} refers to assessment version {version}. Review the saved correction before entering a decision. The original assessment has a separate decision history.</p>
        : <p>Assessment version {version}. Review the saved record before entering a decision. Amendments require their own review.</p>}
      <button type="button" className="dashboard-pill" disabled={busy} onClick={() => request(false)}>
        {record ? 'Refresh authorization history' : 'Load authorization history'}
      </button>
      {error && <p role="alert">{error}</p>}
      {record && <>
        {versionMatches
          ? <p role="status">Authorization status: {status}</p>
          : <p role="alert">The saved assessment version changed. Reopen the patient profile before deciding.</p>}
        {versionMatches && !validHead && <p role="alert">The correction history could not be verified. Refresh before deciding.</p>}
        {events.length > 0 && <ol aria-label="Recorded clinician decisions">
          {events.map((event, index) => (
            <li key={event.sequence ?? event.id ?? index}>
              <strong>{String(event.decision || event.status || 'Recorded decision')}</strong>
              {' · '}Version {event.version ?? version}
              {event.actorId != null && <> · Clinician ID {event.actorId}</>}
              {event.recordedAt && <> · {event.recordedAt}</>}
              {event.rationale && <p>{event.rationale}</p>}
            </li>
          ))}
        </ol>}
        {canDecide && options.length > 0 && <form onSubmit={event => { event.preventDefault(); request(true); }}>
          <label htmlFor={`${formId}-decision`}>Decision</label>
          <select id={`${formId}-decision`} required disabled={busy}
            value={decision} onChange={event => setDecision(event.target.value)}>
            <option value="">Select a decision</option>
            {options.map(item => <option key={item} value={item}>{decisionLabels[item]}</option>)}
          </select>
          <label htmlFor={`${formId}-rationale`}>Clinical rationale</label>
          <textarea id={`${formId}-rationale`} required minLength={10} maxLength={1000} disabled={busy}
            value={rationale} onChange={event => setRationale(event.target.value)} />
          <button type="submit" className="dashboard-pill" disabled={busy || !options.includes(decision) || rationale.trim().length < 10}>
            Record clinician decision
          </button>
        </form>}
      </>}
    </section>
  );
}
