import { doseCorrectionDecision } from './components/doseCorrectionNavigation.mjs';
import { EmailCodeDialog, LegalLinks, LegalReader } from './components/AccountDialogs.jsx';
import { indiaOnly, deploymentRegionAllowed, DEPLOYMENT_SCOPE_MESSAGE } from './components/deploymentScope.mjs';
import { indiaIndicationAllowed, INDIA_SCOPE_MESSAGE } from './components/indiaIndicationScope.mjs';
import { syncRenalDraft, restoreMeasurement } from './components/renalMeasurement.mjs';
import { DEFAULT_CLINICAL_UNIT_PREFERENCES } from './components/universalClinicalUnits.mjs';

import { lazy, useEffect, useEffectEvent, useState, useRef } from 'react';
import { API_BASE_URL } from './config/api';
import { apiFetch, bootstrapCsrf, clearCsrfToken, setCsrfToken } from './utils/apiClient';
import { readServerDraft, draftSectionNames } from './utils/serverDraft';
import { LoadingStatus, Notice } from './ui/WorkspaceFeedback.jsx';
import WorkspaceLoadBoundary from './ui/WorkspaceLoadBoundary.jsx';
import { assessmentDraftMemory, draftKeyForUser, purgeLegacyAssessmentDrafts, clearWorkspaceNavigation } from './utils/volatileAssessmentDraft.mjs';
import { DASHBOARD_EXIT_ACTIONS, decideDashboardExit } from './utils/saveBeforeDashboard.mjs';
import './App.css';
import PasswordRecovery from './components/PasswordRecovery.jsx';
import ConnectionStatusBadge from './components/ConnectionStatusBadge.jsx';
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
        <LoadingStatus>Loading NOACare workspace…</LoadingStatus>
      </section>
    </main>
  );
}

const PILOT_MODE = import.meta.env.VITE_NOACARE_PILOT_MODE === "true";

// Never persist a credential, patient ID, or assessment data in Web Storage.
function clearNavigation() {
  try {
    const state = { ...window.history.state };
    if ('ncResume' in state) {
      delete state.ncResume;
      window.history.replaceState(state, '');
    }
  } catch { /* Browser history is optional. */ }
}
function importNavigationKey(encoded) {
  return crypto.subtle.importKey('raw', Uint8Array.from(atob(encoded), c=>c.charCodeAt(0)),
    'AES-GCM', false, ['encrypt','decrypt']);
}
async function restoreNavigation(encoded) {
  const saved = window.history.state?.ncResume;
  if (!encoded || !saved || !crypto.subtle) return {};
  const key = await importNavigationKey(encoded);
  const bytes = await crypto.subtle.decrypt({name:'AES-GCM',iv:saved.iv},key,saved.box);
  return JSON.parse(new TextDecoder().decode(bytes));
}

