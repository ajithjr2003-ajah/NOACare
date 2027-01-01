import { useEffect, useState } from 'react';
import { startRegistration, startAuthentication } from '@simplewebauthn/browser';
import { API_BASE_URL } from '../config/api';
import { apiFetch } from '../utils/apiClient';

export default function AdminMfaPanel() {
  const [status, setStatus] = useState(null);
  const [label, setLabel] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [revokeReasons, setRevokeReasons] = useState({});
  const [generatedCodes, setGeneratedCodes] = useState([]);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);

  async function refreshStatus() {
    try {
      const res = await apiFetch(`${API_BASE_URL}/admin/mfa/status`, { method: 'GET' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) setStatus(data);
    } catch {
      setMessage({ type: 'error', text: 'Unable to load administrator MFA status.' });
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch(`${API_BASE_URL}/admin/mfa/status`, { method: 'GET' });
        const data = await res.json().catch(() => ({}));
        if (active && res.ok && data.success) setStatus(data);
      } catch {
        if (active) setMessage({ type: 'error', text: 'Unable to load administrator MFA status.' });
      }
    })();
    return () => { active = false; };
  }, []);

  async function handleEnroll() {
    setBusy(true);
    setMessage({ type: '', text: '' });
    try {
      const optRes = await apiFetch(`${API_BASE_URL}/admin/mfa/register/options`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword }),
      });
      const optData = await optRes.json().catch(() => ({}));
      if (!optRes.ok || !optData.options) {
        setMessage({ type: 'error', text: optData.message || 'Could not start passkey enrollment.' });
        return;
      }
      const attestation = await startRegistration({ optionsJSON: optData.options });
      const verifyRes = await apiFetch(`${API_BASE_URL}/admin/mfa/register/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: label.trim() || 'Primary Passkey', response: attestation }),
      });
      const verifyData = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok) {
        setMessage({ type: 'error', text: verifyData.message || 'Passkey enrollment failed.' });
        return;
      }
      setLabel('');
      setCurrentPassword('');
      setMessage({ type: 'success', text: 'Passkey registered successfully.' });
      await refreshStatus();
    } catch {
      setMessage({ type: 'error', text: 'Passkey enrollment was cancelled or could not be completed.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(purpose = 'step_up') {
    setBusy(true);
    setMessage({ type: '', text: '' });
    try {
      const optRes = await apiFetch(`${API_BASE_URL}/admin/mfa/verify/options`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purpose }),
      });
      const optData = await optRes.json().catch(() => ({}));
      if (!optRes.ok || !optData.options) {
        setMessage({ type: 'error', text: optData.message || 'Could not start passkey verification.' });
        return;
      }
      const assertion = await startAuthentication({ optionsJSON: optData.options });
      const verifyRes = await apiFetch(`${API_BASE_URL}/admin/mfa/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purpose, response: assertion }),
      });
      const verifyData = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok) {
        setMessage({ type: 'error', text: verifyData.message || 'Passkey verification failed.' });
        return;
      }
      setMessage({ type: 'success', text: 'Administrator passkey verified for this session.' });
      await refreshStatus();
    } catch {
      setMessage({ type: 'error', text: 'Passkey verification was cancelled or failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleRegenerateCodes() {
    setBusy(true);
    setMessage({ type: '', text: '' });
    try {
      const res = await apiFetch(`${API_BASE_URL}/admin/mfa/recovery-codes/regenerate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: 'error', text: data.message || 'Could not generate recovery codes.' });
        return;
      }
      setGeneratedCodes(Array.isArray(data.recoveryCodes) ? data.recoveryCodes : []);
      setCurrentPassword('');
      setMessage({ type: 'success', text: 'New single-use recovery codes generated. Save them offline now.' });
      await refreshStatus();
    } finally {
      setBusy(false);
    }
  }

  async function handleRecoveryVerify() {
    setBusy(true);
    setMessage({ type: '', text: '' });
    try {
      const res = await apiFetch(`${API_BASE_URL}/admin/mfa/recovery-codes/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: recoveryInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: 'error', text: data.message || 'Invalid or already-used recovery code.' });
        return;
      }
      setRecoveryInput('');
      setMessage({ type: 'success', text: 'Recovery code accepted and marked used.' });
      await refreshStatus();
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(credentialId) {
    const reason = String(revokeReasons[credentialId] || '').trim();
    if (reason.length < 10) {
      setMessage({ type: 'error', text: 'Enter a revocation reason of 10–500 characters.' });
      return;
    }
    setBusy(true);
    setMessage({ type: '', text: '' });
    try {
      const res = await apiFetch(`${API_BASE_URL}/admin/mfa/credentials/${credentialId}/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: 'error', text: data.message || 'Could not revoke passkey.' });
        return;
      }
      setRevokeReasons((prev) => ({ ...prev, [credentialId]: '' }));
      setMessage({ type: 'success', text: 'Passkey revoked.' });
      await refreshStatus();
    } finally {
      setBusy(false);
    }
  }

  const credentials = Array.isArray(status?.activeCredentials) ? status.activeCredentials : [];

  return (
    <section className="patient-table-row" aria-label="Administrator Multi-Factor Authentication">
      <h3>Administrator Passkey MFA</h3>
      {status && (
        <p>
          Mode: <strong>{status.enforcementMode}</strong> · Active passkeys:{' '}
          <strong>{status.activeCredentialCount}</strong> · Unused recovery codes:{' '}
          <strong>{status.unusedRecoveryCodes}</strong> · Session MFA:{' '}
          <strong>{status.sessionMfaVerified ? 'Verified' : 'Not verified'}</strong>
        </p>
      )}
      {message.text && (
        <p role="alert" className={message.type === 'error' ? 'error-message' : 'success-message'}>
          {message.text}
        </p>
      )}

      <div className="module-actions">
        <label htmlFor="mfa-label">Passkey label</label>
        <input id="mfa-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="e.g. Primary Laptop Passkey" />
        <label htmlFor="mfa-password">Current password (re-authentication)</label>
        <input id="mfa-password" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
        <button type="button" disabled={busy} onClick={handleEnroll}>Enroll Passkey</button>
        <button type="button" disabled={busy} onClick={() => handleVerify('step_up')}>Verify Passkey</button>
        <button type="button" disabled={busy} onClick={handleRegenerateCodes}>Generate Recovery Codes</button>
      </div>

      {credentials.length > 0 && (
        <div>
          <h4>Registered Passkeys</h4>
          {credentials.map((cred) => (
            <div key={cred.id}>
              <span>
                <strong>{cred.label}</strong>
                {cred.last_used_at ? ` · Last used ${new Date(cred.last_used_at).toLocaleString()}` : ' · Never used'}
              </span>
              <input
                type="text"
                maxLength={500}
                placeholder="Revocation reason (10–500 chars)"
                value={revokeReasons[cred.id] || ''}
                onChange={(e) => setRevokeReasons((prev) => ({ ...prev, [cred.id]: e.target.value }))}
                aria-label={`Revocation reason for ${cred.label}`}
              />
              <button type="button" disabled={busy} onClick={() => handleRevoke(cred.id)}>Revoke</button>
            </div>
          ))}
        </div>
      )}

      <div className="module-actions">
        <label htmlFor="mfa-recovery-code">Use single-use recovery code</label>
        <input id="mfa-recovery-code" value={recoveryInput} onChange={(e) => setRecoveryInput(e.target.value)} autoComplete="off" />
        <button type="button" disabled={busy} onClick={handleRecoveryVerify}>Verify Recovery Code</button>
      </div>

      {generatedCodes.length > 0 && (
        <div>
          <h4>Save these recovery codes offline (shown once)</h4>
          <ul>
            {generatedCodes.map((c) => (
              <li key={c}><code>{c}</code></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
