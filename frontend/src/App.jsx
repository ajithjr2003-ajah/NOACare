import { indiaOnly, deploymentRegionAllowed, DEPLOYMENT_SCOPE_MESSAGE } from './components/deploymentScope.mjs';
import { indiaIndicationAllowed, INDIA_SCOPE_MESSAGE } from './components/indiaIndicationScope.mjs';
import { syncRenalDraft, restoreMeasurement } from './components/renalMeasurement.mjs';
import { DEFAULT_CLINICAL_UNIT_PREFERENCES } from './components/universalClinicalUnits.mjs';

import { lazy, Suspense, useEffect, useState, useRef } from 'react';
import { API_BASE_URL } from './config/api';
import { apiFetch, bootstrapCsrf, clearCsrfToken, setCsrfToken } from './utils/apiClient';
import { recoverAssessmentDraft } from './utils/assessmentDraftRecovery';
import { assessmentDraftMemory, draftKeyForUser, purgeLegacyAssessmentDrafts } from './utils/volatileAssessmentDraft.mjs';
import './App.css';
import PasswordRecovery from './components/PasswordRecovery.jsx';
import './ui/pilot94-ui.css';
import './design-system.css';
import './NOACare_Assessment_Unified.css';

// Load large workflow screens only when the user opens them.
const Dashboard = lazy(() => import('./Dashboard.jsx'));
const PatientDetails = lazy(() => import('./components/PatientDetails.jsx'));
const ClinicalInfo = lazy(() => import('./components/ClinicalInfo.jsx'));
const LaboratoryVitals = lazy(() => import('./components/LaboratoryVitals.jsx'));
const MedicationDetails = lazy(() => import('./components/MedicationDetails.jsx'));
const AssessmentReviewResult = lazy(() => import('./components/AssessmentReviewResult.jsx'));
const AssessmentFrame = lazy(() => import('./components/AssessmentFrame.jsx'));

function ScreenLoading() {
  return (
    <main className="access-page" role="status" aria-live="polite">
      <section className="confirmation-card">
        <p>Loading NOACare workspace…</p>
      </section>
    </main>
  );
}

const PILOT_MODE = import.meta.env.VITE_NOACARE_PILOT_MODE === "true";