function App() {
  const [navigationSecret,setNavigationSecret] = useState(null);
  const [deadline, setDeadline] = useState(null);
  const [warning, setWarning] = useState('');
  // A recovered server buffer still needs validation, but no network write.
  const [needsSave, setNeedsSave] = useState(false);
  const leaving = useRef(false);
  const [dirtySteps, setDirtySteps] = useState([]);
  const [lastSave, setLastSave] = useState('');
  const [autoState, setAutoState] = useState('');
  const [autoRetry, setAutoRetry] = useState(0);
  const [notice, setNotice] = useState(null);
  const autoBusy = useRef(false);
  const pendingDashboardExit = useRef(false);
  const dashboardExitHandlerRef = useRef(null);
  const [committedRegion, setCommittedRegion] = useState('');
  const editRevision = useRef(0);
  const observedForm = useRef(null);
  const lastBuffer = useRef(null);
  const conflictRef = useRef(false);
  const scopeRef = useRef(0);
  const notify = (message, kind = 'error') => setNotice({ message, kind });
  const resetProgress = () => {
    scopeRef.current += 1;
    setDoseCorrectionFocus(null);
    setNeedsSave(false);
    lastBuffer.current = null;
    observedForm.current = null;
    conflictRef.current = false;
    setDirtySteps([]); setLastSave(''); setAutoState('');
  };
  const updateDeadline = remaining => {
    setWarning('');
    setDeadline(Number.isFinite(remaining) ? Date.now() + remaining : null);
  };
  const saving = useRef(false);
  const [savingStep,setSavingStep] = useState(false);
  const submitOnce = action => async (...args) => {
    if (saving.current) return;
    if (autoBusy.current) { notify('Draft saving is in progress. Please wait, then try again.', 'info'); return; }
    if (conflictRef.current) { notify('This draft has changed. Reload the latest server draft before continuing.'); return; }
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
  const [initialResetToken, setInitialResetToken] = useState(() => {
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

  const [registrationChallenge, setRegistrationChallenge] = useState('');
  const [modal, setModal] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // NOACare five-step assessment draft state (declared before restoreSession effect).
  const [assessmentStep, setAssessmentStep] = useState(1);
  const [doseCorrectionFocus, setDoseCorrectionFocus] = useState(null);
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
  const restoreBuffer = (stored, step) => {
    const restored = readServerDraft(stored, step);
    setCommittedRegion(restored.region);
    resetProgress();
    if (restored.pendingStep) {
      lastBuffer.current = JSON.stringify({ step: restored.pendingStep, section: restored.section,
        regulatoryRegion: restored.region });
      setDirtySteps([restored.pendingStep]);
      setAutoState('Recovered server draft · Use Next to validate this step.');
    }
    return restored;
  };

  const restoreSessionBuffer = useEffectEvent((stored, step) => restoreBuffer(stored, step));

  const flagConflict = () => {
    conflictRef.current = true;
    setDirtySteps(old => old.includes(assessmentStep) ? old : [...old, assessmentStep]);
    setAutoState('Conflict detected · Reload to continue. Your unsaved changes remain on this page.');
  };

  const saveServerBuffer = useEffectEvent(async () => {
    if (!needsSave || autoBusy.current || saving.current || conflictRef.current || page !== 'assessment' ||
      !currentUser?.id || !databaseAssessmentId || !dirtySteps.includes(assessmentStep) ||
      assessmentStep < 1 || assessmentStep > 4 || selectedRegulatoryRegion !== committedRegion) return;
    const section = assessmentData[draftSectionNames[assessmentStep - 1]];
    if (!section || typeof section !== 'object') return;
    const payload = { step: assessmentStep, section, regulatoryRegion: selectedRegulatoryRegion };
    const serialized = JSON.stringify(payload);
    if (lastBuffer.current === serialized) {
      setNeedsSave(false);
      setAutoState('Draft saved to server · Use Next to validate this step.');
      if (pendingDashboardExit.current) {
        pendingDashboardExit.current = false;
        dashboardExitHandlerRef.current?.();
      }
      return;
    }
    const scope = scopeRef.current;
    const revision = editRevision.current;
    autoBusy.current = true;
    setAutoState('Saving draft…');
    try {
      const response = await apiFetch(`${API_BASE_URL}/patients/assessment/${databaseAssessmentId}/autosave`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, expectedVersion: assessmentVersion })
      });
      const result = await response.json().catch(() => ({}));
      if (scope !== scopeRef.current) return;
      if (response.status === 409) {
        flagConflict();
        return;
      }
      const version = Number(result.assessment?.version);
      if (!response.ok || version !== assessmentVersion + 1 || String(result.assessment?.id) !== String(databaseAssessmentId)) {
        throw new Error('Draft could not be saved.');
      }
      lastBuffer.current = serialized;
      setAssessmentVersion(version);
      if (editRevision.current === revision) {
        setNeedsSave(false);
        setAutoState('Draft saved to server · Use Next to validate this step.');
        if (pendingDashboardExit.current) {
          pendingDashboardExit.current = false;
          dashboardExitHandlerRef.current?.();
        }
      } else {
        setAutoState('Draft changes pending…');
      }
    } catch {
      pendingDashboardExit.current = false;
      if (scope === scopeRef.current) setAutoState(navigator.onLine === false ? 'Offline · Draft edits remain on this page.' : 'Draft not saved · Check connection and retry.');
    } finally {
      autoBusy.current = false;
      // A new edit may have arrived while this request was pending.
      // The updated version triggers the next debounce after a success.
    }
  });

  useEffect(() => {
    if (!needsSave || page !== 'assessment' || !databaseAssessmentId || !dirtySteps.includes(assessmentStep) ||
      savingStep || assessmentStep > 4 || selectedRegulatoryRegion !== committedRegion) return;
    const timer = setTimeout(() => { void saveServerBuffer(); }, 1800);
    return () => clearTimeout(timer);
  }, [needsSave, page, currentUser?.id, databaseAssessmentId, dirtySteps, assessmentStep, assessmentData,
    selectedRegulatoryRegion, committedRegion, assessmentVersion, savingStep, autoRetry]);

  const discardDraftEdits = async () => {
    if (autoBusy.current || saving.current) { notify('Wait for the current save to finish.', 'info'); return; }
    if (!window.confirm(conflictRef.current
      ? 'Discard edits on this page and reload the latest server version?'
      : 'Discard unsubmitted changes and return to the most recently validated server step?')) return;
    if (!databaseAssessmentId) { resetProgress(); setAssessmentData({patient:null,clinicalInfo:null,laboratoryVitals:null,medicationDetails:null}); setPage('dashboard'); return; }
    if (conflictRef.current) { leaving.current = true; window.location.reload(); return; }
    saving.current = true;
    setSavingStep(true);
    try {
      const response = await apiFetch(`${API_BASE_URL}/patients/assessment/${databaseAssessmentId}/autosave`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: assessmentStep, section: null, expectedVersion: assessmentVersion,
          regulatoryRegion: committedRegion })
      });
      if (response.status === 409) flagConflict();
      if (!response.ok) throw new Error('The draft could not be discarded. Reload the latest server draft before continuing.');
      leaving.current = true;
      window.location.reload();
    } catch (error) { notify(error.message); }
    finally { saving.current = false; setSavingStep(false); }
  };


  // Restore authentication from the HttpOnly session cookie. No JWT is read
  // from or written to localStorage/sessionStorage.
  useEffect(() => {
    let cancelled = false;
    if (initialResetToken) {
      const url = new URL(window.location.href);
      url.searchParams.delete('resetToken');
      window.history.replaceState(window.history.state, '', url);
    }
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
            updateDeadline(data.sessionRemainingMs);
            setNavigationSecret(data.navigationKey || null);
            assessmentDraftMemory.activate(data.user);
            setCurrentUser({
              ...data.user,
              professional_role: data.user.professional_role || data.user.profession_role || 'Healthcare Professional'
            });
            let restoreToPatient = false;
            try {
              const {patientId,assessmentId,savedStep} = await restoreNavigation(data.navigationKey);
              if (!cancelled && /^\d+$/.test(patientId) && /^\d+$/.test(assessmentId)) {
                const response = await apiFetch(`${API_BASE_URL}/patients/profile/${patientId}`);
                const profile = response.ok ? await response.json() : null;
                const draft = profile?.assessments?.find(a => String(a.id) === assessmentId && a.status === 'draft');
                const step = Number(draft?.current_step);
                const version = Number(draft?.version);
                const stored = draft?.patient_data;
                if (!cancelled && String(profile?.patient?.id) === patientId && stored &&
                    Number.isSafeInteger(version) && version > 0 &&
                    Number.isInteger(step) && step >= 1 && step <= 5 &&
                    deploymentRegionAllowed(stored.regulatoryRegion)) {
                  const restored = restoreSessionBuffer(stored, step);
                  setAssessmentData(restored.data);
                  setSelectedRegulatoryRegion(restored.region);
                  setDatabasePatientId(patientId);
                  setDatabaseAssessmentId(assessmentId);
                  setAssessmentVersion(version);
                  setAssessmentStep(restored.pendingStep || (Number.isInteger(savedStep) && savedStep >= 1 ? Math.min(step,savedStep) : step));
                  restoreToPatient = true;
                }
              }
            } catch { /* fallback safely to dashboard if restore fails */ }
            if (!cancelled) {
              setPage(restoreToPatient ? 'assessment' : 'dashboard');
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


  // Only an authenticated, encrypted navigation pointer survives a reload.
  // Always check ownership and draft status again through the profile API.
  useEffect(() => {
    if (!sessionReady) return;
    clearNavigation();
    if (!navigationSecret || !currentUser?.id || page !== 'assessment' ||
        !databasePatientId || !databaseAssessmentId || !crypto.subtle) return;
    let cancelled = false;
    async function persist() {
      const key = await importNavigationKey(navigationSecret);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const bytes = new TextEncoder().encode(JSON.stringify({
        patientId:String(databasePatientId),assessmentId:String(databaseAssessmentId),savedStep:assessmentStep
      }));
      const box = await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes);
      if (!cancelled) window.history.replaceState({...window.history.state,ncResume:{iv,box}},'');
    }
    void persist().catch(() => { if (!cancelled) clearNavigation(); });
    return () => { cancelled = true; };
  }, [sessionReady, navigationSecret, currentUser?.id, page, assessmentStep, databasePatientId, databaseAssessmentId]);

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
    markEdit();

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

  const observeForm = (section, value) => {
    if (saving.current || draftSectionNames[assessmentStep - 1] !== section) return;
    const fingerprint = JSON.stringify(value);
    const previous = observedForm.current;
    observedForm.current = { section, fingerprint };
    if (previous?.section === section && previous.fingerprint !== fingerprint) markEdit();
  };

  const saveAssessmentSection = (section, value, version = assessmentVersion) => {
    observeForm(section, value);
    const updated = section === 'patient' ? syncRenalDraft(assessmentData, value, false)
      : { ...assessmentData, [section]: value };
    setAssessmentData(previous => JSON.stringify(previous) === JSON.stringify(updated) ? previous : updated);
    writeDraft(updated, assessmentStep, selectedRegulatoryRegion, databasePatientId, databaseAssessmentId, version);
  };

  // Keep the Step 1 patient SCr in sync with the latest Step 3 laboratory value.
  // The laboratory section remains the canonical source for the current CrCl.
  const saveRenalSynchronizedSections = (laboratoryVitals) => {
    observeForm('laboratoryVitals', laboratoryVitals);
    const updated = syncRenalDraft(assessmentData, laboratoryVitals, true);
    setAssessmentData(previous => JSON.stringify(previous) === JSON.stringify(updated) ? previous : updated);
    writeDraft(updated, assessmentStep, selectedRegulatoryRegion, databasePatientId, databaseAssessmentId, assessmentVersion);
  };

  const changeAssessmentStep = (nextStep) => {
    if (nextStep < assessmentStep && dirtySteps.includes(assessmentStep)) {
      notify('Save this step with Next, or discard its unsubmitted edits before going back.', 'info');
      return;
    }
    setDoseCorrectionFocus(null);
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

  const openDoseCorrection = key => {
    const decision=doseCorrectionDecision(key,{step:assessmentStep,saving:saving.current,autoBusy:autoBusy.current,conflict:conflictRef.current,dirtySteps,activeAssessment:page==='assessment'&&Boolean(databaseAssessmentId)});
    if(!decision.allowed){
      const messages={WAIT_FOR_SAVE:'Wait for the current save to finish, then try again.',RELOAD_CONFLICT:'Reload the latest server draft before editing.',SAVE_CURRENT_STEP:'Use Next to save and validate Medication Details before returning to an earlier step, or discard its unsubmitted edits.',UNAVAILABLE:'This correction is available only in an active assessment.'};
      notify(messages[decision.reason], 'info');
      return;
    }
    if(decision.target.step!==assessmentStep)changeAssessmentStep(decision.target.step);
    setDoseCorrectionFocus({key,step:decision.target.step});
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

          const serverStep = Number(serverAssessment.current_step || 1);
          const restored = restoreBuffer(serverAssessment.patient_data, serverStep);
          const restoredData = restored.data;
          const localStep = Number(savedDraft.assessmentStep || serverStep);
          const safeStep = restored.pendingStep || Math.max(1, Math.min(5, serverStep, Number.isInteger(localStep) ? localStep : 1));
          const region = restored.region;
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
      resetProgress();
      writeDraft(emptyAssessment, 1, newRegion, null, null);
    }

    setPage('assessment');
  };

  // Resume a database-backed draft selected from the Patient List.
  const resumeDatabaseAssessment = async (patientRecord) => {
    const patientId = patientRecord?.id;
    const assessmentId = patientRecord?.latest_assessment_id;
    if (!patientId || !assessmentId || saving.current) return;
    saving.current = true;
    setSavingStep(true);
    try {
      const response = await apiFetch(`${API_BASE_URL}/patients/assessment/${assessmentId}`);
      const result = await getResponseData(response);
      const record = result.assessment;
      if (!response.ok || record?.status !== 'draft' || String(record.patient_id) !== String(patientId) ||
        !Number.isSafeInteger(Number(record.version)) || Number(record.version) < 1) {
        throw new Error(result.message || 'The selected draft is no longer available. Refresh the Patient List.');
      }
      const safeStep = Number(record.current_step);
      if (!Number.isInteger(safeStep) || safeStep < 1 || safeStep > 5 ||
        !deploymentRegionAllowed(record.patient_data?.regulatoryRegion)) throw new Error(DEPLOYMENT_SCOPE_MESSAGE);
      const restored = restoreBuffer(record.patient_data, safeStep);
      // Preserve page-memory edits only for this exact owner/version and only
      // when the database has no newer editing buffer. Never resume a local final review.
      const key = getDraftStorageKey();
      let memory = null;
      try { memory = key && JSON.parse(assessmentDraftMemory.getItem(key) || 'null'); } catch { /* memory recovery optional */ }
      const localStep = Number(memory?.assessmentStep);
      if (!restored.pendingStep && String(memory?.databaseAssessmentId) === String(assessmentId) &&
          String(memory?.databasePatientId) === String(patientId) && Number(memory?.assessmentVersion) === Number(record.version) &&
          memory?.regulatoryRegion === restored.region && localStep >= 1 && localStep <= Math.min(4, safeStep)) {
        const name = draftSectionNames[localStep - 1];
        const localSection = memory.assessmentData?.[name];
        if (localSection && JSON.stringify(localSection) !== JSON.stringify(restored.data[name])) {
          const recovered = readServerDraft({ ...record.patient_data, _workspaceDraft: {
            step: localStep, section: localSection, regulatoryRegion: restored.region
          } }, safeStep);
          if (recovered.pendingStep) {
            restored.data = recovered.data;
            restored.pendingStep = recovered.pendingStep;
            setDirtySteps([localStep]);
            setNeedsSave(true);
            setAutoState('Recovered page edits · Waiting for server draft save.');
          }
        }
      }
      setAssessmentData(restored.data);
      setDatabasePatientId(patientId);
      setDatabaseAssessmentId(assessmentId);
      setAssessmentVersion(Number(record.version));
      setAssessmentStep(restored.pendingStep || safeStep);
      setSelectedRegulatoryRegion(restored.region);
      writeDraft(restored.data, restored.pendingStep || safeStep, restored.region, patientId, assessmentId, Number(record.version));
      setPage('assessment');
    } catch (error) { notify(error.message || 'Unable to resume the draft.'); }
    finally { saving.current = false; setSavingStep(false); }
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
      resetProgress();
      setAssessmentVersion(newVersion);
      setCommittedRegion(stored.regulatoryRegion || '');
      setAssessmentStep(1);
      setSelectedRegulatoryRegion(region);
      writeDraft(restoredData, 1, region, newPatientId, newAssessmentId, newVersion);
      setPage('assessment');
    } catch (error) {
      window.alert(error.message || 'Unable to create a new assessment.');
    }
  };

  const goToDashboard = () => {
    const decision = decideDashboardExit({
      saveInFlight: autoBusy.current || saving.current,
      needsSave,
      canServerSave: Boolean(databasePatientId && databaseAssessmentId),
      online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
    });
    if (decision.action === DASHBOARD_EXIT_ACTIONS.WAIT_FOR_SAVE) {
      notify(decision.message, 'info');
      return;
    }
    if (decision.action === DASHBOARD_EXIT_ACTIONS.SAVE_THEN_NAVIGATE) {
      pendingDashboardExit.current = true;
      dashboardExitHandlerRef.current = () => {
        writeDraft(assessmentData, assessmentStep);
        resetProgress();
        setPage('dashboard');
      };
      setAutoRetry(n => n + 1);
      notify(decision.message, 'info');
      return;
    }
    if (decision.action === DASHBOARD_EXIT_ACTIONS.CONFIRM_OFFLINE_OR_UNREGISTERED) {
      if (!window.confirm(decision.message)) return;
    }
    writeDraft(assessmentData, assessmentStep);
    resetProgress();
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
updateDeadline(data.sessionRemainingMs);
setNavigationSecret(data.navigationKey || null);
clearNavigation();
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

  const handleRegister = async (e, code = '') => {
    e?.preventDefault();
    if (loading) return;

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
          ...(code ? { challengeId:registrationChallenge, verificationCode:code } : {}),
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

      if (data.verificationRequired && data.challengeId) {
        setRegistrationChallenge(data.challengeId);
        return;
      }
      if (response.status !== 201 || !data.success) throw new Error('Registration could not be confirmed.');
      setRegistrationChallenge('');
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

  const handleLogout = async () => {
    try {
      const response = await apiFetch(`${API_BASE_URL}/auth/logout`, { method: 'POST' });
      const data = await getResponseData(response);
      if (response.status === 401) return clearClientSessionAfterLogout();
      if (!response.ok) throw new Error(data.message || 'Server logout could not be confirmed.');
    } catch (logoutError) {
      setWarning(logoutError.message || 'Unable to safely end the server session. Please retry.');
      return;
    }

    await clearClientSessionAfterLogout();
  };

  const clearClientSessionAfterLogout = async () => {
    updateDeadline(null);
    setNavigationSecret(null);
    clearNavigation();
    resetProgress();
    setNotice(null);
    setCommittedRegion('');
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
      clearWorkspaceNavigation(window);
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

  const expireSession = useEffectEvent(async () => {
    setPage('login');
    await clearClientSessionAfterLogout();
    setError('Session expired. Sign in again to resume server-saved work.');
  });
  useEffect(() => {
    if (!currentUser?.id || deadline == null) return;
    let timer;
    let ended = false;
    function check() {
      clearTimeout(timer);
      if (ended) return;
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        ended = true;
        void expireSession();
        return;
      }
      if (remaining <= 300000) {
        setWarning('Session ends at ' + new Date(deadline).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) + '. Save your work before signing in again.');
      }
      timer = setTimeout(check, remaining > 300000 ? remaining - 300000 : remaining);
    }
    timer = setTimeout(check, 0);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
    };
  }, [currentUser?.id, deadline]);

  useEffect(() => {
    if (!needsSave || !currentUser) return;
    const warn = e => { if (leaving.current) return; e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [needsSave, currentUser]);

  const sessionNotice = warning && currentUser && <aside className="nc-session-warning" role="alert">
    <span>{warning}</span><button type="button" onClick={()=>setWarning('')}>Dismiss</button>
  </aside>;
  const markEdit = () => {
    editRevision.current += 1;
    setNeedsSave(true);
    if (!conflictRef.current) setAutoState('Draft changes pending…');
    setDirtySteps(old => old.includes(assessmentStep) ? old : [...old,assessmentStep]);
  };
  const markSaved = () => {
    setNeedsSave(false);
    lastBuffer.current = null;
    setCommittedRegion(selectedRegulatoryRegion);
    setAutoState('');
    setDirtySteps(old => old.filter(step => step !== assessmentStep));
    setLastSave('Step ' + assessmentStep + ' saved at ' + new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}));
  };
  const draftStatus = autoState.startsWith('Conflict') ? autoState : dirtySteps.length
    ? !databaseAssessmentId ? 'Page-only edits · Use Next to register the patient before autosave starts.'
      : selectedRegulatoryRegion !== committedRegion ? 'Region changed · Use Next to validate and save.'
      : autoState || 'Draft changes pending · Use Next to validate.'
    : lastSave;
  const draftControls = dirtySteps.length > 0 && databaseAssessmentId && <div className="nc104-draft-actions">
    <button type="button" onClick={() => setAutoRetry(n => n + 1)} disabled={!needsSave || selectedRegulatoryRegion !== committedRegion || autoState.startsWith('Conflict') || savingStep}>Retry draft save</button>
    <button type="button" onClick={discardDraftEdits} disabled={savingStep}>{autoState.startsWith('Conflict') ? 'Reload server draft' : 'Discard draft edits'}</button>
  </div>;
  const workspaceNotice = notice && <Notice kind={notice.kind} onDismiss={() => setNotice(null)}>{notice.message}</Notice>;
  // Keep the fallback inside App so active draft state and its existing
  // autosave lifecycle survive a lazy screen failure. Do not persist anything new.
  const workspaceRecovery = {
    assessment: page === 'assessment',
    needsSave,
    saving: savingStep || autoState === 'Saving draft…',
    canRetrySave: page === 'assessment' && Boolean(databaseAssessmentId) &&
      dirtySteps.includes(assessmentStep) && assessmentStep >= 1 && assessmentStep <= 4 &&
      selectedRegulatoryRegion === committedRegion && !autoState.startsWith('Conflict'),
    draftStatus,
  };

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
                  type="checkbox" required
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
                </span>
              </label>

              <label className="confirmation-option">
                <input
                  type="checkbox" required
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
                </span>
              </label>

              <label className="confirmation-option">
                <input
                  type="checkbox" required
                  checked={professional}
                  onChange={e => setProfessional(e.target.checked)}
                />

                <span>
                  {PILOT_MODE ? "I am authorized to access this workspace. I will use synthetic cases only and will not use results for clinical care." : "I confirm that I am an eligible healthcare professional or authorized trainee."}
                </span>
              </label>

            </div>

          </div>

          <footer className="confirmation-footer">
            <button type="button" className="text-link" onClick={()=>setModal('disclaimer')}>Clinical Disclaimer</button>
            <ConnectionStatusBadge />

            <p role="status">
              {canContinue
                ? 'All confirmations completed.'
                : 'All three confirmations are required.'}
            </p>

            <button
              className="continue-button"
              disabled={!canContinue}
              onClick={() => {
                 try { sessionStorage.setItem('noacare_access_confirmed', 'true'); } catch (storageError) { console.error(storageError); }
                 setPage('login');
               }}
            >
              Agree & continue →
            </button>

          </footer>

        </section>

        <LegalReader selected={modal} onSelect={setModal} />
      </main>
    );
  }

  // =====================================
  // LOGIN PAGE
  // =====================================

  if (page === 'recover') {
    return <PasswordRecovery pilotMode={PILOT_MODE} initialToken={initialResetToken} onBack={() => {setInitialResetToken('');setError('');setSuccess('');setPage(hasStoredAccessConfirmation() ? 'login' : 'access');}} onReset={() => {setInitialResetToken('');clearCsrfToken();setError('');setSuccess('Password reset. Sign in with your new password.');setPage('login');}}/>;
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
            <LegalLinks onSelect={setModal} />
            <LegalReader selected={modal} onSelect={setModal} />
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

          <LegalLinks onSelect={setModal} />
          <LegalReader selected={modal} onSelect={setModal} />
          {registrationChallenge && <EmailCodeDialog key={registrationChallenge} address={register.email}
            error={error} busy={loading} submit={code=>handleRegister(null,code)}
            close={()=>{setError('');setRegistrationChallenge('');}} />}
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
    <WorkspaceLoadBoundary key={page + ":" + assessmentStep} fallback={<ScreenLoading />} recovery={workspaceRecovery} onRetrySave={() => setAutoRetry(n => n + 1)}>
    {sessionNotice}
    {workspaceNotice}
    <AssessmentFrame saving={savingStep} draftStatus={draftStatus} draftControls={draftControls} onExit={goToDashboard} onEdit={markEdit} correctionFocus={doseCorrectionFocus}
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
            notify('Please select the prescribing reference region before continuing.');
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
            if (response.status === 409 && (data.code === 'ASSESSMENT_VERSION_CONFLICT' ||
                (assessmentStep >= 2 && assessmentStep <= 4 && !data.code))) flagConflict();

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
            markSaved();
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
            notify(
              error.message || 'Unable to save patient to the database.'
            );
          }
        })}
      />
    </AssessmentFrame>
    </WorkspaceLoadBoundary>
  );
}


