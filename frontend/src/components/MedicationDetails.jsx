import {repeatedMedicationRecords} from './clinicalWorkflowOverview.mjs';
import IndiaContinuityRecordPanel from './IndiaContinuityRecordPanel.jsx';
import IndiaHybridCardsPanel from './IndiaHybridCardsPanel.jsx';
import { evaluateAllIndiaHybridNoacs } from './indiaHybridAdaptiveEngine.mjs';
import { isHybridEngineEnabled } from '../config/hybridEngineFlag.mjs';
import {continuityRecordIssue, UNKNOWN_CONTINUITY} from './indiaContinuityRecord.mjs';
import IndiaProductDdiEvidence110 from './IndiaProductDdiEvidence110.jsx';
import {buildIndiaSwitchManagement107, requiresSupexaLastSourceConfirmation} from './indiaSwitchManagement107.mjs';
import { indiaCivilDate } from './indiaSwitchClock.mjs';
import {indiaPackModes,indiaDocumentaryProduct,indiaDocumentaryOptions} from './indiaProductSelection.mjs';
import IndiaBayerXareltoPanel from './IndiaBayerXareltoPanel.jsx';
import { isVascularXareltoRule } from '../clinicalRules/xareltoVascularPlan.js';
import { supportsOralToOralPlan, supportsWarfarinToNoacPlan, supportsParenteralToNoacPlan, isActiveVtePlan } from './warfarinToNoacPlanReview.js';
import { canonicalSwitchAgent, getAdditionalSwitchCriterion, isIndiaFondaparinuxCriterion } from './switchingLabelCriteria.js';
import { gateSwitchingDoseCandidate, integrateSwitchingReview } from "./integratedSwitchingReview.js";
import { normalizeSwitchPlanRegion, requiresSourceSwitchPresentation, buildSubmittedSwitchPlan } from './switchPlanPresentation.mjs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { initialSwitchSelection, switchingIntentAgrees } from './assessmentStageConsistency.mjs';
import { makeReviewInputBinding } from './reviewInputBinding.mjs';
import { renalContinuationSelectionFlags } from './renalContinuationSelection.mjs';
import { pendingMedicationEntryIssue } from './pendingMedicationEntry.mjs';
import './MedicationDetails.css';
import './MedicationDetailsProfessional.css';
import { analyzeNoacInteractions, mergeNoacAlerts } from './medicationInteractionChecker';
import { evaluateAnticoagulantSwitch } from './anticoagulantSwitchRules';
import { resolveSwitchingSourceProfile } from './switchingSourceProfileGate';
import switchingLabelEvidenceMatrix from '../clinicalRules/switching-label-evidence-matrix.json';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine';
import IndiaIngredientReferencePanel from './IndiaIngredientReferencePanel.jsx';
import IndiaDoseOutcomePanel from './IndiaDoseOutcomePanel.jsx';
import { indiaProductEvidenceOnlyDdiHold, indiaProductEvidenceHoldMessage } from './indiaDoseOutcome.mjs';
import { INDIA_HOSPITAL_FORMULARY } from '../clinicalRules/indiaHospitalFormulary';
import { countUnresolvedMedicationEntries, getEffectiveMedicationReconciliationStatus } from './medicationReconciliation';
import { API_BASE_URL } from '../config/api';
import { apiFetch } from '../utils/apiClient';

// Local calendar date captured when this module loads.
const LOCAL_TODAY = (() => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
})();
// Module-scoped so the same clinical DDI classification is used by the
// memoized merge and by the separate non-DDI flags panel.
// Avoid redeclaring it inside a callback: the JSX below must see this binding.
const rivaroxabanDdiCodes = new Set([
  'STRONG_PGP_CYP3A_INHIBITOR',
  'STRONG_INDUCER'
]);

// Convert internal clinical rule identifiers into readable headings.
function formatRivaroxabanRuleTitle(code) {
  const titles = {
    US_NVAF_RENAL_DOSE_CRITERION:
      'US NVAF – Renal Dose Review',

    NO_KNOWN_CHRONIC_LIVER_DISEASE_REPORTED:
      'No Known Chronic Liver Disease Reported',

    CHILD_PUGH_NOT_RECORDED:
      'Child-Pugh Assessment Not Recorded',

    ACTIVE_BLEEDING_STATUS_UNCONFIRMED:
      'Active Bleeding Status Needs Confirmation',

    CRCL_MISSING:
      'Renal Function Assessment Missing',

    CRCL_INVALID:
      'Invalid Creatinine Clearance Value',

    CHILD_PUGH_B_OR_C:
      'Child-Pugh Class B or C – Clinical Review Required',

    REGION_REQUIRED:
      'Regulatory Region Required',

    INDICATION_REQUIRED:
      'Clinical Indication Required',

    LVT_NOT_IN_LABEL_SCOPE:
      'LVT – Specialist Review Required'
  };

  if (!code) return 'Clinical Rule Review';

  if (titles[code]) return titles[code];

  return String(code)
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, char => char.toUpperCase());
}

// Convert internal workflow/status identifiers into clear patient-facing language.
function formatClinicalLabel(value) {
  if (!value) return 'Clinical review';
  const text = String(value);
  if (!text.includes('_')) return text;
  return text
    .replace(/_+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, character => character.toUpperCase());
}

function formatClinicalStatus(value) {
  const statuses = {
    BLOCK_AND_CLINICIAN_REVIEW: 'Clinician review required — a blocking concern was identified',
    MANUAL_REVIEW_REQUIRED: 'Manual clinical review required',
    REVIEW_REQUIRED: 'Clinical review required',
    ASSESSMENT_ALLOWED: 'Assessment may proceed to clinician review'
  };
  if (!value) return 'Status not available';
  if (statuses[value]) return statuses[value];
  return String(value)
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, character => character.toUpperCase());
}

function formatClinicalSeverity(value) {
  const severity = String(value || 'REVIEW').trim().toUpperCase();
  if (['BLOCK', 'CRITICAL', 'HIGH'].includes(severity)) return 'HIGH PRIORITY';
  if (['WARNING', 'REVIEW'].includes(severity)) return 'REVIEW';
  if (severity === 'INFO') return 'INFORMATION';
  return formatClinicalStatus(severity);
}

function getClinicalAlertClass(value) {
  const severity = String(value || 'REVIEW').trim().toUpperCase();
  if (['BLOCK', 'CRITICAL', 'HIGH'].includes(severity)) return 'md-alert-high';
  if (['WARNING'].includes(severity)) return 'md-alert-warning';
  return 'md-alert-review';
}

