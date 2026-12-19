import { useEffect, useState } from 'react';
import { API_BASE_URL } from '../config/api';
import { apiFetch, bootstrapCsrf } from '../utils/apiClient';
import {
  SUPPORTED_WEIGHT_UNITS,
  SUPPORTED_HEIGHT_UNITS,
  SUPPORTED_CREATININE_UNITS,
  DEFAULT_CLINICAL_UNIT_PREFERENCES,
} from './universalClinicalUnits.mjs';
import { APP_METADATA } from '../config/appMetadata.mjs';
import './SettingsWorkspace.css';

const ROLE_OPTIONS = [
  { value: 'doctor', label: 'Medical Doctor / Physician' },
  { value: 'pharmacist', label: 'Pharmacist' },
  { value: 'independent_pharmacist', label: 'Independent Pharmacist' },
  { value: 'clinical_pharmacist', label: 'Clinical Pharmacist' },
  { value: 'healthcare_trainee', label: 'Healthcare Trainee' },
  { value: 'other_healthcare_professional', label: 'Other Healthcare Professional' },
];

const FEEDBACK_CATEGORIES = [
  'Bug / Technical Issue',
  'Clinical Workflow / UI',
  'Unit Conversion / Calculator',
  'Settings / Account',
  'General Suggestion',
  'Other',
];

const LEGAL_DOCUMENTS = {
  privacy: {
    title: 'Privacy Policy',
    body: [
      'NOACare processes authenticated healthcare professional account details and synthetic/authorized clinical decision-support records only for the signed-in session.',
      'Patient identifiers, clinical vitals, laboratory values, JWTs, and credentials are never automatically attached to support feedback emails.',
      'HttpOnly session cookies and CSRF tokens protect API operations. Signing out from all devices immediately revokes active tokens across browsers.',
    ],
  },
  terms: {
    title: 'Terms and Conditions',
    body: [
      'This software is a clinical decision support tool for qualified healthcare professionals and is not a prescribing order or autonomous clinical approval.',
      'Users may not bypass clinical safeguards, fabricate patient data, or attempt to alter verification status or administrative privileges.',
    ],
  },
  disclaimer: {
    title: 'Clinical Disclaimer',
    body: [
      'Final therapeutic decisions, prescribing verification, weight-selection appropriateness, renal/hepatic confirmation, and drug-interaction management must be performed by a qualified healthcare professional.',
      'Never rely solely on automated output when essential clinical information or local Indian prescribing verification is incomplete.',
    ],
  },
  about: {
    title: 'About NOACare',
    body: [
      `${APP_METADATA.applicationName} provides deterministic, evidence-traceable NOAC clinical decision support with regional prescribing governance and multi-unit normalization.`,
      `Primary supported clinical region: ${APP_METADATA.supportedClinicalRegion}.`,
      `Release status: ${APP_METADATA.clinicalReleaseStatus}.`,
    ],
  },
};

function generateUuidV4() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const hex = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  hex[6] = (hex[6] & 0x0f) | 0x40;
  hex[8] = (hex[8] & 0x3f) | 0x80;
  const s = hex.map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

const TAB_LIST = [
  { id: 'profile', label: 'My Profile' },
  { id: 'security', label: 'Account & Security' },
  { id: 'preferences', label: 'Clinical Preferences' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'feedback', label: 'Feedback & Support' },
  { id: 'legal', label: 'Privacy & Legal' },
];

