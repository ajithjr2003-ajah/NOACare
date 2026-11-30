
import { useState } from 'react';
import './App.css';
import Dashboard from './Dashboard';
import PatientDetails from './components/PatientDetails';
import ClinicalInfo from './components/ClinicalInfo';
import LaboratoryVitals from './components/LaboratoryVitals';
import MedicationDetails from './components/MedicationDetails';
import AssessmentReviewResult from './components/AssessmentReviewResult';
import AssessmentFrame from './components/AssessmentFrame';
import './design-system.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
function App() {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const savedUser = sessionStorage.getItem('noacare_current_user');
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });
  const [page, setPage] = useState(() => {
    try {
      return sessionStorage.getItem('noacare_current_user') ? 'dashboard' :
        (sessionStorage.getItem('noacare_access_confirmed') === 'true' ? 'login' : 'access');
    } catch {
      return 'access';
    }
  });

  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [professional, setProfessional] = useState(false);

  const [modal, setModal] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');


  // NOACare five-step assessment draft state.
  // Drafts are separated by signed-in account in this browser.
  const [assessmentStep, setAssessmentStep] = useState(1);
  const [databasePatientId, setDatabasePatientId] = useState(null);
const [databaseAssessmentId, setDatabaseAssessmentId] = useState(null);
  const [assessmentData, setAssessmentData] = useState({
    patient: null,
    clinicalInfo: null,
    laboratoryVitals: null,
    medicationDetails: null
  });

  // The patient's applicable prescribing jurisdiction is selected per assessment.
  // The account country is only used to suggest an initial selection.
  const [selectedRegulatoryRegion, setSelectedRegulatoryRegion] = useState('');

  const getSuggestedRegulatoryRegion = (country) => {
    const normalizedCountry = String(country || '').trim().toLowerCase();

    if (normalizedCountry === 'india') return 'India';
    if (normalizedCountry === 'united states' || normalizedCountry === 'usa' || normalizedCountry === 'us') {
      return 'USA';
    }
    if (normalizedCountry === 'germany' || normalizedCountry === 'france' ||
        normalizedCountry === 'italy' || normalizedCountry === 'spain' ||
        normalizedCountry === 'netherlands' || normalizedCountry === 'ireland' ||
        normalizedCountry === 'belgium' || normalizedCountry === 'austria' ||
        normalizedCountry === 'portugal' || normalizedCountry === 'sweden' ||
        normalizedCountry === 'denmark' || normalizedCountry === 'finland' ||
        normalizedCountry === 'poland' || normalizedCountry === 'greece' ||
        normalizedCountry === 'czech republic' || normalizedCountry === 'romania' ||
        normalizedCountry === 'hungary' || normalizedCountry === 'bulgaria' ||
        normalizedCountry === 'croatia' || normalizedCountry === 'slovakia' ||
        normalizedCountry === 'slovenia' || normalizedCountry === 'lithuania' ||
        normalizedCountry === 'latvia' || normalizedCountry === 'estonia' ||
        normalizedCountry === 'luxembourg' || normalizedCountry === 'malta' ||
        normalizedCountry === 'cyprus') {
      return 'EU';
    }

    // UK, Australia, Canada and other countries require manual selection.
    return '';
  };

  const handleRegulatoryRegionChange = (region) => {
    setSelectedRegulatoryRegion(region);

    const key = getDraftStorageKey();
    if (!key) return;

    try {
      const existing = JSON.parse(localStorage.getItem(key) || '{}');
      localStorage.setItem(key, JSON.stringify({
        ...existing,
        regulatoryRegion: region,
        databasePatientId: databasePatientId,
        databaseAssessmentId: databaseAssessmentId,
        updatedAt: new Date().toISOString()
      }));
    } catch (storageError) {
      console.error('NOACare regulatory region could not be saved:', storageError);
    }
  };

  const getDraftStorageKey = () => {
    const userKey =
      currentUser?.id ||
      currentUser?.user_id ||
      currentUser?.username ||
      currentUser?.email;

    return userKey ? `noacare_assessment_draft_${String(userKey)}` : null;
  };

  const writeDraft = (
    data,
    step = assessmentStep,
    region = selectedRegulatoryRegion,
    patientId = databasePatientId,
    assessmentId = databaseAssessmentId
  ) => {
    const key = getDraftStorageKey();
    if (!key) return;

    try {
      localStorage.setItem(key, JSON.stringify({
        assessmentData: data,
        assessmentStep: step,
        regulatoryRegion: region,
        databasePatientId: patientId,
        databaseAssessmentId: assessmentId,
        updatedAt: new Date().toISOString()
      }));
    } catch (storageError) {
      console.error('NOACare draft could not be saved:', storageError);
    }
  };

  const saveAssessmentSection = (section, value) => {
    setAssessmentData(previous => {
      const updated = { ...previous, [section]: value };
      writeDraft(updated);
      return updated;
    });
  };

  const changeAssessmentStep = (nextStep) => {
    setAssessmentStep(nextStep);
    const key = getDraftStorageKey();
    if (!key) return;

    try {
      const existing = JSON.parse(localStorage.getItem(key) || '{}');
      localStorage.setItem(key, JSON.stringify({
        ...existing,
        assessmentData: existing.assessmentData || assessmentData,
        assessmentStep: nextStep,
        databasePatientId: databasePatientId || existing.databasePatientId || null,
        databaseAssessmentId: databaseAssessmentId || existing.databaseAssessmentId || null,
        regulatoryRegion: selectedRegulatoryRegion || existing.regulatoryRegion || '',
        updatedAt: new Date().toISOString()
      }));
    } catch (storageError) {
      console.error('NOACare draft step could not be saved:', storageError);
    }
  };

  const startAssessment = () => {
    const key = getDraftStorageKey();
    let savedDraft = null;

    if (key) {
      try {
        const raw = localStorage.getItem(key);
        savedDraft = raw ? JSON.parse(raw) : null;
      } catch (storageError) {
        console.error('NOACare draft could not be restored:', storageError);
      }
    }

    const savedData = savedDraft?.assessmentData || {};
    const savedPatient = savedData.patient || {};

    const suggestedRegion = getSuggestedRegulatoryRegion(currentUser?.country);
    const regionForThisAssessment = savedDraft?.regulatoryRegion || suggestedRegion;
    setSelectedRegulatoryRegion(regionForThisAssessment);

    // Do not treat default values (male / Normal) as a real patient draft.
    const patientHasEnteredData = [
      'patientId', 'age', 'height', 'weight', 'creatinine',
      'sbp', 'dbp', 'heartRate'
    ].some(field => {
      const value = savedPatient[field];
      return value !== null && value !== undefined && String(value).trim() !== '';
    });

    const otherSectionsHaveData = [
      savedData.clinicalInfo,
      savedData.laboratoryVitals,
      savedData.medicationDetails
    ].some(section => section && Object.values(section).some(value => {
      if (value === null || value === undefined || value === '') return false;
      if (Array.isArray(value)) return value.length > 0;
      if (typeof value === 'object') return Object.keys(value).length > 0;
      return value !== false;
    }));

    const hasSavedInformation = patientHasEnteredData || otherSectionsHaveData;

    if (
      hasSavedInformation &&
      window.confirm('An unfinished patient assessment was found. Click OK to resume it, or Cancel to start a new patient assessment.')
    ) {
      setAssessmentData(savedDraft.assessmentData);
      setDatabasePatientId(savedDraft.databasePatientId || null);
      setDatabaseAssessmentId(savedDraft.databaseAssessmentId || null);
      const savedStep = Number(savedDraft.assessmentStep);
      setAssessmentStep(savedStep >= 1 && savedStep <= 5 ? savedStep : 1);
    } else {
      const emptyAssessment = {
        patient: null,
        clinicalInfo: null,
        laboratoryVitals: null,
        medicationDetails: null
      };
      setAssessmentData(emptyAssessment);
      setAssessmentStep(1);
      setDatabasePatientId(null);
      setDatabaseAssessmentId(null);
      writeDraft(emptyAssessment, 1, regionForThisAssessment, null, null);
    }

    setPage('assessment');
  };

  // Resume a database-backed draft selected from the Patient List.
  const resumeDatabaseAssessment = (patientRecord) => {
    const stored = patientRecord?.patient_data || {};
    const {
      clinicalInfo = null,
      laboratoryVitals = null,
      medicationDetails = null,
      ...patient
    } = stored;

    const restoredData = {
      patient,
      clinicalInfo,
      laboratoryVitals,
      medicationDetails
    };

    const restoredPatientId = patientRecord?.id || null;
    const restoredAssessmentId = patientRecord?.latest_assessment_id || null;
    const restoredStep = Number(patientRecord?.latest_assessment_step || 1);
    const safeStep = restoredStep >= 1 && restoredStep <= 5 ? restoredStep : 1;

    if (!restoredPatientId || !restoredAssessmentId) {
      window.alert('This patient does not have a recoverable draft assessment. Please check the patient record.');
      return;
    }

    const key = getDraftStorageKey();
    let savedDraft = {};
    if (key) {
      try {
        savedDraft = JSON.parse(localStorage.getItem(key) || '{}');
      } catch (storageError) {
        console.error('NOACare draft metadata could not be read:', storageError);
      }
    }
    const region = savedDraft?.regulatoryRegion || getSuggestedRegulatoryRegion(currentUser?.country);

    setAssessmentData(restoredData);
    setDatabasePatientId(restoredPatientId);
    setDatabaseAssessmentId(restoredAssessmentId);
    setAssessmentStep(safeStep);
    setSelectedRegulatoryRegion(region);

    writeDraft(restoredData, safeStep, region, restoredPatientId, restoredAssessmentId);
    setPage('assessment');
  };

  const goToDashboard = () => {
    writeDraft(assessmentData, assessmentStep);
    setPage('dashboard');
  };

  const [login, setLogin] = useState({
    username: '',
    password: '',
    remember: false
  });

  const [register, setRegister] = useState({
    fullName: '',
    email: '',
    username: '',
    password: '',
    confirmPassword: '',
    professionRole: '',
    hospital: '',
    registrationNumber: '',
    country: 'India'
  });

  const canContinue = terms && privacy && professional;

  // =====================================
  // LOGIN INPUT HANDLER
  // =====================================

  const updateLogin = (e) => {
    const { name, value, checked, type } = e.target;

    setLogin(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  // =====================================
  // REGISTRATION INPUT HANDLER
  // =====================================

  const updateRegister = (e) => {
    const { name, value } = e.target;

    setRegister(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // =====================================
  // API RESPONSE HANDLER
  // =====================================

  const getResponseData = async (response) => {
    try {
      return await response.json();
    } catch {
      throw new Error('Invalid response from NOACare server.');
    }
  };

  // =====================================
  // USER LOGIN
  // =====================================

  const handleLogin = async (e) => {
    e.preventDefault();

    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          username: login.username.trim(),
          password: login.password
        })
      });

      const data = await getResponseData(response);

      if (!response.ok) {
        throw new Error(data.message || 'Login failed.');
      }

      if (!data.user) {
        throw new Error('User information was not received.');
      }

      // Check whether backend returned a JWT token
if (!data.token) {
  throw new Error('Authentication token was not received.');
}

// Ensure the backend returned an authentication token
if (!data.token) {
  throw new Error('Authentication token was not received.');
}

// Store the JWT token with the logged-in user
const user = {
  ...data.user,
  token: data.token,
  professional_role:
    data.user.professional_role ||
    data.user.profession_role ||
    'Healthcare Professional'
};

setCurrentUser(user);
      try { sessionStorage.setItem('noacare_current_user', JSON.stringify(user)); } catch (storageError) { console.error('Session could not be saved:', storageError); }

      setSuccess('Login successful!');

      // Open dashboard
      setPage('dashboard');

      setLogin(prev => ({
        ...prev,
        password: ''
      }));

    } catch (err) {
      setError(
        err.message === 'Failed to fetch'
          ? 'Cannot connect to NOACare server. Check your backend.'
          : err.message
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================
  // USER REGISTRATION
  // =====================================

  const handleRegister = async (e) => {
    e.preventDefault();

    setError('');
    setSuccess('');

    if (register.password !== register.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (register.password.length < 10) {
      setError('Password must contain at least 10 characters.');
      return;
    }

    if (!terms || !privacy || !professional) {
      setError('Please complete all professional confirmations.');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          fullName: register.fullName.trim(),
          professionalEmail: register.email.trim(),
          username: register.username.trim(),
          password: register.password,
          professionRole: register.professionRole,
          institution: register.hospital.trim(),
          registrationNumber: register.registrationNumber.trim(),
          country: register.country.trim(),
          termsAccepted: terms,
          privacyAccepted: privacy,
          professionalDeclaration: professional
        })
      });

      const data = await getResponseData(response);

      if (!response.ok) {
        throw new Error(data.message || 'Registration failed.');
      }

      setSuccess(
        data.message || 'Account created successfully. Please log in.'
      );

      setLogin({
        username: register.username.trim(),
        password: '',
        remember: false
      });

      setRegister({
        fullName: '',
        email: '',
        username: '',
        password: '',
        confirmPassword: '',
        professionRole: '',
        hospital: '',
        registrationNumber: '',
        country: 'India'
      });

      setPage('login');

    } catch (err) {
      setError(
        err.message === 'Failed to fetch'
          ? 'Cannot connect to NOACare backend.'
          : err.message
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================
  // LOGOUT
  // =====================================

  const handleLogout = () => {
    setCurrentUser(null);
    try { sessionStorage.removeItem('noacare_current_user'); } catch (storageError) { console.error('Session could not be cleared:', storageError); }

    setLogin({
      username: '',
      password: '',
      remember: false
    });

    setError('');
    setSuccess('');
    setPage('login');
  };

  // =====================================
  // PROFESSIONAL ACCESS CONFIRMATION
  // =====================================

  if (page === 'access') {
    return (
      <main className="access-page">

        <section className="confirmation-card">

          <header className="confirmation-header">

            <div className="header-logo">
              <img
                src="/assets/noacare-logo.png"
                alt="NOACare"
              />
            </div>

            <div>
              <h1>Professional Access Confirmation</h1>
              <p>
                Confirm your professional eligibility before continuing.
              </p>
            </div>

          </header>

          <div className="confirmation-content">

            <div className="professional-notice">

              <div className="notice-icon">i</div>

              <div>
                <h3>Professional Eligibility</h3>

                <p>
                  NOACare provides clinical decision support
                  for direct oral anticoagulant therapy.
                  It is intended for authorized healthcare
                  professionals and trainees.

                  It does not replace professional medical
                  judgment or official clinical guidelines.
                </p>
              </div>

            </div>

            <div className="confirmation-options">

              <label className="confirmation-option">
                <input
                  type="checkbox"
                  checked={terms}
                  onChange={e => setTerms(e.target.checked)}
                />

                <span>
                  I accept the{' '}
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => setModal('terms')}
                  >
                    Terms and Conditions
                  </button>.
                  <small>REQUIRED</small>
                </span>
              </label>

              <label className="confirmation-option">
                <input
                  type="checkbox"
                  checked={privacy}
                  onChange={e => setPrivacy(e.target.checked)}
                />

                <span>
                  I accept the{' '}
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => setModal('privacy')}
                  >
                    Privacy Policy
                  </button>.
                  <small>REQUIRED</small>
                </span>
              </label>

              <label className="confirmation-option">
                <input
                  type="checkbox"
                  checked={professional}
                  onChange={e => setProfessional(e.target.checked)}
                />

                <span>
                  I confirm that I am an eligible healthcare
                  professional or authorized trainee.
                  <small>REQUIRED</small>
                </span>
              </label>

            </div>

          </div>

          <footer className="confirmation-footer">

            <p>
              {canContinue
                ? 'All confirmations completed.'
                : 'Please complete all required confirmations.'}
            </p>

            <button
              className="continue-button"
              disabled={!canContinue}
              onClick={() => {
                 try { sessionStorage.setItem('noacare_access_confirmed', 'true'); } catch (storageError) { console.error(storageError); }
                 setPage('login');
               }}
            >
              AGREE & CONTINUE →
            </button>

          </footer>

        </section>

        {modal && (
          <div
            className="modal-overlay"
            onClick={() => setModal('')}
          >
            <div
              className="policy-modal"
              onClick={e => e.stopPropagation()}
            >

              <button
                className="modal-close"
                onClick={() => setModal('')}
              >
                ×
              </button>

              <h2>
                {modal === 'terms'
                  ? 'Terms and Conditions'
                  : 'Privacy Policy'}
              </h2>

              <p>
                {modal === 'terms'
                  ? 'NOACare is a clinical decision support research application. Recommendations must be reviewed by authorized healthcare professionals. The application does not replace clinical judgment or prescribing responsibility.'
                  : 'NOACare is designed to protect professional and patient information. Patient information should only be collected and processed with appropriate authorization and safeguards.'}
              </p>

              <p>
                Final approved legal documents must be
                added before production deployment.
              </p>

              <button
                className="modal-ok"
                onClick={() => setModal('')}
              >
                Close
              </button>

            </div>
          </div>
        )}

      </main>
    );
  }

  // =====================================
  // LOGIN PAGE
  // =====================================

  if (page === 'login') {
    return (
      <main className="access-page">

        <section className="auth-layout">

          <div className="auth-left">

            <img
              className="auth-brand-logo"
              src="/assets/noacare-logo.png"
              alt="NOACare"
            />

            <h1>
              Clinical Decision Support
              <span>for NOAC Therapy</span>
            </h1>

            <p>
              Evidence Today for Safer Anticoagulation Tomorrow
            </p>

            <div className="auth-status">
              <span></span>
              Secure Clinical Decision Support
            </div>

          </div>

          <div className="auth-right">

            <img
              className="login-logo"
              src="/assets/noacare-logo.png"
              alt="NOACare"
            />

            <h2>Welcome to NOACare</h2>

            <p className="auth-subtitle">
              Sign in to access your clinical workspace.
            </p>

            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}

            {success && (
              <div className="auth-success" role="status">
                {success}
              </div>
            )}

            <form
              className="auth-form"
              onSubmit={handleLogin}
            >

              <label>Username / Professional Email</label>

              <input
                name="username"
                value={login.username}
                onChange={updateLogin}
                placeholder="Enter username or email"
                autoComplete="username"
                required
              />

              <label>Password</label>

              <div className="password-field">

                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  value={login.password}
                  onChange={updateLogin}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>

              </div>

              <div className="auth-options">

                <label className="remember-option">
                  <input
                    type="checkbox"
                    name="remember"
                    checked={login.remember}
                    onChange={updateLogin}
                  />
                  Remember me
                </label>

                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    setError('Password recovery is not configured yet.');
                  }}
                >
                  Forgot Password?
                </button>

              </div>

              <button
                className="login-button"
                type="submit"
                disabled={loading}
              >
                {loading ? 'Signing in...' : 'Login →'}
              </button>

            </form>

            <p className="register-prompt">
              New healthcare professional?{' '}

              <button
                className="text-link"
                onClick={() => {
                  setError('');
                  setSuccess('');
                  setPage('register');
                }}
              >
                Create an account
              </button>
            </p>

            <div className="auth-security">
              ♧ Your clinical information is protected
            </div>

            <small className="version-text">
              NOACare v1.0
            </small>

          </div>

        </section>

      </main>
    );
  }

  // =====================================
  // REGISTRATION PAGE
  // =====================================

  if (page === 'register') {
    return (
      <main className="access-page">

        <section className="register-card">

          <div className="register-heading">

            <img
              src="/assets/noacare-logo.png"
              alt="NOACare"
            />

            <h2>Create Your NOACare Account</h2>

            <p>
              Register as a healthcare professional.
            </p>

          </div>

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <form
            className="register-form"
            onSubmit={handleRegister}
          >

            <label>Full Name</label>
            <input
              name="fullName"
              value={register.fullName}
              onChange={updateRegister}
              placeholder="Enter full name"
              required
            />

            <label>Professional Email</label>
            <input
              type="email"
              name="email"
              value={register.email}
              onChange={updateRegister}
              placeholder="Enter email"
              required
            />

            <label>Username</label>
            <input
              name="username"
              value={register.username}
              onChange={updateRegister}
              placeholder="Create username"
              minLength={4}
              maxLength={30}
              required
            />

            <label>Professional Role</label>
            <select
              name="professionRole"
              value={register.professionRole}
              onChange={updateRegister}
              required
            >
              <option value="">Select professional role</option>
              <option value="doctor">Doctor</option>
              <option value="pharmacist">Pharmacist</option>
              <option value="independent_pharmacist">
                Independent Pharmacist
              </option>
              <option value="clinical_pharmacist">
                Clinical Pharmacist
              </option>
              <option value="healthcare_trainee">
                Healthcare Trainee
              </option>
              <option value="other_healthcare_professional">
                Other Healthcare Professional
              </option>
            </select>

            <label>Hospital / Institution</label>
            <input
              name="hospital"
              value={register.hospital}
              onChange={updateRegister}
              placeholder="Hospital or institution"
            />

            <label>Registration Number</label>
            <input
              name="registrationNumber"
              value={register.registrationNumber}
              onChange={updateRegister}
              placeholder="Professional registration number"
            />

            <label>Country</label>
            <select
              name="country"
              value={register.country}
              onChange={updateRegister}
              required
            >
              <option value="India">India</option>
              <option value="Germany">Germany</option>
              <option value="United Kingdom">United Kingdom</option>
              <option value="United States">United States</option>
              <option value="Australia">Australia</option>
              <option value="Canada">Canada</option>
              <option value="Other">Other</option>
            </select>

            <label>Password</label>
            <input
              type="password"
              name="password"
              value={register.password}
              onChange={updateRegister}
              minLength={10}
              maxLength={128}
              placeholder="Minimum 10 characters"
              required
            />

            <label>Confirm Password</label>
            <input
              type="password"
              name="confirmPassword"
              value={register.confirmPassword}
              onChange={updateRegister}
              minLength={10}
              placeholder="Confirm password"
              required
            />

            <button
              className="login-button"
              type="submit"
              disabled={loading}
            >
              {loading ? 'Creating Account...' : 'Create Account →'}
            </button>

          </form>

          <p className="register-prompt">
            Already registered?{' '}

            <button
              className="text-link"
              onClick={() => {
                setError('');
                setSuccess('');
                setPage('login');
              }}
            >
              Back to Login
            </button>
          </p>

        </section>

      </main>
    );
  }

  // =====================================
  // FIVE-STEP NOACARE PATIENT ASSESSMENT
  // =====================================

  if (page === 'assessment') {


if (assessmentStep === 1) {
  return (
    <AssessmentFrame
      step={1}
      regulatoryRegion={selectedRegulatoryRegion}
      onRegulatoryRegionChange={handleRegulatoryRegionChange}
      registeredCountry={currentUser?.country}
    >
      <PatientDetails
        initialData={assessmentData.patient || {}}
        onDraftChange={(patient) => saveAssessmentSection('patient', patient)}
        onBack={goToDashboard}
        onNext={async (patient) => {
          if (!selectedRegulatoryRegion) {
            window.alert('Please select the prescribing reference region before continuing.');
            return;
          }
          saveAssessmentSection('patient', patient);

          try {
            if (!currentUser?.token) {
              throw new Error('Login session missing. Please log in again.');
            }

            // If this workflow already belongs to a database patient and draft
            // assessment, update those records. Only create a new patient when
            // no database identifiers exist (new-patient workflow).
            const isExistingPatient = Boolean(databasePatientId && databaseAssessmentId);
            const patientUrl = isExistingPatient
              ? `${API_URL}/patients/${databasePatientId}/assessment/${databaseAssessmentId}`
              : `${API_URL}/patients`;

            const response = await fetch(patientUrl, {
              method: isExistingPatient ? 'PATCH' : 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${currentUser.token}`
              },
              body: JSON.stringify({
                patientCode: patient.patientId,
                patientData: patient
              })
            });

            const data = await getResponseData(response);

            if (!response.ok) {
              throw new Error(data.message || 'Unable to save patient details.');
            }

            const savedPatientId = data.patient?.id || databasePatientId;
            const savedAssessmentId = data.assessment?.id || databaseAssessmentId;

            if (!savedPatientId || !savedAssessmentId) {
              throw new Error('The server did not return the patient and assessment identifiers. Please contact support before continuing.');
            }

            setDatabasePatientId(savedPatientId);
            setDatabaseAssessmentId(savedAssessmentId);

            // Keep the same database identifiers when editing an existing patient.
            writeDraft(
              { ...assessmentData, patient },
              2,
              selectedRegulatoryRegion,
              savedPatientId,
              savedAssessmentId
            );
            setAssessmentData(previous => ({ ...previous, patient }));
            changeAssessmentStep(2);
          } catch (error) {
            window.alert(
              error.message || 'Unable to save patient to the database.'
            );
          }
        }}
      />
    </AssessmentFrame>
  );
}


if (assessmentStep === 2) {
  return (
    <AssessmentFrame
      step={2}
      regulatoryRegion={selectedRegulatoryRegion}
      onRegulatoryRegionChange={handleRegulatoryRegionChange}
      registeredCountry={currentUser?.country}
    >
      <ClinicalInfo
        patientData={assessmentData.patient || {}}
        initialData={assessmentData.clinicalInfo || {}}
        onDraftChange={(clinicalInfo) =>
          saveAssessmentSection('clinicalInfo', clinicalInfo)
        }
        onBack={() => changeAssessmentStep(1)}
        onNext={async (clinicalInfo) => {
          if (!selectedRegulatoryRegion) {
            window.alert('Please select the prescribing reference region before continuing.');
            return;
          }

          try {
            if (!currentUser?.token) {
              throw new Error('Login session missing. Please log in again.');
            }

            if (!databaseAssessmentId) {
              throw new Error('Assessment ID is missing. Please restart the assessment.');
            }

            const response = await fetch(
              `${API_URL}/patients/assessment/${databaseAssessmentId}`,
              {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${currentUser.token}`
                },
                body: JSON.stringify({ clinicalInfo })
              }
            );

            const data = await getResponseData(response);

            if (!response.ok) {
              throw new Error(
                data.message || 'Unable to save clinical information.'
              );
            }

            saveAssessmentSection('clinicalInfo', clinicalInfo);
            changeAssessmentStep(3);

          } catch (error) {
            window.alert(
              error.message || 'Unable to save clinical information.'
            );
          }
        }}
      />
    </AssessmentFrame>
  );
}


