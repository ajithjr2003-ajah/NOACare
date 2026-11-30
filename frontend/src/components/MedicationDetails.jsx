import { useEffect, useState } from 'react';
import './MedicationDetails.css';
import { analyzeNoacInteractions, mergeNoacAlerts } from './medicationInteractionChecker';
import { evaluateRivaroxabanRules } from '../clinicalRules/rivaroxabanRules';
import { evaluateAnticoagulantSwitch } from './anticoagulantSwitchRules';
import { evaluateNoacClinicalRules } from './noacClinicalRuleAdapter';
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

const ANTICOAGULANTS = [
  'None',
  'Warfarin',
  'Dabigatran',
  'Apixaban',
  'Rivaroxaban',
  'Edoxaban',
  'Unfractionated heparin (UFH)',
  'Low-molecular-weight heparin (LMWH)',
  'Other'
];

const FREQUENCIES = [
  'Once daily',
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
  route: 'Oral',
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
  clinicalInfo = {},
  laboratoryVitals = {},
  regulatoryRegion = '',
  initialData = {},
  onBack,
  onNext,
  onDraftChange
}) {
  const [currentAnticoagulant, setCurrentAnticoagulant] = useState(
    initialData.currentAnticoagulant || 'None'
  );

  const [currentDose, setCurrentDose] = useState(
    initialData.currentDose || ''
  );

  const [currentFrequency, setCurrentFrequency] = useState(
    initialData.currentFrequency || 'Once daily'
  );

  const [lastDoseDate, setLastDoseDate] = useState(
    initialData.lastDoseDate || ''
  );

  const [lastDoseTime, setLastDoseTime] = useState(
    initialData.lastDoseTime || ''
  );

  const [isSwitching, setIsSwitching] = useState(
    initialData.isSwitching || 'No'
  );

  const [newAnticoagulant, setNewAnticoagulant] = useState(
    initialData.newAnticoagulant || ''
  );

  const [switchReason, setSwitchReason] = useState(
    initialData.switchReason || ''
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

  const [medicationEntry, setMedicationEntry] = useState(() => ({
    ...EMPTY_MEDICATION,
    ...(initialData.medicationEntry || {})
  }));
  // RxNorm medicine autocomplete state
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
    initialData.adherence || 'Good'
  );

  const [missedDoses, setMissedDoses] = useState(
    initialData.missedDoses || 'No'
  );

  const [otherMedicationNotes, setOtherMedicationNotes] = useState(
    initialData.otherMedicationNotes || ''
  );

  // Explicit confirmations required by selected product-information pathways.
  const [apixabanProfile, setApixabanProfile] = useState(initialData.apixabanProfile || '');
  const [severeHypersensitivity, setSevereHypersensitivity] = useState(initialData.severeHypersensitivity || 'Unknown');
  const [hepaticCoagulopathy, setHepaticCoagulopathy] = useState(initialData.hepaticCoagulopathy || 'Unknown');
  const [triplePositiveAPS, setTriplePositiveAPS] = useState(initialData.triplePositiveAPS || 'Unknown');
  const [breastfeeding, setBreastfeeding] = useState(initialData.breastfeeding || 'Unknown');

  const [error, setError] = useState('');

  // Search RxNorm as the user types. The debounce and AbortController
  // prevent stale requests from replacing newer search results.
  useEffect(() => {
    const query = String(medicationEntry.name || '').trim();

    if (selectedRxNormId) {
      setDrugSearchResults([]);
      setDrugSearchError('');
      return undefined;
    }

    if (query.length < 2) {
      setDrugSearchResults([]);
      setDrugSearchError('');
      setDrugSearchLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(async () => {
      setDrugSearchLoading(true);
      setDrugSearchError('');

      try {
        const response = await fetch(
          `http://localhost:5000/api/drugs/search?q=${encodeURIComponent(query)}`,
          { signal: controller.signal }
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

  const switchingReview = isSwitching === 'Yes'
    ? evaluateAnticoagulantSwitch({
        currentAnticoagulant,
        newAnticoagulant,
        region: regulatoryRegion,
        indication:
          clinicalInfo?.indication ||
          clinicalInfo?.primaryIndication ||
          clinicalInfo?.condition,
        age: patient?.age,
        inr,
        inrDate,
        lastDoseDate,
        lastDoseTime,
        switchDate,
        switchTime,
        crcl: laboratoryVitals?.crcl,
        today: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
      })
    : null;

  const anticoagulantForReview =
  isSwitching === 'Yes' && newAnticoagulant
    ? newAnticoagulant
    : currentAnticoagulant;

const rawInteractionReview = analyzeNoacInteractions({
  anticoagulant: anticoagulantForReview,
  // Pass structured medicine records to the checker. Verified RxNorm
  // ingredients are screened by the DDI engine; unresolved products require
  // manual review. Concomitant-drug dose fields remain context unless a
  // curated, evidence-backed rule explicitly uses them.
  medications,
  crcl: laboratoryVitals?.crcl,
  indication: clinicalInfo?.indication || clinicalInfo?.primaryIndication || clinicalInfo?.condition,
  regulatoryRegion,
  anticoagulantDose:
    anticoagulantForReview === currentAnticoagulant ? currentDose : '',
  anticoagulantFrequency:
    anticoagulantForReview === currentAnticoagulant ? currentFrequency : ''
});

// Defensive defaults: an incomplete checker response must never crash Step 4
// or be presented as proof that a combination is safe.
const interactionReview = {
  ...rawInteractionReview,
  alerts: Array.isArray(rawInteractionReview?.alerts)
    ? rawInteractionReview.alerts
    : [],
  disclaimer: rawInteractionReview?.disclaimer ||
    'Interaction screening is incomplete. Verify every medicine using an up-to-date interaction resource and the applicable product information.'
};

  // Rivaroxaban-specific regional screening is an additional layer.
  // It does not replace the existing interaction checker.
  const isRivaroxabanForReview =
    String(anticoagulantForReview || '').trim().toLowerCase() === 'rivaroxaban';

  const childPughCategory =
    laboratoryVitals?.childPugh?.category ||
    laboratoryVitals?.childPughCategory ||
    (typeof laboratoryVitals?.childPugh === 'string'
      ? laboratoryVitals.childPugh
      : '');

  const activeBleedingReported =
    clinicalInfo?.activeMajorBleeding === 'Yes' ||
    laboratoryVitals?.activeBleeding === 'Yes';

  const rawRivaroxabanReview = isRivaroxabanForReview
    ? evaluateRivaroxabanRules({
        age: patient?.age,
        region: regulatoryRegion,
        indication:
          clinicalInfo?.indication ||
          clinicalInfo?.primaryIndication ||
          clinicalInfo?.condition,
        crcl: laboratoryVitals?.crcl ?? null,
        childPugh: childPughCategory || undefined,
        liverDisease: laboratoryVitals?.liverDisease || 'Unknown',
        cirrhosis: laboratoryVitals?.cirrhosis || 'Unknown',
        pregnant: clinicalInfo?.pregnancy === 'Yes',
        activeBleeding: activeBleedingReported,
        // No coagulopathy field exists in the supplied Step 2/3 components.
        // Do not infer hepatic coagulopathy from liver enzymes or INR.
        concomitantMedications: medications.flatMap((medicine) => {
          const verifiedIngredients =
            medicine?.ingredientResolutionStatus === 'resolved' &&
            Array.isArray(medicine?.ingredients)
              ? medicine.ingredients.map((ingredient) => ingredient?.name).filter(Boolean)
              : [];
          return [medicine?.name, ...verifiedIngredients].filter(Boolean);
        })
      })
    : null;

  const bleedingStatusConfirmed =
    clinicalInfo?.activeMajorBleeding === 'Yes' ||
    clinicalInfo?.activeMajorBleeding === 'No' ||
    laboratoryVitals?.activeBleeding === 'Yes' ||
    laboratoryVitals?.activeBleeding === 'No';

  const rivaroxabanReview = rawRivaroxabanReview
    ? {
        ...rawRivaroxabanReview,
        flags: [
          ...(Array.isArray(rawRivaroxabanReview.flags) ? rawRivaroxabanReview.flags : []),
          ...(!bleedingStatusConfirmed
            ? [{
                severity: 'REVIEW',
                code: 'ACTIVE_BLEEDING_STATUS_UNCONFIRMED',
                message: 'Active bleeding status is unknown. Confirm this before interpreting the Rivaroxaban assessment.'
              }]
            : [])
        ],
        status:
          (Array.isArray(rawRivaroxabanReview.flags) && rawRivaroxabanReview.flags.some((flag) => flag.severity === 'BLOCK'))
            ? rawRivaroxabanReview.status
            : !bleedingStatusConfirmed
              ? 'MANUAL_REVIEW_REQUIRED'
              : rawRivaroxabanReview.status
      }
    : null;

  // Dedicated rule engines for Apixaban, Dabigatran and Edoxaban.
  // Rivaroxaban retains its existing, separately rendered regional panel.
  const additionalClinicalRuleReview = isRivaroxabanForReview ? null : evaluateNoacClinicalRules({
    drug: anticoagulantForReview,
    patient,
    clinicalInfo,
    laboratoryVitals,
    medications,
    region: regulatoryRegion,
    apixabanProfile,
    additionalSafety: {
      severeHypersensitivity,
      hepaticCoagulopathy,
      triplePositiveAPS,
      breastfeeding
    }
  });

  // Merge duplicate DDI alerts from the general checker and Rivaroxaban rules.
  // Only Rivaroxaban interaction flags enter this merge; renal, hepatic,
  // age, indication and bleeding-status flags remain in their own clinical
  // rule panel so important non-DDI checks are not hidden.
  const rivaroxabanDdiCodes = new Set([
    'STRONG_PGP_CYP3A_INHIBITOR',
    'STRONG_INDUCER'
  ]);

  const rivaroxabanDdiFlags = (rivaroxabanReview?.flags || [])
    .filter((flag) => rivaroxabanDdiCodes.has(flag.code))
    .flatMap((flag) => {
      const message = String(flag.message || '').toLowerCase();
      const matchedMedicines = medications
        .filter((medicine) =>
          medicine?.name &&
          message.includes(String(medicine.name).trim().toLowerCase())
        );

      // Keep an aggregate flag if a medicine name cannot be mapped safely.
      return (matchedMedicines.length ? matchedMedicines : [null]).map((medicine) => ({
        ...flag,
        medicine: medicine?.name || '',
        title: formatRivaroxabanRuleTitle(flag.code),
        explanation: flag.message || '',
        action: 'Verify the exact regional product information and obtain prescriber/pharmacist review. No automatic dose change is generated.'
      }));
    });

  // Ingredient-resolution failures are already reported by the DDI checker
  // (RXNORM_INGREDIENT_UNRESOLVED). Do not create a second duplicate alert here.
  const combinedInteractionAlerts = isRivaroxabanForReview
    ? mergeNoacAlerts(
        interactionReview.alerts,
        rivaroxabanDdiFlags,
        medications
      )
    : interactionReview.alerts;

  useEffect(() => {
    onDraftChange?.({
      currentAnticoagulant,
      currentDose,
      currentFrequency,
      lastDoseDate,
      lastDoseTime,
      isSwitching,
      newAnticoagulant,
      switchReason,
      switchDate,
      switchTime,
      inr,
      inrDate,
      switchingReview,
      medications,
      medicationEntry,
      selectedRxNormId,
      selectedDrugDetails,
      interactionReview,
      rivaroxabanReview,
      additionalClinicalRuleReview,
      apixabanProfile,
      severeHypersensitivity,
      hepaticCoagulopathy,
      triplePositiveAPS,
      breastfeeding,
      adherence,
      missedDoses,
      otherMedicationNotes
    });
  }, [
    currentAnticoagulant, currentDose, currentFrequency, lastDoseDate,
    lastDoseTime, isSwitching, newAnticoagulant, switchReason, switchDate,
    switchTime, inr, inrDate, medications, medicationEntry, selectedRxNormId,
    selectedDrugDetails, adherence, missedDoses,
    otherMedicationNotes,
    apixabanProfile, severeHypersensitivity, hepaticCoagulopathy, triplePositiveAPS, breastfeeding,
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

    const rxcui = String(drug.rxcui);
    setSelectedRxNormId(rxcui);
    setDrugSearchResults([]);
    setDrugSearchError('');
    setDrugSearchLoading(true);

    try {
      const response = await fetch(
        `http://localhost:5000/api/drugs/${encodeURIComponent(rxcui)}/product-details`
      );
      const data = await response.json();

      if (!response.ok || !data?.success || !data?.product) {
        throw new Error(data?.message || 'Unable to retrieve medicine details.');
      }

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
      setSelectedRxNormId('');
      setSelectedDrugDetails(null);
      setDrugSearchError(
        selectionError.message || 'Unable to load the selected medicine.'
      );
    } finally {
      setDrugSearchLoading(false);
    }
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
        id: `${Date.now()}-${previous.length}`
      }
    ]);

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

    if (isSwitching === 'Yes') {
      if (!isCurrentAnticoagulantSelected) {
        setError('Select the current anticoagulant.');
        return;
      }

      if (!isNewAnticoagulantSelected) {
        setError('Select the intended new anticoagulant.');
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
      !currentDose.trim()
    ) {
      setError('Enter the current anticoagulant dose.');
      return;
    }

    const medicationData = {
      currentAnticoagulant,
      currentDose,
      currentFrequency,
      lastDoseDate,
      lastDoseTime,
      isSwitching,
      newAnticoagulant:
        isSwitching === 'Yes' ? newAnticoagulant : '',
      switchReason:
        isSwitching === 'Yes' ? switchReason : '',
      switchDate:
        isSwitching === 'Yes' ? switchDate : '',
      switchTime:
        isSwitching === 'Yes' ? switchTime : '',
      inr: isWarfarin ? inr : '',
      inrDate: isWarfarin ? inrDate : '',
      switchingReview,
      medications,
      medicationEntry,
      selectedRxNormId,
      selectedDrugDetails,
      adherence,
      missedDoses,
      otherMedicationNotes,
      apixabanProfile,
      severeHypersensitivity,
      hepaticCoagulopathy,
      triplePositiveAPS,
      breastfeeding,
      interactionReview,
      rivaroxabanReview,
      additionalClinicalRuleReview,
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
                    // Preserve previously entered dose/INR values when the
                    // anticoagulant selection changes. Edit them explicitly if needed.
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
                      {FREQUENCIES.map((frequency) => (
                        <option key={frequency} value={frequency}>
                          {frequency}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md-field">
                    <label htmlFor="md-last-dose-date">
                      Date of last dose
                    </label>
                    <input
                      id="md-last-dose-date"
                      type="date"
                      value={lastDoseDate}
                      onChange={(event) =>
                        setLastDoseDate(event.target.value)
                      }
                      max={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)}
                      required={isSwitching === 'Yes'}
                    />
                  </div>

                  <div className="md-field">
                    <label htmlFor="md-last-dose-time">
                      Time of last dose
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
                  <label htmlFor="md-inr-date">INR measurement date</label>
                  <input
                    id="md-inr-date"
                    type="date"
                    value={inrDate}
                    onChange={(event) => setInrDate(event.target.value)}
                    max={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)}
                    required={isSwitching === 'Yes'}
                  />
                </div>
              )}
            </div>
          </section>

          {/* SWITCHING */}

          <section className="md-card">
            <div className="md-section-heading">
              <span className="md-section-number">02</span>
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
                    <label htmlFor="md-switch-date">
                      Planned switching date
                    </label>
                    <input
                      id="md-switch-date"
                      type="date"
                      value={switchDate}
                      onChange={(event) =>
                        setSwitchDate(event.target.value)
                      }
                      min={lastDoseDate || undefined}
                      required
                    />
                  </div>

                  <div className="md-field">
                    <label htmlFor="md-switch-time">
                      Planned switching time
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

                {switchingReview && (
                  <div
                    className={`md-info-note md-switch-review md-switch-${String(switchingReview.severity || 'review').toLowerCase()}`}
                    role="status"
                    aria-live="polite"
                  >
                    <strong>{switchingReview.title}</strong>
                    <p>{switchingReview.message}</p>
                    {switchingReview.action && <p>{switchingReview.action}</p>}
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

          <section className="md-card">
            <div className="md-section-heading">
              <span className="md-section-number">03</span>
              <div>
                <h2>Other medications</h2>
                <p>
                  Add prescribed medicines, OTC medicines and
                  supplements currently used by the patient.
                </p>
              </div>
            </div>

            <div className="md-medication-entry">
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
          </section>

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
              <strong>Anticoagulant being screened:</strong>
              <span>
                {anticoagulantForReview === 'None'
                  ? 'Not selected'
                  : anticoagulantForReview}
              </span>
              <small>
                Region: {regulatoryRegion || 'Not selected'} · CrCl:{' '}
                {Number.isFinite(Number(laboratoryVitals?.crcl))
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

                    {/* Evidence metadata is retained internally and intentionally not displayed in the user-facing assessment. */}

                    {Array.isArray(alert.sources) && alert.sources.length > 1 && (
                      <small className="md-alert-duplicate-note">
                        Combined duplicate alert from {alert.sources.length} screening rule(s).
                      </small>
                    )}
                  </article>
                ))}
              </div>
            )}

            <div className="md-screening-disclaimer">
              {interactionReview.disclaimer}
            </div>
          </section>

          {/* RIVAROXABAN REGIONAL RULE REVIEW */}
          {rivaroxabanReview && (
            <section className="md-card md-interaction-card" aria-live="polite">
              <div className="md-section-heading">
                <span className="md-section-number">R</span>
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
                  Age: {rivaroxabanReview.age ?? 'Not supplied'} years ·
                  Adult assessment: {rivaroxabanReview.adultAssessmentAllowed ? 'Allowed' : 'Stopped'} ·
                  Region: {rivaroxabanReview.region || 'Not selected'} ·
                  Indication: {rivaroxabanReview.indication || 'Not supplied'}
                </small>
              </div>

              {Array.isArray(rivaroxabanReview.flags) &&
              rivaroxabanReview.flags.filter((flag) => !rivaroxabanDdiCodes.has(flag.code)).length > 0 ? (
                <div className="md-alert-list">
                  {rivaroxabanReview.flags
                    .filter((flag) => !rivaroxabanDdiCodes.has(flag.code))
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
                      {/* Supporting evidence is retained internally, not shown in this user-facing view. */}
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
            <section className="md-card md-interaction-card">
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
                    <label htmlFor="md-apixaban-profile">Apixaban product-information profile</label>
                    <select id="md-apixaban-profile" value={apixabanProfile} onChange={(e) => setApixabanProfile(e.target.value)}>
                      <option value="">Select profile — required</option>
                      <option value="DR_REDDY_PI">Dr. Reddy's supplied PI (30-Oct-2023)</option>
                      <option value="APIGY_PI">APIGY supplied PI (jurisdiction to verify)</option>
                    </select>
                    <small>Neither supplied document alone confirms current Indian marketing authorisation.</small>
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
                <span className="md-section-number">R</span>
                <div>
                  <h2>{additionalClinicalRuleReview.drug} regional clinical-rule screening</h2>
                  <p>Indication, renal, hepatic, bleeding and medicine-list checks. The engine does not place an order or change treatment.</p>
                </div>
              </div>
              <div className="md-screening-summary">
                <strong>Assessment status:</strong>
                <span className="md-assessment-status">{formatClinicalStatus(additionalClinicalRuleReview.status)}</span>
                <small>Age: {patient?.age ?? 'Not supplied'} years · Weight: {patient?.weight ?? 'Not supplied'} kg · CrCl: {laboratoryVitals?.crcl ?? 'Not available'} mL/min · Region: {regulatoryRegion || 'Not selected'} · Indication: {clinicalInfo?.indication || 'Not supplied'}</small>
              </div>
              {additionalClinicalRuleReview.flags?.length ? (
                <div className="md-alert-list">
                  {additionalClinicalRuleReview.flags.map((flag, index) => (
                    <article className={`md-alert ${getClinicalAlertClass(flag.severity)}`} key={`${flag.code || 'clinical-flag'}-${index}`}>
                      <div className="md-alert-heading"><strong>{formatRivaroxabanRuleTitle(flag.code)}</strong><span>{formatClinicalSeverity(flag.severity)}</span></div>
                      <p>{flag.message}</p>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="md-no-alert"><strong>No configured flags were returned.</strong><p>This is not proof of safety, eligibility or prescribing suitability.</p></div>
              )}
              <div className="md-screening-disclaimer">{additionalClinicalRuleReview.disclaimer}</div>
              {additionalClinicalRuleReview.drug === 'Apixaban' && additionalClinicalRuleReview.raw?.dose && (
                <div className="md-screening-disclaimer"><strong>Research output retained, not an order:</strong> the rule engine returned a dose candidate. It is intentionally not displayed as a prescribing instruction; verify the underlying product information and validation status.</div>
              )}
            </section>
          )}

          {/* ADHERENCE */}

          <section className="md-card">
            <div className="md-section-heading">
              <span className="md-section-number">04</span>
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
              Continue to Review →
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