function App() {
  const saving = useRef(false);
  const [savingStep,setSavingStep] = useState(false);
  const submitOnce = action => async (...args) => {
    if (saving.current) return;
    saving.current = true;
    setSavingStep(true);
    try { return await action(...args); }
    finally { saving.current = false; setSavingStep(false); }
  };
  const hasStoredAccessConfirmation = () => {
    try {
      return sessionStorage.getItem('noacare_access_confirmed') === 'true';
    } catch {
      return false;
    }
  };

  const [currentUser, setCurrentUser] = useState(null);
  const [userPreferences, setUserPreferences] = useState(DEFAULT_CLINICAL_UNIT_PREFERENCES);
  const [themePreference, setThemePreference] = useState('light');
  const [initialResetToken] = useState(() => {
    try {
      const token = new URLSearchParams(window.location.search).get('resetToken') || '';
      return /^[0-9a-f]{64}$/i.test(token) ? token : '';
    } catch {
      return '';
    }
  });
  const [page, setPage] = useState(() => (
    initialResetToken ? 'recover' : (hasStoredAccessConfirmation() ? 'login' : 'access')
  ));
  const [sessionReady, setSessionReady] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = 'light';
  }, [themePreference]);

  useEffect(() => {
    let active = true;
    if (!currentUser?.id) {
      return () => { active = false; };
    }
    apiFetch(`${API_BASE_URL}/auth/preferences`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.success) return;
        if (data.clinical_preferences) setUserPreferences(data.clinical_preferences);
        setThemePreference('light');
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [professional, setProfessional] = useState(false);

  const [modal, setModal] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // NOACare five-step assessment draft state (declared before restoreSession effect).
  const [assessmentStep, setAssessmentStep] = useState(1);
  const [databasePatientId, setDatabasePatientId] = useState(null);
  const [databaseAssessmentId, setDatabaseAssessmentId] = useState(null);
  const [assessmentVersion, setAssessmentVersion] = useState(1);
  const [assessmentData, setAssessmentData] = useState({
    patient: null,
    clinicalInfo: null,
    laboratoryVitals: null,
    medicationDetails: null
  });
  const [selectedRegulatoryRegion, setSelectedRegulatoryRegion] = useState('');

  // Restore authentication from the HttpOnly session cookie. No JWT is read
  // from or written to localStorage/sessionStorage.
  useEffect(() => {
    let cancelled = false;
    const restoreSession = async () => {
      try {
        assessmentDraftMemory.clear();
        if (!purgeLegacyAssessmentDrafts(window)) {
          window.alert('NOACare could not remove all legacy browser drafts. Clear NOACare site data on this device before using it for assessments.');
        }
        try { sessionStorage.removeItem('noacare_current_user'); } catch { /* legacy token cleanup */ }
        await bootstrapCsrf(API_BASE_URL);
        const response = await apiFetch(`${API_BASE_URL}/auth/session`);
        const data = await response.json().catch(() => ({}));
        if (response.ok && data.user) {
          if (!cancelled) {
            assessmentDraftMemory.activate(data.user);
            setCurrentUser({
              ...data.user,
              professional_role: data.user.professional_role || data.user.profession_role || 'Healthcare Professional'
            });
            let restoreToPatient = false;
            try {
              if (sessionStorage.getItem('noacare_app_page') === 'patient') {
                restoreToPatient = true;
                const savedStep = Number(sessionStorage.getItem('noacare_assessment_step') || 1);
                if (Number.isInteger(savedStep) && savedStep >= 1 && savedStep <= 5) {
                  setAssessmentStep(savedStep);
                }
                const savedPatientId = sessionStorage.getItem('noacare_assessment_patient_id') || '';
                const savedAssessmentId = sessionStorage.getItem('noacare_assessment_record_id') || '';
                if (/^\d+$/.test(savedPatientId)) {
                  const pr = await apiFetch(`${API_BASE_URL}/patients/${savedPatientId}`);
                  if (pr.ok) {
                    const pd = await pr.json().catch(() => null);
                    const list = Array.isArray(pd?.assessments) ? pd.assessments : [];
                    const match = (/^\d+$/.test(savedAssessmentId)
                      ? list.find((a) => String(a.id) === String(savedAssessmentId))
                      : null) || list[0] || null;
                    if (!cancelled && pd?.patient) {
                      setDatabasePatientId(pd.patient.id);
                      if (match) {
                        setDatabaseAssessmentId(match.id);
                        if (match.version) setAssessmentVersion(Number(match.version) || 1);
                        const savedRegion = match.patient_data?.regulatoryRegion || match.regulatory_region || '';
                        if (savedRegion) setSelectedRegulatoryRegion(savedRegion);
                        setAssessmentData({
                          patient: match.patient_data?.patient || null,
                          clinicalInfo: match.clinical_data || match.patient_data?.clinicalInfo || null,
                          laboratoryVitals: match.laboratory_data || match.patient_data?.laboratoryVitals || null,
                          medicationDetails: match.medication_data || match.patient_data?.medicationDetails || null,
                        });
                      }
                    }
                  }
                }
              }
            } catch { /* fallback safely to dashboard if restore fails */ }
            if (!cancelled) {
              setPage(restoreToPatient ? 'patient' : 'dashboard');
            }
          }
        } else if (response.status === 401) {
          if (!cancelled) {
            setCurrentUser(null);
            setPage(() => {
              if (initialResetToken) return 'recover';
              try { return sessionStorage.getItem('noacare_access_confirmed') === 'true' ? 'login' : 'access'; }
              catch { return 'access'; }
            });
          }
        } else {
          throw new Error(data.message || 'Unable to restore your NOACare session.');
        }
      } catch (restoreError) {
        if (!cancelled) {
          clearCsrfToken();
          setCurrentUser(null);
          setError(restoreError.message || 'Unable to connect to NOACare.');
          setPage(() => {
            try { return sessionStorage.getItem('noacare_access_confirmed') === 'true' ? 'login' : 'access'; }
            catch { return 'access'; }
          });
        }
      } finally {
        if (!cancelled) setSessionReady(true);
      }
    };
    void restoreSession();
    return () => { cancelled = true; };
  }, [initialResetToken]);


  // Persist non-PHI navigation pointer only (never patient data) so refreshing
  // any of the 5 assessment steps reloads that exact step and fetches saved DB state.
  useEffect(() => {
    if (!sessionReady || !currentUser?.id) return;
    try {
      if (page === 'patient') {
        sessionStorage.setItem('noacare_app_page', 'patient');
        sessionStorage.setItem('noacare_assessment_step', String(assessmentStep || 1));
        if (databasePatientId) {
          sessionStorage.setItem('noacare_assessment_patient_id', String(databasePatientId));
        }
        if (databaseAssessmentId) {
          sessionStorage.setItem('noacare_assessment_record_id', String(databaseAssessmentId));
        }
      } else if (page === 'dashboard') {
        sessionStorage.removeItem('noacare_app_page');
        sessionStorage.removeItem('noacare_assessment_step');
        sessionStorage.removeItem('noacare_assessment_patient_id');
        sessionStorage.removeItem('noacare_assessment_record_id');
      }
    } catch { /* ignore storage errors */ }
  }, [sessionReady, currentUser?.id, page, assessmentStep, databasePatientId, databaseAssessmentId]);

  // The patient's applicable prescribing jurisdiction is selected per assessment.
  // The account country is only used to suggest an initial selection.

  const getSuggestedRegulatoryRegion = (country) => {
    if (indiaOnly) return 'India';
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
    if (!deploymentRegionAllowed(region)) return;
    setSelectedRegulatoryRegion(region);

    const key = getDraftStorageKey();
    if (!key) return;

    try {
      const existing = JSON.parse(assessmentDraftMemory.getItem(key) || '{}');
      assessmentDraftMemory.setItem(key, JSON.stringify({
        ...existing,
        regulatoryRegion: region,
        databasePatientId: databasePatientId,
        databaseAssessmentId: databaseAssessmentId,
        updatedAt: new Date().toISOString()
      }));
    } catch {
      console.error('NOACare regulatory region could not be saved');
    }
  };

  const getDraftStorageKey = () => draftKeyForUser(currentUser);

  const writeDraft = (
    data,
    step = assessmentStep,
    region = selectedRegulatoryRegion,
    patientId = databasePatientId,
    assessmentId = databaseAssessmentId,
    version = assessmentVersion
  ) => {
    const key = getDraftStorageKey();
    if (!key) return;

    try {
      assessmentDraftMemory.setItem(key, JSON.stringify({
        assessmentData: data,
        assessmentStep: step,
        regulatoryRegion: region,
        databasePatientId: patientId,
        databaseAssessmentId: assessmentId,
        assessmentVersion: version,
        updatedAt: new Date().toISOString()
      }));
    } catch {
      console.error('NOACare draft could not be saved');
    }
  };

  const saveAssessmentSection = (section, value, version = assessmentVersion) => {
    const updated = section === 'patient' ? syncRenalDraft(assessmentData, value, false)
      : { ...assessmentData, [section]: value };
    setAssessmentData(updated);
    writeDraft(updated, assessmentStep, selectedRegulatoryRegion, databasePatientId, databaseAssessmentId, version);
  };

  // Keep the Step 1 patient SCr in sync with the latest Step 3 laboratory value.
  // The laboratory section remains the canonical source for the current CrCl.
  const saveRenalSynchronizedSections = (laboratoryVitals) => {
    const updated = syncRenalDraft(assessmentData, laboratoryVitals, true);
    setAssessmentData(updated);
    writeDraft(updated, assessmentStep, selectedRegulatoryRegion, databasePatientId, databaseAssessmentId, assessmentVersion);
  };

  const changeAssessmentStep = (nextStep) => {
    setAssessmentStep(nextStep);
    const key = getDraftStorageKey();
    if (!key) return;

    try {
      const existing = JSON.parse(assessmentDraftMemory.getItem(key) || '{}');
      assessmentDraftMemory.setItem(key, JSON.stringify({
        ...existing,
        assessmentData: existing.assessmentData || assessmentData,
        assessmentStep: nextStep,
        databasePatientId: databasePatientId || existing.databasePatientId || null,
        databaseAssessmentId: databaseAssessmentId || existing.databaseAssessmentId || null,
        regulatoryRegion: selectedRegulatoryRegion || existing.regulatoryRegion || '',
        updatedAt: new Date().toISOString()
      }));
    } catch {
      console.error('NOACare draft step could not be saved');
    }
  };

  const startAssessment = async () => {
    const key = getDraftStorageKey();
    let savedDraft = null;

    if (key) {
      try {
        const raw = assessmentDraftMemory.getItem(key);
        savedDraft = raw ? JSON.parse(raw) : null;
      } catch {
        console.error('NOACare draft could not be restored');
      }
    }

    const savedData = savedDraft?.assessmentData || {};
    const savedPatient = savedData.patient || {};
    const suggestedRegion = getSuggestedRegulatoryRegion(currentUser?.country);
    const regionForThisAssessment = savedDraft?.regulatoryRegion || savedData.regulatoryRegion || suggestedRegion;

    const patientHasEnteredData = [
      'patientId', 'age', 'height', 'weight', 'creatinine', 'sbp', 'dbp', 'heartRate'
    ].some(field => {
      const value = savedPatient[field];
      return value !== null && value !== undefined && String(value).trim() !== '';
    });
    const otherSectionsHaveData = [
      savedData.clinicalInfo, savedData.laboratoryVitals, savedData.medicationDetails
    ].some(section => section && Object.values(section).some(value => {
      if (value === null || value === undefined || value === '') return false;
      if (Array.isArray(value)) return value.length > 0;
      if (typeof value === 'object') return Object.keys(value).length > 0;
      return value !== false;
    }));
    const hasSavedInformation = patientHasEnteredData || otherSectionsHaveData;

    if (hasSavedInformation && window.confirm(
      'An unfinished patient assessment was found. Click OK to resume it, or Cancel to start a new patient assessment.'
    )) {
      const savedPatientId = savedDraft?.databasePatientId || null;
      const savedAssessmentId = savedDraft?.databaseAssessmentId || null;

      // Browser data is not trusted to establish assessment ownership or draft status.
      // Verify both identifiers against the authenticated server before restoring.
      if (savedPatientId && savedAssessmentId) {
        try {
          if (!currentUser?.id) throw new Error('Login session missing. Please log in again.');
          const response = await apiFetch(
            `${API_BASE_URL}/patients/assessment/${savedAssessmentId}`,
            { headers: {} }
          );
          const result = await getResponseData(response);
          if (!response.ok) throw new Error(result.message || 'Saved assessment could not be verified.');
          const serverAssessment = result.assessment;
          if (String(serverAssessment.patient_id) !== String(savedPatientId)) {
            throw new Error('Saved patient and assessment identifiers do not match. The draft was not restored.');
          }
          if (serverAssessment.status !== 'draft') {
            throw new Error('This assessment is no longer a draft. Open it from the Patient List to review its saved record.');
          }

          const serverData = serverAssessment.patient_data || {};
          const { clinicalInfo = null, laboratoryVitals = null, medicationDetails = null,
            regulatoryRegion: serverRegion = '', ...serverPatient } = serverData;
          const restoredFromServer = {
            patient: serverPatient, clinicalInfo, laboratoryVitals, medicationDetails
          };
          // Keep the most recent same-assessment browser edits, but only after the
          // server has confirmed ownership and that the linked assessment is still draft.
          // The database is authoritative for an identified assessment.
          // Unsaved memory data is never merged over server-saved clinical data in this path.
          const restoredData = restoredFromServer;
          const serverStep = Number(serverAssessment.current_step || 1);
          const localStep = Number(savedDraft.assessmentStep || serverStep);
          const safeStep = Math.max(1, Math.min(5, Number.isInteger(serverStep) ? serverStep : 1, Number.isInteger(localStep) ? localStep : 1));
          const region = indiaOnly ? serverRegion : serverRegion || savedDraft?.regulatoryRegion || regionForThisAssessment;
          if (!deploymentRegionAllowed(region)) throw new Error(DEPLOYMENT_SCOPE_MESSAGE);

          setAssessmentData(restoredData);
          setDatabasePatientId(savedPatientId);
          const restoredVersion = Number(serverAssessment.version);
          if (!Number.isSafeInteger(restoredVersion) || restoredVersion < 1) {
            throw new Error('The server did not return a valid assessment version. Please refresh the patient record.');
          }
          setDatabaseAssessmentId(savedAssessmentId);
          setAssessmentVersion(restoredVersion);
          setAssessmentStep(safeStep);
          setSelectedRegulatoryRegion(region);
          writeDraft(restoredData, safeStep, region, savedPatientId, savedAssessmentId, restoredVersion);
          setPage('assessment');
          return;
        } catch (restoreError) {
          window.alert(`${restoreError.message} Start or resume the assessment from the Patient List.`);
          return;
        }
      }

      // An unidentified legacy local draft must not inherit a new jurisdiction.
      if (indiaOnly && !deploymentRegionAllowed(savedDraft?.regulatoryRegion || savedData.regulatoryRegion)) {
        window.alert(DEPLOYMENT_SCOPE_MESSAGE);
        return;
      }
      // A local-only draft is allowed only when it has no database identity yet.
      setAssessmentData(savedData);
      setDatabasePatientId(null);
      setDatabaseAssessmentId(null);
      setAssessmentVersion(1);

      setAssessmentStep(1);
      setSelectedRegulatoryRegion(regionForThisAssessment);
    } else {
      const emptyAssessment = { patient: null, clinicalInfo: null, laboratoryVitals: null, medicationDetails: null };
      setAssessmentData(emptyAssessment);
      setAssessmentStep(1);
      setDatabasePatientId(null);
      setDatabaseAssessmentId(null);
      setAssessmentVersion(1);
      const newRegion = indiaOnly ? suggestedRegion : regionForThisAssessment;
      setSelectedRegulatoryRegion(newRegion);
      writeDraft(emptyAssessment, 1, newRegion, null, null);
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
      regulatoryRegion: storedRegulatoryRegion = '',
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
    const safeStep = Number.isInteger(restoredStep) && restoredStep >= 1 && restoredStep <= 5 ? restoredStep : 1;

    if (!restoredPatientId || !restoredAssessmentId) {
      window.alert('This patient does not have a recoverable draft assessment. Please check the patient record.');
      return;
    }

    const key = getDraftStorageKey();
    let savedDraft = {};
    if (key) {
      try {
        savedDraft = JSON.parse(assessmentDraftMemory.getItem(key) || '{}');
      } catch {
        console.error('NOACare draft metadata could not be read');
      }
    }
    const restoredVersion = Number(patientRecord?.latest_assessment_version);
    if (!Number.isSafeInteger(restoredVersion) || restoredVersion < 1) {
      window.alert('The server did not provide a valid assessment version. Refresh the Patient List and try again.');
      return;
    }

    const recovery = recoverAssessmentDraft({
      serverAssessmentData: restoredData,
      savedDraft,
      assessmentId: restoredAssessmentId,
      serverVersion: restoredVersion,
      serverStep: safeStep
    });

    // Prefer the server jurisdiction; use local region only with a matching
    // assessment ID and exact server version.
    const region =
      storedRegulatoryRegion ||
      recovery.assessmentData?.medicationDetails?.regulatoryRegion ||
      (recovery.recoveredLocalDraft ? savedDraft?.regulatoryRegion : '') ||
      '';

    if (indiaOnly && !deploymentRegionAllowed(storedRegulatoryRegion)) {
      window.alert(DEPLOYMENT_SCOPE_MESSAGE);
      return;
    }
    setAssessmentData(recovery.assessmentData);
    setDatabasePatientId(restoredPatientId);
    setDatabaseAssessmentId(restoredAssessmentId);
    setAssessmentVersion(restoredVersion);
    setAssessmentStep(Math.min(safeStep, recovery.assessmentStep));
    setSelectedRegulatoryRegion(region);

    writeDraft(
      recovery.assessmentData,
      Math.min(safeStep, recovery.assessmentStep),
      region,
      restoredPatientId,
      restoredAssessmentId,
      restoredVersion
    );
    setPage('assessment');
  };


  // Create a separate assessment linked to an existing patient.
  // Completed historical assessments remain unchanged.
  const createNewAssessmentForPatient = async (patient) => {
    if (!currentUser?.id || !patient?.id) {
      window.alert('Patient or login information is missing. Please log in again.');
      return;
    }

    try {
      const response = await apiFetch(`${API_BASE_URL}/patients/${patient.id}/assessments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',}
      });
      const data = await getResponseData(response);
      if (!response.ok) throw new Error(data.message || 'Unable to create a new assessment.');

      const stored = data.assessment?.patient_data || {};
      const {
        clinicalInfo = null,
        laboratoryVitals = null,
        medicationDetails = null,
        ...patientDetails
      } = stored;

      const restoredData = {
        patient: patientDetails,
        clinicalInfo,
        laboratoryVitals,
        medicationDetails
      };

      const newPatientId = data.assessment.patient_id || patient.id;
      const newAssessmentId = data.assessment.id;
      const region = indiaOnly ? stored.regulatoryRegion : getSuggestedRegulatoryRegion(currentUser?.country);
      if (!deploymentRegionAllowed(region)) throw new Error(DEPLOYMENT_SCOPE_MESSAGE);

      setAssessmentData(restoredData);
      setDatabasePatientId(newPatientId);
      const newVersion = Number(data.assessment?.version);
      if (!Number.isSafeInteger(newVersion) || newVersion < 1) {
        throw new Error('The server did not return a valid assessment version.');
      }
      setDatabaseAssessmentId(newAssessmentId);
      setAssessmentVersion(newVersion);
      setAssessmentStep(1);
      setSelectedRegulatoryRegion(region);
      writeDraft(restoredData, 1, region, newPatientId, newAssessmentId, newVersion);
      setPage('assessment');
    } catch (error) {
      window.alert(error.message || 'Unable to create a new assessment.');
    }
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
    pilotCode: '',
    pilotWard: '',
    country: 'India'
  });

  const [pilotInfo, setPilotInfo] = useState(null);
  useEffect(() => {
    if (!PILOT_MODE || page !== 'register') return;
    let cancelled = false;
    apiFetch(`${API_BASE_URL}/auth/pilot-info`).then(async response => {
      if (!response.ok) throw new Error('Registration service unavailable');
      const data = await response.json();
      if (!cancelled) setPilotInfo(data);
    }).catch(() => { if (!cancelled) setPilotInfo({ enabled: false }); });
    return () => { cancelled = true; };
  }, [page]);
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
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          username: login.username.trim(),
          password: login.password,
          remember: login.remember === true
        })
      });

      const data = await getResponseData(response);

      if (!response.ok) {
        throw new Error(data.message || 'Login failed.');
      }

      if (!data.user) {
        throw new Error('User information was not received.');
      }

      if (typeof data.csrfToken !== 'string' || !data.csrfToken) {
        throw new Error('Security token was not received after login.');
      }
      setCsrfToken(data.csrfToken);

// The session credential remains in the HttpOnly cookie; keep only profile data.
const user = {
  ...data.user,
  professional_role:
    data.user.professional_role ||
    data.user.profession_role ||
    'Healthcare Professional'
};

assessmentDraftMemory.activate(user);
setCurrentUser(user);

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

    if (PILOT_MODE && (!pilotInfo?.enabled || !pilotInfo?.registrationOpen || !pilotInfo.wards?.includes(register.pilotWard) || !/^[a-f0-9]{48}$/.test(register.pilotCode))) {
      setError("A valid organization access code and department are required.");
      return;
    }
    if (!PILOT_MODE && !register.registrationNumber.trim()) {
      setError('Please enter your professional or institutional registration number.');
      return;
    }

    if (register.registrationNumber.trim().length > 100) {
      setError('Registration number must not exceed 100 characters.');
      return;
    }

    if (register.password.length < 10) {
      setError('Password must contain at least 10 characters.');
      return;
    }

    // The three professional confirmations are collected on the
    // Professional Access Confirmation page (or inline if this tab skipped it).
    const accessConfirmed = hasStoredAccessConfirmation();

    if (!accessConfirmed && !(terms && privacy && professional)) {
      setError(
        'Please complete the Professional Access Confirmation before creating an account.'
      );
      return;
    }

    if (!accessConfirmed) {
      try {
        sessionStorage.setItem('noacare_access_confirmed', 'true');
      } catch (storageError) {
        console.error('Unable to save access confirmation:', storageError);
      }
    }

    setLoading(true);

    try {
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/auth/register`, {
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
          // Access confirmation is a required gate before the login/register
          // pages. Use the confirmed state rather than transient React state,
          // which resets when the browser reloads.
          termsAccepted: true,
          privacyAccepted: true,
          professionalDeclaration: true,
          ...(PILOT_MODE ? {pilotCode: register.pilotCode, pilotWard: register.pilotWard} : {})
        })
      });

      const data = await getResponseData(response);

      if (!response.ok) {
        throw new Error(data.message || 'Registration failed.');
      }

      setSuccess(
        data.message || (PILOT_MODE ? 'Account created. Sign in with your restricted workspace access.' : 'Registration successful. Your account is active and you can now log in.')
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
        pilotCode: '',
        pilotWard: '',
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

  const clearClientSessionAfterLogout = async () => {
    assessmentDraftMemory.clear();
    if (!purgeLegacyAssessmentDrafts(window)) {
      window.alert('Logout succeeded, but legacy browser draft cleanup could not be confirmed. Clear NOACare site data on this device.');
    }
    clearCsrfToken();
    setAssessmentData({ patient: null, clinicalInfo: null, laboratoryVitals: null, medicationDetails: null });
    setAssessmentStep(1);
    setDatabasePatientId(null);
    setDatabaseAssessmentId(null);
    setAssessmentVersion(1);
    setSelectedRegulatoryRegion('');
    setCurrentUser(null);
    setUserPreferences(DEFAULT_CLINICAL_UNIT_PREFERENCES);
    setThemePreference('light');
    try {
      sessionStorage.removeItem('noacare_current_user');
      sessionStorage.removeItem('noacare_active_page');
      sessionStorage.removeItem('noacare_settings_tab');
      sessionStorage.removeItem('noacare_app_page');
      sessionStorage.removeItem('noacare_assessment_step');
      sessionStorage.removeItem('noacare_assessment_patient_id');
      sessionStorage.removeItem('noacare_assessment_record_id');
    } catch { /* legacy token cleanup */ }
    setLogin({ username: '', password: '', remember: false });
    setError('');
    setSuccess('');
    await bootstrapCsrf(API_BASE_URL).catch(() => clearCsrfToken());
    setPage(hasStoredAccessConfirmation() ? 'login' : 'access');
  };

  const handleLogout = async () => {
    try {
      const response = await apiFetch(`${API_BASE_URL}/auth/logout`, { method: 'POST' });
      const data = await getResponseData(response);
      if (!response.ok) throw new Error(data.message || 'Server logout could not be confirmed.');
    } catch (logoutError) {
      setError(logoutError.message || 'Unable to safely end the server session. Please retry.');
      return;
    }

    assessmentDraftMemory.clear();
    if (!purgeLegacyAssessmentDrafts(window)) {
      window.alert('Logout succeeded, but legacy browser draft cleanup could not be confirmed. Clear NOACare site data on this device.');
    }
    clearCsrfToken();
    setAssessmentData({ patient: null, clinicalInfo: null, laboratoryVitals: null, medicationDetails: null });
    setAssessmentStep(1);
    setDatabasePatientId(null);
    setDatabaseAssessmentId(null);
    setAssessmentVersion(1);
    setSelectedRegulatoryRegion('');
    setCurrentUser(null);
    setUserPreferences(DEFAULT_CLINICAL_UNIT_PREFERENCES);
    setThemePreference('light');
    try {
      sessionStorage.removeItem('noacare_current_user');
      sessionStorage.removeItem('noacare_active_page');
      sessionStorage.removeItem('noacare_settings_tab');
      sessionStorage.removeItem('noacare_app_page');
      sessionStorage.removeItem('noacare_assessment_step');
      sessionStorage.removeItem('noacare_assessment_patient_id');
      sessionStorage.removeItem('noacare_assessment_record_id');
    } catch { /* legacy token cleanup */ }
    setLogin({ username: '', password: '', remember: false });
    setError('');
    setSuccess('');
    await bootstrapCsrf(API_BASE_URL).catch(() => clearCsrfToken());
    setPage(hasStoredAccessConfirmation() ? 'login' : 'access');
  };

  const handleLogoutAll = async () => {
    try {
      await bootstrapCsrf(API_BASE_URL);
      const response = await apiFetch(`${API_BASE_URL}/auth/logout-all`, { method: 'POST' });
      const data = await getResponseData(response);
      if (!response.ok) throw new Error(data.message || 'Unable to revoke all sessions.');
    } catch (logoutError) {
      setError(logoutError.message || 'Unable to revoke all active sessions.');
      return;
    }
    await clearClientSessionAfterLogout();
  };

  // =====================================
  // PROFESSIONAL ACCESS CONFIRMATION
  // =====================================

  if (!sessionReady) return <ScreenLoading />;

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
                  {PILOT_MODE ? "I am authorized to access this workspace. I will use synthetic cases only and will not use results for clinical care." : "I confirm that I am an eligible healthcare professional or authorized trainee."}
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
                  ? 'NOACare is a clinical decision support application. This deployment is not authorized for clinical use. Recommendations must be reviewed by authorized healthcare professionals. The application does not replace clinical judgment or prescribing responsibility.'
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

  if (page === 'recover') {
    return <PasswordRecovery pilotMode={PILOT_MODE} initialToken={initialResetToken} onBack={() => {setError('');setSuccess('');setPage('login');}} onReset={() => {clearCsrfToken();setError('');setSuccess('Password reset. Sign in with your new password.');setPage('login');}}/>;
  }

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
              Evidence-informed dosing, interactions, switching and risk assessment.
            </p>

            <div className="nc-pro-capabilities"><span>NOAC assessment</span><span>Drug interactions</span><span>Stroke &amp; bleeding risk</span><span>Anticoagulant switching</span></div>
            <div className="auth-status">
              <span></span>
              Professional anticoagulation workspace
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

              <label htmlFor="nc95-login-username">Username / Professional Email</label>

              <input
                id="nc95-login-username" name="username"
                value={login.username}
                onChange={updateLogin}
                placeholder="Enter username or email"
                autoComplete="username"
                required
              />

              <label htmlFor="nc95-login-password">Password</label>

              <div className="password-field">

                <input
                  type={showPassword ? 'text' : 'password'}
                  id="nc95-login-password" name="password"
                  value={login.password}
                  onChange={updateLogin}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />

                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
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
                  Remember me (trusted device, up to 8 hours)
                </label>

                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    setError(''); setSuccess(''); setLogin(prev => ({...prev, password:''})); setPage('recover');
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

            {PILOT_MODE && <p className="nc-pro-auth-notice" role="note">Restricted access · Synthetic cases only. Not authorized for clinical use.</p>}
            <div className="auth-security">
              Authenticated access · session protection
            </div>

            <small className="version-text">
              NOACare | Clinical Decision Support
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

        <section className={`register-card${PILOT_MODE ? ' nc94-pilot-registration' : ''}`}>

          <div className="register-heading">

            <img
              src="/assets/noacare-logo.png"
              alt="NOACare"
            />

            <h2>Create Your NOACare Account</h2>

            <p>
              {PILOT_MODE ? "Create an organization-linked account. Registration grants restricted access, not verified clinical privileges." : "Register as a healthcare professional."}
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

            <label htmlFor="nc94-reg-fullName">Full Name</label>
            <input
              id="nc94-reg-fullName" name="fullName"
              value={register.fullName}
              onChange={updateRegister}
              placeholder="Enter full name"
              required
            />

            <label htmlFor="nc94-reg-email">Professional Email</label>
            <input
              type="email"
              id="nc94-reg-email" name="email"
              value={register.email}
              onChange={updateRegister}
              placeholder="Enter email"
              required
            />

            <label htmlFor="nc94-reg-username">Username</label>
            <input
              id="nc94-reg-username" name="username"
              value={register.username}
              onChange={updateRegister}
              placeholder="Create username"
              minLength={4}
              maxLength={30}
              required
            />

            {PILOT_MODE ? <>
              <div className="nc94-pilot-info" role="status"><strong>{pilotInfo?.enabled ? pilotInfo.hospital : 'Organization enrollment'}</strong><span>{pilotInfo === null ? 'Loading enrollment information…' : pilotInfo.enabled ? (pilotInfo.registrationOpen ? 'Registration open · restricted access' : 'Registration closed') : 'Enrollment information unavailable.'}</span></div>
              <label htmlFor="pilotWard">Department / ward</label>
              <select id="pilotWard" name="pilotWard" value={register.pilotWard} onChange={updateRegister} required>
                <option value="">Select department</option>
                {(pilotInfo?.wards || []).map(ward => <option key={ward} value={ward}>{ward}</option>)}
              </select>
              <label htmlFor="pilotCode">Organization access code</label>
              <input id="pilotCode" name="pilotCode" type="password" autoComplete="off" value={register.pilotCode} onChange={updateRegister} required minLength={48} maxLength={48}/>
              <p className="nc94-pilot-safety">Access is restricted to authorized users. Use synthetic cases only; clinical use is not authorized.</p>
              {pilotInfo?.enabled && !pilotInfo.registrationOpen && <p role="alert">Registration is closed. Contact the Super Admin.</p>}
            </> : <>
            <label htmlFor="nc94-reg-professionRole">Professional Role</label>
            <select
              id="nc94-reg-professionRole" name="professionRole"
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

            <label htmlFor="nc94-reg-hospital">Hospital / Institution</label>
            <input
              id="nc94-reg-hospital" name="hospital"
              value={register.hospital}
              onChange={updateRegister}
              placeholder="Hospital or institution"
            />

            <label htmlFor="nc94-reg-registrationNumber">Registration Number</label>
            <input
              id="nc94-reg-registrationNumber" name="registrationNumber"
              value={register.registrationNumber}
              onChange={updateRegister}
              placeholder="Professional or trainee registration number"
              maxLength={100}
              required
            />

            <label htmlFor="nc94-reg-country">Country</label>
            <select
              id="nc94-reg-country" name="country"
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

            </>}
            <label htmlFor="nc94-reg-password">Password</label>
            <input
              type="password"
              id="nc94-reg-password" name="password"
              value={register.password}
              onChange={updateRegister}
              minLength={10}
              maxLength={128}
              placeholder="Minimum 10 characters"
              required
            />

            <label htmlFor="nc94-reg-confirmPassword">Confirm Password</label>
            <input
              type="password"
              id="nc94-reg-confirmPassword" name="confirmPassword"
              value={register.confirmPassword}
              onChange={updateRegister}
              minLength={10}
              placeholder="Confirm password"
              required
            />

            {!hasStoredAccessConfirmation() && (
              <div className="confirmation-options">
                <label className="confirmation-option">
                  <input
                    type="checkbox"
                    checked={terms}
                    onChange={e => setTerms(e.target.checked)}
                    required
                  />
                  <span>I accept the Terms and Conditions.</span>
                </label>
                <label className="confirmation-option">
                  <input
                    type="checkbox"
                    checked={privacy}
                    onChange={e => setPrivacy(e.target.checked)}
                    required
                  />
                  <span>I accept the Privacy Policy.</span>
                </label>
                <label className="confirmation-option">
                  <input
                    type="checkbox"
                    checked={professional}
                    onChange={e => setProfessional(e.target.checked)}
                    required
                  />
                  <span>
                    {PILOT_MODE
                      ? "I am authorized to access this workspace. I will use synthetic cases only and will not use results for clinical care."
                      : "I confirm that I am an eligible healthcare professional or authorized trainee."}
                  </span>
                </label>
              </div>
            )}

            <button
              className="login-button"
              type="submit"
              disabled={loading || (PILOT_MODE && (!pilotInfo?.enabled || !pilotInfo?.registrationOpen))}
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
    if (!deploymentRegionAllowed(selectedRegulatoryRegion)) {
      return <main className="access-page"><section className="confirmation-card" role="alert"><p>{DEPLOYMENT_SCOPE_MESSAGE}</p><button type="button" onClick={goToDashboard}>Return to Patient List</button></section></main>;
    }


if (assessmentStep === 1) {
  return (
    <Suspense fallback={<ScreenLoading />}>
    <AssessmentFrame saving={savingStep}
      step={1}
      regulatoryRegion={selectedRegulatoryRegion}
      onRegulatoryRegionChange={handleRegulatoryRegionChange}
      registeredCountry={currentUser?.country}
    >
      <PatientDetails
        userPreferences={userPreferences}
        initialData={{
          ...(assessmentData.patient || {}),
          ...(assessmentData.laboratoryVitals?.serumCreatinine != null
            ? restoreMeasurement(assessmentData.laboratoryVitals, 'serumCreatinine', 'creatinine')
            : {})
        }}
        onDraftChange={(patient) => saveAssessmentSection('patient', patient)}
        onBack={goToDashboard}
        onNext={submitOnce(async (patient) => {
          if (!selectedRegulatoryRegion) {
            window.alert('Please select the prescribing reference region before continuing.');
            return;
          }
          saveAssessmentSection('patient', patient);

          try {
            if (!currentUser?.id) {
              throw new Error('Login session missing. Please log in again.');
            }

            // If this workflow already belongs to a database patient and draft
            // assessment, update those records. Only create a new patient when
            // no database identifiers exist (new-patient workflow).
            const isExistingPatient = Boolean(databasePatientId && databaseAssessmentId);
            const patientUrl = isExistingPatient
              ? `${API_BASE_URL}/patients/${databasePatientId}/assessment/${databaseAssessmentId}`
              : `${API_BASE_URL}/patients`;

            const response = await apiFetch(patientUrl, {
              method: isExistingPatient ? 'PATCH' : 'POST',
              headers: {
                'Content-Type': 'application/json',},
              body: JSON.stringify({
                patientCode: patient.patientId,
                patientData: patient,
                regulatoryRegion: selectedRegulatoryRegion,
                expectedVersion: assessmentVersion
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

            const savedVersion = Number(data.assessment?.version);
            if (!Number.isSafeInteger(savedVersion) || savedVersion < 1) {
              throw new Error('The server did not return a valid assessment version. Please refresh the patient record.');
            }

            setDatabasePatientId(savedPatientId);
            setDatabaseAssessmentId(savedAssessmentId);
            setAssessmentVersion(savedVersion);

            // Keep the same database identifiers and version when editing an existing patient.
            writeDraft(
              syncRenalDraft(assessmentData, patient, false),
              2,
              selectedRegulatoryRegion,
              savedPatientId,
              savedAssessmentId,
              savedVersion
            );
            setAssessmentData(previous => ({ ...previous, patient }));
            changeAssessmentStep(2);
          } catch (error) {
            window.alert(
              error.message || 'Unable to save patient to the database.'
            );
          }
        })}
      />
    </AssessmentFrame>
    </Suspense>
  );
}


if (assessmentStep === 2) {
  return (
    <Suspense fallback={<ScreenLoading />}>
    <AssessmentFrame saving={savingStep}
      step={2}
      regulatoryRegion={selectedRegulatoryRegion}
      onRegulatoryRegionChange={handleRegulatoryRegionChange}
      registeredCountry={currentUser?.country}
    >
      <ClinicalInfo
        regulatoryRegion={selectedRegulatoryRegion}
        patientData={assessmentData.patient || {}}
        initialData={assessmentData.clinicalInfo || {}}
        onDraftChange={(clinicalInfo) =>
          saveAssessmentSection('clinicalInfo', clinicalInfo)
        }
        onBack={() => changeAssessmentStep(1)}
        onNext={submitOnce(async (clinicalInfo) => {
          if (!selectedRegulatoryRegion) {
            window.alert('Please select the prescribing reference region before continuing.');
            return;
          }

          try {
            if (!currentUser?.id) {
              throw new Error('Login session missing. Please log in again.');
            }

            if (!databaseAssessmentId) {
              throw new Error('Assessment ID is missing. Please restart the assessment.');
            }

            const response = await apiFetch(
              `${API_BASE_URL}/patients/assessment/${databaseAssessmentId}`,
              {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',},
                body: JSON.stringify({ clinicalInfo, regulatoryRegion: selectedRegulatoryRegion, expectedVersion: assessmentVersion })
              }
            );

            const data = await getResponseData(response);

            if (!response.ok) {
              throw new Error(
                data.message || 'Unable to save clinical information.'
              );
            }

            const nextVersion = Number(data.assessment?.version);
            if (!Number.isSafeInteger(nextVersion) || nextVersion <= assessmentVersion) {
              throw new Error('The server returned an invalid assessment version. Reload the draft before continuing.');
            }
            setAssessmentVersion(nextVersion);
            saveAssessmentSection('clinicalInfo', clinicalInfo, nextVersion);
            changeAssessmentStep(3);

          } catch (error) {
            window.alert(
              error.message || 'Unable to save clinical information.'
            );
          }
        })}
      />
    </AssessmentFrame>
    </Suspense>
  );
}


// Do not render or complete an out-of-scope restored Indian assessment.
if ([3, 4, 5].includes(assessmentStep) && !indiaIndicationAllowed(selectedRegulatoryRegion, assessmentData.clinicalInfo?.indication)) {
  return <main className="access-page"><section className="confirmation-card" role="alert">
    <h1>Assessment scope review required</h1><p>{INDIA_SCOPE_MESSAGE}</p>
    <button type="button" onClick={() => changeAssessmentStep(2)}>Return to diagnosis</button>
  </section></main>;
}

if (assessmentStep === 3) {
  return (
    <Suspense fallback={<ScreenLoading />}>
    <AssessmentFrame saving={savingStep}
      step={3}
      regulatoryRegion={selectedRegulatoryRegion}
      onRegulatoryRegionChange={handleRegulatoryRegionChange}
      registeredCountry={currentUser?.country}
    >
      <LaboratoryVitals
        patient={assessmentData.patient || {}}
        clinicalInfo={assessmentData.clinicalInfo || {}}
        initialData={assessmentData.laboratoryVitals || {}}
        onDraftChange={saveRenalSynchronizedSections}
        onBack={() => changeAssessmentStep(2)}
        onNext={submitOnce(async (laboratoryVitals) => {
          if (!selectedRegulatoryRegion) {
            window.alert('Please select the prescribing reference region before continuing.');
            return;
          }

          try {
            if (!currentUser?.id) {
              throw new Error('Login session missing. Please log in again.');
            }

            if (!databaseAssessmentId) {
              throw new Error('Assessment ID is missing. Please restart the assessment.');
            }

            const response = await apiFetch(
              `${API_BASE_URL}/patients/assessment/${databaseAssessmentId}/laboratory`,
              {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',},
                body: JSON.stringify({ laboratoryVitals, regulatoryRegion: selectedRegulatoryRegion, expectedVersion: assessmentVersion })
              }
            );

            const data = await getResponseData(response);

            if (!response.ok) {
              throw new Error(
                data.message || 'Unable to save laboratory information.'
              );
            }

            const nextVersion = Number(data.assessment?.version);
            if (!Number.isSafeInteger(nextVersion) || nextVersion <= assessmentVersion) {
              throw new Error('The server returned an invalid assessment version. Reload the draft before continuing.');
            }
            setAssessmentVersion(nextVersion);
            const updated = syncRenalDraft(assessmentData, laboratoryVitals, true);
            setAssessmentData(updated);
            writeDraft(updated, assessmentStep, selectedRegulatoryRegion, databasePatientId, databaseAssessmentId, nextVersion);
            changeAssessmentStep(4);

          } catch (error) {
            window.alert(
              error.message || 'Unable to save laboratory information.'
            );
          }
        })}
      />
    </AssessmentFrame>
    </Suspense>
  );
}

if (assessmentStep === 4) {
  return (
    <Suspense fallback={<ScreenLoading />}>
    <AssessmentFrame saving={savingStep}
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
        onDraftChange={(medicationDetails) =>
          saveAssessmentSection('medicationDetails', medicationDetails)
        }
        onBack={() => changeAssessmentStep(3)}
        onNext={submitOnce(async (medicationDetails) => {
          if (!selectedRegulatoryRegion) {
            window.alert('Please select the prescribing reference region before continuing.');
            return;
          }

          const medicationDetailsWithRegion = {
            ...medicationDetails,
            regulatoryRegion: selectedRegulatoryRegion
          };

          try {
            if (!currentUser?.id) {
              throw new Error('Login session missing. Please log in again.');
            }

            if (!databaseAssessmentId) {
              throw new Error('Assessment ID is missing. Please restart the assessment.');
            }

            const response = await apiFetch(
              `${API_BASE_URL}/patients/assessment/${databaseAssessmentId}/medications`,
              {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',},
                body: JSON.stringify({ medicationDetails: medicationDetailsWithRegion, regulatoryRegion: selectedRegulatoryRegion, expectedVersion: assessmentVersion })
              }
            );

            const data = await getResponseData(response);

            if (!response.ok) {
              throw new Error(
                data.message || 'Unable to save medication details.'
              );
            }

            const nextVersion = Number(data.assessment?.version);
            if (!Number.isSafeInteger(nextVersion) || nextVersion <= assessmentVersion) {
              throw new Error('The server returned an invalid assessment version. Reload the draft before continuing.');
            }
            setAssessmentVersion(nextVersion);
            saveAssessmentSection('medicationDetails', medicationDetailsWithRegion, nextVersion);
            changeAssessmentStep(5);

          } catch (error) {
            window.alert(
              error.message || 'Unable to save medication details.'
            );
          }
        })}
      />
    </AssessmentFrame>
    </Suspense>
  );
}

if (assessmentStep === 5) {
  return (
    <Suspense fallback={<ScreenLoading />}>
    <AssessmentFrame saving={savingStep}
      step={5}
      regulatoryRegion={selectedRegulatoryRegion}
      onRegulatoryRegionChange={handleRegulatoryRegionChange}
      registeredCountry={currentUser?.country}
    >
      <AssessmentReviewResult
        assessmentData={{ ...assessmentData, regulatoryRegion: selectedRegulatoryRegion }}
        onBack={() => changeAssessmentStep(4)}
        onDashboard={submitOnce(async () => {
          try {
            if (!currentUser?.id) {
              throw new Error('Login session missing. Please log in again.');
            }

            if (!databaseAssessmentId) {
              throw new Error('Assessment ID is missing.');
            }

            const response = await apiFetch(
              `${API_BASE_URL}/patients/assessment/${databaseAssessmentId}/complete`,
              {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',},
                body: JSON.stringify({
                  expectedVersion: assessmentVersion
                })
              }
            );

            const data = await getResponseData(response);

            if (!response.ok) {
              const details = Array.isArray(data.errors) ? data.errors.filter(item => typeof item === 'string').slice(0, 12).join('\n') : '';
              throw new Error([data.message || 'Unable to complete assessment.', details].filter(Boolean).join('\n\n'));
            }

            const nextVersion = Number(data.assessment?.version);

            if (!Number.isSafeInteger(nextVersion) || nextVersion <= assessmentVersion) {
              throw new Error(
                'The completion response did not contain a valid updated assessment version. Refresh and verify the assessment status.'
              );
            }

            setAssessmentVersion(nextVersion);

            window.alert('Assessment completed and saved successfully!');

            // Completion is terminal. Do not re-save this record as a draft.
            try {
              const key = getDraftStorageKey();
              const draft = key && JSON.parse(assessmentDraftMemory.getItem(key) || 'null');
              if (String(draft?.databaseAssessmentId) === String(databaseAssessmentId)) assessmentDraftMemory.removeItem(key);
            } catch { window.alert('Saved successfully. In-memory draft cleanup failed. Refresh patient history.'); }
            setPage('dashboard');

          } catch (error) {
            window.alert(
              error.message || 'Unable to complete assessment.'
            );
          }
        })}
      />
    </AssessmentFrame>
    </Suspense>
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
      <Suspense fallback={<ScreenLoading />}>
      <Dashboard
        user={currentUser}
        onUserUpdated={(updatedUser) => setCurrentUser((prev) => ({ ...(prev || {}), ...updatedUser }))}
        preferences={userPreferences}
        theme={themePreference}
        onPreferencesSaved={(nextUnits, nextTheme) => {
          if (nextUnits) setUserPreferences(nextUnits);
          if (nextTheme) setThemePreference(nextTheme);
        }}
        onThemeChanged={setThemePreference}
        pilotMode={PILOT_MODE}
        onLogout={handleLogout}
        onLogoutAll={handleLogoutAll}
        onStartAssessment={startAssessment}
        onResumeAssessment={resumeDatabaseAssessment}
        onCreateNewAssessment={createNewAssessmentForPatient}
      />
      </Suspense>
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