if (assessmentStep === 3) {
  return (
    <AssessmentFrame
      step={3}
      regulatoryRegion={selectedRegulatoryRegion}
      onRegulatoryRegionChange={handleRegulatoryRegionChange}
      registeredCountry={currentUser?.country}
    >
      <LaboratoryVitals
        patient={assessmentData.patient || {}}
        clinicalInfo={assessmentData.clinicalInfo || {}}
        initialData={assessmentData.laboratoryVitals || {}}
        onDraftChange={(laboratoryVitals) =>
          saveAssessmentSection('laboratoryVitals', laboratoryVitals)
        }
        onBack={() => changeAssessmentStep(2)}
        onNext={async (laboratoryVitals) => {
          if (!selectedRegulatoryRegion) {
            window.alert('Please select the prescribing reference region before continuing.');
            return;
          }

          try {
            if (!currentUser?.token) {
              throw new Error('Login session missing. Please log in again.');
            }

            if (!databaseAssessmentId) {
              throw new Error('Assessment ID is missing. Please restart the assessment.');
            }

            const response = await fetch(
              `${API_URL}/patients/assessment/${databaseAssessmentId}/laboratory`,
              {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${currentUser.token}`
                },
                body: JSON.stringify({ laboratoryVitals })
              }
            );

            const data = await getResponseData(response);

            if (!response.ok) {
              throw new Error(
                data.message || 'Unable to save laboratory information.'
              );
            }

            saveAssessmentSection('laboratoryVitals', laboratoryVitals);
            changeAssessmentStep(4);

          } catch (error) {
            window.alert(
              error.message || 'Unable to save laboratory information.'
            );
          }
        }}
      />
    </AssessmentFrame>
  );
}

if (assessmentStep === 4) {
  return (
    <AssessmentFrame
      step={4}
      regulatoryRegion={selectedRegulatoryRegion}
      onRegulatoryRegionChange={handleRegulatoryRegionChange}
      registeredCountry={currentUser?.country}
    >
      <MedicationDetails
        patient={assessmentData.patient || {}}
        clinicalInfo={assessmentData.clinicalInfo || {}}
        laboratoryVitals={assessmentData.laboratoryVitals || {}}
        regulatoryRegion={selectedRegulatoryRegion}
        initialData={assessmentData.medicationDetails || {}}
        onBack={() => changeAssessmentStep(3)}
        onNext={async (medicationDetails) => {
          if (!selectedRegulatoryRegion) {
            window.alert('Please select the prescribing reference region before continuing.');
            return;
          }

          try {
            if (!currentUser?.token) {
              throw new Error('Login session missing. Please log in again.');
            }

            if (!databaseAssessmentId) {
              throw new Error('Assessment ID is missing. Please restart the assessment.');
            }

            const response = await fetch(
              `${API_URL}/patients/assessment/${databaseAssessmentId}/medications`,
              {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${currentUser.token}`
                },
                body: JSON.stringify({ medicationDetails })
              }
            );

            const data = await getResponseData(response);

            if (!response.ok) {
              throw new Error(
                data.message || 'Unable to save medication details.'
              );
            }

            saveAssessmentSection('medicationDetails', medicationDetails);
            changeAssessmentStep(5);

          } catch (error) {
            window.alert(
              error.message || 'Unable to save medication details.'
            );
          }
        }}
      />
    </AssessmentFrame>
  );
}