function formatClinicalEvidence(value) {
  if (value === null || value === undefined || value === '') return '';

  const items = Array.isArray(value) ? value : [value];

  return items.map((item) => {
    if (item === null || item === undefined || item === '') return '';

    if (typeof item === 'string' || typeof item === 'number') {
      return String(item);
    }

    if (typeof item !== 'object') return '';

    const documentTitle =
      item.documentTitle ||
      item.title ||
      item.label ||
      item.reference ||
      item.sourceName;

    const fields = [];

    if (typeof documentTitle === 'string' && documentTitle.trim()) {
      fields.push(documentTitle.trim());
    }

    if (typeof item.region === 'string' && item.region.trim()) {
      fields.push(`Region: ${item.region.trim()}`);
    }

    if (typeof item.documentType === 'string' && item.documentType.trim()) {
      fields.push(
        `Document type: ${item.documentType.replace(/_/g, ' ')}`
      );
    }

    if (typeof item.section === 'string' && item.section.trim()) {
      fields.push(`Section: ${item.section.trim()}`);
    }

    if (item.version !== null && item.version !== undefined && item.version !== '') {
      fields.push(`Version: ${String(item.version)}`);
    }

    if (item.publicationDate) {
      fields.push(`Publication date: ${String(item.publicationDate)}`);
    }

    if (typeof item.verificationStatus === 'string' && item.verificationStatus.trim()) {
      const status = item.verificationStatus
        .replace(/_/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      fields.push(
        `Verification: ${status.charAt(0).toUpperCase()}${status.slice(1)}`
      );
    }

    return fields.length
      ? fields.join(' | ')
      : 'Evidence metadata available; source details require verification.';
  }).filter(Boolean).join(' ; ');
}
const ANTICOAGULANTS = [
  'None',
  'Warfarin',
  'Dabigatran',
  'Apixaban',
  'Rivaroxaban',
  'Edoxaban',
  'Unfractionated heparin (UFH)',
  'Low-molecular-weight heparin (LMWH)',
  'Fondaparinux',
  'Other'
];

const FREQUENCIES = [
  'Once daily',
  'Continuous infusion',
  'Twice daily',
  'Three times daily',
  'Every 12 hours',
  'Every 8 hours',
  'Every 24 hours',
  'As directed',
  'Other'
];

const EMPTY_MEDICATION = {
  name: '',
  dose: '',
  route: '',
  frequency: 'Once daily',
  duration: '',
  indication: '',
  category: 'Other',
  rxnormId: '',
  ingredients: [],
  ingredientResolutionStatus: '',
  dosageForms: [],
  source: 'Manual'
};

function MedicationDetails({
  patient = {},
  clinicalInfo: recordedClinicalInfo = {},
  laboratoryVitals = {},
  regulatoryRegion = '',
  initialData = {},
  onBack,
  onNext,
  onDoseCorrection,
  onDraftChange
}) {
  const [currentAnticoagulant, setCurrentAnticoagulant] = useState(
    initialData.currentAnticoagulant || 'None'
  );

  // Candidate NOAC under assessment is deliberately separate from current therapy
  // and from any planned switch. It is a screening target, never an order.
  const [noacUnderAssessment, setNoacUnderAssessment] = useState(() => {
    const saved = initialData.noacUnderAssessment;
    if (['Apixaban', 'Dabigatran', 'Edoxaban', 'Rivaroxaban'].includes(saved)) return saved;
    if (['Apixaban', 'Dabigatran', 'Edoxaban', 'Rivaroxaban'].includes(initialData.newAnticoagulant) &&
        initialData.isSwitching === 'Yes') return initialData.newAnticoagulant;
    if (['Apixaban', 'Dabigatran', 'Edoxaban', 'Rivaroxaban'].includes(initialData.currentAnticoagulant)) return initialData.currentAnticoagulant;
    return '';
  });

  const indiaLesionFieldMissing = normalizeSwitchPlanRegion(regulatoryRegion) === 'INDIA' && noacUnderAssessment === 'Apixaban' && !['Yes', 'No', 'Unknown'].includes(recordedClinicalInfo?.majorBleedingLesion);
  const clinicalInfo = useMemo(() => indiaLesionFieldMissing ? {...recordedClinicalInfo, majorBleedingLesion:'Unknown'} : recordedClinicalInfo, [indiaLesionFieldMissing, recordedClinicalInfo]);

  const [currentDose, setCurrentDose] = useState(
    initialData.currentDose || ''
  );

  const [currentFrequency, setCurrentFrequency] = useState(
    initialData.currentFrequency || ''
  );

  const [lastDoseDate, setLastDoseDate] = useState(
    initialData.lastDoseDate || ''
  );

  const [lastDoseTime, setLastDoseTime] = useState(
    initialData.lastDoseTime || ''
  );

  const [isSwitching, setIsSwitching] = useState(() =>
    initialSwitchSelection(initialData, clinicalInfo)
  );

  const [newAnticoagulant, setNewAnticoagulant] = useState(
    initialData.newAnticoagulant || ''
  );

  const [switchReason, setSwitchReason] = useState(
    initialData.switchReason || ''
  );

  // Phase 10E: evidence-profile details are explicit clinician-entered
  // confirmations. They never create or authorise a transition instruction.
  const [switchProductName, setSwitchProductName] = useState(
    initialData.switchProductName || ''
  );
  const [switchProductPresentation, setSwitchProductPresentation] = useState(
    initialData.switchProductPresentation || ''
  );
  const [switchProductIdentityVerified, setSwitchProductIdentityVerified] = useState(
    initialData.switchProductIdentityVerified === true
  );
  const [switchSourceRevisionVerified, setSwitchSourceRevisionVerified] = useState(
    initialData.switchSourceRevisionVerified === true
  );
  const [switchIndicationMappingVerified, setSwitchIndicationMappingVerified] = useState(
    initialData.switchIndicationMappingVerified === true
  );

  const [switchDate, setSwitchDate] = useState(
    initialData.switchDate || ''
  );

  const [switchTime, setSwitchTime] = useState(
    initialData.switchTime || ''
  );

  const [inr, setInr] = useState(initialData.inr || '');

  const [inrDate, setInrDate] = useState(initialData.inrDate || '');

  const [medications, setMedications] = useState(
    Array.isArray(initialData.medications) ? initialData.medications : []
  );

  // Reconciliation is an explicit clinician-confirmed workflow state.
  // An empty medication array is never interpreted as confirmation that
  // the patient takes no concomitant medicines.
  const [medicationReconciliationStatus, setMedicationReconciliationStatus] =
    useState(initialData.medicationReconciliationStatus || 'NOT_PERFORMED');

  const [medicationEntry, setMedicationEntry] = useState(() => ({
    ...EMPTY_MEDICATION,
    ...(initialData.medicationEntry || {})
  }));
  // RxNorm medicine autocomplete state
  const selectionGeneration = useRef(0);
  const [drugSearchResults, setDrugSearchResults] = useState([]);
  const [drugSearchLoading, setDrugSearchLoading] = useState(false);
  const [drugSearchError, setDrugSearchError] = useState('');
  const [selectedRxNormId, setSelectedRxNormId] = useState(
    initialData.medicationEntry?.rxnormId || ''
  );
  const [selectedDrugDetails, setSelectedDrugDetails] = useState(
    initialData.medicationEntry?.source === 'RxNorm'
      ? initialData.medicationEntry
      : null
  );
  const [adherence, setAdherence] = useState(
    initialData.adherence || 'Unknown'
  );

  const [missedDoses, setMissedDoses] = useState(
    initialData.missedDoses || 'Unknown'
  );

  const [otherMedicationNotes, setOtherMedicationNotes] = useState(
    initialData.otherMedicationNotes || ''
  );

  // Explicit confirmations required by selected product-information pathways.
  const [apixabanProfile, setApixabanProfile] = useState(initialData.apixabanProfile || '');
  const [indiaProductVerification, setIndiaProductVerification] = useState(null);
  const [indiaContinuityRecord, setIndiaContinuityRecord] = useState(() => initialData.indiaContinuityRecord ?? null);
  const [indiaPackMode, setIndiaPackMode] = useState(indiaPackModes.includes(initialData.indiaPackMode) ? initialData.indiaPackMode : '');
  const [pradaxaVerification, setPradaxaVerification] = useState({});
  const [severeHypersensitivity, setSevereHypersensitivity] = useState(initialData.severeHypersensitivity || 'Unknown');
  const [hepaticCoagulopathy, setHepaticCoagulopathy] = useState(initialData.hepaticCoagulopathy || 'Unknown');
  const [triplePositiveAPS, setTriplePositiveAPS] = useState(initialData.triplePositiveAPS || 'Unknown');
  const [breastfeeding, setBreastfeeding] = useState(initialData.breastfeeding || 'Unknown');
  // Tie the selected Apixaban source profile to the active jurisdiction.
  // Initial region is captured to preserve a profile restored from an existing draft.
  const normalizedRegulatoryRegion = normalizeSwitchPlanRegion(regulatoryRegion);
  const [indiaReviewClock, setIndiaReviewClock] = useState(() => Date.now());
  useEffect(() => {
    if (normalizedRegulatoryRegion !== 'INDIA' || isSwitching !== 'Yes') return undefined;
    const refresh = () => setIndiaReviewClock(Date.now());
    const initialRefresh = setTimeout(refresh, 0);
    const timer = setInterval(refresh, 15000);
    return () => { clearTimeout(initialRefresh); clearInterval(timer); };
  }, [normalizedRegulatoryRegion, isSwitching]);
  const reviewToday = normalizedRegulatoryRegion === 'INDIA' ? indiaCivilDate(indiaReviewClock) : LOCAL_TODAY;


  const previousApixabanRegionRef = useRef(normalizedRegulatoryRegion);
  const persistedApixabanProfile =
    normalizedRegulatoryRegion === 'INDIA' ? apixabanProfile : '';

  useEffect(() => {
    if (previousApixabanRegionRef.current !== normalizedRegulatoryRegion) {
      previousApixabanRegionRef.current = normalizedRegulatoryRegion;
      setApixabanProfile('');
      setIndiaPackMode('');
      setIndiaProductVerification(null);
    }
  }, [normalizedRegulatoryRegion]);

  const [error, setError] = useState('');

  // Search RxNorm as the user types. The debounce and AbortController
  // prevent stale requests from replacing newer search results.
  useEffect(() => {
    const query = String(medicationEntry.name || '').trim();

    if (selectedRxNormId) {
      return undefined;
    }

    if (query.length < 2) {
      return undefined;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(async () => {
      setDrugSearchLoading(true);
      setDrugSearchError('');

      try {
        const response = await apiFetch(
          `${API_BASE_URL}/drugs/search?q=${encodeURIComponent(query)}`,
          {
            signal: controller.signal,
          }
        );
        const data = await response.json();

        if (!response.ok || !data?.success) {
          throw new Error(data?.message || 'Medicine search failed.');
        }

        if (!controller.signal.aborted) {
          setDrugSearchResults(Array.isArray(data.results) ? data.results : []);
        }
      } catch (searchError) {
        if (searchError.name !== 'AbortError' && !controller.signal.aborted) {
          setDrugSearchResults([]);
          setDrugSearchError(
            searchError.message || 'Unable to search the medicine catalogue.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setDrugSearchLoading(false);
        }
      }
    }, 350);

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [medicationEntry.name, selectedRxNormId]);

  const isWarfarin = currentAnticoagulant === 'Warfarin';

  const isCurrentAnticoagulantSelected =
    currentAnticoagulant !== 'None' &&
    currentAnticoagulant !== '';

  const isNewAnticoagulantSelected =
    newAnticoagulant !== '' &&
    newAnticoagulant !== 'None';

  // Phase 10E: evidence readiness is evaluated separately from the
  // existing clinical switching evaluator. It cannot approve a transition.
  const currentSwitchAgent = canonicalSwitchAgent(currentAnticoagulant);
  const additionalSwitch = getAdditionalSwitchCriterion(normalizedRegulatoryRegion, currentSwitchAgent, newAnticoagulant);
  const lixianaReview = normalizedRegulatoryRegion === 'EU' && newAnticoagulant === 'Edoxaban';
  const [verifiedUfhStopKey, setVerifiedUfhStopKey] = useState(null);
  const reviewsInfusionStop = isSwitching === 'Yes' && currentSwitchAgent === 'UFH' &&
    (lixianaReview || additionalSwitch?.mode.startsWith('stop'));
  const plansSimultaneousUfhStop = additionalSwitch?.mode === 'stop0';
  const ufhStopBaseKey = reviewsInfusionStop ? JSON.stringify([
    newAnticoagulant, regulatoryRegion, lastDoseDate, lastDoseTime, switchProductName, switchProductPresentation
  ]) : null;
  const ufhGuidanceReview = additionalSwitch?.id === 'IN_EXPERT_UFH_TO_API';
  const ufhStopKey = ufhStopBaseKey !== null && ufhGuidanceReview
    ? JSON.stringify([ufhStopBaseKey, currentDose, currentFrequency, patient, clinicalInfo, laboratoryVitals, medications, medicationReconciliationStatus, switchDate, switchTime]) : ufhStopBaseKey;
  const ufhInfusionStopConfirmed = ufhStopKey !== null && verifiedUfhStopKey === ufhStopKey;

  const [scheduledSourceDate, setScheduledSourceDate] = useState(initialData.scheduledSourceDate || '');
  const [scheduledSourceTime, setScheduledSourceTime] = useState(initialData.scheduledSourceTime || '');
  const [verifiedScheduleKey, setVerifiedScheduleKey] = useState(null);
  const reviewsSchedule = isSwitching === 'Yes' && (additionalSwitch?.mode.startsWith('next') ||
    (lixianaReview && ['Apixaban', 'Dabigatran', 'Rivaroxaban', 'LMWH'].includes(currentSwitchAgent)));
  const baseScheduleKey = reviewsSchedule ? JSON.stringify([
    currentSwitchAgent, newAnticoagulant, regulatoryRegion, lastDoseDate, lastDoseTime,
    scheduledSourceDate, scheduledSourceTime, switchProductName, switchProductPresentation
  ]) : null;
  // Keep the original confirmation key and separately bind fondaparinux context.
  const oralGuidanceReview = additionalSwitch?.id.startsWith('IN_EXPERT_ORAL_') === true;
  const afogatranFondaReview = ['IN_AFOGATRAN_FROM_FONDA','IN_AFOGATRAN_TO_FONDA'].includes(additionalSwitch?.id);
  const scheduleKey = baseScheduleKey !== null && (oralGuidanceReview || afogatranFondaReview)
    ? JSON.stringify([baseScheduleKey, currentDose, currentFrequency, patient, clinicalInfo, laboratoryVitals, medications, medicationReconciliationStatus, switchDate, switchTime])
    : baseScheduleKey !== null && (isIndiaFondaparinuxCriterion(additionalSwitch) || additionalSwitch?.id.startsWith('IN_SUPEXA_'))
    ? JSON.stringify([baseScheduleKey, currentDose, currentFrequency, laboratoryVitals?.crcl])
    : baseScheduleKey;
  const confirmedSourceSchedule = scheduleKey !== null && verifiedScheduleKey === scheduleKey;
  const [verifiedLastSourceKey, setVerifiedLastSourceKey] = useState(null);
  const supexaLastSourceReview = requiresSupexaLastSourceConfirmation({criterionId:additionalSwitch?.id,indication:clinicalInfo?.indication,productName:switchProductName,isSwitching});
  const reviewsLastSourceDose = isSwitching === 'Yes' &&
    (['minimum720', 'renalMinimum'].includes(additionalSwitch?.mode)||supexaLastSourceReview);
  const lastSourceBaseKey = reviewsLastSourceDose ? JSON.stringify([
    currentSwitchAgent, newAnticoagulant, regulatoryRegion, lastDoseDate, lastDoseTime,
    switchProductName, switchProductPresentation, laboratoryVitals?.crcl
  ]) : null;
  const lastSourceKey = lastSourceBaseKey !== null && (afogatranFondaReview||supexaLastSourceReview)
    ? JSON.stringify([lastSourceBaseKey, currentDose, currentFrequency, patient, clinicalInfo, laboratoryVitals, medications, medicationReconciliationStatus, switchDate, switchTime]) : lastSourceBaseKey;
  const confirmedLastSourceDose = lastSourceKey !== null && verifiedLastSourceKey === lastSourceKey;

  const switchingSourceProfile = useMemo(() => (
    isSwitching === 'Yes'
      ? resolveSwitchingSourceProfile({
          region: regulatoryRegion,
          currentAnticoagulant,
          newAnticoagulant,
          indication:
            clinicalInfo?.indication ||
            clinicalInfo?.primaryIndication ||
            clinicalInfo?.condition,
          productName: switchProductName,
          productPresentation: switchProductPresentation,
          productIdentityVerified:
            switchProductIdentityVerified &&
            Boolean(switchProductName.trim()) &&
            Boolean(switchProductPresentation.trim()),
          sourceRevisionVerified: switchSourceRevisionVerified,
          indicationMappingVerified: switchIndicationMappingVerified
        }, switchingLabelEvidenceMatrix)
      : null
  ), [
    isSwitching, regulatoryRegion, currentAnticoagulant, newAnticoagulant,
    clinicalInfo?.indication, clinicalInfo?.primaryIndication,
    clinicalInfo?.condition, switchProductIdentityVerified,
    switchProductName, switchProductPresentation,
    switchSourceRevisionVerified, switchIndicationMappingVerified
  ]);

  const reviewingWarfarinPlan = isSwitching === 'Yes' && additionalSwitch?.mode.startsWith('warfarin');
  const warfarinMode = reviewingWarfarinPlan ? additionalSwitch.mode : '';
  const [warfarinPlanInputs, setWarfarinPlanInputs] = useState(() => initialData.warfarinPlanInputs || {});
  const [verifiedWarfarinPlanKey, setVerifiedWarfarinPlanKey] = useState(null);
  const warfarinPlanKey = reviewingWarfarinPlan && switchingSourceProfile?.evidenceReady === true ? JSON.stringify([
    additionalSwitch.id, switchingSourceProfile.indication, currentDose, currentFrequency, switchProductName,
    switchProductPresentation, lastDoseDate, lastDoseTime, switchDate, switchTime,
    laboratoryVitals?.crcl, ...(normalizedRegulatoryRegion==='INDIA' ? [laboratoryVitals?.renalFunctionStability, laboratoryVitals?.renalReplacementStatus] : []), warfarinPlanInputs
  ]) : null;
  const warfarinPlanConfirmed = warfarinPlanKey !== null && verifiedWarfarinPlanKey === warfarinPlanKey;
  const edoxabanWarfarinOptions = reviewingWarfarinPlan && additionalSwitch.from.includes('Edoxaban');
  const indiaParenteralOnly = edoxabanWarfarinOptions && normalizedRegulatoryRegion === 'INDIA';
  const checksOralOverlap = edoxabanWarfarinOptions && !indiaParenteralOnly && warfarinPlanInputs.edoxabanOption === 'oral';
  const checksEliquisBridge = reviewingWarfarinPlan && additionalSwitch.id === 'US_ELIQUIS_TO_VKA_BRIDGE';
  const offersBridgeCessation = (edoxabanWarfarinOptions || checksEliquisBridge) && !checksOralOverlap;
  const checksBridgeCessation = offersBridgeCessation && warfarinPlanInputs.bridgeCheckpoint === 'cessation';
  const updateWarfarinPlanField = (field, value) => {
    setVerifiedWarfarinPlanKey(null);
    setWarfarinPlanInputs(previous => ({ ...previous, [field]: value }));
  };
  const warfarinPlanFields = [
    ...(warfarinMode === 'warfarinRenal' ? [] : [['nextAt', 'Next scheduled source dose']]),
    ...(checksBridgeCessation ? [['bridgeAt', 'Actual parenteral anticoagulant start'],
      ['inrAt', 'INR collection after bridge and warfarin initiation'], ['inr', 'Measured INR'],
      ['stopAt', 'Proposed parenteral anticoagulant cessation'], ['followupAt', 'Planned INR check after bridge cessation'],
      ...(checksEliquisBridge ? [['bridgeInrMinimum', 'Clinician-approved minimum INR'], ['bridgeInrMaximum', 'Clinician-approved maximum INR']] : [])]
      : warfarinMode === 'warfarinBridge' && !checksOralOverlap ? [['bridgeAt', 'Proposed parenteral anticoagulant start']]
      : [['stopAt', 'Proposed source discontinuation']]),
    ...(checksOralOverlap ? [['overlapAt', 'Reduced edoxaban start'], ['overlapDose', 'Submitted daily edoxaban dose (mg)']] : []),
    ...(checksOralOverlap || ['warfarinEliquis', 'warfarinXarelto'].includes(warfarinMode)
      ? [['inrAt', 'Pre-dose INR collection date and time'], ['inr', 'Measured pre-dose INR']] : []),
    ...(['warfarinRenal', 'warfarinXarelto'].includes(warfarinMode)
      ? [['followupAt', 'Planned INR check after source discontinuation']] : [])
  ];

  const submittedPlanIndication = clinicalInfo?.indication || clinicalInfo?.primaryIndication || clinicalInfo?.condition;
  const verifiesOralPlan = isSwitching === 'Yes' &&
    supportsOralToOralPlan(normalizedRegulatoryRegion, currentSwitchAgent, canonicalSwitchAgent(newAnticoagulant), submittedPlanIndication);
  const verifiesParenteralPlan = isSwitching === 'Yes' &&
    supportsParenteralToNoacPlan(normalizedRegulatoryRegion, currentSwitchAgent, canonicalSwitchAgent(newAnticoagulant), submittedPlanIndication);
  const verifiesSubmittedPlan = verifiesOralPlan || verifiesParenteralPlan || (isSwitching === 'Yes' && currentSwitchAgent === 'Warfarin' &&
    supportsWarfarinToNoacPlan(normalizedRegulatoryRegion, canonicalSwitchAgent(newAnticoagulant), submittedPlanIndication));
  const verifiesSourcePresentation = requiresSourceSwitchPresentation({
    isSwitching, region: regulatoryRegion, currentAnticoagulant, target: newAnticoagulant, indication: submittedPlanIndication
  });
  const [submittedPlanInputs, setSubmittedPlanInputs] = useState(() => ({...initialData.submittedPlanInputs, ...(initialData.switch107InrTime && !initialData.submittedPlanInputs?.inrTime ? {inrTime: initialData.switch107InrTime} : {})}));
  const [verifiedSubmittedPlanKey, setVerifiedSubmittedPlanKey] = useState(null);
  const submittedPlanKey = verifiesSubmittedPlan && switchingSourceProfile?.evidenceReady ? JSON.stringify([
    switchingSourceProfile, currentDose, currentFrequency, lastDoseDate, lastDoseTime, inr, inrDate,
    switchDate, switchTime, scheduledSourceDate, scheduledSourceTime, switchProductName, switchProductPresentation, submittedPlanInputs,
    patient, clinicalInfo, laboratoryVitals, medications, medicationReconciliationStatus,
    severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS, breastfeeding
  ]) : null;
  const submittedPlanConfirmed = submittedPlanKey !== null && submittedPlanKey === verifiedSubmittedPlanKey;

  const rawSwitchingReview = useMemo(() => (
    isSwitching === 'Yes'
      ? evaluateAnticoagulantSwitch({
          currentAnticoagulant,
          newAnticoagulant,
          region: regulatoryRegion,
          sourceProfile: switchingSourceProfile,
          ufhInfusionStopConfirmed, confirmedLastSourceDose,
          confirmedSourceSchedule, nextDoseDate: scheduledSourceDate, nextDoseTime: scheduledSourceTime,
          indication:
            clinicalInfo?.indication ||
            clinicalInfo?.primaryIndication ||
            clinicalInfo?.condition,
          warfarinPlan: { ...warfarinPlanInputs, currentEdoxabanDose: currentFrequency === 'Once daily' ? currentDose : null, confirmed: warfarinPlanConfirmed },
          indiaPlanContext: {
            oralGuidanceConfirmed: confirmedSourceSchedule, currentDose, currentFrequency,
            initialParenteralDays: clinicalInfo?.initialParenteralDays, treatmentPhase: clinicalInfo?.treatmentPhase,
            activeCancer: clinicalInfo?.activeCancer, activeMajorBleeding: clinicalInfo?.activeMajorBleeding,
            oxygenSaturation: clinicalInfo?.oxygenSaturation, sbp: patient?.sbp, heartRate: patient?.heartRate,
            currentSbp: laboratoryVitals?.systolic, currentHeartRate: laboratoryVitals?.heartRate,
            activeBleeding: laboratoryVitals?.activeBleeding, renalFunctionStability: laboratoryVitals?.renalFunctionStability,
            renalReplacementStatus: laboratoryVitals?.renalReplacementStatus
          },
          age: patient?.age,
          inr,
          inrDate,
          inrTime: submittedPlanInputs.inrTime, followUpDate: submittedPlanInputs.followUpDate, followUpTime: submittedPlanInputs.followUpTime,
          lastDoseDate,
          lastDoseTime,
          switchDate,
          switchTime,
          crcl: laboratoryVitals?.crcl,
          today: reviewToday,
          ...(normalizedRegulatoryRegion === 'INDIA' ? { now: indiaReviewClock } : {})
        })
      : null
  ), [
    isSwitching, currentAnticoagulant, newAnticoagulant,
    regulatoryRegion, switchingSourceProfile, clinicalInfo?.indication,
    clinicalInfo?.primaryIndication, clinicalInfo?.condition,
    clinicalInfo?.initialParenteralDays, clinicalInfo?.treatmentPhase, clinicalInfo?.activeCancer,
    clinicalInfo?.activeMajorBleeding, clinicalInfo?.oxygenSaturation, patient?.sbp, patient?.heartRate,
    laboratoryVitals?.systolic, laboratoryVitals?.heartRate,
    laboratoryVitals?.activeBleeding, laboratoryVitals?.renalFunctionStability, laboratoryVitals?.renalReplacementStatus,
    patient?.age, inr, inrDate, lastDoseDate, lastDoseTime,
    switchDate, switchTime, laboratoryVitals?.crcl, ufhInfusionStopConfirmed, confirmedLastSourceDose,
    confirmedSourceSchedule, scheduledSourceDate, scheduledSourceTime, warfarinPlanInputs, warfarinPlanConfirmed, currentDose, currentFrequency, submittedPlanInputs, reviewToday, normalizedRegulatoryRegion, indiaReviewClock
  ]);

  // Only the explicitly selected candidate is screened. Current therapy
  // remains recorded independently and is never silently substituted.
  const anticoagulantForReview = noacUnderAssessment;
  const unresolvedMedicationCount = countUnresolvedMedicationEntries(medications);
  const repeatedRecords = repeatedMedicationRecords(medications);
  const effectiveMedicationReconciliationStatus =
    getEffectiveMedicationReconciliationStatus({
      selectedStatus: medicationReconciliationStatus,
      medications
    });

  const indiaProfile = normalizedRegulatoryRegion !== 'INDIA' || indiaPackMode !== 'exact' ? null
    : anticoagulantForReview === 'Apixaban' && apixabanProfile === 'PFIZER_INDIA_PI' ? 'PFIZER_INDIA_PI'
    : anticoagulantForReview === 'Rivaroxaban' ? 'RIVAXA' : null;
  const indiaAssessmentKey = indiaProfile ? JSON.stringify([
    indiaProfile, patient, clinicalInfo, laboratoryVitals, medications, effectiveMedicationReconciliationStatus,
    severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS, breastfeeding
  ]) : null;
  const confirmedIndiaProfile = indiaAssessmentKey && indiaProductVerification === indiaAssessmentKey ? indiaProfile : null;

const rawInteractionReview = useMemo(() => analyzeNoacInteractions({
  anticoagulant: anticoagulantForReview,
  medications,
  medicationReconciliationStatus: effectiveMedicationReconciliationStatus,
  crcl: laboratoryVitals?.crcl,
  indication: clinicalInfo?.indication || clinicalInfo?.primaryIndication || clinicalInfo?.condition,
  treatmentPhase: clinicalInfo?.treatmentPhase, priorVteTreatmentCompleted: clinicalInfo?.priorVteTreatmentCompleted, completedTreatmentMonths: clinicalInfo?.completedTreatmentMonths,
  regulatoryRegion,
  indiaProduct: confirmedIndiaProfile ? { profile: confirmedIndiaProfile, currentLabelAndAuthorizationConfirmed: true } : indiaDocumentaryProduct(indiaPackMode,anticoagulantForReview),
  anticoagulantDose:
    anticoagulantForReview === currentAnticoagulant ? currentDose : '',
  anticoagulantFrequency:
    anticoagulantForReview === currentAnticoagulant ? currentFrequency : ''
}), [
  anticoagulantForReview, medications, laboratoryVitals?.crcl,
  clinicalInfo?.indication, clinicalInfo?.primaryIndication,
  clinicalInfo?.condition, clinicalInfo?.treatmentPhase, clinicalInfo?.priorVteTreatmentCompleted, clinicalInfo?.completedTreatmentMonths, regulatoryRegion, currentAnticoagulant,
  currentDose, currentFrequency, effectiveMedicationReconciliationStatus, confirmedIndiaProfile, indiaPackMode
]);

// Defensive defaults: an incomplete checker response must never crash Step 4
// or be presented as proof that a combination is safe.
const baseInteractionReview = useMemo(() => ({
  ...rawInteractionReview,
  screeningStatus: ['NOT_RUN', 'INCOMPLETE', 'COMPLETED'].includes(rawInteractionReview?.screeningStatus)
    ? rawInteractionReview.screeningStatus
    : 'INCOMPLETE',
  screeningCompleted: rawInteractionReview?.screeningStatus === 'COMPLETED' &&
    rawInteractionReview?.screeningCompleted === true,
  alerts: Array.isArray(rawInteractionReview?.alerts)
    ? rawInteractionReview.alerts
    : [],
  disclaimer: rawInteractionReview?.disclaimer ||
    'Interaction screening is incomplete. Verify every medicine using an up-to-date interaction resource and the applicable product information.'
}), [rawInteractionReview]);

  // Single authoritative clinical-rule and dose-candidate evaluation pathway
  // for all four NOACs (Apixaban, Rivaroxaban, Dabigatran, Edoxaban).
  // `evaluateNoacDoseCandidate` invokes `evaluateNoacClinicalRules` once,
  // preserving all patient/clinical/lab/safety/medication fields consistently
  // and applying shared safety and interaction gates uniformly.
  const isRivaroxabanForReview =
    String(anticoagulantForReview || '').trim().toLowerCase() === 'rivaroxaban';

  const childPughCategory =
    laboratoryVitals?.childPugh?.category ||
    laboratoryVitals?.childPughCategory ||
    (typeof laboratoryVitals?.childPugh === 'string'
      ? laboratoryVitals.childPugh
      : '');

  const isEuPradaxa = normalizedRegulatoryRegion === 'EU' && anticoagulantForReview === 'Dabigatran';
  const isOrthoPradaxa = anticoagulantForReview === 'Dabigatran' &&
    ['USA', 'EU'].includes(normalizedRegulatoryRegion) && clinicalInfo?.indication === 'ORTHO_VTEP';
  const pradaxaAssessmentKey = isEuPradaxa || isOrthoPradaxa ? JSON.stringify([
    normalizedRegulatoryRegion, patient, clinicalInfo, laboratoryVitals, medications, effectiveMedicationReconciliationStatus,
    severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS, breastfeeding
  ]) : null;
  const pradaxaVerificationCurrent = pradaxaAssessmentKey !== null && pradaxaVerification.assessmentKey === pradaxaAssessmentKey;
  const euPradaxaCapsuleStrength = pradaxaVerificationCurrent ? pradaxaVerification.strength || '' : '';
  const orthopaedicPradaxaCapsuleStrength = isOrthoPradaxa ? euPradaxaCapsuleStrength : '';
  const orthopaedicPradaxaPlanConfirmed = isOrthoPradaxa && pradaxaVerificationCurrent && pradaxaVerification.clinicalReview === true;
  const euPradaxaClinicalReviewConfirmed = pradaxaVerificationCurrent && pradaxaVerification.clinicalReview === true;
  const pradaxaCrcl = Number(laboratoryVitals?.crcl);
  const pradaxaAge = Number(patient?.age);
  const euPradaxaGiCondition = pradaxaVerificationCurrent ? pradaxaVerification.giCondition || '' : '';
  const euPradaxaHighBleedingRiskConfirmed = isEuPradaxa && pradaxaVerificationCurrent && pradaxaVerification.highRisk === true;
  const canReviewIndividualizedPradaxa = isEuPradaxa && pradaxaCrcl >= 30 &&
    (pradaxaCrcl <= 50 || (pradaxaAge >= 75 && pradaxaAge < 80) || Boolean(euPradaxaGiCondition) || euPradaxaHighBleedingRiskConfirmed);
  const euPradaxaIndividualizedReviewConfirmed = canReviewIndividualizedPradaxa &&
    pradaxaVerificationCurrent && pradaxaVerification.individualized === true;
  const canReviewPradaxaVtePgp = isEuPradaxa && pradaxaCrcl > 50 && (pradaxaAge < 75 || pradaxaAge >= 80) &&
    ['DVT', 'PE', 'VTE', 'DVT_PE', 'EXTENDED_VTE'].includes(String(clinicalInfo?.indication || '').toUpperCase());
  const euPradaxaVtePgpReviewConfirmed = canReviewPradaxaVtePgp && pradaxaVerificationCurrent &&
    pradaxaVerification.vtePgp === true;
  const isOlderPradaxaVte = isEuPradaxa && Number(patient.age) >= 80 &&
    ['DVT', 'PE', 'VTE', 'DVT_PE', 'EXTENDED_VTE'].includes(String(clinicalInfo?.indication || '').toUpperCase());
  const euPradaxaOlderVteReviewConfirmed = isOlderPradaxaVte && pradaxaVerificationCurrent && pradaxaVerification.olderVte === true;

  const [rivaroxabanRenalSelection, setRivaroxabanRenalSelection] = useState(null);
  const canReviewRivaroxabanRenalContinuation = isRivaroxabanForReview &&
    (normalizedRegulatoryRegion === 'EU' || confirmedIndiaProfile === 'RIVAXA') &&
    ['DVT', 'PE'].includes(clinicalInfo?.indication) &&
    ['TREATMENT', 'CONTINUATION'].includes(clinicalInfo?.treatmentPhase) && Number(clinicalInfo?.rivaroxabanTreatmentDay) >= 22 &&
    Number(laboratoryVitals?.crcl) >= 15 && Number(laboratoryVitals?.crcl) < 50;
  const rivaroxabanRenalKey = canReviewRivaroxabanRenalContinuation ? JSON.stringify([
    normalizedRegulatoryRegion, patient, clinicalInfo, laboratoryVitals, medications,
    effectiveMedicationReconciliationStatus, severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS, breastfeeding
  ]) : null;
  const { rivaroxabanRenalContinuationConfirmed, rivaroxabanRenalStandardConfirmed } =
    renalContinuationSelectionFlags(rivaroxabanRenalKey, rivaroxabanRenalSelection);

  const [verifiedRegionalSevereKey, setVerifiedRegionalSevereKey] = useState(null);
  const regionalSevereKey = rivaroxabanRenalKey !== null && Number(laboratoryVitals?.crcl) < 30 ? rivaroxabanRenalKey : null;
  const rivaroxabanRegionalSevereContinuationConfirmed = regionalSevereKey !== null && verifiedRegionalSevereKey === regionalSevereKey;

  const [verifiedRegionalSevereInitialOrExtendedKey, setVerifiedRegionalSevereInitialOrExtendedKey] = useState(null);
  const rivaroxabanRegimenDay = Number(clinicalInfo?.rivaroxabanTreatmentDay);
  const severeRegionalInitial = ['INITIAL', 'TREATMENT'].includes(clinicalInfo?.treatmentPhase) &&
    Number.isSafeInteger(rivaroxabanRegimenDay) && rivaroxabanRegimenDay >= 1 && rivaroxabanRegimenDay <= 21;
  const severeRegionalStandardExtended = clinicalInfo?.treatmentPhase === 'EXTENDED' &&
    clinicalInfo?.extendedVteRecurrenceRisk === 'NOT_HIGH' && Number(clinicalInfo?.completedTreatmentMonths) >= 6;
  const regionalSevereInitialOrExtendedKey = isRivaroxabanForReview &&
    (normalizedRegulatoryRegion === 'EU' || confirmedIndiaProfile === 'RIVAXA') &&
    ['DVT', 'PE'].includes(clinicalInfo?.indication) && (severeRegionalInitial || severeRegionalStandardExtended) &&
    Number(laboratoryVitals?.crcl) >= 15 && Number(laboratoryVitals?.crcl) < 30 &&
    laboratoryVitals?.renalFunctionStability === 'STABLE' && laboratoryVitals?.renalReplacementStatus === 'NONE'
    ? JSON.stringify([normalizedRegulatoryRegion, confirmedIndiaProfile, patient, clinicalInfo, laboratoryVitals, medications,
      effectiveMedicationReconciliationStatus, severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS, breastfeeding]) : null;
  const rivaroxabanRegionalSevereInitialOrStandardExtended = regionalSevereInitialOrExtendedKey !== null &&
    verifiedRegionalSevereInitialOrExtendedKey === regionalSevereInitialOrExtendedKey;

  const [verifiedUsRivaroxabanSevereKey, setVerifiedUsRivaroxabanSevereKey] = useState(null);
  const usRivaroxabanSevereKey = isRivaroxabanForReview && normalizedRegulatoryRegion === 'USA' &&
    ['DVT', 'PE'].includes(clinicalInfo?.indication) && Number(laboratoryVitals?.crcl) >= 15 && Number(laboratoryVitals?.crcl) < 30
    ? JSON.stringify([patient,clinicalInfo,laboratoryVitals,medications,effectiveMedicationReconciliationStatus,
      severeHypersensitivity,hepaticCoagulopathy,triplePositiveAPS,breastfeeding]) : null;
  const usRivaroxabanVteSevereRenalConfirmed = usRivaroxabanSevereKey !== null && verifiedUsRivaroxabanSevereKey === usRivaroxabanSevereKey;

  const [verifiedNvafRivaroxabanSevereKey, setVerifiedNvafRivaroxabanSevereKey] = useState(null);
  const nvafRivaroxabanSevereKey = isRivaroxabanForReview && ['USA', 'EU'].includes(normalizedRegulatoryRegion) &&
    clinicalInfo?.indication === 'NVAF' && Number(laboratoryVitals?.crcl) >= 15 && Number(laboratoryVitals?.crcl) < 30 &&
    laboratoryVitals?.renalFunctionStability === 'STABLE' && laboratoryVitals?.renalReplacementStatus === 'NONE'
    ? JSON.stringify([normalizedRegulatoryRegion, patient, clinicalInfo, laboratoryVitals, medications,
      effectiveMedicationReconciliationStatus, severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS, breastfeeding]) : null;
  const rivaroxabanNvafSevereRenalConfirmed = nvafRivaroxabanSevereKey !== null &&
    verifiedNvafRivaroxabanSevereKey === nvafRivaroxabanSevereKey;

  const [verifiedUsVascularOrOrthoSevereKey, setVerifiedUsVascularOrOrthoSevereKey] = useState(null);
  const usVascularOrOrthoSevereKey = isRivaroxabanForReview && normalizedRegulatoryRegion === 'USA' &&
    ['CAD', 'PAD', 'ORTHO_VTEP'].includes(clinicalInfo?.indication) &&
    Number(laboratoryVitals?.crcl) >= 15 && Number(laboratoryVitals?.crcl) < 30 &&
    laboratoryVitals?.renalFunctionStability === 'STABLE' && laboratoryVitals?.renalReplacementStatus === 'NONE'
    ? JSON.stringify([patient, clinicalInfo, laboratoryVitals, medications, effectiveMedicationReconciliationStatus,
      severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS, breastfeeding]) : null;
  const usRivaroxabanVascularOrOrthoSevereRenalConfirmed = usVascularOrOrthoSevereKey !== null &&
    verifiedUsVascularOrOrthoSevereKey === usVascularOrOrthoSevereKey;

  const [verifiedRegionalOrthoSevereKey, setVerifiedRegionalOrthoSevereKey] = useState(null);
  const regionalOrthoSevereKey = isRivaroxabanForReview &&
    (normalizedRegulatoryRegion === 'EU' || confirmedIndiaProfile === 'RIVAXA') &&
    clinicalInfo?.indication === 'ORTHO_VTEP' &&
    Number(laboratoryVitals?.crcl) >= 15 && Number(laboratoryVitals?.crcl) < 30 &&
    laboratoryVitals?.renalFunctionStability === 'STABLE' && laboratoryVitals?.renalReplacementStatus === 'NONE'
    ? JSON.stringify([normalizedRegulatoryRegion, confirmedIndiaProfile, patient, clinicalInfo, laboratoryVitals,
      medications, effectiveMedicationReconciliationStatus, severeHypersensitivity, hepaticCoagulopathy,
      triplePositiveAPS, breastfeeding]) : null;
  const rivaroxabanRegionalOrthoSevereRenalConfirmed = regionalOrthoSevereKey !== null &&
    verifiedRegionalOrthoSevereKey === regionalOrthoSevereKey;

  const [verifiedApixabanRenalKey, setVerifiedApixabanRenalKey] = useState(null);
  const apixabanIndication = clinicalInfo?.indication;
  const canReviewApixabanRenal = anticoagulantForReview === 'Apixaban' &&
    Number(laboratoryVitals?.crcl) >= 15 && Number(laboratoryVitals?.crcl) < 30 &&
    ((normalizedRegulatoryRegion === 'USA' && apixabanIndication === 'ORTHO_VTEP') ||
     (normalizedRegulatoryRegion === 'EU' && ['DVT', 'PE', 'EXTENDED_VTE', 'ORTHO_VTEP'].includes(apixabanIndication)) ||
     (confirmedIndiaProfile === 'PFIZER_INDIA_PI' && ['NVAF', 'DVT', 'PE', 'EXTENDED_VTE', 'ORTHO_VTEP'].includes(apixabanIndication)));
  const apixabanRenalKey = canReviewApixabanRenal ? JSON.stringify([
    normalizedRegulatoryRegion, confirmedIndiaProfile, patient, clinicalInfo, laboratoryVitals, medications,
    effectiveMedicationReconciliationStatus, severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS, breastfeeding
  ]) : null;
  const apixabanSevereRenalConfirmed = apixabanRenalKey !== null && verifiedApixabanRenalKey === apixabanRenalKey;

  const [verifiedApixabanAdjustmentKey, setVerifiedApixabanAdjustmentKey] = useState(null);
  const isInitialApixabanVte = ['DVT', 'PE'].includes(clinicalInfo?.indication) &&
    ['TREATMENT', 'INITIAL'].includes(clinicalInfo?.treatmentPhase) &&
    Number.isInteger(Number(clinicalInfo?.apixabanTreatmentDay)) &&
    Number(clinicalInfo?.apixabanTreatmentDay) >= 1 && Number(clinicalInfo?.apixabanTreatmentDay) <= 7;
  const isContinuationApixabanVte = ['DVT', 'PE'].includes(clinicalInfo?.indication) &&
    ['TREATMENT', 'CONTINUATION'].includes(clinicalInfo?.treatmentPhase) &&
    Number.isSafeInteger(Number(clinicalInfo?.apixabanTreatmentDay)) && Number(clinicalInfo?.apixabanTreatmentDay) >= 8;
  const canReviewApixabanAdjustment = normalizedRegulatoryRegion === 'USA' &&
    isSwitching !== 'Yes' && anticoagulantForReview === 'Apixaban' && currentAnticoagulant === 'Apixaban' &&
    (isInitialApixabanVte ? /^10(?:\s*mg)?$/i : /^5(?:\s*mg)?$/i).test(String(currentDose).trim()) &&
    currentFrequency === 'Twice daily' && (isInitialApixabanVte || isContinuationApixabanVte || String(clinicalInfo?.indication || '').toUpperCase() === 'NVAF') &&
    effectiveMedicationReconciliationStatus === 'COMPLETE' && rawInteractionReview.screeningCompleted === true &&
    rawInteractionReview.alerts?.filter(alert => alert.labelDisposition === 'REVIEW_LABEL_DOSE_REDUCTION').length === 1 &&
    rawInteractionReview.alerts.every(alert => alert.labelDisposition === 'REVIEW_LABEL_DOSE_REDUCTION' ||
      alert.code === 'ELIQUIS_LABEL_STUDIED_CO_MEDICINE');
  const apixabanAdjustmentKey = canReviewApixabanAdjustment ? JSON.stringify([
    patient, clinicalInfo, laboratoryVitals, medications, currentDose, currentFrequency,
    severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS, breastfeeding
  ]) : null;
  const usApixabanUnadjustedRegimenConfirmed = apixabanAdjustmentKey !== null &&
    verifiedApixabanAdjustmentKey === apixabanAdjustmentKey;

  const [verifiedRivaroxabanExtendedKey, setVerifiedRivaroxabanExtendedKey] = useState(null);
  const extendedCrcl = Number(laboratoryVitals?.crcl);
  const moderateExtendedRenalContext = extendedCrcl >= 30 && extendedCrcl < 50 &&
    laboratoryVitals?.renalFunctionStability === 'STABLE' && laboratoryVitals?.renalReplacementStatus === 'NONE';
  const canReviewRivaroxabanExtended = isRivaroxabanForReview &&
    (normalizedRegulatoryRegion === 'EU' || confirmedIndiaProfile === 'RIVAXA') &&
    ['DVT', 'PE'].includes(clinicalInfo?.indication) &&
    clinicalInfo?.treatmentPhase === 'EXTENDED' && clinicalInfo?.extendedVteRecurrenceRisk === 'HIGH' &&
    Number(clinicalInfo?.completedTreatmentMonths) >= 6 && (extendedCrcl >= 50 || moderateExtendedRenalContext);
  const rivaroxabanExtendedKey = canReviewRivaroxabanExtended ? JSON.stringify([
    normalizedRegulatoryRegion, patient, clinicalInfo, laboratoryVitals, medications,
    effectiveMedicationReconciliationStatus, severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS, breastfeeding
  ]) : null;
  const rivaroxabanExtendedHighRiskSelected = rivaroxabanExtendedKey !== null &&
    verifiedRivaroxabanExtendedKey === rivaroxabanExtendedKey;
  const rivaroxabanExtendedModerateRiskBalanced = moderateExtendedRenalContext && rivaroxabanExtendedHighRiskSelected;

  const [verifiedEdoxabanPgpKey, setVerifiedEdoxabanPgpKey] = useState(null);
  const canReviewEdoxabanPgp = anticoagulantForReview === 'Edoxaban' && ['USA', 'EU'].includes(normalizedRegulatoryRegion) &&
    effectiveMedicationReconciliationStatus === 'COMPLETE' && medications.length === 1 &&
    baseInteractionReview.alerts.some(alert => ['EDOXABAN_PGP_INHIBITOR', 'EDOXABAN_US_VTE_CLARITHROMYCIN_REVIEW'].includes(alert.code));
  const edoxabanPgpKey = canReviewEdoxabanPgp
    ? JSON.stringify([normalizedRegulatoryRegion, clinicalInfo, medications, laboratoryVitals, patient]) : null;
  const edoxabanPgpProductConfirmed = edoxabanPgpKey !== null && verifiedEdoxabanPgpKey === edoxabanPgpKey;

  const [verifiedSavaysaShortTermKey, setVerifiedSavaysaShortTermKey] = useState(null);
  const canReviewSavaysaShortTerm = canReviewEdoxabanPgp && normalizedRegulatoryRegion === 'USA' &&
    ['DVT', 'PE'].includes(clinicalInfo?.indication) && clinicalInfo?.treatmentPhase === 'TREATMENT' &&
    Number(laboratoryVitals?.crcl) >= 30 && baseInteractionReview.alerts.some(alert =>
      ['azithromycin', 'clarithromycin', 'erythromycin', 'itraconazole', 'ketoconazole'].includes(String(alert.medicine).toLowerCase()));
  const savaysaShortTermPgpConfirmed = canReviewSavaysaShortTerm && verifiedSavaysaShortTermKey === edoxabanPgpKey;

  const [verifiedPradaxaPgpKey, setVerifiedPradaxaPgpKey] = useState(null);
  const canReviewPradaxaPgp = anticoagulantForReview === 'Dabigatran' && normalizedRegulatoryRegion === 'USA' &&
    clinicalInfo?.indication === 'NVAF' && Number(laboratoryVitals?.crcl) > 30 && Number(laboratoryVitals?.crcl) <= 50 &&
    effectiveMedicationReconciliationStatus === 'COMPLETE' && medications.length === 1 &&
    baseInteractionReview.alerts.some(alert => alert.code === 'DABIGATRAN_PGP_INHIBITOR');
  const pradaxaPgpKey = canReviewPradaxaPgp
    ? JSON.stringify([clinicalInfo, medications, laboratoryVitals, patient]) : null;
  const usPradaxaPgpProductConfirmed = pradaxaPgpKey !== null && verifiedPradaxaPgpKey === pradaxaPgpKey;

  const unifiedEvaluation = useMemo(() => {
    if (!anticoagulantForReview) {
      return {
        ruleReview: null,
        doseCandidateReview: {
          status: 'MANUAL_REVIEW_REQUIRED',
          candidate: null,
          reason: 'Select a candidate NOAC before dose-candidate evaluation.',
          flags: [],
          requiresClinicianApproval: true,
          automatedPrescribing: false,
          actionable: false
        }
      };
    }

    const evaluated = evaluateNoacDoseCandidate({
      drug: anticoagulantForReview,
      currentAnticoagulant,
      patient,
      clinicalInfo,
      medicationHistory: { adherence, missedDoses },
      laboratoryVitals,
      medications,
      region: regulatoryRegion,
      apixabanProfile,
      medicationReconciliationStatus: effectiveMedicationReconciliationStatus,
      additionalSafety: {
        severeHypersensitivity,
        hepaticCoagulopathy,
        triplePositiveAPS,
        breastfeeding,
        euPradaxaCapsuleStrength,
        euPradaxaClinicalReviewConfirmed,
        euPradaxaOlderVteReviewConfirmed, euPradaxaVtePgpReviewConfirmed, euPradaxaIndividualizedReviewConfirmed, euPradaxaHighBleedingRiskConfirmed, euPradaxaGiCondition,
        orthopaedicPradaxaCapsuleStrength, orthopaedicPradaxaPlanConfirmed,
        rivaroxabanRenalContinuationConfirmed, rivaroxabanRenalStandardConfirmed, rivaroxabanRegionalSevereContinuationConfirmed, rivaroxabanRegionalSevereInitialOrStandardExtended, usRivaroxabanVteSevereRenalConfirmed, rivaroxabanNvafSevereRenalConfirmed, usRivaroxabanVascularOrOrthoSevereRenalConfirmed, rivaroxabanRegionalOrthoSevereRenalConfirmed,
        apixabanSevereRenalConfirmed, usApixabanUnadjustedRegimenConfirmed,
        usApixabanContinuationFiveConfirmed: isContinuationApixabanVte && usApixabanUnadjustedRegimenConfirmed,
        edoxabanPgpProductConfirmed, savaysaShortTermPgpConfirmed,
        usPradaxaPgpProductConfirmed,
        rivaroxabanExtendedHighRiskSelected, rivaroxabanExtendedModerateRiskBalanced,
        indiaProduct: confirmedIndiaProfile ? { profile: confirmedIndiaProfile, currentLabelAndAuthorizationConfirmed: true } : null
      }
    });

    const { ruleReview = null, ...doseCandidate } = evaluated || {};
    return {
      ruleReview,
      doseCandidateReview: doseCandidate
    };
  }, [
    anticoagulantForReview, currentAnticoagulant, patient, clinicalInfo, laboratoryVitals, adherence, missedDoses,
    medications, regulatoryRegion, apixabanProfile,
    effectiveMedicationReconciliationStatus, severeHypersensitivity,
    hepaticCoagulopathy, triplePositiveAPS, breastfeeding,
    euPradaxaCapsuleStrength, euPradaxaClinicalReviewConfirmed, euPradaxaOlderVteReviewConfirmed, euPradaxaVtePgpReviewConfirmed, euPradaxaIndividualizedReviewConfirmed, euPradaxaHighBleedingRiskConfirmed, euPradaxaGiCondition,
        orthopaedicPradaxaCapsuleStrength, orthopaedicPradaxaPlanConfirmed, confirmedIndiaProfile, rivaroxabanRenalContinuationConfirmed, rivaroxabanRenalStandardConfirmed, rivaroxabanRegionalSevereContinuationConfirmed, rivaroxabanRegionalSevereInitialOrStandardExtended, usRivaroxabanVteSevereRenalConfirmed, rivaroxabanNvafSevereRenalConfirmed, usRivaroxabanVascularOrOrthoSevereRenalConfirmed, rivaroxabanRegionalOrthoSevereRenalConfirmed, apixabanSevereRenalConfirmed, usApixabanUnadjustedRegimenConfirmed, isContinuationApixabanVte,
    rivaroxabanExtendedHighRiskSelected, rivaroxabanExtendedModerateRiskBalanced,
    edoxabanPgpProductConfirmed, savaysaShortTermPgpConfirmed, usPradaxaPgpProductConfirmed
  ]);

  const rivaroxabanReview = isRivaroxabanForReview ? unifiedEvaluation.ruleReview : null;
  const additionalClinicalRuleReview = isRivaroxabanForReview ? null : unifiedEvaluation.ruleReview;
  const standaloneDoseReview = unifiedEvaluation.doseCandidateReview;
  const interactionReview = useMemo(() =>
    isVascularXareltoRule(standaloneDoseReview.candidate?.ruleId) ||
    /^DABIGATRAN_EU_ORTHO_.*_PGP(?:_VERAPAMIL_RENAL)?$/.test(standaloneDoseReview.candidate?.ruleId || '') ||
    ['APIXABAN_USA_NVAF_CONFIRMED_DUAL_INHIBITOR', 'APIXABAN_USA_VTE_INITIAL_CONFIRMED_DUAL_INHIBITOR', 'APIXABAN_USA_VTE_CONTINUATION_CONFIRMED_DUAL_INHIBITOR', 'EDOXABAN_EU_PGP_NO_EXTRA_REDUCTION', 'EDOXABAN_USA_PGP_NO_EXTRA_REDUCTION', 'EDOXABAN_EU_PGP_REDUCTION', 'EDOXABAN_USA_PGP_REDUCTION', 'EDOXABAN_USA_VTE_SHORT_TERM_PGP_REDUCTION', 'DABIGATRAN_USA_NVAF_RENAL_PGP_REDUCTION', 'DABIGATRAN_EU_NVAF_VERAPAMIL']
      .includes(standaloneDoseReview.candidate?.ruleId)
      ? { ...baseInteractionReview, alerts: unifiedEvaluation.ruleReview.ddiAlerts }
      : baseInteractionReview,
  [baseInteractionReview, standaloneDoseReview.candidate?.ruleId, unifiedEvaluation.ruleReview]);
  // Primitive snapshots prevent a restored non-text presentation from being
  // aliased into the submitted plan. Malformed fields fail closed.
  const reviewProductName = typeof switchProductName === 'string' ? `${switchProductName}` : '';
  const reviewProductPresentation = typeof switchProductPresentation === 'string' ? `${switchProductPresentation}` : '';
  const pendingMedicationIssue = pendingMedicationEntryIssue(
    medicationEntry, selectedRxNormId, selectedDrugDetails
  );
  const switchingReview = useMemo(() => integrateSwitchingReview({
    switching: rawSwitchingReview, dose: standaloneDoseReview, ddi: interactionReview, pendingMedicationIssue,
    target: newAnticoagulant, assessedDrug: anticoagulantForReview,
    region: regulatoryRegion, sourceProfile: switchingSourceProfile, currentAnticoagulant,
    indication: clinicalInfo?.indication || clinicalInfo?.primaryIndication || clinicalInfo?.condition,
    submittedPlan: buildSubmittedSwitchPlan({
      isSwitching, region: regulatoryRegion, currentAnticoagulant, target: newAnticoagulant,
      indication: clinicalInfo?.indication || clinicalInfo?.primaryIndication || clinicalInfo?.condition,
      inputs: submittedPlanInputs, confirmed: submittedPlanConfirmed, currentDose, currentFrequency,
      productName: reviewProductName, productPresentation: reviewProductPresentation
    })
  }), [rawSwitchingReview, standaloneDoseReview, interactionReview, newAnticoagulant,
    anticoagulantForReview, regulatoryRegion, switchingSourceProfile, currentAnticoagulant,
    clinicalInfo?.indication, clinicalInfo?.primaryIndication, clinicalInfo?.condition,
    submittedPlanInputs, submittedPlanConfirmed, currentDose, currentFrequency, isSwitching, reviewProductName, reviewProductPresentation, pendingMedicationIssue]);
  const doseCandidateReview = useMemo(() => {
    const reviewed = gateSwitchingDoseCandidate(standaloneDoseReview, switchingReview, isSwitching);
    // A medicine still in the editor is absent from the screened list. Do not
    // expose the candidate while that possible interaction is unassessed.
    if (!pendingMedicationIssue) return reviewed;
    return {
      ...reviewed,
      candidate: null,
      dose: null,
      frequency: null,
      doseGenerated: false,
      actionable: false,
      automatedPrescribing: false,
      requiresClinicianApproval: true,
      status: ['BLOCK', 'CONTRAINDICATED', 'BLOCK_AND_CLINICIAN_REVIEW'].includes(reviewed?.status)
        ? reviewed.status : 'MANUAL_REVIEW_REQUIRED',
      reason: pendingMedicationIssue
    };
  }, [isSwitching, switchingReview, standaloneDoseReview, pendingMedicationIssue]);

  // Bind the clinical evidence to the exact upstream assessment data. Any
  // subsequent laboratory, treatment-phase or medicine edit invalidates saved
  // Step-4 results rather than allowing Step 5 to display an old dose.
  // Track all persisted clinical selection / presentation / consent inputs, not
  // just the medicine list and switching name. A changed product identity,
  // capsule strength, renal surveillance attestation or submitted overlap plan
  // makes the previous dose and DDI screen stale after the next save.
  // Match the conditional values written by handleContinue exactly.
  // Additional product-specific documentary check; never feeds the dose/switch gate.
  const switch107InrTime = isWarfarin && typeof submittedPlanInputs.inrTime === 'string' ? submittedPlanInputs.inrTime : '';
  const [verifiedSwitch107Key, setVerifiedSwitch107Key] = useState(null);
  const switch107Key = JSON.stringify({region: regulatoryRegion, patient, clinicalInfo, laboratoryVitals,
    switchingReview, medicationDetails: {noacUnderAssessment, indiaPackMode, isSwitching, currentAnticoagulant, newAnticoagulant,
      currentDose, currentFrequency, lastDoseDate, lastDoseTime, switchDate, switchTime, inr: isWarfarin ? inr : '', inrDate: isWarfarin ? inrDate : '',
      switchProductName, switchProductPresentation, switchProductIdentityVerified, switchSourceRevisionVerified, switchIndicationMappingVerified,
      scheduledSourceDate, scheduledSourceTime, confirmedSourceSchedule, confirmedLastSourceDose, ufhInfusionStopConfirmed,
      warfarinPlanInputs: reviewingWarfarinPlan ? warfarinPlanInputs : null, submittedPlanInputs: verifiesSubmittedPlan ? submittedPlanInputs : null,
      medications, medicationReconciliationStatus: effectiveMedicationReconciliationStatus, medicationEntry, selectedRxNormId, selectedDrugDetails,
      severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS, breastfeeding, switch107InrTime}});
  const switch107Confirmed = normalizedRegulatoryRegion === 'INDIA' && isSwitching === 'Yes' && verifiedSwitch107Key === switch107Key;
  const switchingManagement107 = useMemo(() => {
    const context = JSON.parse(switch107Key);
    context.medicationDetails.switch107Confirmed = switch107Confirmed;
    return buildIndiaSwitchManagement107(context);
  }, [switch107Key, switch107Confirmed]);
  const reviewInputMedicationData = {
    noacUnderAssessment, isSwitching, currentAnticoagulant, currentDose,
    currentFrequency, lastDoseDate, lastDoseTime,
    ufhInfusionStopConfirmed, confirmedLastSourceDose,
    scheduledSourceDate, scheduledSourceTime, confirmedSourceSchedule,
    warfarinPlanInputs: reviewingWarfarinPlan ? warfarinPlanInputs : null,
    submittedPlanInputs: verifiesSubmittedPlan ? submittedPlanInputs : null,
    ...(normalizedRegulatoryRegion === 'INDIA' && isSwitching === 'Yes' ? { submittedPlanConfirmed, warfarinPlanConfirmed, switch107InrTime, switch107Confirmed } : {}),
    newAnticoagulant: isSwitching === 'Yes' ? newAnticoagulant : '',
    switchReason: isSwitching === 'Yes' ? switchReason : '',
    switchProductName: isSwitching === 'Yes' ? switchProductName : '',
    switchProductPresentation: isSwitching === 'Yes' ? switchProductPresentation : '',
    switchProductIdentityVerified: isSwitching === 'Yes' && switchProductIdentityVerified,
    switchSourceRevisionVerified: isSwitching === 'Yes' && switchSourceRevisionVerified,
    switchIndicationMappingVerified: isSwitching === 'Yes' && switchIndicationMappingVerified,
    switchingSourceProfile,
    switchDate: isSwitching === 'Yes' ? switchDate : '',
    switchTime: isSwitching === 'Yes' ? switchTime : '',
    inr: isWarfarin ? inr : '',
    inrDate: isWarfarin ? inrDate : '',
    medications, medicationReconciliationStatus: effectiveMedicationReconciliationStatus,
    apixabanProfile: persistedApixabanProfile,
    euPradaxaCapsuleStrength, euPradaxaClinicalReviewConfirmed,
    euPradaxaOlderVteReviewConfirmed, euPradaxaVtePgpReviewConfirmed,
    euPradaxaIndividualizedReviewConfirmed, euPradaxaHighBleedingRiskConfirmed,
    euPradaxaGiCondition, orthopaedicPradaxaCapsuleStrength,
    orthopaedicPradaxaPlanConfirmed, confirmedIndiaProfile,
    ...(normalizedRegulatoryRegion === 'INDIA' ? { indiaPackMode, indiaIntegrationVersion: 'INDIA-108' } : {}),
    ...(normalizedRegulatoryRegion === 'INDIA' ? { apixabanSevereRenalConfirmed } : {}),
    rivaroxabanRenalContinuationConfirmed, rivaroxabanRenalStandardConfirmed,
    rivaroxabanRegionalSevereContinuationConfirmed,
    rivaroxabanRegionalSevereInitialOrStandardExtended,
    usRivaroxabanVteSevereRenalConfirmed, rivaroxabanNvafSevereRenalConfirmed,
    usRivaroxabanVascularOrOrthoSevereRenalConfirmed,
    rivaroxabanRegionalOrthoSevereRenalConfirmed,
    rivaroxabanExtendedHighRiskSelected, rivaroxabanExtendedModerateRiskBalanced,
    severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS,
    breastfeeding, adherence, missedDoses, otherMedicationNotes
  };
  const continuityInput = {region:regulatoryRegion,clinicalInfo,laboratoryVitals,medicationDetails:reviewInputMedicationData};
  const continuityIssue = continuityRecordIssue(continuityInput,indiaContinuityRecord);
  const continuityObservations = indiaContinuityRecord && !continuityIssue ? indiaContinuityRecord.observations : UNKNOWN_CONTINUITY;
  const reviewInputBinding = makeReviewInputBinding({
    patient, clinicalInfo, laboratoryVitals,
    medicationDetails: reviewInputMedicationData
  });
  const auxiliaryReviewContext = useMemo(() => ({
    drug: anticoagulantForReview, region: regulatoryRegion,
    indication: clinicalInfo?.indication || clinicalInfo?.primaryIndication || clinicalInfo?.condition,
    reviewInputBinding
  }), [anticoagulantForReview, regulatoryRegion, clinicalInfo?.indication,
    clinicalInfo?.primaryIndication, clinicalInfo?.condition, reviewInputBinding]);
  const boundInteractionReview = useMemo(() => ({
    ...interactionReview,
    reviewInputBinding,
    screeningStatus: pendingMedicationIssue ? 'INCOMPLETE' : interactionReview.screeningStatus,
    screeningCompleted: pendingMedicationIssue ? false : interactionReview.screeningCompleted,
    reviewStatus: pendingMedicationIssue ? 'INCOMPLETE' : interactionReview.reviewStatus
  }), [interactionReview, reviewInputBinding, pendingMedicationIssue]);
  const hybridEngineActive = isHybridEngineEnabled() && normalizedRegulatoryRegion === 'INDIA';
  const [hybridProductSelection, setHybridProductSelection] = useState({
    activeIngredient: 'apixaban',
    selectionMode: 'primary',
    brandName: '',
    clinicianConfirmedIngredient: false,
  });
  const [hybridFollowUpOverrides, setHybridFollowUpOverrides] = useState({
    patient: {},
    clinicalInfo: {},
    laboratoryVitals: {},
    topLevel: {},
  });

  const handleHybridFollowUpChange = (fieldPath, rawValue) => {
    setHybridFollowUpOverrides((prev) => {
      const next = {
        patient: { ...prev.patient },
        clinicalInfo: { ...prev.clinicalInfo },
        laboratoryVitals: { ...prev.laboratoryVitals },
        topLevel: { ...prev.topLevel },
      };
      const [section, key] = String(fieldPath || '').split('.');
      if (section && key && next[section]) {
        if (rawValue === '') delete next[section][key];
        else next[section][key] = rawValue;
      } else if (fieldPath) {
        if (rawValue === '') delete next.topLevel[fieldPath];
        else next.topLevel[fieldPath] = rawValue;
      }
      return next;
    });
  };

  const hybridAdaptiveReview = useMemo(() => {
    if (!hybridEngineActive) return null;
    const targetIng = String(hybridProductSelection.activeIngredient || 'apixaban').toLowerCase();
    const overrides = hybridProductSelection.selectionMode === 'primary'
      ? {}
      : {
          [targetIng]: {
            selectionMode: hybridProductSelection.selectionMode,
            brandName: hybridProductSelection.brandName,
            clinicianConfirmedIngredient: hybridProductSelection.clinicianConfirmedIngredient,
          },
        };
    return evaluateAllIndiaHybridNoacs({
      patient: { ...(patient || {}), ...hybridFollowUpOverrides.patient },
      clinicalInfo: { ...(clinicalInfo || {}), ...hybridFollowUpOverrides.clinicalInfo },
      laboratoryVitals: { ...(laboratoryVitals || {}), ...hybridFollowUpOverrides.laboratoryVitals },
      medications,
      medicationReconciliationStatus: hybridFollowUpOverrides.topLevel.medicationReconciliationStatus || effectiveMedicationReconciliationStatus,
      currentAnticoagulant,
      isSwitching,
      inr: hybridFollowUpOverrides.topLevel.inr || inr,
      lastDoseDate: hybridFollowUpOverrides.topLevel.lastDoseDate || lastDoseDate,
      lastDoseTime,
      productSelections: overrides,
      hybridFollowUpOverrides,
      medicationDetails: { apixabanProfile },
      additionalSafety: {
        severeHypersensitivity,
        hepaticCoagulopathy,
        triplePositiveAPS,
        breastfeeding,
      },
    });
  }, [
    hybridEngineActive, hybridProductSelection, hybridFollowUpOverrides, patient, clinicalInfo, laboratoryVitals,
    medications, effectiveMedicationReconciliationStatus, currentAnticoagulant, isSwitching,
    inr, lastDoseDate, lastDoseTime, apixabanProfile, severeHypersensitivity,
    hepaticCoagulopathy, triplePositiveAPS, breastfeeding
  ]);

  const boundDoseCandidateReview = useMemo(() => ({ ...doseCandidateReview, reviewInputBinding,
    ...(normalizedRegulatoryRegion === 'INDIA' ? { assessmentProjectionVersion: 'INDIA-108' } : {}) }),
    [doseCandidateReview, reviewInputBinding, normalizedRegulatoryRegion]);



  // Merge duplicate DDI alerts from the general checker and Rivaroxaban rules.
  // Only Rivaroxaban interaction flags enter this merge; renal, hepatic,
  // age, indication and bleeding-status flags remain in their own clinical
  // rule panel so important non-DDI checks are not hidden.
  // Memoize merged alerts: a fresh array every render caused the draft-sync
  // effect to fire even when no clinical data changed. Stable dependencies
  // also make the React Hooks exhaustive-deps quality gate warning-free.
  const rivaroxabanDdiFlags = useMemo(() => {
    return (rivaroxabanReview?.flags || [])
      .filter((flag) => rivaroxabanDdiCodes.has(flag.code))
      .flatMap((flag) => {
        const message = String(flag.message || '').toLowerCase();
        const matchedMedicines = medications.filter((medicine) =>
          medicine?.name &&
          message.includes(String(medicine.name).trim().toLowerCase())
        );

        // Keep an aggregate alert when a medicine cannot be matched safely.
        return (matchedMedicines.length ? matchedMedicines : [null]).map((medicine) => ({
          ...flag,
          medicine: medicine?.name || '',
          title: formatRivaroxabanRuleTitle(flag.code),
          explanation: flag.message || '',
          action: 'Verify the exact regional product information and obtain prescriber/pharmacist review. No automatic dose change is generated.'
        }));
      });
  }, [rivaroxabanReview, medications]);

  // Ingredient-resolution failures are already reported by the DDI checker.
  // Never duplicate them here or promote an incomplete screen to a clean one.
  const combinedInteractionAlerts = useMemo(() => [
    ...(isRivaroxabanForReview
      ? mergeNoacAlerts(interactionReview.alerts, rivaroxabanDdiFlags, medications)
      : interactionReview.alerts),
    ...(pendingMedicationIssue ? [{
      code: 'PENDING_MEDICATION_UNRECONCILED',
      severity: 'REVIEW',
      clinicalSeverity: 'REVIEW',
      message: pendingMedicationIssue,
      title: 'Uncommitted medicine requires reconciliation'
    }] : [])
  ], [isRivaroxabanForReview, interactionReview.alerts, rivaroxabanDdiFlags,
    medications, pendingMedicationIssue]);

  const onDraftChangeRef = useRef(onDraftChange);
  const interactionReviewRef = useRef(boundInteractionReview);
  const rivaroxabanReviewRef = useRef(rivaroxabanReview);
  const additionalClinicalRuleReviewRef = useRef(additionalClinicalRuleReview);
  const doseCandidateReviewRef = useRef(boundDoseCandidateReview);
  const hybridAdaptiveReviewRef = useRef(hybridAdaptiveReview);

  useEffect(() => {
    onDraftChangeRef.current = onDraftChange;
    interactionReviewRef.current = { ...boundInteractionReview, alerts: combinedInteractionAlerts };
    rivaroxabanReviewRef.current = rivaroxabanReview;
    additionalClinicalRuleReviewRef.current = additionalClinicalRuleReview;
    doseCandidateReviewRef.current = boundDoseCandidateReview;
    hybridAdaptiveReviewRef.current = hybridAdaptiveReview;
  }, [onDraftChange, boundInteractionReview, combinedInteractionAlerts, rivaroxabanReview, additionalClinicalRuleReview, boundDoseCandidateReview, hybridAdaptiveReview]);
  useEffect(() => {
    onDraftChangeRef.current?.({
      noacUnderAssessment,
      currentAnticoagulant,
      currentDose,
      currentFrequency,
      lastDoseDate,
      lastDoseTime,
      ufhInfusionStopConfirmed, confirmedLastSourceDose,
      scheduledSourceDate, scheduledSourceTime, confirmedSourceSchedule,
      warfarinPlanInputs: reviewingWarfarinPlan ? warfarinPlanInputs : null,
      submittedPlanInputs: verifiesSubmittedPlan ? submittedPlanInputs : null,
    ...(normalizedRegulatoryRegion === 'INDIA' && isSwitching === 'Yes' ? { submittedPlanConfirmed, warfarinPlanConfirmed, switch107InrTime, switch107Confirmed } : {}),
      isSwitching,
      newAnticoagulant,
      switchReason,
      switchProductName,
      switchProductPresentation,
      switchProductIdentityVerified,
      switchSourceRevisionVerified,
      switchIndicationMappingVerified,
      switchingSourceProfile,
      switchDate,
      switchTime,
      inr,
      inrDate,
      switchingReview,
      auxiliaryReviewContext,
      medications,
      ...(normalizedRegulatoryRegion === 'INDIA' && isSwitching === 'Yes' ? { switchingManagement107 } : {}),
      medicationReconciliationStatus: effectiveMedicationReconciliationStatus,
      medicationEntry,
      selectedRxNormId,
      selectedDrugDetails,
      interactionReview: interactionReviewRef.current,
      rivaroxabanReview: rivaroxabanReviewRef.current,
      additionalClinicalRuleReview: additionalClinicalRuleReviewRef.current,
      doseCandidateReview: doseCandidateReviewRef.current,
      apixabanProfile: persistedApixabanProfile,
      euPradaxaCapsuleStrength,
      euPradaxaClinicalReviewConfirmed,
      euPradaxaOlderVteReviewConfirmed, euPradaxaVtePgpReviewConfirmed, euPradaxaIndividualizedReviewConfirmed, euPradaxaHighBleedingRiskConfirmed, euPradaxaGiCondition,
        orthopaedicPradaxaCapsuleStrength, orthopaedicPradaxaPlanConfirmed,
      confirmedIndiaProfile,
      ...(normalizedRegulatoryRegion === 'INDIA' ? { indiaPackMode, indiaIntegrationVersion: 'INDIA-108' } : {}),
      ...(indiaContinuityRecord != null ? { indiaContinuityRecord } : {}),
      ...(normalizedRegulatoryRegion === 'INDIA' ? { apixabanSevereRenalConfirmed } : {}),
      ...(hybridAdaptiveReviewRef.current ? { hybridAdaptiveReview: hybridAdaptiveReviewRef.current } : {}),
      rivaroxabanRenalContinuationConfirmed, rivaroxabanRenalStandardConfirmed, rivaroxabanRegionalSevereContinuationConfirmed, rivaroxabanRegionalSevereInitialOrStandardExtended, usRivaroxabanVteSevereRenalConfirmed, rivaroxabanNvafSevereRenalConfirmed, usRivaroxabanVascularOrOrthoSevereRenalConfirmed, rivaroxabanRegionalOrthoSevereRenalConfirmed,
      rivaroxabanExtendedHighRiskSelected, rivaroxabanExtendedModerateRiskBalanced,
      severeHypersensitivity,
      hepaticCoagulopathy,
      triplePositiveAPS,
      breastfeeding,
      adherence,
      missedDoses,
      otherMedicationNotes
    });
  }, [
    noacUnderAssessment,
    currentAnticoagulant, currentDose, currentFrequency, lastDoseDate,
    lastDoseTime, isSwitching, newAnticoagulant, switchReason, switchDate,
    switchTime, inr, inrDate, switchingReview, switchingSourceProfile, auxiliaryReviewContext, switch107InrTime, switch107Confirmed, switchingManagement107,
    switchProductName, switchProductPresentation, switchProductIdentityVerified,
    switchSourceRevisionVerified, switchIndicationMappingVerified, ufhInfusionStopConfirmed, confirmedLastSourceDose,
    scheduledSourceDate, scheduledSourceTime, confirmedSourceSchedule,
    medications, medicationEntry, selectedRxNormId, reviewingWarfarinPlan, warfarinPlanInputs, verifiesSubmittedPlan, submittedPlanInputs, submittedPlanConfirmed, warfarinPlanConfirmed,
    selectedDrugDetails, adherence, missedDoses, indiaContinuityRecord,
    medicationReconciliationStatus, effectiveMedicationReconciliationStatus,
    doseCandidateReview,
    otherMedicationNotes,
    apixabanProfile, persistedApixabanProfile, normalizedRegulatoryRegion, indiaPackMode, apixabanSevereRenalConfirmed, severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS, breastfeeding,
    euPradaxaCapsuleStrength, euPradaxaClinicalReviewConfirmed, euPradaxaOlderVteReviewConfirmed, euPradaxaVtePgpReviewConfirmed, euPradaxaIndividualizedReviewConfirmed, euPradaxaHighBleedingRiskConfirmed, euPradaxaGiCondition,
        orthopaedicPradaxaCapsuleStrength, orthopaedicPradaxaPlanConfirmed, confirmedIndiaProfile, rivaroxabanRenalContinuationConfirmed, rivaroxabanRenalStandardConfirmed, rivaroxabanRegionalSevereContinuationConfirmed, rivaroxabanRegionalSevereInitialOrStandardExtended, usRivaroxabanVteSevereRenalConfirmed, rivaroxabanNvafSevereRenalConfirmed, usRivaroxabanVascularOrOrthoSevereRenalConfirmed, rivaroxabanRegionalOrthoSevereRenalConfirmed,
    rivaroxabanExtendedHighRiskSelected, rivaroxabanExtendedModerateRiskBalanced,
    patient, clinicalInfo, laboratoryVitals,
    clinicalInfo?.indication,
    clinicalInfo?.primaryIndication,
    clinicalInfo?.condition,
    clinicalInfo?.activeMajorBleeding,
    clinicalInfo?.pregnancy,
    patient?.age,
    laboratoryVitals?.crcl,
    laboratoryVitals?.activeBleeding,
    childPughCategory,
    regulatoryRegion
  ]);

  // Load the selected RxNorm concept's product and ingredient details.
  const handleSelectDrug = async (drug) => {
    if (!drug?.rxcui) {
      setDrugSearchError('This search result does not have a valid RxNorm identifier.');
      return;
    }

    const generation = ++selectionGeneration.current;
    const rxcui = String(drug.rxcui);
    setSelectedRxNormId(rxcui);
    setDrugSearchResults([]);
    setDrugSearchError('');
    setDrugSearchLoading(true);

    try {
      const response = await apiFetch(
        `${API_BASE_URL}/drugs/${encodeURIComponent(rxcui)}/product-details`,
        {
        }
      );
      const data = await response.json();

      if (!response.ok || !data?.success || !data?.product) {
        throw new Error(data?.message || 'Unable to retrieve medicine details.');
      }

      if (generation !== selectionGeneration.current) return;
      const product = data.product;
      setSelectedDrugDetails(product);
      setMedicationEntry((previous) => ({
        ...previous,
        name: product.name || drug.name || previous.name,
        rxnormId: product.rxcui || rxcui,
        ingredients: Array.isArray(product.ingredients) ? product.ingredients : [],
        ingredientResolutionStatus: product.ingredientResolutionStatus || 'unresolved',
        dosageForms: Array.isArray(product.dosageForms) ? product.dosageForms : [],
        source: 'RxNorm'
      }));
    } catch (selectionError) {
      if (generation !== selectionGeneration.current) return;
      setSelectedRxNormId('');
      setSelectedDrugDetails(null);
      setDrugSearchError(
        selectionError.message || 'Unable to load the selected medicine.'
      );
    } finally {
      if (generation === selectionGeneration.current) setDrugSearchLoading(false);
    }
  };

  const clearMedicationEntry = () => {
    if (!window.confirm("Clear only this unfinished medicine entry? Added medicines and reconciliation status will be retained.")) return;
    selectionGeneration.current += 1;
    setMedicationEntry({ ...EMPTY_MEDICATION });
    setSelectedRxNormId('');
    setSelectedDrugDetails(null);
    setDrugSearchResults([]);
    setDrugSearchError('');
    setDrugSearchLoading(false);
    setError('');
  };

  const addMedication = () => {
    if (!medicationEntry.name.trim()) {
      setError('Enter the medication name before adding it.');
      return;
    }

    setMedications((previous) => [
      ...previous,
      {
        ...medicationEntry,
        routeConfirmed: Boolean(medicationEntry.route),
        id: `${Date.now()}-${previous.length}`
      }
    ]);

    selectionGeneration.current += 1;
    setMedicationEntry({ ...EMPTY_MEDICATION });
    setSelectedRxNormId('');
    setSelectedDrugDetails(null);
    setDrugSearchResults([]);
    setDrugSearchError('');
    setDrugSearchLoading(false);
    setError('');
  };

  const removeMedication = (id) => {
    setMedications((previous) =>
      previous.filter((item) => item.id !== id)
    );
  };

  const updateMedicationEntry = (field, value) => {
    if (field === 'name') {
      selectionGeneration.current += 1;
      setDrugSearchLoading(false);
      setSelectedRxNormId('');
      setSelectedDrugDetails(null);
      setDrugSearchResults([]);
      setDrugSearchError('');
    }

    setMedicationEntry((previous) => ({
      ...previous,
      [field]: value,
      ...(field === 'name'
        ? {
            rxnormId: '',
            ingredients: [],
            ingredientResolutionStatus: '',
            dosageForms: [],
            source: 'Manual'
          }
        : {})
    }));
  };

  const handleContinue = (event) => {
    event.preventDefault();
    setError('');

    if (continuityIssue) { setError(continuityIssue); return; }

    if (!switchingIntentAgrees(clinicalInfo, isSwitching)) {
      setError('The switching status in Medication Details must agree with the treatment status in Clinical Information. Review both steps before continuing.');
      return;
    }

    if (!['Apixaban', 'Dabigatran', 'Edoxaban', 'Rivaroxaban'].includes(noacUnderAssessment)) {
      setError('Select the NOAC to be assessed before continuing.');
      return;
    }

    if (indiaLesionFieldMissing) {
      setError('Return to Clinical Information and record the major-bleeding lesion finding before continuing. Unknown is allowed for manual review, not dose clearance.');
      return;
    }

    // The DDI screen sees only `medications`, not the still-editable form.
    // Never finalize a clinical review with an unscreened medicine in progress.
    if (pendingMedicationEntryIssue(medicationEntry, selectedRxNormId, selectedDrugDetails)) {
      setError('Add the pending medicine to the medication list or clear the unfinished entry before continuing.');
      document.getElementById('md-med-name')?.focus();
      return;
    }

    if (isSwitching === 'Yes') {
      if (normalizedRegulatoryRegion === 'INDIA' && (indiaCivilDate() !== reviewToday || Date.now() - indiaReviewClock > 15000)) {
        setIndiaReviewClock(Date.now());
        setError('The Indian switching timeline has been refreshed. Review the current IST assessment before continuing.');
        return;
      }
      if (!isCurrentAnticoagulantSelected) {
        setError('Select the current anticoagulant.');
        return;
      }

      if (!isNewAnticoagulantSelected) {
        setError('Select the intended new anticoagulant.');
        return;
      }

      if (noacUnderAssessment !== newAnticoagulant) {
        setError('The NOAC under assessment must match the intended new anticoagulant in the switching section.');
        return;
      }

      if (currentAnticoagulant === newAnticoagulant) {
        setError(
          'The current and new anticoagulants cannot be the same.'
        );
        return;
      }

      if (!switchReason.trim()) {
        setError('Enter the reason for switching.');
        return;
      }
    }

    if (
      isCurrentAnticoagulantSelected &&
      (!currentDose.trim() || !FREQUENCIES.includes(currentFrequency))
    ) {
      setError('Enter the current anticoagulant dose and select its frequency.');
      return;
    }

    const medicationData = {
      noacUnderAssessment,
      currentAnticoagulant,
      currentDose,
      currentFrequency,
      lastDoseDate,
      lastDoseTime,
      ufhInfusionStopConfirmed, confirmedLastSourceDose,
      scheduledSourceDate, scheduledSourceTime, confirmedSourceSchedule,
      warfarinPlanInputs: reviewingWarfarinPlan ? warfarinPlanInputs : null,
      submittedPlanInputs: verifiesSubmittedPlan ? submittedPlanInputs : null,
    ...(normalizedRegulatoryRegion === 'INDIA' && isSwitching === 'Yes' ? { submittedPlanConfirmed, warfarinPlanConfirmed, switch107InrTime, switch107Confirmed } : {}),
      isSwitching,
      newAnticoagulant:
        isSwitching === 'Yes' ? newAnticoagulant : '',
      switchReason:
        isSwitching === 'Yes' ? switchReason : '',
      switchProductName: isSwitching === 'Yes' ? switchProductName : '',
      switchProductPresentation: isSwitching === 'Yes' ? switchProductPresentation : '',
      switchProductIdentityVerified: isSwitching === 'Yes' && switchProductIdentityVerified,
      switchSourceRevisionVerified: isSwitching === 'Yes' && switchSourceRevisionVerified,
      switchIndicationMappingVerified: isSwitching === 'Yes' && switchIndicationMappingVerified,
      switchingSourceProfile,
      switchDate:
        isSwitching === 'Yes' ? switchDate : '',
      switchTime:
        isSwitching === 'Yes' ? switchTime : '',
      inr: isWarfarin ? inr : '',
      inrDate: isWarfarin ? inrDate : '',
      switchingReview,
      auxiliaryReviewContext,
      medications,
      ...(normalizedRegulatoryRegion === 'INDIA' && isSwitching === 'Yes' ? { switchingManagement107 } : {}),
      medicationReconciliationStatus: effectiveMedicationReconciliationStatus,
      medicationEntry,
      selectedRxNormId,
      selectedDrugDetails,
      adherence,
      missedDoses,
      otherMedicationNotes,
      apixabanProfile: persistedApixabanProfile,
      euPradaxaCapsuleStrength,
      euPradaxaClinicalReviewConfirmed,
      euPradaxaOlderVteReviewConfirmed, euPradaxaVtePgpReviewConfirmed, euPradaxaIndividualizedReviewConfirmed, euPradaxaHighBleedingRiskConfirmed, euPradaxaGiCondition,
        orthopaedicPradaxaCapsuleStrength, orthopaedicPradaxaPlanConfirmed,
      confirmedIndiaProfile,
      ...(normalizedRegulatoryRegion === 'INDIA' ? { indiaPackMode, indiaIntegrationVersion: 'INDIA-108' } : {}),
      ...(indiaContinuityRecord != null ? { indiaContinuityRecord } : {}),
      ...(normalizedRegulatoryRegion === 'INDIA' ? { apixabanSevereRenalConfirmed } : {}),
      ...(hybridAdaptiveReviewRef.current ? { hybridAdaptiveReview: hybridAdaptiveReviewRef.current } : {}),
      rivaroxabanRenalContinuationConfirmed, rivaroxabanRenalStandardConfirmed, rivaroxabanRegionalSevereContinuationConfirmed, rivaroxabanRegionalSevereInitialOrStandardExtended, usRivaroxabanVteSevereRenalConfirmed, rivaroxabanNvafSevereRenalConfirmed, usRivaroxabanVascularOrOrthoSevereRenalConfirmed, rivaroxabanRegionalOrthoSevereRenalConfirmed,
      rivaroxabanExtendedHighRiskSelected, rivaroxabanExtendedModerateRiskBalanced,
      severeHypersensitivity,
      hepaticCoagulopathy,
      triplePositiveAPS,
      breastfeeding,
      interactionReview: interactionReviewRef.current,
      rivaroxabanReview: rivaroxabanReviewRef.current,
      additionalClinicalRuleReview: additionalClinicalRuleReviewRef.current,
      doseCandidateReview: doseCandidateReviewRef.current,
      medicationReviewCompleted: true
    };

    if (typeof onNext === 'function') {
      onNext(medicationData);
    }
  };

  return (
    <div className="md-page">
      <div className="md-container">

        <div className="md-header">
          <div>
            <span className="md-eyebrow">NOACARE · STEP 4 OF 5</span>
            <h1>Medication Details</h1>
            <p>
              Review current anticoagulant therapy, other medicines
              and switching information.
            </p>
          </div>

          <div className="md-step-badge">
            <span>04</span>
            <small>Medication review</small>
          </div>
        </div>

        <div className="md-progress">
          <div className="md-progress-fill" />
        </div>

        <form onSubmit={handleContinue}>
          {pendingMedicationIssue && (
            <p role="alert" className="md-info-note">
              A concomitant medicine is still being entered. Add it to the reconciled list or clear
              the unfinished entry. DDI screening is incomplete and any dose candidate is withheld.
            </p>
          )}

          {/* CURRENT ANTICOAGULANT */}

          <section className="md-card">
            <div className="md-section-heading">
              <span className="md-section-number">01</span>
              <div>
                <h2>Current anticoagulant</h2>
                <p>
                  Enter the anticoagulant the patient is currently
                  receiving.
                </p>
              </div>
            </div>

            <div className="md-grid md-grid-two">
              <div className="md-field">
                <label htmlFor="md-current-drug">
                  Current anticoagulant
                </label>
                <select
                  id="md-current-drug"
                  value={currentAnticoagulant}
                  onChange={(event) => {
                    // Prior exposure and confirmation belong to the old source medicine.
                    setCurrentDose('');
                    setCurrentFrequency('');
                    setLastDoseDate('');
                    setLastDoseTime('');
                    setInr('');
                    setInrDate('');
                    setScheduledSourceDate('');
                    setScheduledSourceTime('');
                    setVerifiedUfhStopKey(null);
                    setVerifiedScheduleKey(null);
                    setSwitchProductIdentityVerified(false);
                    setSwitchSourceRevisionVerified(false);
                    setSwitchIndicationMappingVerified(false);
                    setSwitchProductName('');
                    setSwitchProductPresentation('');
                    setNewAnticoagulant('');
                    setCurrentAnticoagulant(event.target.value);
                  }}
                >
                  {ANTICOAGULANTS.map((drug) => (
                    <option key={drug} value={drug}>
                      {drug}
                    </option>
                  ))}
                </select>
              </div>

              {isCurrentAnticoagulantSelected && (
                <>
                  <div className="md-field">
                    <label htmlFor="md-current-dose">
                      Current dose
                    </label>
                    <input
                      id="md-current-dose"
                      type="text"
                      placeholder="e.g. 5 mg"
                      value={currentDose}
                      onChange={(event) =>
                        setCurrentDose(event.target.value)
                      }
                    />
                  </div>

                  <div className="md-field">
                    <label htmlFor="md-current-frequency">
                      Frequency
                    </label>
                    <select
                      id="md-current-frequency"
                      value={currentFrequency}
                      onChange={(event) =>
                        setCurrentFrequency(event.target.value)
                      }
                    >
                      <option value="">Select frequency</option>
                      {FREQUENCIES.map((frequency) => (
                        <option key={frequency} value={frequency}>
                          {frequency}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md-field">
                    <label htmlFor="md-last-dose-date">
                      {plansSimultaneousUfhStop ? 'Planned IV UFH stop date' : reviewsInfusionStop ? 'Date the IV UFH infusion stopped' : 'Date of last dose'}
                    </label>
                    <input
                      id="md-last-dose-date"
                      type="date"
                      value={lastDoseDate}
                      onChange={(event) =>
                        setLastDoseDate(event.target.value)
                      }
                      max={plansSimultaneousUfhStop ? undefined : reviewToday}
                      required={isSwitching === 'Yes'}
                    />
                  </div>

                  <div className="md-field">
                    <label htmlFor="md-last-dose-time">
                      {plansSimultaneousUfhStop ? 'Planned IV UFH stop time' : reviewsInfusionStop ? 'Time the IV UFH infusion stopped' : 'Time of last dose'}
                    </label>
                    <input
                      id="md-last-dose-time"
                      type="time"
                      value={lastDoseTime}
                      onChange={(event) =>
                        setLastDoseTime(event.target.value)
                      }
                      required={isSwitching === 'Yes'}
                    />
                  </div>
                </>
              )}

              {reviewsInfusionStop && (
                <label className="md-field">
                  <input type="checkbox" checked={ufhInfusionStopConfirmed} disabled={!lastDoseDate || !lastDoseTime}
                    onChange={event => setVerifiedUfhStopKey(event.target.checked ? ufhStopKey : null)} />
                  <span>{plansSimultaneousUfhStop
                    ? 'I verified the proposed cessation time of the continuous IV UFH infusion, with no intended restart.'
                    : 'I verified this is the actual cessation time of a continuous IV UFH infusion, with no restart.'}{ufhGuidanceReview ? ' I also verified the infusion rate, both products, local protocol, renal and hepatic function, interactions and no unintended overlap with the prescriber. Expert guidance comparison only.' : ''}</span>
                </label>
              )}

              {isSwitching === 'Yes' && isIndiaFondaparinuxCriterion(additionalSwitch) && (
                <p className="md-field">Fondaparinux: this is a DVT/PE timing comparison only. Verify the actual product, documented source administration schedule, current Cockcroft–Gault result and treatment phase. A matching time does not establish a target regimen or authorize a switch.</p>
              )}

              {reviewsSchedule && (
                <div className="md-grid md-grid-two">
                  <label className="md-field">Next source dose date
                    <input type="date" value={scheduledSourceDate} onChange={event => setScheduledSourceDate(event.target.value)} />
                  </label>
                  <label className="md-field">Next source dose time
                    <input type="time" value={scheduledSourceTime} onChange={event => setScheduledSourceTime(event.target.value)} />
                  </label>
                  <label className="md-field md-full-width">
                    <input type="checkbox" checked={confirmedSourceSchedule}
                      disabled={!scheduledSourceDate || !scheduledSourceTime || !lastDoseDate || !lastDoseTime}
                      onChange={event => setVerifiedScheduleKey(event.target.checked ? scheduleKey : null)} />
                    <span>I verified the last administration, next scheduled dose and planned omission in the administration record.
                      {['LMWH', 'Fondaparinux'].includes(currentSwitchAgent) ? ' I confirmed the subcutaneous source product.' : ' I confirmed the oral source product.'}{oralGuidanceReview ? ' I verified both actual products, applicable local protocol, current renal and hepatic function, adherence, residual exposure, reconciled interactions and no planned overlap with the prescriber. This is an expert-guidance comparison only.' : ''}{afogatranFondaReview ? ' I verified both products, independent indication for temporary fondaparinux, current renal and hepatic function, interactions, route and no intended overlap with the prescriber. Parenteral-class comparison only.' : ''}</span>
                  </label>
                </div>
              )}

              {reviewsLastSourceDose && (
                <label className="md-field">
                  <input type="checkbox" checked={confirmedLastSourceDose} disabled={!lastDoseDate || !lastDoseTime}
                    onChange={event => setVerifiedLastSourceKey(event.target.checked ? lastSourceKey : null)} />
                  <span>{supexaLastSourceReview?'I verified the actual last anticoagulant administration, current regimen, cessation plan and clinical context.':'I verified the last dabigatran capsule administration, cessation plan and current renal result.'}{afogatranFondaReview ? ' I also verified the actual subcutaneous fondaparinux product and independent indication, full clinical plan, renal and hepatic function, interactions and no unintended overlap with the prescriber. Parenteral-class comparison only.' : ''}</span>
                </label>
              )}

              {isWarfarin && (
                <div className="md-field">
                  <label htmlFor="md-inr">
                    Latest INR
                  </label>
                  <input
                    id="md-inr"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Enter INR"
                    value={inr}
                    onChange={(event) => setInr(event.target.value)}
                  />
                  <small>
                    Record the measured INR and its date. If the planned
                    transition is later than the INR measurement, confirm
                    that a sufficiently current INR is available at transition.
                  </small>
                  {['IN_AFOGATRAN_FROM_VKA','IN_SUPEXA_FROM_VKA'].includes(additionalSwitch?.id) && (
                    <label className="md-field">INR measurement time
                      <input type="time" value={submittedPlanInputs.inrTime || ''}
                        onChange={event => setSubmittedPlanInputs(previous => ({ ...previous, inrTime: event.target.value }))} />
                    </label>
                  )}
                  <label htmlFor="md-inr-date">INR measurement date</label>
                  <input
                    id="md-inr-date"
                    type="date"
                    value={inrDate}
                    onChange={(event) => setInrDate(event.target.value)}
                    max={reviewToday}
                    required={isSwitching === 'Yes'}
                  />
                </div>
              )}
            </div>
          </section>

          {/* NOAC CANDIDATE UNDER ASSESSMENT */}
          <section className="md-card md-candidate-card" id="nc-dose-product" tabIndex={-1}>
            <div className="md-section-heading">
              <span className="md-section-number">02</span>
              <div>
                <h2>NOAC under assessment</h2>
                <p>
                  Select the NOAC you want the clinical decision-support rules
                  to screen for this patient.
                </p>
              </div>
            </div>

            <div className="md-candidate-callout" role="note">
              <strong>Screening target only — not a prescription or treatment order.</strong>
              <span>
                This selection is separate from the patient's current anticoagulant
                and any planned switch. It will be used for drug-specific rules and
                interaction screening.
              </span>
            </div>

            <div className="md-field md-candidate-select">
              <label htmlFor="md-noac-under-assessment">Candidate NOAC</label>
              <select
                id="md-noac-under-assessment"
                value={noacUnderAssessment}
                onChange={(event) => { setNoacUnderAssessment(event.target.value); setIndiaPackMode(''); setIndiaProductVerification(null); }}
                required
              >
                <option value="">Select NOAC to assess</option>
                {['Apixaban', 'Dabigatran', 'Edoxaban', 'Rivaroxaban'].map((drug) => (
                  <option key={drug} value={drug}>{drug}</option>
                ))}
              </select>
              <small>
                Choose one candidate to activate its regional clinical-rule review.
                Confirm the applicable product information and jurisdiction independently.
              </small>

              {indiaLesionFieldMissing && <p role="alert">Return to Clinical Information: the major-bleeding lesion finding is missing from this assessment. No apixaban dose is available until reviewed.</p>}

              {normalizedRegulatoryRegion === 'INDIA' && noacUnderAssessment && (
                <div className="md-candidate-callout" role="note">
                  <strong>Indian hospital formulary reference</strong>
                  <label>Product verification (optional for ingredient reference) <select value={indiaPackMode} onChange={e=>{setIndiaPackMode(e.target.value);setIndiaProductVerification(null);}}>
                    <option value="">Ingredient only — no brand selected</option>
                    <option value="exact">Exact configured reference product (verify pack below)</option>
                    {indiaDocumentaryOptions(noacUnderAssessment).map(option=><option key={option.mode} value={option.mode}>{option.label}</option>)}
                    <option value="generic">Generic / ingredient-labelled product</option>
                    <option value="other">Other hospital brand</option>
                  </select></label>
                  {indiaPackMode === 'bayer' && noacUnderAssessment === 'Rivaroxaban' && <IndiaBayerXareltoPanel />}
                  {indiaDocumentaryProduct(indiaPackMode,noacUnderAssessment) && <p>Named source-review selection only; no pack verification or therapeutic activation. Reconcile medicines and obtain independent product review.</p>}
                  {indiaPackMode === 'dablexa' && noacUnderAssessment === 'Dabigatran' && <p>Review-only pathway: <a href="https://abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf" target="_blank" rel="noopener noreferrer">Dablexa PI v4.0</a>. Renal and P-gp instructions conflict with contraindications. Reconcile medicines below; no numerical candidate is authorized.</p>}
                  {(indiaPackMode === '' || (indiaPackMode === 'other' || indiaPackMode === 'generic') || (indiaPackMode === 'afogatran' && noacUnderAssessment === 'Dabigatran') || (indiaPackMode === 'supexa' && noacUnderAssessment === 'Edoxaban') || (indiaPackMode === 'dablexa' && noacUnderAssessment === 'Dabigatran') || (indiaPackMode === 'bayer' && noacUnderAssessment === 'Rivaroxaban')) && <IndiaIngredientReferencePanel key={`${noacUnderAssessment}-${indiaPackMode}`} mode={indiaPackMode || 'ingredient'} continuityObservations={continuityObservations} onCorrect={onDoseCorrection} input={{
                    drug:noacUnderAssessment,region:regulatoryRegion,currentAnticoagulant,currentDose,currentFrequency,isSwitching,patient,clinicalInfo,laboratoryVitals,medications,adherence,missedDoses,
                    medicationReconciliationStatus:effectiveMedicationReconciliationStatus,medicationEntry,selectedRxNormId,selectedDrugDetails,
                    additionalSafety:{severeHypersensitivity,hepaticCoagulopathy,triplePositiveAPS,breastfeeding}
                  }} />}


                  {INDIA_HOSPITAL_FORMULARY.filter(
                    (item) => item.ingredient === noacUnderAssessment.toLowerCase()
                  ).length > 0 ? (
                    <ul>
                      {INDIA_HOSPITAL_FORMULARY.filter(
                        (item) => item.ingredient === noacUnderAssessment.toLowerCase()
                      ).map((item) => (
                        <li key={item.brand}>
                          <strong>{item.brand}</strong>
                          {' - '}
                          {item.strengths.length
                            ? item.strengths.map((strength) => `${strength} mg`).join(', ')
                            : 'Strength requires verification'}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No hospital-reported products are currently listed for this ingredient.</p>
                  )}

                  <small>
                    Hospital-reported inventory only. Verify the actual product,
                    strength and applicable prescribing information.
                    Available strengths are not recommended patient doses.
                  </small>
                </div>
              )}
            </div>
          </section>

          {/* SWITCHING */}

          <section className="md-card" id="nc-dose-switching" tabIndex={-1}>
            <div className="md-section-heading">
              <span className="md-section-number">03</span>
              <div>
                <h2>Anticoagulant switching</h2>
                <p>
                  Record whether the patient is changing
                  anticoagulant therapy.
                </p>
              </div>
            </div>

            <div className="md-field">
              <label>Is the patient switching anticoagulants?</label>
              <div className="md-choice-row">
                {['No', 'Yes'].map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    className={
                      isSwitching === choice
                        ? 'md-choice active'
                        : 'md-choice'
                    }
                    onClick={() => setIsSwitching(choice)}
                  >
                    {choice}
                  </button>
                ))}
              </div>
            </div>

            {isSwitching === 'Yes' && (
              <div className="md-switch-panel">
                <div className="md-grid md-grid-two">
                  <div className="md-field">
                    <label htmlFor="md-new-drug">
                      Intended new anticoagulant
                    </label>
                    <select
                      id="md-new-drug"
                      value={newAnticoagulant}
                      onChange={(event) =>
                        setNewAnticoagulant(event.target.value)
                      }
                    >
                      <option value="">Select new anticoagulant</option>
                      {ANTICOAGULANTS.filter(
                        (drug) =>
                          drug !== 'None' &&
                          drug !== currentAnticoagulant
                      ).map((drug) => (
                        <option key={drug} value={drug}>
                          {drug}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md-field">
                    <label htmlFor="md-switch-reason">
                      Reason for switching
                    </label>
                    <select
                      id="md-switch-reason"
                      value={switchReason}
                      onChange={(event) =>
                        setSwitchReason(event.target.value)
                      }
                    >
                      <option value="">Select reason</option>
                      <option value="Inadequate anticoagulation">
                        Inadequate anticoagulation
                      </option>
                      <option value="Adverse effect">
                        Adverse effect
                      </option>
                      <option value="Renal function change">
                        Renal function change
                      </option>
                      <option value="Drug interaction">
                        Drug interaction
                      </option>
                      <option value="Patient preference">
                        Patient preference
                      </option>
                      <option value="Clinical indication change">
                        Clinical indication change
                      </option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="md-field">
                    <label htmlFor="md-switch-product-name">{additionalSwitch?.verifySide === 'source' ? 'Outgoing product / brand name' : 'Target product / brand name'}</label>
                    <input
                      id="md-switch-product-name"
                      type="text"
                      value={switchProductName}
                      onChange={(event) => {
                        setSwitchProductName(event.target.value);
                        setSwitchProductIdentityVerified(false);
                        setSwitchSourceRevisionVerified(false);
                        setSwitchIndicationMappingVerified(false);
                      }}
                      placeholder="Enter exact product name"
                    />
                  </div>
                  <div className="md-field">
                    <label htmlFor="md-switch-product-presentation">Product presentation / strength</label>
                    <input
                      id="md-switch-product-presentation"
                      type="text"
                      value={switchProductPresentation}
                      onChange={(event) => {
                        setSwitchProductPresentation(event.target.value);
                        setSwitchProductIdentityVerified(false);
                        setSwitchSourceRevisionVerified(false);
                        setSwitchIndicationMappingVerified(false);
                      }}
                      placeholder="Enter strength and dosage form"
                    />
                  </div>

                  <div className="md-field">
                    <label htmlFor="md-switch-date">
                      {checksBridgeCessation ? 'Actual warfarin start date' : reviewingWarfarinPlan ? 'Warfarin start date' : 'Planned switching date'}
                    </label>
                    <input
                      id="md-switch-date"
                      type="date"
                      value={switchDate}
                      onChange={(event) =>
                        setSwitchDate(event.target.value)
                      }
                      min={reviewingWarfarinPlan ? undefined : lastDoseDate || undefined}
                      required
                    />
                  </div>

                  <div className="md-field">
                    <label htmlFor="md-switch-time">
                      {checksBridgeCessation ? 'Actual warfarin start time' : reviewingWarfarinPlan ? 'Warfarin start time' : 'Planned switching time'}
                    </label>
                    <input
                      id="md-switch-time"
                      type="time"
                      value={switchTime}
                      onChange={(event) =>
                        setSwitchTime(event.target.value)
                      }
                      required
                    />
                  </div>
                </div>

                {verifiesSubmittedPlan && (
                  <fieldset className="md-grid md-grid-two">
                    <legend>Submitted anticoagulant transition plan</legend>
                    {[
                      ...(currentSwitchAgent === 'Warfarin' ? [['inrTime', 'INR measurement time', 'time']]
                        : currentSwitchAgent === 'UFH' ? []
                        : verifiesSourcePresentation ? [['targetBrand', 'Target product brand', 'text'], ['targetPresentation', 'Target product strength and dosage form', 'text']]
                        : [['currentBrand', currentSwitchAgent === 'LMWH' ? 'Current LMWH active ingredient' : 'Current product brand', 'text']]),
                      ...(isActiveVtePlan(submittedPlanIndication) ? [['targetTreatmentPhase', currentSwitchAgent === 'Fondaparinux' ? 'Verified target VTE phase (After lead-in)' : 'Verified target VTE phase (Initial or Continuation)', 'text']] : []),
                      ...(currentSwitchAgent === 'Fondaparinux' ? [['fondaparinuxLeadInVerified', 'Verified at least five completed days of appropriate therapeutic parenteral anticoagulation (Yes or No)', 'text']] : []),
                      ...(isActiveVtePlan(submittedPlanIndication) ? [['targetUnitsPerDose', 'Tablets per target dose', 'number']] : []),
                      ...((isActiveVtePlan(submittedPlanIndication) || verifiesParenteralPlan) && newAnticoagulant === 'Rivaroxaban'
                        ? [['withFoodConfirmed', 'Rivaroxaban with food confirmed (Yes or No)', 'text']] : []),
                      ['targetDose', 'Proposed target dose (e.g. 5 mg)', 'text'],
                      ['targetFrequency', 'Proposed target frequency including any meal timing', 'text'],
                      ['followUpDate', 'Planned follow-up date', 'date'],
                      ['followUpTime', 'Planned follow-up time', 'time']
                    ].map(([field, label, type]) => (
                      <label key={field} className="md-field">
                        {label}
                        <input type={type} value={submittedPlanInputs[field] || ''}
                          onChange={event => {
                            setVerifiedSubmittedPlanKey(null);
                            setSubmittedPlanInputs(previous => ({ ...previous, [field]: event.target.value }));
                          }} />
                      </label>
                    ))}
                    <label className="md-field">
                      <input type="checkbox" checked={submittedPlanConfirmed} disabled={!submittedPlanKey}
                        onChange={event => setVerifiedSubmittedPlanKey(event.target.checked ? submittedPlanKey : null)} />
                      I verified discontinuation with no planned overlap or bridge, applicable test results, and the documented monitoring plan.
                    </label>
                  </fieldset>
                )}

                {reviewingWarfarinPlan && (
                  <fieldset className="md-grid md-grid-two">
                    <legend>Warfarin transition plan for clinician review</legend>
                    {edoxabanWarfarinOptions && (
                      <label className="md-field">
                        Submitted transition approach
                        <select value={indiaParenteralOnly ? (warfarinPlanInputs.edoxabanOption === 'parenteral' ? 'parenteral' : '') : warfarinPlanInputs.edoxabanOption || 'parenteral'}
                          onChange={event => updateWarfarinPlanField('edoxabanOption', event.target.value)}>
                          {indiaParenteralOnly && <option value="">Select verified parenteral approach</option>}
                          <option value="parenteral">Parenteral bridge</option>
                          {!indiaParenteralOnly && <option value="oral">Oral edoxaban overlap</option>}
                        </select>
                      </label>
                    )}
                    {offersBridgeCessation && (
                      <label className="md-field">
                        Parenteral bridge checkpoint
                        <select value={warfarinPlanInputs.bridgeCheckpoint || 'initiation'}
                          onChange={event => updateWarfarinPlanField('bridgeCheckpoint', event.target.value)}>
                          <option value="initiation">Proposed bridge initiation</option>
                          <option value="cessation">Proposed bridge cessation after actual initiation</option>
                        </select>
                      </label>
                    )}
                    {checksBridgeCessation && (
                      <>
                        {checksEliquisBridge ? <label className="md-field">
                          <input type="checkbox" checked={warfarinPlanInputs.bridgeInrReliable === true}
                            onChange={event => updateWarfarinPlanField('bridgeInrReliable', event.target.checked)} />
                          I verified the acceptable INR range and confirmed that this sample is suitable for assessing warfarin after considering residual apixaban.
                        </label> : <label className="md-field">
                          Clinician confirmed stable INR
                          <select value={warfarinPlanInputs.bridgeStableInr === undefined ? '' : String(warfarinPlanInputs.bridgeStableInr)}
                            onChange={event => updateWarfarinPlanField('bridgeStableInr', event.target.value === '' ? undefined : event.target.value === 'true')}>
                            <option value="">Select</option><option value="true">Yes</option><option value="false">No</option>
                          </select>
                        </label>}
                        <label className="md-field">
                          <input type="checkbox" checked={warfarinPlanInputs.bridgeMonitoringVerified === true}
                            onChange={event => updateWarfarinPlanField('bridgeMonitoringVerified', event.target.checked)} />
                          I verified the continued warfarin regimen and documented INR follow-up after bridge cessation.
                        </label>
                      </>
                    )}
                    {checksOralOverlap && [
                      ['overlapOnceDaily', 'Confirmed once-daily overlap schedule'],
                      ['monitoringVerified', 'Verified the regional pre-dose INR monitoring plan'],
                      ...(normalizedRegulatoryRegion === 'EU' ? [['vkaLoadingPlanned', 'Warfarin loading dose planned']]
                        : [['stableInr', 'Clinician confirmed stable INR for proposed cessation']])
                    ].map(([field, label]) => (
                      <label key={field} className="md-field">
                        {label}
                        <select value={warfarinPlanInputs[field] === undefined ? '' : String(warfarinPlanInputs[field])}
                          onChange={event => updateWarfarinPlanField(field, event.target.value === '' ? undefined : event.target.value === 'true')}>
                          <option value="">Select</option><option value="true">Yes</option><option value="false">No</option>
                        </select>
                      </label>
                    ))}
                    {warfarinPlanFields.map(([field, label]) => (
                      <label key={field} className="md-field">
                        {label}
                        <input type={['inr', 'overlapDose', 'bridgeInrMinimum', 'bridgeInrMaximum'].includes(field) ? 'number' : 'datetime-local'}
                          step={['inr', 'bridgeInrMinimum', 'bridgeInrMaximum'].includes(field) ? '0.01' : undefined}
                          value={warfarinPlanInputs[field] || ''}
                          onChange={event => updateWarfarinPlanField(field, event.target.value)} />
                      </label>
                    ))}
                    <label className="md-field">
                      <input type="checkbox" checked={warfarinPlanConfirmed} disabled={!warfarinPlanKey}
                        onChange={event => setVerifiedWarfarinPlanKey(event.target.checked ? warfarinPlanKey : null)} />
                      I verified the administration record, proposed changes, INR timing and monitoring details.
                    </label>
                  </fieldset>
                )}

                <div className="md-info-note" aria-label="Switching evidence verification">
                  <strong>Source-profile verification</strong>
                  <p>Tick each item only after checking the exact product and applicable official source. These confirmations record review; they do not independently verify the source.</p>
                  <label className="md-field">
                    <input
                      type="checkbox"
                      checked={switchProductIdentityVerified}
                      onChange={(event) => setSwitchProductIdentityVerified(event.target.checked)}
                    />
                    Exact marketed product, presentation and applicable authorization verified
                  </label>
                  <label className="md-field">
                    <input
                      type="checkbox"
                      checked={switchSourceRevisionVerified}
                      onChange={(event) => setSwitchSourceRevisionVerified(event.target.checked)}
                    />
                    {oralGuidanceReview ? 'Both current product labels and Indian expert guidance Table 11 reviewed' : 'Current official source revision verified'}
                  </label>
                  <label className="md-field">
                    <input
                      type="checkbox"
                      checked={switchIndicationMappingVerified}
                      onChange={(event) => setSwitchIndicationMappingVerified(event.target.checked)}
                    />
                    Clinical indication mapped to the correct source profile
                  </label>
                </div>

                {switchingSourceProfile && (
                  <div className="md-info-note md-switch-review" role="status" aria-live="polite">
                    <strong>Evidence profile: {switchingSourceProfile.status === 'EVIDENCE_PROFILE_MATCHED_INR_CRITERION_ONLY' ? 'Matched — INR criterion only' : switchingSourceProfile.status === 'EVIDENCE_PROFILE_MATCHED_TIMING_CRITERION_ONLY' ? (switchingSourceProfile.evidenceKind === 'INDIAN_EXPERT_GUIDANCE' ? 'Matched — expert guidance comparison only' : 'Matched — timing criterion only') : 'Manual review required'}</strong>
                    <p>{switchingSourceProfile.reason || switchingSourceProfile.notice}</p>
                    {switchingSourceProfile.source && (
                      <small>
                        Source: {switchingSourceProfile.source.authority || 'Not identified'}; revision: {switchingSourceProfile.source.revision || 'Not confirmed'}; section: {switchingSourceProfile.source.section || 'Not specified'}.
                      </small>
                    )}
                    <p><strong>Not a switching approval.</strong> No dose, stop/start instruction, transition time or bridging plan is generated by this evidence check. The separate clinical switching review and clinician decision remain necessary.</p>
                  </div>
                )}

                <div className="md-info-note">
                  <strong>Clinical information required</strong>
                  <p>
                    Switching recommendations depend on the drug
                    pair, indication, treatment phase, last dose,
                    renal function and, where applicable, INR.
                    Verify the applicable protocol before making
                    a switching recommendation.
                  </p>
                </div>

                {switchingManagement107 && (
                  <div className="md-info-note md-switch-review" aria-label="Indian transition management review">
                    <strong>Indian transition management — supplementary review</strong>
                    <p>{switchingManagement107.reason}</p>
                    {(['dablexa','abbott india dablexa','xarelto','bayer india xarelto'].includes(String(switchProductName).trim().toLowerCase()) || (String(switchProductName).trim().toLowerCase()==='supexa od' && ((['DVT','PE'].includes(clinicalInfo?.indication) && ((['LMWH','UFH'].includes(currentAnticoagulant) && newAnticoagulant==='Edoxaban') || (currentAnticoagulant==='Edoxaban' && ['LMWH','UFH'].includes(newAnticoagulant)))) || (clinicalInfo?.indication==='NVAF' && ((['Warfarin','LMWH','UFH','Apixaban','Rivaroxaban','Dabigatran'].includes(currentAnticoagulant) && newAnticoagulant==='Edoxaban') || (currentAnticoagulant==='Edoxaban' && ['Apixaban','Rivaroxaban','Dabigatran','LMWH','UFH'].includes(newAnticoagulant))))))) && <>
                      {isWarfarin && !['IN_AFOGATRAN_FROM_VKA','IN_SUPEXA_FROM_VKA'].includes(additionalSwitch?.id) && <label className="md-field">INR collection time for named-product documentary comparison
                        <input type="time" value={switch107InrTime} onChange={event => setSubmittedPlanInputs(previous => ({...previous, inrTime: event.target.value}))} />
                      </label>}
                      <label className="md-field"><input type="checkbox" checked={switch107Confirmed}
                        onChange={event => setVerifiedSwitch107Key(event.target.checked ? switch107Key : null)} />
                        I independently checked both exact products, actual dose/infusion administration, submitted timings and complete clinical safety context. For VTE, I verified the treatment phase and therapeutic lead-in history.
                      </label>
                    </>}
                    <ul>{switchingManagement107.tasks.map(task => <li key={task}>{task}</li>)}</ul>
                    {switchingManagement107.refs.map(ref => <p key={ref.label}>{ref.url ? <a href={ref.url} target="_blank" rel="noopener noreferrer">{ref.label}</a> : ref.label}</p>)}
                    <small>Documentary field comparison only. No start/stop order, bridge dose or prescribing authorization.</small>
                  </div>
                )}
                {switchingReview && (
                  <div
                    className={`md-info-note md-switch-review md-switch-${String(switchingReview.severity || 'review').toLowerCase()}`}
                    role="status"
                    aria-live="polite"
                  >
                    <strong>{switchingReview.title}</strong>
                    {normalizedRegulatoryRegion === 'INDIA' && <p>All recorded transition, INR and follow-up times are interpreted as Indian Standard Time (IST, UTC+05:30).</p>}
                    <p>{switchingReview.message}</p>
                    {switchingReview.assessmentChecks?.issues.length > 0 && <ul>
                      {switchingReview.assessmentChecks.issues.map(issue => <li key={issue}>{issue}</li>)}
                    </ul>}
                    {switchingReview.action && <p>{switchingReview.action}</p>}
                    {switchingReview.sources?.map((source) => (
                      <p key={source.url || source.label}>{source.url ? <a href={source.url} target="_blank" rel="noopener noreferrer">{source.label}</a> : source.label}</p>
                    ))}
                    <small>
                      This is a rule-based transition check, not an order.
                      Confirm the current local product information and
                      obtain prescriber/pharmacist approval before changing therapy.
                    </small>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* OTHER MEDICATIONS */}

          <section className="md-card" id="nc-dose-medications" tabIndex={-1}>
            <div className="md-section-heading">
              <span className="md-section-number">04</span>
              <div>
                <h2>Other medications</h2>
                <p>
                  Add prescribed medicines, OTC medicines and
                  supplements currently used by the patient.
                </p>
              </div>
            </div>

            <div className="md-medication-entry" aria-describedby={pendingMedicationIssue ? "md-pending-entry" : undefined}>
              {pendingMedicationIssue && <p id="md-pending-entry" className="md-info-note" role="status">Unfinished entry: add this medicine or explicitly clear it. DDI screening remains incomplete.</p>}
              <div className="md-grid md-grid-two">
                <div className="md-field md-medication-search-field">
                  <label htmlFor="md-med-name">Medication name</label>
                  <input
                    id="md-med-name"
                    type="text"
                    placeholder="Search generic or brand name (e.g. Amiodarone)"
                    value={medicationEntry.name}
                    onChange={(event) =>
                      updateMedicationEntry('name', event.target.value)
                    }
                    autoComplete="off"
                    spellCheck={false}
                    aria-autocomplete="list"
                    aria-expanded={drugSearchResults.length > 0}
                    aria-controls="md-drug-search-results"
                  />

                  {drugSearchLoading && (
                    <p className="md-helper-text" role="status">
                      Searching medicines...
                    </p>
                  )}

                  {drugSearchError && (
                    <p className="md-error" role="alert">
                      {drugSearchError}
                    </p>
                  )}

                  {drugSearchResults.length > 0 && (
                    <div
                      id="md-drug-search-results"
                      className="md-drug-search-results"
                      role="listbox"
                      aria-label="Medicine search results"
                    >
                      {drugSearchResults.map((drug) => (
                        <button
                          key={`${drug.rxcui}-${drug.rxaui || drug.rank}`}
                          type="button"
                          className="md-drug-search-result"
                          role="option"
                          aria-selected="false"
                          onClick={() => handleSelectDrug(drug)}
                        >
                          <span>{drug.name}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {medicationEntry.source === 'RxNorm' && (
                    medicationEntry.ingredientResolutionStatus === 'resolved' ? (
                      <small className="md-ingredient-status md-ingredient-status--verified" role="status">
                        Ingredient verified
                      </small>
                    ) : (
                      <small className="md-ingredient-status md-ingredient-status--review" role="status">
                        Ingredient verification required — manual clinical review
                      </small>
                    )
                  )}
                </div>

                <div className="md-field">
                  <label htmlFor="md-med-dose">Dose / strength (optional)</label>
                  <input
                    id="md-med-dose"
                    type="text"
                    placeholder="e.g. 200 mg, 5 mg/5 mL"
                    value={medicationEntry.dose}
                    onChange={(event) =>
                      updateMedicationEntry('dose', event.target.value)
                    }
                  />
                  <small>Enter the prescribed dose or product strength if known. Leave blank if unavailable.</small>
                </div>

                <div className="md-field">
                  <label htmlFor="md-med-duration">Duration (optional)</label>
                  <input
                    id="md-med-duration"
                    type="text"
                    placeholder="e.g. 7 days, long-term"
                    value={medicationEntry.duration}
                    onChange={(event) =>
                      updateMedicationEntry('duration', event.target.value)
                    }
                  />
                </div>

                <div className="md-field">
                  <label htmlFor="md-med-indication">Indication / reason for use (optional)</label>
                  <input
                    id="md-med-indication"
                    type="text"
                    placeholder="e.g. Hypertension, pain, infection"
                    value={medicationEntry.indication}
                    onChange={(event) =>
                      updateMedicationEntry('indication', event.target.value)
                    }
                  />
                </div>

                <div className="md-field">
                  <label htmlFor="md-med-route">Route</label>
                  <select
                    id="md-med-route"
                    value={medicationEntry.route}
                    onChange={(event) =>
                      updateMedicationEntry('route', event.target.value)
                    }
                  >
                    <option value="">Route not confirmed</option>
                    <option>Oral</option>
                    <option>Intravenous</option>
                    <option>Subcutaneous</option>
                    <option>Intramuscular</option>
                    <option>Topical</option>
                    <option>Other</option>
                  </select>
                </div>

                <div className="md-field">
                  <label htmlFor="md-med-frequency">Frequency</label>
                  <select
                    id="md-med-frequency"
                    value={medicationEntry.frequency}
                    onChange={(event) =>
                      updateMedicationEntry(
                        'frequency',
                        event.target.value
                      )
                    }
                  >
                    {FREQUENCIES.map((frequency) => (
                      <option key={frequency} value={frequency}>
                        {frequency}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md-field md-full-width">
                  <label htmlFor="md-med-category">
                    Medication category
                  </label>
                  <select
                    id="md-med-category"
                    value={medicationEntry.category}
                    onChange={(event) =>
                      updateMedicationEntry(
                        'category',
                        event.target.value
                      )
                    }
                  >
                    <option>Other</option>
                    <option>Antiplatelet</option>
                    <option>NSAID</option>
                    <option>Anticoagulant</option>
                    <option>Antibiotic / Antifungal</option>
                    <option>Antiepileptic</option>
                    <option>Cardiovascular medicine</option>
                    <option>Herbal / Supplement</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                className="md-add-button"
                onClick={addMedication}
              >
                + Add medication
              </button>
              <button type="button" className="nc79-clear-entry" onClick={clearMedicationEntry} disabled={!pendingMedicationIssue}>Clear unfinished entry</button>
            </div>

            <div className="md-medication-list">
              <div className="md-list-heading">
                <strong>Added medications</strong>
                <span>{medications.length} added</span>
              </div>

              {medications.length === 0 ? (
                <div className="md-empty">
                  No additional medications added yet.
                </div>
              ) : (
                medications.map((medication) => (
                  <div
                    className="md-medication-item"
                    key={medication.id}
                  >
                    <div className="md-medication-icon">
                      {String(medication.name || '?').charAt(0).toUpperCase()}
                    </div>

                    <div className="md-medication-details">
                      <strong>{medication.name || 'Unnamed medicine'}</strong>
                      <span>
                        {medication.dose ? medication.dose : 'Dose not recorded'}
                        {' · '}
                        {medication.route}
                        {' · '}
                        {medication.frequency}
                      </span>
                      {(medication.duration || medication.indication) && (
                        <small>
                          {medication.duration ? `Duration: ${medication.duration}` : ''}
                          {medication.duration && medication.indication ? ' · ' : ''}
                          {medication.indication ? `Reason: ${medication.indication}` : ''}
                        </small>
                      )}
                      <small>{medication.category}</small>
                      {medication.source === 'RxNorm' &&
                        medication.ingredientResolutionStatus !== 'resolved' && (
                          <small className="md-ingredient-status md-ingredient-status--review">
                            Ingredient verification required — manual clinical review
                          </small>
                        )}
                    </div>

                    <button
                      type="button"
                      className="md-remove-button"
                      onClick={() => removeMedication(medication.id)}
                      aria-label={`Remove ${medication.name || 'medicine'}`}
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="md-field md-full-width">
              <label htmlFor="md-medication-reconciliation">
                Medication reconciliation status
              </label>
              <select
                id="md-medication-reconciliation"
                value={medicationReconciliationStatus}
                onChange={(event) => setMedicationReconciliationStatus(event.target.value)}
              >
                <option value="NOT_PERFORMED">Not performed</option>
                <option value="INCOMPLETE">Incomplete — more information or verification required</option>
                <option value="COMPLETE">Complete — all concomitant medicines reviewed and recorded</option>
                <option value="EMPTY_CONFIRMED">No concomitant medicines — explicitly confirmed</option>
              </select>
              <small>
                Select COMPLETE only after checking the patient's current prescription,
                OTC medicines and supplements. Select EMPTY_CONFIRMED only after
                explicitly confirming that the patient takes no concomitant medicines.
                An empty list by itself is not confirmation.
              </small>
              {effectiveMedicationReconciliationStatus !== medicationReconciliationStatus && (
                <small className="md-ingredient-status md-ingredient-status--review" role="status">
                  Reconciliation is treated as INCOMPLETE because the selected status
                  conflicts with the recorded medicines or an ingredient remains unresolved.
                </small>
              )}
              {repeatedRecords.length > 0 && (
                <div className="md-ingredient-status md-ingredient-status--review" role="status">
                  <strong>Possible repeated recorded medicines — review the list</strong>
                  <ul>{repeatedRecords.map(({recorded,positions})=><li key={recorded}>{recorded}: entries {positions.join(', ')}</li>)}</ul>
                  <small>Matching recorded names do not establish therapeutic duplication. Verify actual current medicines, formulation and instructions before removing or changing any entry. Reconciliation status is unchanged.</small>
                </div>
              )}
              <small role="status">
                Effective reconciliation status: {effectiveMedicationReconciliationStatus.replace(/_/g, ' ')}
                {unresolvedMedicationCount > 0
                  ? ` · ${unresolvedMedicationCount} unresolved medicine entry/entries`
                  : ''}
              </small>
            </div>
          </section>

          {/* INDIA HYBRID ADAPTIVE ENGINE CARDS (OPT-IN) */}
          {hybridEngineActive && hybridAdaptiveReview && (
            <IndiaHybridCardsPanel
              evaluation={hybridAdaptiveReview}
              productSelectionState={hybridProductSelection}
              onProductSelectionChange={setHybridProductSelection}
              followUpOverrides={hybridFollowUpOverrides}
              onFollowUpOverride={handleHybridFollowUpChange}
            />
          )}

          {/* LIVE MEDICATION SAFETY REVIEW */}

          <section className="md-card md-interaction-card">
            <div className="md-section-heading">
              <span className="md-section-number">!</span>
              <div>
                <h2>Medication interaction &amp; bleeding-risk review</h2>
                <p>
                  Live screening of the entered medicines against the
                  selected anticoagulant.
                </p>
              </div>
            </div>

            <div className="md-screening-summary">
              <strong>Candidate NOAC being screened:</strong>
              <span>
                {anticoagulantForReview === 'None'
                  ? 'Not selected'
                  : anticoagulantForReview}
              </span>
              <small>
                Region: {regulatoryRegion || 'Not selected'} · CrCl:{' '}
                {laboratoryVitals?.crcl != null && Number(laboratoryVitals.crcl) > 0 && Number.isFinite(Number(laboratoryVitals.crcl))
                  ? `${Number(laboratoryVitals.crcl).toFixed(1)} mL/min`
                  : 'Not available'}
              </small>
            </div>

            {(combinedInteractionAlerts || []).length === 0 ? (
              <div className="md-no-alert">
                <strong>No configured interaction match identified.</strong>
                <p>
                  This does not confirm that the combination is safe.
                  Check every medicine against an up-to-date interaction
                  resource and the relevant product information.
                </p>
              </div>
            ) : (
              <div className="md-alert-list">
                {(combinedInteractionAlerts || []).map((alert, index) => (
                  <article
                    className={`md-alert md-alert-${alert.severity}`}
                    data-clinical-severity={alert.clinicalSeverity || alert.severity}
                    key={`${alert.title}-${alert.medicine}-${index}`}
                  >
                    <div className="md-alert-heading">
                      <strong>{formatClinicalLabel(alert.title)}</strong>
                      <span>
                        {formatClinicalSeverity(alert.clinicalSeverity || alert.severity)}
                      </span>
                    </div>

                    <p className="md-alert-medicine">
                      Medicine: <strong>{alert.medicine}</strong>
                    </p>

                    <p>{alert.explanation}</p>

                    <div className="md-alert-action">
                      <strong>Recommended review:</strong>
                      <p>{alert.action}</p>
                    </div>

                    {(alert.evidenceRefs || alert.evidence) && (
                      <p className="md-alert-evidence">
                        <strong>Evidence reference:</strong>{' '}
                        {formatClinicalEvidence(alert.evidenceRefs || alert.evidence)}
                      </p>
                    )}

                    {Array.isArray(alert.sources) && alert.sources.length > 1 && (
                      <small className="md-alert-duplicate-note">
                        Combined duplicate alert from {alert.sources.length} screening rule(s).
                      </small>
                    )}
                  </article>
                ))}
              </div>
            )}

            {interactionReview.managementReview && (
              <details className="md-screening-disclaimer" open>
                <summary><strong>Interaction management checklist — Indian PI first</strong></summary>
                <p>Review priorities only. Foreign references are not Indian dosing instructions. No automatic prescription change or clearance.</p>
                {interactionReview.managementReview.combined.map(message => <p key={message}><strong>{message}</strong></p>)}
                {interactionReview.managementReview.rows.map((row, index) => (
                  <article key={`${row.medicationIndex}-${row.ingredient}-${index}`}>
                    <h4>{row.name} · {row.priority.replaceAll('_', ' ')}</h4>
                    {row.indianFindings.map(finding => <p key={finding.code}><strong>Indian product evidence:</strong> {finding.finding} {finding.management} <small>{finding.sources.map(source => `${source.documentTitle} · ${source.section}`).join('; ')}</small></p>)}
                    {row.actions.map(action => <p key={action}>{action}</p>)}
                    <IndiaProductDdiEvidence110 evidence={row.productEvidence110} />
                    {row.foreignReference && <p><strong>Supplementary USA reference:</strong> {row.foreignReference.statement} <a href={row.foreignReference.url} target="_blank" rel="noopener noreferrer">{row.foreignReference.document} §{row.foreignReference.section}</a></p>}
                  </article>
                ))}
              </details>
            )}
            <p className="md-screening-status" role="status">
              <strong>DDI screening status: {pendingMedicationIssue ? 'INCOMPLETE' : interactionReview.screeningStatus}</strong>
              {!pendingMedicationIssue && interactionReview.screeningStatus === 'COMPLETED'
                ? ' Screening execution and medication coverage checks completed; this does not establish that the regimen is safe.'
                : interactionReview.screeningStatus === 'NOT_RUN'
                  ? ' No NOAC interaction screen was run. Select a NOAC to begin assessment.'
                  : !pendingMedicationIssue && indiaProductEvidenceOnlyDdiHold(interactionReview)
                    ? ' ' + indiaProductEvidenceHoldMessage
                    : ' Screening coverage is incomplete. Resolve all unidentified or unclassified medicines and confirm medication reconciliation.'}
            </p>
            <div className="md-screening-disclaimer">
              {pendingMedicationIssue ? pendingMedicationIssue : interactionReview.disclaimer}
            </div>
          </section>

          {/* RIVAROXABAN REGIONAL RULE REVIEW */}
          {rivaroxabanReview && (
            <section className="md-card md-interaction-card" aria-live="polite">
              <div className="md-section-heading">
                
                <div>
                  <h2>Rivaroxaban regional clinical-rule screening</h2>
                  <p>
                    Additional indication, renal, hepatic, bleeding and
                    interaction checks using the selected regional rule set.
                  </p>
                </div>
              </div>

              <div className="md-screening-summary">
                <strong>Assessment status:</strong>
                <span className="md-assessment-status">
  {formatClinicalStatus(rivaroxabanReview.status)}
</span>
                <small>
                  Age: {rivaroxabanReview.raw?.age ?? patient?.age ?? 'Not supplied'} years ·
                  Adult assessment: {rivaroxabanReview.raw?.adultAssessmentAllowed ? 'Allowed' : 'Stopped'} ·
                  Region: {rivaroxabanReview.raw?.region || regulatoryRegion || 'Not selected'} ·
                  Indication: {rivaroxabanReview.raw?.indication || clinicalInfo?.indication || 'Not supplied'}
                </small>
              </div>

              {Array.isArray(rivaroxabanReview.flags) &&
              rivaroxabanReview.flags.filter((flag) => !rivaroxabanDdiCodes.has(flag.code) && !String(flag.code || '').startsWith('DDI_')).length > 0 ? (
                <div className="md-alert-list">
                  {rivaroxabanReview.flags
                    .filter((flag) => !rivaroxabanDdiCodes.has(flag.code) && !String(flag.code || '').startsWith('DDI_'))
                    .map((flag, index) => (
                    <article
                      className={`md-alert ${getClinicalAlertClass(flag.severity)}`}
                      key={`${flag.code || 'riva-flag'}-${index}`}
                    >
                      <div className="md-alert-heading">
                        <strong>
  {formatRivaroxabanRuleTitle(flag.code)}
</strong>
                        <span>{formatClinicalSeverity(flag.severity)}</span>
                      </div>
                      <p>{flag.message}</p>
                      {(flag.evidenceRefs || flag.evidence) && (
                        <p className="md-alert-evidence">
                          <strong>Evidence reference:</strong>{' '}
                          {formatClinicalEvidence(flag.evidenceRefs || flag.evidence)}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <div className="md-no-alert">
                  <strong>No additional non-DDI Rivaroxaban rule flags.</strong>
                  <p>
                    This is not proof of safety or prescribing suitability.
                    Complete the clinical review and verify the current local
                    product information.
                  </p>
                </div>
              )}

              <div className="md-screening-disclaimer">
                {rivaroxabanReview.disclaimer}
              </div>
            </section>
          )}

          {/* DRUG-SPECIFIC RULE INPUTS */}
          {['Apixaban', 'Dabigatran', 'Edoxaban', 'Rivaroxaban'].includes(anticoagulantForReview) && (
            <section className="md-card md-interaction-card" id="nc-dose-med-safety" tabIndex={-1}>
              <div className="md-section-heading">
                <span className="md-section-number">05</span>
                <div>
                  <h2>Additional clinical safety confirmations</h2>
                  <p>Unknown values are not treated as negative findings. Confirm these with the clinical record before interpreting the rule review. Some confirmations are only consumed by specific drug rule sets.</p>
                </div>
              </div>
              <div className="md-grid md-grid-two">
                {anticoagulantForReview === 'Apixaban' && (
                  <div className="md-field">
                    {['india', 'in'].includes(String(regulatoryRegion || '').trim().toLowerCase()) ? (
                      <>
                        <label htmlFor="md-apixaban-profile">Apixaban product-information profile</label>
                        <select id="md-apixaban-profile" value={apixabanProfile} onChange={(e) => setApixabanProfile(e.target.value)}>
                          <option value="">Select India product profile — required</option>
                          <option value="PFIZER_INDIA_PI">Pfizer India Eliquis PI (April 2025)</option>
                          <option value="DR_REDDY_PI">Dr. Reddy's supplied PI — research reference only (jurisdiction unverified)</option>
                          <option value="APIGY_PI">APIGY supplied PI — research reference only (jurisdiction unverified)</option>
                        </select>
                        <small>Select the exact India product-information profile. Confirm the current marketed pack and authorisation before clinical use.</small>
                      </>
                    ) : ['usa', 'us', 'united states'].includes(String(regulatoryRegion || '').trim().toLowerCase()) ? (
                      <>
                        <label>Apixaban reference profile</label>
                        <p>US FDA Eliquis Prescribing Information — revised June 2026</p>
                        <small>Profile is selected from the USA region. It is not interchangeable with the EU or India profile.</small>
                      </>
                    ) : ['eu', 'eea', 'europe', 'european union'].includes(String(regulatoryRegion || '').trim().toLowerCase()) ? (
                      <>
                        <label>Apixaban reference profile</label>
                        <p>EMA Eliquis SmPC — revision 10 April 2026</p>
                        <small>Profile is selected from the EU region. It is not interchangeable with the USA or India profile.</small>
                      </>
                    ) : (
                      <small>Select India, USA or EU before reviewing Apixaban.</small>
                    )}
                  </div>
                )}
                {indiaProfile && (
                  <label className="md-field">
                    <input type="checkbox" checked={Boolean(confirmedIndiaProfile)}
                      onChange={e => setIndiaProductVerification(e.target.checked ? indiaAssessmentKey : null)} />
                    <span>I verified the exact {indiaProfile === 'RIVAXA' ? 'Abbott Rivaxa' : 'Pfizer India Eliquis'} pack,
                      current Indian authorization, applicable prescribing information and indication for this assessment.</span>
                  </label>
                )}
                {regionalSevereKey && (
                  <label className="md-field">
                    <input type="checkbox" checked={rivaroxabanRegionalSevereContinuationConfirmed}
                      onChange={event => setVerifiedRegionalSevereKey(event.target.checked ? regionalSevereKey : null)} />
                    The prescriber verified the regional product, stable renal function without dialysis, and reviewed the limited data and bleeding surveillance plan.
                  </label>
                )}
                {canReviewRivaroxabanRenalContinuation && (
                  <div className="md-field">
                    <label htmlFor="md-rivaroxaban-renal-continuation">Prescriber-confirmed renal continuation plan</label>
                    <select id="md-rivaroxaban-renal-continuation"
                      value={rivaroxabanRenalContinuationConfirmed ? 'PK_REDUCTION' : rivaroxabanRenalStandardConfirmed ? 'STANDARD' : ''}
                      onChange={event => setRivaroxabanRenalSelection(event.target.value
                        ? { key: rivaroxabanRenalKey, choice: event.target.value } : null)}>
                      <option value="">Not confirmed — review required</option>
                      <option value="STANDARD">Standard 20 mg — bleeding risk does not outweigh recurrence risk</option>
                      <option value="PK_REDUCTION">PK-based 15 mg — bleeding risk outweighs recurrence risk</option>
                    </select>
                    <small>Select only the plan explicitly confirmed by the prescriber after assessing bleeding and recurrence risks. The reduced option is based on PK modelling, not clinical outcome studies in this setting.</small>
                  </div>
                )}
                {usRivaroxabanSevereKey && (
                  <label className="md-field">
                    <input type="checkbox" checked={usRivaroxabanVteSevereRenalConfirmed}
                      onChange={event => setVerifiedUsRivaroxabanSevereKey(event.target.checked ? usRivaroxabanSevereKey : null)} />
                    The prescriber verified U.S. Xarelto, stable renal function without dialysis, reviewed the limited clinical data, and documented close surveillance for blood loss.
                  </label>
                )}
                {canReviewApixabanRenal && (
                  <label className="md-field">
                    <input type="checkbox" checked={apixabanSevereRenalConfirmed}
                      onChange={event => setVerifiedApixabanRenalKey(event.target.checked ? apixabanRenalKey : null)} />
                    The prescriber verified the exact regional Eliquis label, stable renal function without dialysis,
                    and reviewed bleeding risk and monitoring for this indication.
                  </label>
                )}
                {canReviewApixabanAdjustment && (
                  <label className="md-field">
                    <input type="checkbox" checked={usApixabanUnadjustedRegimenConfirmed}
                      onChange={event => setVerifiedApixabanAdjustmentKey(event.target.checked ? apixabanAdjustmentKey : null)} />
                    <span>The prescriber confirmed that {isInitialApixabanVte ? '10 mg' : '5 mg'} twice daily is the unadjusted U.S. Eliquis regimen
                      and verified the single oral inhibitor and medication reconciliation.</span>
                  </label>
                )}
                {regionalSevereInitialOrExtendedKey !== null && (
                  <label className="md-field">
                    <input type="checkbox" checked={rivaroxabanRegionalSevereInitialOrStandardExtended}
                      onChange={event => setVerifiedRegionalSevereInitialOrExtendedKey(event.target.checked ? regionalSevereInitialOrExtendedKey : null)} />
                    <span>The prescriber verified the exact local product, indication and treatment phase, confirmed stable non-dialysis CrCl, and documented renal and bleeding surveillance.</span>
                  </label>
                )}
                {regionalOrthoSevereKey !== null && (
                  <label className="md-field">
                    <input type="checkbox" checked={rivaroxabanRegionalOrthoSevereRenalConfirmed}
                      onChange={event => setVerifiedRegionalOrthoSevereKey(event.target.checked ? regionalOrthoSevereKey : null)} />
                    <span>The prescriber verified the exact local product and postoperative first-dose plan, confirmed stable non-dialysis CrCl, and documented renal and bleeding surveillance.</span>
                  </label>
                )}
                {usVascularOrOrthoSevereKey !== null && (
                  <label className="md-field">
                    <input type="checkbox" checked={usRivaroxabanVascularOrOrthoSevereRenalConfirmed}
                      onChange={event => setVerifiedUsVascularOrOrthoSevereKey(event.target.checked ? usVascularOrOrthoSevereKey : null)} />
                    <span>The prescriber verified the exact U.S. Xarelto product and this indication, confirmed stable non-dialysis CrCl, and documented renal and bleeding surveillance.</span>
                  </label>
                )}
                {nvafRivaroxabanSevereKey !== null && (
                  <label className="md-field">
                    <input type="checkbox" checked={rivaroxabanNvafSevereRenalConfirmed}
                      onChange={event => setVerifiedNvafRivaroxabanSevereKey(event.target.checked ? nvafRivaroxabanSevereKey : null)} />
                    <span>The prescriber verified the regional Xarelto label and NVAF eligibility, stable non-dialysis CrCl, bleeding risk and the renal and bleeding surveillance plan.</span>
                  </label>
                )}
                {canReviewRivaroxabanExtended && (
                  <label className="md-field">
                    <input type="checkbox" checked={rivaroxabanExtendedHighRiskSelected}
                      onChange={event => setVerifiedRivaroxabanExtendedKey(event.target.checked ? rivaroxabanExtendedKey : null)} />
                    <span>{moderateExtendedRenalContext
                      ? 'The prescriber confirmed stable moderate renal impairment without dialysis, confirmed that bleeding risk does not outweigh recurrence risk, and selected the label’s 20 mg extended-prevention option.'
                      : 'The prescriber assessed recurrence and bleeding risks and selected the label’s 20 mg extended-prevention option.'}</span>
                  </label>
                )}
                {canReviewPradaxaPgp && (
                  <label className="md-field">
                    <input type="checkbox" checked={usPradaxaPgpProductConfirmed}
                      onChange={event => setVerifiedPradaxaPgpKey(event.target.checked ? pradaxaPgpKey : null)} />
                    I verified U.S. Pradaxa capsules, current renal function and the reconciled oral P-gp inhibitor against the current label.
                  </label>
                )}
                {canReviewEdoxabanPgp && (
                  <label className="md-field">
                    <input type="checkbox" checked={edoxabanPgpProductConfirmed}
                      onChange={event => setVerifiedEdoxabanPgpKey(event.target.checked ? edoxabanPgpKey : null)} />
                    I verified the exact regional edoxaban product and the reconciled oral P-gp inhibitor against its current label.
                  </label>
                )}
                {canReviewSavaysaShortTerm && (
                  <label className="md-field">
                    <input type="checkbox" checked={savaysaShortTermPgpConfirmed} disabled={!edoxabanPgpProductConfirmed}
                      onChange={event => setVerifiedSavaysaShortTermKey(event.target.checked ? edoxabanPgpKey : null)} />
                    The prescriber verified short-term oral inhibitor use for acute VTE and documented reassessment when it ends.
                  </label>
                )}
                {isOrthoPradaxa && (
                  <div className="md-field">
                    <label htmlFor="md-ortho-pradaxa-strength">Verified postoperative Pradaxa hard capsule</label>
                    <select id="md-ortho-pradaxa-strength" value={orthopaedicPradaxaCapsuleStrength}
                      onChange={e => setPradaxaVerification({ assessmentKey: pradaxaAssessmentKey, strength: e.target.value })}>
                      <option value="">Select verified strength</option>
                      {normalizedRegulatoryRegion === 'EU' && <option value="75 mg">75 mg</option>}
                      <option value="110 mg">110 mg</option>
                    </select>
                    <label>
                      <input type="checkbox" checked={orthopaedicPradaxaPlanConfirmed} disabled={!orthopaedicPradaxaCapsuleStrength}
                        onChange={e => setPradaxaVerification({ ...pradaxaVerification, clinicalReview: e.target.checked })} />
                      I verified the regional label, surgery date, dosing phase, and dose history or planned first dose with the operating team.
                      I confirmed no dialysis, stable renal function, and a current prophylaxis plan.
                    </label>
                  </div>
                )}
                {isEuPradaxa && !isOrthoPradaxa && (
                  <div className="md-field">
                    <label htmlFor="md-pradaxa-strength">Verified EMA Pradaxa hard capsule</label>
                    <select
                      id="md-pradaxa-strength"
                      value={euPradaxaCapsuleStrength}
                      onChange={(e) => setPradaxaVerification({
                        assessmentKey: pradaxaAssessmentKey,
                        strength: e.target.value,
                        clinicalReview: false
                      })}
                    >
                      <option value="">Select after verifying the product and current SmPC</option>
                      <option value="110 mg">Pradaxa 110 mg hard capsule</option>
                      <option value="150 mg">Pradaxa 150 mg hard capsule</option>
                    </select>
                    <p><a href="https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf" target="_blank" rel="noopener noreferrer">EMA Pradaxa SmPC</a></p>
                    <label>
                      <input
                        type="checkbox"
                        checked={euPradaxaClinicalReviewConfirmed}
                        disabled={!euPradaxaCapsuleStrength}
                        onChange={(e) => setPradaxaVerification({
                          assessmentKey: pradaxaAssessmentKey,
                          strength: euPradaxaCapsuleStrength,
                          clinicalReview: e.target.checked
                        })}
                      />
                      Confirm the adult label indication, including an NVAF risk factor where applicable. Confirm stable renal function, ability to swallow the capsule whole, and that no contraindication or additional unreviewed risk is present.
                    </label>
                    <label htmlFor="md-pradaxa-gi-condition">Documented gastrointestinal condition for individualized dosing</label>
                    <select id="md-pradaxa-gi-condition" value={euPradaxaGiCondition}
                      disabled={!euPradaxaClinicalReviewConfirmed}
                      onChange={e => setPradaxaVerification({
                        ...pradaxaVerification, giCondition: e.target.value, individualized: false, highRisk: false
                      })}>
                      <option value="">No gastrointestinal condition recorded for this review</option>
                      <option value="GASTRITIS">Gastritis</option>
                      <option value="ESOPHAGITIS">Esophagitis</option>
                      <option value="GASTROESOPHAGEAL_REFLUX">Gastroesophageal reflux</option>
                    </select>
                    {canReviewIndividualizedPradaxa && (
                      <label>
                        <input type="checkbox" checked={euPradaxaIndividualizedReviewConfirmed}
                          disabled={!euPradaxaClinicalReviewConfirmed}
                          onChange={e => setPradaxaVerification({ ...pradaxaVerification, individualized: e.target.checked })} />
                        The prescriber selected the recorded strength after reviewing thromboembolic and bleeding risk. For a reduced VTE dose, I reviewed the EMA PK/PD evidence limitation.
                      </label>
                    )}
                    {euPradaxaCapsuleStrength === '110 mg' && (
                      <label>
                        <input type="checkbox" checked={euPradaxaHighBleedingRiskConfirmed}
                          disabled={!euPradaxaClinicalReviewConfirmed}
                          onChange={e => setPradaxaVerification({ ...pradaxaVerification, highRisk: e.target.checked, individualized: false })} />
                        The prescriber documented high bleeding risk and considered the reduced 110 mg regimen appropriate.
                      </label>
                    )}
                    {canReviewPradaxaVtePgp && (
                      <label>
                        <input type="checkbox" checked={euPradaxaVtePgpReviewConfirmed}
                          disabled={!euPradaxaClinicalReviewConfirmed || euPradaxaCapsuleStrength !== '110 mg'}
                          onChange={e => setPradaxaVerification({ ...pradaxaVerification, vtePgp: e.target.checked })} />
                        I reviewed the EMA reduced VTE regimen for verified oral verapamil and its PK/PD evidence limitation with the prescriber.
                      </label>
                    )}
                    {isOlderPradaxaVte && (
                      <label>
                        <input type="checkbox" checked={euPradaxaOlderVteReviewConfirmed}
                          disabled={!euPradaxaClinicalReviewConfirmed || euPradaxaCapsuleStrength !== '110 mg'}
                          onChange={e => setPradaxaVerification({ ...pradaxaVerification, olderVte: e.target.checked })} />
                        I reviewed the EMA lower-dose VTE criterion for age 80 or older and its PK/PD evidence limitation with the prescriber.
                      </label>
                    )}
                  </div>
                )}
                <div className="md-field">
                  <label htmlFor="md-hypersensitivity">Severe hypersensitivity to the selected anticoagulant or its excipients?</label>
                  <select id="md-hypersensitivity" value={severeHypersensitivity} onChange={(e) => setSevereHypersensitivity(e.target.value)}>
                    <option>Unknown</option><option>Yes</option><option>No</option>
                  </select>
                </div>
                <div className="md-field">
                  <label htmlFor="md-hepatic-coagulopathy">Hepatic disease with coagulopathy and clinically relevant bleeding risk?</label>
                  <select id="md-hepatic-coagulopathy" value={hepaticCoagulopathy} onChange={(e) => setHepaticCoagulopathy(e.target.value)}>
                    <option>Unknown</option><option>Yes</option><option>No</option>
                  </select>
                </div>
                <div className="md-field">
                  <label htmlFor="md-triple-aps">Confirmed triple-positive antiphospholipid syndrome?</label>
                  <select id="md-triple-aps" value={triplePositiveAPS} onChange={(e) => setTriplePositiveAPS(e.target.value)}>
                    <option>Unknown</option><option>Yes</option><option>No</option>
                  </select>
                  <small>A general APS history is not equivalent to confirmed triple-positive APS.</small>
                </div>
                <div className="md-field">
                  <label htmlFor="md-breastfeeding">Breastfeeding?</label>
                  <select id="md-breastfeeding" value={breastfeeding} onChange={(e) => setBreastfeeding(e.target.value)}>
                    <option>Unknown</option><option>Yes</option><option>No</option>
                  </select>
                </div>
              </div>
            </section>
          )}

          {/* APixaban / Dabigatran / Edoxaban REGIONAL RULE REVIEW */}
          {additionalClinicalRuleReview && (
            <section className="md-card md-interaction-card" aria-live="polite">
              <div className="md-section-heading">
                
                <div>
                  <h2>{additionalClinicalRuleReview.drug} regional clinical-rule screening</h2>
                  <p>Indication, renal, hepatic, bleeding and medicine-list checks. The engine does not place an order or change treatment.</p>
                </div>
              </div>
              <div className="md-screening-summary">
                <strong>Assessment status:</strong>
                <span className="md-assessment-status">{formatClinicalStatus(additionalClinicalRuleReview.status)}</span>
                <small>Age: {patient?.age ?? 'Not supplied'} years · Weight: {patient?.weight ?? 'Not supplied'} kg · CrCl: {laboratoryVitals?.crcl != null && Number(laboratoryVitals.crcl) > 0 && Number.isFinite(Number(laboratoryVitals.crcl)) ? `${Number(laboratoryVitals.crcl).toFixed(1)} mL/min` : 'Not available'} · Region: {regulatoryRegion || 'Not selected'} · Indication: {clinicalInfo?.indication || 'Not supplied'}</small>
              </div>
              {additionalClinicalRuleReview.flags?.length ? (
                <div className="md-alert-list">
                  {additionalClinicalRuleReview.flags
                .filter((flag) => !String(flag.code || '').startsWith('DDI_'))
                .map((flag, index) => (
                    <article className={`md-alert ${getClinicalAlertClass(flag.severity)}`} key={`${flag.code || 'clinical-flag'}-${index}`}>
                      <div className="md-alert-heading"><strong>{formatRivaroxabanRuleTitle(flag.code)}</strong><span>{formatClinicalSeverity(flag.severity)}</span></div>
                      <p>{flag.message}</p>
                      {(flag.evidenceRefs || flag.evidence) && (
                        <p className="md-alert-evidence">
                          <strong>Evidence reference:</strong>{' '}
                          {formatClinicalEvidence(flag.evidenceRefs || flag.evidence)}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <div className="md-no-alert"><strong>No configured flags were returned.</strong><p>This is not proof of safety, eligibility or prescribing suitability.</p></div>
              )}
              <div className="md-screening-disclaimer">{additionalClinicalRuleReview.disclaimer}</div>
              {additionalClinicalRuleReview.drug === 'Apixaban' && doseCandidateReview.candidate && (
                <div className="md-screening-disclaimer"><strong>Research output retained, not an order:</strong> the rule engine returned a dose candidate. It is intentionally not displayed as a prescribing instruction; verify the underlying product information and validation status.</div>
              )}
            </section>
          )}

          {normalizedRegulatoryRegion === 'INDIA' && <IndiaDoseOutcomePanel assessment={{
            region:regulatoryRegion, indication:clinicalInfo?.indication, drug:anticoagulantForReview,
            profile:confirmedIndiaProfile, doseReview:doseCandidateReview, ddi:boundInteractionReview, ddiContextIssue:pendingMedicationIssue,
            switching:switchingReview, isSwitching, target:newAnticoagulant
          }} onCorrect={onDoseCorrection} continuityObservations={continuityObservations} regimenInput={{region:regulatoryRegion,drug:anticoagulantForReview,currentAnticoagulant,currentDose,currentFrequency,isSwitching,clinicalInfo,patient,laboratoryVitals,medications,adherence,missedDoses,medicationReconciliationStatus:effectiveMedicationReconciliationStatus,additionalSafety:{severeHypersensitivity,hepaticCoagulopathy,triplePositiveAPS,breastfeeding}}} />}

          <IndiaContinuityRecordPanel context={continuityInput} record={indiaContinuityRecord} onRecord={setIndiaContinuityRecord}/>

          {/* ADHERENCE */}

          <section className="md-card">
            <div className="md-section-heading">
              <span className="md-section-number">06</span>
              <div>
                <h2>Medication adherence</h2>
                <p>
                  Record the patient's reported medication-taking
                  behaviour.
                </p>
              </div>
            </div>

            <div className="md-grid md-grid-two">
              <div className="md-field">
                <label htmlFor="md-adherence">
                  Overall adherence
                </label>
                <select
                  id="md-adherence"
                  value={adherence}
                  onChange={(event) =>
                    setAdherence(event.target.value)
                  }
                >
                  <option>Good</option>
                  <option>Partial</option>
                  <option>Poor</option>
                  <option>Unknown</option>
                </select>
              </div>

              <div className="md-field">
                <label htmlFor="md-missed">
                  Recent missed doses?
                </label>
                <select
                  id="md-missed"
                  value={missedDoses}
                  onChange={(event) =>
                    setMissedDoses(event.target.value)
                  }
                >
                  <option>No</option>
                  <option>Yes</option>
                  <option>Unknown</option>
                </select>
              </div>
            </div>

            <div className="md-field md-notes-field">
              <label htmlFor="md-med-notes">
                Additional medication notes (optional)
              </label>
              <textarea
                id="md-med-notes"
                rows="3"
                placeholder="Enter relevant medication history, OTC use or other details..."
                value={otherMedicationNotes}
                onChange={(event) =>
                  setOtherMedicationNotes(event.target.value)
                }
              />
            </div>
          </section>

          {error && (
            <div className="md-error" role="alert">
              {error}
            </div>
          )}

          <div className="md-footer">
            <button
              type="button"
              className="md-back-button"
              onClick={() => {
                if (typeof onBack === 'function') onBack();
              }}
            >
              ← Back
            </button>

            <button type="submit" className="md-continue-button">
              Next: Clinical Rule Review →
            </button>
          </div>

          <p className="md-disclaimer">
            Medication information must be verified against the
            patient's medication record. Interaction and switching
            decisions require review by an appropriately qualified
            healthcare professional.
          </p>

        </form>
      </div>
    </div>
  );
}

export default MedicationDetails;