if (assessmentStep === 2) {
  return (
    <WorkspaceLoadBoundary key={page + ":" + assessmentStep} fallback={<ScreenLoading />} recovery={workspaceRecovery} onRetrySave={() => setAutoRetry(n => n + 1)}>
    {sessionNotice}
    {workspaceNotice}
    <AssessmentFrame saving={savingStep} draftStatus={draftStatus} draftControls={draftControls} onExit={goToDashboard} onEdit={markEdit} correctionFocus={doseCorrectionFocus}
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
            notify('Please select the prescribing reference region before continuing.');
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
            if (response.status === 409 && (data.code === 'ASSESSMENT_VERSION_CONFLICT' ||
                (assessmentStep >= 2 && assessmentStep <= 4 && !data.code))) flagConflict();

            if (!response.ok) {
              throw new Error(
                data.message || 'Unable to save clinical information.'
              );
            }

            const nextVersion = Number(data.assessment?.version);
            if (!Number.isSafeInteger(nextVersion) || nextVersion <= assessmentVersion) {
              throw new Error('The server returned an invalid assessment version. Reload the draft before continuing.');
            }
            markSaved();
            setAssessmentVersion(nextVersion);
            saveAssessmentSection('clinicalInfo', clinicalInfo, nextVersion);
            changeAssessmentStep(3);

          } catch (error) {
            notify(
              error.message || 'Unable to save clinical information.'
            );
          }
        })}
      />
    </AssessmentFrame>
    </WorkspaceLoadBoundary>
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
    <WorkspaceLoadBoundary key={page + ":" + assessmentStep} fallback={<ScreenLoading />} recovery={workspaceRecovery} onRetrySave={() => setAutoRetry(n => n + 1)}>
    {sessionNotice}
    {workspaceNotice}
    <AssessmentFrame saving={savingStep} draftStatus={draftStatus} draftControls={draftControls} onExit={goToDashboard} onEdit={markEdit} correctionFocus={doseCorrectionFocus}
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
            notify('Please select the prescribing reference region before continuing.');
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
            if (response.status === 409 && (data.code === 'ASSESSMENT_VERSION_CONFLICT' ||
                (assessmentStep >= 2 && assessmentStep <= 4 && !data.code))) flagConflict();

            if (!response.ok) {
              throw new Error(
                data.message || 'Unable to save laboratory information.'
              );
            }

            const nextVersion = Number(data.assessment?.version);
            if (!Number.isSafeInteger(nextVersion) || nextVersion <= assessmentVersion) {
              throw new Error('The server returned an invalid assessment version. Reload the draft before continuing.');
            }
            markSaved();
            setAssessmentVersion(nextVersion);
            const updated = syncRenalDraft(assessmentData, laboratoryVitals, true);
            setAssessmentData(updated);
            writeDraft(updated, assessmentStep, selectedRegulatoryRegion, databasePatientId, databaseAssessmentId, nextVersion);
            changeAssessmentStep(4);

          } catch (error) {
            notify(
              error.message || 'Unable to save laboratory information.'
            );
          }
        })}
      />
    </AssessmentFrame>
    </WorkspaceLoadBoundary>
  );
}