if (assessmentStep === 5) {
  return (
    <AssessmentFrame
      step={5}
      regulatoryRegion={selectedRegulatoryRegion}
      onRegulatoryRegionChange={handleRegulatoryRegionChange}
      registeredCountry={currentUser?.country}
    >
      <AssessmentReviewResult
        assessmentData={{ ...assessmentData, regulatoryRegion: selectedRegulatoryRegion }}
        onBack={() => changeAssessmentStep(4)}
        onDashboard={async () => {
          try {
            if (!currentUser?.token) {
              throw new Error('Login session missing. Please log in again.');
            }

            if (!databaseAssessmentId) {
              throw new Error('Assessment ID is missing.');
            }

            const response = await fetch(
              `${API_URL}/patients/assessment/${databaseAssessmentId}/complete`,
              {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${currentUser.token}`
                }
              }
            );

            const data = await getResponseData(response);

            if (!response.ok) {
              throw new Error(
                data.message || 'Unable to complete assessment.'
              );
            }

            window.alert('Assessment completed and saved successfully!');

            goToDashboard();

          } catch (error) {
            window.alert(
              error.message || 'Unable to complete assessment.'
            );
          }
        }}
      />
    </AssessmentFrame>
  );
}


    // Recover safely if an invalid step number is ever set.
    return (
      <main className="access-page">
        <section className="confirmation-card">
          <h1>Assessment step unavailable</h1>
          <p>Please restart the assessment.</p>
          <button type="button" className="continue-button" onClick={startAssessment}>
            Restart assessment
          </button>
        </section>
      </main>
    );
  }

  // =====================================
  // MAIN NOACARE DASHBOARD
  // =====================================

  if (page === 'dashboard' && currentUser) {
    return (
      <Dashboard
        user={currentUser}
        onLogout={handleLogout}
        onStartAssessment={startAssessment}
        onResumeAssessment={resumeDatabaseAssessment}
      />
    );
  }

  return (
    <main className="access-page" role="alert">
      <section className="confirmation-card">
        <h1>NOACare could not display this page</h1>
        <p>Please return to the login page and try again.</p>
        <button
          type="button"
          className="continue-button"
          onClick={() => {
            setError('');
            setSuccess('');
            setPage(currentUser ? 'dashboard' : 'login');
          }}
        >
          Return to NOACare
        </button>
      </section>
    </main>
  );
}

export default App;
