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
import {
  LEGAL_DOCUMENTS,
  LEGAL_DOCUMENT_ORDER,
  LEGAL_EFFECTIVE_DATE,
  CDSS_STATEMENT,
} from './legalDocuments.mjs';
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
  { id: 'feedback', label: 'Feedback & Support' },
  { id: 'legal', label: 'Privacy & Legal' },
  { id: 'about', label: 'About NOACare' },
];

export default function SettingsWorkspace({
  user,
  onUserUpdated,
  preferences = DEFAULT_CLINICAL_UNIT_PREFERENCES,
  theme = 'light',
  onPreferencesSaved,
  onLogout,
  onLogoutAll,
  initialSection = 'profile',
  pilotMode = false,
}) {
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const saved = sessionStorage.getItem('noacare_settings_tab');
      if (saved && TAB_LIST.some((t) => t.id === saved)) return saved;
    } catch { /* ignore storage errors */ }
    return TAB_LIST.some((t) => t.id === initialSection) ? initialSection : 'profile';
  });
  const [prevInitialSection, setPrevInitialSection] = useState(initialSection);
  if (initialSection !== prevInitialSection) {
    setPrevInitialSection(initialSection);
    const nextTab = TAB_LIST.some((t) => t.id === initialSection) ? initialSection : 'profile';
    setActiveTab(nextTab);
    try { sessionStorage.setItem('noacare_settings_tab', nextTab); } catch { /* ignore */ }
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

  // Password & recovery state
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [forgotBusy, setForgotBusy] = useState(false);

  // Unit preferences state (independent from appearance)
  const [unitDraft, setUnitDraft] = useState({
    weightUnit: preferences?.weightUnit || 'kg',
    heightUnit: preferences?.heightUnit || 'cm',
    creatinineUnit: preferences?.creatinineUnit || 'mg/dL',
  });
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

  // Privacy & Legal active document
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
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [user?.id]);

  // Escape closes legal dialog
  useEffect(() => {
    if (!legalDocKey) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setLegalDocKey('');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [legalDocKey]);

  const emailChanged =
    profile.professional_email.trim().toLowerCase() !==
    savedProfileSnapshot.professional_email.trim().toLowerCase();
  const roleOrRegChanged =
    profile.registration_number.trim() !== savedProfileSnapshot.registration_number.trim() ||
    profile.professional_role !== savedProfileSnapshot.professional_role;
  const sensitiveFieldChanged =
    emailChanged ||
    roleOrRegChanged ||
    profile.username.trim().toLowerCase() !== savedProfileSnapshot.username.trim().toLowerCase();

  const saveProfile = async (e) => {
    e.preventDefault();
    if (!editingProfile || profileBusy) return;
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

  // Saves ONLY clinical unit preferences; never touches appearance.
  const saveClinicalPreferences = async (nextUnits = unitDraft) => {
    if (prefBusy) return;
    setBanner({ type: '', text: '' });
    setPrefBusy(true);
    try {
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/auth/preferences`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clinical_preferences: nextUnits }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to save clinical preferences.');
      }
      const savedUnits = data.clinical_preferences || nextUnits;
      setUnitDraft({
        weightUnit: savedUnits.weightUnit || 'kg',
        heightUnit: savedUnits.heightUnit || 'cm',
        creatinineUnit: savedUnits.creatinineUnit || 'mg/dL',
      });
      onPreferencesSaved?.(savedUnits, theme);
      setBanner({ type: 'ok', text: data.message || 'Clinical measurement preferences saved.' });
    } catch (err) {
      setBanner({ type: 'err', text: err.message || 'Unable to save clinical preferences.' });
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
        text: 'Feedback sent successfully.',
      });
    } catch (err) {
      setBanner({ type: 'err', text: err.message || 'Unable to submit feedback right now.' });
    } finally {
      setFeedbackBusy(false);
    }
  };

  const activeLegalDoc = legalDocKey ? LEGAL_DOCUMENTS[legalDocKey] : null;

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
              try { sessionStorage.setItem('noacare_settings_tab', tab.id); } catch { /* ignore */ }
              setBanner({ type: '', text: '' });
            }}
          >
            {tab.label}
          </button>
        ))}
        <button
          type="button"
          className="nc-settings-tab nc-settings-tab-signout"
          onClick={onLogout}
        >
          Sign out
        </button>
      </nav>

      {banner.text && (
        <div className={banner.type === 'ok' ? 'nc-banner-ok' : 'nc-banner-err'} role="status">
          {banner.text}
        </div>
      )}

      <div key={activeTab} className="nc-page-transition">
      {activeTab === 'profile' && (
        <section className="nc-settings-card" aria-label="My Profile">
          <h2>My Profile</h2>
          <p className="nc-settings-sub">
            Manage your professional account details. Account verification status and administrative privileges remain server-controlled.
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
                Institution or organization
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
                  Current password (required for sensitive changes)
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
            {editingProfile && (emailChanged || roleOrRegChanged) && (
              <p className="nc-settings-note">
                {emailChanged && 'Changing your professional email requires verifying ownership of the new address before full activation. '}
                {roleOrRegChanged && 'Changes to professional role or registration number remain subject to the applicable professional verification workflow.'}
              </p>
            )}
            <div className="nc-settings-actions">
              {!editingProfile ? (
                <button
                  key="edit-profile-btn"
                  type="button"
                  className="nc-btn-primary"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setBanner({ type: '', text: '' });
                    setEditingProfile(true);
                  }}
                >
                  Edit profile
                </button>
              ) : (
                <>
                  <button
                    key="save-profile-btn"
                    type="submit"
                    className="nc-btn-primary"
                    disabled={profileBusy}
                  >
                    {profileBusy ? 'Saving…' : 'Save changes'}
                  </button>
                  <button
                    key="cancel-profile-btn"
                    type="button"
                    className="nc-btn-secondary"
                    disabled={profileBusy}
                    onClick={cancelProfileEdit}
                  >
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
          <h2>Account &amp; Security</h2>
          <p className="nc-settings-sub">
            Update your password, request a secure password reset link, or manage active sessions.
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

          <hr className="nc-settings-divider" />

          <div className="nc-settings-subsection">
            <h3>Sessions</h3>
            <p className="nc-settings-sub">
              Changing your password, signing out, or signing out from all devices revokes previously issued session tokens on the server. Other browsers and devices must sign in again.
            </p>
            <div className="nc-settings-actions">
              <button type="button" className="nc-btn-secondary" onClick={onLogout}>
                Sign out
              </button>
              <button type="button" className="nc-btn-danger" onClick={onLogoutAll || onLogout}>
                Sign out from all devices
              </button>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'preferences' && (
        <section className="nc-settings-card" aria-label="Clinical Preferences">
          <h2>Clinical Preferences</h2>
          <p className="nc-settings-sub">
            Select preferred entry units for new assessments (India defaults: kg, cm, mg/dL). Existing saved patient measurements are never reinterpreted, and clinical dosing rules remain unchanged.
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
            <button type="button" className="nc-btn-primary" disabled={prefBusy} onClick={() => saveClinicalPreferences(unitDraft)}>
              {prefBusy ? 'Saving…' : 'Save Preferences'}
            </button>
            <button
              type="button"
              className="nc-btn-secondary"
              disabled={prefBusy}
              onClick={() => {
                const defaults = { ...DEFAULT_CLINICAL_UNIT_PREFERENCES };
                setUnitDraft(defaults);
                saveClinicalPreferences(defaults);
              }}
            >
              Reset to Defaults
            </button>
          </div>
        </section>
      )}

      {activeTab === 'feedback' && (
        <section className="nc-settings-card" aria-label="Feedback and Support">
          <h2>Feedback &amp; Support</h2>
          <p className="nc-settings-sub">
            Messages are sent automatically to {APP_METADATA.supportEmail} through the authenticated server email service. Do not include patient names, patient IDs, clinical records, or credentials.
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
                Optional reply email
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
            <div className="nc-settings-actions">
              <button type="submit" className="nc-btn-primary" disabled={feedbackBusy}>
                {feedbackBusy ? 'Sending…' : 'Send feedback'}
              </button>
            </div>
          </form>
        </section>
      )}

      {activeTab === 'legal' && (
        <section className="nc-settings-card" aria-label="Privacy and Legal">
          <h2>Privacy &amp; Legal</h2>
          <p className="nc-settings-sub">
            Review the Privacy Policy, Terms and Conditions, and Clinical Disclaimer. Effective date: {LEGAL_EFFECTIVE_DATE}. Support contact: {APP_METADATA.supportEmail}.
          </p>
          <div className="nc-legal-cards">
            {LEGAL_DOCUMENT_ORDER.map((key) => {
              const doc = LEGAL_DOCUMENTS[key];
              return (
                <article key={doc.id} className="nc-legal-card">
                  <h3>{doc.title}</h3>
                  <p>{doc.summary}</p>
                  <button
                    type="button"
                    className="nc-btn-secondary"
                    onClick={() => setLegalDocKey(doc.id)}
                  >
                    Read {doc.title}
                  </button>
                </article>
              );
            })}
          </div>
          <p className="nc-settings-disclaimer-inline">{CDSS_STATEMENT}</p>
        </section>
      )}

      {activeTab === 'about' && (
        <section className="nc-settings-card" aria-label="About NOACare">
          <div className="nc-about-header">
            <div className="nc-about-logo" aria-hidden="true">NC</div>
            <div>
              <h2>{APP_METADATA.applicationName}</h2>
              <p className="nc-settings-sub" style={{ margin: 0 }}>
                Clinical decision support for non-vitamin K antagonist oral anticoagulants (NOACs).
              </p>
            </div>
          </div>

          <dl className="nc-meta-dl">
            <div><dt>Application version</dt><dd>1.01</dd></div>
            <div><dt>Clinical engine version</dt><dd>1.01</dd></div>
            <div><dt>Evidence version</dt><dd>1.01</dd></div>
            <div><dt>Support email</dt><dd>{APP_METADATA.supportEmail}</dd></div>
          </dl>

          <p className="nc-settings-disclaimer-inline" style={{ marginTop: 14 }}>
            {CDSS_STATEMENT} Always verify patient-specific recommendations against current approved prescribing information and independent clinical judgment.
          </p>
        </section>
      )}
      </div>

      {activeLegalDoc && (
        <div
          className="nc-legal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="nc-legal-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLegalDocKey('');
          }}
        >
          <div className="nc-legal-modal">
            <div className="nc-legal-modal-header">
              <div>
                <h3 id="nc-legal-dialog-title">{activeLegalDoc.title}</h3>
                <p className="nc-legal-effective">Effective date: {activeLegalDoc.effectiveDate}</p>
              </div>
              <button
                type="button"
                className="nc-btn-secondary"
                aria-label={`Close ${activeLegalDoc.title}`}
                onClick={() => setLegalDocKey('')}
              >
                Close
              </button>
            </div>

            <div className="nc-legal-doc-nav" role="tablist" aria-label="Legal documents">
              {LEGAL_DOCUMENT_ORDER.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={legalDocKey === key}
                  className="nc-settings-tab"
                  onClick={() => setLegalDocKey(key)}
                >
                  {LEGAL_DOCUMENTS[key].title}
                </button>
              ))}
            </div>

            <div className="nc-legal-modal-body">
              {activeLegalDoc.sections.map((section) => (
                <section key={section.heading} className="nc-legal-section">
                  <h4>{section.heading}</h4>
                  {section.paragraphs.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </section>
              ))}
            </div>

            <div className="nc-settings-actions nc-legal-modal-footer">
              <button type="button" className="nc-btn-secondary" onClick={() => setLegalDocKey('')}>
                Back to Privacy &amp; Legal
              </button>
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