export default function SettingsWorkspace({
  user,
  onUserUpdated,
  preferences = DEFAULT_CLINICAL_UNIT_PREFERENCES,
  theme = 'system',
  onPreferencesSaved,
  onThemeChanged,
  onLogout,
  onLogoutAll,
  initialSection = 'profile',
  pilotMode = false,
}) {
  const [activeTab, setActiveTab] = useState(
    TAB_LIST.some((t) => t.id === initialSection) ? initialSection : 'profile'
  );
  const [prevInitialSection, setPrevInitialSection] = useState(initialSection);
  if (initialSection !== prevInitialSection) {
    setPrevInitialSection(initialSection);
    setActiveTab(TAB_LIST.some((t) => t.id === initialSection) ? initialSection : 'profile');
  }
  const [banner, setBanner] = useState({ type: '', text: '' });

  // Profile state
  const [profile, setProfile] = useState({
    full_name: user?.full_name || '',
    professional_email: user?.professional_email || '',
    username: user?.username || '',
    professional_role: user?.professional_role || 'doctor',
    registration_number: user?.registration_number || '',
    hospital_or_organization: user?.hospital_or_organization || '',
    country: user?.country || 'India',
  });
  const [savedProfileSnapshot, setSavedProfileSnapshot] = useState(profile);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profilePassword, setProfilePassword] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);

  // Password & session state
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [sessionStatus, setSessionStatus] = useState('');
  const [sessionBusy, setSessionBusy] = useState(false);
  const [forgotBusy, setForgotBusy] = useState(false);

  // Unit & appearance state
  const [unitDraft, setUnitDraft] = useState({
    weightUnit: preferences?.weightUnit || 'kg',
    heightUnit: preferences?.heightUnit || 'cm',
    creatinineUnit: preferences?.creatinineUnit || 'mg/dL',
  });
  const [themeDraft, setThemeDraft] = useState(theme || 'system');
  const [prefBusy, setPrefBusy] = useState(false);

  // Feedback form state
  const [feedback, setFeedback] = useState({
    category: FEEDBACK_CATEGORIES[0],
    subject: '',
    description: '',
    contactEmail: '',
  });
  const [submissionId, setSubmissionId] = useState(() => generateUuidV4());
  const [feedbackBusy, setFeedbackBusy] = useState(false);

  // Legal modal state
  const [legalDocKey, setLegalDocKey] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch(`${API_BASE_URL}/auth/profile`)
      .then(async (r) => {
        if (!r.ok) return null;
        return r.json();
      })
      .then((data) => {
        if (!active || !data?.user) return;
        const u = data.user;
        const loaded = {
          full_name: u.full_name || '',
          professional_email: u.professional_email || '',
          username: u.username || '',
          professional_role: u.professional_role || 'doctor',
          registration_number: u.registration_number || '',
          hospital_or_organization: u.hospital_or_organization || '',
          country: u.country || 'India',
        };
        setProfile(loaded);
        setSavedProfileSnapshot(loaded);
        if (u.clinical_preferences) {
          setUnitDraft({
            weightUnit: u.clinical_preferences.weightUnit || 'kg',
            heightUnit: u.clinical_preferences.heightUnit || 'cm',
            creatinineUnit: u.clinical_preferences.creatinineUnit || 'mg/dL',
          });
        }
        if (u.theme_preference) {
          setThemeDraft(u.theme_preference);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);

  const sensitiveFieldChanged =
    profile.professional_email.trim().toLowerCase() !== savedProfileSnapshot.professional_email.trim().toLowerCase() ||
    profile.username.trim().toLowerCase() !== savedProfileSnapshot.username.trim().toLowerCase() ||
    profile.registration_number.trim() !== savedProfileSnapshot.registration_number.trim() ||
    profile.professional_role !== savedProfileSnapshot.professional_role;

  const saveProfile = async (e) => {
    e.preventDefault();
    if (profileBusy) return;
    setBanner({ type: '', text: '' });
    if (sensitiveFieldChanged && !profilePassword) {
      setBanner({
        type: 'err',
        text: 'Enter your current password to confirm changes to email, username, role, or registration number.',
      });
      return;
    }
    setProfileBusy(true);
    try {
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/auth/profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...profile,
          ...(sensitiveFieldChanged ? { currentPassword: profilePassword } : {}),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to update profile.');
      }
      const u = data.user;
      const nextSnap = {
        full_name: u.full_name || '',
        professional_email: u.professional_email || '',
        username: u.username || '',
        professional_role: u.professional_role || profile.professional_role,
        registration_number: u.registration_number || '',
        hospital_or_organization: u.hospital_or_organization || '',
        country: u.country || 'India',
      };
      setProfile(nextSnap);
      setSavedProfileSnapshot(nextSnap);
      setProfilePassword('');
      setEditingProfile(false);
      onUserUpdated?.(u);
      setBanner({ type: 'ok', text: data.message || 'Profile saved successfully.' });
    } catch (err) {
      setBanner({ type: 'err', text: err.message || 'Unable to update profile.' });
    } finally {
      setProfileBusy(false);
    }
  };

  const cancelProfileEdit = () => {
    setProfile(savedProfileSnapshot);
    setProfilePassword('');
    setEditingProfile(false);
    setBanner({ type: '', text: '' });
  };

  const submitPasswordChange = async (e) => {
    e.preventDefault();
    if (pwBusy) return;
    setBanner({ type: '', text: '' });
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setBanner({ type: 'err', text: 'New password and confirmation do not match.' });
      return;
    }
    setPwBusy(true);
    try {
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Password change failed.');
      }
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setBanner({ type: 'ok', text: data.message || 'Password updated and previous sessions revoked.' });
    } catch (err) {
      setBanner({ type: 'err', text: err.message || 'Unable to change password.' });
    } finally {
      setPwBusy(false);
    }
  };

  const requestPasswordResetLink = async () => {
    if (forgotBusy) return;
    setBanner({ type: '', text: '' });
    setForgotBusy(true);
    try {
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailOrUsername: profile.professional_email || profile.username }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Password reset request could not be processed.');
      setBanner({ type: 'ok', text: data.message });
    } catch (err) {
      setBanner({ type: 'err', text: err.message });
    } finally {
      setForgotBusy(false);
    }
  };

  const verifyCurrentSession = async () => {
    setSessionBusy(true);
    setSessionStatus('');
    try {
      const r = await apiFetch(`${API_BASE_URL}/auth/session`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data?.user?.id) throw new Error(data.message || 'Session verification failed.');
      setSessionStatus(`Active session verified for ${data.user.username} (${data.user.account_status}).`);
    } catch (err) {
      setSessionStatus(err.message || 'Session verification failed.');
    } finally {
      setSessionBusy(false);
    }
  };

  const savePreferencesAndTheme = async (nextUnits = unitDraft, nextTheme = themeDraft) => {
    if (prefBusy) return;
    setBanner({ type: '', text: '' });
    setPrefBusy(true);
    try {
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/auth/preferences`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clinical_preferences: nextUnits,
          theme_preference: nextTheme,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to save preferences.');
      }
      onPreferencesSaved?.(data.clinical_preferences || nextUnits, data.theme_preference || nextTheme);
      onThemeChanged?.(data.theme_preference || nextTheme);
      setBanner({ type: 'ok', text: data.message || 'Preferences updated.' });
    } catch (err) {
      setBanner({ type: 'err', text: err.message || 'Unable to save preferences.' });
    } finally {
      setPrefBusy(false);
    }
  };

  const submitFeedback = async (e) => {
    e.preventDefault();
    if (feedbackBusy) return;
    setBanner({ type: '', text: '' });
    setFeedbackBusy(true);
    try {
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: feedback.category,
          subject: feedback.subject.trim(),
          description: feedback.description.trim(),
          contactEmail: feedback.contactEmail.trim(),
          submissionId,
          applicationVersion: APP_METADATA.applicationVersion,
          buildId: APP_METADATA.buildIdentifier,
          clinicalEngineVersion: APP_METADATA.clinicalEngineVersion,
          clinicalEvidenceVersion: APP_METADATA.clinicalEvidenceVersion,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Feedback delivery was not confirmed by the email provider.');
      }
      setFeedback({
        category: FEEDBACK_CATEGORIES[0],
        subject: '',
        description: '',
        contactEmail: '',
      });
      setSubmissionId(generateUuidV4());
      setBanner({
        type: 'ok',
        text: data.message || `Feedback accepted for delivery to ${APP_METADATA.supportEmail}.`,
      });
    } catch (err) {
      setBanner({ type: 'err', text: err.message || 'Unable to submit feedback right now.' });
    } finally {
      setFeedbackBusy(false);
    }
  };

  return (
    <div className="nc-settings-shell">
      <nav className="nc-settings-nav" role="tablist" aria-label="Settings sections">
        {TAB_LIST.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className="nc-settings-tab"
            onClick={() => {
              setActiveTab(tab.id);
              setBanner({ type: '', text: '' });
            }}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {banner.text && (
        <div className={banner.type === 'ok' ? 'nc-banner-ok' : 'nc-banner-err'} role="status">
          {banner.text}
        </div>
      )}

      {activeTab === 'profile' && (
        <section className="nc-settings-card" aria-label="My Profile">
          <h2>My Profile</h2>
          <p className="nc-settings-sub">
            Manage your professional account details. Verified account status and administrative privileges remain server-controlled.
          </p>
          <form onSubmit={saveProfile}>
            <div className="nc-settings-form-grid">
              <label className="nc-settings-field">
                Full name
                <input
                  value={profile.full_name}
                  disabled={!editingProfile}
                  onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
                  required
                  maxLength={120}
                />
              </label>
              <label className="nc-settings-field">
                Professional email
                <input
                  type="email"
                  value={profile.professional_email}
                  disabled={!editingProfile}
                  onChange={(e) => setProfile({ ...profile, professional_email: e.target.value })}
                  required
                  maxLength={255}
                />
              </label>
              <label className="nc-settings-field">
                Username
                <input
                  value={profile.username}
                  disabled={!editingProfile}
                  onChange={(e) => setProfile({ ...profile, username: e.target.value })}
                  required
                  maxLength={30}
                />
              </label>
              <label className="nc-settings-field">
                Professional role
                <select
                  value={profile.professional_role}
                  disabled={!editingProfile}
                  onChange={(e) => setProfile({ ...profile, professional_role: e.target.value })}
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </label>
              <label className="nc-settings-field">
                Registration number
                <input
                  value={profile.registration_number}
                  disabled={!editingProfile}
                  onChange={(e) => setProfile({ ...profile, registration_number: e.target.value })}
                  required
                  maxLength={80}
                />
              </label>
              <label className="nc-settings-field">
                Institution
                <input
                  value={profile.hospital_or_organization}
                  disabled={!editingProfile}
                  onChange={(e) => setProfile({ ...profile, hospital_or_organization: e.target.value })}
                  maxLength={150}
                />
              </label>
              <label className="nc-settings-field">
                Country
                <input
                  value={profile.country}
                  disabled={!editingProfile}
                  onChange={(e) => setProfile({ ...profile, country: e.target.value })}
                  required
                  maxLength={80}
                />
              </label>
              {editingProfile && sensitiveFieldChanged && (
                <label className="nc-settings-field">
                  Current password (required for email, username, role, or registration changes)
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={profilePassword}
                    onChange={(e) => setProfilePassword(e.target.value)}
                    required
                  />
                </label>
              )}
            </div>
            <div className="nc-settings-actions">
              {!editingProfile ? (
                <button type="button" className="nc-btn-primary" onClick={() => setEditingProfile(true)}>
                  Edit profile
                </button>
              ) : (
                <>
                  <button type="submit" className="nc-btn-primary" disabled={profileBusy}>
                    {profileBusy ? 'Saving…' : 'Save changes'}
                  </button>
                  <button type="button" className="nc-btn-secondary" disabled={profileBusy} onClick={cancelProfileEdit}>
                    Cancel changes
                  </button>
                </>
              )}
            </div>
          </form>
        </section>
      )}

      {activeTab === 'security' && (
        <section className="nc-settings-card" aria-label="Account and Security">
          <h2>Account and Security</h2>
          <p className="nc-settings-sub">
            Update your password, request secure password recovery, inspect your session, or sign out across all devices.
          </p>
          <form onSubmit={submitPasswordChange}>
            <div className="nc-settings-form-grid">
              <label className="nc-settings-field">
                Current password
                <input
                  type="password"
                  autoComplete="current-password"
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  required
                />
              </label>
              <label className="nc-settings-field">
                New password (min 10 characters)
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={72}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  required
                />
              </label>
              <label className="nc-settings-field">
                Confirm new password
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={72}
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                  required
                />
              </label>
            </div>
            <div className="nc-settings-actions">
              <button type="submit" className="nc-btn-primary" disabled={pwBusy}>
                {pwBusy ? 'Updating…' : 'Change password'}
              </button>
              {!pilotMode && (
                <button type="button" className="nc-btn-secondary" disabled={forgotBusy} onClick={requestPasswordResetLink}>
                  {forgotBusy ? 'Sending…' : 'Forgot password / Send reset link'}
                </button>
              )}
            </div>
          </form>

          <hr style={{ margin: '18px 0', borderColor: '#dde8ee' }} />

          <div className="nc-settings-actions">
            <button type="button" className="nc-btn-secondary" disabled={sessionBusy} onClick={verifyCurrentSession}>
              {sessionBusy ? 'Checking session…' : 'Verify current session'}
            </button>
            <button type="button" className="nc-btn-secondary" onClick={onLogout}>
              Sign out
            </button>
            <button type="button" className="nc-btn-danger" onClick={onLogoutAll || onLogout}>
              Sign out from all devices
            </button>
          </div>
          {sessionStatus && <p role="status" style={{ marginTop: 10 }}>{sessionStatus}</p>}
        </section>
      )}

      {activeTab === 'preferences' && (
        <section className="nc-settings-card" aria-label="Clinical Preferences">
          <h2>Clinical Preferences</h2>
          <p className="nc-settings-sub">
            Choose default entry units for new assessments (India defaults: kg, cm, mg/dL). Changing preferences never alters clinical rules or saved historical records.
          </p>
          <div className="nc-settings-form-grid">
            <label className="nc-settings-field">
              Preferred weight unit
              <select
                aria-label="Preferred weight unit"
                value={unitDraft.weightUnit}
                onChange={(e) => setUnitDraft({ ...unitDraft, weightUnit: e.target.value })}
              >
                {SUPPORTED_WEIGHT_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>{u.label}</option>
                ))}
              </select>
            </label>
            <label className="nc-settings-field">
              Preferred height unit
              <select
                aria-label="Preferred height unit"
                value={unitDraft.heightUnit}
                onChange={(e) => setUnitDraft({ ...unitDraft, heightUnit: e.target.value })}
              >
                {SUPPORTED_HEIGHT_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>{u.label}</option>
                ))}
              </select>
            </label>
            <label className="nc-settings-field">
              Preferred serum creatinine unit
              <select
                aria-label="Preferred serum creatinine unit"
                value={unitDraft.creatinineUnit}
                onChange={(e) => setUnitDraft({ ...unitDraft, creatinineUnit: e.target.value })}
              >
                {SUPPORTED_CREATININE_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>{u.label}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="nc-settings-actions">
            <button type="button" className="nc-btn-primary" disabled={prefBusy} onClick={() => savePreferencesAndTheme(unitDraft, themeDraft)}>
              {prefBusy ? 'Saving…' : 'Save clinical preferences'}
            </button>
            <button
              type="button"
              className="nc-btn-secondary"
              disabled={prefBusy}
              onClick={() => {
                const defaults = { ...DEFAULT_CLINICAL_UNIT_PREFERENCES };
                setUnitDraft(defaults);
                savePreferencesAndTheme(defaults, themeDraft);
              }}
            >
              Reset to India defaults (kg, cm, mg/dL)
            </button>
          </div>
        </section>
      )}

      {activeTab === 'appearance' && (
        <section className="nc-settings-card" aria-label="Appearance">
          <h2>Appearance</h2>
          <p className="nc-settings-sub">
            Select how NOACare renders across all pages while preserving high-contrast clinical safety alerts.
          </p>
          <div className="nc-theme-grid" role="radiogroup" aria-label="Theme preference">
            {[
              { value: 'light', label: 'Light theme' },
              { value: 'dark', label: 'Dark theme' },
              { value: 'system', label: 'System theme' },
            ].map((opt) => (
              <label key={opt.value} className="nc-theme-option">
                <input
                  type="radio"
                  name="nc-theme-choice"
                  value={opt.value}
                  checked={themeDraft === opt.value}
                  onChange={() => {
                    setThemeDraft(opt.value);
                    onThemeChanged?.(opt.value);
                  }}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
          <div className="nc-settings-actions">
            <button type="button" className="nc-btn-primary" disabled={prefBusy} onClick={() => savePreferencesAndTheme(unitDraft, themeDraft)}>
              {prefBusy ? 'Saving…' : 'Save appearance preference'}
            </button>
          </div>
        </section>
      )}

      {activeTab === 'feedback' && (
        <section className="nc-settings-card" aria-label="Feedback and Support">
          <h2>Feedback and Support</h2>
          <p className="nc-settings-sub">
            Messages are sent exclusively to {APP_METADATA.supportEmail} via authenticated server delivery. Do not include patient names, patient IDs, or credentials.
          </p>
          <form onSubmit={submitFeedback}>
            <div className="nc-settings-form-grid">
              <label className="nc-settings-field">
                Feedback category
                <select
                  value={feedback.category}
                  onChange={(e) => setFeedback({ ...feedback, category: e.target.value })}
                >
                  {FEEDBACK_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="nc-settings-field">
                Optional contact email
                <input
                  type="email"
                  value={feedback.contactEmail}
                  onChange={(e) => setFeedback({ ...feedback, contactEmail: e.target.value })}
                  placeholder="Optional reply email"
                  maxLength={254}
                />
              </label>
            </div>
            <label className="nc-settings-field" style={{ marginTop: 12 }}>
              Subject
              <input
                value={feedback.subject}
                onChange={(e) => setFeedback({ ...feedback, subject: e.target.value })}
                required
                minLength={3}
                maxLength={140}
                placeholder="Concise summary of issue or suggestion"
              />
            </label>
            <label className="nc-settings-field" style={{ marginTop: 12 }}>
              Description
              <textarea
                value={feedback.description}
                onChange={(e) => setFeedback({ ...feedback, description: e.target.value })}
                required
                minLength={10}
                maxLength={2000}
                placeholder="Describe steps or improvement without any patient identifiers, tokens, or secrets"
              />
            </label>
            <dl className="nc-meta-dl">
              <div><dt>Application version</dt><dd>{APP_METADATA.applicationVersion}</dd></div>
              <div><dt>Build identifier</dt><dd>{APP_METADATA.buildIdentifier}</dd></div>
            </dl>
            <div className="nc-settings-actions">
              <button type="submit" className="nc-btn-primary" disabled={feedbackBusy}>
                {feedbackBusy ? 'Submitting…' : 'Send feedback'}
              </button>
            </div>
          </form>
        </section>
      )}

      {activeTab === 'legal' && (
        <section className="nc-settings-card" aria-label="Privacy and Legal">
          <h2>Privacy and Legal</h2>
          <p className="nc-settings-sub">
            Review clinical governance documents and verified runtime metadata for this build.
          </p>
          <div className="nc-settings-actions" style={{ marginTop: 0 }}>
            <button type="button" className="nc-btn-secondary" onClick={() => setLegalDocKey('privacy')}>Privacy policy</button>
            <button type="button" className="nc-btn-secondary" onClick={() => setLegalDocKey('terms')}>Terms and conditions</button>
            <button type="button" className="nc-btn-secondary" onClick={() => setLegalDocKey('disclaimer')}>Clinical disclaimer</button>
            <button type="button" className="nc-btn-secondary" onClick={() => setLegalDocKey('about')}>About NOACare</button>
          </div>
          <dl className="nc-meta-dl">
            <div><dt>Application version</dt><dd>{APP_METADATA.applicationVersion}</dd></div>
            <div><dt>Build identifier</dt><dd>{APP_METADATA.buildIdentifier}</dd></div>
            <div><dt>Clinical engine version</dt><dd>{APP_METADATA.clinicalEngineVersion}</dd></div>
            <div><dt>Clinical evidence version</dt><dd>{APP_METADATA.clinicalEvidenceVersion}</dd></div>
            <div><dt>Supported clinical region</dt><dd>{APP_METADATA.supportedClinicalRegion}</dd></div>
            <div><dt>Clinical release status</dt><dd>{APP_METADATA.clinicalReleaseStatus}</dd></div>
          </dl>
        </section>
      )}

      {legalDocKey && LEGAL_DOCUMENTS[legalDocKey] && (
        <div className="nc-legal-overlay" role="dialog" aria-modal="true" aria-label={LEGAL_DOCUMENTS[legalDocKey].title}>
          <div className="nc-legal-modal">
            <h3>{LEGAL_DOCUMENTS[legalDocKey].title}</h3>
            {LEGAL_DOCUMENTS[legalDocKey].body.map((para, idx) => (
              <p key={idx}>{para}</p>
            ))}
            <div className="nc-settings-actions">
              <button type="button" className="nc-btn-primary" onClick={() => setLegalDocKey('')}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