if (assessmentStep === 4) {
  return (
    <WorkspaceLoadBoundary key={page + ":" + assessmentStep} fallback={<ScreenLoading />} recovery={workspaceRecovery} onRetrySave={() => setAutoRetry(n => n + 1)}>
    {sessionNotice}
    {workspaceNotice}
    <AssessmentFrame saving={savingStep} draftStatus={draftStatus} draftControls={draftControls} onExit={goToDashboard} onEdit={markEdit} correctionFocus={doseCorrectionFocus}
      step={4}
      regulatoryRegion={selectedRegulatoryRegion}
      onRegulatoryRegionChange={handleRegulatoryRegionChange}
      registeredCountry={currentUser?.country}
    >
      <MedicationDetails
        onDoseCorrection={openDoseCorrection}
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
            notify('Please select the prescribing reference region before continuing.');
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
            if (response.status === 409 && (data.code === 'ASSESSMENT_VERSION_CONFLICT' ||
                (assessmentStep >= 2 && assessmentStep <= 4 && !data.code))) flagConflict();

            if (!response.ok) {
              throw new Error(
                data.message || 'Unable to save medication details.'
              );
            }

            const nextVersion = Number(data.assessment?.version);
            if (!Number.isSafeInteger(nextVersion) || nextVersion <= assessmentVersion) {
              throw new Error('The server returned an invalid assessment version. Reload the draft before continuing.');
            }
            markSaved();
            setAssessmentVersion(nextVersion);
            saveAssessmentSection('medicationDetails', medicationDetailsWithRegion, nextVersion);
            changeAssessmentStep(5);

          } catch (error) {
            notify(
              error.message || 'Unable to save medication details.'
            );
          }
        })}
      />
    </AssessmentFrame>
    </WorkspaceLoadBoundary>
  );
}

