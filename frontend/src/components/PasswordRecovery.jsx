import { useEffect, useState } from 'react';
import { API_BASE_URL } from '../config/api';
import { apiFetch, bootstrapCsrf } from '../utils/apiClient';
import { HeldRecoveryReset } from './MigrationRehearsal.jsx';
import { migrationRehearsalEnabled } from './migrationRehearsal.mjs';
import './PasswordRecovery.css';

function formatCountdown(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = String(s % 60).padStart(2, '0');
  return `${mins}:${rem}`;
}

export default function PasswordRecovery({ pilotMode, initialToken = '', onBack, onReset }) {
  // Pilot & legacy token states
  const [username, setUsername] = useState('');
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState(initialToken || '');
  const [held, setHeld] = useState(false);

  // Standard 3-step Email OTP states
  const [step, setStep] = useState(initialToken ? 'legacy-reset' : 'email'); // email | otp | password | legacy-reset
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetAuthorization, setResetAuthorization] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // Timers & feedback
  const [expirySeconds, setExpirySeconds] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const migrationRehearsal = migrationRehearsalEnabled(
    import.meta.env.VITE_NOACARE_MIGRATION_REHEARSAL,
    window.location.hostname,
    API_BASE_URL
  );

  useEffect(() => {
    if (expirySeconds <= 0 && cooldownSeconds <= 0) return undefined;
    const timer = window.setInterval(() => {
      setExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0));
      setCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [expirySeconds, cooldownSeconds]);

  if (migrationRehearsal && held) {
    return (
      <main className="access-page">
        <section className="register-card">
          <HeldRecoveryReset onBack={() => setHeld(false)} onReset={onBack} />
        </section>
      </main>
    );
  }

  async function submitPilot(e) {
    e.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), code: code.trim(), newPassword: password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Recovery service unavailable. Check the local backend.');
      }
      setCode('');
      setPassword('');
      setConfirm('');
      onReset();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitLegacyTokenReset(e) {
    e.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken.trim(), newPassword: password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Password reset failed.');
      }
      setResetToken('');
      setPassword('');
      setConfirm('');
      onReset();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function requestOtp(e) {
    if (e) e.preventDefault();
    if (busy) return;
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Enter a valid registered professional email address.');
      return;
    }
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/auth/password-reset/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to send verification code. Please try again.');
      }
      setEmail(trimmedEmail);
      setOtp('');
      setExpirySeconds(Number(data.expiresInSeconds) || 300);
      setCooldownSeconds(Number(data.resendCooldownSeconds) || 60);
      setStep('otp');
      setNotice(
        data.message ||
          'If an active eligible account matches that email address, a 6-digit verification code has been sent.'
      );
    } catch (err) {
      setError(err.message || 'Unable to reach password recovery service.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(e) {
    e.preventDefault();
    if (busy) return;
    const digits = otp.replace(/\D/g, '');
    if (digits.length !== 6) {
      setError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/auth/password-reset/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), otp: digits }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success || !data.resetAuthorization) {
        throw new Error(data.message || 'Invalid or expired verification code.');
      }
      setResetAuthorization(data.resetAuthorization);
      setOtp('');
      setPassword('');
      setConfirm('');
      setStep('password');
      setNotice('Verification code confirmed. Create your new password.');
    } catch (err) {
      setError(err.message || 'Unable to verify code right now.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmNewPassword(e) {
    e.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');
    if (password.length < 10) {
      setError('Password must be at least 10 characters long.');
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError('Password must not exceed 72 UTF-8 bytes.');
      return;
    }
    if (password !== confirm) {
      setError('New password and confirmation do not match.');
      return;
    }
    setBusy(true);
    try {
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/auth/password-reset/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resetAuthorization,
          newPassword: password,
          confirmPassword: confirm,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to reset password.');
      }
      setResetAuthorization('');
      setPassword('');
      setConfirm('');
      onReset();
    } catch (err) {
      setError(err.message || 'Unable to reset password right now.');
    } finally {
      setBusy(false);
    }
  }

  const stepIndex = step === 'email' ? 0 : step === 'otp' ? 1 : 2;

  return (
    <main className="access-page">
      <section className="register-card" aria-label="Password recovery">
        <div className="register-heading">
          <img className="login-logo" src="/assets/noacare-logo.png" alt="NOACare" />
          <h1>Reset your password</h1>
          <p>Account recovery</p>
        </div>

        {pilotMode ? (
          <>
            <p>
              Contact the Super Admin through the authorized support channel. After verifying your
              identity, they can provide a single-use recovery code valid for 15 minutes. No email
              or SMS is sent. The Super Admin account cannot be reset here.
            </p>
            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}
            <form className="auth-form" onSubmit={submitPilot}>
              <label htmlFor="recovery-user">Username</label>
              <input
                id="recovery-user"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                maxLength={30}
              />
              <label htmlFor="recovery-code">Recovery code</label>
              <input
                id="recovery-code"
                type="password"
                autoComplete="off"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                maxLength={111}
              />
              <label htmlFor="recovery-password">New password</label>
              <input
                id="recovery-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={10}
                maxLength={72}
              />
              <label htmlFor="recovery-confirm">Confirm new password</label>
              <input
                id="recovery-confirm"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                minLength={10}
                maxLength={72}
              />
              <button type="submit" className="login-button" disabled={busy}>
                {busy ? 'Resetting…' : 'Reset password'}
              </button>
            </form>
          </>
        ) : step === 'legacy-reset' ? (
          <>
            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}
            {notice && (
              <div className="auth-success" role="status">
                {notice}
              </div>
            )}
            <form className="auth-form" onSubmit={submitLegacyTokenReset}>
              <label htmlFor="reset-token">Reset token</label>
              <input
                id="reset-token"
                autoComplete="off"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                required
                maxLength={128}
              />
              <label htmlFor="recovery-password">New password</label>
              <input
                id="recovery-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={10}
                maxLength={72}
              />
              <label htmlFor="recovery-confirm">Confirm new password</label>
              <input
                id="recovery-confirm"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                minLength={10}
                maxLength={72}
              />
              <button type="submit" className="login-button" disabled={busy}>
                {busy ? 'Resetting…' : 'Reset password'}
              </button>
              <button
                type="button"
                className="text-link"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setNotice('');
                  setStep('email');
                }}
              >
                Use email verification code instead
              </button>
            </form>
          </>
        ) : (
          <>
            <ol className="nc-otp-stepper" aria-label="Password recovery steps">
              {['Registered email', 'Verify code', 'New password'].map((label, idx) => (
                <li
                  key={label}
                  className={`nc-otp-step${idx === stepIndex ? ' is-active' : idx < stepIndex ? ' is-done' : ''}`}
                  aria-current={idx === stepIndex ? 'step' : undefined}
                >
                  <span className="nc-otp-step-num" aria-hidden="true">
                    {idx + 1}
                  </span>
                  <span>{label}</span>
                </li>
              ))}
            </ol>

            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}
            {notice && (
              <div className="auth-success" role="status">
                {notice}
              </div>
            )}

            {step === 'email' && (
              <form className="auth-form" onSubmit={requestOtp}>
                <p>
                  Enter your registered professional email address. We will send a 6-digit
                  verification code that expires in 5 minutes.
                </p>
                <label htmlFor="otp-email">Registered professional email</label>
                <input
                  id="otp-email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@hospital.org"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  maxLength={255}
                />
                <button type="submit" className="login-button" disabled={busy}>
                  {busy ? 'Sending code…' : 'Send verification code'}
                </button>
              </form>
            )}

            {step === 'otp' && (
              <form className="auth-form" onSubmit={verifyOtp}>
                <p>
                  Enter the 6-digit verification code sent to <strong>{email}</strong>.
                </p>
                <label htmlFor="otp-code">6-digit verification code</label>
                <input
                  id="otp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  placeholder="000000"
                  className="nc-otp-code-input"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                />
                <div className="nc-otp-meta">
                  <span>
                    {expirySeconds > 0
                      ? `Code expires in ${formatCountdown(expirySeconds)}`
                      : 'Code expired. Request a new code.'}
                  </span>
                  <span>Max 5 attempts</span>
                </div>
                <button type="submit" className="login-button" disabled={busy || otp.length !== 6}>
                  {busy ? 'Verifying…' : 'Verify code'}
                </button>
                <div className="nc-otp-actions-row">
                  <button
                    type="button"
                    className="text-link"
                    disabled={busy || cooldownSeconds > 0}
                    onClick={() => requestOtp(null)}
                  >
                    {cooldownSeconds > 0
                      ? `Resend code in ${cooldownSeconds}s`
                      : 'Resend code'}
                  </button>
                  <button
                    type="button"
                    className="text-link"
                    disabled={busy}
                    onClick={() => {
                      setError('');
                      setNotice('');
                      setOtp('');
                      setStep('email');
                    }}
                  >
                    Change email
                  </button>
                </div>
              </form>
            )}

            {step === 'password' && (
              <form className="auth-form" onSubmit={confirmNewPassword}>
                <p>Create a new password for <strong>{email}</strong>.</p>
                <label htmlFor="otp-new-password">New password</label>
                <div className="nc-otp-pw-row">
                  <input
                    id="otp-new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={10}
                    maxLength={72}
                  />
                  <button
                    type="button"
                    className="nc-otp-pw-toggle"
                    aria-label={showPassword ? 'Hide new password' : 'Show new password'}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                <p className="nc-otp-req">Minimum 10 characters (maximum 72 bytes).</p>

                <label htmlFor="otp-confirm-password">Confirm new password</label>
                <div className="nc-otp-pw-row">
                  <input
                    id="otp-confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    required
                    minLength={10}
                    maxLength={72}
                  />
                  <button
                    type="button"
                    className="nc-otp-pw-toggle"
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    onClick={() => setShowConfirm((v) => !v)}
                  >
                    {showConfirm ? 'Hide' : 'Show'}
                  </button>
                </div>

                <button type="submit" className="login-button" disabled={busy}>
                  {busy ? 'Resetting password…' : 'Reset password'}
                </button>
              </form>
            )}
          </>
        )}

        <>
          {migrationRehearsal && (
            <button
              type="button"
              className="text-link"
              disabled={busy}
              onClick={() => {
                setCode('');
                setPassword('');
                setConfirm('');
                setHeld(true);
              }}
            >
              Migrated account recovery (fictional)
            </button>
          )}
          <button type="button" className="text-link" disabled={busy} onClick={onBack}>
            Back to login
          </button>
        </>
      </section>
    </main>
  );
}