if (assessmentStep === 5) {
  return (
    <WorkspaceLoadBoundary key={page + ":" + assessmentStep} fallback={<ScreenLoading />} recovery={workspaceRecovery} onRetrySave={() => setAutoRetry(n => n + 1)}>
    {sessionNotice}
    {workspaceNotice}
    <AssessmentFrame saving={savingStep} draftStatus={draftStatus} draftControls={draftControls} onExit={goToDashboard} onEdit={markEdit} correctionFocus={doseCorrectionFocus}
      step={5}
      regulatoryRegion={selectedRegulatoryRegion}
      onRegulatoryRegionChange={handleRegulatoryRegionChange}
      registeredCountry={currentUser?.country}
    >
      <AssessmentReviewResult
        onDoseCorrection={openDoseCorrection}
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
            if (response.status === 409 && (data.code === 'ASSESSMENT_VERSION_CONFLICT' ||
                (assessmentStep >= 2 && assessmentStep <= 4 && !data.code))) flagConflict();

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

            markSaved();
            setAssessmentVersion(nextVersion);

            notify('Assessment completed and saved successfully.', 'success');

            resetProgress();
            // Completion is terminal. Do not re-save this record as a draft.
            try {
              const key = getDraftStorageKey();
              const draft = key && JSON.parse(assessmentDraftMemory.getItem(key) || 'null');
              if (String(draft?.databaseAssessmentId) === String(databaseAssessmentId)) assessmentDraftMemory.removeItem(key);
            } catch { notify('Saved successfully. In-memory draft cleanup failed. Refresh patient history.'); }
            setPage('dashboard');

          } catch (error) {
            notify(
              error.message || 'Unable to complete assessment.'
            );
          }
        })}
      />
    </AssessmentFrame>
    </WorkspaceLoadBoundary>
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
      <WorkspaceLoadBoundary key={page + ":" + assessmentStep} fallback={<ScreenLoading />} recovery={workspaceRecovery} onRetrySave={() => setAutoRetry(n => n + 1)}>
      {sessionNotice}
      {workspaceNotice}
      {savingStep && <LoadingStatus>Opening assessment…</LoadingStatus>}
      <Dashboard
        user={currentUser}
        onUserUpdated={(updatedUser, remaining, navigationKey) => {
          if (navigationKey) setNavigationSecret(navigationKey);
          if (Number.isFinite(remaining)) updateDeadline(remaining);
          setCurrentUser(prev => prev ? { ...prev, ...updatedUser } : prev);
        }}
        preferences={userPreferences}
        theme={themePreference}
        onPreferencesSaved={(nextUnits, nextTheme) => {
          if (nextUnits) setUserPreferences(nextUnits);
          if (nextTheme) setThemePreference(nextTheme);
        }}
        onThemeChanged={setThemePreference}
        pilotMode={PILOT_MODE}
        onReauthenticate={async (recover) => {
          await clearClientSessionAfterLogout();
          setInitialResetToken('');
          if (recover) setPage('recover');
          else setSuccess('Email verified. Sign in with your new email address.');
        }}
        onLogout={handleLogout}
        onLogoutAll={handleLogoutAll}
        onStartAssessment={startAssessment}
        onResumeAssessment={resumeDatabaseAssessment}
        onCreateNewAssessment={createNewAssessmentForPatient}
      />
      </WorkspaceLoadBoundary>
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
